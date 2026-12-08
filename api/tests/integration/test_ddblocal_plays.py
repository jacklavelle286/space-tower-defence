"""MG1 plays against DynamoDB Local (gate G-13): the start, answer and finish transactions as DynamoDB itself runs
them. CI only (DDB_LOCAL_ENDPOINT); the same paths run on moto in tests/unit/test_plays.py.

Each race is made real by changing the table between the handler's reads and its write (the G7 recorder's hook), so
DynamoDB Local cancels the transaction and the handler must read again or refuse.
"""

from __future__ import annotations

import copy
import json
from datetime import UTC, datetime
from typing import Any

import pytest
from boto3.dynamodb.types import TypeSerializer
from test_g7_ddblocal import FIXTURES, MY_SESSION, NOW, OTHER_SESSION, Recorder, player_api

from shared.data import DynamoTable

PLAY = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"
VERSION = "20261120T120000Z"
_SERIALISE = TypeSerializer().serialize
REGISTRY = {
    "kind": "games",
    "version": "g1",
    "games": [
        {
            "gameId": "flashcards",
            "enabled": True,
            "decks": [
                {"deckId": "adding", "title": "Adding", "schoolYears": [0], "topics": ["maths-add", "maths-take"]}
            ],
            "options": {"deckSize": 6},
            "assets": {},
        }
    ],
}


class Games:
    """The game-data reader's two registry reads (the rest of the reader is not used by plays)."""

    def games_version(self) -> str:
        return "g1"

    def games(self, version: str) -> dict[str, Any]:
        assert version == "g1"
        return REGISTRY


def _activity(activity_id: str, topic: str) -> list[dict[str, Any]]:
    header = {
        "pk": "ACT", "sk": activity_id, "subject": "maths", "topicId": topic, "rewardCategory": "NORMAL",
        "minAge": 5, "maxAge": 6, "interactionType": "MULTIPLE_CHOICE", "authoringMode": "FIXED", "domainSize": 1,
        "state": "PUBLISHED", "publishedVersion": VERSION,
    }  # fmt: skip
    version = {
        "pk": f"ACT#{activity_id}", "sk": f"V#{VERSION}", "activityId": activity_id, "version": VERSION,
        "interactionType": "MULTIPLE_CHOICE", "prompt": {"text": "Which?"}, "visualAssetReferences": [],
        "activityPayload": {"options": [{"id": "a", "text": "1"}, {"id": "b", "text": "2"}]},
        "answerSpecification": {"accepted": ["b"]}, "speechDefinitionReferences": {},
    }  # fmt: skip
    return [header, version]


class Plays:
    def __init__(self, client: Any, game: str, content: str) -> None:
        self.client = client
        self.game = game
        self.recorder = Recorder(client)
        self.event = json.loads((FIXTURES / "authorizer" / "player-event.json").read_text())
        self.pk = f"U#{self.event['requestContext']['authorizer']['jwt']['claims']['sub']}"
        for n in range(1, 5):
            for item in _activity(f"ma-{n:04d}", "maths-add") + _activity(f"mt-{n:04d}", "maths-take"):
                client.put_item(TableName=content, Item={k: _SERIALISE(v) for k, v in item.items()})
        deps = player_api.Deps(
            now=lambda: NOW,
            game=lambda: DynamoTable(self.recorder, game),
            game_data=Games,
            content=lambda: DynamoTable(client, content),
            seed=lambda: "00000000000000a1",
            sleep=lambda seconds: None,
            random=lambda: 0.5,
        )
        self.router = player_api.make_router(deps)

    def call(self, route_key: str, body: dict[str, Any] | None, play_id: str | None = None) -> tuple[int, Any]:
        event = copy.deepcopy(self.event)
        event["routeKey"] = event["requestContext"]["routeKey"] = route_key
        event["body"] = json.dumps(body) if body is not None else None
        if play_id is not None:
            event["pathParameters"] = {"playId": play_id}
        response = self.router.handle(event)
        return response["statusCode"], json.loads(response["body"])

    def start(self) -> dict[str, Any]:
        assert (
            self.call("PUT /api/me/profile", {"nickname": "Star Kid", "avatarId": "avatar-03", "dob": "2021-06-01"})[0]
            == 200
        )
        body = {
            "playId": PLAY, "gameId": "flashcards", "deckId": "adding", "gamesVersion": "g1",
            "sessionId": MY_SESSION, "deviceLabel": "Kitchen laptop",
        }  # fmt: skip
        status, started = self.call("POST /api/plays", body)
        assert status == 201, started
        return started["play"]

    def answer(self, answers: list[dict[str, Any]], *, finish: bool = False, generation: int = 1) -> tuple[int, Any]:
        body = {"sessionId": MY_SESSION, "generation": generation, "answers": answers, "finish": finish}
        return self.call("POST /api/plays/{playId}/answers", body, PLAY)

    def get(self, sk: str) -> dict[str, Any] | None:
        return DynamoTable(self.client, self.game).get_item(self.pk, sk)

    def update(self, sk: str, update: str, names: dict[str, str], values: dict[str, Any]) -> None:
        DynamoTable(self.client, self.game).update_item(self.pk, sk, update=update, names=names, values=values)


