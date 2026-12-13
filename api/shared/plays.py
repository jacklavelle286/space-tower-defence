"""Plays: one go at a game outside a run (scope-more-games.md section 3.2; ADR-0061; MG1).

Items in the `game` table, beside runs (no new table):

    PLAY  U#<sub> / PLAY#<playId>     gameId, deckId, gamesVersion, status (IN_PROGRESS | FINISHED), ageBand,
                                      difficulty, seed, revision, writerGeneration, createdAt, lastPlayedAt,
                                      finishedAt (once finished), items[]
          items[]: itemId, subject, topicId, activityId, activityVersion, interactionType, resolved, presentation,
                   clips{variant: {speechId, speechVersion, clipKey}}, status (UNRESOLVED | SUCCEEDED | FAILED |
                   VOIDED), attempts[{n, answer, correct, recordedAt, clientTime?}]
          guest (Colony Run, PG4): {schoolYear, items[]}: a second player's questions for their school year, the items
                   as above with itemIds g-01 ...; never judged here or counted anywhere (R79 knows only `items`)
    GAME  U#<sub> / GAME#<gameId>     plays, bestScore, lastPlayedAt (what Home and My progress show, MG3)
    CARD  U#<sub> / CARD#<activityId> Mission Flashcards only: box 1-3 and dueAt (D5)

Judging (D3): the browser judges at once with the shared canonical answers; the answers come here in batches and the
server judges each again against the pinned version (or the stored template instance), exactly as a run's slot is
judged (`ops.accepted_answers`). Only the server's verdict is stored or counted.

An item takes up to `attemptsPerItem` tries, in order (n = 1, 2, 3): a right answer resolves it SUCCEEDED, the last
wrong one FAILED. A withdrawn or missing pinned version voids it (never counted). A replayed (itemId, n) is
ALREADY_APPLIED with the stored verdict, so a retried batch changes nothing.

The learning record (D8): an item counts in `SUM#<subject>#<topicId>` once, in the transaction of the batch that
resolves it, so answers count even if the play is never finished. Finishing fails every item that has attempts but is
still unresolved (counted too), closes the play, and updates GAME and, for Flashcards, CARD. Items never attempted are
not counted.
"""

from __future__ import annotations

import copy
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any

from shared.bounds import KEY_ID
from shared.games import ATTEMPTS_PER_ITEM, BOX_DAYS, Deck
from shared.runs import RESOLVED_FIELDS, VERSION_FIELDS, plain, resolved_of
from shared.selection.by_topic import ItemPlan
from shared.selection.pairs import ALIEN_MATCH, pair_label
from shared.session import iso_z

PLAY_PREFIX = "PLAY#"
GAME_PREFIX = "GAME#"
CARD_PREFIX = "CARD#"
RESOLVED = ("SUCCEEDED", "FAILED")
FLASHCARDS = "flashcards"


def play_sk(play_id: str) -> str:
    return f"{PLAY_PREFIX}{play_id}"


def game_sk(game_id: str) -> str:
    return f"{GAME_PREFIX}{game_id}"


def card_sk(activity_id: str) -> str:
    return f"{CARD_PREFIX}{activity_id}"


# --- The PLAY item --------------------------------------------------------------------------------------------------


def new_play_item(
    *,
    pk: str,
    play_id: str,
    deck: Deck,
    games_version: str,
    age_band: int,
    difficulty: str,
    seed: str,
    generation: int,
    plans: Sequence[ItemPlan],
    now: str,
    countdown: int | None = None,
    guest: tuple[int, Sequence[ItemPlan]] | None = None,
) -> dict[str, Any]:
    """The PLAY item R77 puts: IN_PROGRESS, revision 0, every item UNRESOLVED with its version pinned. A Rocket
    Countdown play pins its countdown (`countdownSeconds`, MG5: chosen by the child's school year at the start). A
    Colony Run play with a second player keeps the guest's school year and questions (`guest`, PG4)."""
    pinned: dict[str, Any] = {} if countdown is None else {"countdownSeconds": countdown}
    if guest is not None:
        pinned["guest"] = {"schoolYear": guest[0], "items": _item_rows(guest[1])}
    return {
        **pinned,
        "pk": pk,
        "sk": play_sk(play_id),
        "gameId": deck.game_id,
        "deckId": deck.deck_id,
        "gamesVersion": games_version,
        "status": "IN_PROGRESS",
        "ageBand": age_band,
        "difficulty": difficulty,
        "seed": seed,
        "revision": 0,
        "writerGeneration": generation,
        "createdAt": now,
        "lastPlayedAt": now,
        "items": _item_rows(plans),
    }


