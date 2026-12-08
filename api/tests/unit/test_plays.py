"""MG1: plays, one go at a game outside a run (scope-more-games.md section 3.2; ADR-0061), on moto.

The exit criterion first: a play's answers, judged again by the server, add to SUM# in one transaction; a second
device is fenced. Then start (selection by topic, pinned, replayed, refused), answers (order, replays, voids, races),
finish (GAME, CARD), reads, and resets.
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path
from typing import Any

import boto3
import pytest
from boto3.dynamodb.types import TypeSerializer
from conftest import TABLE
from runs_harness import BUCKET, MY_SESSION, OTHER_SESSION, OTHER_SUB, RunsApi, errors
from test_template_runs import BONDS_TO_10, template_items

from shared.games import BOX_DAYS, find_deck, parse_games
from shared.plays import card_updates, cards_view, not_due
from shared.selection.bank import Unit
from shared.selection.by_topic import choose_for_play

VERSION = "20261120T120000Z"
PLAY_A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"
PLAY_B = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"
START = "POST /api/plays"
READ = "GET /api/plays/{playId}"
ANSWER = "POST /api/plays/{playId}/answers"


def fixed(activity_id: str, topic: str, kind: str = "MULTIPLE_CHOICE", min_age: int = 5) -> list[dict[str, Any]]:
    """A published FIXED activity's header and version, as admin-api's publish writes them (the fields selection and
    the pack read). Every one accepts "b"."""
    header = {
        "pk": "ACT",
        "sk": activity_id,
        "subject": "maths",
        "topicId": topic,
        "rewardCategory": "NORMAL",
        "minAge": min_age,
        "maxAge": 6,
        "interactionType": kind,
        "authoringMode": "FIXED",
        "domainSize": 1,
        "state": "PUBLISHED",
        "publishedVersion": VERSION,
    }
    version = {
        "pk": f"ACT#{activity_id}",
        "sk": f"V#{VERSION}",
        "activityId": activity_id,
        "version": VERSION,
        "interactionType": kind,
        "prompt": {"text": f"Question {activity_id}"},
        "visualAssetReferences": [],
        "activityPayload": {"options": [{"id": "a", "text": "1"}, {"id": "b", "text": "2"}, {"id": "c", "text": "3"}]},
        "answerSpecification": {"accepted": ["b"]},
        "speechDefinitionReferences": {
            "prompt": {"speechId": f"sp-{activity_id}", "speechVersion": "1", "clipKey": "a" * 64}
        },
        "review": {"checklist": ["age-pitch"]},
        "definitionHash": "0" * 64,
    }
    return [header, version]


def bank() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for n in range(1, 9):
        items += fixed(f"ma-{n:04d}", "maths-add-to10")
    for n in range(11, 15):
        items += fixed(f"ma-{n:04d}", "maths-shapes-2d")
    items += fixed("ma-0020", "maths-add-to10", kind="ARRANGE")  # a type Flashcards cannot show
    items += fixed("ma-0030", "maths-add-to10", min_age=7)  # not for a five-year-old
    items += template_items(BONDS_TO_10)  # maths-bonds-to10, NUMBER_SELECT, 18 instances
    return items


REGISTRY = {
    "kind": "games",
    "version": "g1",
    "games": [
        {
            "gameId": "flashcards",
            "enabled": True,
            "decks": [
                {
                    "deckId": "adding",
                    "title": "Adding",
                    "schoolYears": [0, 1],
                    "topics": ["maths-add-to10", "maths-shapes-2d"],
                },
                {"deckId": "thin", "title": "Shapes", "schoolYears": [0], "topics": ["maths-shapes-2d"]},
            ],
            "options": {"deckSize": 6},
            "assets": {},
        },
        {
            "gameId": "rocket-countdown",
            "enabled": True,
            "decks": [{"deckId": "bonds", "title": "Bonds to 10", "schoolYears": [0], "topics": ["maths-bonds-to10"]}],
            "options": {},
            "assets": {},
        },
        {
            "gameId": "alien-match",
            "enabled": False,
            "decks": [{"deckId": "adding", "title": "Adding", "schoolYears": [0], "topics": ["maths-add-to10"]}],
            "options": {},
            "assets": {},
        },
    ],
}


def publish(registry: dict[str, Any] | None = REGISTRY, pointer: str | None = "g1") -> None:
    s3 = boto3.client("s3", region_name="eu-west-2")
    if registry is not None:
        s3.put_object(Bucket=BUCKET, Key=f"game-data/games/{registry['version']}.json", Body=json.dumps(registry))
    if pointer is not None:
        s3.put_object(Bucket=BUCKET, Key="game-data/games/current.json", Body=json.dumps({"gamesVersion": pointer}))


@pytest.fixture
def api(ddb: Any, player_event: dict) -> RunsApi:
    harness = RunsApi(ddb, bank=bank())
    publish()
    harness.profile(player_event)
    return harness


def start_body(play_id: str = PLAY_A, session: str = MY_SESSION, **changes: Any) -> dict[str, Any]:
    body = {
        "playId": play_id,
        "gameId": "flashcards",
        "deckId": "adding",
        "gamesVersion": "g1",
        "sessionId": session,
        "deviceLabel": "Kitchen laptop",
        **changes,
    }
    return {k: v for k, v in body.items() if v is not None}


def start(api: RunsApi, event: dict, **changes: Any) -> tuple[int, Any]:
    return api.call(event, START, start_body(**changes))


def send(
    api: RunsApi,
    event: dict,
    answers: list[dict[str, Any]],
    *,
    play_id: str = PLAY_A,
    finish: bool | None = None,
    generation: int = 1,
    session: str = MY_SESSION,
) -> tuple[int, Any]:
    body: dict[str, Any] = {"sessionId": session, "generation": generation, "answers": answers}
    if finish is not None:
        body["finish"] = finish
    return api.call(event, ANSWER, body, path={"playId": play_id})


def ans(item_id: str, answer: str = "b", n: int = 1) -> dict[str, Any]:
    return {"itemId": item_id, "n": n, "answer": answer, "clientTime": "2026-11-20T10:00:01Z"}


def summary(api: RunsApi, topic: str = "maths-add-to10") -> dict[str, int] | None:
    item = api.item(f"SUM#maths#{topic}")
    return None if item is None else {k: int(item[k]) for k in ("completed", "succeeded", "failed")}


def stored_play(api: RunsApi, play_id: str = PLAY_A) -> dict[str, Any]:
    play = api.item(f"PLAY#{play_id}")
    assert play is not None
    return play


# --- Exit criterion -------------------------------------------------------------------------------------------------


def test_answers_judged_again_by_the_server_add_to_the_record_and_a_second_device_is_fenced(
    api: RunsApi, player_event: dict
) -> None:
    status, started = start(api, player_event)
    assert status == 201
    first = started["play"]["items"][0]
    # The browser judged "a" right; the body has no verdict to send, and the server's is what counts.
    status, body = send(api, player_event, [ans(first["itemId"], "a")])
    assert status == 200
    assert body["results"] == [
        {"itemId": first["itemId"], "n": 1, "result": "APPLIED", "correct": False, "itemStatus": "UNRESOLVED"}
    ]
    assert summary(api, first["topicId"]) is None  # not resolved yet: nothing counted
    status, body = send(api, player_event, [ans(first["itemId"], "b", n=2)])
    assert body["results"][0]["itemStatus"] == "SUCCEEDED"
    assert summary(api, first["topicId"]) == {"completed": 1, "succeeded": 1, "failed": 0}

    # Another device takes the lease over (generation 2): this device's next batch is fenced, nothing written.
    api.set_session(sessionId=OTHER_SESSION, generation=2, leaseExpiresAt="2026-11-20T10:05:00Z", released=False)
    second = started["play"]["items"][1]
    status, body = send(api, player_event, [ans(second["itemId"])])
    assert status == 409 and body["error"]["code"] == "STALE_SESSION"
    assert stored_play(api)["items"][1]["attempts"] == []
    assert summary(api, first["topicId"]) == {"completed": 1, "succeeded": 1, "failed": 0}


def test_a_body_cannot_carry_the_browsers_verdict(api: RunsApi, player_event: dict) -> None:
    start(api, player_event)
    status, body = send(api, player_event, [{**ans("i-01"), "correct": True}])
    assert status == 400
    assert {"field": "answers[0]", "rule": "additionalProperties"} in errors(body)


# --- Start (R77) ----------------------------------------------------------------------------------------------------


def test_start_pins_the_decks_questions_and_claims_the_lease(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event)
    assert status == 201
    play, session = body["play"], body["session"]
    assert session["sessionId"] == MY_SESSION and session["generation"] == 1
    assert play["status"] == "IN_PROGRESS" and play["gameId"] == "flashcards" and play["deckId"] == "adding"
    assert play["score"] == {"answered": 0, "succeeded": 0, "failed": 0}
    items = play["items"]
    assert [i["itemId"] for i in items] == ["i-01", "i-02", "i-03", "i-04", "i-05", "i-06"]  # deckSize 6
    assert {i["topicId"] for i in items} == {"maths-add-to10", "maths-shapes-2d"}  # round-robin over the topics
    assert not {i["activityId"] for i in items} & {"ma-0020", "ma-0030"}  # wrong type; wrong age
    assert len({i["activityId"] for i in items}) == 6
    entry = items[0]
    # The pack's allow-listed definition (G R10), so the browser can show and judge it; no review or speech text.
    assert entry["prompt"]["text"].startswith("Question ") and entry["answerSpecification"] == {"accepted": ["b"]}
    assert entry["clips"] == {"prompt": "a" * 64}
    assert entry["status"] == "UNRESOLVED" and entry["attempts"] == [] and entry["withdrawn"] is False
    assert set(entry["presentation"]) == {"optionOrder"}
    assert not {"review", "definitionHash", "speechDefinitionReferences"} & set(entry)

    stored = stored_play(api)
    assert stored["gamesVersion"] == "g1" and stored["ageBand"] == 5 and stored["difficulty"] == "EASY"
    assert [i["activityVersion"] for i in stored["items"]] == [VERSION] * 6
    lease = api.item("SESSION")
    assert lease["runId"] == PLAY_A and lease["sessionId"] == MY_SESSION  # the lease names the play (information only)


def test_a_repeated_start_returns_the_same_play_without_choosing_again(api: RunsApi, player_event: dict) -> None:
    _, first = start(api, player_event)
    status, again = start(api, player_event)
    assert status == 200
    assert again["play"]["items"] == first["play"]["items"]
    assert again["session"]["generation"] == 1
    assert api.seeds == 1


def test_a_live_lease_elsewhere_refuses_a_start(api: RunsApi, player_event: dict) -> None:
    api.set_session(sessionId=OTHER_SESSION, generation=4, leaseExpiresAt="2026-11-20T10:05:00Z", released=False)
    status, body = start(api, player_event)
    assert status == 409 and body["error"]["code"] == "ACTIVE_SESSION_ELSEWHERE"
    assert api.item(f"PLAY#{PLAY_A}") is None


def test_a_released_lease_is_taken_with_the_next_generation(api: RunsApi, player_event: dict) -> None:
    api.set_session(sessionId=OTHER_SESSION, generation=4, leaseExpiresAt="2026-11-20T09:00:00Z", released=True)
    status, body = start(api, player_event)
    assert status == 201 and body["session"]["generation"] == 5
    assert stored_play(api)["writerGeneration"] == 5


@pytest.mark.parametrize(
    ("changes", "status", "code"),
    [
        ({"gamesVersion": "g2"}, 409, "CONTENT_VERSION_UNSUPPORTED"),  # no such registry
        ({"gameId": "alien-match"}, 400, "VALIDATION_FAILED"),  # turned off
        ({"deckId": "spelling"}, 400, "VALIDATION_FAILED"),  # no such deck
        ({"gameId": "colony-builder"}, 400, "VALIDATION_FAILED"),  # not one of the four
        ({"deckId": "thin"}, 409, "CONTENT_UNAVAILABLE"),  # 4 questions for a deck of at least 6
        ({"difficulty": "HARD"}, 409, "CONTENT_UNAVAILABLE"),  # band 6: ma-0030 alone is not a deck
    ],
)
def test_start_refusals(api: RunsApi, player_event: dict, changes: dict, status: int, code: str) -> None:
    if changes.get("difficulty") == "HARD":
        api.raw.delete_item(TableName="test-content", Key={"pk": {"S": "ACT"}, "sk": {"S": "ma-0001"}})
        for n in range(2, 15):
            api.raw.update_item(
                TableName="test-content",
                Key={"pk": {"S": "ACT"}, "sk": {"S": f"ma-{n:04d}"}},
                UpdateExpression="SET #maxAge = :five",
                ExpressionAttributeNames={"#maxAge": "maxAge"},
                ExpressionAttributeValues={":five": {"N": "5"}},
            )
    got, body = start(api, player_event, **changes)
    assert (got, body["error"]["code"]) == (status, code)
    assert api.item(f"PLAY#{PLAY_A}") is None


def test_a_start_must_name_the_live_games_version(api: RunsApi, player_event: dict) -> None:
    publish({**REGISTRY, "version": "g2"}, pointer="g2")
    api.clock.now = api.clock.now.replace(minute=5)  # the pointer is cached for a minute
    api.reader._games_current = None
    status, body = start(api, player_event)  # still g1: the player re-reads the pointer and tries once more
    assert status == 409 and body["error"]["code"] == "CONTENT_VERSION_UNSUPPORTED"
    assert start(api, player_event, gamesVersion="g2")[0] == 201


def test_no_games_pointer_yet_refuses_every_start(ddb: Any, player_event: dict) -> None:
    harness = RunsApi(ddb, bank=bank())
    harness.profile(player_event)
    status, body = start(harness, player_event)
    assert status == 409 and body["error"]["code"] == "CONTENT_VERSION_UNSUPPORTED"


def test_a_template_deck_gets_different_instances_judged_against_each(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event, gameId="rocket-countdown", deckId="bonds")
    assert status == 201
    items = body["play"]["items"]
    assert len(items) == 18  # every instance of the template, fewer than the 60 a sprint asks for
    stored = stored_play(api)["items"]
    instances = {json.dumps(i["resolved"], sort_keys=True, default=str) for i in stored}
    assert len(instances) == 18
    right = items[0]["answerSpecification"]["accepted"][0]
    wrong = next(str(n) for n in range(11) if str(n) != right)
    _, result = send(api, player_event, [ans(items[0]["itemId"], right), ans(items[1]["itemId"], wrong)])
    assert [r["correct"] for r in result["results"]] == [True, False]


# --- Answers (R79) --------------------------------------------------------------------------------------------------


def test_a_replayed_batch_changes_nothing(api: RunsApi, player_event: dict) -> None:
    start(api, player_event)
    _, first = send(api, player_event, [ans("i-01"), ans("i-02", "a")])
    revision = int(stored_play(api)["revision"])
    _, again = send(api, player_event, [ans("i-01"), ans("i-02", "a")])
    assert [r["result"] for r in again["results"]] == ["ALREADY_APPLIED", "ALREADY_APPLIED"]
    assert [r["correct"] for r in again["results"]] == [True, False]
    assert int(stored_play(api)["revision"]) == revision == 1
    assert first["play"]["revision"] == 1


def test_three_wrong_answers_fail_an_item_and_count_once(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event)
    item = body["play"]["items"][0]
    send(api, player_event, [ans(item["itemId"], "a"), ans(item["itemId"], "c", n=2)])
    _, result = send(api, player_event, [ans(item["itemId"], "a", n=3)])
    assert result["results"][0]["itemStatus"] == "FAILED"
    assert summary(api, item["topicId"]) == {"completed": 1, "succeeded": 0, "failed": 1}
    _, result = send(api, player_event, [ans("i-02"), ans("i-02", n=2)])  # right first; then a second try
    assert status_of(result) == [("APPLIED", None), ("REJECTED", "ITEM_RESOLVED")]


def status_of(body: dict) -> list[tuple[str, str | None]]:
    return [(r["result"], r.get("code")) for r in body["results"]]


def test_out_of_order_and_unknown_items_are_rejected_without_stopping_the_batch(
    api: RunsApi, player_event: dict
) -> None:
    start(api, player_event)
    _, body = send(api, player_event, [ans("i-01", n=2), ans("i-42"), ans("i-02")])
    assert status_of(body) == [("REJECTED", "OUT_OF_ORDER"), ("REJECTED", "ITEM_NOT_FOUND"), ("APPLIED", None)]


def test_a_withdrawn_version_voids_the_item_and_counts_nothing(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event)
    item = body["play"]["items"][0]
    api.raw.update_item(
        TableName="test-content",
        Key={"pk": {"S": f"ACT#{item['activityId']}"}, "sk": {"S": f"V#{VERSION}"}},
        UpdateExpression="SET #w = :w",
        ExpressionAttributeNames={"#w": "withdrawn"},
        ExpressionAttributeValues={":w": {"M": {"reason": {"S": "test"}}}},
    )
    _, result = send(api, player_event, [ans(item["itemId"])])
    assert result["results"][0] == {
        "itemId": item["itemId"],
        "n": 1,
        "result": "APPLIED",
        "outcome": "VOIDED",
        "itemStatus": "VOIDED",
    }
    assert summary(api, item["topicId"]) is None
    _, read = api.call(player_event, READ, path={"playId": PLAY_A})
    assert read["play"]["items"][0]["withdrawn"] is True and "prompt" not in read["play"]["items"][0]


def test_a_batch_that_loses_a_race_reads_again_and_answers_already_applied(api: RunsApi, player_event: dict) -> None:
    start(api, player_event)

    def the_other_request_lands_first() -> None:
        api.ddb.before_transact = None
        assert send(api, player_event, [ans("i-01")])[0] == 200

    api.ddb.before_transact = the_other_request_lands_first
    status, body = send(api, player_event, [ans("i-01")])
    assert status == 200 and status_of(body) == [("ALREADY_APPLIED", None)]
    assert summary(api, stored_play(api)["items"][0]["topicId"])["completed"] == 1


def test_a_busy_table_three_times_is_throttled(api: RunsApi, player_event: dict) -> None:
    start(api, player_event)
    busy = {"Error": {"Code": "ThrottlingException", "Message": "busy"}}
    api.ddb.transact_failures = [busy, busy, busy]
    status, body = send(api, player_event, [ans("i-01")])
    assert status == 503 and body["error"]["code"] == "THROTTLED"
    assert stored_play(api)["items"][0]["attempts"] == []


def test_answers_to_a_missing_or_another_childs_play_are_not_found(api: RunsApi, player_event: dict) -> None:
    start(api, player_event)
    assert send(api, player_event, [ans("i-01")], play_id=PLAY_B)[0] == 404
    api.profile(player_event, sub=OTHER_SUB)
    status, _ = api.call(player_event, READ, path={"playId": PLAY_A}, sub=OTHER_SUB)
    assert status == 404


# --- Finish ---------------------------------------------------------------------------------------------------------


def test_finish_fails_tried_items_closes_the_play_and_keeps_the_best(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event)
    ids = [i["itemId"] for i in body["play"]["items"]]
    send(api, player_event, [ans(ids[0]), ans(ids[1]), ans(ids[2], "a")])
    status, done = send(api, player_event, [ans(ids[3])], finish=True)
    assert status == 200
    assert done["play"]["status"] == "FINISHED" and done["play"]["finishedAt"] == "2026-11-20T10:00:00Z"
    assert done["play"]["score"] == {"answered": 4, "succeeded": 3, "failed": 1}  # ids[4], ids[5] never tried
    stored = stored_play(api)
    assert [i["status"] for i in stored["items"]] == [
        "SUCCEEDED",
        "SUCCEEDED",
        "FAILED",
        "SUCCEEDED",
        "UNRESOLVED",
        "UNRESOLVED",
    ]
    counted = [summary(api, t) for t in ("maths-add-to10", "maths-shapes-2d")]
    assert sum(c["completed"] for c in counted if c) == 4
    game = api.item("GAME#flashcards")
    assert (int(game["plays"]), int(game["bestScore"]), game["lastPlayedAt"]) == (1, 3, "2026-11-20T10:00:00Z")

    # Finished: answers are refused, a finish again changes nothing, a start with its playId is 409.
    _, late = send(api, player_event, [ans(ids[4])], finish=True)
    assert status_of(late) == [("REJECTED", "PLAY_FINISHED")]
    assert int(api.item("GAME#flashcards")["plays"]) == 1
    status, refused = start(api, player_event)
    assert status == 409 and refused["error"]["code"] == "PLAY_FINISHED"

    # A worse second play adds a play and keeps the best.
    assert start(api, player_event, play_id=PLAY_B)[0] == 201
    send(api, player_event, [ans("i-01", "a", n=1)], play_id=PLAY_B, finish=True)
    game = api.item("GAME#flashcards")
    assert (int(game["plays"]), int(game["bestScore"])) == (2, 3)


def test_flashcards_boxes_move_up_on_a_first_try_and_back_to_one_otherwise(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event)
    items = body["play"]["items"]
    send(
        api,
        player_event,
        [ans(items[0]["itemId"]), ans(items[1]["itemId"], "a"), ans(items[1]["itemId"], n=2)],
        finish=True,
    )
    up, down = api.item(f"CARD#{items[0]['activityId']}"), api.item(f"CARD#{items[1]['activityId']}")
    assert (int(up["box"]), up["dueAt"]) == (2, "2026-11-21T10:00:00Z")  # box 2: one day
    assert (int(down["box"]), down["dueAt"]) == (1, "2026-11-20T10:00:00Z")  # box 1: due again at once
    assert api.item(f"CARD#{items[2]['activityId']}") is None  # never tried: no card

    # The next play: right first time again moves it to box 3 (three days).
    api.clock.now = api.clock.now.replace(day=21)
    play = stored_play(api)
    play["sk"] = f"PLAY#{PLAY_B}"
    play["status"] = "IN_PROGRESS"
    play.pop("finishedAt")
    play["revision"] = 0
    for item in play["items"]:
        item["status"], item["attempts"] = "UNRESOLVED", []
    api.raw.put_item(TableName=TABLE, Item={k: TypeSerializer().serialize(v) for k, v in play.items()})
    send(api, player_event, [ans(items[0]["itemId"])], play_id=PLAY_B, finish=True)
    card = api.item(f"CARD#{items[0]['activityId']}")
    assert (int(card["box"]), card["dueAt"]) == (3, "2026-11-24T10:00:00Z")


def test_a_flashcards_deck_draws_cards_not_due_last_and_says_each_cards_box(api: RunsApi, player_event: dict) -> None:
    """MG3 exit criteria: a missed card comes back (box 1, due at once), a known card is due on a later day, and
    until then the next deck draws the others first."""
    _, body = start(api, player_event)
    items = body["play"]["items"]
    assert {item["box"] for item in items} == {1}  # never seen: box 1
    known, missed = items[0], items[1]
    _, done = send(
        api,
        player_event,
        [ans(known["itemId"]), ans(missed["itemId"], "a"), ans(missed["itemId"], n=2)],
        finish=True,
    )
    assert done["cards"] == [
        {"activityId": a, "box": b, "dueAt": d}
        for a, b, d in sorted(
            [
                (known["activityId"], 2, "2026-11-21T10:00:00Z"),  # a later day
                (missed["activityId"], 1, "2026-11-20T10:00:00Z"),  # due again at once
            ]
        )
    ]

    # The same day: twelve questions in the deck's topics, six drawn; the known card is not due, so it is left out.
    _, again = start(api, player_event, play_id=PLAY_B)
    drawn = {item["activityId"]: item["box"] for item in again["play"]["items"]}
    assert known["activityId"] not in drawn
    assert drawn.get(missed["activityId"], 1) == 1
    _, reread = api.call(player_event, READ, path={"playId": PLAY_A})  # a finished play: the boxes now
    assert {i["activityId"]: i["box"] for i in reread["play"]["items"][:2]} == {
        known["activityId"]: 2,
        missed["activityId"]: 1,
    }


def test_progress_lists_each_game_finished(api: RunsApi, player_event: dict) -> None:
    _, before = api.call(player_event, "GET /api/me/progress")
    assert before["games"] == []
    start(api, player_event)
    send(api, player_event, [ans("i-01"), ans("i-02")], finish=True)
    _, after = api.call(player_event, "GET /api/me/progress")
    assert after["games"] == [
        {"gameId": "flashcards", "plays": 1, "bestScore": 2, "lastPlayedAt": "2026-11-20T10:00:00Z"}
    ]


FIXTURE = json.loads((Path(__file__).parents[3] / "contracts/fixtures/flashcards/boxes.json").read_text())


@pytest.mark.parametrize("case", FIXTURE["cases"], ids=[c["name"] for c in FIXTURE["cases"]])
def test_box_rules_follow_the_shared_fixture(case: dict[str, Any]) -> None:
    now = datetime.fromisoformat(FIXTURE["now"])
    item = {
        "activityId": "ma-0001",
        "status": case["status"],
        "attempts": [{"n": n, "correct": right} for n, right in enumerate(case["attempts"], start=1)],
    }
    cards = {} if case["box"] is None else {"ma-0001": {"activityId": "ma-0001", "box": case["box"]}}
    assert cards_view(card_updates([item], cards, now=now)) == [{"activityId": "ma-0001", **case["expect"]}]


def test_box_rules_skip_an_unplayed_card_and_match_the_limits() -> None:
    unplayed = FIXTURE["unplayed"]
    item = {"activityId": "ma-0001", "status": unplayed["status"], "attempts": []}
    assert card_updates([item], {"ma-0001": {"box": unplayed["box"]}}, now=datetime.fromisoformat(FIXTURE["now"])) == []
    limits = json.loads((Path(__file__).parents[3] / "contracts/limits.json").read_text())
    assert list(BOX_DAYS) == limits["games"]["flashcardBoxDays"]


def test_cards_due_later_are_the_ones_dated_after_now() -> None:
    now = datetime.fromisoformat("2026-11-21T10:00:00Z")
    cards = [
        {"activityId": "a", "dueAt": "2026-11-21T10:00:00Z"},  # due now
        {"activityId": "b", "dueAt": "2026-11-21T10:00:01Z"},
        {"activityId": "c", "dueAt": "2026-11-24T10:00:00Z"},
        {"activityId": "d"},  # no date: due
    ]
    assert not_due(cards, now) == {"b", "c"}


def test_a_sprint_writes_no_cards(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event, gameId="rocket-countdown", deckId="bonds")
    item = body["play"]["items"][0]
    send(api, player_event, [ans(item["itemId"], item["answerSpecification"]["accepted"][0])], finish=True)
    assert api.items("CARD#") == []
    assert int(api.item("GAME#rocket-countdown")["bestScore"]) == 1


# --- Read (R78) -----------------------------------------------------------------------------------------------------


def test_read_shows_the_recorded_answers_for_a_reload(api: RunsApi, player_event: dict) -> None:
    start(api, player_event)
    send(api, player_event, [ans("i-01", "a"), ans("i-02")])
    status, body = api.call(player_event, READ, path={"playId": PLAY_A})
    assert status == 200
    first, second = body["play"]["items"][:2]
    assert first["attempts"] == [{"n": 1, "answer": "a", "correct": False}] and first["status"] == "UNRESOLVED"
    assert second["status"] == "SUCCEEDED"
    assert body["play"]["score"] == {"answered": 1, "succeeded": 1, "failed": 0}
    assert "recordedAt" not in json.dumps(body)  # the view names its fields


def test_read_refuses_a_malformed_play_id(api: RunsApi, player_event: dict) -> None:
    status, body = api.call(player_event, READ, path={"playId": "not-a-uuid"})
    assert status == 400 and errors(body) == [{"field": "playId", "rule": "pattern"}]


# --- Resets ---------------------------------------------------------------------------------------------------------


def test_resets_remove_plays_games_and_cards(api: RunsApi, player_event: dict) -> None:
    start(api, player_event)
    send(api, player_event, [ans("i-01")], finish=True)
    assert api.items("CARD#") and api.items("SUM#") and api.item("GAME#flashcards")
    reset = {"type": "LEARNING_HISTORY", "confirm": "LEARNING_HISTORY"}
    assert api.call(player_event, "POST /api/me/resets", reset)[0] == 200
    assert api.items("CARD#") == [] and api.items("SUM#") == []
    assert api.item(f"PLAY#{PLAY_A}") is not None and api.item("GAME#flashcards") is not None
    reset = {"type": "WHOLE_PROFILE", "confirm": "WHOLE_PROFILE"}
    assert api.call(player_event, "POST /api/me/resets", reset)[0] == 200
    assert api.items("PLAY#") == [] and api.items("GAME#") == []


# --- Selection by topic (pure) --------------------------------------------------------------------------------------


def unit(activity_id: str, topic: str, kind: str = "NUMBER_SELECT", template: bool = False, size: int = 1) -> Unit:
    return Unit(activity_id, VERSION, "maths", topic, "NORMAL", kind, 0, template, size)


def test_choice_is_round_robin_over_topics_fixed_first_then_template_instances() -> None:
    units = [unit("a1", "t1"), unit("a2", "t1"), unit("b1", "t2"), unit("tt", "t2", template=True, size=3)]
    chosen = choose_for_play(units, ["t1", "t2"], ["NUMBER_SELECT"], 10, "00000000000000a1")
    assert sorted(u.activity_id for u in chosen) == [
        "a1",
        "a2",
        "b1",
        "tt",
        "tt",
        "tt",
    ]  # the template, 3 times at most
    topics = [u.topic_id for u in chosen[:4]]
    assert topics[0] != topics[1] and topics[2] != topics[3]  # alternating while both topics have units
    assert chosen == choose_for_play(units, ["t1", "t2"], ["NUMBER_SELECT"], 10, "00000000000000a1")


def test_choice_draws_the_later_cards_only_to_fill_the_deck() -> None:
    units = [unit("a1", "t1"), unit("a2", "t1"), unit("b1", "t2"), unit("b2", "t2")]
    seed = "00000000000000a1"
    assert choose_for_play(units, ["t1", "t2"], ["NUMBER_SELECT"], 4, seed, later=set()) == choose_for_play(
        units, ["t1", "t2"], ["NUMBER_SELECT"], 4, seed
    )
    later = {"a1", "b2"}
    chosen = [u.activity_id for u in choose_for_play(units, ["t1", "t2"], ["NUMBER_SELECT"], 3, seed, later=later)]
    assert sorted(chosen[:2]) == ["a2", "b1"] and chosen[2] in {"a1", "b2"}  # due first, then one not due
    every = choose_for_play(units, ["t1", "t2"], ["NUMBER_SELECT"], 6, seed, later={"a1", "a2", "b1", "b2"})
    assert sorted(u.activity_id for u in every) == ["a1", "a2", "b1", "b2"]  # all known: the deck still fills


def test_choice_keeps_to_the_decks_topics_and_the_games_types() -> None:
    units = [unit("a1", "t1"), unit("a2", "t1", kind="ARRANGE"), unit("c1", "t3")]
    assert [u.activity_id for u in choose_for_play(units, ["t1"], ["NUMBER_SELECT"], 5, "00")] == ["a1"]


def test_the_registry_reader_finds_decks_and_refuses_duplicates() -> None:
    registry = parse_games(REGISTRY, "g1")
    deck = find_deck(registry, "flashcards", "adding")
    assert deck is not None and deck.wanted == 6 and deck.minimum == 6
    assert deck.types == ("MULTIPLE_CHOICE", "PICTURE_SELECT", "NUMBER_SELECT", "TYPED")
    assert find_deck(registry, "alien-match", "adding") is None  # turned off
    sprint = find_deck(registry, "rocket-countdown", "bonds")
    assert sprint is not None and (sprint.wanted, sprint.minimum) == (60, 6)
    twice = {**REGISTRY, "games": [REGISTRY["games"][0], REGISTRY["games"][0]]}
    with pytest.raises(ValueError, match="listed twice"):
        parse_games(twice, "g1")
    with pytest.raises(ValueError, match="not the registry"):
        parse_games(REGISTRY, "g2")


def test_word_lab_types_follow_the_decks_mode() -> None:
    registry = {
        "kind": "games",
        "version": "g1",
        "games": [
            {
                "gameId": "word-lab",
                "enabled": True,
                "decks": [
                    {"deckId": "spell", "title": "Spell", "schoolYears": [2], "topics": ["s"], "mode": "spell"},
                    {"deckId": "dots", "title": "Dots", "schoolYears": [2], "topics": ["p"], "mode": "punctuate"},
                ],
                "options": {},
                "assets": {},
            }
        ],
    }
    parsed = parse_games(registry, "g1")
    assert find_deck(parsed, "word-lab", "spell").types == ("ARRANGE", "TYPED")
    assert find_deck(parsed, "word-lab", "dots").types == ()  # PUNCTUATE arrives in MG7
