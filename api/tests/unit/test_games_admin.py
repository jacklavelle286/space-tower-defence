"""admin-api's game registry routes (Stage MG, MG2; ADR-0061): R80-R82 on moto. The live registry is read through its
own pointer; the draft is GAMES/DRAFT; publish calls the game-data publisher (faked here; its own tests are
test_publish_games.py, which also hold the rules and Make it for me)."""

from __future__ import annotations

import json
from typing import Any

import pytest
from test_admin_api import SUB, Admin
from test_gamedata_admin import FakePublisher
from test_planet_admin import picture
from test_publish_games import ALIEN, BG, FLASHCARDS, bank
from test_tts import BUCKET

from shared.games import GAME_IDS
from shared.pictures import picture_users

GET, PUT, PUBLISH = "GET /api/admin/games", "PUT /api/admin/games", "POST /api/admin/games/publish"


@pytest.fixture
def api(ddb: Any, player_event: dict[str, Any]) -> Admin:
    admin = Admin(ddb, player_event)
    admin.publisher = FakePublisher()
    admin.release_game_data()
    for item in bank():
        admin.table.transact_write(
            [admin.table.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})]
        )
    for p in BG:
        picture(admin.table, p, "background")
    picture(admin.table, ALIEN, "alien")
    picture(admin.table, "lib-" + "d1" * 16, "background", state="DRAFT")
    return admin


def put_live(api: Admin, version: str, games: list[dict[str, Any]]) -> None:
    registry = {"kind": "games", "version": version, "games": games}
    api.s3.put_object(Bucket=BUCKET, Key=f"game-data/games/{version}.json", Body=json.dumps(registry).encode())
    api.s3.put_object(Bucket=BUCKET, Key="game-data/games/current.json", Body=json.dumps({"gamesVersion": version}))


def test_the_page_before_anything_is_published(api: Admin) -> None:
    status, body = api.call(GET)
    assert status == 200
    assert body["live"] is None and body["draft"] is None
    assert [r["gameId"] for r in body["rules"]] == list(GAME_IDS)
    flashcards = body["rules"][0]
    assert flashcards == {
        "gameId": "flashcards",
        "types": ["MULTIPLE_CHOICE", "PICTURE_SELECT", "NUMBER_SELECT", "TYPED"],
        "minimum": 6,
        "wantedOption": "deckSize",
        "wanted": 10,
        "options": {"deckSize": {"min": 6, "max": 12, "default": 10}},
        "assetKinds": ["background", "card"],
    }
    assert (body["rules"][1]["gameId"], body["rules"][1]["countTypes"]) == ("alien-match", ["CARD_PAIR"])
    assert "countTypes" not in flashcards
    assert body["rules"][3]["modeTypes"] == {"spell": ["ARRANGE", "TYPED"],
                                             "fix": ["MULTIPLE_CHOICE", "ARRANGE", "PUNCTUATE"],
                                             "punctuate": ["PUNCTUATE"]}  # fmt: skip
    assert (body["minItemsPerDeck"], body["assetsPerKindMax"], body["schoolYears"][0]) == (12, 20, "Reception")
    adding = next(t for t in body["topics"] if t["topicId"] == "maths-add-within10")
    assert adding["counts"] == {"0": {"MULTIPLE_CHOICE": 12}, "1": {"MULTIPLE_CHOICE": 12},
                                "3": {"MULTIPLE_CHOICE": 1}, "4": {"MULTIPLE_CHOICE": 1}}  # fmt: skip
    assert next(t for t in body["topics"] if t["topicId"] == "maths-shape-name-2d")["counts"]["0"] == {
        "MULTIPLE_CHOICE": 4
    }
    assert {kind: [p["id"] for p in found] for kind, found in body["pictures"].items()} == {
        "alien": [ALIEN],
        "background": BG,  # approved only: the draft picture is not offered
        "card": [],
        "rocket": [],
    }
    assert body["pictures"]["alien"][0]["url"].endswith(f"{ALIEN}.png")
    made = body["madeForMe"]
    assert [d["deckId"] for d in made["flashcards"]["decks"]] == ["maths-add-within10", "maths-bonds-to10"]
    assert made["flashcards"]["enabled"] is False
    assert made["word-lab"]["decks"][0]["mode"] == "spell"


