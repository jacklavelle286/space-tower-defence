"""The more-games contracts (MG0, docs/plan/scope-more-games.md): the registry and play schemas validate what they
should and refuse what they should, and their bounds are the same numbers as contracts/limits.json `games`."""

from __future__ import annotations

import copy
from typing import Any

import pytest

from shared.rules.contracts import LIMITS, SCHEMAS
from shared.rules.schema import validate

GAMES = LIMITS["games"]
PLAY_ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"
SESSION_ID = "0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d"

REGISTRY: dict[str, Any] = {
    "kind": "games",
    "version": "g1",
    "games": [
        {
            "gameId": "flashcards",
            "enabled": True,
            "decks": [
                {
                    "deckId": "times-2-5-10",
                    "title": "Times tables 2, 5, 10",
                    "schoolYears": [2, 3],
                    "topics": ["maths-times-tables-2-5-10"],
                }
            ],
            "options": {"deckSize": 10},
            "assets": {"card": ["lib-card-back-1"], "background": ["lib-moon-sky"]},
        },
        {
            "gameId": "word-lab",
            "enabled": False,
            "decks": [
                {
                    "deckId": "y2-spell",
                    "title": "Year 2 words",
                    "schoolYears": [2],
                    "topics": ["spelling-y2"],
                    "mode": "spell",
                }
            ],
            "options": {},
            "assets": {"alien": ["lib-bubbla"]},
        },
    ],
}


def _problems(schema: str, value: Any) -> list[dict[str, str]]:
    return validate(schema, value, root="$")


def test_the_game_ids_are_the_limits() -> None:
    assert SCHEMAS["games.schema.json"]["$defs"]["gameId"]["enum"] == GAMES["gameIds"]


@pytest.mark.parametrize("name", ["deckSize", "pairs", "countdownSeconds", "youngCountdownSeconds"])
def test_option_bounds_are_the_limits(name: str) -> None:
    bounds = SCHEMAS["games.schema.json"]["$defs"]["options"]["properties"][name]
    assert (bounds["minimum"], bounds["maximum"]) == (GAMES[name]["min"], GAMES[name]["max"])
    assert GAMES[name]["min"] <= GAMES[name]["default"] <= GAMES[name]["max"]


def test_the_answer_batch_and_attempts_are_the_limits() -> None:
    answers = SCHEMAS["play-answers.schema.json"]["properties"]["answers"]
    assert answers["maxItems"] == GAMES["answersPerBatch"]
    assert answers["items"]["properties"]["n"]["maximum"] == GAMES["attemptsPerItem"]


def test_a_registry_validates() -> None:
    assert _problems("games.schema.json", REGISTRY) == []


@pytest.mark.parametrize(
    "spoil",
    [
        lambda r: r["games"][0].update(gameId="colony-builder"),  # not one of the four (owner, B-6)
        lambda r: r["games"][0]["options"].update(deckSize=13),
        lambda r: r["games"][0]["decks"][0].update(schoolYears=[6]),
        lambda r: r["games"][0]["assets"].update(boss=["lib-x"]),  # a kind no game draws
        lambda r: r["games"][0]["assets"].update(card=["card-back-1"]),  # not a library ID
        lambda r: r["games"][1]["decks"][0].update(mode="sing"),
        lambda r: r.update(version="v1"),
        lambda r: r["games"][0].update(extra=True),
    ],
)
def test_a_bad_registry_is_refused(spoil: Any) -> None:
    registry = copy.deepcopy(REGISTRY)
    spoil(registry)
    assert _problems("games.schema.json", registry) != []


def test_play_start_validates_and_refuses() -> None:
    start = {
        "playId": PLAY_ID,
        "gameId": "rocket-countdown",
        "deckId": "bonds-10",
        "gamesVersion": "g1",
        "sessionId": SESSION_ID,
        "deviceLabel": "Kitchen laptop",
    }
    assert _problems("play-start.schema.json", start) == []
    assert _problems("play-start.schema.json", {**start, "takeover": True}) == []
    assert _problems("play-start.schema.json", {**start, "playId": "not-a-uuid"}) != []
    assert _problems("play-start.schema.json", {k: v for k, v in start.items() if k != "deckId"}) != []


def test_play_answers_validates_and_refuses() -> None:
    answer = {"itemId": "i-01", "n": 1, "answer": "12", "clientTime": "2026-12-08T09:30:00Z"}
    batch = {"sessionId": SESSION_ID, "generation": 3, "answers": [answer], "finish": True}
    assert _problems("play-answers.schema.json", batch) == []
    assert _problems("play-answers.schema.json", {**batch, "answers": [answer] * 21}) != []
    assert _problems("play-answers.schema.json", {**batch, "answers": [{**answer, "n": 4}]}) != []
    assert _problems("play-answers.schema.json", {**batch, "answers": [{**answer, "itemId": "N-001"}]}) != []
    assert _problems("play-answers.schema.json", {**batch, "answers": [{**answer, "answer": "Twelve!"}]}) != []
