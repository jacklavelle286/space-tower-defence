"""Bosses made in the portal (Stage AB, AB4; ADR-0057): the draft items, their checks, and what a published boss adds
to the ruleset and the asset manifest.

    pk BOSS  sk <bossId>   {bossId, name, wave, hp, speed, leak, bounty, phases: [{fromPct, name, speedFactor, armour,
                            onEnter?: {selfBubbles?, giveBubbles?: {layers, radius}, release?: [{type, count}]}}],
                            onDefeatRelease: [{type, count}], art: [[6 approved Boss picture IDs] | [] per phase],
                            status DRAFT | PUBLISHED, publish?: {state QUEUED | RUNNING | DONE | REFUSED, code?,
                            details?, trial?, updatedAt}, rulesetVersion?, assetManifestVersion?, createdAt, createdBy,
                            updatedAt, publishedAt?}

A made boss is the ruleset's `bosses.<bossId>` (C7, game-core data/game-data.ts Boss), inside limits.json `bossMaker`.
Each phase walks with six approved Boss pictures, the walk the portal made from that phase's drawing. Publishing it
(the publisher's `publishBoss`) runs the boss trial (game-core bot/bossTrial.ts, through game-data-check) and writes
a ruleset `<release ruleset>-a<n>` with `bosses.<bossId>` added and an asset manifest `m<n>` with
`boss-<bossId>-p<n>-walk` for each phase; a published boss is fixed.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from decimal import Decimal
from typing import Any

from shared.aliens import _number, _whole_in, name_ok
from shared.content import LIMITS, plain, problem
from shared.pictures import is_picture_id

BOSS_PK = "BOSS"
_RULES: Mapping[str, Any] = LIMITS["bossMaker"]
BOSS_ID = re.compile(str(_RULES["idPattern"]).removesuffix("$") + r"\Z")
FRAMES: int = int(_RULES["frames"])
STATS = ("hp", "speed", "leak", "bounty")
STATUSES = ("DRAFT", "PUBLISHED")
SLOW_FACTOR_PCT: int = int(_RULES["slowFactorPct"])
# The anchor a made boss's walks copy (every alien walk is drawn feet down, web/player/src/game/assets.ts), and their
# size: a Boss picture's 256 canvas (AB2).
TEMPLATE_ASSET = "alien-blob-walk"
DEFAULT_ANCHOR = [0.5, 1.0]
SIZE = [256, 256]
_PHASE_KEYS = {"fromPct", "name", "speedFactor", "armour"}
_ON_ENTER_KEYS = ("selfBubbles", "giveBubbles", "release")


def asset_id(boss_id: str, phase: int) -> str:
    """The manifest asset phase `phase` (1-based) walks with (web/player/src/game/assets.ts madeBossArt)."""
    return f"boss-{boss_id}-p{phase}-walk"


def _stepped(value: Any, bounds: Mapping[str, Any], step: Any) -> bool:
    number = _number(value)
    return (
        number is not None
        and number.is_finite()
        and Decimal(str(bounds["min"])) <= number <= Decimal(str(bounds["max"]))
        and number % Decimal(str(step)) == 0
    )


def _release_problems(value: Any, field: str, aliens: Mapping[str, Any] | None) -> tuple[list[dict[str, str]], int]:
    """A release list: 1 to releaseKindsMax distinct aliens of the live ruleset with whole counts of at least 1."""
    if not isinstance(value, list) or not 1 <= len(value) <= int(_RULES["releaseKindsMax"]):
        return [problem(field, "shape")], 0
    problems: list[dict[str, str]] = []
    seen: set[str] = set()
    total = 0
    for i, entry in enumerate(value):
        name = f"{field}[{i}]"
        if not isinstance(entry, Mapping) or set(entry) != {"type", "count"}:
            problems.append(problem(name, "shape"))
            continue
        kind = entry["type"]
        if not isinstance(kind, str) or kind in seen:
            problems.append(problem(f"{name}.type", "duplicate" if kind in seen else "type"))
        elif aliens is not None and kind not in aliens:
            problems.append(problem(f"{name}.type", "unknown_alien"))
        if isinstance(kind, str):
            seen.add(kind)
        count = _number(entry["count"])
        if count is None or count != count.to_integral_value() or count < 1:
            problems.append(problem(f"{name}.count", "range"))
        else:
            total += int(count)
    return problems, total


def _phase_problems(phase: Any, i: int, aliens: Mapping[str, Any] | None) -> tuple[list[dict[str, str]], int]:
    field = f"phases[{i}]"
    if not isinstance(phase, Mapping) or not _PHASE_KEYS <= set(phase) <= _PHASE_KEYS | {"onEnter"}:
        return [problem(field, "shape")], 0
    problems: list[dict[str, str]] = []
    name = phase["name"]
    if not (name_ok(name) and len(name) <= int(_RULES["phaseNameMaxLength"])):
        problems.append(problem(f"{field}.name", "length"))
    if i == 0:
        if phase["fromPct"] != 100 or isinstance(phase["fromPct"], bool):
            problems.append(problem(f"{field}.fromPct", "first_is_100"))
    elif not _whole_in(phase["fromPct"], _RULES["fromPct"]):
        problems.append(problem(f"{field}.fromPct", "range"))
    if not _stepped(phase["speedFactor"], _RULES["speedFactor"], _RULES["speedFactorStep"]):
        problems.append(problem(f"{field}.speedFactor", "range"))
    if not _whole_in(phase["armour"], _RULES["armour"]):
        problems.append(problem(f"{field}.armour", "range"))
    total = 0
    if "onEnter" in phase:
        on_enter = phase["onEnter"]
        if not isinstance(on_enter, Mapping) or not on_enter or any(k not in _ON_ENTER_KEYS for k in on_enter):
            return [*problems, problem(f"{field}.onEnter", "shape")], 0
        if i == 0 and set(on_enter) != {"selfBubbles"}:
            problems.append(problem(f"{field}.onEnter", "first_phase_bubbles_only"))  # it is the boss as it arrives
        if "selfBubbles" in on_enter and not _whole_in(on_enter["selfBubbles"], _RULES["selfBubbles"]):
            problems.append(problem(f"{field}.onEnter.selfBubbles", "range"))
        if "giveBubbles" in on_enter:
            gift = on_enter["giveBubbles"]
            rules = _RULES["giveBubbles"]
            if (
                not isinstance(gift, Mapping)
                or set(gift) != {"layers", "radius"}
                or gift["layers"] != rules["layers"]
                or not _stepped(gift["radius"], rules["radius"], rules["radiusStep"])
            ):
                problems.append(problem(f"{field}.onEnter.giveBubbles", "range"))
        if "release" in on_enter:
            found, total = _release_problems(on_enter["release"], f"{field}.onEnter.release", aliens)
            problems += found
    return problems, total


def boss_problems(body: Mapping[str, Any], aliens: Mapping[str, Any] | None = None) -> list[dict[str, str]]:
    """A boss's name, stats, phases and releases inside `bossMaker`; `aliens` (the live ruleset's) for the releases."""
    problems: list[dict[str, str]] = []
    if not name_ok(body.get("name")) or len(str(body.get("name"))) > int(_RULES["nameMaxLength"]):
        problems.append(problem("name", "length"))
    if not _stepped(body.get("hp"), _RULES["hp"], _RULES["hpStep"]):
        problems.append(problem("hp", "range"))
    if not _stepped(body.get("speed"), _RULES["speed"], _RULES["speedStep"]):
        problems.append(problem("speed", "range"))
    for stat in ("leak", "bounty"):
        if not _whole_in(body.get(stat), _RULES[stat]):
            problems.append(problem(stat, "range"))
    wave = body.get("wave")
    if isinstance(wave, bool) or _number(wave) not in {Decimal(w) for w in _RULES["waves"]}:
        problems.append(problem("wave", "enum"))  # the boss wave it is meant for: the trial plays it there
    phases = body.get("phases")
    total = 0
    if not isinstance(phases, list) or not _RULES["phases"]["min"] <= len(phases) <= _RULES["phases"]["max"]:
        problems.append(problem("phases", "count"))
    else:
        previous = None
        for i, phase in enumerate(phases):
            found, released = _phase_problems(phase, i, aliens)
            problems += found
            total += released
            pct = phase.get("fromPct") if isinstance(phase, Mapping) else None
            number = _number(pct)
            if number is not None and previous is not None and number >= previous:
                problems.append(problem(f"phases[{i}].fromPct", "falling"))  # each phase starts lower
            previous = number if number is not None else previous
    if "onDefeatRelease" in body and body["onDefeatRelease"] != []:
        found, released = _release_problems(body["onDefeatRelease"], "onDefeatRelease", aliens)
        problems += found
        total += released
    if total > int(_RULES["releaseTotalMax"]):
        problems.append(problem("phases", "too_many_released"))
    return problems


def art_problems(art: Any, phases: int) -> list[dict[str, str]]:
    """One list per phase: no walk yet, or exactly FRAMES distinct library picture IDs."""
    if not isinstance(art, list) or len(art) != phases:
        return [problem("art", "phases")]
    problems = []
    for i, walk in enumerate(art):
        if not isinstance(walk, list) or (walk and len(walk) != FRAMES):
            problems.append(problem(f"art[{i}]", "frames"))
        elif not all(is_picture_id(p) for p in walk) or len(set(walk)) != len(walk):
            problems.append(problem(f"art[{i}]", "pattern"))
    return problems


def _dynamo(value: Any) -> Any:
    """Numbers as DynamoDB keeps them (Decimal), recursively."""
    if isinstance(value, bool) or value is None or isinstance(value, str):
        return value
    if isinstance(value, int | float | Decimal):
        return Decimal(str(value))
    if isinstance(value, Mapping):
        return {k: _dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_dynamo(v) for v in value]
    return value


def stored_boss(body: Mapping[str, Any]) -> dict[str, Any]:
    """The boss's checked fields as the item keeps them."""
    return {
        "name": body["name"],
        "wave": _dynamo(body["wave"]),
        **{s: _dynamo(body[s]) for s in STATS},
        "phases": _dynamo(list(body["phases"])),
        "onDefeatRelease": _dynamo(list(body.get("onDefeatRelease") or [])),
    }


