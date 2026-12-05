"""admin-api's alien routes (Gate M, AM1; ADR-0041): R57-R61 on moto. The live ruleset's aliens come from the
released game data (r1 here); made aliens are ALIEN items; publish queues the game-data publisher (faked here; its own
tests are test_publish_alien.py)."""

from __future__ import annotations

from typing import Any

import pytest
from test_admin_api import SUB, Admin
from test_gamedata_admin import FakePublisher
from test_planet_admin import picture

from shared.pictures import picture_users

FRAMES = ["lib-" + str(n) * 32 for n in range(1, 7)]
ZORP = {"alienId": "zorp", "name": "Zorp", "hp": 30, "speed": 1.1, "leak": 1, "bounty": 4}
STATS = {k: ZORP[k] for k in ("name", "hp", "speed", "leak", "bounty")}
TICKS = {"friendly": True, "walkLooksRight": True, "statsFitTheName": True}


@pytest.fixture
def api(ddb: Any, player_event: dict[str, Any]) -> Admin:
    admin = Admin(ddb, player_event)
    admin.publisher = FakePublisher()
    admin.release_game_data()  # r1, luna-1-c1
    for frame in FRAMES:
        picture(admin.table, frame, "alien")
    return admin


def test_make_list_and_change_a_draft_alien(api: Admin) -> None:
    status, body = api.call("POST /api/admin/aliens", ZORP)
    assert status == 201
    assert body["alien"] == {
        **ZORP,
        "traits": {},
        "art": [],
        "status": "DRAFT",
        "updatedAt": body["alien"]["updatedAt"],
    }
    status, listed = api.call("GET /api/admin/aliens")
    assert status == 200 and listed["rulesetVersion"] == "r1"
    assert [a["alienId"] for a in listed["game"]] == ["blob"]  # r1's one alien, read-only
    assert [a["alienId"] for a in listed["aliens"]] == ["zorp"]
    status, body = api.call("PUT /api/admin/aliens/{id}", {**STATS, "name": "Zorp Two", "art": FRAMES}, id="zorp")
    assert status == 200 and (body["alien"]["name"], body["alien"]["art"]) == ("Zorp Two", FRAMES)
    assert picture_users(api.table, FRAMES[0]) == ["alien:zorp"]
    assert api.call("DELETE /api/admin/aliens/{id}", id="zorp") == (200, {"deleted": "zorp"})
    assert api.call("GET /api/admin/aliens")[1]["aliens"] == []


def test_stats_stay_inside_the_alien_maker_limits(api: Admin) -> None:
    bad = {**ZORP, "hp": 61, "speed": 1.15, "leak": 1.5, "bounty": True, "name": " Zorp"}
    status, body = api.call("POST /api/admin/aliens", bad)
    assert status == 400
    assert {(p["field"], p["rule"]) for p in body["error"]["details"]} == {
        ("hp", "range"),
        ("speed", "step"),
        ("leak", "whole"),
        ("bounty", "type"),
        ("name", "length"),
    }
    assert api.call("POST /api/admin/aliens", {**ZORP, "alienId": "Zorp"})[1]["error"]["details"] == [
        {"field": "alienId", "rule": "pattern"}
    ]
    assert api.call("POST /api/admin/aliens", {**ZORP, "alienId": "blob"})[1]["error"]["details"] == [
        {"field": "alienId", "rule": "exists"}
    ]
    assert api.call("POST /api/admin/aliens", ZORP)[0] == 201
    assert api.call("POST /api/admin/aliens", ZORP)[0] == 400  # the same ID again


def test_the_walk_is_six_approved_alien_pictures(api: Admin) -> None:
    api.call("POST /api/admin/aliens", ZORP)
    status, body = api.call("PUT /api/admin/aliens/{id}", {**STATS, "art": FRAMES[:5]}, id="zorp")
    assert (status, body["error"]["details"]) == (400, [{"field": "art", "rule": "frames"}])
    picture(api.table, "lib-" + "8" * 32, "planet")
    picture(api.table, "lib-" + "9" * 32, "alien", state="DRAFT")
    art = [*FRAMES[:4], "lib-" + "8" * 32, "lib-" + "9" * 32]
    status, body = api.call("PUT /api/admin/aliens/{id}", {**STATS, "art": art}, id="zorp")
    assert status == 400
    assert [p["field"] for p in body["error"]["details"]] == ["art[4]", "art[5]"]


def test_publish_needs_the_walk_and_the_ticks_and_then_the_draft_is_held(api: Admin) -> None:
    api.call("POST /api/admin/aliens", ZORP)
    status, body = api.call("POST /api/admin/aliens/{id}/publish", {"ticks": TICKS}, id="zorp")
    assert (status, body["error"]["details"]) == (400, [{"field": "art", "rule": "frames"}])
    api.call("PUT /api/admin/aliens/{id}", {**STATS, "art": FRAMES}, id="zorp")
    status, body = api.call("POST /api/admin/aliens/{id}/publish", {"ticks": {**TICKS, "friendly": False}}, id="zorp")
    assert (status, body["error"]["details"]) == (400, [{"field": "ticks.friendly", "rule": "must_be_ticked"}])
    status, body = api.call("POST /api/admin/aliens/{id}/publish", {"ticks": TICKS}, id="zorp")
    assert status == 202 and body["alien"]["publish"]["state"] == "QUEUED"
    assert api.publisher.started == [{"action": "publishAlien", "alienId": "zorp", "by": SUB}]
    # While it is on its way the draft is held: no change, no delete, no second queue.
    for route, extra in (
        ("PUT /api/admin/aliens/{id}", {**STATS, "art": FRAMES}),
        ("POST /api/admin/aliens/{id}/publish", {"ticks": TICKS}),
    ):
        status, body = api.call(route, extra, id="zorp")
        assert (status, body["error"]["details"]["code"]) == (409, "PUBLISHING")
    assert api.call("DELETE /api/admin/aliens/{id}", id="zorp")[0] == 409


