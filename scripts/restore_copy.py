"""Restore helpers for the `game` table (docs/runbooks/restore.md procedures A and B; Phase 70, M6-05, AC-39).

Run by the owner, with the owner's profile: these are operator data procedures, not deployments (build-phases.md, Local
AWS writes). Every write command is a dry run unless given --apply.

    count             item counts by kind in one or more tables (reads keys only), to explain a restored table's
                      counts against the live one
    compare           one account's items in a restored table against the live table, item by item and field by
                      field (the drill's canary read-back)
    copy              procedure A.4: copy one account's items from a restored table back into the live table
    bump-generations  procedure B.5: before a restored table serves traffic, raise every SESSION.generation above the
                      old table's

The fence (spine S3.4, S8.4). Every write by a browser is fenced by the SESSION item's sessionId and generation. Both
write commands leave every SESSION they touch released, held by `RESTORE#<stamp>`, with a generation above any the
account has used, so a browser still holding a pre-restore lease fails the fence and goes through recovery, and the
next claim starts a new tenure. A generation is never lowered.

    copy:             new generation = max(live, restored) + 1. The SESSION update goes first (it fences browsers
                      out at once); every item is then written in transactions that also check the SESSION still
                      holds that generation and holder, so a browser that claims in between stops the copy.
    bump-generations: new generation = max(old table, restored) + 1, read from the old table; + 1000 when the old
                      table or its item cannot be read.

What it prints: counts, sort keys and attribute names. Never attribute values, never the partition key (it holds the
account's Cognito sub).

Usage:
    python scripts/restore_copy.py count --table space-tower-defence-prod-game --table <scratch>
    python scripts/restore_copy.py compare --restored <scratch> --sub <sub>
    python scripts/restore_copy.py copy --restored <scratch> --sub <sub> [--delete-extra] [--apply]
    python scripts/restore_copy.py bump-generations --table <restored> --old-table <old | none> [--apply]
Options for all: --profile <profile> (default: the environment's credentials), --region (default eu-west-2).
"""

from __future__ import annotations

import argparse
import re
import sys
from collections import Counter
from collections.abc import Callable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from botocore.exceptions import BotoCoreError, ClientError

LIVE_GAME_TABLE = "space-tower-defence-prod-game"
DEFAULT_REGION = "eu-west-2"
SESSION_SK = "SESSION"  # api/shared/session.py SESSION_SK (a test keeps them equal)
RESTORE_HOLDER_PREFIX = "RESTORE#"
UNREADABLE_BUMP = 1000  # runbook B.5: the old value cannot be read
TRANSACT_MAX = 100  # DynamoDB TransactWriteItems: at most 100 actions
EXIT_OK, EXIT_DIFFERENT, EXIT_AWS, EXIT_FAILED = 0, 1, 2, 3

Item = dict[str, Any]  # an item in DynamoDB's attribute-value form, exactly as the client returns it


def account_pk(sub: str) -> str:
    return f"U#{sub}"


def kind_of(key: Mapping[str, Any]) -> str:
    """A key's kind, for counting: `U/RUN`, `U/SESSION`, `ACT/V`, `ACT`, `AUDIT/*`. Holds no ID."""
    pk, sk = key["pk"]["S"], key["sk"]["S"]
    if "#" not in pk:
        return pk
    head = re.match(r"^([A-Z]+)(#|$)", sk)
    return f"{pk.split('#', 1)[0]}/{head.group(1) if head else '*'}"


def generation_of(item: Mapping[str, Any] | None) -> int | None:
    if item is None or "generation" not in item:
        return None
    return int(item["generation"]["N"])


def restore_holder(now: datetime) -> str:
    return f"{RESTORE_HOLDER_PREFIX}{now.strftime('%Y%m%dT%H%M%SZ')}"


def released_session_update(table: str, pk: str, new_generation: int, holder: str, now: datetime) -> dict[str, Any]:
    """The SESSION values a restore leaves: released, held by RESTORE#, the lease already over, generation raised."""
    stamp = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "TableName": table,
        "Key": {"pk": {"S": pk}, "sk": {"S": SESSION_SK}},
        "UpdateExpression": (
            "SET #generation = :next, #sessionId = :holder, #released = :true, #leaseExpiresAt = :now, "
            "#lastRenewedAt = :now"
        ),
        "ExpressionAttributeNames": {
            "#generation": "generation",
            "#sessionId": "sessionId",
            "#released": "released",
            "#leaseExpiresAt": "leaseExpiresAt",
            "#lastRenewedAt": "lastRenewedAt",
        },
        "ExpressionAttributeValues": {
            ":next": {"N": str(new_generation)},
            ":holder": {"S": holder},
            ":true": {"BOOL": True},
            ":now": {"S": stamp},
        },
    }


