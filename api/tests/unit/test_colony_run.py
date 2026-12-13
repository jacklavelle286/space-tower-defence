"""Colony Run on the server (scope-platform-game.md sections 3.2 and 6, PD11; PG2): a play is one level, and it is a
play like any other. It draws up to 12 questions (a level's gates and crystals, with spares) of every type the panel
draws except typed answers, which need a keyboard; the answers are judged again by the server and count in SUM# (the
exit criterion), and the best is the most right answers in one level (the stars).

PG4 (PD6): a second player is a guest with a school year. R77's `guest` draws questions for that year too, kept on the
play as the guest's (`g-01` ...), judged in the browser only and never counted: R79 refuses them, and nothing of the
guest reaches SUM#, GAME or the progress page."""

from __future__ import annotations

from typing import Any

import pytest
from runs_harness import RunsApi
from test_plays import PLAY_A, PLAY_B, ans, fixed, publish, send, start, summary

from shared.games import RULES, types_for

REGISTRY = {
    "kind": "games",
    "version": "g1",
    "games": [
        {
            "gameId": "colony-run",
            "enabled": True,
            "decks": [{"deckId": "adding", "title": "Adding", "schoolYears": [0], "topics": ["maths-add-to10"]}],
            "options": {},
            "assets": {},
        }
    ],
}


def bank() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for n in range(1, 11):
        items += fixed(f"ma-{n:04d}", "maths-add-to10")
    for n in range(11, 15):
        items += fixed(f"ma-{n:04d}", "maths-add-to10", kind="NUMBER_SELECT")
    for n in range(21, 27):
        items += fixed(f"ma-{n:04d}", "maths-add-to10", kind="TYPED")  # never in Colony Run: no keyboard on the sofa
    # Year 2 (band 7) only: what a Year 2 guest is asked.
    for n in range(31, 36):
        header, version = fixed(f"ma-{n:04d}", "maths-add-to10", min_age=7)
        items += [{**header, "maxAge": 8}, version]
    return items


@pytest.fixture
def api(ddb: Any, player_event: dict) -> RunsApi:
    harness = RunsApi(ddb, bank=bank())
    publish(REGISTRY)
    harness.profile(player_event)
    return harness


def test_the_rule_has_no_typed_answers_and_room_for_a_level() -> None:
    assert "TYPED" not in types_for("colony-run")
    assert set(types_for("colony-run")) >= {"MULTIPLE_CHOICE", "PICTURE_SELECT", "NUMBER_SELECT", "ARRANGE"}
    assert RULES["colony-run"].default >= 6 + 3  # six gates and three crystals at most in a level


def test_a_level_draws_twelve_questions_and_none_typed(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event, gameId="colony-run", deckId="adding")
    assert status == 201, body
    items = body["play"]["items"]
    assert len(items) == 12  # 14 drawable, 6 typed left out
    assert {item["interactionType"] for item in items} <= {"MULTIPLE_CHOICE", "NUMBER_SELECT"}


def test_the_answers_reach_the_record_and_the_stars_are_the_best(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event, gameId="colony-run", deckId="adding")
    items = body["play"]["items"]
    # Four gates: three right first time, one wrong then right. A crystal left alone is never asked.
    answers = [ans(items[0]["itemId"]), ans(items[1]["itemId"]), ans(items[2]["itemId"])]
    answers += [ans(items[3]["itemId"], "a"), ans(items[3]["itemId"], "b", n=2)]
    status, _ = send(api, player_event, answers)
    assert status == 200
    assert summary(api) == {"completed": 4, "succeeded": 4, "failed": 0}
    status, done = send(api, player_event, [], finish=True)
    assert status == 200 and done["play"]["score"] == {"answered": 4, "succeeded": 4, "failed": 0}
    status, me = api.call(player_event, "GET /api/me/progress", None)
    assert status == 200
    assert [(g["gameId"], g["bestScore"]) for g in me["games"]] == [("colony-run", 4)]


# --- PG4: the guest ----------------------------------------------------------------------------------------------


