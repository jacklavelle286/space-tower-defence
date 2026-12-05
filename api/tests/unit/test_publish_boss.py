"""Stage AB, AB4 (ADR-0057): the publisher's publishBoss on moto. A made boss is tried first (the fake check's
`bossTrial` stands in for game-core's boss trial); a fair one becomes a new ruleset and asset manifest with a walk per
phase, bounds for every playable version, then both pointers move together. A too-strong one is refused with the
trial kept on the BOSS item."""

from __future__ import annotations

from decimal import Decimal
from typing import Any

import pytest
from conftest import REPO
from test_gd_publish import LIVE, OPERATOR, Env, publish_handler

from shared.bosses import BOSS_PK
from shared.gd_publish import PublishRefused

WALKS = [["lib-" + f"{p}{n}" * 16 for n in range(1, 7)] for p in range(1, 4)]
PHASES = [
    {"fromPct": Decimal(100), "name": "Stomp", "speedFactor": Decimal("1.0"), "armour": Decimal(2)},
    {
        "fromPct": Decimal(60),
        "name": "Bubble up",
        "speedFactor": Decimal("1.1"),
        "armour": Decimal(0),
        "onEnter": {"selfBubbles": Decimal(4), "release": [{"type": "mite", "count": Decimal(3)}]},
    },
    {
        "fromPct": Decimal(25),
        "name": "Dash",
        "speedFactor": Decimal("1.3"),
        "armour": Decimal(0),
        "onEnter": {"giveBubbles": {"layers": Decimal(1), "radius": Decimal("1.5")}},
    },
]


def picture(env: Env, picture_id: str, kind: str = "boss", state: str = "APPROVED") -> None:
    item = {"pk": "PIC", "sk": picture_id, "pictureId": picture_id, "state": state, "kind": kind, "name": "x"}
    env.table.transact_write([env.table.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})])


def boss(env: Env, boss_id: str = "grumble", art: list[list[str]] | None = None, **fields: Any) -> None:
    item = {
        "pk": BOSS_PK,
        "sk": boss_id,
        "bossId": boss_id,
        "name": boss_id.title(),
        "wave": Decimal(30),
        "hp": Decimal(1500),
        "speed": Decimal("0.45"),
        "leak": Decimal(10),
        "bounty": Decimal(80),
        "phases": PHASES,
        "onDefeatRelease": [{"type": "blob", "count": Decimal(2)}],
        "art": WALKS if art is None else art,
        "status": "DRAFT",
        "createdAt": "2026-12-05T09:00:00Z",
        "updatedAt": "2026-12-05T09:00:00Z",
        **fields,
    }
    env.table.transact_write([env.table.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})])


@pytest.fixture
def made(ddb: Any) -> Env:
    env = Env(ddb)
    env.put("asset-manifest/m1.json", (REPO / "game-data" / "asset-manifest" / "m1.json").read_bytes())
    for walk in WALKS:
        for frame in walk:
            picture(env, frame)
    boss(env)
    return env


