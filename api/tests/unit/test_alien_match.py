"""MG4: Alien Match's pairs (shared/selection/pairs.py; scope-more-games.md section 4, D8), on moto.

What fits a card; a play draws more questions than it needs and keeps the first that fit with different answers; each
item says what its answer card shows; a made pair counts in the record (it is the item's right answer) and a wrong
turn-over is never sent, so it cannot count; and the admin's and publisher's deck counts are of questions that fit.
"""

from __future__ import annotations

import json
from typing import Any

import boto3
import pytest
from runs_harness import BUCKET, RunsApi
from test_plays import ans, fixed, send, start, stored_play, summary
from test_template_runs import BONDS_TO_10, template_items

from shared.games import bank_counts, card_bands, count_types, drawable, make_for_me, thin_decks
from shared.selection.bank import Unit
from shared.selection.pairs import LABEL_MAX, PAIR_COUNT, PROMPT_MAX, pair_counts, pair_label

WORDS = ["cat", "dog", "sun", "hat", "map", "pen", "bus", "cup", "fox"]


def mc(activity_id: str, right: str, topic: str = "maths-add-to10", **version: Any) -> list[dict[str, Any]]:
    """A FIXED multiple choice whose right option ("b") says `right`; `version` overrides the version's fields."""
    header, body = fixed(activity_id, topic)
    body["activityPayload"] = {"options": [{"id": "a", "text": "zzz"}, {"id": "b", "text": right}]}
    body.update(version)
    return [header, body]


def shown(**changes: Any) -> dict[str, Any]:
    base: dict[str, Any] = {
        "interactionType": "MULTIPLE_CHOICE",
        "prompt": {"text": "Which word rhymes with bat?"},
        "activityPayload": {"options": [{"id": "a", "text": "dog"}, {"id": "b", "text": "cat"}]},
        "answerSpecification": {"accepted": ["b"]},
    }
    return {**base, **changes}


# --- What fits a card -----------------------------------------------------------------------------------------------


def test_what_fits_a_card() -> None:
    assert pair_label(shown()) == "cat"  # the right option's text
    picture = {"options": [{"id": "a", "text": "dog"}, {"id": "b", "assetId": "pic-cat", "alt": "a cat"}]}
    assert pair_label(shown(activityPayload=picture)) is None  # a picture option
    number = {"numberSet": {"kind": "RANGE", "min": 0, "max": 10, "step": 1}, "display": "TRACK"}
    assert pair_label(shown(interactionType="NUMBER_SELECT", activityPayload=number,
                            answerSpecification={"accepted": ["7"]})) == "7"  # fmt: skip
    assert pair_label(shown(interactionType="TYPED", activityPayload={"mode": "WORD", "maxLength": 8},
                            answerSpecification={"accepted": ["rain"]})) == "rain"  # fmt: skip
    long = "x" * (LABEL_MAX + 1)
    assert pair_label(shown(activityPayload={"options": [{"id": "b", "text": long}]})) is None
    assert pair_label(shown(activityPayload={"options": [{"id": "b", "text": "ice cream"}]})) is None  # a space
    assert pair_label(shown(prompt={"text": "x" * (PROMPT_MAX + 1)})) is None
    assert pair_label(shown(prompt={})) is None  # nothing to put on the question card
    assert pair_label(shown(additionalSteps=[{"interactionType": "MULTIPLE_CHOICE"}])) is None  # two steps
    assert pair_label(shown(answerSpecification={"accepted": ["b|c"]})) is None
    assert pair_label(shown(interactionType="ARRANGE")) is None  # not a type Alien Match draws


def test_counts_of_questions_that_fit_a_card() -> None:
    items = mc("ma-0001", "cat") + mc("ma-0002", "ice cream") + template_items(BONDS_TO_10)
    versions = {(i["activityId"], i["version"]): i for i in items if str(i["sk"]).startswith("V#")}
    units = [
        Unit("ma-0001", versions_key(items, "ma-0001"), "maths", "maths-add-to10", "NORMAL", "MULTIPLE_CHOICE"),
        Unit("ma-0002", versions_key(items, "ma-0002"), "maths", "maths-add-to10", "NORMAL", "MULTIPLE_CHOICE"),
        Unit("ma-0102", versions_key(items, "ma-0102"), "maths", "maths-bonds-to10", "NORMAL", "NUMBER_SELECT",
             template=True, domain_size=18),
    ]  # fmt: skip
    assert pair_counts(units, versions) == {"ma-0001": 1, "ma-0102": 18}  # a template counts its instances


def versions_key(items: list[dict[str, Any]], activity_id: str) -> str:
    return next(str(i["publishedVersion"]) for i in items if i["pk"] == "ACT" and i["sk"] == activity_id)


