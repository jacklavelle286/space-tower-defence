"""Stage MG, MG2 (ADR-0061): the game registry's rules (shared/games.py: the bank counted as plays draw it, a draft's
checks, Make it for me) and the publisher's publishGames on moto: games/g<n>.json create-only, then its own pointer
games/current.json with If-Match; current.json is never touched."""

from __future__ import annotations

import json
from typing import Any

import pytest
from test_gd_publish import BUCKET, OPERATOR, Env, publish_handler

from shared.games import (
    DRAFT_SK,
    GAMES_PK,
    MIN_ITEMS_PER_DECK,
    bank_counts,
    draft_problems,
    drawable,
    make_for_me,
    registry_pictures,
    thin_decks,
)
from shared.gd_publish import PublishRefused
from shared.pictures import picture_users
from shared.topics import TOPICS

PK = {"#pk": "pk"}
BG = ["lib-" + "b1" * 16, "lib-" + "b2" * 16]
ALIEN = "lib-" + "a1" * 16


def header(activity_id: str, topic: str, kind: str = "MULTIPLE_CHOICE", **fields: Any) -> dict[str, Any]:
    """A published activity header: what the bank counts read (shared/selection/bank.py units_for_band)."""
    subject = topic.split("-", 1)[0]
    return {
        "pk": "ACT", "sk": activity_id, "subject": subject, "topicId": topic, "rewardCategory": "NORMAL",
        "minAge": 5, "maxAge": 6, "interactionType": kind, "authoringMode": "FIXED", "domainSize": 1,
        "state": "PUBLISHED", "publishedVersion": "20261120T120000Z", **fields,
    }  # fmt: skip


def bank() -> list[dict[str, Any]]:
    """Reception and Year 1 (bands 5 and 6): 12 questions in maths-add-within10 (deep enough), 4 in
    maths-shape-name-2d (thin), an 18-instance NUMBER_SELECT template, 12 spelling ARRANGE questions (Word Lab only),
    and some that count for nobody."""
    items = [header(f"ma-{n:04d}", "maths-add-within10") for n in range(1, 13)]
    items += [header(f"ms-{n:04d}", "maths-shape-name-2d") for n in range(1, 5)]
    items.append(header("mb-0001", "maths-bonds-to10", "NUMBER_SELECT", authoringMode="TEMPLATE", domainSize=18))
    items += [header(f"sp-{n:04d}", "spelling-cvc-build", "ARRANGE") for n in range(1, 13)]
    items.append(header("ma-0090", "maths-add-within10", state="DRAFT"))  # not published
    items.append(header("ma-0091", "maths-add-within10", minAge=8, maxAge=9))  # Year 3 and 4 only
    return items


COUNTS = bank_counts(bank())

FLASHCARDS = {
    "gameId": "flashcards",
    "enabled": True,
    "decks": [
        {"deckId": "adding", "title": "Adding", "schoolYears": [0, 1], "topics": ["maths-add-within10"]},
        {"deckId": "bonds", "title": "Bonds", "schoolYears": [1], "topics": ["maths-bonds-to10"]},
    ],
    "options": {"deckSize": 10},
    "assets": {"background": BG},
}


# --- the rules (pure) -------------------------------------------------------------------------------------------------


def test_the_bank_is_counted_as_plays_draw_it() -> None:
    assert COUNTS["maths-add-within10"] == {
        0: {"MULTIPLE_CHOICE": 12},  # Reception, band 5; the draft ma-0090 is not counted
        1: {"MULTIPLE_CHOICE": 12},
        3: {"MULTIPLE_CHOICE": 1},  # ma-0091, ages 8-9: Years 3 and 4 (bands 8 and 9)
        4: {"MULTIPLE_CHOICE": 1},
    }
    assert COUNTS["maths-bonds-to10"][0] == {"NUMBER_SELECT": 18}  # a template counts its instances
    assert drawable(COUNTS, ["maths-add-within10", "maths-bonds-to10"], ["MULTIPLE_CHOICE"], 0) == 12
    assert drawable(COUNTS, ["maths-add-within10", "maths-bonds-to10"], ["MULTIPLE_CHOICE", "NUMBER_SELECT"], 1) == 30