def test_a_guest_gets_questions_for_their_own_school_year(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event, gameId="colony-run", deckId="adding", guest={"schoolYear": 2})
    assert status == 201, body
    play = body["play"]
    assert len(play["items"]) == 12
    assert not {item["activityId"] for item in play["items"]} & {f"ma-{n:04d}" for n in range(31, 36)}
    guest = play["guest"]
    assert guest["schoolYear"] == 2
    # Year 2's five questions, numbered apart from the child's, each with what the browser needs to show and judge it.
    assert sorted(item["activityId"] for item in guest["items"]) == [f"ma-{n:04d}" for n in range(31, 36)]
    assert [item["itemId"] for item in guest["items"]] == [f"g-{n:02d}" for n in range(1, 6)]
    assert all(item["status"] == "UNRESOLVED" and item["attempts"] == [] for item in guest["items"])
    assert all(item["withdrawn"] is False and "answerSpecification" in item for item in guest["items"])
    stored = api.item(f"PLAY#{PLAY_A}")
    assert stored is not None and stored["guest"]["schoolYear"] == 2 and len(stored["guest"]["items"]) == 5
    assert "name" not in stored["guest"]


def test_a_replay_and_a_read_keep_the_guest(api: RunsApi, player_event: dict) -> None:
    _, first = start(api, player_event, gameId="colony-run", deckId="adding", guest={"schoolYear": 1})
    status, again = start(api, player_event, gameId="colony-run", deckId="adding", guest={"schoolYear": 1})
    assert status == 200 and again["play"]["guest"] == first["play"]["guest"]
    status, read = api.call(player_event, "GET /api/plays/{playId}", None, path={"playId": PLAY_A})
    assert status == 200 and read["play"]["guest"] == first["play"]["guest"]


def test_the_guests_answers_are_never_taken_or_counted(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event, gameId="colony-run", deckId="adding", guest={"schoolYear": 2})
    guest_item = body["play"]["guest"]["items"][0]["itemId"]
    status, refused = send(api, player_event, [ans(guest_item)])
    assert status == 400 and refused["error"]["code"] == "VALIDATION_FAILED"
    # The child's own answer counts; the guest's never reached the record.
    status, _ = send(api, player_event, [ans(body["play"]["items"][0]["itemId"])])
    assert status == 200
    status, done = send(api, player_event, [], finish=True)
    assert status == 200 and done["play"]["score"] == {"answered": 1, "succeeded": 1, "failed": 0}
    assert summary(api) == {"completed": 1, "succeeded": 1, "failed": 0}
    stored = api.item(f"PLAY#{PLAY_A}")
    assert stored is not None
    assert all(item["status"] == "UNRESOLVED" and item["attempts"] == [] for item in stored["guest"]["items"])


def test_a_guest_whose_year_has_no_questions_still_plays(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event, gameId="colony-run", deckId="adding", guest={"schoolYear": 5})
    assert status == 201, body
    assert body["play"]["guest"] == {"schoolYear": 5, "items": []}


def test_only_colony_run_takes_a_guest(api: RunsApi, player_event: dict) -> None:
    publish(
        {
            **REGISTRY,
            "games": [
                *REGISTRY["games"],
                {
                    "gameId": "flashcards",
                    "enabled": True,
                    "decks": [
                        {"deckId": "adding", "title": "Adding", "schoolYears": [0], "topics": ["maths-add-to10"]}
                    ],
                    "options": {},
                    "assets": {},
                },
            ],
        }
    )
    status, body = start(
        api, player_event, play_id=PLAY_B, gameId="flashcards", deckId="adding", guest={"schoolYear": 1}
    )
    assert status == 400 and body["error"]["details"] == [{"field": "guest", "rule": "not-allowed"}]
    status, body = start(api, player_event, gameId="colony-run", deckId="adding", guest={"schoolYear": 6})
    assert status == 400 and body["error"]["code"] == "VALIDATION_FAILED"
    status, body = start(
        api, player_event, gameId="colony-run", deckId="adding", guest={"schoolYear": 1, "name": "Pip"}
    )
    assert status == 400 and body["error"]["code"] == "VALIDATION_FAILED"
