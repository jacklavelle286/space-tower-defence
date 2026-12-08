"""admin-api's game registry routes (Stage MG, MG2; scope-more-games.md sections 3.1, 3.6, 3.7; ADR-0061): Games.

    R80 GET  /api/admin/games            the live registry (from its own pointer, game-data/games/current.json; null
                                         before the first publish), the draft, what each game can draw and the
                                         picture kinds it uses (from code, shared/games.py), the options' limits,
                                         every topic with the bank's counts per school year and type, the approved
                                         pictures of the games' kinds, and Make it for me's entry per game
    R81 PUT  /api/admin/games            save the draft: {games, revision} (revision: the one read, 0 for none yet)
    R82 POST /api/admin/games/publish    {revision}: the publisher's publishGames, synchronously (a few reads and
                                         two small files), its answer or its refusal (409 PUBLISH_REFUSED)

The draft is one content item, GAMES/DRAFT: `games` (the registry's list), `revision` (each save adds one; a save or
publish of another revision is DRAFT_CONFLICT), `updatedAt`, `updatedBy`, and `published` (the version the publisher
made from it, written by the publisher). Make it for me is computed here, from the same counts the publisher checks
(shared/games.py `bank_counts`), and the page puts its entry into the draft for the owner to look at before saving.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any

from shared.alien_admin import Transact
from shared.body import json_object
from shared.content import iso_z, plain, problem
from shared.data import DynamoTable
from shared.errors import ApiError, json_response
from shared.game_data import GameDataReader, GameDataUnavailable
from shared.gamedata_admin import PublisherClient, answer
from shared.games import (
    ASSET_KINDS,
    ASSETS_PER_KIND_MAX,
    DRAFT_SK,
    GAME_IDS,
    GAME_LIMITS,
    GAMES_PK,
    MIN_ITEMS_PER_DECK,
    OPTIONS,
    RULES,
    WORD_LAB_TYPES,
    bank_counts,
    card_bands,
    count_types,
    draft_problems,
    make_for_me,
    registry_pictures,
)
from shared.pictures import PIC_PK, kind_of, served_url
from shared.router import Request
from shared.rules.contracts import LIMITS
from shared.selection.bank import HEADER_PK
from shared.selection.pairs import read_pair_counts
from shared.topics import TOPICS

Handler = Callable[[Request], dict[str, Any]]
DRAFT_MAX_BYTES: int = LIMITS["bodyMaxBytes"]["adminGames"]
GAME_KINDS = tuple(sorted({kind for kinds in ASSET_KINDS.values() for kind in kinds}))


def _revision(value: Any, field: str = "revision") -> int:
    if not isinstance(value, int) or isinstance(value, bool) or value < 0:
        raise ApiError("VALIDATION_FAILED", details=[problem(field, "type")])
    return value


def picture_problems(content: DynamoTable, games: list[dict[str, Any]]) -> list[dict[str, str]]:
    """Each listed picture that is not an approved library picture of the kind it is listed under."""
    ids = registry_pictures(games)
    found = content.batch_get([(PIC_PK, p) for p in ids]) if ids else {}
    problems = []
    for g, game in enumerate(games):
        for kind, listed in game["assets"].items():
            for j, picture_id in enumerate(listed):
                header = found.get((PIC_PK, picture_id))
                if header is None or header.get("state") != "APPROVED" or kind_of(header) != kind:
                    problems.append(problem(f"games[{g}].assets.{kind}[{j}]", "approved_picture_of_kind"))
    return problems


def rules_view() -> list[dict[str, Any]]:
    """What each game is, from code: the types it can draw (Word Lab's by deck mode), the fewest questions a play
    starts with, how many it asks for, its options with their limits, and the picture kinds it uses."""
    out = []
    for game_id in GAME_IDS:
        rule = RULES[game_id]
        view: dict[str, Any] = {
            "gameId": game_id,
            "types": list(rule.types),
            "minimum": rule.minimum,
            "wantedOption": rule.option,
            "wanted": rule.default,
            "options": {name: dict(GAME_LIMITS[name]) for name in OPTIONS[game_id]},
            "assetKinds": list(ASSET_KINDS[game_id]),
        }
        if count_types(game_id) != rule.types:  # Alien Match: deck depth is the questions that fit a card (MG4)
            view["countTypes"] = list(count_types(game_id))
        if game_id == "word-lab":
            view["modeTypes"] = {mode: list(types) for mode, types in WORD_LAB_TYPES.items()}
        out.append(view)
    return out


def make_games_handlers(
    *,
    table: Callable[[], DynamoTable],
    now: Callable[[], datetime],
    transact: Transact,
    game_data: Callable[[], GameDataReader],
    publisher: Callable[[], PublisherClient],
) -> dict[str, Handler]:
    """The three registry handlers, by route key."""

    def live() -> dict[str, Any] | None:
        """The live registry; None before the first publish. Unreadable game data is CONTENT_UNAVAILABLE, as on the
        other game-data pages."""
        reader = game_data()
        try:
            version = reader.live_games_version()
            if version is None:
                return None
            registry = reader.games(version)
        except GameDataUnavailable:
            raise ApiError("CONTENT_UNAVAILABLE", details={"reason": "GAME_DATA_UNREADABLE"}) from None
        return {"gamesVersion": version, "games": registry["games"]}

    def draft_view(item: Mapping[str, Any] | None) -> dict[str, Any] | None:
        if item is None:
            return None
        view = {k: item.get(k) for k in ("revision", "games", "updatedAt")}
        if item.get("published"):
            view["published"] = {k: item["published"].get(k) for k in ("gamesVersion", "revision", "at")}
        return view

    def approved_pictures() -> dict[str, list[dict[str, Any]]]:
        """Approved pictures of the games' kinds, newest first."""
        headers = table().query_prefix(PIC_PK, "", attributes=("sk", "state", "kind", "name", "approvedAt"))
        by_kind: dict[str, list[dict[str, Any]]] = {kind: [] for kind in GAME_KINDS}
        for header in sorted(headers, key=lambda h: str(h.get("approvedAt") or ""), reverse=True):
            kind = kind_of(header)
            if header.get("state") == "APPROVED" and kind in by_kind:
                picture_id = str(header["sk"])
                by_kind[kind].append({"id": picture_id, "name": header.get("name"), "url": served_url(picture_id)})
        return by_kind

    # --- R80 -------------------------------------------------------------------------------------------------------

    def get_games(request: Request) -> dict[str, Any]:
        content = table()
        draft = plain(content.get_item(GAMES_PK, DRAFT_SK))
        headers = content.query_prefix(HEADER_PK, "")
        counts = bank_counts(headers, read_pair_counts(content, headers, card_bands()))
        pictures = approved_pictures()
        ids = {kind: [p["id"] for p in found] for kind, found in pictures.items()}
        enabled = {g["gameId"]: g["enabled"] for g in (draft or {}).get("games") or [] if isinstance(g, Mapping)}
        topics = [
            {
                "topicId": topic.topic_id,
                "subject": topic.subject,
                "title": topic.title,
                "counts": {str(year): by_type for year, by_type in sorted(counts.get(topic.topic_id, {}).items())},
            }
            for topic in TOPICS.values()
        ]
        return json_response(
            200,
            {
                "live": live(),
                "draft": draft_view(draft),
                "rules": rules_view(),
                "minItemsPerDeck": MIN_ITEMS_PER_DECK,
                "assetsPerKindMax": ASSETS_PER_KIND_MAX,
                "schoolYears": list(LIMITS["schoolYears"]["names"]),
                "topics": topics,
                "pictures": pictures,
                "madeForMe": {
                    game_id: make_for_me(game_id, counts, ids, enabled=enabled.get(game_id) is True)
                    for game_id in GAME_IDS
                },
            },
        )

    # --- R81 -------------------------------------------------------------------------------------------------------

    def put_games(request: Request) -> dict[str, Any]:
        body = json_object(request.event, DRAFT_MAX_BYTES)
        problems = [problem("body", "additionalProperties") for k in body if k not in ("games", "revision")][:1]
        problems += [problem(k, "required") for k in ("games", "revision") if k not in body]
        if problems:
            raise ApiError("VALIDATION_FAILED", details=problems)
        revision = _revision(body["revision"])
        if problems := draft_problems(body["games"]):
            raise ApiError("VALIDATION_FAILED", details=problems)
        content = table()
        if problems := picture_problems(content, body["games"]):
            raise ApiError("VALIDATION_FAILED", details=problems)
        request.log["action"] = "games-draft-save"
        item = {
            "pk": GAMES_PK,
            "sk": DRAFT_SK,
            "games": body["games"],
            "revision": revision + 1,
            "updatedAt": iso_z(now()),
            "updatedBy": request.caller.sub,
        }
        if revision == 0:
            put = content.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})
        else:  # an update, so the publisher's `published` stays
            fields = {k: v for k, v in item.items() if k not in ("pk", "sk")}
            put = content.update_action(
                GAMES_PK,
                DRAFT_SK,
                update="SET " + ", ".join(f"#{k} = :{k}" for k in fields),
                names={f"#{k}": k for k in fields},
                values={**{f":{k}": v for k, v in fields.items()}, ":was": revision},
                condition="#revision = :was",
            )
        if transact(content, [put]) is not None:
            raise ApiError("DRAFT_CONFLICT")
        return json_response(200, {"draft": draft_view(plain(content.get_item(GAMES_PK, DRAFT_SK)))})

    # --- R82 -------------------------------------------------------------------------------------------------------

    def publish_games(request: Request) -> dict[str, Any]:
        body = json_object(request.event)
        if set(body) != {"revision"}:
            raise ApiError("VALIDATION_FAILED", details=[problem("body", "keys")])
        revision = _revision(body["revision"])
        request.log["action"] = "games-publish"
        result = answer(publisher().call({"action": "publishGames", "revision": revision, "by": request.caller.sub}))
        return json_response(200, result)

    return {
        "GET /api/admin/games": get_games,
        "PUT /api/admin/games": put_games,
        "POST /api/admin/games/publish": publish_games,
    }
