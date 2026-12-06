"""Stage AS, AS3 (ADR-0059): the publisher's publishAstronaut on moto. A made astronaut inside the bounds from the six
becomes a new ruleset (one more class, its twin's targeting) and asset manifest (eight assets), bounds for every
playable version, then both pointers move together. No trial: the bounds are its balance check (decision 4)."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

import pytest
from conftest import REPO
from test_gd_publish import LIVE, OPERATOR, Env, publish_handler

from shared.astronauts import ASTRONAUT_PK
from shared.gd_publish import PublishRefused

# As the maker makes them: the idle's frame 3 is the same pose as frame 1, so the same picture (its ID is its hash).
ART = [["lib-" + f"{n}{1 if k == 3 else k}" * 16 for k in range(1, 9)] for n in range(1, 4)]
CARDS = ["lib-" + "c1" * 16, "lib-" + "c2" * 16]


def level(cost: int, damage: int, splash: str) -> dict[str, Decimal]:
    return {
        "cost": Decimal(cost),
        "range": Decimal("2.5"),
        "period": Decimal("1.8"),
        "damage": Decimal(damage),
        "splashRadius": Decimal(splash),
    }


LEVELS = [level(110, 16, "1.0"), level(130, 16, "1.4"), level(260, 26, "1.4")]  # Juno's


def picture(env: Env, picture_id: str, kind: str = "astronaut") -> None:
    item = {"pk": "PIC", "sk": picture_id, "pictureId": picture_id, "state": "APPROVED", "kind": kind, "name": "x"}
    env.table.transact_write([env.table.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})])


def astronaut(env: Env, astronaut_id: str = "gizmo", **fields: Any) -> None:
    item = {
        "pk": ASTRONAUT_PK,
        "sk": astronaut_id,
        "astronautId": astronaut_id,
        "name": "Gizmo",
        "role": "Fizz Engineer",
        "attack": "blast",
        "unlockAfterWave": Decimal(10),
        "deployCap": Decimal(4),
        "levels": LEVELS,
        "art": ART,
        "cards": CARDS,
        "status": "DRAFT",
        "createdAt": "2026-12-06T09:00:00Z",
        "updatedAt": "2026-12-06T09:00:00Z",
        **fields,
    }
    env.table.transact_write([env.table.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})])


@pytest.fixture
def made(ddb: Any) -> Env:
    env = Env(ddb)
    env.put("asset-manifest/m1.json", (REPO / "game-data" / "asset-manifest" / "m1.json").read_bytes())
    for p in dict.fromkeys([*(p for frames in ART for p in frames), *CARDS]):
        picture(env, p)
    astronaut(env)
    return env


def test_an_astronaut_inside_the_bounds_is_published_as_a_new_ruleset_and_manifest(made: Env) -> None:
    out = made.publisher.publish_astronaut("gizmo", OPERATOR)
    assert out == {"ok": True, "astronautId": "gizmo", "rulesetVersion": "r4-a1", "assetManifestVersion": "m2"}
    assert not [c for c in made.check.calls if c.get("mode") == "bossTrial"]  # no trial

    ruleset = made.get("ruleset/r4-a1.json")
    juno = ruleset["classes"]["juno"]
    assert ruleset["classes"]["gizmo"] == {
        "name": "Gizmo",
        "role": "Fizz Engineer",
        "unlockAfterWave": 10,
        "deployCap": 4,
        "attack": "blast",
        "targeting": juno["targeting"],
        "defaultTargeting": juno["defaultTargeting"],
        "targetingFromLevel": juno["targetingFromLevel"],
        "levels": [
            {"level": 1, "cost": 110, "range": 2.5, "period": 1.8, "damage": 16, "splashRadius": 1.0},
            {"level": 2, "cost": 130, "range": 2.5, "period": 1.8, "damage": 16, "splashRadius": 1.4},
            {"level": 3, "cost": 260, "range": 2.5, "period": 1.8, "damage": 26, "splashRadius": 1.4},
        ],
    }
    assert set(ruleset["classes"]) == {"nova", "pip", "juno", "orion", "mira", "sol", "gizmo"}

    assets = made.get("asset-manifest/m2.json")["assets"]
    for n, frames in enumerate(ART, start=1):
        assert assets[f"astronaut-gizmo-l{n}-idle"]["frames"] == [f"/pictures/v1/{p}.png" for p in frames[:4]]
        assert assets[f"astronaut-gizmo-l{n}-action"]["frames"] == [f"/pictures/v1/{p}.png" for p in frames[4:]]
        assert assets[f"astronaut-gizmo-l{n}-idle"]["anchor"] == assets["nova-l1-idle"]["anchor"]
    assert assets["astronaut-gizmo-card"]["frames"] == [f"/pictures/v1/{CARDS[0]}.png"]
    assert made.get(f"bounds/r4-a1__{LIVE}.json")["rulesetVersion"] == "r4-a1"
    current = made.get("current.json")
    assert (current["rulesetVersion"], current["assetManifestVersion"]) == ("r4-a1", "m2")

    item = made.table.get_item(ASTRONAUT_PK, "gizmo")
    assert (item["status"], item["publish"]["state"], item["rulesetVersion"]) == ("PUBLISHED", "DONE", "r4-a1")
    assert [r["action"] for r in made.table.query_prefix("GDPUBLISH", "")] == ["publish-astronaut"]
    assert made.publisher.publish_astronaut("gizmo", OPERATOR)["rulesetVersion"] == "r4-a1"  # a repeat writes nothing


def test_an_unfinished_or_too_good_astronaut_or_unapproved_art_is_refused_and_nothing_is_written(made: Env) -> None:
    astronaut(made, "bare", art=[ART[0], [], ART[2]])
    with pytest.raises(PublishRefused) as bare:
        made.publisher.publish_astronaut("bare", OPERATOR)
    assert bare.value.code == "INVALID_ASTRONAUT"
    wrong = "lib-" + "9" * 32
    picture(made, wrong, kind="alien")
    astronaut(made, "wrongkind", cards=[CARDS[0], wrong])
    with pytest.raises(PublishRefused) as kind:
        made.publisher.publish_astronaut("wrongkind", OPERATOR)
    assert kind.value.code == "PICTURES"
    assert kind.value.details == {"pictures": [{"pictureId": wrong, "rule": "wrongKind", "expected": "astronaut"}]}
    astronaut(made, "juno")
    with pytest.raises(PublishRefused) as clash:
        made.publisher.publish_astronaut("juno", OPERATOR)
    assert clash.value.code == "ASTRONAUT_EXISTS"
    wide = [LEVELS[0], LEVELS[1], {**LEVELS[2], "damage": Decimal(30)}]
    astronaut(made, "boomer", levels=wide)
    answer = publish_handler.dispatch(
        made.publisher, {"action": "publishAstronaut", "astronautId": "boomer", "by": OPERATOR}
    )
    assert answer["ok"] is False and answer["error"]["code"] == "INVALID_ASTRONAUT"
    item = made.table.get_item(ASTRONAUT_PK, "boomer")
    assert (item["status"], item["publish"]["state"], item["publish"]["code"]) == (
        "DRAFT",
        "REFUSED",
        "INVALID_ASTRONAUT",
    )
    assert item["publish"]["details"]["details"]["problems"] == [{"field": "levels[2]", "rule": "too_good"}]
    assert made.get("ruleset/r4-a1.json") is None
    assert made.get("current.json")["rulesetVersion"] == "r4"
