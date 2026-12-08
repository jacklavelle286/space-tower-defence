"""Rocket Countdown on the server (scope-more-games.md section 4, D4; MG5): a play pins its countdown at the start,
chosen by the child's own school year: Reception to Year 2 get the longer `youngCountdownSeconds`, older children
`countdownSeconds`, each the registry's option or its limits.json default. Every right answer is fuel: the server
counts it as any answer (D8), and the best is the most right answers in one play (GAME `bestScore`). The countdown
itself runs in the browser; the server never ends a play on time (no fail state)."""

from __future__ import annotations

import json
from typing import Any

import boto3
import pytest
from runs_harness import BUCKET, RunsApi
from test_plays import ans, fixed, send, start, stored_play
from test_template_runs import BONDS_TO_10, template_items

from shared.games import GAME_LIMITS, countdown_seconds
from shared.profile import FIRST_BAND

YOUNG = GAME_LIMITS["youngCountdownSeconds"]["default"]
OLDER = GAME_LIMITS["countdownSeconds"]["default"]


def test_the_countdown_by_school_year() -> None:
    reception, year2, year3, year5 = FIRST_BAND, FIRST_BAND + 2, FIRST_BAND + 3, FIRST_BAND + 5
    assert [countdown_seconds({}, band) for band in (reception, year2, year3, year5)] == [YOUNG, YOUNG, OLDER, OLDER]
    options = {"countdownSeconds": 45, "youngCountdownSeconds": 120}
    assert (countdown_seconds(options, year2), countdown_seconds(options, year3)) == (120, 45)
    assert countdown_seconds({"countdownSeconds": True}, year3) == OLDER  # a bool is not a number of seconds
    assert YOUNG > OLDER  # D4: the youngest get longer


def older_questions() -> list[dict[str, Any]]:
    """Number questions a Year 3 child (band 8) is given."""
    items: list[dict[str, Any]] = []
    for n in range(1, 9):
        header, version = fixed(f"ma-{n:04d}", "maths-times-tables-3-4-8", kind="NUMBER_SELECT")
        header["maxAge"] = 10
        version["activityPayload"] = {"numberSet": {"kind": "RANGE", "min": 0, "max": 20, "step": 1}, "display": "GRID"}
        items += [header, version]
    return items


REGISTRY = {
    "kind": "games",
    "version": "g1",
    "games": [
        {
            "gameId": "rocket-countdown",
            "enabled": True,
            "decks": [
                {"deckId": "bonds", "title": "Bonds to 10", "schoolYears": [0, 1, 2], "topics": ["maths-bonds-to10"]},
                {"deckId": "tables", "title": "Tables", "schoolYears": [3], "topics": ["maths-times-tables-3-4-8"]},
            ],
            "options": {"countdownSeconds": 45},
            "assets": {},
        }
    ],
}


@pytest.fixture
def api(ddb: Any, player_event: dict) -> RunsApi:
    harness = RunsApi(ddb, bank=template_items(BONDS_TO_10) + older_questions())
    s3 = boto3.client("s3", region_name="eu-west-2")
    s3.put_object(Bucket=BUCKET, Key="game-data/games/g1.json", Body=json.dumps(REGISTRY))
    s3.put_object(Bucket=BUCKET, Key="game-data/games/current.json", Body=json.dumps({"gamesVersion": "g1"}))
    return harness


def test_a_five_year_old_gets_the_young_countdown(api: RunsApi, player_event: dict) -> None:
    api.profile(player_event)  # a date of birth giving age 5: Reception's band
    status, body = start(api, player_event, gameId="rocket-countdown", deckId="bonds")
    assert status == 201, body
    assert body["play"]["countdownSeconds"] == YOUNG  # no young option in the registry: its default
    assert stored_play(api)["countdownSeconds"] == YOUNG
    assert len(body["play"]["items"]) > 6  # as many as the countdown may use: the template gives fresh instances
    status, again = api.call(player_event, "GET /api/plays/{playId}", None, path={"playId": body["play"]["playId"]})
    assert status == 200 and again["play"]["countdownSeconds"] == YOUNG  # a reload keeps the pinned countdown


def test_year_3_gets_the_registry_countdown(api: RunsApi, player_event: dict) -> None:
    status, _ = api.call(
        player_event, "PUT /api/me/profile", {"nickname": "Star Kid", "avatarId": "avatar-03", "schoolYear": 3}
    )
    assert status == 200
    status, body = start(api, player_event, gameId="rocket-countdown", deckId="tables")
    assert status == 201, body
    assert body["play"]["countdownSeconds"] == 45


def test_fuel_is_right_answers_and_the_best_is_kept(api: RunsApi, player_event: dict) -> None:
    api.profile(player_event)
    _, body = start(api, player_event, gameId="rocket-countdown", deckId="bonds")
    items = body["play"]["items"]
    right = [ans(item["itemId"], item["answerSpecification"]["accepted"][0]) for item in items[:3]]
    status, _ = send(api, player_event, right)
    assert status == 200
    # The countdown ended: the questions not reached never count.
    status, done = send(api, player_event, [], finish=True)
    assert status == 200 and done["play"]["score"] == {"answered": 3, "succeeded": 3, "failed": 0}
    assert "countdownSeconds" in done["play"]
    status, me = api.call(player_event, "GET /api/me/progress", None)
    assert status == 200
    assert [(g["gameId"], g["bestScore"]) for g in me["games"]] == [("rocket-countdown", 3)]
