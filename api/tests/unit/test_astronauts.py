"""Stage AS, AS3 (ADR-0059): the astronaut maker's rules (shared/astronauts.py). The bounds come from the live
ruleset's six built-in classes; the cases in contracts/fixtures/astronaut-maker/cases.json are shared with the admin
form (astronautForm.test.ts), so both languages decide alike."""

from __future__ import annotations

import json
from typing import Any

import pytest
from conftest import REPO

from shared.astronauts import (
    BUILT_IN,
    art_finished,
    art_problems,
    asset_ids,
    astronaut_problems,
    maker_bounds,
    manifest_entries,
    ruleset_entry,
    twin_of,
    value,
)

R4 = json.loads((REPO / "game-data" / "ruleset" / "r4.json").read_text())
CASES = json.loads((REPO / "contracts" / "fixtures" / "astronaut-maker" / "cases.json").read_text())


@pytest.mark.parametrize("case", CASES["cases"], ids=lambda c: c["name"])
def test_the_shared_cases(case: dict[str, Any]) -> None:
    assert CASES["ruleset"] == "r4"
    assert astronaut_problems(case["body"], R4) == case["problems"]


def test_each_of_the_six_is_inside_its_own_bounds() -> None:
    for class_id in BUILT_IN:
        c = R4["classes"][class_id]
        body = {k: c[k] for k in ("name", "role", "attack", "unlockAfterWave", "deployCap")}
        body["name"] = "Zed"  # the six's own initials are not reserved, but keep the name rule out of it
        body["levels"] = [{k: v for k, v in lv.items() if k != "level"} for lv in c["levels"]]
        assert astronaut_problems(body, R4) == [], class_id


def test_the_bounds_from_r4() -> None:
    b = maker_bounds(R4)
    assert set(b["shapes"]) == {"single", "slow", "blast", "shield", "buff"}
    assert b["cost"] == [[50, 170], [60, 200], [150, 330]]
    assert b["shapes"]["single"]["deployCap"] == {"max": 3, "none": True}
    assert b["shapes"]["slow"]["deployCap"]["none"] is False
    assert b["shapes"]["buff"]["unlock"] == [25, 25]
    nova = R4["classes"]["nova"]["levels"]
    assert value("single", nova, 0) == pytest.approx(10 / 1.0 * 2.5 / 50)
    assert b["shapes"]["single"]["value"][0] == pytest.approx(0.5515, abs=1e-4)


def test_twins() -> None:
    assert twin_of("single", 2.5) == "nova" and twin_of("single", 4.0) == "orion"
    assert [twin_of(a, None) for a in ("slow", "blast", "shield", "buff")] == ["pip", "juno", "mira", "sol"]


FRAMES = [["lib-" + f"{n}{k}" * 16 for k in range(1, 9)] for n in range(1, 4)]
CARDS = ["lib-" + "c1" * 16, "lib-" + "c2" * 16]
JUNO_LIKE = {
    "astronautId": "gizmo",
    "name": "Gizmo",
    "role": "Fizz Engineer",
    "attack": "blast",
    "unlockAfterWave": 10,
    "deployCap": 4,
    "levels": [
        {"cost": 110, "range": 2.5, "period": 1.8, "damage": 16, "splashRadius": 1.0},
        {"cost": 130, "range": 2.5, "period": 1.8, "damage": 16, "splashRadius": 1.4},
        {"cost": 260, "range": 2.5, "period": 1.8, "damage": 26, "splashRadius": 1.4},
    ],
    "art": FRAMES,
    "cards": CARDS,
}


def test_the_ruleset_entry_takes_its_twins_targeting() -> None:
    entry = ruleset_entry(JUNO_LIKE, R4)
    juno = R4["classes"]["juno"]
    assert entry["targeting"] == juno["targeting"] and entry["defaultTargeting"] == juno["defaultTargeting"]
    assert entry["levels"][0] == {
        "level": 1,
        "cost": 110,
        "range": 2.5,
        "period": 1.8,
        "damage": 16,
        "splashRadius": 1.0,
    }
    assert isinstance(entry["levels"][2]["damage"], int) and isinstance(entry["levels"][0]["range"], float)
    assert (entry["name"], entry["deployCap"], entry["unlockAfterWave"]) == ("Gizmo", 4, 10)


def test_the_manifest_entries_are_eight_assets() -> None:
    templates = {"nova-l1-idle": {"anchor": [0.5, 1.0], "size": [128, 128]}}
    out = manifest_entries(JUNO_LIKE, templates)
    assert set(out) == set(asset_ids("gizmo").values()) and len(out) == 8
    assert out["astronaut-gizmo-l2-idle"]["frames"] == [f"/pictures/v1/{p}.png" for p in FRAMES[1][:4]]
    assert out["astronaut-gizmo-l3-action"]["frames"] == [f"/pictures/v1/{p}.png" for p in FRAMES[2][4:]]
    assert out["astronaut-gizmo-card-locked"]["frames"] == [f"/pictures/v1/{CARDS[1]}.png"]


def test_the_art_rules() -> None:
    assert art_problems(FRAMES, CARDS) == [] and art_finished(JUNO_LIKE)
    assert art_problems([[], [], []], []) == [] and not art_finished({**JUNO_LIKE, "cards": []})
    assert art_problems(FRAMES[:2], CARDS) == [{"field": "art", "rule": "levels"}]
    assert art_problems([FRAMES[0][:7], [], []], CARDS[:1]) == [
        {"field": "art[0]", "rule": "frames"},
        {"field": "cards", "rule": "count"},
    ]
    assert art_problems([["not-a-picture"] * 8, [], []], CARDS) == [{"field": "art[0]", "rule": "pattern"}]
    # The idle's frames 1 and 3 are the same pose, so the same picture (the ID is the pixels' hash): allowed.
    idle_repeats = [FRAMES[0][0], FRAMES[0][1], FRAMES[0][0], *FRAMES[0][3:]]
    assert art_problems([idle_repeats, [], []], CARDS) == []
    assert art_problems([[], [], []], [CARDS[0], CARDS[0]]) == [{"field": "cards", "rule": "pattern"}]
