"""Astronauts made in the portal (Stage AS, AS3; ADR-0059): the draft items, their checks, and what a published
astronaut adds to the ruleset and the asset manifest.

    pk ASTRONAUT  sk <astronautId>   {astronautId, name, role, attack, unlockAfterWave, deployCap (null: no cap),
                                      levels: [{cost, <the shape's stats>}] x 3,
                                      art: [[4 idle + 4 action approved Astronaut picture IDs] | [] per level],
                                      cards: [card, locked card] | [], status DRAFT | PUBLISHED,
                                      publish?: {state QUEUED | RUNNING | DONE | REFUSED, code?, details?, updatedAt},
                                      rulesetVersion?, assetManifestVersion?, createdAt, createdBy, updatedAt,
                                      publishedAt?}

A made astronaut is the ruleset's `classes.<astronautId>` (C5, game-core data/game-data.ts AstronautClass), with one of
the five attack shapes and three levels. Its bounds are read from the live ruleset's six built-in classes
(`maker_bounds`), so they follow the six: limits.json `astronautMaker` holds only the steps and the name rules. The
admin's form computes the same bounds (web/admin/src/levels/astronauts/astronautForm.ts); both run
contracts/fixtures/astronaut-maker/cases.json. Publishing it (the publisher's `publishAstronaut`) writes a ruleset
`<release ruleset>-a<n>` with `classes.<astronautId>` added and an asset manifest `m<n>` with its frames and cards; a
published astronaut is fixed. It is in no level until a level offers it (AS4), and that level's publish checks play
it (the test players buy it as its twin, AS2).
"""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from decimal import Decimal
from typing import Any

from shared.aliens import _number
from shared.content import LIMITS, plain, problem
from shared.pictures import is_picture_id

ASTRONAUT_PK = "ASTRONAUT"
_RULES: Mapping[str, Any] = LIMITS["astronautMaker"]
ASTRONAUT_ID = re.compile(str(_RULES["idPattern"]).removesuffix("$") + r"\Z")
LEVELS: int = int(_RULES["levels"])
IDLE_FRAMES: int = int(_RULES["idleFrames"])
ACTION_FRAMES: int = int(_RULES["actionFrames"])
FRAMES = IDLE_FRAMES + ACTION_FRAMES
STEPS: Mapping[str, Any] = _RULES["steps"]
RESERVED_INITIALS = frozenset(str(c) for c in _RULES["reservedInitials"])
STATUSES = ("DRAFT", "PUBLISHED")

# The six classes drawn and tuned by hand (C5.1; web/game-core/src/data/twins.ts BUILT_IN_CLASSES).
BUILT_IN = ("nova", "pip", "juno", "orion", "mira", "sol")
ATTACKERS = ("single", "slow", "blast")
# Each shape's stats besides cost, as the ruleset's levels name them (game-core data/game-data.ts).
SHAPE_STATS: Mapping[str, tuple[str, ...]] = {
    "single": ("range", "period", "damage"),
    "slow": ("range", "period", "damage", "slowPct", "slowDuration", "slowRadius"),
    "blast": ("range", "period", "damage", "splashRadius"),
    "shield": ("shieldPoints", "period", "repairOnWaveClear"),
    "buff": ("buffPct", "radius"),
}
WHOLE = {"cost", "damage", "slowPct", "shieldPoints", "repairOnWaveClear", "buffPct"}
COMMON = ("range", "period", "damage")  # the same meaning for every attacker: bounded over all of the six's attackers
# From a level-1 range of this many tiles a one-alien astronaut plays like Orion (game-core twins.ts LONG_RANGE_TILES).
LONG_RANGE_TILES = 4
# The manifest assets a made astronaut's frames copy their anchor and size from (Nova's, the fallback art, AS2).
IDLE_TEMPLATE = "nova-l1-idle"
ACTION_TEMPLATE = "nova-l1-attack"
DEFAULT_ANCHOR = [0.5, 1.0]
SIZE = [128, 128]
CARD_ANCHOR = [0.5, 0.5]


def step_of(attack: str, stat: str) -> Decimal:
    key = "shieldPeriod" if attack == "shield" and stat == "period" else "buffRadius" if stat == "radius" else stat
    return Decimal(str(STEPS[key]))