def test_deck_depth_for_alien_match_is_the_questions_that_fit() -> None:
    headers = [i for i in mc("ma-0001", "cat") + mc("ma-0002", "ice cream") if i["pk"] == "ACT"]
    counts = bank_counts(headers, {"ma-0001": 1})
    assert counts["maths-add-to10"][0] == {"MULTIPLE_CHOICE": 2, PAIR_COUNT: 1}
    assert count_types("alien-match") == (PAIR_COUNT,) and count_types("flashcards") != (PAIR_COUNT,)
    assert drawable(counts, ["maths-add-to10"], count_types("alien-match"), 0) == 1
    game = {"gameId": "alien-match", "enabled": True, "options": {"pairs": 6},
            "decks": [{"deckId": "add", "title": "Add", "schoolYears": [0], "topics": ["maths-add-to10"]}]}  # fmt: skip
    assert thin_decks([game], counts) == [
        {"gameId": "alien-match", "deckId": "add", "schoolYear": 0, "have": 1, "need": 6}
    ]
    assert make_for_me("alien-match", counts, {}) is None  # one question that fits: no deck offered
    assert card_bands() == [5, 6, 7, 8, 9, 10]


# --- A play ---------------------------------------------------------------------------------------------------------


def bank() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for n, word in enumerate(WORDS, start=1):
        items += mc(f"ma-{n:04d}", word)
    items += mc("ma-0020", "cat")  # the same answer as ma-0001: never two in one play
    items += mc("ma-0021", "ice cream")  # does not fit a card
    items += mc("ma-0022", "dog", prompt={"text": "y" * (PROMPT_MAX + 1)})  # nor does a long question
    for n in range(51, 58):  # seven questions with one answer between them: one pair, too few for a play
        items += mc(f"ma-{n:04d}", "same", topic="maths-shapes-2d")
    return items


REGISTRY = {
    "kind": "games",
    "version": "g1",
    "games": [
        {
            "gameId": "alien-match",
            "enabled": True,
            "decks": [
                {"deckId": "words", "title": "Words", "schoolYears": [0], "topics": ["maths-add-to10"]},
                {"deckId": "bonds", "title": "Bonds", "schoolYears": [0], "topics": ["maths-bonds-to10"]},
                {"deckId": "same", "title": "Same", "schoolYears": [0], "topics": ["maths-shapes-2d"]},
            ],
            "options": {"pairs": 8},
            "assets": {},
        }
    ],
}


@pytest.fixture
def api(ddb: Any, player_event: dict) -> RunsApi:
    harness = RunsApi(ddb, bank=bank() + template_items(BONDS_TO_10))
    s3 = boto3.client("s3", region_name="eu-west-2")
    s3.put_object(Bucket=BUCKET, Key="game-data/games/g1.json", Body=json.dumps(REGISTRY))
    s3.put_object(Bucket=BUCKET, Key="game-data/games/current.json", Body=json.dumps({"gamesVersion": "g1"}))
    harness.profile(player_event)
    return harness


def test_a_play_holds_pairs_that_fit_with_different_answers(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event, gameId="alien-match", deckId="words")
    assert status == 201, body
    items = body["play"]["items"]
    assert [i["itemId"] for i in items] == [f"i-{n:02d}" for n in range(1, 9)]  # 8 pairs, numbered in order
    labels = [i["pair"] for i in items]
    assert len(set(labels)) == 8 and set(labels) <= set(WORDS)
    assert not {i["activityId"] for i in items} & {"ma-0021", "ma-0022"}  # neither fits a card
    assert [i["itemId"] for i in stored_play(api)["items"]] == [i["itemId"] for i in items]


def test_template_pairs_have_different_numbers(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event, gameId="alien-match", deckId="bonds")
    assert status == 201, body
    labels = [i["pair"] for i in body["play"]["items"]]
    assert len(labels) == 8 and len(set(labels)) == 8  # bonds to 10: 1 to 9, never the same twice


def test_a_made_pair_counts_and_nothing_else_is_sent(api: RunsApi, player_event: dict) -> None:
    _, body = start(api, player_event, gameId="alien-match", deckId="words")
    first = body["play"]["items"][0]
    status, answered = send(api, player_event, [ans(first["itemId"], "b")])  # the pair made: its right answer
    assert answered["results"][0]["itemStatus"] == "SUCCEEDED"
    assert summary(api) == {"completed": 1, "succeeded": 1, "failed": 0}
    status, done = send(api, player_event, [], finish=True)  # the other pairs never turned: not counted
    assert status == 200 and done["play"]["status"] == "FINISHED"
    assert summary(api) == {"completed": 1, "succeeded": 1, "failed": 0}


def test_too_few_pairs_is_bank_not_ready(api: RunsApi, player_event: dict) -> None:
    status, body = start(api, player_event, gameId="alien-match", deckId="same")
    assert status == 409 and body["error"]["details"] == {"reason": "BANK_NOT_READY"}
