"""Aliens made in the portal (Gate M, AM1; scope-asset-kinds-and-makers.md §3.2, ADR-0041): the draft items, their
checks, and what a published alien adds to the ruleset and the asset manifest.

    pk ALIEN  sk <alienId>   {alienId, name, hp, speed, leak, bounty, traits?, art: [6 approved Alien picture IDs] | [],
                              status DRAFT | PUBLISHED, publish?: {state QUEUED | RUNNING | DONE | REFUSED, code?,
                              message?, ticks?, updatedAt}, rulesetVersion?, assetManifestVersion?, createdAt,
                              createdBy, updatedAt, publishedAt?}

A made alien has stats inside limits.json `alienMaker` and, from AB1 (ADR-0057), up to two of the abilities mechanics 4
runs (`traits`, C6.1): armour, bubbles, flying, cluster, healer, children, inside `alienMaker.traits`. Its walk is six
approved Alien pictures, made in the portal from one drawing by the shared animator. Publishing it (the publisher's
`publishAlien`) writes a ruleset `<release ruleset>-a<n>` with `aliens.<alienId>` added, and an asset manifest `m<n>`
with `alien-<alienId>-walk` added; a published alien is fixed.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from decimal import Decimal
from typing import Any

from shared.content import LIMITS, plain, problem
from shared.pictures import is_picture_id

ALIEN_PK = "ALIEN"
_RULES: Mapping[str, Any] = LIMITS["alienMaker"]
ALIEN_ID = re.compile(str(_RULES["idPattern"]).removesuffix("$") + r"\Z")
NAME_MAX: int = int(_RULES["nameMaxLength"])
FRAMES: int = int(_RULES["frames"])
SPEED_STEP = Decimal(str(_RULES["speedStep"]))
STATS = ("hp", "speed", "leak", "bounty")
_TRAITS: Mapping[str, Any] = _RULES["traits"]
TRAIT_KEYS = ("armour", "bubbles", "flying", "cluster", "healer", "children")
RADIUS_STEP = Decimal(str(_TRAITS["healer"]["radiusStep"]))
DEFAULT_HEAL_PERIOD = 3.0  # C6.1 Patchling: the shared healer clock when the ruleset has no healer yet
WHOLE = ("hp", "leak", "bounty")
STATUSES = ("DRAFT", "PUBLISHED")
# The manifest entry a made alien's walk copies its anchor and display size from (every alien is drawn the same way,
# web/player/src/game/assets.ts), and the size it falls back to.
TEMPLATE_ASSET = "alien-blob-walk"
DEFAULT_ANCHOR = [0.5, 1.0]
DEFAULT_SIZE = [128, 128]
# A ruleset the publisher wrote ("r4-a2") and the repository ruleset it grew from ("r4").
_MADE_RULESET = re.compile(r"^(?P<family>.+)-a\d+\Z")


def asset_id(alien_id: str) -> str:
    """The manifest asset a made alien walks with (web/player/src/game/assets.ts madeAlienArt)."""
    return f"alien-{alien_id}-walk"


def ruleset_family(version: str) -> str:
    """The release ruleset a version grew from: "r4" for "r4" and for "r4-a3"."""
    match = _MADE_RULESET.match(version)
    return match.group("family") if match else version


def name_ok(value: Any) -> bool:
    """A name children read: 1 to NAME_MAX characters, trimmed, printable, no markup."""
    return (
        isinstance(value, str)
        and 1 <= len(value) <= NAME_MAX
        and value == value.strip()
        and value.isprintable()
        and not any(ch in value for ch in "<>{}")
    )


def _number(value: Any) -> Decimal | None:
    if isinstance(value, bool) or not isinstance(value, int | float | Decimal):
        return None
    try:
        return Decimal(str(value))
    except ArithmeticError:
        return None


def stat_problems(body: Mapping[str, Any]) -> list[dict[str, str]]:
    """Each stat inside its range; hp, leak and bounty whole; speed in steps of speedStep. An alien that releases
    others when defeated may have health up to `traits.childrenHpMax` (the Alien Craft's 120)."""
    problems = []
    traits = body.get("traits")
    carrier = isinstance(traits, Mapping) and "children" in traits
    for stat in STATS:
        value = _number(body.get(stat))
        low, high = Decimal(str(_RULES[stat]["min"])), Decimal(str(_RULES[stat]["max"]))
        if stat == "hp" and carrier:
            high = Decimal(str(_TRAITS["childrenHpMax"]))
        if value is None or not value.is_finite():
            problems.append(problem(stat, "type"))
        elif stat in WHOLE and value != value.to_integral_value():
            problems.append(problem(stat, "whole"))
        elif stat == "speed" and value % SPEED_STEP != 0:
            problems.append(problem(stat, "step"))
        elif not low <= value <= high:
            problems.append(problem(stat, "range"))
    return problems


def _whole_in(value: Any, bounds: Mapping[str, Any]) -> bool:
    number = _number(value)
    return (
        number is not None
        and number == number.to_integral_value()
        and Decimal(str(bounds["min"])) <= number <= Decimal(str(bounds["max"]))
    )


def trait_problems(traits: Any, aliens: Mapping[str, Mapping[str, Any]] | None = None) -> list[dict[str, str]]:
    """A made alien's abilities (AB1): an object of at most `traits.max` of TRAIT_KEYS, each inside its bounds.
    `aliens` (the live ruleset's) checks that children are aliens that release nothing themselves (C6.3)."""
    if not isinstance(traits, Mapping):
        return [problem("traits", "type")]
    problems = [problem(f"traits.{k}", "additionalProperties") for k in traits if k not in TRAIT_KEYS]
    if len(traits) > int(_TRAITS["max"]):
        problems.append(problem("traits", "too_many"))
    for key in ("armour", "bubbles"):
        if key in traits and not _whole_in(traits[key], _TRAITS[key]):
            problems.append(problem(f"traits.{key}", "range"))
    for key in ("flying", "cluster"):
        if key in traits and traits[key] is not True:
            problems.append(problem(f"traits.{key}", "const"))
    if "healer" in traits:
        healer = traits["healer"]
        bounds = _TRAITS["healer"]
        if not isinstance(healer, Mapping) or set(healer) != {"amount", "radius"}:
            problems.append(problem("traits.healer", "shape"))
        else:
            if not _whole_in(healer["amount"], bounds["amount"]):
                problems.append(problem("traits.healer.amount", "range"))
            radius = _number(healer["radius"])
            low, high = Decimal(str(bounds["radius"]["min"])), Decimal(str(bounds["radius"]["max"]))
            if radius is None or not low <= radius <= high or radius % RADIUS_STEP != 0:
                problems.append(problem("traits.healer.radius", "range"))
    if "children" in traits:
        children = traits["children"]
        bounds = _TRAITS["children"]
        if not isinstance(children, list) or not 1 <= len(children) <= int(bounds["kindsMax"]):
            problems.append(problem("traits.children", "shape"))
        else:
            seen: set[str] = set()
            for i, child in enumerate(children):
                name = f"traits.children[{i}]"
                if not isinstance(child, Mapping) or set(child) != {"type", "count"}:
                    problems.append(problem(name, "shape"))
                    continue
                kind = child["type"]
                if not isinstance(kind, str) or kind in seen:
                    problems.append(problem(f"{name}.type", "duplicate" if kind in seen else "type"))
                elif aliens is not None:
                    alien = aliens.get(kind)
                    if alien is None:
                        problems.append(problem(f"{name}.type", "unknown_alien"))
                    elif isinstance(alien.get("traits"), Mapping) and "children" in alien["traits"]:
                        problems.append(problem(f"{name}.type", "releases_aliens"))  # C6.3: one generation deep
                if isinstance(kind, str):
                    seen.add(kind)
                if not _whole_in(child["count"], bounds["count"]):
                    problems.append(problem(f"{name}.count", "range"))
    return problems


def stored_traits(traits: Mapping[str, Any]) -> dict[str, Any]:
    """The abilities as DynamoDB keeps them (Decimal numbers)."""
    out: dict[str, Any] = {}
    for key, value in traits.items():
        if key in ("armour", "bubbles"):
            out[key] = Decimal(str(value)).to_integral_value()
        elif key == "healer":
            out[key] = {"amount": Decimal(str(value["amount"])).to_integral_value(),
                        "radius": Decimal(str(value["radius"])).quantize(RADIUS_STEP)}  # fmt: skip
        elif key == "children":
            out[key] = [{"type": c["type"], "count": Decimal(str(c["count"])).to_integral_value()} for c in value]
        else:
            out[key] = True
    return out


def heal_period(ruleset: Mapping[str, Any]) -> float:
    """The ruleset's one healer clock (C6.1): every healer must share it."""
    for alien in ruleset.get("aliens", {}).values():
        healer = alien.get("traits", {}).get("healer") if isinstance(alien.get("traits"), Mapping) else None
        if isinstance(healer, Mapping) and healer.get("period") is not None:
            return float(healer["period"])
    return DEFAULT_HEAL_PERIOD


def art_problems(art: Any) -> list[dict[str, str]]:
    """No walk yet, or exactly FRAMES distinct library picture IDs (approval and kind are checked against the table)."""
    if not isinstance(art, list) or (art and len(art) != FRAMES):
        return [problem("art", "frames")]
    if not all(is_picture_id(p) for p in art) or len(set(art)) != len(art):
        return [problem("art", "pattern")]
    return []


def stored_stats(body: Mapping[str, Any]) -> dict[str, Any]:
    """The stats as DynamoDB keeps them (Decimal; whole numbers as such)."""
    out: dict[str, Any] = {}
    for stat in STATS:
        value = Decimal(str(body[stat]))
        out[stat] = value.to_integral_value() if stat in WHOLE else value.quantize(SPEED_STEP)
    return out


def ruleset_entry(item: Mapping[str, Any], mechanics: int, period: float = DEFAULT_HEAL_PERIOD) -> dict[str, Any]:
    """The alien as a ruleset entry: mechanics 3 and later require `traits` (AB1: the made alien's abilities, a healer
    on the ruleset's shared clock `period`). Before mechanics 3 a made alien has no abilities to write."""
    entry: dict[str, Any] = {"name": str(item["name"]), **{s: plain(item[s]) for s in STATS}}
    entry["speed"] = float(entry["speed"])
    if mechanics >= 3:
        traits: dict[str, Any] = {}
        for key, value in plain(item.get("traits") or {}).items():
            if key == "healer":
                traits[key] = {"amount": int(value["amount"]), "radius": float(value["radius"]), "period": period}
            elif key == "children":
                traits[key] = [{"type": str(c["type"]), "count": int(c["count"])} for c in value]
            elif key in ("armour", "bubbles"):
                traits[key] = int(value)
            else:
                traits[key] = True
        entry["traits"] = traits
    return entry


def manifest_entry(item: Mapping[str, Any], template: Mapping[str, Any] | None) -> dict[str, Any]:
    """The walk as a manifest asset: the six approved pictures, drawn like every other alien."""
    return {
        "frames": [f"/pictures/v1/{p}.png" for p in item["art"]],
        "anchor": list(template["anchor"]) if template else DEFAULT_ANCHOR,
        "size": list(template["size"]) if template else DEFAULT_SIZE,
    }


def alien_summary(item: Mapping[str, Any]) -> dict[str, Any]:
    out = {
        "alienId": item.get("alienId"),
        "name": item.get("name"),
        **{s: plain(item.get(s)) for s in STATS},
        "traits": plain(item.get("traits") or {}),
        "art": list(item.get("art") or []),
        "status": item.get("status"),
    }
    for key in ("rulesetVersion", "assetManifestVersion", "publishedAt", "updatedAt"):
        if item.get(key) is not None:
            out[key] = item[key]
    publish = item.get("publish")
    if isinstance(publish, Mapping):
        out["publish"] = {k: plain(v) for k, v in publish.items() if k != "ticks"}
    return out