def asset_ids(astronaut_id: str) -> dict[str, str]:
    """The manifest assets of a made astronaut (web/player/src/game/assets.ts madeAstronautArt and cardArt)."""
    out = {f"l{n}-{m}": f"astronaut-{astronaut_id}-l{n}-{m}" for n in range(1, LEVELS + 1) for m in ("idle", "action")}
    return out | {"card": f"astronaut-{astronaut_id}-card", "locked": f"astronaut-{astronaut_id}-card-locked"}


def twin_of(attack: str, level1_range: float | None) -> str:
    """The built-in class a made astronaut plays like (game-core twins.ts twinOf)."""
    if attack == "single":
        return "orion" if level1_range is not None and level1_range >= LONG_RANGE_TILES else "nova"
    return {"slow": "pip", "blast": "juno", "shield": "mira", "buff": "sol"}[attack]


def value(attack: str, levels: Sequence[Mapping[str, Any]], n: int) -> float:
    """What level n (0-based) gives for what it has cost to reach it: damage per second times range (single, slow,
    blast), shield points per second (shield), boost times its area (buff), each per credit paid for levels 1 to n.
    The same arithmetic, in the same order, as astronautForm.ts, so both languages decide alike."""
    invested = float(sum(float(levels[i]["cost"]) for i in range(n + 1)))
    level = levels[n]
    if attack in ATTACKERS:
        return float(level["damage"]) / float(level["period"]) * float(level["range"]) / invested
    if attack == "shield":
        return float(level["shieldPoints"]) / float(level["period"]) / invested
    return float(level["buffPct"]) * float(level["radius"]) * float(level["radius"]) / invested


def _span(values: Sequence[float]) -> list[float]:
    return [min(values), max(values)]


def maker_bounds(ruleset: Mapping[str, Any]) -> dict[str, Any]:
    """The bounds a made astronaut must keep, from the ruleset's six built-in classes (those it has):
    cost[n] per level; common (range, period, damage) over every attacker; per shape: its stats, unlock, deploy cap,
    value[n] (the best of its classes at level n) and repair[n] (shield: the most repair at level n). A shape none of
    the six has is not offered."""
    six = {cid: plain(c) for cid, c in ruleset.get("classes", {}).items() if cid in BUILT_IN}
    if not six:
        return {"shapes": {}, "cost": [], "common": {}, "unlockMax": 0}
    attackers = [c for c in six.values() if c["attack"] in ATTACKERS]
    common = {s: _span([float(lv[s]) for c in attackers for lv in c["levels"]]) for s in COMMON} if attackers else {}
    cost = [_span([float(c["levels"][n]["cost"]) for c in six.values()]) for n in range(LEVELS)]
    shapes: dict[str, Any] = {}
    for attack, stats in SHAPE_STATS.items():
        models = [c for c in six.values() if c["attack"] == attack]
        if not models:
            continue
        caps = [c["deployCap"] for c in models]
        own = {s: _span([float(lv[s]) for c in models for lv in c["levels"]]) for s in stats}
        unlocks = [int(c["unlockAfterWave"]) for c in six.values()]
        shapes[attack] = {
            "stats": {s: common[s] if s in COMMON and attack in ATTACKERS else own[s] for s in stats},
            "unlock": [min(int(c["unlockAfterWave"]) for c in models), max(unlocks)],
            "deployCap": {"max": max((int(x) for x in caps if x is not None), default=0), "none": None in caps},
            "value": [max(value(attack, c["levels"], n) for c in models) for n in range(LEVELS)],
            "repair": [max(float(c["levels"][n].get("repairOnWaveClear", 0)) for c in models) for n in range(LEVELS)],
        }  # fmt: skip
    return {
        "shapes": shapes,
        "cost": cost,
        "common": common,
        "unlockMax": max(int(c["unlockAfterWave"]) for c in six.values()),
    }


def _in(value_: Any, span: Sequence[float], step: Decimal, whole: bool) -> str | None:
    """None when `value_` is a number inside `span` on a multiple of `step`; else the rule it breaks."""
    number = _number(value_)
    if number is None or not number.is_finite():
        return "type"
    if whole and number != number.to_integral_value():
        return "step"
    if number % step != 0:
        return "step"
    if not Decimal(str(span[0])) <= number <= Decimal(str(span[1])):
        return "range"
    return None


