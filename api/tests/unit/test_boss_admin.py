"""admin-api's boss routes (Stage AB, AB4; ADR-0057): R66-R70 on moto. The live ruleset is the released game data
(r1, which has no bosses, here; its one alien is blob); made bosses are BOSS items; publish queues the game-data
publisher (faked here; its own tests are test_publish_boss.py)."""

from __future__ import annotations

from typing import Any

import pytest
from test_admin_api import SUB, Admin
from test_gamedata_admin import FakePublisher
from test_planet_admin import picture

from shared.bosses import boss_problems
from shared.pictures import picture_users

WALKS = [["lib-" + f"{p}{n}" * 16 for n in range(1, 7)] for p in range(1, 3)]
PHASES = [
    {"fromPct": 100, "name": "Stomp", "speedFactor": 1.0, "armour": 2, "onEnter": {"selfBubbles": 3}},
    {
        "fromPct": 50,
        "name": "Dash",
        "speedFactor": 1.3,
        "armour": 0,
        "onEnter": {"giveBubbles": {"layers": 1, "radius": 2.0}, "release": [{"type": "blob", "count": 4}]},
    },
]
GRUMBLE = {
    "bossId": "grumble",
    "name": "Grumble",
    "wave": 30,
    "hp": 1500,
    "speed": 0.45,
    "leak": 10,
    "bounty": 80,
    "phases": PHASES,
}
FIELDS = {k: v for k, v in GRUMBLE.items() if k != "bossId"}
TICKS = {"friendly": True, "phasesLookRight": True, "statsFitTheName": True}


@pytest.fixture
def api(ddb: Any, player_event: dict[str, Any]) -> Admin:
    admin = Admin(ddb, player_event)
    admin.publisher = FakePublisher()
    admin.release_game_data()  # r1, luna-1-c1
    for walk in WALKS:
        for frame in walk:
            picture(admin.table, frame, "boss")
    return admin


def test_make_list_change_and_delete_a_draft_boss(api: Admin) -> None:
    status, body = api.call("POST /api/admin/bosses", GRUMBLE)
    assert status == 201
    assert body["boss"] == {
        **GRUMBLE,
        "onDefeatRelease": [],
        "art": [[], []],
        "status": "DRAFT",
        "updatedAt": body["boss"]["updatedAt"],
    }
    status, listed = api.call("GET /api/admin/bosses")
    assert status == 200 and listed["rulesetVersion"] == "r1"
    assert listed["game"] == [] and [a["alienId"] for a in listed["aliens"]] == ["blob"]
    assert [b["bossId"] for b in listed["bosses"]] == ["grumble"]
    change = {**FIELDS, "name": "Grumble Two", "onDefeatRelease": [{"type": "blob", "count": 2}], "art": WALKS}
    status, body = api.call("PUT /api/admin/bosses/{id}", change, id="grumble")
    assert status == 200
    assert (body["boss"]["name"], body["boss"]["art"], body["boss"]["onDefeatRelease"]) == (
        "Grumble Two",
        WALKS,
        [{"type": "blob", "count": 2}],
    )
    assert picture_users(api.table, WALKS[1][0]) == ["boss:grumble"]
    assert api.call("DELETE /api/admin/bosses/{id}", id="grumble") == (200, {"deleted": "grumble"})
    assert api.call("GET /api/admin/bosses")[1]["bosses"] == []


def test_a_boss_stays_inside_the_boss_maker_limits(api: Admin) -> None:
    bad = {**GRUMBLE, "hp": 4010, "speed": 0.42, "leak": 4, "bounty": 151, "name": " Grumble", "wave": 25}
    status, body = api.call("POST /api/admin/bosses", bad)
    assert status == 400
    assert {(p["field"], p["rule"]) for p in body["error"]["details"]} == {
        ("hp", "range"),
        ("speed", "range"),
        ("leak", "range"),
        ("bounty", "range"),
        ("name", "length"),
        ("wave", "enum"),
    }
    assert api.call("POST /api/admin/bosses", {**GRUMBLE, "bossId": "Big"})[1]["error"]["details"] == [
        {"field": "bossId", "rule": "pattern"}
    ]
    assert api.call("POST /api/admin/bosses", {**GRUMBLE, "bossId": "blob"})[1]["error"]["details"] == [
        {"field": "bossId", "rule": "exists"}
    ]
    assert api.call("POST /api/admin/bosses", GRUMBLE)[0] == 201
    assert api.call("POST /api/admin/bosses", GRUMBLE)[0] == 400  # the same ID again


