"""The four games beside tower defence, and their registry (scope-more-games.md section 3.1; ADR-0061; MG1).

What is fixed in code, per game (never in the registry, so data cannot ask a game to draw a type it cannot):
the interaction types it can show, how many questions one play asks for, and the fewest it will start with.
The registry (`game-data/games/<version>.json`, `contracts/schemas/games.schema.json`) turns games on, gives them
decks (topics by school year) and options inside `contracts/limits.json` `games`, and approved pictures by kind.

The registry is named by its own pointer, `game-data/games/current.json` (`{"gamesVersion": "g<n>"}`), never by a
field in `current.json`: that file's readers refuse unknown keys, so a field there would break a rollback to any
release from before the games (scope section 3.1).
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from shared.rules.contracts import LIMITS
from shared.rules.schema import validate

GAME_LIMITS: Mapping[str, Any] = LIMITS["games"]
GAMES_VERSION = re.compile(r"^g[0-9]{1,6}\Z")
GAME_IDS: tuple[str, ...] = tuple(GAME_LIMITS["gameIds"])
ITEMS_PER_PLAY_MAX: int = GAME_LIMITS["itemsPerPlayMax"]
ATTEMPTS_PER_ITEM: int = GAME_LIMITS["attemptsPerItem"]
BOX_DAYS: tuple[int, ...] = tuple(GAME_LIMITS["flashcardBoxDays"])


class GamesInvalid(ValueError):
    """A registry or pointer file that does not have the shape."""


@dataclass(frozen=True)
class GameRule:
    types: tuple[str, ...]  # the interaction types the game can show
    minimum: int  # the fewest questions a play starts with; fewer is BANK_NOT_READY
    option: str | None  # the registry option that sets how many a play asks for, if any
    default: int  # how many a play asks for without that option


# [PROPOSAL until the MG1 gate] Types from the scope's section 1. Word Lab's are by deck mode (below).
_ANSWER_TYPES = ("MULTIPLE_CHOICE", "PICTURE_SELECT", "NUMBER_SELECT", "TYPED")
RULES: Mapping[str, GameRule] = {
    "flashcards": GameRule(
        _ANSWER_TYPES,
        GAME_LIMITS["deckSize"]["min"],
        "deckSize",
        GAME_LIMITS["deckSize"]["default"],
    ),
    # A pair is a question and its answer, so short answers only (the "fits a card" check on the text is MG4's).
    "alien-match": GameRule(
        ("MULTIPLE_CHOICE", "NUMBER_SELECT", "TYPED"),
        GAME_LIMITS["pairs"]["min"],
        "pairs",
        GAME_LIMITS["pairs"]["default"],
    ),
    # Fast facts: as many as the countdown allows, so a play holds the most a play may [ASSUMPTION: at least 6].
    "rocket-countdown": GameRule(("NUMBER_SELECT", "TYPED"), 6, None, ITEMS_PER_PLAY_MAX),
    "word-lab": GameRule(("ARRANGE", "TYPED", "MULTIPLE_CHOICE"), 6, None, 10),  # [ASSUMPTION] 10 words a play
}
# Word Lab by deck mode (D6): spell it with letters or typing (MG6); fix it with the grammar questions the bank already
# has (MG7); punctuate it needs the PUNCTUATE type, which MG7 adds, so until then such a deck starts nothing.
WORD_LAB_TYPES: Mapping[str, tuple[str, ...]] = {
    "spell": ("ARRANGE", "TYPED"),
    "fix": ("MULTIPLE_CHOICE", "ARRANGE"),
    "punctuate": (),
}


@dataclass(frozen=True)
class Deck:
    game_id: str
    deck_id: str
    title: str
    school_years: tuple[int, ...]
    topics: tuple[str, ...]
    mode: str | None
    options: Mapping[str, int]

    @property
    def types(self) -> tuple[str, ...]:
        """The interaction types a play of this deck may use."""
        if self.game_id == "word-lab":
            return WORD_LAB_TYPES.get(self.mode or "spell", ())
        return RULES[self.game_id].types

    @property
    def wanted(self) -> int:
        """How many questions a play asks for."""
        rule = RULES[self.game_id]
        value = self.options.get(rule.option) if rule.option is not None else None
        return int(value) if isinstance(value, int) else rule.default

    @property
    def minimum(self) -> int:
        return min(RULES[self.game_id].minimum, self.wanted)


def parse_games(data: Any, version: str) -> dict[str, Any]:
    """A registry file, checked against games.schema.json and its own name; GamesInvalid otherwise. Game IDs are
    unique inside it, and deck IDs inside each game."""
    problems = validate("games.schema.json", data, root="games")
    if problems:
        first = problems[0]
        raise GamesInvalid(f"{first['field']}: {first['rule']}")
    if data["version"] != version:
        raise GamesInvalid(f"games/{version}.json: not the registry for this version")
    seen: set[str] = set()
    for game in data["games"]:
        if game["gameId"] in seen:
            raise GamesInvalid(f"games/{version}.json: {game['gameId']} is listed twice")
        seen.add(game["gameId"])
        deck_ids = [deck["deckId"] for deck in game["decks"]]
        if len(set(deck_ids)) != len(deck_ids):
            raise GamesInvalid(f"games/{version}.json: {game['gameId']} lists a deck twice")
    return data


def parse_pointer(data: Any) -> str:
    """`game-data/games/current.json`: exactly `{"gamesVersion": "g<n>"}`."""
    if not isinstance(data, dict) or set(data) != {"gamesVersion"}:
        raise GamesInvalid("games/current.json: must be exactly gamesVersion")
    version = data["gamesVersion"]
    if not isinstance(version, str) or not GAMES_VERSION.match(version):
        raise GamesInvalid("games/current.json.gamesVersion: is malformed")
    return version


def find_deck(registry: Mapping[str, Any], game_id: str, deck_id: str) -> Deck | None:
    """The deck, if the game is in the registry and turned on and has it; else None."""
    game = next((g for g in registry["games"] if g["gameId"] == game_id), None)
    if game is None or game["enabled"] is not True:
        return None
    deck = next((d for d in game["decks"] if d["deckId"] == deck_id), None)
    if deck is None:
        return None
    return Deck(
        game_id=game_id,
        deck_id=deck_id,
        title=deck["title"],
        school_years=tuple(deck["schoolYears"]),
        topics=tuple(deck["topics"]),
        mode=deck.get("mode"),
        options=dict(game["options"]),
    )