def name_problems(body: Mapping[str, Any]) -> list[dict[str, str]]:
    """The name children read in the shop (its initial is its key, D5.2) and the role under it."""
    out = []
    name = body.get("name")
    if not _readable(name, int(_RULES["nameMaxLength"])):
        out.append(problem("name", "length"))
    elif not ("a" <= str(name)[0].lower() <= "z") or str(name)[0].lower() in RESERVED_INITIALS:
        out.append(problem("name", "initial"))
    if not _readable(body.get("role"), int(_RULES["roleMaxLength"])):
        out.append(problem("role", "length"))
    return out


def _readable(value_: Any, most: int) -> bool:
    return (
        isinstance(value_, str)
        and 1 <= len(value_) <= most
        and value_ == value_.strip()
        and value_.isprintable()
        and not any(ch in value_ for ch in "<>{}")
    )


def astronaut_problems(body: Mapping[str, Any], ruleset: Mapping[str, Any]) -> list[dict[str, str]]:
    """A made astronaut's name, shape, unlock, cap and three levels inside the bounds from `ruleset`'s six."""
    bounds = maker_bounds(ruleset)
    problems = name_problems(body)
    attack = body.get("attack")
    shape = bounds["shapes"].get(attack) if isinstance(attack, str) else None
    if shape is None:
        return [*problems, problem("attack", "enum")]
    unlock = body.get("unlockAfterWave")
    if isinstance(unlock, bool) or _in(unlock, shape["unlock"], Decimal(1), True) is not None:
        problems.append(problem("unlockAfterWave", "range"))
    cap = body.get("deployCap")
    if cap is None:
        if not shape["deployCap"]["none"]:
            problems.append(problem("deployCap", "range"))
    elif isinstance(cap, bool) or _in(cap, [1, shape["deployCap"]["max"]], Decimal(1), True) is not None:
        problems.append(problem("deployCap", "range"))
    levels = body.get("levels")
    if not isinstance(levels, list) or len(levels) != LEVELS:
        return [*problems, problem("levels", "count")]
    stats = SHAPE_STATS[attack]
    whole_levels = True
    for n, level in enumerate(levels):
        at = f"levels[{n}]"
        if not isinstance(level, Mapping) or set(level) != {"cost", *stats}:
            problems.append(problem(at, "shape"))
            whole_levels = False
            continue
        found = []
        if (rule := _in(level["cost"], bounds["cost"][n], step_of(attack, "cost"), True)) is not None:
            found.append(problem(f"{at}.cost", rule))
        for stat in stats:
            span = shape["stats"][stat]
            if stat == "repairOnWaveClear":
                span = [span[0], min(span[1], shape["repair"][n])]  # no more repair than its shape gives at level n
            if (rule := _in(level[stat], span, step_of(attack, stat), stat in WHOLE)) is not None:
                found.append(problem(f"{at}.{stat}", rule))
        problems += found
        whole_levels = whole_levels and not found
    if whole_levels:
        plain_levels = [plain(level) for level in levels]
        for n in range(LEVELS):
            if value(attack, plain_levels, n) > shape["value"][n] * (1 + 1e-9):
                problems.append(problem(f"levels[{n}]", "too_good"))  # better value than the six's best
    return problems


def art_problems(art: Any, cards: Any) -> list[dict[str, str]]:
    """One list per level: none yet, or FRAMES library picture IDs (idle, then action); cards none or two, different.

    A level's frames may repeat a picture: the idle's first and third poses are the same (as Nova's hand-drawn
    nova-l1-idle-01 and -03 are), and a picture's ID is its pixels' hash, so those two frames are one picture."""
    problems = []
    if not isinstance(art, list) or len(art) != LEVELS:
        problems.append(problem("art", "levels"))
    else:
        for n, frames in enumerate(art):
            if not isinstance(frames, list) or (frames and len(frames) != FRAMES):
                problems.append(problem(f"art[{n}]", "frames"))
            elif not all(is_picture_id(p) for p in frames):
                problems.append(problem(f"art[{n}]", "pattern"))
    if not isinstance(cards, list) or len(cards) not in (0, 2):
        problems.append(problem("cards", "count"))
    elif not all(is_picture_id(p) for p in cards) or len(set(cards)) != len(cards):
        problems.append(problem("cards", "pattern"))
    return problems


