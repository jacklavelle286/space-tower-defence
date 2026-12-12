"""Colony Run on the server (scope-platform-game.md sections 3.2 and 6, PD11; PG2): a play is one level, and it is a
play like any other. It draws up to 12 questions (a level's gates and crystals, with spares) of every type the panel
draws except typed answers, which need a keyboard; the answers are judged again by the server and count in SUM# (the
exit criterion), and the best is the most right answers in one level (the stars)."""

from __future__ import annotations

from typing import Any

import pytest
from runs_harness import RunsApi
from test_plays import ans, fixed, publish, send, start, summary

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