def _json_number(value: Any) -> int | float:
    number = Decimal(str(value))
    return int(number) if number == number.to_integral_value() else float(number)


def _releases(value: Any) -> list[dict[str, Any]]:
    return [{"type": str(r["type"]), "count": int(r["count"])} for r in value]


def ruleset_entry(item: Mapping[str, Any]) -> dict[str, Any]:
    """The boss as the ruleset's `bosses.<id>` (game-core Boss): integers stay integers, speeds are floats."""
    phases = []
    for phase in plain(item["phases"]):
        out: dict[str, Any] = {
            "fromPct": int(phase["fromPct"]),
            "name": str(phase["name"]),
            "speedFactor": float(phase["speedFactor"]),
            "armour": int(phase["armour"]),
        }
        on_enter = phase.get("onEnter")
        if on_enter:
            actions: dict[str, Any] = {}
            if "selfBubbles" in on_enter:
                actions["selfBubbles"] = int(on_enter["selfBubbles"])
            if "giveBubbles" in on_enter:
                gift = on_enter["giveBubbles"]
                actions["giveBubbles"] = {"layers": int(gift["layers"]), "radius": float(gift["radius"])}
            if "release" in on_enter:
                actions["release"] = _releases(on_enter["release"])
            out["onEnter"] = actions
        phases.append(out)
    entry: dict[str, Any] = {
        "name": str(item["name"]),
        "hp": int(_json_number(item["hp"])),
        "speed": float(item["speed"]),
        "leak": int(_json_number(item["leak"])),
        "bounty": int(_json_number(item["bounty"])),
        "slowFactorPct": SLOW_FACTOR_PCT,
        "phases": phases,
    }
    if item.get("onDefeatRelease"):
        entry["onDefeatRelease"] = _releases(plain(item["onDefeatRelease"]))
    return entry