def ans(item_id: str, answer: str = "b", n: int = 1) -> dict[str, Any]:
    return {"itemId": item_id, "n": n, "answer": answer}


@pytest.fixture
def plays(ddb_local: Any, table: str, content_table: str) -> Plays:
    return Plays(ddb_local, table, content_table)


@pytest.mark.ddblocal
def test_start_answer_and_finish_in_real_transactions(plays: Plays) -> None:
    play = plays.start()
    assert len(play["items"]) == 6
    assert plays.get("SESSION")["runId"] == PLAY
    ids = [item["itemId"] for item in play["items"]]
    status, body = plays.answer([ans(ids[0]), ans(ids[1], "a")])
    assert status == 200 and [r["correct"] for r in body["results"]] == [True, False]
    status, body = plays.answer([ans(ids[0]), ans(ids[1], "a")])  # a retried batch
    assert [r["result"] for r in body["results"]] == ["ALREADY_APPLIED", "ALREADY_APPLIED"]
    status, body = plays.answer([ans(ids[2]), ans(ids[3])], finish=True)  # both topics, GAME and CARD at once
    assert status == 200 and body["play"]["status"] == "FINISHED"
    assert body["play"]["score"] == {"answered": 4, "succeeded": 3, "failed": 1}
    counted = [plays.get(f"SUM#maths#{topic}") for topic in ("maths-add", "maths-take")]
    assert sum(int(item["completed"]) for item in counted if item) == 4
    assert int(plays.get("GAME#flashcards")["plays"]) == 1
    assert int(plays.get(f"CARD#{play['items'][0]['activityId']}")["box"]) == 2


@pytest.mark.ddblocal
def test_a_batch_that_loses_the_race_reads_again(plays: Plays) -> None:
    play = plays.start()
    first = play["items"][0]["itemId"]

    def other_request_lands_first() -> None:
        assert plays.answer([ans(first)])[0] == 200

    plays.recorder.before = other_request_lands_first
    status, body = plays.answer([ans(first)])
    assert status == 200 and body["results"][0]["result"] == "ALREADY_APPLIED"
    assert plays.recorder.refusals[0]["CancellationReasons"][1]["Code"] == "ConditionalCheckFailed"  # PLAY's revision
    topic = play["items"][0]["topicId"]
    assert int(plays.get(f"SUM#maths#{topic}")["completed"]) == 1


@pytest.mark.ddblocal
def test_a_takeover_between_read_and_write_fences_the_batch(plays: Plays) -> None:
    play = plays.start()

    def another_device_takes_over() -> None:
        plays.update(
            "SESSION",
            "SET #sessionId = :other ADD #generation :one",
            {"#sessionId": "sessionId", "#generation": "generation"},
            {":other": OTHER_SESSION, ":one": 1},
        )

    plays.recorder.before = another_device_takes_over
    status, body = plays.answer([ans(play["items"][0]["itemId"])])
    assert status == 409 and body["error"]["code"] == "STALE_SESSION"
    assert plays.recorder.refusals[0]["CancellationReasons"][0]["Code"] == "ConditionalCheckFailed"
    assert plays.get(f"PLAY#{PLAY}")["items"][0]["attempts"] == []


@pytest.mark.ddblocal
def test_a_finish_racing_another_finish_counts_both_plays(plays: Plays) -> None:
    play = plays.start()

    def another_play_finishes_first() -> None:
        plays.client.put_item(
            TableName=plays.game,
            Item={
                k: _SERIALISE(v)
                for k, v in {"pk": plays.pk, "sk": "GAME#flashcards", "plays": 4, "bestScore": 5}.items()
            },
        )

    plays.recorder.before = another_play_finishes_first
    status, _ = plays.answer([ans(play["items"][0]["itemId"])], finish=True)
    assert status == 200
    game = plays.get("GAME#flashcards")
    assert (int(game["plays"]), int(game["bestScore"])) == (5, 5)
    assert datetime.fromisoformat(game["lastPlayedAt"].replace("Z", "+00:00")) == NOW.astimezone(UTC)