def test_the_phase_rules() -> None:
    aliens = {"blob": {}, "mite": {}}

    def rules(**change: Any) -> set[tuple[str, str]]:
        return {(p["field"], p["rule"]) for p in boss_problems({**FIELDS, **change}, aliens)}

    assert rules() == set()
    assert rules(phases=PHASES[:1]) == {("phases", "count")}
    first, second = PHASES
    assert rules(phases=[{**first, "fromPct": 90}, second]) == {("phases[0].fromPct", "first_is_100")}
    assert rules(phases=[first, {**second, "fromPct": 100}]) == {
        ("phases[1].fromPct", "range"),
        ("phases[1].fromPct", "falling"),
    }
    # Each phase starts lower than the one before (two lists of 4 released are 8, inside the 14 allowed).
    assert rules(phases=[first, {**second, "fromPct": 50}, {**second, "fromPct": 60}]) == {
        ("phases[2].fromPct", "falling")
    }
    assert rules(phases=[{**first, "onEnter": {"release": [{"type": "blob", "count": 1}]}}, second]) == {
        ("phases[0].onEnter", "first_phase_bubbles_only")
    }
    assert rules(phases=[first, {**second, "speedFactor": 1.45, "armour": 6}]) == {
        ("phases[1].speedFactor", "range"),
        ("phases[1].armour", "range"),
    }
    gift = {**second, "onEnter": {"giveBubbles": {"layers": 2, "radius": 2.0}}}
    assert rules(phases=[first, gift]) == {("phases[1].onEnter.giveBubbles", "range")}
    unknown = {**second, "onEnter": {"release": [{"type": "boss1", "count": 2}]}}
    assert rules(phases=[first, unknown]) == {("phases[1].onEnter.release[0].type", "unknown_alien")}
    assert rules(onDefeatRelease=[{"type": "mite", "count": 11}]) == {("phases", "too_many_released")}  # 4 + 11 > 14


def test_the_walks_are_approved_boss_pictures_one_per_phase(api: Admin) -> None:
    api.call("POST /api/admin/bosses", GRUMBLE)
    wrong = "lib-" + "9" * 32
    picture(api.table, wrong, "alien")
    status, body = api.call(
        "PUT /api/admin/bosses/{id}", {**FIELDS, "art": [WALKS[0], [*WALKS[1][:5], wrong]]}, id="grumble"
    )
    assert status == 400 and body["error"]["details"] == [{"field": "art[1][5]", "rule": "approved_boss_picture"}]
    status, body = api.call("PUT /api/admin/bosses/{id}", {**FIELDS, "art": [WALKS[0]]}, id="grumble")
    assert status == 400 and body["error"]["details"] == [{"field": "art", "rule": "phases"}]


def test_publish_needs_every_walk_and_the_ticks_then_queues_the_publisher(api: Admin) -> None:
    api.call("POST /api/admin/bosses", GRUMBLE)
    status, body = api.call("POST /api/admin/bosses/{id}/publish", {"ticks": TICKS}, id="grumble")
    assert status == 400 and body["error"]["details"] == [{"field": "art", "rule": "frames"}]
    api.call("PUT /api/admin/bosses/{id}", {**FIELDS, "art": WALKS}, id="grumble")
    status, body = api.call(
        "POST /api/admin/bosses/{id}/publish", {"ticks": {**TICKS, "friendly": False}}, id="grumble"
    )
    assert status == 400 and body["error"]["details"] == [{"field": "ticks.friendly", "rule": "must_be_ticked"}]
    status, body = api.call("POST /api/admin/bosses/{id}/publish", {"ticks": TICKS}, id="grumble")
    assert status == 202 and body["boss"]["publish"]["state"] == "QUEUED"
    assert api.publisher.started == [{"action": "publishBoss", "bossId": "grumble", "by": SUB}]
    # While it is queued the draft cannot change.
    status, body = api.call("PUT /api/admin/bosses/{id}", {**FIELDS, "art": WALKS}, id="grumble")
    assert status == 409 and body["error"]["details"]["code"] == "PUBLISHING"
