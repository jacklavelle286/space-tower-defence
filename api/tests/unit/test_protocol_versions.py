"""Phase 62 (M5-06, G §9, spine S5.1, ADR-0058): op protocol versions.

- Every recorded batch in contracts/fixtures/protocol/ (the request bodies a released client sent, recorded by
  web/player/src/sync/protocolRecord.test.ts) is replayed as it was sent, against a fresh run with the recorded run ID
  and lease, and every op applies while its version is supported. A version below OLDEST_PROTOCOL gets 426.
- A newer version (only possible after a rollback) is 409 PROTOCOL_UNSUPPORTED before anything is read, even when its
  envelope would not fit this version's strict schema: the client holds its ops and retries, it never drops them.
- An older version than the server supports is 426 CLIENT_UPGRADE_REQUIRED, nothing read: the client reloads.
- Supported versions only grow: the oldest is at most one behind the current, and no recorded file is ever removed.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from runs_harness import MY_SESSION, RUN_A, RunsApi

from shared.runs import OLDEST_PROTOCOL, PROTOCOL_VERSION

OPS = "POST /api/runs/{runId}/ops"
PROTOCOL_FIXTURES = Path(__file__).resolve().parents[3] / "contracts" / "fixtures" / "protocol"
RECORDED = sorted(PROTOCOL_FIXTURES.glob("v*.json"))


def _envelope(version: Any, **changes: Any) -> dict[str, Any]:
    op = {
        "opId": "00000000-0000-4000-8000-000000000001",
        "expectedRevision": 0,
        "type": "SAVE_PREP",
        "payload": {"credits": 100, "placements": []},
        "clientTime": "2026-11-20T10:01:00Z",
    }
    return {"protocolVersion": version, "sessionId": MY_SESSION, "generation": 1, "ops": [op], **changes}


@pytest.fixture
def api(ddb: Any, player_event: dict) -> RunsApi:
    api = RunsApi(ddb)
    api.profile(player_event)
    return api


def test_every_version_from_the_oldest_to_the_current_has_a_recording() -> None:
    versions = {json.loads(path.read_text())["protocolVersion"] for path in RECORDED}
    assert set(range(OLDEST_PROTOCOL, PROTOCOL_VERSION + 1)) <= versions
    assert [path.name for path in RECORDED] == [f"v{v}.json" for v in sorted(versions)]  # one file per version
    assert PROTOCOL_VERSION - 1 <= OLDEST_PROTOCOL <= PROTOCOL_VERSION  # current and previous, never fewer


@pytest.mark.parametrize("path", RECORDED, ids=[p.stem for p in RECORDED])
def test_a_recorded_release_batch_is_accepted_as_it_was_sent(api: RunsApi, player_event: dict, path: Path) -> None:
    recorded = json.loads(path.read_text())
    assert recorded["release"].startswith("release-")  # a real release's client, not an unreleased one
    first = recorded["batches"][0]
    status, _ = api.create(player_event, run_id=first["runId"], session_id=first["body"]["sessionId"])
    assert status == 201
    for batch in recorded["batches"]:
        assert batch["body"]["protocolVersion"] == recorded["protocolVersion"]
        status, answer = api.call(player_event, OPS, batch["body"], run_id=batch["runId"])
        if recorded["protocolVersion"] < OLDEST_PROTOCOL:
            assert status == 426 and answer["error"]["code"] == "CLIENT_UPGRADE_REQUIRED"
            return
        assert status == 200, answer
        assert [r["result"] for r in answer["results"]] == ["APPLIED"] * len(batch["body"]["ops"])
    assert answer["run"]["phase"] == "BUILD" and answer["run"]["wave"] == 2  # N-001 answered: on to wave 2


def test_a_newer_version_is_409_before_its_envelope_is_checked(api: RunsApi, player_event: dict) -> None:
    assert api.create(player_event)[0] == 201
    api.ddb.calls.clear()
    # A newer client may send fields this version does not know; it is still "early", never "wrong" (G §9).
    status, answer = api.call(player_event, OPS, _envelope(PROTOCOL_VERSION + 1, newField=True), run_id=RUN_A)
    assert status == 409 and answer["error"]["code"] == "PROTOCOL_UNSUPPORTED"
    assert api.ddb.calls == []  # nothing read, nothing processed


def test_an_older_version_than_supported_is_426_client_upgrade_required(api: RunsApi, player_event: dict) -> None:
    assert api.create(player_event)[0] == 201
    api.ddb.calls.clear()
    status, answer = api.call(player_event, OPS, _envelope(OLDEST_PROTOCOL - 1, oldField=True), run_id=RUN_A)
    assert status == 426 and set(answer) == {"error"} and answer["error"]["code"] == "CLIENT_UPGRADE_REQUIRED"
    assert api.ddb.calls == []


@pytest.mark.parametrize("version", ["1", 1.5, True, None])
def test_a_protocol_version_that_is_not_an_integer_is_400(api: RunsApi, player_event: dict, version: Any) -> None:
    assert api.create(player_event)[0] == 201
    status, answer = api.call(player_event, OPS, _envelope(version), run_id=RUN_A)
    assert status == 400 and answer["error"]["code"] == "VALIDATION_FAILED"


def test_the_endless_route_checks_the_version_first_too(api: RunsApi, player_event: dict) -> None:
    assert api.create(player_event)[0] == 201
    body = _envelope(PROTOCOL_VERSION + 1)
    body["ops"][0] |= {"type": "CHOOSE_ENDLESS", "payload": {}}
    status, answer = api.call(player_event, "POST /api/runs/{runId}/endless", body, run_id=RUN_A)
    assert status == 409 and answer["error"]["code"] == "PROTOCOL_UNSUPPORTED"