def test_make_it_for_me_offers_only_topics_deep_enough_for_a_year() -> None:
    pictures = {"background": BG, "alien": [ALIEN], "card": []}
    entry = make_for_me("flashcards", COUNTS, pictures)
    assert MIN_ITEMS_PER_DECK == 12
    assert entry == {
        "gameId": "flashcards",
        "enabled": False,
        "decks": [
            {"deckId": "maths-add-within10", "title": TOPICS["maths-add-within10"].title, "schoolYears": [0, 1],
             "topics": ["maths-add-within10"]},
            {"deckId": "maths-bonds-to10", "title": TOPICS["maths-bonds-to10"].title, "schoolYears": [0, 1],
             "topics": ["maths-bonds-to10"]},
        ],  # maths-shape-name-2d (4) is too thin; spelling ARRANGE is not a type Flashcards shows
        "options": {"deckSize": 10},
        "assets": {"background": BG, "card": []},
    }  # fmt: skip
    rocket = make_for_me("rocket-countdown", COUNTS, pictures, enabled=True)
    assert rocket is not None and [d["deckId"] for d in rocket["decks"]] == ["maths-bonds-to10"]
    assert rocket["enabled"] is True and rocket["options"] == {"countdownSeconds": 60, "youngCountdownSeconds": 90}
    assert rocket["assets"] == {"background": BG, "rocket": []}
    word_lab = make_for_me("word-lab", COUNTS, pictures)
    assert word_lab is not None and word_lab["decks"] == [
        {"deckId": "spelling-cvc-build", "title": TOPICS["spelling-cvc-build"].title, "schoolYears": [0, 1],
         "topics": ["spelling-cvc-build"], "mode": "spell"}
    ]  # fmt: skip
    assert word_lab["options"] == {} and word_lab["assets"] == {"background": BG, "alien": [ALIEN]}
    assert make_for_me("flashcards", bank_counts(bank()[12:16]), pictures) is None  # nothing deep enough
    assert draft_problems([entry, rocket, word_lab]) == []


def test_make_it_for_me_keeps_inside_the_schemas_caps() -> None:
    many = {"background": [f"lib-{n:032x}" for n in range(30)]}
    entry = make_for_me("flashcards", COUNTS, many)
    assert entry is not None and len(entry["assets"]["background"]) == 20


def test_a_drafts_problems_name_the_place_never_the_callers_key() -> None:
    good = json.loads(json.dumps(FLASHCARDS))
    assert draft_problems([good]) == []
    bad = json.loads(json.dumps(FLASHCARDS))
    bad["options"] = {"pairs": 6}  # Alien Match's option
    bad["assets"] = {"rocket": []}  # not a kind Flashcards draws
    bad["decks"][1]["deckId"] = "adding"
    bad["decks"][0]["topics"].append("maths-not-a-topic")
    bad["decks"][0]["mode"] = "spell"  # Word Lab's
    assert draft_problems([bad, good]) == [
        {"field": "games[0].decks[0].topics[1]", "rule": "known_topic"},
        {"field": "games[0].decks[0]", "rule": "mode_word_lab_only"},
        {"field": "games[0].decks[1].deckId", "rule": "unique"},
        {"field": "games[0].options", "rule": "option_for_game"},
        {"field": "games[0].assets", "rule": "kind_for_game"},
        {"field": "games[1].gameId", "rule": "unique"},
    ]
    assert draft_problems([{**good, "secret-name": 1}]) == [{"field": "games[0]", "rule": "additionalProperties"}]
    assert draft_problems([{**good, "options": {"deckSize": 99}}]) == [
        {"field": "games[0].options.deckSize", "rule": "maximum"}
    ]
    assert draft_problems([]) == [{"field": "games", "rule": "minItems"}]
    assert draft_problems("x")[0]["field"] == "games"


def test_a_thin_deck_of_a_game_turned_on_is_named() -> None:
    thin = {**FLASHCARDS, "decks": [{"deckId": "shapes", "title": "Shapes", "schoolYears": [0, 4],
                                     "topics": ["maths-shape-name-2d"]}]}  # fmt: skip
    assert thin_decks([thin], COUNTS) == [
        {"gameId": "flashcards", "deckId": "shapes", "schoolYear": 0, "have": 4, "need": 6},
        {"gameId": "flashcards", "deckId": "shapes", "schoolYear": 4, "have": 0, "need": 6},
    ]
    assert thin_decks([{**thin, "enabled": False}], COUNTS) == []  # off: no child can start it
    assert thin_decks([FLASHCARDS], COUNTS) == []
    punctuate = {"gameId": "word-lab", "enabled": True, "options": {}, "assets": {},
                 "decks": [{"deckId": "p", "title": "P", "schoolYears": [1], "topics": ["spelling-cvc-build"],
                            "mode": "punctuate"}]}  # fmt: skip
    assert thin_decks([punctuate], COUNTS)[0]["have"] == 0  # a spelling topic has no PUNCTUATE questions


