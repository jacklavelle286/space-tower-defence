"""admin-api's astronaut routes (Stage AS, AS3; ADR-0059): R72-R76 on moto. The live ruleset is the released game data
(r1 here, whose only class is Nova: so only a one-alien astronaut can be made); made astronauts are ASTRONAUT items;
publish queues the game-data publisher (faked here; its own tests are test_publish_astronaut.py)."""

from __future__ import annotations

from typing import Any

import pytest
from test_admin_api import SUB, Admin
from test_gamedata_admin import FakePublisher
from test_planet_admin import picture

from shared.pictures import picture_users

ART = [["lib-" + f"{n}{k}" * 16 for k in range(1, 9)] for n in range(1, 4)]
CARDS = ["lib-" + "c1" * 16, "lib-" + "c2" * 16]
ZAP = {
    "astronautId": "zap",
    "name": "Zap",
    "role": "Spark Scout",
    "attack": "single",
    "unlockAfterWave": 0,
    "deployCap": None,
    "levels": [
        {"cost": 50, "range": 2.5, "period": 1.0, "damage": 10},
        {"cost": 60, "range": 2.5, "period": 0.6, "damage": 10},
        {"cost": 150, "range": 3.0, "period": 0.6, "damage": 16},
    ],
}
FIELDS = {k: v for k, v in ZAP.items() if k != "astronautId"}
TICKS = {"friendly": True, "levelsLookRight": True, "statsFitTheLook": True}


@pytest.fixture
def api(ddb: Any, player_event: dict[str, Any]) -> Admin:
    admin = Admin(ddb, player_event)
    admin.publisher = FakePublisher()
    admin.release_game_data()  # r1, luna-1-c1
    for p in [*(p for frames in ART for p in frames), *CARDS]:
        picture(admin.table, p, "astronaut")
    return admin


def test_make_list_change_and_delete_a_draft_astronaut(api: Admin) -> None:
    status, body = api.call("POST /api/admin/astronauts", ZAP)
    assert status == 201
    assert body["astronaut"] == {
        **ZAP,
        "art": [[], [], []],
        "cards": [],
        "status": "DRAFT",
        "updatedAt": body["astronaut"]["updatedAt"],
    }
    status, listed = api.call("GET /api/admin/astronauts")
    assert status == 200 and listed["rulesetVersion"] == "r1"
    nova = listed["game"][0]
    assert len(listed["game"]) == 1 and (nova["classId"], nova["attack"], nova["builtIn"], nova["made"]) == (
        "nova",
        "single",
        True,
        False,
    )
    assert nova["levels"][0] == {"cost": 50, "range": 2.5, "period": 1.0, "damage": 10}
    assert set(listed["bounds"]["shapes"]) == {"single"}
    assert [a["astronautId"] for a in listed["astronauts"]] == ["zap"]
    change = {**FIELDS, "name": "Zappy", "art": [ART[0], [], []], "cards": CARDS}
    status, body = api.call("PUT /api/admin/astronauts/{id}", change, id="zap")
    assert status == 200
    assert (body["astronaut"]["name"], body["astronaut"]["art"], body["astronaut"]["cards"]) == (
        "Zappy",
        [ART[0], [], []],
        CARDS,
    )
    assert picture_users(api.table, ART[0][3]) == ["astronaut:zap"]
    assert picture_users(api.table, CARDS[1]) == ["astronaut:zap"]
    assert api.call("DELETE /api/admin/astronauts/{id}", id="zap") == (200, {"deleted": "zap"})
    assert api.call("GET /api/admin/astronauts")[1]["astronauts"] == []


def test_an_astronaut_stays_inside_the_bounds_from_the_six(api: Admin) -> None:
    sharp = [{**ZAP["levels"][0], "damage": 12}, *ZAP["levels"][1:]]
    status, body = api.call("POST /api/admin/astronauts", {**ZAP, "levels": sharp, "name": "Rex"})
    assert status == 400
    assert body["error"]["details"] == [
        {"field": "name", "rule": "initial"},
        {"field": "levels[0]", "rule": "too_good"},  # 12 is inside Nova's 10-16, but better value than Nova's level 1
    ]
    status, body = api.call("POST /api/admin/astronauts", {**ZAP, "attack": "blast"})
    assert status == 400 and body["error"]["details"] == [{"field": "attack", "rule": "enum"}]  # r1 has no blaster
    assert api.call("POST /api/admin/astronauts", {**ZAP, "astronautId": "Big"})[1]["error"]["details"] == [
        {"field": "astronautId", "rule": "pattern"}
    ]
    assert api.call("POST /api/admin/astronauts", {**ZAP, "astronautId": "nova"})[1]["error"]["details"] == [
        {"field": "astronautId", "rule": "exists"}
    ]
    assert api.call("POST /api/admin/astronauts", {**ZAP, "extra": 1})[1]["error"]["details"] == [
        {"field": "extra", "rule": "additionalProperties"}
    ]
    assert api.call("POST /api/admin/astronauts", ZAP)[0] == 201
    assert api.call("POST /api/admin/astronauts", ZAP)[0] == 400  # the same ID again


def test_the_art_is_approved_astronaut_pictures(api: Admin) -> None:
    api.call("POST /api/admin/astronauts", ZAP)
    wrong = "lib-" + "9" * 32
    picture(api.table, wrong, "alien")
    art = [[*ART[0][:7], wrong], [], []]
    status, body = api.call("PUT /api/admin/astronauts/{id}", {**FIELDS, "art": art, "cards": []}, id="zap")
    assert status == 400 and body["error"]["details"] == [{"field": "art[0][7]", "rule": "approved_astronaut_picture"}]
    status, body = api.call("PUT /api/admin/astronauts/{id}", {**FIELDS, "art": [ART[0]], "cards": []}, id="zap")
    assert status == 400 and body["error"]["details"] == [{"field": "art", "rule": "levels"}]


def test_publish_needs_every_level_drawn_and_the_ticks_then_queues_the_publisher(api: Admin) -> None:
    api.call("POST /api/admin/astronauts", ZAP)
    status, body = api.call("POST /api/admin/astronauts/{id}/publish", {"ticks": TICKS}, id="zap")
    assert status == 400 and body["error"]["details"] == [{"field": "art", "rule": "frames"}]
    api.call("PUT /api/admin/astronauts/{id}", {**FIELDS, "art": ART, "cards": CARDS}, id="zap")
    status, body = api.call(
        "POST /api/admin/astronauts/{id}/publish", {"ticks": {**TICKS, "friendly": False}}, id="zap"
    )
    assert status == 400 and body["error"]["details"] == [{"field": "ticks.friendly", "rule": "must_be_ticked"}]
    status, body = api.call("POST /api/admin/astronauts/{id}/publish", {"ticks": TICKS}, id="zap")
    assert status == 202 and body["astronaut"]["publish"]["state"] == "QUEUED"
    assert api.publisher.started == [{"action": "publishAstronaut", "astronautId": "zap", "by": SUB}]
    # While it is queued the draft cannot change.
    status, body = api.call("PUT /api/admin/astronauts/{id}", {**FIELDS, "art": ART, "cards": CARDS}, id="zap")
    assert status == 409 and body["error"]["details"]["code"] == "PUBLISHING"
