"""admin-api's astronaut routes (Stage AS, AS3; ADR-0059): Aliens → Astronauts.

    R72 GET    /api/admin/astronauts                 the live ruleset's classes (read-only, with their levels: a new
                                                     astronaut starts as a copy of one of the six), the bounds a made
                                                     astronaut must keep (from the six), and the made astronauts,
                                                     each with its publish state
    R73 POST   /api/admin/astronauts                 make one: {astronautId, name, role, attack, unlockAfterWave,
                                                     deployCap, levels} (create-only)
    R74 PUT    /api/admin/astronauts/{id}            change a draft: the same fields, `art` (one list per level) and
                                                     `cards`
    R75 DELETE /api/admin/astronauts/{id}            delete a draft
    R76 POST   /api/admin/astronauts/{id}/publish    {ticks}: queue the publisher's publishAstronaut (202)

The bounds come from the live ruleset's six built-in classes (shared/astronauts.py maker_bounds). `art` has one entry
per level: [] (not drawn yet) or 4 idle and 4 action approved Astronaut pictures; `cards` is [] or the card and the
locked card, two more. As for bosses (boss_admin.py), a draft cannot change while its publish is queued or running, a
published astronaut never changes, and publish is asynchronous, its outcome kept on the item.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any

from shared.alien_admin import SAME_DRAFT, SAME_DRAFT_NAMES, Transact
from shared.astronauts import (
    ASTRONAUT_ID,
    ASTRONAUT_PK,
    BUILT_IN,
    FIELDS,
    LEVELS,
    art_finished,
    art_problems,
    astronaut_problems,
    astronaut_summary,
    maker_bounds,
    stored_astronaut,
)
from shared.body import json_object
from shared.content import iso_z, plain, problem
from shared.data import DynamoTable
from shared.errors import ApiError, json_response
from shared.game_data import GameDataReader, GameDataUnavailable
from shared.gamedata_admin import PublisherClient, stale
from shared.pictures import PIC_PK, kind_of
from shared.router import Request

Handler = Callable[[Request], dict[str, Any]]
# What only a person can judge before a made astronaut reaches children [PROPOSAL].
HAND_TICKS = ("friendly", "levelsLookRight", "statsFitTheLook")


def make_astronaut_handlers(
    *,
    table: Callable[[], DynamoTable],
    now: Callable[[], datetime],
    transact: Transact,
    game_data: Callable[[], GameDataReader],
    publisher: Callable[[], PublisherClient],
) -> dict[str, Handler]:
    """The five astronaut handlers, by route key."""

    def live_ruleset() -> dict[str, Any]:
        try:
            reader = game_data()
            return reader.ruleset(str(reader.current()["rulesetVersion"]))
        except GameDataUnavailable:
            raise ApiError("CONTENT_UNAVAILABLE", details={"reason": "GAME_DATA_UNREADABLE"}) from None

    def id_of(request: Request) -> str:
        params = request.event.get("pathParameters")
        value = params.get("id") if isinstance(params, Mapping) else None
        if not isinstance(value, str) or not ASTRONAUT_ID.match(value):
            raise ApiError("NOT_FOUND")
        return value

    def checked(body: Mapping[str, Any], fields: set[str]) -> None:
        problems = [problem(k, "additionalProperties") for k in body if k not in fields]
        problems += [problem(k, "required") for k in sorted(fields) if k not in body]
        if not problems:
            problems = astronaut_problems(body, live_ruleset())
            if "art" in fields:
                problems += art_problems(body.get("art"), body.get("cards"))
        if problems:
            raise ApiError("VALIDATION_FAILED", details=problems)

    def art_approved(art: list[list[str]], cards: list[str]) -> None:
        ids = [p for frames in art for p in frames] + cards
        found = table().batch_get([(PIC_PK, p) for p in ids]) if ids else {}

        def bad(p: str) -> bool:
            header = found.get((PIC_PK, p))
            return header is None or header.get("state") != "APPROVED" or kind_of(header) != "astronaut"

        problems = [
            problem(f"art[{n}][{j}]", "approved_astronaut_picture")
            for n, frames in enumerate(art)
            for j, p in enumerate(frames)
            if bad(p)
        ]
        problems += [problem(f"cards[{j}]", "approved_astronaut_picture") for j, p in enumerate(cards) if bad(p)]
        if problems:
            raise ApiError("VALIDATION_FAILED", details=problems)

    def draft(astronaut_id: str) -> dict[str, Any]:
        """The astronaut, refused unless it is a draft with no publish on its way."""
        found = table().get_item(ASTRONAUT_PK, astronaut_id)
        if found is None:
            raise ApiError("NOT_FOUND")
        item = plain(found)
        if item.get("status") != "DRAFT":
            raise ApiError(
                "PUBLISH_REFUSED",
                details={"code": "ASTRONAUT_PUBLISHED", "message": "a published astronaut is fixed"},
            )
        publish = item.get("publish") or {}
        if publish.get("state") in ("QUEUED", "RUNNING") and not stale(publish.get("updatedAt"), now()):
            raise ApiError(
                "PUBLISH_REFUSED", details={"code": "PUBLISHING", "message": "this astronaut is being published"}
            )
        return item

    def saved(astronaut_id: str) -> dict[str, Any]:
        item = plain(table().get_item(ASTRONAUT_PK, astronaut_id) or {})
        return json_response(200, {"astronaut": astronaut_summary(item)})

    # --- R72 -------------------------------------------------------------------------------------------------------

    def list_astronauts(request: Request) -> dict[str, Any]:
        ruleset = live_ruleset()
        made = sorted((plain(i) for i in table().query_prefix(ASTRONAUT_PK, "")), key=lambda i: str(i.get("createdAt")))
        made_ids = {i["astronautId"] for i in made if i.get("status") == "PUBLISHED"}
        game = [
            {
                "classId": class_id,
                **{k: plain(c.get(k)) for k in ("name", "role", "attack", "unlockAfterWave", "deployCap")},
                "levels": [{k: v for k, v in plain(lv).items() if k != "level"} for lv in c.get("levels", [])],
                "builtIn": class_id in BUILT_IN,
                "made": class_id in made_ids,
            }
            for class_id, c in ruleset.get("classes", {}).items()
        ]
        return json_response(
            200,
            {
                "rulesetVersion": ruleset["version"],
                "game": game,
                "bounds": maker_bounds(ruleset),
                "astronauts": [astronaut_summary(i) for i in made],
            },
        )

    # --- R73, R74, R75 ---------------------------------------------------------------------------------------------

    def create_astronaut(request: Request) -> dict[str, Any]:
        body = json_object(request.event)
        checked(body, {*FIELDS, "astronautId"})
        astronaut_id = body["astronautId"]
        if not isinstance(astronaut_id, str) or not ASTRONAUT_ID.match(astronaut_id):
            raise ApiError("VALIDATION_FAILED", details=[problem("astronautId", "pattern")])
        if astronaut_id in live_ruleset().get("classes", {}):
            raise ApiError("VALIDATION_FAILED", details=[problem("astronautId", "exists")])
        request.log["action"] = "astronaut-create"
        stamp = iso_z(now())
        item = {
            "pk": ASTRONAUT_PK,
            "sk": astronaut_id,
            "astronautId": astronaut_id,
            **stored_astronaut(body),
            "art": [[] for _ in range(LEVELS)],
            "cards": [],
            "status": "DRAFT",
            "createdAt": stamp,
            "createdBy": request.caller.sub,
            "updatedAt": stamp,
        }
        content = table()
        put = content.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})
        if transact(content, [put]) is not None:
            raise ApiError("VALIDATION_FAILED", details=[problem("astronautId", "exists")])
        return json_response(201, {"astronaut": astronaut_summary(plain(item))})

    def update_astronaut(request: Request) -> dict[str, Any]:
        astronaut_id = id_of(request)
        body = json_object(request.event)
        checked(body, {*FIELDS, "art", "cards"})
        art = [list(frames) for frames in body["art"]]
        cards = list(body["cards"])
        art_approved(art, cards)
        item = draft(astronaut_id)
        content = table()
        values = {**stored_astronaut(body), "art": art, "cards": cards}
        names = {f"#{k}": k for k in values} | {"#pub": "publish"} | SAME_DRAFT_NAMES
        update = "SET " + ", ".join(f"#{k} = :{k}" for k in values) + ", #at = :now REMOVE #pub"
        action = content.update_action(
            ASTRONAUT_PK,
            astronaut_id,
            update=update,
            names=names,
            values={
                **{f":{k}": v for k, v in values.items()},
                ":now": iso_z(now()),
                ":was": item["updatedAt"],
                ":draft": "DRAFT",
            },
            condition=SAME_DRAFT,
        )
        if transact(content, [action]) is not None:
            raise ApiError("DRAFT_CONFLICT")
        return saved(astronaut_id)

    def delete_astronaut(request: Request) -> dict[str, Any]:
        astronaut_id = id_of(request)
        item = draft(astronaut_id)
        content = table()
        action = content.delete_action(
            ASTRONAUT_PK,
            astronaut_id,
            condition=SAME_DRAFT,
            names=SAME_DRAFT_NAMES,
            values={":was": item["updatedAt"], ":draft": "DRAFT"},
        )
        if transact(content, [action]) is not None:
            raise ApiError("DRAFT_CONFLICT")
        request.log["action"] = "astronaut-delete"
        return json_response(200, {"deleted": astronaut_id})

    # --- R76 -------------------------------------------------------------------------------------------------------

    def publish_astronaut(request: Request) -> dict[str, Any]:
        astronaut_id = id_of(request)
        body = json_object(request.event)
        problems = [problem(k, "additionalProperties") for k in body if k != "ticks"]
        ticks = body.get("ticks")
        if not isinstance(ticks, Mapping) or set(ticks) != set(HAND_TICKS):
            problems.append(problem("ticks", "keys"))
        else:
            problems += [problem(f"ticks.{k}", "must_be_ticked") for k in HAND_TICKS if ticks[k] is not True]
        if problems:
            raise ApiError("VALIDATION_FAILED", details=problems)
        item = draft(astronaut_id)
        if not art_finished(item):
            raise ApiError("VALIDATION_FAILED", details=[problem("art", "frames")])
        request.log["action"] = "astronaut-publish"
        content = table()
        stamp = iso_z(now())
        action = content.update_action(
            ASTRONAUT_PK,
            astronaut_id,
            update="SET #pub = :pub, #at = :now",
            names={"#pub": "publish"} | SAME_DRAFT_NAMES,
            values={
                ":pub": {"state": "QUEUED", "ticks": dict(ticks), "by": request.caller.sub, "updatedAt": stamp},
                ":now": stamp,
                ":was": item["updatedAt"],
                ":draft": "DRAFT",
            },
            condition=SAME_DRAFT,
        )
        if transact(content, [action]) is not None:
            raise ApiError("DRAFT_CONFLICT")
        publisher().start({"action": "publishAstronaut", "astronautId": astronaut_id, "by": request.caller.sub})
        item = plain(content.get_item(ASTRONAUT_PK, astronaut_id) or {})
        return json_response(202, {"astronaut": astronaut_summary(item)})

    return {
        "GET /api/admin/astronauts": list_astronauts,
        "POST /api/admin/astronauts": create_astronaut,
        "PUT /api/admin/astronauts/{id}": update_astronaut,
        "DELETE /api/admin/astronauts/{id}": delete_astronaut,
        "POST /api/admin/astronauts/{id}/publish": publish_astronaut,
    }