def test_registry_pictures() -> None:
    assert registry_pictures([FLASHCARDS, {"assets": {"alien": [ALIEN, BG[0]]}}]) == sorted([*BG, ALIEN])
    assert registry_pictures("x") == [] and registry_pictures([{"assets": "x"}]) == []


# --- the publisher ------------------------------------------------------------------------------------------------


def picture(env: Env, picture_id: str, kind: str = "background", state: str = "APPROVED") -> None:
    item = {"pk": "PIC", "sk": picture_id, "pictureId": picture_id, "state": state, "kind": kind, "name": "x"}
    env.table.transact_write([env.table.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})])


def draft(env: Env, games: list[dict[str, Any]], revision: int = 1) -> None:
    """The draft item as R81 saves it (replacing any)."""
    env.raw.delete_item(TableName=env.table.table_name, Key={"pk": {"S": GAMES_PK}, "sk": {"S": DRAFT_SK}})
    item = {"pk": GAMES_PK, "sk": DRAFT_SK, "games": games, "revision": revision}
    env.table.transact_write([env.table.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})])


@pytest.fixture
def env(ddb: Any) -> Env:
    env = Env(ddb)
    for item in bank():
        env.table.transact_write([env.table.put_action(item, condition="attribute_not_exists(#pk)", names=PK)])
    for p in BG:
        picture(env, p)
    picture(env, ALIEN, "alien")
    draft(env, [FLASHCARDS])
    return env


def raw(env: Env, key: str) -> bytes | None:
    found = env.store.get(f"game-data/{key}")
    return None if found is None else found[0]


def test_publish_writes_the_registry_then_moves_its_own_pointer(env: Env) -> None:
    current = raw(env, "current.json")
    assert env.publisher.publish_games(1, OPERATOR) == {"ok": True, "gamesVersion": "g1", "prev": None}
    assert env.get("games/g1.json") == {"kind": "games", "version": "g1", "games": [FLASHCARDS]}
    assert env.get("games/current.json") == {"gamesVersion": "g1"}
    assert raw(env, "current.json") == current  # tower defence's pointer is never touched
    head = env.s3.head_object(Bucket=BUCKET, Key="game-data/games/g1.json")
    assert head["CacheControl"] == "public, max-age=31536000, immutable"
    pointer = env.s3.head_object(Bucket=BUCKET, Key="game-data/games/current.json")
    assert pointer["CacheControl"] == "no-cache"
    version = env.table.get_item(GAMES_PK, "V#g1")
    assert version is not None and version["pictures"] == BG and version["revision"] == 1
    published = [i for i in env.table.query_prefix("GDPUBLISH", "") if i.get("action") == "publish-games"]
    assert [(p["gamesVersion"], p["prev"], p["by"]) for p in published] == [("g1", None, OPERATOR)]
    audits = [i for pk in ("AUDIT#2026-11",) for i in env.table.query_prefix(pk, "")]
    assert [a["action"] for a in audits] == ["gamedata.publish-games"]
    assert env.table.get_item(GAMES_PK, DRAFT_SK)["published"]["gamesVersion"] == "g1"
    assert picture_users(env.table, BG[0]) == ["games:draft", "games:g1"]

    # The same games again: a repeat, nothing written.
    assert env.publisher.publish_games(1, OPERATOR) == {"ok": True, "gamesVersion": "g1", "unchanged": True}
    assert env.get("games/g2.json") is None

    # A changed draft becomes g2, its pointer moved from g1; g1 stays as it was (plays pin it).
    second = {**FLASHCARDS, "assets": {"background": BG[:1]}}
    draft(env, [second], revision=2)
    assert env.publisher.publish_games(2, OPERATOR) == {"ok": True, "gamesVersion": "g2", "prev": "g1"}
    assert env.get("games/current.json") == {"gamesVersion": "g2"}
    assert env.get("games/g1.json")["games"] == [FLASHCARDS]
    assert picture_users(env.table, BG[1]) == ["games:g1"]  # out of the draft, still in a published registry


def test_a_pointer_that_moved_meanwhile_is_live_moved(env: Env) -> None:
    env.store.replace = lambda *args: False  # type: ignore[method-assign]  # S3 answered 412 to the If-Match
    with pytest.raises(PublishRefused) as refused:
        env.publisher.publish_games(1, OPERATOR)
    assert refused.value.code == "LIVE_MOVED"
    assert env.get("games/current.json") is None  # the version file is written, but nothing names it
    assert env.table.query_prefix("GDPUBLISH", "") == []