# ---- reads ----


def query_account(client: Any, table: str, pk: str) -> dict[str, Item]:
    """Every item of one account, consistently, by sort key."""
    items: dict[str, Item] = {}
    request: dict[str, Any] = {
        "TableName": table,
        "KeyConditionExpression": "#pk = :pk",
        "ExpressionAttributeNames": {"#pk": "pk"},
        "ExpressionAttributeValues": {":pk": {"S": pk}},
        "ConsistentRead": True,
    }
    while True:
        page = client.query(**request)
        for item in page.get("Items", []):
            items[item["sk"]["S"]] = item
        if "LastEvaluatedKey" not in page:
            return items
        request["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def scan(client: Any, request: dict[str, Any]) -> Iterator[Item]:
    request = dict(request)
    while True:
        page = client.scan(**request)
        yield from page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            return
        request["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def count_kinds(client: Any, table: str) -> Counter[str]:
    keys = scan(
        client,
        {
            "TableName": table,
            "ProjectionExpression": "#pk, #sk",
            "ExpressionAttributeNames": {"#pk": "pk", "#sk": "sk"},
        },
    )
    return Counter(kind_of(key) for key in keys)


# ---- compare ----


@dataclass
class Comparison:
    same: list[str] = field(default_factory=list)
    different: dict[str, list[str]] = field(default_factory=dict)  # sk -> attribute names that differ
    only_restored: list[str] = field(default_factory=list)
    only_live: list[str] = field(default_factory=list)


def compare_items(restored: Mapping[str, Item], live: Mapping[str, Item]) -> Comparison:
    result = Comparison()
    for sk in sorted(set(restored) | set(live)):
        if sk not in live:
            result.only_restored.append(sk)
        elif sk not in restored:
            result.only_live.append(sk)
        else:
            a, b = restored[sk], live[sk]
            names = sorted(name for name in set(a) | set(b) if a.get(name) != b.get(name))
            if names:
                result.different[sk] = names
            else:
                result.same.append(sk)
    return result


def comparison_lines(result: Comparison) -> list[str]:
    lines = [
        f"identical: {len(result.same)}",
        f"different: {len(result.different)}",
        *(f"  {sk}: {', '.join(names)}" for sk, names in result.different.items()),
        f"only in the restored table (gone from live since the restore point): {len(result.only_restored)}",
        *(f"  {sk}" for sk in result.only_restored),
        f"only in the live table (written since the restore point): {len(result.only_live)}",
        *(f"  {sk}" for sk in result.only_live),
    ]
    return lines


# ---- copy (procedure A.4) ----


@dataclass
class CopyPlan:
    puts: list[Item]
    deletes: list[str]  # sort keys
    kept_extra: list[str]
    live_generation: int | None
    restored_generation: int | None
    new_generation: int
    unchanged: int


def plan_copy(restored: Mapping[str, Item], live: Mapping[str, Item], *, delete_extra: bool) -> CopyPlan:
    """Every restored item but SESSION is written back; SESSION is never copied, only raised (never lowered)."""
    live_generation = generation_of(live.get(SESSION_SK))
    restored_generation = generation_of(restored.get(SESSION_SK))
    new_generation = max(live_generation or 0, restored_generation or 0) + 1
    puts = [item for sk, item in sorted(restored.items()) if sk != SESSION_SK and live.get(sk) != item]
    unchanged = sum(1 for sk, item in restored.items() if sk != SESSION_SK and live.get(sk) == item)
    extra = sorted(sk for sk in live if sk not in restored and sk != SESSION_SK)
    return CopyPlan(
        puts=puts,
        deletes=extra if delete_extra else [],
        kept_extra=[] if delete_extra else extra,
        live_generation=live_generation,
        restored_generation=restored_generation,
        new_generation=new_generation,
        unchanged=unchanged,
    )


def copy_plan_lines(plan: CopyPlan) -> list[str]:
    return [
        f"SESSION.generation: live {plan.live_generation}, restored {plan.restored_generation} -> {plan.new_generation}"
        " (released, held by RESTORE#)",
        f"write back: {len(plan.puts)} item(s); already identical: {plan.unchanged}",
        *(f"  put {item['sk']['S']}" for item in plan.puts),
        f"delete (written since the restore point): {len(plan.deletes)}",
        *(f"  delete {sk}" for sk in plan.deletes),
        f"kept (written since the restore point; --delete-extra removes them): {len(plan.kept_extra)}",
        *(f"  keep {sk}" for sk in plan.kept_extra),
    ]


def apply_copy(client: Any, table: str, pk: str, plan: CopyPlan, now: datetime) -> None:
    holder = restore_holder(now)
    fence = released_session_update(table, pk, plan.new_generation, holder, now)
    if plan.live_generation is None:
        fence["ConditionExpression"] = "attribute_not_exists(#generation)"
    else:
        fence["ConditionExpression"] = "#generation = :was"
        fence["ExpressionAttributeValues"][":was"] = {"N": str(plan.live_generation)}
    client.update_item(**fence)  # first: from here on no browser can write

    still_ours = {
        "ConditionCheck": {
            "TableName": table,
            "Key": {"pk": {"S": pk}, "sk": {"S": SESSION_SK}},
            "ConditionExpression": "#generation = :next AND #sessionId = :holder",
            "ExpressionAttributeNames": {"#generation": "generation", "#sessionId": "sessionId"},
            "ExpressionAttributeValues": {":next": {"N": str(plan.new_generation)}, ":holder": {"S": holder}},
        }
    }
    actions: list[dict[str, Any]] = [{"Put": {"TableName": table, "Item": item}} for item in plan.puts]
    actions += [{"Delete": {"TableName": table, "Key": {"pk": {"S": pk}, "sk": {"S": sk}}}} for sk in plan.deletes]
    for start in range(0, len(actions), TRANSACT_MAX - 1):
        client.transact_write_items(TransactItems=[still_ours, *actions[start : start + TRANSACT_MAX - 1]])


# ---- bump-generations (procedure B.5) ----


@dataclass
class Bump:
    pk: str
    restored_generation: int
    new_generation: int
    from_old_table: bool


def plan_bumps(client: Any, table: str, old_table: str | None) -> list[Bump]:
    sessions = scan(
        client,
        {
            "TableName": table,
            "FilterExpression": "#sk = :session",
            "ProjectionExpression": "#pk, #generation",
            "ExpressionAttributeNames": {"#pk": "pk", "#sk": "sk", "#generation": "generation"},
            "ExpressionAttributeValues": {":session": {"S": SESSION_SK}},
            "ConsistentRead": True,
        },
    )
    bumps = []
    for item in sessions:
        pk = item["pk"]["S"]
        restored = generation_of(item) or 0
        old = None
        if old_table is not None:
            got = client.get_item(
                TableName=old_table,
                Key={"pk": {"S": pk}, "sk": {"S": SESSION_SK}},
                ProjectionExpression="#generation",
                ExpressionAttributeNames={"#generation": "generation"},
                ConsistentRead=True,
            )
            old = generation_of(got.get("Item"))
        if old is None:
            bumps.append(Bump(pk, restored, restored + UNREADABLE_BUMP, from_old_table=False))
        else:
            bumps.append(Bump(pk, restored, max(old, restored) + 1, from_old_table=True))
    return bumps


def bump_lines(bumps: Sequence[Bump]) -> list[str]:
    from_old = sum(1 for b in bumps if b.from_old_table)
    lowest = min((b.new_generation - b.restored_generation for b in bumps), default=0)
    return [
        f"SESSION items: {len(bumps)}",
        f"  raised above the old table's value: {from_old}",
        f"  raised by {UNREADABLE_BUMP} (old value not readable): {len(bumps) - from_old}",
        f"  smallest raise: {lowest}" if bumps else "  (none)",
    ]


def apply_bumps(client: Any, table: str, bumps: Sequence[Bump], now: datetime) -> int:
    """Each SESSION raised only if it still holds the generation read; returns how many were refused (re-run)."""
    holder = restore_holder(now)
    refused = 0
    for bump in bumps:
        update = released_session_update(table, bump.pk, bump.new_generation, holder, now)
        update["ConditionExpression"] = "#generation = :was"
        update["ExpressionAttributeValues"][":was"] = {"N": str(bump.restored_generation)}
        try:
            client.update_item(**update)
        except ClientError as error:
            if error.response.get("Error", {}).get("Code") != "ConditionalCheckFailedException":
                raise
            refused += 1
    return refused


# ---- the command line ----


def _client(profile: str | None, region: str) -> Any:
    import boto3

    return boto3.Session(profile_name=profile, region_name=region).client("dynamodb")


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--profile", default=None, help="AWS profile (default: the environment's credentials)")
    parser.add_argument("--region", default=DEFAULT_REGION)
    commands = parser.add_subparsers(dest="command", required=True)

    count = commands.add_parser("count", help="item counts by kind (reads keys only)")
    count.add_argument("--table", action="append", required=True, help="a table; repeat to put tables side by side")

    compare = commands.add_parser("compare", help="one account, restored against live, field by field")
    compare.add_argument("--restored", required=True, help="the restored (scratch) table")
    compare.add_argument("--live", default=LIVE_GAME_TABLE)
    compare.add_argument("--sub", required=True, help="the account's Cognito sub")

    copy = commands.add_parser("copy", help="procedure A.4: one account back from a restored table")
    copy.add_argument("--restored", required=True, help="the restored (scratch) table")
    copy.add_argument("--live", default=LIVE_GAME_TABLE)
    copy.add_argument("--sub", required=True, help="the account's Cognito sub")
    copy.add_argument("--delete-extra", action="store_true", help="also delete live items the restore point lacks")
    copy.add_argument("--apply", action="store_true", help="write (default: dry run, reads only)")

    bump = commands.add_parser("bump-generations", help="procedure B.5: raise every SESSION.generation")
    bump.add_argument("--table", required=True, help="the restored table, before it serves traffic")
    bump.add_argument("--old-table", required=True, help="the old live table, or `none` if it cannot be read")
    bump.add_argument("--apply", action="store_true", help="write (default: dry run, reads only)")
    return parser


def main(
    argv: list[str] | None = None,
    client_factory: Callable[[str | None, str], Any] = _client,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
) -> int:
    args = _parser().parse_args(argv)
    client = client_factory(args.profile, args.region)
    try:
        if args.command == "count":
            counted = {table: count_kinds(client, table) for table in args.table}
            kinds = sorted(set().union(*counted.values()))
            print("kind\t" + "\t".join(args.table))
            for kind in kinds:
                print(f"{kind}\t" + "\t".join(str(counted[t][kind]) for t in args.table))
            print("total\t" + "\t".join(str(sum(counted[t].values())) for t in args.table))
            return EXIT_OK

        if args.command == "compare":
            pk = account_pk(args.sub)
            result = compare_items(query_account(client, args.restored, pk), query_account(client, args.live, pk))
            print(f"{args.restored} against {args.live}, one account (values not printed)")
            print("\n".join(comparison_lines(result)))
            return EXIT_OK if not (result.different or result.only_restored or result.only_live) else EXIT_DIFFERENT

        if args.command == "copy":
            if args.restored == args.live:
                print("--restored and --live are the same table", file=sys.stderr)
                return EXIT_FAILED
            pk = account_pk(args.sub)
            restored = query_account(client, args.restored, pk)
            if not restored:
                print("the restored table has no items for this account: nothing to copy", file=sys.stderr)
                return EXIT_FAILED
            plan = plan_copy(restored, query_account(client, args.live, pk), delete_extra=args.delete_extra)
            print(f"{'APPLY' if args.apply else 'DRY RUN (add --apply to write)'}: {args.restored} -> {args.live}")
            print("\n".join(copy_plan_lines(plan)))
            if args.apply:
                apply_copy(client, args.live, pk, plan, now())
                print("done: the account's browsers must sign in again; the next claim starts a new tenure")
            return EXIT_OK

        old_table = None if args.old_table == "none" else args.old_table
        if old_table == args.table:
            print("--table and --old-table are the same table", file=sys.stderr)
            return EXIT_FAILED
        bumps = plan_bumps(client, args.table, old_table)
        print(f"{'APPLY' if args.apply else 'DRY RUN (add --apply to write)'}: {args.table}")
        print("\n".join(bump_lines(bumps)))
        if args.apply:
            refused = apply_bumps(client, args.table, bumps, now())
            print(f"raised: {len(bumps) - refused}; changed since read (run again): {refused}")
            return EXIT_OK if refused == 0 else EXIT_FAILED
        return EXIT_OK
    except (BotoCoreError, ClientError) as error:
        print(f"AWS error, stopped: {error}", file=sys.stderr)
        return EXIT_AWS


if __name__ == "__main__":
    sys.exit(main())