def test_a_published_alien_is_fixed(api: Admin) -> None:
    api.call("POST /api/admin/aliens", ZORP)
    api.table.update_item("ALIEN", "zorp", update="SET #s = :p", names={"#s": "status"}, values={":p": "PUBLISHED"})
    status, body = api.call("PUT /api/admin/aliens/{id}", {**STATS, "art": FRAMES}, id="zorp")
    assert (status, body["error"]["details"]["code"]) == (409, "ALIEN_PUBLISHED")
    assert api.call("DELETE /api/admin/aliens/{id}", id="zorp")[0] == 409


def test_the_editor_gets_the_live_ruleset(api: Admin) -> None:
    status, body = api.call("GET /api/admin/game-data")
    assert status == 200 and body["ruleset"]["version"] == "r1" and "blob" in body["ruleset"]["aliens"]


# --- AB1: abilities (owner 2026-12-05, ADR-0057) ---------------------------------------------------------------------


def test_abilities_are_saved_with_the_alien(api: Admin) -> None:
    traits = {"armour": 3, "healer": {"amount": 4, "radius": 1.5}}
    status, body = api.call("POST /api/admin/aliens", {**ZORP, "traits": traits})
    assert status == 201 and body["alien"]["traits"] == traits
    released = {"children": [{"type": "blob", "count": 3}]}
    status, body = api.call(
        "PUT /api/admin/aliens/{id}", {**STATS, "hp": 110, "traits": released, "art": FRAMES}, id="zorp"
    )
    assert status == 200 and body["alien"]["traits"] == released and body["alien"]["hp"] == 110  # a carrier's health
    status, body = api.call("PUT /api/admin/aliens/{id}", {**STATS, "art": FRAMES}, id="zorp")
    assert status == 200 and body["alien"]["traits"] == {}  # no traits field: no abilities


@pytest.mark.parametrize(
    ("traits", "field", "rule"),
    [
        ({"armour": 6}, "traits.armour", "range"),
        ({"bubbles": 0}, "traits.bubbles", "range"),
        ({"flying": False}, "traits.flying", "const"),
        ({"healer": {"amount": 9, "radius": 1.0}}, "traits.healer.amount", "range"),
        ({"healer": {"amount": 4, "radius": 1.25}}, "traits.healer.radius", "range"),
        ({"healer": {"amount": 4, "radius": 1.0, "period": 2}}, "traits.healer", "shape"),
        ({"children": [{"type": "nobody", "count": 2}]}, "traits.children[0].type", "unknown_alien"),
        ({"children": [{"type": "blob", "count": 5}]}, "traits.children[0].count", "range"),
        ({"armour": 2, "flying": True, "cluster": True}, "traits", "too_many"),
        ({"teleport": True}, "traits.teleport", "additionalProperties"),
    ],
)
def test_abilities_stay_inside_their_bounds(api: Admin, traits: dict, field: str, rule: str) -> None:
    status, body = api.call("POST /api/admin/aliens", {**ZORP, "traits": traits})
    assert status == 400 and (field, rule) in {(p["field"], p["rule"]) for p in body["error"]["details"]}


def test_only_a_releasing_alien_may_have_the_carriers_health() -> None:
    from shared.aliens import stat_problems

    assert stat_problems({**ZORP, "hp": 110}) == [{"field": "hp", "rule": "range"}]
    assert stat_problems({**ZORP, "hp": 110, "traits": {"children": [{"type": "blob", "count": 2}]}}) == []


def test_released_aliens_never_release_aliens_themselves() -> None:
    """C6.3: a release is one generation deep, so a made alien cannot release a splitter or a carrier."""
    import json

    from conftest import REPO

    from shared.aliens import trait_problems

    r4 = json.loads((REPO / "game-data" / "ruleset" / "r4.json").read_text())
    assert trait_problems({"children": [{"type": "slime", "count": 2}]}, r4["aliens"]) == [
        {"field": "traits.children[0].type", "rule": "releases_aliens"}
    ]
    assert (
        trait_problems({"children": [{"type": "slimelet", "count": 2}, {"type": "mite", "count": 1}]}, r4["aliens"])
        == []
    )


def test_the_ruleset_entry_carries_the_abilities_on_the_shared_heal_clock() -> None:
    import json

    from conftest import REPO

    from shared.aliens import heal_period, ruleset_entry, stored_traits

    r4 = json.loads((REPO / "game-data" / "ruleset" / "r4.json").read_text())
    item = {**ZORP, "traits": stored_traits({"armour": 3, "healer": {"amount": 4, "radius": 1.5}})}
    entry = ruleset_entry(item, 4, heal_period(r4))
    assert entry["traits"] == {"armour": 3, "healer": {"amount": 4, "radius": 1.5, "period": 3.0}}
    assert ruleset_entry(item, 1)  # mechanics 1 has no traits key at all
    assert "traits" not in ruleset_entry(item, 1)