def manifest_entries(item: Mapping[str, Any], template: Mapping[str, Any] | None) -> dict[str, dict[str, Any]]:
    """Each phase's walk as a manifest asset: its six approved pictures, feet down like every alien walk."""
    anchor = list(template["anchor"]) if template else DEFAULT_ANCHOR
    return {
        asset_id(str(item["bossId"]), n): {
            "frames": [f"/pictures/v1/{p}.png" for p in walk],
            "anchor": anchor,
            "size": SIZE,
        }
        for n, walk in enumerate(item["art"], start=1)
    }


def boss_summary(item: Mapping[str, Any]) -> dict[str, Any]:
    out = {
        "bossId": item.get("bossId"),
        "name": item.get("name"),
        "wave": plain(item.get("wave")),
        **{s: plain(item.get(s)) for s in STATS},
        "phases": plain(item.get("phases") or []),
        "onDefeatRelease": plain(item.get("onDefeatRelease") or []),
        "art": [list(w) for w in item.get("art") or []],
        "status": item.get("status"),
    }
    for key in ("rulesetVersion", "assetManifestVersion", "publishedAt", "updatedAt"):
        if item.get(key) is not None:
            out[key] = item[key]
    publish = item.get("publish")
    if isinstance(publish, Mapping):
        out["publish"] = {k: plain(v) for k, v in publish.items() if k != "ticks"}
    return out
