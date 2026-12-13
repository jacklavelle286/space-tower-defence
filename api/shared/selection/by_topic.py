"""Choosing a play's questions by topic (scope-more-games.md section 3.3; MG1).

What `plan.py` does per wave-set slot, without waves: the deck's topics, the child's age band, the interaction types
the game can show, N questions, seeded. Pure, so a test pins a seed and checks the exact result.

- The pool: the band's units (`bank.units_for_band`, any subject: a deck names its own topics) in the deck's topics
  whose interaction type the game can show. A template's second unit is dropped here: a play draws as many instances
  of a template as it needs (below), so the run's "one or two units" counting does not apply.
- Topic order is shuffled with the seed; the questions are taken round-robin over the topics, so a deck of three
  topics mixes them. Inside a topic the FIXED activities come first, each once, in a seeded order; then the topic's
  templates in turn, each giving up to its `domainSize` different instances (Rocket Countdown cannot run out of
  times tables).
- Mission Flashcards passes `later`, the cards not due yet (CARD items, D5): the deck draws the cards that are due or
  new first, and the others only to fill it.
- Planning (`plan_items`) is the run's: each template instance drawn and stored, option and tile order fixed, clips
  copied, all with the play's seed and the item's ID as the label.
"""

from __future__ import annotations

from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from shared.selection.bank import Unit
from shared.selection.draws import shuffle
from shared.selection.plan import BankNotReady, _clips, _presentation, _shown, _Templates


@dataclass(frozen=True)
class ItemPlan:
    item_id: str
    unit: Unit
    presentation: dict[str, Any]
    clips: dict[str, dict[str, str]]
    resolved: dict[str, Any] | None  # a template instance; None for a FIXED activity


def item_id(index: int, prefix: str = "i") -> str:
    """`i-01` ... `i-60` (play-answers.schema.json's itemId); a Colony Run guest's are `g-01` ... (PG4), which R79
    never accepts."""
    return f"{prefix}-{index:02d}"


class _Topic:
    """One topic's queue: FIXED activities once each, then its templates in turn while they have instances left."""

    def __init__(self, units: Sequence[Unit], seed: str, topic: str) -> None:
        self.fixed = shuffle([u for u in units if not u.template], seed, f"play-units:{topic}")
        templates = shuffle([u for u in units if u.template], seed, f"play-templates:{topic}")
        self.templates = [[unit, max(0, unit.domain_size)] for unit in templates]
        self.turn = 0

    def take(self) -> Unit | None:
        if self.fixed:
            return self.fixed.pop(0)
        self.templates = [entry for entry in self.templates if entry[1] > 0]
        if not self.templates:
            return None
        entry = self.templates[self.turn % len(self.templates)]
        self.turn += 1
        entry[1] -= 1
        return entry[0]


def choose_for_play(
    units: Sequence[Unit],
    topics: Sequence[str],
    types: Sequence[str],
    wanted: int,
    seed: str,
    later: Collection[str] = frozenset(),
) -> list[Unit]:
    """Up to `wanted` units (a template may repeat: each repeat is another instance), round-robin over the topics.
    `later` names activities to draw only when the others run out (Mission Flashcards: cards not due yet, D5), so a
    deck still fills when the child knows every card. With `later` empty the draw is the one-pass draw."""
    allowed_topics, allowed_types = set(topics), set(types)
    pool = [
        unit
        for unit in units
        if unit.instance == 0 and unit.topic_id in allowed_topics and unit.interaction_type in allowed_types
    ]
    chosen = _round_robin([u for u in pool if u.activity_id not in later], wanted, seed, "")
    if len(chosen) < wanted:
        chosen += _round_robin([u for u in pool if u.activity_id in later], wanted - len(chosen), seed, "later:")
    return chosen


def _round_robin(units: Sequence[Unit], wanted: int, seed: str, label: str) -> list[Unit]:
    by_topic: dict[str, list[Unit]] = {}
    for unit in units:
        by_topic.setdefault(unit.topic_id, []).append(unit)
    queues = [
        _Topic(by_topic[topic], seed, f"{label}{topic}")
        for topic in shuffle(sorted(by_topic), seed, f"{label}play-topics")
    ]
    chosen: list[Unit] = []
    while len(chosen) < wanted and queues:
        for queue in list(queues):
            if len(chosen) == wanted:
                break
            unit = queue.take()
            if unit is None:
                queues.remove(queue)
            else:
                chosen.append(unit)
    return chosen


def plan_items(
    chosen: Sequence[Unit], versions: Mapping[tuple[str, str], Mapping[str, Any]], seed: str, prefix: str = "i"
) -> list[ItemPlan]:
    """Each chosen unit as a planned item. A missing or withdrawn version, or a template with no instance left, is
    BankNotReady (as for a run: never a partial play)."""
    templates = _Templates(())
    plans: list[ItemPlan] = []
    for index, unit in enumerate(chosen, start=1):
        key = item_id(index, prefix)
        version = versions.get((unit.activity_id, unit.version))
        if version is None or version.get("withdrawn"):
            raise BankNotReady(f"published version of {unit.activity_id} is missing or withdrawn", "VERSION_MISSING")
        resolved = templates.materialise(unit, version, key, seed) if unit.template else None
        plans.append(
            ItemPlan(
                item_id=key,
                unit=unit,
                presentation=_presentation(key, _shown(version, resolved), seed),
                clips=_clips(version),
                resolved=resolved,
            )
        )
    return plans
