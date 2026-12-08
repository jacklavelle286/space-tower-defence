"""scripts/restore_copy.py and scripts/verify_pins.py on moto (Phase 70, M6-05; I AC-39 PY-U): a dry run writes
nothing; copy and bump-generations raise SESSION.generation above every value the account has used and never lower it;
a browser that claims during a copy stops it; pin verification finds a missing version; nothing printed holds an
account ID or an attribute value."""

from __future__ import annotations

import importlib.util
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest
from conftest import REPO, TABLE

from shared.session import SESSION_SK

SUB = "0c9e4f6a-1111-4222-8333-944455556666"
OTHER = "7d1a2b3c-aaaa-4bbb-8ccc-ddddeeeeffff"
PRIVATE_VALUE = "kitchen-laptop-label"  # an attribute value that must never be printed
SCRATCH = "test-game-restore"
CONTENT = "test-content-restore"
NOW = datetime(2026, 12, 8, 9, 30, tzinfo=UTC)


def _load(name: str) -> Any:
    spec = importlib.util.spec_from_file_location(name, Path(REPO) / "scripts" / f"{name}.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module  # dataclasses look their module up here
    spec.loader.exec_module(module)
    return module


restore_copy = _load("restore_copy")
verify_pins = _load("verify_pins")


def _table(ddb: Any, name: str) -> None:
    ddb.create_table(
        TableName=name,
        KeySchema=[{"AttributeName": "pk", "KeyType": "HASH"}, {"AttributeName": "sk", "KeyType": "RANGE"}],
        AttributeDefinitions=[
            {"AttributeName": "pk", "AttributeType": "S"},
            {"AttributeName": "sk", "AttributeType": "S"},
        ],
        BillingMode="PAY_PER_REQUEST",
    )


def _put(ddb: Any, table: str, sub: str, sk: str, **attributes: Any) -> None:
    item: dict[str, Any] = {"pk": {"S": f"U#{sub}"}, "sk": {"S": sk}}
    for name, value in attributes.items():
        item[name] = {"N": str(value)} if isinstance(value, int) else {"S": value}
    ddb.put_item(TableName=table, Item=item)


def _session(ddb: Any, table: str, sub: str, generation: int, holder: str = "browser-a") -> None:
    _put(ddb, table, sub, SESSION_SK, generation=generation, sessionId=holder, deviceLabel=PRIVATE_VALUE)


def _items(ddb: Any, table: str) -> list[dict[str, Any]]:
    return sorted(ddb.scan(TableName=table)["Items"], key=lambda i: (i["pk"]["S"], i["sk"]["S"]))


def _get(ddb: Any, table: str, sub: str, sk: str) -> dict[str, Any] | None:
    return ddb.get_item(TableName=table, Key={"pk": {"S": f"U#{sub}"}, "sk": {"S": sk}}).get("Item")


@pytest.fixture
def tables(ddb: Any) -> Any:
    """Live `game` (TABLE) and a scratch restore of it: the restore point had run A at wave 3 and a profile; since
    then run A reached wave 5, run B was started and the SESSION moved on to generation 5."""
    _table(ddb, SCRATCH)
    _session(ddb, SCRATCH, SUB, 3)
    _put(ddb, SCRATCH, SUB, "PROFILE", name="profile-one")
    _put(ddb, SCRATCH, SUB, "RUN#a", status="IN_PROGRESS", wave=3, deviceLabel=PRIVATE_VALUE)
    _session(ddb, TABLE, SUB, 5, holder="browser-b")
    _put(ddb, TABLE, SUB, "PROFILE", name="profile-one")
    _put(ddb, TABLE, SUB, "RUN#a", status="IN_PROGRESS", wave=5, deviceLabel=PRIVATE_VALUE)
    _put(ddb, TABLE, SUB, "RUN#b", status="IN_PROGRESS", wave=1)
    _session(ddb, TABLE, OTHER, 2)
    return ddb


def _run(module: Any, ddb: Any, argv: list[str], capsys: pytest.CaptureFixture[str]) -> tuple[int, str]:
    kwargs: dict[str, Any] = {"client_factory": lambda _profile, _region: ddb}
    if module is restore_copy:
        kwargs["now"] = lambda: NOW
    code = module.main(argv, **kwargs)
    out = capsys.readouterr()
    text = out.out + out.err
    assert SUB not in text and OTHER not in text, "an account ID was printed"
    assert PRIVATE_VALUE not in text, "an attribute value was printed"
    return code, text


def test_the_session_sort_key_is_the_apis() -> None:
    assert restore_copy.SESSION_SK == SESSION_SK


def test_kind_of_names_the_kind_without_ids() -> None:
    k = restore_copy.kind_of
    assert k({"pk": {"S": f"U#{SUB}"}, "sk": {"S": "RUN#a"}}) == "U/RUN"
    assert k({"pk": {"S": f"U#{SUB}"}, "sk": {"S": "SESSION"}}) == "U/SESSION"
    assert k({"pk": {"S": "ACT#ph-0102"}, "sk": {"S": "V#20261120T120000Z"}}) == "ACT/V"
    assert k({"pk": {"S": "ACT"}, "sk": {"S": "ph-0102"}}) == "ACT"
    assert k({"pk": {"S": "AUDIT#2026-11"}, "sk": {"S": "20261120T120000Z#x"}}) == "AUDIT/*"


def test_count_puts_tables_side_by_side(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    code, text = _run(restore_copy, tables, ["count", "--table", TABLE, "--table", SCRATCH], capsys)
    assert code == 0
    assert "U/RUN\t2\t1" in text
    assert "U/SESSION\t2\t1" in text
    assert "total\t5\t3" in text


def test_compare_names_differences_not_values(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    code, text = _run(restore_copy, tables, ["compare", "--restored", SCRATCH, "--live", TABLE, "--sub", SUB], capsys)
    assert code == restore_copy.EXIT_DIFFERENT
    assert "identical: 1" in text  # PROFILE
    assert "RUN#a: wave" in text
    assert "SESSION: generation, sessionId" in text
    assert "only in the live table (written since the restore point): 1\n  RUN#b" in text


def test_compare_of_an_unchanged_account_is_clean(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    _session(tables, SCRATCH, OTHER, 2)
    code, text = _run(restore_copy, tables, ["compare", "--restored", SCRATCH, "--live", TABLE, "--sub", OTHER], capsys)
    assert code == 0
    assert "identical: 1" in text and "different: 0" in text


def test_copy_dry_run_writes_nothing(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    before = _items(tables, TABLE)
    code, text = _run(restore_copy, tables, ["copy", "--restored", SCRATCH, "--live", TABLE, "--sub", SUB], capsys)
    assert code == 0
    assert "DRY RUN" in text
    assert "SESSION.generation: live 5, restored 3 -> 6" in text
    assert "put RUN#a" in text and "keep RUN#b" in text
    assert _items(tables, TABLE) == before


def test_copy_apply_restores_the_items_and_fences_the_session(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    code, _ = _run(
        restore_copy, tables, ["copy", "--restored", SCRATCH, "--live", TABLE, "--sub", SUB, "--apply"], capsys
    )
    assert code == 0
    assert _get(tables, TABLE, SUB, "RUN#a")["wave"] == {"N": "3"}  # back to the restore point
    assert _get(tables, TABLE, SUB, "RUN#b") is not None  # kept without --delete-extra
    session = _get(tables, TABLE, SUB, SESSION_SK)
    assert session["generation"] == {"N": "6"}  # live 5 + 1: never the restored 3
    assert session["released"] == {"BOOL": True}
    assert session["sessionId"] == {"S": "RESTORE#20261208T093000Z"}
    assert session["leaseExpiresAt"] == {"S": "2026-12-08T09:30:00Z"}
    assert _get(tables, TABLE, OTHER, SESSION_SK)["generation"] == {"N": "2"}  # another account untouched


def test_copy_with_delete_extra_removes_what_the_restore_point_lacks(
    tables: Any, capsys: pytest.CaptureFixture[str]
) -> None:
    argv = ["copy", "--restored", SCRATCH, "--live", TABLE, "--sub", SUB, "--delete-extra", "--apply"]
    code, _ = _run(restore_copy, tables, argv, capsys)
    assert code == 0
    assert _get(tables, TABLE, SUB, "RUN#b") is None
    assert _get(tables, TABLE, SUB, SESSION_SK) is not None  # SESSION is never deleted


def test_copy_never_lowers_the_generation(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    _session(tables, SCRATCH, SUB, 9)  # the restored value is the higher one
    code, _ = _run(
        restore_copy, tables, ["copy", "--restored", SCRATCH, "--live", TABLE, "--sub", SUB, "--apply"], capsys
    )
    assert code == 0
    assert _get(tables, TABLE, SUB, SESSION_SK)["generation"] == {"N": "10"}


def test_a_browser_claiming_during_the_copy_stops_it(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    class ClaimsAfterTheFence:
        """The real client, but a browser claims the lease straight after the fence update."""

        def __getattr__(self, name: str) -> Any:
            return getattr(tables, name)

        def update_item(self, **request: Any) -> Any:
            result = tables.update_item(**request)
            _session(tables, TABLE, SUB, 7, holder="browser-c")
            return result

    code = restore_copy.main(
        ["copy", "--restored", SCRATCH, "--live", TABLE, "--sub", SUB, "--apply"],
        client_factory=lambda _p, _r: ClaimsAfterTheFence(),
        now=lambda: NOW,
    )
    assert code == restore_copy.EXIT_AWS
    assert _get(tables, TABLE, SUB, "RUN#a")["wave"] == {"N": "5"}  # nothing copied
    capsys.readouterr()


def test_copy_refuses_the_same_table_twice(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    code, _ = _run(restore_copy, tables, ["copy", "--restored", TABLE, "--live", TABLE, "--sub", SUB], capsys)
    assert code == restore_copy.EXIT_FAILED


def test_bump_raises_above_the_old_table(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    """B.5: the scratch table is the restored one, the live table plays the old one."""
    _session(tables, SCRATCH, OTHER, 4)  # restored above the old table's 2
    third = "99999999-0000-4000-8000-000000000000"
    _session(tables, SCRATCH, third, 1)  # not in the old table at all
    before = _items(tables, SCRATCH)
    code, text = _run(restore_copy, tables, ["bump-generations", "--table", SCRATCH, "--old-table", TABLE], capsys)
    assert code == 0 and "DRY RUN" in text
    assert "SESSION items: 3" in text and "raised above the old table's value: 2" in text
    assert _items(tables, SCRATCH) == before

    argv = ["bump-generations", "--table", SCRATCH, "--old-table", TABLE, "--apply"]
    code, text = _run(restore_copy, tables, argv, capsys)
    assert code == 0 and "raised: 3" in text
    assert _get(tables, SCRATCH, SUB, SESSION_SK)["generation"] == {"N": "6"}  # old 5 + 1
    assert _get(tables, SCRATCH, OTHER, SESSION_SK)["generation"] == {"N": "5"}  # restored 4 + 1, never below
    assert _get(tables, SCRATCH, third, SESSION_SK)["generation"] == {"N": "1001"}
    assert _get(tables, SCRATCH, SUB, SESSION_SK)["released"] == {"BOOL": True}
    assert _get(tables, TABLE, SUB, SESSION_SK)["generation"] == {"N": "5"}  # the old table is only read


def test_bump_without_the_old_table_adds_a_thousand(tables: Any, capsys: pytest.CaptureFixture[str]) -> None:
    argv = ["bump-generations", "--table", SCRATCH, "--old-table", "none", "--apply"]
    code, _ = _run(restore_copy, tables, argv, capsys)
    assert code == 0
    assert _get(tables, SCRATCH, SUB, SESSION_SK)["generation"] == {"N": "1003"}


def test_bump_counts_a_session_that_changed_since_it_was_read(tables: Any) -> None:
    bumps = restore_copy.plan_bumps(tables, SCRATCH, TABLE)
    _session(tables, SCRATCH, SUB, 4)  # a write lands between the read and the update
    assert restore_copy.apply_bumps(tables, SCRATCH, bumps, NOW) == 1
    assert _get(tables, SCRATCH, SUB, SESSION_SK)["generation"] == {"N": "4"}


def _slot(ddb: Any, run: str, slot: str, activity: str, version: str, speech: tuple[str, str] | None = None) -> None:
    item: dict[str, Any] = {
        "pk": {"S": f"U#{SUB}"},
        "sk": {"S": f"SLOT#{run}#{slot}"},
        "activityId": {"S": activity},
        "activityVersion": {"S": version},
    }
    if speech:
        ref = {"speechId": {"S": speech[0]}, "speechVersion": {"S": speech[1]}, "clipKey": {"S": "tts/v1/x.mp3"}}
        item["clips"] = {"M": {"prompt": {"M": ref}}}
    ddb.put_item(TableName=TABLE, Item=item)


def _content(ddb: Any, pk: str, sk: str) -> None:
    ddb.put_item(TableName=CONTENT, Item={"pk": {"S": pk}, "sk": {"S": sk}})


@pytest.fixture
def pinned(tables: Any) -> Any:
    _table(tables, CONTENT)
    _slot(tables, "a", "N1", "ph-0102", "20261120T120000Z", speech=("phoneme-sh", "20261120T110000Z"))
    _slot(tables, "a", "N2", "add-0007", "20261201T090000Z")
    _put(tables, TABLE, SUB, "RUN#c", status="COMPLETED")
    _slot(tables, "c", "N1", "gone-0001", "20261101T000000Z")  # a finished run's pin is not checked
    _content(tables, "ACT#ph-0102", "V#20261120T120000Z")
    _content(tables, "SPEECH#phoneme-sh", "V#20261120T110000Z")
    return tables


def test_verify_pins_finds_a_missing_version(pinned: Any, capsys: pytest.CaptureFixture[str]) -> None:
    code, text = _run(verify_pins, pinned, ["--content-table", CONTENT, "--game-table", TABLE], capsys)
    assert code == verify_pins.EXIT_UNRESOLVED
    assert "runs in progress (test-game): 2; plays in progress: 0\ntheir slots and items: 2" in text
    assert "pinned activity versions: 2; unresolved in test-content-restore: 1\n  add-0007@20261201T090000Z" in text
    assert "gone-0001" not in text
    assert "pinned speech versions: 1; unresolved in test-content-restore: 0" in text


def test_verify_pins_passes_when_every_pin_resolves(pinned: Any, capsys: pytest.CaptureFixture[str]) -> None:
    _content(pinned, "ACT#add-0007", "V#20261201T090000Z")
    code, text = _run(verify_pins, pinned, ["--content-table", CONTENT, "--game-table", TABLE], capsys)
    assert code == 0
    assert "unresolved in test-content-restore: 0" in text


def test_verify_pins_reports_a_missing_speech_version(pinned: Any, capsys: pytest.CaptureFixture[str]) -> None:
    _content(pinned, "ACT#add-0007", "V#20261201T090000Z")
    pinned.delete_item(TableName=CONTENT, Key={"pk": {"S": "SPEECH#phoneme-sh"}, "sk": {"S": "V#20261120T110000Z"}})
    code, text = _run(verify_pins, pinned, ["--content-table", CONTENT, "--game-table", TABLE], capsys)
    assert code == verify_pins.EXIT_UNRESOLVED
    assert "phoneme-sh@20261120T110000Z" in text


def test_verify_pins_checks_an_unfinished_plays_items(pinned: Any, capsys: pytest.CaptureFixture[str]) -> None:
    """MG1: a play pins its questions on the PLAY item's items; an unfinished play's pins must resolve too."""
    _content(pinned, "ACT#add-0007", "V#20261201T090000Z")
    item = {"M": {"itemId": {"S": "i-01"}, "activityId": {"S": "tt-0003"}, "activityVersion": {"S": "20261202T0900Z"}}}
    for sk, status in (("PLAY#p1", "IN_PROGRESS"), ("PLAY#p2", "FINISHED")):
        pinned.put_item(
            TableName=TABLE,
            Item={"pk": {"S": f"U#{SUB}"}, "sk": {"S": sk}, "status": {"S": status}, "items": {"L": [item]}},
        )
    code, text = _run(verify_pins, pinned, ["--content-table", CONTENT, "--game-table", TABLE], capsys)
    assert code == verify_pins.EXIT_UNRESOLVED
    assert "plays in progress: 1\ntheir slots and items: 3" in text
    assert "tt-0003@20261202T0900Z" in text
