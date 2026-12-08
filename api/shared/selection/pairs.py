"""Alien Match's pairs (MG4; scope-more-games.md section 4, D8): which questions fit a card, and what the answer card
says. A pair is a question card and its answer card; turning both over makes the pair, which is the play's answer to
that question (always right, so it counts in the learning record); a wrong turn-over is never sent (D8).

A question fits a card when [ASSUMPTION, MG4; cheap to change]:
- it is one step (no `additionalSteps`), with a prompt text of at most PROMPT_MAX characters (the question card);
- its first accepted answer is one canonical answer (no step joiner) that the answer card can say in at most
  LABEL_MAX characters with no space: a MULTIPLE_CHOICE option's text (a picture option does not fit), a
  NUMBER_SELECT number, a TYPED word or number.

A play never holds two pairs with the same answer card (compared without case), or a child could not tell which
question it answers. Used where a play starts (R77, `choose_pairs`), where each item is sent (`pair_label`), and where
the admin and the publisher count how deep a deck is (`read_pair_counts`, so Make it for me offers only decks that
can start).
"""

from __future__ import annotations

import dataclasses
from collections.abc import Iterable, Mapping, Sequence
from typing import Any

from shared import generators
from shared.rules.contracts import LIMITS
from shared.selection.bank import Unit, read_versions, units_for_band
from shared.selection.by_topic import ItemPlan, item_id
from shared.selection.plan import _shown

ALIEN_MATCH = "alien-match"
TYPES = ("MULTIPLE_CHOICE", "NUMBER_SELECT", "TYPED")
LABEL_MAX = 12  # an answer card's text, in characters
PROMPT_MAX = 60  # a question card's text, in characters
# The bank counts' key for questions that fit a card (games.bank_counts; the admin's deck counts read it too).
PAIR_COUNT = "CARD_PAIR"
_JOINER = LIMITS["answer"]["stepJoiner"]


def pair_label(shown: Mapping[str, Any]) -> str | None:
    """What the answer card says for this question (as the version or template instance shows it), or None when the
    question does not fit a card."""
    kind = shown.get("interactionType")
    if kind not in TYPES or shown.get("additionalSteps"):
        return None
    prompt = shown.get("prompt")
    text = prompt.get("text") if isinstance(prompt, Mapping) else None
    if not isinstance(text, str) or not text.strip() or len(text) > PROMPT_MAX:
        return None
    spec = shown.get("answerSpecification")
    accepted = spec.get("accepted") if isinstance(spec, Mapping) else None
    first = accepted[0] if isinstance(accepted, list) and accepted else None
    if not isinstance(first, str) or not first or _JOINER in first:
        return None
    label: Any = first
    if kind == "MULTIPLE_CHOICE":
        payload = shown.get("activityPayload")
        options = payload.get("options") if isinstance(payload, Mapping) else None
        option = next((o for o in options or [] if isinstance(o, Mapping) and o.get("id") == first), None)
        label = option.get("text") if option is not None and option.get("assetId") is None else None
    if not isinstance(label, str) or not label or len(label) > LABEL_MAX or any(c.isspace() for c in label):
        return None
    return label


def choose_pairs(
    plans: Sequence[ItemPlan], versions: Mapping[tuple[str, str], Mapping[str, Any]], wanted: int
) -> list[ItemPlan]:
    """The first `wanted` planned items that fit a card, no two with the same answer card, numbered again i-01... in
    their order (the item ID is a label: each item's instance, option order and clips are already fixed)."""
    kept: list[ItemPlan] = []
    seen: set[str] = set()
    for plan in plans:
        if len(kept) == wanted:
            break
        version = versions.get((plan.unit.activity_id, plan.unit.version))
        label = pair_label(_shown(version, plan.resolved)) if version is not None else None
        if label is None or label.casefold() in seen:
            continue
        seen.add(label.casefold())
        kept.append(dataclasses.replace(plan, item_id=item_id(len(kept) + 1)))
    return kept


def pair_counts(units: Iterable[Unit], versions: Mapping[tuple[str, str], Mapping[str, Any]]) -> dict[str, int]:
    """Questions that fit a card, by activity: 1 for a FIXED activity that fits; for a template, its domainSize when
    its first instance fits [ASSUMPTION: a template's instances share their shape, so the first stands for all;
    numbers and short words in practice]. Activities that do not fit are left out."""
    counts: dict[str, int] = {}
    for unit in units:
        version = versions.get((unit.activity_id, unit.version))
        if version is None or version.get("withdrawn") or unit.interaction_type not in TYPES:
            continue
        shown = _first_instance(version) if unit.template else version
        if shown is not None and pair_label(shown) is not None:
            counts[unit.activity_id] = max(1, unit.domain_size) if unit.template else 1
    return counts


def read_pair_counts(content: Any, headers: Sequence[Mapping[str, Any]], bands: Iterable[int]) -> dict[str, int]:
    """`pair_counts` for every published question of Alien Match's types in these age bands, reading their
    published versions (about ten batch reads for the family bank)."""
    units: dict[tuple[str, str], Unit] = {}
    for band in bands:
        for unit in units_for_band(headers, band, any_subject=True):
            if unit.instance == 0 and unit.interaction_type in TYPES:
                units[(unit.activity_id, unit.version)] = unit
    return pair_counts(units.values(), read_versions(content, units))


def _first_instance(version: Mapping[str, Any]) -> Mapping[str, Any] | None:
    prepared, _ = generators.prepare(version.get("template"), version.get("interactionType"))
    raw = generators.domain_params(prepared) if prepared is not None else None
    if prepared is None or not raw:
        return None
    for index in range(len(raw)):
        instance = generators.instance_at(prepared, raw, index)
        if instance is not None:
            return _shown(version, instance.resolved(prepared.kind, prepared.version))
    return None