def art_finished(item: Mapping[str, Any]) -> bool:
    art = item.get("art") or []
    return len(art) == LEVELS and all(len(f) == FRAMES for f in art) and len(item.get("cards") or []) == 2


def _dynamo(value_: Any) -> Any:
    if isinstance(value_, bool) or value_ is None or isinstance(value_, str):
        return value_
    if isinstance(value_, int | float | Decimal):
        return Decimal(str(value_))
    if isinstance(value_, Mapping):
        return {k: _dynamo(v) for k, v in value_.items()}
    if isinstance(value_, list):
        return [_dynamo(v) for v in value_]
    return value_


FIELDS = ("name", "role", "attack", "unlockAfterWave", "deployCap", "levels")


def stored_astronaut(body: Mapping[str, Any]) -> dict[str, Any]:
    """The astronaut's checked fields as the item keeps them."""
    return {k: _dynamo(body[k]) for k in FIELDS}


def ruleset_entry(item: Mapping[str, Any], ruleset: Mapping[str, Any]) -> dict[str, Any]:
    """The astronaut as the ruleset's `classes.<id>` (game-core AstronautClass). Its targeting is its twin's: the
    modes, the default and the levels they open at."""
    attack = str(item["attack"])
    levels = plain(item["levels"])
    stats = SHAPE_STATS[attack]
    twin_id = twin_of(attack, float(levels[0]["range"]) if "range" in levels[0] else None)
    classes = ruleset.get("classes", {})
    twin = classes.get(twin_id) or next(c for cid, c in classes.items() if cid in BUILT_IN and c["attack"] == attack)
    out_levels = []
    for n, level in enumerate(levels, start=1):
        entry: dict[str, Any] = {"level": n, "cost": int(level["cost"])}
        for stat in stats:
            entry[stat] = int(level[stat]) if stat in WHOLE else float(level[stat])
        out_levels.append(entry)
    cap = item.get("deployCap")
    return {
        "name": str(item["name"]),
        "role": str(item["role"]),
        "unlockAfterWave": int(item["unlockAfterWave"]),
        "deployCap": None if cap is None else int(cap),
        "attack": attack,
        "targeting": list(twin["targeting"]),
        "defaultTargeting": twin["defaultTargeting"],
        "targetingFromLevel": dict(twin.get("targetingFromLevel") or {}),
        "levels": out_levels,
    }


def manifest_entries(item: Mapping[str, Any], templates: Mapping[str, Any]) -> dict[str, dict[str, Any]]:
    """Each level's idle and action, and the two cards, as manifest assets (anchors and sizes as Nova's)."""
    ids = asset_ids(str(item["astronautId"]))
    out: dict[str, dict[str, Any]] = {}
    for n, frames in enumerate(item["art"], start=1):
        for motion, part, template in (
            ("idle", frames[:IDLE_FRAMES], IDLE_TEMPLATE),
            ("action", frames[IDLE_FRAMES:], ACTION_TEMPLATE),
        ):
            shape = templates.get(template)
            out[ids[f"l{n}-{motion}"]] = {
                "frames": [f"/pictures/v1/{p}.png" for p in part],
                "anchor": list(shape["anchor"]) if shape else DEFAULT_ANCHOR,
                "size": list(shape["size"]) if shape else SIZE,
            }  # fmt: skip
    card, locked = item["cards"]
    for key, picture in (("card", card), ("locked", locked)):
        out[ids[key]] = {"frames": [f"/pictures/v1/{picture}.png"], "anchor": CARD_ANCHOR, "size": SIZE}
    return out


def astronaut_summary(item: Mapping[str, Any]) -> dict[str, Any]:
    out = {
        "astronautId": item.get("astronautId"),
        **{k: plain(item.get(k)) for k in FIELDS},
        "art": [list(f) for f in item.get("art") or []],
        "cards": list(item.get("cards") or []),
        "status": item.get("status"),
    }
    for key in ("rulesetVersion", "assetManifestVersion", "publishedAt", "updatedAt"):
        if item.get(key) is not None:
            out[key] = item[key]
    publish = item.get("publish")
    if isinstance(publish, Mapping):
        out["publish"] = {k: plain(v) for k, v in publish.items() if k != "ticks"}
    return out