@pytest.mark.parametrize(
    ("setup", "revision", "code"),
    [
        ("frozen", 1, "FROZEN"),
        ("none", 1, "NOT_FOUND"),
        ("ok", 2, "DRAFT_CONFLICT"),
        ("ok", 0, "INVALID"),
        ("ok", True, "INVALID"),
        ("unknown-topic", 1, "INVALID_GAMES"),
        ("unapproved", 1, "PICTURES"),
        ("thin", 1, "BANK_NOT_READY"),
    ],
)
def test_refusals_write_nothing(env: Env, setup: str, revision: Any, code: str) -> None:
    if setup == "frozen":
        env.is_frozen = True
    elif setup == "none":
        env.raw.delete_item(TableName=env.table.table_name, Key={"pk": {"S": GAMES_PK}, "sk": {"S": DRAFT_SK}})
    elif setup == "unknown-topic":
        bad = json.loads(json.dumps(FLASHCARDS))
        bad["decks"][0]["topics"] = ["maths-nope"]
        draft(env, [bad])
    elif setup == "unapproved":
        draft(env, [{**FLASHCARDS, "assets": {"background": [ALIEN]}}])  # an alien listed as a background
    elif setup == "thin":
        thin = json.loads(json.dumps(FLASHCARDS))
        thin["decks"][0]["schoolYears"] = [0, 2]  # nothing for Year 2
        draft(env, [thin])
    with pytest.raises(PublishRefused) as refused:
        env.publisher.publish_games(revision, OPERATOR)
    assert refused.value.code == code
    if code == "PICTURES":
        assert refused.value.details == {
            "pictures": [{"gameId": "flashcards", "kind": "background", "pictureId": ALIEN, "rule": "wrongKind",
                          "expected": "background"}]
        }  # fmt: skip
    if code == "BANK_NOT_READY":
        assert refused.value.details == {
            "decks": [{"gameId": "flashcards", "deckId": "adding", "schoolYear": 2, "have": 0, "need": 6}]
        }
    assert env.get("games/current.json") is None and env.get("games/g1.json") is None


def test_a_game_turned_off_may_keep_a_thin_deck(env: Env) -> None:
    off = {**FLASHCARDS, "enabled": False, "decks": [{**FLASHCARDS["decks"][0], "schoolYears": [5]}]}
    draft(env, [off])
    assert env.publisher.publish_games(1, OPERATOR)["gamesVersion"] == "g1"


def test_the_handler_dispatches_publish_games(env: Env) -> None:
    assert publish_handler.dispatch(env.publisher, {"action": "publishGames", "revision": 1, "by": OPERATOR}) == {
        "ok": True,
        "gamesVersion": "g1",
        "prev": None,
    }
    refused = publish_handler.dispatch(env.publisher, {"action": "publishGames", "revision": 9, "by": OPERATOR})
    assert refused["ok"] is False and refused["error"]["code"] == "DRAFT_CONFLICT"
    assert publish_handler.dispatch(env.publisher, {"action": "publishGames", "revision": 1})["error"]["code"] == (
        "INVALID"
    )  # no operator


def test_a_mixed_deck_where_no_topic_of_a_subject_is_deep_enough_for_a_year() -> None:
    """Years 3 to 5 on the live bank (counted in MG2): many topics, none with 12, so one mix per subject and year."""
    y4 = [t for t in TOPICS if TOPICS[t].subject == "maths"][:3]
    items = [header(f"m{k}-{n:04d}", t, minAge=9, maxAge=9) for k, t in enumerate(y4) for n in range(1, 6)]
    items += [header("sp-0001", "spelling-cvc-build", "TYPED", minAge=9, maxAge=9)]  # one: no spelling mix
    entry = make_for_me("flashcards", bank_counts(items), {})
    assert entry is not None and entry["decks"] == [
        {"deckId": "maths-mix-y4", "title": "Maths mix (Year 4)", "schoolYears": [4], "topics": sorted(y4)}
    ]
    assert make_for_me("word-lab", bank_counts(items), {}) is None  # maths is not a Word Lab subject
    assert draft_problems([entry]) == []


def test_make_it_for_me_takes_each_games_subjects() -> None:
    typed = [header(f"gr-{n:04d}", "spelling-cvc-build", "TYPED") for n in range(1, 13)]
    counts = bank_counts(typed)
    rocket = make_for_me("rocket-countdown", counts, {})
    assert rocket is not None and rocket["decks"][0]["topics"] == ["spelling-cvc-build"]  # spelling words
    grammar = next(t for t in TOPICS if TOPICS[t].subject == "grammar")
    counts = bank_counts([header(f"gr-{n:04d}", grammar, "TYPED") for n in range(1, 13)])
    assert make_for_me("rocket-countdown", counts, {}) is None  # grammar is not a Rocket Countdown subject
    assert make_for_me("flashcards", counts, {}) is not None
