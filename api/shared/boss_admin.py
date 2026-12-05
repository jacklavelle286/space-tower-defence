"""admin-api's boss routes (Stage AB, AB4; ADR-0057): Aliens → Bosses.

    R66 GET    /api/admin/bosses                 the live ruleset's bosses (read-only), its aliens (what a boss may
                                                 release) and the made bosses, each with its publish state
    R67 POST   /api/admin/bosses                 make one: {bossId, name, wave, hp, speed, leak, bounty, phases,
                                                 onDefeatRelease?} (create-only)
    R68 PUT    /api/admin/bosses/{id}            change a draft: the same fields and `art` (one walk per phase)
    R69 DELETE /api/admin/bosses/{id}            delete a draft
    R70 POST   /api/admin/bosses/{id}/publish    {ticks}: queue the publisher's publishBoss (202)

Everything stays inside limits.json `bossMaker`. `art` has one entry per phase: [] (no walk yet) or six approved Boss
pictures. As for aliens (alien_admin.py), a draft cannot change while its publish is queued or running, a published boss
never changes, and publish is asynchronous: the publisher runs the boss trial (C17.4) and refuses a boss that is too
strong, with the trial's result kept on the item for the portal.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping
from datetime import datetime
from typing import Any

from shared.alien_admin import SAME_DRAFT, SAME_DRAFT_NAMES, Transact
from shared.body import json_object
from shared.bosses import BOSS_ID, BOSS_PK, FRAMES, art_problems, boss_problems, boss_summary, stored_boss
from shared.content import iso_z, plain, problem
from shared.data import DynamoTable
from shared.errors import ApiError, json_response
from shared.game_data import GameDataReader, GameDataUnavailable
from shared.gamedata_admin import PublisherClient, stale
from shared.pictures import PIC_PK, kind_of
from shared.router import Request

Handler = Callable[[Request], dict[str, Any]]
FIELDS = {"name", "wave", "hp", "speed", "leak", "bounty", "phases"}
OPTIONAL = {"onDefeatRelease"}
# What only a person can judge before a made boss reaches children [PROPOSAL].
HAND_TICKS = ("friendly", "phasesLookRight", "statsFitTheName")


def make_boss_handlers(
    *,
    table: Callable[[], DynamoTable],
    now: Callable[[], datetime],
    transact: Transact,
    game_data: Callable[[], GameDataReader],
    publisher: Callable[[], PublisherClient],
) -> dict[str, Handler]:
    """The five boss handlers, by route key."""

    def live_ruleset() -> dict[str, Any]:
        try:
            reader = game_data()
            return reader.ruleset(str(reader.current()["rulesetVersion"]))
        except GameDataUnavailable:
            raise ApiError("CONTENT_UNAVAILABLE", details={"reason": "GAME_DATA_UNREADABLE"}) from None

    def boss_id_of(request: Request) -> str:
        params = request.event.get("pathParameters")
        value = params.get("id") if isinstance(params, Mapping) else None
        if not isinstance(value, str) or not BOSS_ID.match(value):
            raise ApiError("NOT_FOUND")
        return value

    def checked(body: Mapping[str, Any], fields: set[str]) -> None:
        problems = [problem(k, "additionalProperties") for k in body if k not in fields | OPTIONAL]
        problems += [problem(k, "required") for k in sorted(fields) if k not in body]
        if not problems:
            problems = boss_problems(body, live_ruleset()["aliens"])
            if "art" in fields:
                phases = body["phases"] if isinstance(body.get("phases"), list) else []
                problems += art_problems(body.get("art"), len(phases))
        if problems:
            raise ApiError("VALIDATION_FAILED", details=problems)

    def art_approved(art: list[list[str]]) -> None:
        ids = [p for walk in art for p in walk]
        found = table().batch_get([(PIC_PK, p) for p in ids]) if ids else {}
        problems = [
            problem(f"art[{i}][{j}]", "approved_boss_picture")
            for i, walk in enumerate(art)
            for j, p in enumerate(walk)
            if (h := found.get((PIC_PK, p))) is None or h.get("state") != "APPROVED" or kind_of(h) != "boss"
        ]
        if problems:
            raise ApiError("VALIDATION_FAILED", details=problems)

    def draft(boss_id: str) -> dict[str, Any]:
        """The boss, refused unless it is a draft with no publish on its way."""
        found = table().get_item(BOSS_PK, boss_id)
        if found is None:
            raise ApiError("NOT_FOUND")
        item = plain(found)
        if item.get("status") != "DRAFT":
            raise ApiError(
                "PUBLISH_REFUSED", details={"code": "BOSS_PUBLISHED", "message": "a published boss is fixed"}
            )
        publish = item.get("publish") or {}
        if publish.get("state") in ("QUEUED", "RUNNING") and not stale(publish.get("updatedAt"), now()):
            raise ApiError("PUBLISH_REFUSED", details={"code": "PUBLISHING", "message": "this boss is being published"})
        return item

    def saved(boss_id: str) -> dict[str, Any]:
        return json_response(200, {"boss": boss_summary(plain(table().get_item(BOSS_PK, boss_id) or {}))})

    # --- R66 -------------------------------------------------------------------------------------------------------

    def list_bosses(request: Request) -> dict[str, Any]:
        ruleset = live_ruleset()
        made = sorted((plain(i) for i in table().query_prefix(BOSS_PK, "")), key=lambda i: str(i.get("createdAt")))
        made_ids = {i["bossId"] for i in made if i.get("status") == "PUBLISHED"}
        game = [
            {"bossId": boss_id, "name": b.get("name"), "hp": b.get("hp"), "phases": len(b.get("phases") or []),
             "made": boss_id in made_ids}
            for boss_id, b in sorted(ruleset.get("bosses", {}).items())
        ]  # fmt: skip
        aliens = [
            {"alienId": alien_id, "name": a.get("name")}
            for alien_id, a in sorted(ruleset["aliens"].items())
            if not a.get("descendantOnly")
        ]
        return json_response(
            200,
            {
                "rulesetVersion": ruleset["version"],
                "game": game,
                "aliens": aliens,
                "bosses": [boss_summary(i) for i in made],
            },
        )

    # --- R67, R68, R69 ---------------------------------------------------------------------------------------------

    def create_boss(request: Request) -> dict[str, Any]:
        body = json_object(request.event)
        checked(body, FIELDS | {"bossId"})
        boss_id = body["bossId"]
        if not isinstance(boss_id, str) or not BOSS_ID.match(boss_id):
            raise ApiError("VALIDATION_FAILED", details=[problem("bossId", "pattern")])
        ruleset = live_ruleset()
        if boss_id in ruleset["aliens"] or boss_id in ruleset.get("bosses", {}):
            raise ApiError("VALIDATION_FAILED", details=[problem("bossId", "exists")])
        request.log["action"] = "boss-create"
        stamp = iso_z(now())
        item = {
            "pk": BOSS_PK,
            "sk": boss_id,
            "bossId": boss_id,
            **stored_boss(body),
            "art": [[] for _ in body["phases"]],
            "status": "DRAFT",
            "createdAt": stamp,
            "createdBy": request.caller.sub,
            "updatedAt": stamp,
        }
        content = table()
        put = content.put_action(item, condition="attribute_not_exists(#pk)", names={"#pk": "pk"})
        if transact(content, [put]) is not None:
            raise ApiError("VALIDATION_FAILED", details=[problem("bossId", "exists")])
        return json_response(201, {"boss": boss_summary(plain(item))})

    def update_boss(request: Request) -> dict[str, Any]:
        boss_id = boss_id_of(request)
        body = json_object(request.event)
        checked(body, FIELDS | {"art"})
        art = [list(walk) for walk in body["art"]]
        art_approved(art)
        item = draft(boss_id)
        content = table()
        values = {**stored_boss(body), "art": art}
        names = {f"#{k}": k for k in values} | {"#pub": "publish"} | SAME_DRAFT_NAMES
        update = "SET " + ", ".join(f"#{k} = :{k}" for k in values) + ", #at = :now REMOVE #pub"
        action = content.update_action(
            BOSS_PK,
            boss_id,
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
        return saved(boss_id)

    def delete_boss(request: Request) -> dict[str, Any]:
        boss_id = boss_id_of(request)
        item = draft(boss_id)
        content = table()
        action = content.delete_action(
            BOSS_PK,
            boss_id,
            condition=SAME_DRAFT,
            names=SAME_DRAFT_NAMES,
            values={":was": item["updatedAt"], ":draft": "DRAFT"},
        )
        if transact(content, [action]) is not None:
            raise ApiError("DRAFT_CONFLICT")
        request.log["action"] = "boss-delete"
        return json_response(200, {"deleted": boss_id})

    # --- R70 -------------------------------------------------------------------------------------------------------

    def publish_boss(request: Request) -> dict[str, Any]:
        boss_id = boss_id_of(request)
        body = json_object(request.event)
        problems = [problem(k, "additionalProperties") for k in body if k != "ticks"]
        ticks = body.get("ticks")
        if not isinstance(ticks, Mapping) or set(ticks) != set(HAND_TICKS):
            problems.append(problem("ticks", "keys"))
        else:
            problems += [problem(f"ticks.{k}", "must_be_ticked") for k in HAND_TICKS if ticks[k] is not True]
        if problems:
            raise ApiError("VALIDATION_FAILED", details=problems)
        item = draft(boss_id)
        if any(len(walk) != FRAMES for walk in item.get("art") or [[]]):
            raise ApiError("VALIDATION_FAILED", details=[problem("art", "frames")])
        request.log["action"] = "boss-publish"
        content = table()
        stamp = iso_z(now())
        action = content.update_action(
            BOSS_PK,
            boss_id,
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
        publisher().start({"action": "publishBoss", "bossId": boss_id, "by": request.caller.sub})
        return json_response(202, {"boss": boss_summary(plain(content.get_item(BOSS_PK, boss_id) or {}))})

    return {
        "GET /api/admin/bosses": list_bosses,
        "POST /api/admin/bosses": create_boss,
        "PUT /api/admin/bosses/{id}": update_boss,
        "DELETE /api/admin/bosses/{id}": delete_boss,
        "POST /api/admin/bosses/{id}/publish": publish_boss,
    }
