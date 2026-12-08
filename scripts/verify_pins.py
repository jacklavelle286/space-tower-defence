"""Check that every content version an unfinished game depends on is in a `content` table (runbook C.3; Phase 70,
M6-05, AC-39). Read-only.

A run's slots pin the content they show: `activityId` + `activityVersion` (item `ACT#<activityId>` / `V#<version>`)
and, for each clip, `speechId` + `speechVersion` (item `SPEECH#<speechId>` / `V#<version>`). Versions are immutable
and `content` is never rolled back behind `game` (spine S1, S8.4), so after a `content` restore every pin held by an
IN_PROGRESS run must still resolve. Plays (MG1) pin the same way, on the PLAY item's `items` list, so an IN_PROGRESS
play's pins are checked too. The drill runs this against the scratch `content` table: zero unresolved pins.

What it prints: counts, and each unresolved pin as `activityId@version` or `speechId@version` (content IDs, no
account data). It reads the `game` table's runs and slots, and the `content` table's keys only.

Usage:
    python scripts/verify_pins.py --content-table <scratch or live content table> \
        [--game-table space-tower-defence-prod-game] [--profile <profile>] [--region eu-west-2]
Exit 0 when every pin resolves, 1 when any does not, 2 on an AWS error.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Callable, Iterable, Iterator, Mapping
from dataclasses import dataclass, field
from typing import Any

from botocore.exceptions import BotoCoreError, ClientError

LIVE_GAME_TABLE = "space-tower-defence-prod-game"
DEFAULT_REGION = "eu-west-2"
BATCH_GET_MAX = 100  # DynamoDB BatchGetItem: at most 100 keys
EXIT_OK, EXIT_UNRESOLVED, EXIT_AWS = 0, 1, 2

Key = tuple[str, str]


@dataclass
class Pins:
    runs: int = 0
    plays: int = 0
    slots: int = 0  # a run's slots and a play's items
    slots_without_activity: int = 0
    activities: set[Key] = field(default_factory=set)  # (activityId, version)
    speech: set[Key] = field(default_factory=set)  # (speechId, version)


def _scan(client: Any, request: dict[str, Any]) -> Iterator[dict[str, Any]]:
    request = dict(request)
    while True:
        page = client.scan(**request)
        yield from page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            return
        request["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def _query(client: Any, request: dict[str, Any]) -> Iterator[dict[str, Any]]:
    request = dict(request)
    while True:
        page = client.query(**request)
        yield from page.get("Items", [])
        if "LastEvaluatedKey" not in page:
            return
        request["ExclusiveStartKey"] = page["LastEvaluatedKey"]


def _s(value: Any) -> str | None:
    """A string or number attribute as text (versions may be stored either way)."""
    if isinstance(value, Mapping):
        if "S" in value:
            return str(value["S"])
        if "N" in value:
            return str(value["N"])
    return None


def _add(pins: Pins, holder: Mapping[str, Any]) -> None:
    """One slot's or play item's pins."""
    pins.slots += 1
    activity, version = _s(holder.get("activityId")), _s(holder.get("activityVersion"))
    if activity is None or version is None:
        pins.slots_without_activity += 1
    else:
        pins.activities.add((activity, version))
    for ref in holder.get("clips", {}).get("M", {}).values():
        fields = ref.get("M", {})
        speech, speech_version = _s(fields.get("speechId")), _s(fields.get("speechVersion"))
        if speech is not None and speech_version is not None:
            pins.speech.add((speech, speech_version))


def collect_pins(client: Any, game_table: str) -> Pins:
    pins = Pins()
    holders = _scan(
        client,
        {
            "TableName": game_table,
            "FilterExpression": "(begins_with(#sk, :run) OR begins_with(#sk, :play)) AND #status = :in_progress",
            "ProjectionExpression": "#pk, #sk, #items",
            "ExpressionAttributeNames": {"#pk": "pk", "#sk": "sk", "#status": "status", "#items": "items"},
            "ExpressionAttributeValues": {
                ":run": {"S": "RUN#"},
                ":play": {"S": "PLAY#"},
                ":in_progress": {"S": "IN_PROGRESS"},
            },
        },
    )
    for run in holders:
        if run["sk"]["S"].startswith("PLAY#"):
            pins.plays += 1
            for item in run.get("items", {}).get("L", []):
                _add(pins, item.get("M", {}))
            continue
        pins.runs += 1
        run_id = run["sk"]["S"].removeprefix("RUN#")
        slots = _query(
            client,
            {
                "TableName": game_table,
                "KeyConditionExpression": "#pk = :pk AND begins_with(#sk, :slot)",
                "ProjectionExpression": "#activityId, #activityVersion, #clips",
                "ExpressionAttributeNames": {
                    "#pk": "pk",
                    "#sk": "sk",
                    "#activityId": "activityId",
                    "#activityVersion": "activityVersion",
                    "#clips": "clips",
                },
                "ExpressionAttributeValues": {":pk": run["pk"], ":slot": {"S": f"SLOT#{run_id}#"}},
            },
        )
        for slot in slots:
            _add(pins, slot)
    return pins


def missing_keys(client: Any, table: str, keys: Iterable[Key]) -> set[Key]:
    """The (pk, sk) pairs with no item in `table`, by BatchGetItem (unprocessed keys retried)."""
    wanted = sorted(set(keys))
    found: set[Key] = set()
    for start in range(0, len(wanted), BATCH_GET_MAX):
        request: dict[str, Any] = {
            table: {
                "Keys": [{"pk": {"S": pk}, "sk": {"S": sk}} for pk, sk in wanted[start : start + BATCH_GET_MAX]],
                "ProjectionExpression": "#pk, #sk",
                "ExpressionAttributeNames": {"#pk": "pk", "#sk": "sk"},
                "ConsistentRead": True,
            }
        }
        for _attempt in range(10):
            page = client.batch_get_item(RequestItems=request)
            found |= {(item["pk"]["S"], item["sk"]["S"]) for item in page.get("Responses", {}).get(table, [])}
            request = page.get("UnprocessedKeys") or {}
            if not request:
                break
        else:
            raise RuntimeError("BatchGetItem kept returning unprocessed keys")
    return set(wanted) - found


def unresolved(client: Any, content_table: str, pins: Pins) -> tuple[list[str], list[str]]:
    activity_keys = {(f"ACT#{a}", f"V#{v}"): f"{a}@{v}" for a, v in pins.activities}
    speech_keys = {(f"SPEECH#{s}", f"V#{v}"): f"{s}@{v}" for s, v in pins.speech}
    gone = missing_keys(client, content_table, [*activity_keys, *speech_keys])
    return (
        sorted(label for key, label in activity_keys.items() if key in gone),
        sorted(label for key, label in speech_keys.items() if key in gone),
    )


def _client(profile: str | None, region: str) -> Any:
    import boto3

    return boto3.Session(profile_name=profile, region_name=region).client("dynamodb")


def main(argv: list[str] | None = None, client_factory: Callable[[str | None, str], Any] = _client) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--content-table", required=True, help="the content table to check against")
    parser.add_argument("--game-table", default=LIVE_GAME_TABLE, help=f"where the runs are (default {LIVE_GAME_TABLE})")
    parser.add_argument("--profile", default=None, help="AWS profile (default: the environment's credentials)")
    parser.add_argument("--region", default=DEFAULT_REGION)
    args = parser.parse_args(argv)
    client = client_factory(args.profile, args.region)
    try:
        pins = collect_pins(client, args.game_table)
        activities, speech = unresolved(client, args.content_table, pins)
    except (BotoCoreError, ClientError, RuntimeError) as error:
        print(f"AWS error, stopped: {error}", file=sys.stderr)
        return EXIT_AWS
    print(f"runs in progress ({args.game_table}): {pins.runs}; plays in progress: {pins.plays}")
    print(f"their slots and items: {pins.slots}")
    if pins.slots_without_activity:
        print(f"  slots with no activity pin (not checked): {pins.slots_without_activity}")
    print(f"pinned activity versions: {len(pins.activities)}; unresolved in {args.content_table}: {len(activities)}")
    for label in activities:
        print(f"  {label}")
    print(f"pinned speech versions: {len(pins.speech)}; unresolved in {args.content_table}: {len(speech)}")
    for label in speech:
        print(f"  {label}")
    return EXIT_OK if not (activities or speech) else EXIT_UNRESOLVED


if __name__ == "__main__":
    sys.exit(main())
