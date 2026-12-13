"""The games beside tower defence, and their registry (scope-more-games.md section 3.1; ADR-0061; MG1), with Colony Run
(scope-platform-game.md; ADR-0065; PG2).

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
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from shared.rules.contracts import LIMITS
from shared.rules.schema import validate
from shared.selection.bank import units_for_band
from shared.selection.pairs import PAIR_COUNT
from shared.topics import TOPICS

GAME_LIMITS: Mapping[str, Any] = LIMITS["games"]
GAMES_VERSION = re.compile(r"^g[0-9]{1,6}\Z")
GAME_IDS: tuple[str, ...] = tuple(GAME_LIMITS["gameIds"])
ITEMS_PER_PLAY_MAX: int = GAME_LIMITS["itemsPerPlayMax"]
ATTEMPTS_PER_ITEM: int = GAME_LIMITS["attemptsPerItem"]
BOX_DAYS: tuple[int, ...] = tuple(GAME_LIMITS["flashcardBoxDays"])
MIN_ITEMS_PER_DECK: int = GAME_LIMITS["minItemsPerDeck"]
SCHOOL_YEARS: tuple[int, ...] = tuple(range(len(LIMITS["schoolYears"]["names"])))  # 0 Reception ... 5 Year 5
FIRST_BAND: int = LIMITS["schoolYears"]["firstBand"]  # a school year's band is the year + this (shared/profile.py)
# The content table's registry items: GAMES/DRAFT, the one draft (games_admin.py, R80-R82), and GAMES/V#<gamesVersion>,
# one per published registry with the pictures it uses, for good (plays pin it), written by the publisher.
GAMES_PK, DRAFT_SK, VERSION_PREFIX = "GAMES", "DRAFT", "V#"
DECKS_MAX = 60  # games.schema.json: decks per game
ASSETS_PER_KIND_MAX = 20  # games.schema.json: pictures per kind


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
    # A pair is a question and its answer, so short answers only (MG4: shared/selection/pairs.py, "fits a card").
    "alien-match": GameRule(
        ("MULTIPLE_CHOICE", "NUMBER_SELECT", "TYPED"),
        GAME_LIMITS["pairs"]["min"],
        "pairs",
        GAME_LIMITS["pairs"]["default"],
    ),
    # Fast facts: as many as the countdown allows, so a play holds the most a play may [ASSUMPTION: at least 6].
    "rocket-countdown": GameRule(("NUMBER_SELECT", "TYPED"), 6, None, ITEMS_PER_PLAY_MAX),
    # [ASSUMPTION] 10 words a play
    "word-lab": GameRule(("ARRANGE", "TYPED", "MULTIPLE_CHOICE", "PUNCTUATE"), 6, None, 10),
    # Colony Run (PG2; scope-platform-game.md section 3.2, PD11): every type the panel draws except typed answers
    # (played from the sofa with remotes). A play is one level: up to 6 gates and 3 crystals, so 12 a play leaves spares
    # [PROPOSAL until the PG2 gate].
    "colony-run": GameRule(
        ("MULTIPLE_CHOICE", "PICTURE_SELECT", "NUMBER_SELECT", "ARRANGE", "PUNCTUATE", "OBJECT_MOVE"), 6, None, 12
    ),
}
# Word Lab by deck mode (D6): spell it with letters or typing (MG6); punctuate it with the PUNCTUATE type (MG7); fix it
# with the grammar questions the bank already has, multiple choice and put in order, and PUNCTUATE where a topic
# allows it (MG7).
WORD_LAB_TYPES: Mapping[str, tuple[str, ...]] = {
    "spell": ("ARRANGE", "TYPED"),
    "fix": ("MULTIPLE_CHOICE", "ARRANGE", "PUNCTUATE"),
    "punctuate": ("PUNCTUATE",),
}
# The picture kinds each game draws (scope section 3.5, D7) [PROPOSAL until the MG2 gate]. `card` (MG4) and `rocket`
# (MG5) are the library kinds the games added.
ASSET_KINDS: Mapping[str, tuple[str, ...]] = {
    "flashcards": ("background", "card"),
    "alien-match": ("background", "card", "alien"),
    "rocket-countdown": ("background", "rocket"),
    "word-lab": ("background", "alien"),
    "colony-run": (),  # its art is the catalogue's, not the picture library's (PD7)
}
# The subjects Make it for me takes decks from (scope section 4) [PROPOSAL until the MG2 gate]: Rocket Countdown is
# times tables, bonds and spelling words; Word Lab's spelling decks are the spelling questions. The owner may still
# give any game a deck of any topic by hand.
GAME_SUBJECTS: Mapping[str, tuple[str, ...]] = {
    "flashcards": ("maths", "phonics", "spelling", "grammar"),
    "alien-match": ("maths", "phonics", "spelling", "grammar"),
    "rocket-countdown": ("maths", "spelling"),
    "word-lab": ("spelling",),
    "colony-run": ("maths", "phonics", "spelling", "grammar"),
}
MIX_TOPICS_MAX = 12  # games.schema.json: topics per deck
# The options each game may set (games.schema.json allows any of them on any game; the registry keeps a game's own).
OPTIONS: Mapping[str, tuple[str, ...]] = {
    "flashcards": ("deckSize",),
    "alien-match": ("pairs",),
    "rocket-countdown": ("countdownSeconds", "youngCountdownSeconds"),
    "word-lab": (),
    "colony-run": (),
}


ROCKET_COUNTDOWN = "rocket-countdown"
COLONY_RUN = "colony-run"
# Rocket Countdown (D4: no fail state, a longer countdown for the youngest). D4 says Years 1-2; Reception is younger
# still, so Reception to Year 2 get `youngCountdownSeconds`, as limits.json games.$comment says [ASSUMPTION until the
# MG5 gate].
YOUNG_LAST_YEAR = 2


def countdown_seconds(options: Mapping[str, Any], own_band: int) -> int:
    """How long a Rocket Countdown play counts down for a child whose own school year plays `own_band` (band_for on
    Easy; a legacy profile's age band): the young countdown up to Year 2, else the countdown; each the registry
    option, or its limits.json default."""
    name = "youngCountdownSeconds" if own_band <= FIRST_BAND + YOUNG_LAST_YEAR else "countdownSeconds"
    value = options.get(name)
    if isinstance(value, int) and not isinstance(value, bool):
        return value
    return int(GAME_LIMITS[name]["default"])


def types_for(game_id: str, mode: str | None = None) -> tuple[str, ...]:
    """The interaction types a play of this game (and Word Lab deck mode) may use."""
    if game_id == "word-lab":
        return WORD_LAB_TYPES.get(mode or "spell", ())
    return RULES[game_id].types


def count_types(game_id: str, mode: str | None = None) -> tuple[str, ...]:
    """The bank counts' keys that say how deep a deck is: its types, or for Alien Match the questions that fit a card
    (MG4, `bank_counts(..., pairs=)`), so a deck is offered and published only when a play can start."""
    return (PAIR_COUNT,) if game_id == "alien-match" else types_for(game_id, mode)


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
        return types_for(self.game_id, self.mode)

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


def default_options(game_id: str) -> dict[str, int]:
    """A game's options at their limits.json defaults."""
    return {name: int(GAME_LIMITS[name]["default"]) for name in OPTIONS[game_id]}


def deck_minimum(game_id: str, options: Mapping[str, Any]) -> int:
    """The fewest questions a play of this game starts with, under these options (Deck.minimum)."""
    rule = RULES[game_id]
    value = options.get(rule.option) if rule.option is not None else None
    wanted = int(value) if isinstance(value, int) else rule.default
    return min(rule.minimum, wanted)


# --- The bank, counted as plays draw it (MG2) -------------------------------------------------------------------------

Counts = dict[str, dict[int, dict[str, int]]]  # topicId -> school year -> interaction type -> questions


def bank_counts(headers: Iterable[Mapping[str, Any]], pairs: Mapping[str, int] | None = None) -> Counts:
    """Published questions a play can draw, by topic, school year and interaction type, from the activity header
    partition. The same units a play chooses from (`units_for_band(..., any_subject=True)` for the year's band): a
    FIXED activity counts once, a template as many times as it has instances (its domainSize), as `choose_for_play`
    draws them. `pairs` (MG4, `pairs.read_pair_counts`) adds the questions that fit an Alien Match card under
    PAIR_COUNT."""
    rows = list(headers)
    counts: Counts = {}
    for year in SCHOOL_YEARS:
        for unit in units_for_band(rows, year + FIRST_BAND, any_subject=True):
            if unit.instance != 0:
                continue  # a template's second run unit: a play draws instances, not units
            by_type = counts.setdefault(unit.topic_id, {}).setdefault(year, {})
            by_type[unit.interaction_type] = by_type.get(unit.interaction_type, 0) + max(0, unit.domain_size)
            if pairs and unit.activity_id in pairs:
                by_type[PAIR_COUNT] = by_type.get(PAIR_COUNT, 0) + pairs[unit.activity_id]
    return counts


def card_bands() -> list[int]:
    """The age bands of every school year, for `pairs.read_pair_counts`."""
    return [year + FIRST_BAND for year in SCHOOL_YEARS]


def drawable(counts: Counts, topics: Sequence[str], types: Sequence[str], year: int) -> int:
    """How many questions a deck of these topics can draw for one school year, of these types."""
    return sum(counts.get(t, {}).get(year, {}).get(kind, 0) for t in set(topics) for kind in set(types))


# --- A draft registry's checks (R81 saves, the publisher publishes) ---------------------------------------------------

DRAFT_VERSION = "g0"  # stands in for the version a draft does not have yet; a published registry starts at g1


def _field(path: str, rule: str) -> dict[str, str]:
    """A schema problem with the caller's own key names left out (an unknown key is reported on its parent)."""
    field = path.removeprefix("registry.")
    if rule in ("additionalProperties", "propertyNames"):
        field = field.rsplit(".", 1)[0]
    return {"field": field, "rule": rule}


def draft_problems(games: Any) -> list[dict[str, str]]:
    """Everything wrong with a draft's `games` list that does not need the bank or the picture library: the schema,
    each game listed once, each deck once in its game, known topics, a game's own options and picture kinds only, and
    a deck mode on Word Lab decks only. Empty when it would publish (pictures and bank depth are the publisher's)."""
    registry = {"kind": "games", "version": DRAFT_VERSION, "games": games}
    problems = [_field(p["field"], p["rule"]) for p in validate("games.schema.json", registry, root="registry")]
    if problems:
        return problems
    seen: set[str] = set()
    for g, game in enumerate(games):
        game_id = game["gameId"]
        here = f"games[{g}]"
        if game_id in seen:
            problems.append({"field": f"{here}.gameId", "rule": "unique"})
        seen.add(game_id)
        deck_ids: set[str] = set()
        for d, deck in enumerate(game["decks"]):
            if deck["deckId"] in deck_ids:
                problems.append({"field": f"{here}.decks[{d}].deckId", "rule": "unique"})
            deck_ids.add(deck["deckId"])
            problems += [
                {"field": f"{here}.decks[{d}].topics[{t}]", "rule": "known_topic"}
                for t, topic in enumerate(deck["topics"])
                if topic not in TOPICS
            ]
            if "mode" in deck and game_id != "word-lab":
                problems.append({"field": f"{here}.decks[{d}]", "rule": "mode_word_lab_only"})
        if any(name not in OPTIONS[game_id] for name in game["options"]):
            problems.append({"field": f"{here}.options", "rule": "option_for_game"})
        if any(kind not in ASSET_KINDS[game_id] for kind in game["assets"]):
            problems.append({"field": f"{here}.assets", "rule": "kind_for_game"})
    return problems


def registry_pictures(games: Any) -> list[str]:
    """Every picture a registry's (or a draft's) games list, sorted and once each; [] for a malformed list."""
    ids: set[str] = set()
    for game in games if isinstance(games, list) else []:
        assets = game.get("assets") if isinstance(game, Mapping) else None
        for listed in assets.values() if isinstance(assets, Mapping) else []:
            ids.update(p for p in listed if isinstance(p, str)) if isinstance(listed, list) else None
    return sorted(ids)


def thin_decks(games: Sequence[Mapping[str, Any]], counts: Counts) -> list[dict[str, Any]]:
    """Each (deck, school year) of a game turned on that the bank cannot start a play for: fewer questions of a type
    the game can draw than the fewest a play starts with. A play there would be BANK_NOT_READY, so it does not
    publish."""
    out: list[dict[str, Any]] = []
    for game in games:
        if game["enabled"] is not True:
            continue
        need = deck_minimum(game["gameId"], game["options"])
        for deck in game["decks"]:
            types = count_types(game["gameId"], deck.get("mode"))
            for year in deck["schoolYears"]:
                have = drawable(counts, deck["topics"], types, year) if types else 0
                if have < need:
                    out.append(
                        {
                            "gameId": game["gameId"],
                            "deckId": deck["deckId"],
                            "schoolYear": year,
                            "have": have,
                            "need": need,
                        }
                    )
    return out


# --- Make it for me (scope section 3.7) -------------------------------------------------------------------------------


def make_for_me(
    game_id: str, counts: Counts, pictures: Mapping[str, Sequence[str]], *, enabled: bool = False
) -> dict[str, Any] | None:
    """A registry entry for one game from what is published and approved, or None when nothing is deep enough yet.

    - Decks, from the game's subjects (GAME_SUBJECTS): one per topic, for the school years in which that topic holds
      at least `minItemsPerDeck` questions of a type the game can draw (a thinner topic is not offered).
    - A mixed deck per subject and school year [PROPOSAL, MG2] where no topic of that subject is deep enough on its own
      but its topics are together: "Maths mix (Year 4)", the subject's topics with questions for the year, deepest
      first, up to 12. Counted in MG2 on the live bank: Years 3 to 5 have 35 to 39 topics with questions, almost
      none with 12, so without these the older years would get no deck.
    - Every approved picture of the game's kinds, newest first, up to the schema's 20; options at their defaults.
    Word Lab's decks are spelling decks. `enabled` is kept from the draft (a new game starts off)."""
    mode = "spell" if game_id == "word-lab" else None
    types = count_types(game_id, mode)
    subjects = GAME_SUBJECTS[game_id]
    decks: list[dict[str, Any]] = []
    covered: set[tuple[str, int]] = set()
    for topic_id in sorted(counts):
        topic = TOPICS.get(topic_id)
        if topic is None or topic.subject not in subjects:
            continue
        years = [y for y in SCHOOL_YEARS if drawable(counts, [topic_id], types, y) >= MIN_ITEMS_PER_DECK]
        if years:
            decks.append(_deck(topic_id, topic.title, years, [topic_id], mode))
            covered.update((topic.subject, y) for y in years)
    for subject in subjects:
        for year in SCHOOL_YEARS:
            if (subject, year) in covered:
                continue
            depth = {
                t: n
                for t in counts
                if t in TOPICS and TOPICS[t].subject == subject and (n := drawable(counts, [t], types, year)) > 0
            }
            topics = sorted(depth, key=lambda t: (-depth[t], t))[:MIX_TOPICS_MAX]
            if sum(depth[t] for t in topics) >= MIN_ITEMS_PER_DECK:
                year_name = LIMITS["schoolYears"]["names"][year]
                deck_id = f"{subject}-mix-{'r' if year == 0 else f'y{year}'}"
                decks.append(_deck(deck_id, f"{subject.capitalize()} mix ({year_name})", [year], topics, mode))
    if not decks:
        return None
    return {
        "gameId": game_id,
        "enabled": enabled,
        "decks": decks[:DECKS_MAX],
        "options": default_options(game_id),
        "assets": {kind: list(pictures.get(kind, ()))[:ASSETS_PER_KIND_MAX] for kind in ASSET_KINDS[game_id]},
    }


def _deck(deck_id: str, title: str, years: list[int], topics: list[str], mode: str | None) -> dict[str, Any]:
    deck: dict[str, Any] = {"deckId": deck_id, "title": title[:60], "schoolYears": years, "topics": topics}
    if mode is not None:
        deck["mode"] = mode
    return deck