def test_make_it_for_me_then_save_and_publish(api: Admin) -> None:
    made = api.call(GET)[1]["madeForMe"]
    games = [made[g] for g in GAME_IDS if made[g] is not None]
    status, saved = api.call(PUT, {"games": games, "revision": 0})
    assert status == 200 and saved["draft"]["revision"] == 1 and saved["draft"]["games"] == games
    status, refused = api.call(PUT, {"games": games, "revision": 0})  # another tab saved first
    assert status == 409 and refused["error"]["code"] == "DRAFT_CONFLICT"
    games[0]["enabled"] = True
    status, saved = api.call(PUT, {"games": games, "revision": 1})
    assert status == 200 and saved["draft"]["revision"] == 2
    assert api.call(GET)[1]["madeForMe"]["flashcards"]["enabled"] is True  # kept from the draft
    stored = api.table.get_item("GAMES", "DRAFT")
    assert stored is not None and stored["updatedBy"] == SUB
    assert picture_users(api.table, BG[0]) == ["games:draft"]

    api.publisher.answer = {"ok": True, "gamesVersion": "g1", "prev": None}
    assert api.call(PUBLISH, {"revision": 2}) == (200, {"gamesVersion": "g1", "prev": None})
    assert api.publisher.calls == [{"action": "publishGames", "revision": 2, "by": SUB}]
    api.publisher.answer = {"ok": False, "error": {"code": "BANK_NOT_READY", "message": "thin", "details": {}}}
    status, body = api.call(PUBLISH, {"revision": 2})
    assert status == 409 and body["error"]["code"] == "PUBLISH_REFUSED"
    assert body["error"]["details"]["code"] == "BANK_NOT_READY"


def test_a_save_keeps_what_the_publisher_recorded(api: Admin) -> None:
    api.call(PUT, {"games": [FLASHCARDS], "revision": 0})
    api.table.update_item(
        "GAMES", "DRAFT", update="SET #p = :p", names={"#p": "published"},
        values={":p": {"gamesVersion": "g1", "revision": 1, "at": "2026-12-08T10:00:00Z", "by": SUB}},
    )  # fmt: skip
    status, saved = api.call(PUT, {"games": [{**FLASHCARDS, "enabled": False}], "revision": 1})
    assert status == 200
    assert saved["draft"]["published"] == {"gamesVersion": "g1", "revision": 1, "at": "2026-12-08T10:00:00Z"}


def test_the_live_registry_is_read_through_its_own_pointer(api: Admin) -> None:
    put_live(api, "g3", [FLASHCARDS])
    assert api.call(GET)[1]["live"] == {"gamesVersion": "g3", "games": [FLASHCARDS]}
    api.s3.put_object(Bucket=BUCKET, Key="game-data/games/current.json", Body=b'{"gamesVersion": "nope"}')
    status, body = api.call(GET)
    assert status == 409 and body["error"]["code"] == "CONTENT_UNAVAILABLE"


@pytest.mark.parametrize(
    ("body", "details"),
    [
        ({"games": [FLASHCARDS]}, [{"field": "revision", "rule": "required"}]),
        ({"games": [FLASHCARDS], "revision": 0, "my-key": 1}, [{"field": "body", "rule": "additionalProperties"}]),
        ({"games": [FLASHCARDS], "revision": -1}, [{"field": "revision", "rule": "type"}]),
        ({"games": [{**FLASHCARDS, "zz": 1}], "revision": 0}, [{"field": "games[0]", "rule": "additionalProperties"}]),
        (
            {"games": [{**FLASHCARDS, "assets": {"background": [ALIEN]}}], "revision": 0},
            [{"field": "games[0].assets.background[0]", "rule": "approved_picture_of_kind"}],
        ),
        (
            {"games": [{**FLASHCARDS, "assets": {"background": ["lib-" + "d1" * 16]}}], "revision": 0},
            [{"field": "games[0].assets.background[0]", "rule": "approved_picture_of_kind"}],  # not approved
        ),
    ],
)
def test_a_bad_save_is_refused(api: Admin, body: dict[str, Any], details: list[dict[str, Any]]) -> None:
    status, answer = api.call(PUT, body)
    assert status == 400 and answer["error"]["details"] == details
    assert api.table.get_item("GAMES", "DRAFT") is None


def test_a_bad_publish_body_is_refused(api: Admin) -> None:
    assert api.call(PUBLISH, {"revision": "1"})[0] == 400
    assert api.call(PUBLISH, {"revision": 1, "x": 1})[0] == 400
    assert api.publisher.calls == []