def test_a_fair_boss_is_tried_then_published_as_a_new_ruleset_and_manifest(made: Env) -> None:
    out = made.publisher.publish_boss("grumble", OPERATOR)
    assert out == {"ok": True, "bossId": "grumble", "rulesetVersion": "r4-a1", "assetManifestVersion": "m2"}

    trial = [c for c in made.check.calls if c.get("mode") == "bossTrial"]
    assert len(trial) == 1 and trial[0]["bossId"] == "grumble" and trial[0]["planet"]["version"] == LIVE
    assert trial[0]["wave"] == 30  # the boss wave it is meant for
    assert "grumble" in trial[0]["ruleset"]["bosses"]  # tried on the ruleset it would publish

    ruleset = made.get("ruleset/r4-a1.json")
    assert ruleset["bosses"]["grumble"] == {
        "name": "Grumble",
        "hp": 1500,
        "speed": 0.45,
        "leak": 10,
        "bounty": 80,
        "slowFactorPct": 50,
        "phases": [
            {"fromPct": 100, "name": "Stomp", "speedFactor": 1.0, "armour": 2},
            {
                "fromPct": 60,
                "name": "Bubble up",
                "speedFactor": 1.1,
                "armour": 0,
                "onEnter": {"selfBubbles": 4, "release": [{"type": "mite", "count": 3}]},
            },
            {
                "fromPct": 25,
                "name": "Dash",
                "speedFactor": 1.3,
                "armour": 0,
                "onEnter": {"giveBubbles": {"layers": 1, "radius": 1.5}},
            },
        ],
        "onDefeatRelease": [{"type": "blob", "count": 2}],
    }
    assert {"boss1", "boss5"} <= set(ruleset["bosses"])
    # Endless mode keeps the five (AB5, ADR-0057 decision 6): a made boss never joins its boss cycle.
    assert ruleset["endless"]["bossCycle"] == ["boss1", "boss2", "boss3", "boss4", "boss5"]

    assets = made.get("asset-manifest/m2.json")["assets"]
    for n, walk in enumerate(WALKS, start=1):
        entry = assets[f"boss-grumble-p{n}-walk"]
        assert entry["frames"] == [f"/pictures/v1/{f}.png" for f in walk]
        assert entry["size"] == [256, 256]
    assert made.get(f"bounds/r4-a1__{LIVE}.json")["rulesetVersion"] == "r4-a1"
    current = made.get("current.json")
    assert (current["rulesetVersion"], current["assetManifestVersion"]) == ("r4-a1", "m2")

    item = made.table.get_item(BOSS_PK, "grumble")
    assert (item["status"], item["publish"]["state"]) == ("PUBLISHED", "DONE")
    assert item["publish"]["trial"]["variants"][0]["margin"] == Decimal("1.4")
    rows = made.table.query_prefix("GDPUBLISH", "")
    assert [r["action"] for r in rows] == ["publish-boss"]
    assert made.publisher.publish_boss("grumble", OPERATOR)["rulesetVersion"] == "r4-a1"  # a repeat writes nothing


def test_a_boss_too_strong_for_the_trial_is_refused_with_the_trial_kept(made: Env) -> None:
    made.check.trial_margin = 1.05
    answer = publish_handler.dispatch(made.publisher, {"action": "publishBoss", "bossId": "grumble", "by": OPERATOR})
    assert answer["ok"] is False and answer["error"]["code"] == "TOO_STRONG"
    item = made.table.get_item(BOSS_PK, "grumble")
    assert (item["status"], item["publish"]["state"], item["publish"]["code"]) == ("DRAFT", "REFUSED", "TOO_STRONG")
    variants = item["publish"]["details"]["details"]["trial"]["variants"]
    assert [(v["without"], v["margin"], v["ok"]) for v in variants] == [
        (None, Decimal("1.05"), False),
        ("orion", Decimal("0.75"), False),
    ]
    assert made.get("current.json")["rulesetVersion"] == "r4"
    assert made.get("ruleset/r4-a1.json") is None


def test_an_unfinished_boss_or_unapproved_frames_are_refused_and_nothing_is_written(made: Env) -> None:
    boss(made, "bare", art=[[], WALKS[1], WALKS[2]])
    with pytest.raises(PublishRefused) as bare:
        made.publisher.publish_boss("bare", OPERATOR)
    assert bare.value.code == "INVALID_BOSS"
    alien_frame = "lib-" + "9" * 32
    picture(made, alien_frame, kind="alien")
    boss(made, "wrongkind", art=[[*WALKS[0][:5], alien_frame], WALKS[1], WALKS[2]])
    with pytest.raises(PublishRefused) as wrong:
        made.publisher.publish_boss("wrongkind", OPERATOR)
    assert wrong.value.code == "PICTURES"
    assert wrong.value.details == {"pictures": [{"pictureId": alien_frame, "rule": "wrongKind", "expected": "boss"}]}
    boss(made, "boss1")
    with pytest.raises(PublishRefused) as clash:
        made.publisher.publish_boss("boss1", OPERATOR)
    assert clash.value.code == "BOSS_EXISTS"
    boss(made, "huge", hp=Decimal(9000))
    with pytest.raises(PublishRefused) as bad:
        made.publisher.publish_boss("huge", OPERATOR)
    assert bad.value.code == "INVALID_BOSS"
    assert not [c for c in made.check.calls if c.get("mode") == "bossTrial"]  # refused before the trial
    assert made.get("ruleset/r4-a1.json") is None