def _item_rows(plans: Sequence[ItemPlan]) -> list[dict[str, Any]]:
    return [
        {
            "itemId": plan.item_id,
            "subject": plan.unit.subject,
            "topicId": plan.unit.topic_id,
            "activityId": plan.unit.activity_id,
            "activityVersion": plan.unit.version,
            "interactionType": plan.unit.interaction_type,
            "resolved": plan.resolved,
            "presentation": dict(plan.presentation),
            "clips": {variant: dict(ref) for variant, ref in plan.clips.items()},
            "status": "UNRESOLVED",
            "attempts": [],
        }
        for plan in plans
    ]


def pins_of(items: Sequence[Mapping[str, Any]]) -> set[tuple[str, str]]:
    return {(str(item.get("activityId")), str(item.get("activityVersion"))) for item in items}


def guest_items(play: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    """A Colony Run guest's items (PG4), or none."""
    guest = play.get("guest")
    items = guest.get("items") if isinstance(guest, Mapping) else None
    return [item for item in items if isinstance(item, Mapping)] if isinstance(items, list) else []


def all_pins(play: Mapping[str, Any]) -> set[tuple[str, str]]:
    """Every version a play's view needs: its items' and its guest's."""
    return pins_of([*(play.get("items") or []), *guest_items(play)])


# --- Views ----------------------------------------------------------------------------------------------------------


def score_of(items: Sequence[Mapping[str, Any]]) -> dict[str, int]:
    succeeded = sum(1 for item in items if item.get("status") == "SUCCEEDED")
    failed = sum(1 for item in items if item.get("status") == "FAILED")
    return {"answered": succeeded + failed, "succeeded": succeeded, "failed": failed}


def _attempts(item: Mapping[str, Any]) -> list[Mapping[str, Any]]:
    attempts = item.get("attempts")
    return [a for a in attempts if isinstance(a, Mapping)] if isinstance(attempts, list) else []


def item_entry(item: Mapping[str, Any], version: Mapping[str, Any] | None) -> dict[str, Any]:
    """One item as R77 and R78 send it: the run pack's allow-listed definition fields (G R10), so the browser can show
    and judge it, plus its status and recorded attempts. A withdrawn or missing version sends no definition."""
    entry: dict[str, Any] = {
        name: plain(item.get(name))
        for name in ("itemId", "subject", "topicId", "activityId", "activityVersion", "presentation")
    }
    clips = item.get("clips") if isinstance(item.get("clips"), Mapping) else {}
    entry["clips"] = {
        str(variant): ref.get("clipKey") for variant, ref in sorted(clips.items()) if isinstance(ref, Mapping)
    }
    entry["status"] = item.get("status")
    entry["attempts"] = [
        {"n": plain(a.get("n")), "answer": a.get("answer"), "correct": a.get("correct")} for a in _attempts(item)
    ]
    withdrawn = version is None or bool(version.get("withdrawn"))
    entry["withdrawn"] = withdrawn
    entry["resolved"] = None
    if not withdrawn and version is not None:
        for name in VERSION_FIELDS:
            if version.get(name) is not None:
                entry[name] = plain(version[name])
        resolved = resolved_of(item)
        if resolved is not None:
            entry["resolved"] = {name: plain(resolved[name]) for name in RESOLVED_FIELDS}
            entry.update(entry["resolved"])
    return entry


def play_summary(play: Mapping[str, Any]) -> dict[str, Any]:
    """What R79 answers with beside its results: the play without its items' definitions."""
    items = plain(play.get("items")) or []
    summary: dict[str, Any] = {"playId": str(play["sk"]).removeprefix(PLAY_PREFIX)}
    for name in ("gameId", "deckId", "gamesVersion", "status", "difficulty", "revision", "createdAt", "lastPlayedAt"):
        summary[name] = plain(play.get(name))
    if play.get("finishedAt") is not None:
        summary["finishedAt"] = play["finishedAt"]
    if play.get("countdownSeconds") is not None:
        summary["countdownSeconds"] = plain(play["countdownSeconds"])
    summary["score"] = score_of(items)
    return summary


def play_view(
    play: Mapping[str, Any],
    versions: Mapping[tuple[str, str], Mapping[str, Any]],
    boxes: Mapping[str, int] | None = None,
) -> dict[str, Any]:
    """R77's and R78's `play`: the summary and every item with its definition. Mission Flashcards passes `boxes` (the
    card's box before this play, by activityId; a card never seen is in box 1), so each item says where it stands.
    An Alien Match item says what its answer card shows (`pair`, MG4; None when withdrawn: the pair is left out)."""
    view = play_summary(play)
    items = play.get("items") if isinstance(play.get("items"), list) else []
    view["items"] = []
    for item in items:
        if not isinstance(item, Mapping):
            continue
        entry = item_entry(item, versions.get((str(item.get("activityId")), str(item.get("activityVersion")))))
        if boxes is not None:
            entry["box"] = boxes.get(str(item.get("activityId")), 1)
        if play.get("gameId") == ALIEN_MATCH:
            entry["pair"] = None if entry["withdrawn"] else pair_label(entry)
        view["items"].append(entry)
    guest = play.get("guest")
    if isinstance(guest, Mapping):
        view["guest"] = {
            "schoolYear": plain(guest.get("schoolYear")),
            "items": [
                item_entry(item, versions.get((str(item.get("activityId")), str(item.get("activityVersion")))))
                for item in guest_items(play)
            ],
        }
    return view


# --- Judging a batch (pure) ----------------------------------------------------------------------------------------


@dataclass
class Applied:
    items: list[dict[str, Any]]
    results: list[dict[str, Any]]
    resolutions: list[dict[str, Any]] = field(default_factory=list)  # items resolved by this batch (and finish)
    finished: bool = False
    changed: bool = False


def apply_answers(
    play: Mapping[str, Any],
    answers: Sequence[Mapping[str, Any]],
    accepted_for: Callable[[Mapping[str, Any]], list[str] | None],
    *,
    finish: bool,
    now: str,
) -> Applied:
    """The batch against the stored play, in order. Each answer's result: APPLIED (with `correct` and the item's new
    status, or outcome VOIDED), ALREADY_APPLIED (the stored verdict), or REJECTED with a code: PLAY_FINISHED,
    ITEM_NOT_FOUND, ITEM_RESOLVED, OUT_OF_ORDER. A rejected answer does not stop the others (they are independent)."""
    items = [dict(item) for item in copy.deepcopy(plain(play.get("items")) or [])]
    by_id = {str(item.get("itemId")): item for item in items}
    applied = Applied(items=items, results=[])
    open_play = play.get("status") == "IN_PROGRESS"
    for answer in answers:
        item_key, n = str(answer["itemId"]), int(answer["n"])
        result: dict[str, Any] = {"itemId": item_key, "n": n}
        item = by_id.get(item_key)
        if not open_play:
            applied.results.append({**result, "result": "REJECTED", "code": "PLAY_FINISHED"})
            continue
        if item is None:
            applied.results.append({**result, "result": "REJECTED", "code": "ITEM_NOT_FOUND"})
            continue
        attempts = item["attempts"] = list(_attempts(item))
        recorded = next((a for a in attempts if int(a.get("n", 0)) == n), None)
        if recorded is not None:
            applied.results.append(
                {
                    **result,
                    "result": "ALREADY_APPLIED",
                    "correct": recorded.get("correct"),
                    "itemStatus": item["status"],
                }
            )
            continue
        if item.get("status") != "UNRESOLVED":
            applied.results.append({**result, "result": "REJECTED", "code": "ITEM_RESOLVED"})
            continue
        if n != len(attempts) + 1:
            applied.results.append({**result, "result": "REJECTED", "code": "OUT_OF_ORDER"})
            continue
        accepted = accepted_for(item)
        applied.changed = True
        if accepted is None:  # withdrawn or missing: voided, never counted (as a run's slot, F §4.4)
            item["status"] = "VOIDED"
            applied.results.append({**result, "result": "APPLIED", "outcome": "VOIDED", "itemStatus": "VOIDED"})
            continue
        correct = answer["answer"] in accepted
        attempt: dict[str, Any] = {"n": n, "answer": answer["answer"], "correct": correct, "recordedAt": now}
        if isinstance(answer.get("clientTime"), str):
            attempt["clientTime"] = answer["clientTime"]
        attempts.append(attempt)
        if correct:
            item["status"] = "SUCCEEDED"
        elif n >= ATTEMPTS_PER_ITEM:
            item["status"] = "FAILED"
        if item["status"] in RESOLVED:
            applied.resolutions.append(item)
        applied.results.append({**result, "result": "APPLIED", "correct": correct, "itemStatus": item["status"]})
    if finish and open_play:
        for item in items:
            if item.get("status") == "UNRESOLVED" and _attempts(item):
                item["status"] = "FAILED"
                applied.resolutions.append(item)
        applied.finished = applied.changed = True
    return applied


# --- Write forms ----------------------------------------------------------------------------------------------------


def play_update(play: Mapping[str, Any], applied: Applied, *, generation: int, now: str) -> dict[str, Any]:
    """Update PLAY only at the revision read (a concurrent batch makes this one start again)."""
    expected = int(plain(play.get("revision")) or 0)
    names = {
        "#pk": "pk",
        "#items": "items",
        "#revision": "revision",
        "#lastPlayedAt": "lastPlayedAt",
        "#writerGeneration": "writerGeneration",
    }
    values: dict[str, Any] = {
        ":items": applied.items,
        ":next": expected + 1,
        ":expected": expected,
        ":now": now,
        ":generation": generation,
    }
    update = "SET #items = :items, #revision = :next, #lastPlayedAt = :now, #writerGeneration = :generation"
    if applied.finished:
        names |= {"#status": "status", "#finishedAt": "finishedAt"}
        values[":finished"] = "FINISHED"
        update += ", #status = :finished, #finishedAt = :now"
    return {
        "update": update,
        "names": names,
        "values": values,
        "condition": "attribute_exists(#pk) AND #revision = :expected",
    }


def summary_updates(resolutions: Sequence[Mapping[str, Any]], *, now: str) -> list[tuple[str, dict[str, Any]]]:
    """(sk, update form) per topic resolved: the same SUM# counters a run's resolving op adds to (ops.summary_update),
    by the number this batch resolved. One update per topic, since a transaction may name an item only once."""
    counts: dict[str, list[int]] = {}
    for item in resolutions:
        subject, topic = item.get("subject"), item.get("topicId")
        if not all(isinstance(v, str) and KEY_ID.match(v) for v in (subject, topic)):
            raise ValueError("an item's subject or topicId is not a key ID")
        entry = counts.setdefault(f"SUM#{subject}#{topic}", [0, 0])
        entry[0 if item.get("status") == "SUCCEEDED" else 1] += 1
    forms = []
    for sk, (succeeded, failed) in sorted(counts.items()):
        forms.append(
            (
                sk,
                {
                    "update": (
                        "SET #completed = if_not_exists(#completed, :zero) + :completed, "
                        "#succeeded = if_not_exists(#succeeded, :zero) + :succeeded, "
                        "#failed = if_not_exists(#failed, :zero) + :failed, #lastResolvedAt = :now"
                    ),
                    "names": {
                        "#completed": "completed",
                        "#succeeded": "succeeded",
                        "#failed": "failed",
                        "#lastResolvedAt": "lastResolvedAt",
                    },
                    "values": {
                        ":zero": 0,
                        ":completed": succeeded + failed,
                        ":succeeded": succeeded,
                        ":failed": failed,
                        ":now": now,
                    },
                    "condition": None,
                },
            )
        )
    return forms


def game_update(game: Mapping[str, Any] | None, succeeded: int, *, now: str) -> dict[str, Any]:
    """GAME at finish: one more play, the best score so far, when last played. Conditioned on the plays count read,
    so two finishes cannot both write a best from the same reading."""
    plays = int(plain(game.get("plays")) or 0) if game is not None else 0
    best = int(plain(game.get("bestScore")) or 0) if game is not None else 0
    names = {"#plays": "plays", "#bestScore": "bestScore", "#lastPlayedAt": "lastPlayedAt"}
    values: dict[str, Any] = {":plays": plays + 1, ":best": max(best, succeeded), ":now": now}
    if game is None:
        names["#pk"] = "pk"
        condition = "attribute_not_exists(#pk)"
    else:
        values[":read"] = plays
        condition = "#plays = :read"
    return {
        "update": "SET #plays = :plays, #bestScore = :best, #lastPlayedAt = :now",
        "names": names,
        "values": values,
        "condition": condition,
    }


def card_boxes(cards: Iterable[Mapping[str, Any]]) -> dict[str, int]:
    """The box of each CARD item read, by activityId."""
    return {
        str(card.get("activityId")): int(plain(card.get("box")) or 1)
        for card in cards
        if isinstance(card.get("activityId"), str)
    }


def not_due(cards: Iterable[Mapping[str, Any]], now: datetime) -> set[str]:
    """The activities whose card is not due yet (dueAt after now): a Flashcards deck draws them last (D5)."""
    stamp = iso_z(now)
    return {
        str(card.get("activityId"))
        for card in cards
        if isinstance(card.get("activityId"), str) and isinstance(card.get("dueAt"), str) and card["dueAt"] > stamp
    }


def cards_view(forms: Sequence[tuple[str, Mapping[str, Any]]]) -> list[dict[str, Any]]:
    """R79's `cards` at the finish of a Flashcards play: each card played, its new box and when it is next due."""
    return [
        {"activityId": form["values"][":activity"], "box": form["values"][":box"], "dueAt": form["values"][":due"]}
        for _, form in forms
    ]


def card_updates(
    items: Sequence[Mapping[str, Any]], cards: Mapping[str, Mapping[str, Any]], *, now: datetime
) -> list[tuple[str, dict[str, Any]]]:
    """Flashcards' three boxes (D5), at finish, per activity played: right at the first try moves the card up a box
    (at most the last), anything else puts it back in box 1. It is next due after that box's days
    (limits.json flashcardBoxDays; box 1 is due again at once). `cards` holds the CARD items read, by activityId.
    A template is one card, whatever instance was shown [ASSUMPTION]."""
    outcome: dict[str, bool] = {}
    for item in items:
        if item.get("status") not in RESOLVED:
            continue
        first = _attempts(item)[:1]
        right_first = item.get("status") == "SUCCEEDED" and bool(first) and first[0].get("correct") is True
        activity = str(item.get("activityId"))
        outcome[activity] = outcome.get(activity, True) and right_first
    forms = []
    for activity, up in sorted(outcome.items()):
        old = int(plain(cards.get(activity, {}).get("box")) or 1)  # a card never seen starts in box 1
        box = min(old + 1, len(BOX_DAYS)) if up else 1
        forms.append(
            (
                card_sk(activity),
                {
                    "update": "SET #activityId = :activity, #box = :box, #dueAt = :due, #lastSeenAt = :now",
                    "names": {
                        "#activityId": "activityId",
                        "#box": "box",
                        "#dueAt": "dueAt",
                        "#lastSeenAt": "lastSeenAt",
                    },
                    "values": {
                        ":activity": activity,
                        ":box": box,
                        ":due": iso_z(now + timedelta(days=BOX_DAYS[box - 1])),
                        ":now": iso_z(now),
                    },
                    "condition": None,
                },
            )
        )
    return forms
