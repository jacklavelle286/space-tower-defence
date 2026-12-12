#!/usr/bin/env python3
"""Colony Run's astronaut frames (PG1, docs/plan/scope-platform-game.md §4): run, jump, fall and bump, made from each
astronaut's hand-drawn suit level 1 idle frame 01 (art/svg/astronauts/<name>-l1-idle-01.svg) by moving its parts, as
art/STYLE.md §11 asks ("copy frame 01 and change only transforms"). The platform idle is the battle idle itself.

Each leg and its boot become one group that swings about the hip; the back arm swings about the shoulder; the front
arm keeps its gadget and moves a little; the whole astronaut leans and bobs about the boot soles. The astronaut faces
the viewer's right; the game mirrors for left.

    python3 tools/art/side_on.py            # writes art/svg/astronauts/<name>-l1-{run-01..06,jump,fall,bump}.svg
    python3 tools/art/side_on.py --check    # exit 1 if any written file differs from what the script makes
"""

from __future__ import annotations

import argparse
import copy
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "art" / "svg" / "astronauts"
NS = "http://www.w3.org/2000/svg"
ET.register_namespace("", NS)
ASTRONAUTS = ["nova", "pip", "juno", "orion", "mira", "sol"]
# Orion holds his telescope in both hands.
TWO_HANDED = {"orion"}
# Moved left so the leaning run keeps Orion's telescope tip off the canvas's right edge.
SHIFT_X = {"orion": -16}
# Juno's funnel stands high on her left: a full lean would push it off the canvas's top.
LEAN = {"juno": 0.35}


def q(tag: str) -> str:
    return f"{{{NS}}}{tag}"


def find(root: ET.Element, gid: str) -> ET.Element:
    for e in root.iter():
        if e.get("id") == gid:
            return e
    raise KeyError(gid)


def parent_of(root: ET.Element, child: ET.Element) -> ET.Element:
    for p in root.iter():
        if child in list(p):
            return p
    raise KeyError(child)


def first_point(path_d: str) -> tuple[float, float]:
    m = re.match(r"\s*M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)", path_d)
    if not m:
        raise ValueError(path_d)
    return float(m.group(1)), float(m.group(2))


def left_x(e: ET.Element) -> float:
    if e.tag == q("rect"):
        return float(e.get("x", 0))
    if e.tag == q("path"):
        return first_point(e.get("d", ""))[0]
    if e.tag in (q("ellipse"), q("circle")):
        return float(e.get("cx", 0))
    xs = [left_x(c) for c in e]
    return min(xs) if xs else 0.0


class Rig:
    """One astronaut's frame 01, its legs and boots regrouped into a back leg and a front leg."""

    def __init__(self, name: str) -> None:
        self.name = name
        self.source = DIR / f"{name}-l1-idle-01.svg"
        self.tree = ET.parse(self.source)
        root = self.tree.getroot()
        legs, boots = find(root, "legs"), find(root, "boots")
        # Each part of the pair, split by side: the one further left is the back leg (the far side when facing right).
        sides: list[list[ET.Element]] = [[], []]
        for group in (legs, boots):
            parts = list(group)
            flat: list[ET.Element] = []
            for p in parts:
                if p.tag == q("g") and p.get("id") is None:
                    flat.extend(copy.deepcopy(c) for c in p)  # the soles: attributes from the group kept below
                    for c in flat[-len(list(p)):]:
                        for k, v in p.attrib.items():
                            c.set(k, c.get(k, v))
                else:
                    flat.append(copy.deepcopy(p))
            mid = (min(left_x(p) for p in flat) + max(left_x(p) for p in flat)) / 2
            for p in flat:
                sides[0 if left_x(p) < mid else 1].append(p)
        leg_rects = sorted((r for r in legs if r.tag == q("rect")), key=lambda r: float(r.get("height", 0)), reverse=True)[:2]
        leg_rects.sort(key=lambda r: float(r.get("x", 0)))
        self.hips = [(float(r.get("x")) + float(r.get("width")) / 2, float(r.get("y")) + 6) for r in leg_rects]
        holder = parent_of(root, legs)
        at = list(holder).index(legs)
        holder.remove(legs)
        parent_of(root, boots).remove(boots)
        self.leg_groups = []
        for i, side in enumerate(sides):
            g = ET.Element(q("g"), {"id": ("leg-back", "leg-front")[i]})
            # Draw order inside a leg: the leg, its knee panel, then the boot and its sole and highlight.
            side.sort(key=lambda e: 0 if e.tag == q("rect") and float(e.get("height", 0)) > 20 else 1)
            for e in side:
                g.append(e)
            holder.insert(at + i, g)
            self.leg_groups.append(g)
        self.arm_back = find(root, "arm-back")
        self.arm_front = find(root, "arm-front")
        self.shoulder_back = self._shoulder(self.arm_back, default=(92, 146))
        self.shoulder_front = self._shoulder(self.arm_front, default=(158, 148))
        top = root.find(q("g"))
        m = re.search(r"translate\(\s*0[\s,]+(-?[\d.]+)\s*\)", top.get("transform", "") if top is not None else "")
        # Sol's canvas is taller (his antenna): his drawing is moved down by its own transform.
        self.sole_y = 250.0 + (float(m.group(1)) if m else 0.0)

    @staticmethod
    def _shoulder(arm: ET.Element, default: tuple[float, float]) -> tuple[float, float]:
        for e in arm.iter(q("path")):
            if e.get("stroke-width") in ("26", "26.0"):
                return first_point(e.get("d", ""))
        return default


def frames() -> dict[str, dict]:
    """The poses: degrees (positive turns clockwise; for a leg that swings the foot back), pixels for moves."""
    poses: dict[str, dict] = {}
    for i in range(6):
        phase = 2 * math.pi * i / 6
        swing = 26 * math.cos(phase)
        poses[f"run-{i + 1:02d}"] = {
            "legs": (swing, -swing),
            # The leg swinging forward is lifted a little (no knees to bend at this size).
            "lift": (max(0.0, -math.sin(phase)) * 7, max(0.0, math.sin(phase)) * 7),
            "arm_back": -swing * 1.3,
            "arm_front": 4 * math.sin(phase),
            "lean": 6,
            "bob": round(-4 * abs(math.sin(phase)), 1),
            "comment": f"run, frame {i + 1:02d} of 6: legs {round(swing)}° / {round(-swing)}°",
        }
    poses["jump"] = {"legs": (22, -38), "lift": (2, 10), "arm_back": 95, "arm_front": -14, "lean": 4, "bob": -6,
                     "comment": "jump: rising, front knee up, back arm raised"}
    poses["fall"] = {"legs": (14, -16), "lift": (0, 2), "arm_back": 120, "arm_front": -22, "lean": -2, "bob": -2,
                     "comment": "fall: legs reaching for the ground, arms up"}
    poses["bump"] = {"legs": (-4, -30), "lift": (0, 8), "arm_back": 70, "arm_front": -30, "lean": -9, "bob": -4,
                     "comment": "bump: knocked back (not hurt), leaning away, front foot up"}
    return poses


def pose(rig: Rig, key: str, spec: dict) -> str:
    tree = copy.deepcopy(rig.tree)
    root = tree.getroot()
    for side, gid in enumerate(("leg-back", "leg-front")):
        g = find(root, gid)
        hx, hy = rig.hips[side]
        g.set("transform", f"translate(0 {-spec['lift'][side]:.1f}) rotate({spec['legs'][side]:.1f} {hx:g} {hy:g})")
    fx, fy = rig.shoulder_front
    find(root, "arm-front").set("transform", f"rotate({spec['arm_front']:.1f} {fx:g} {fy:g})")
    if rig.name in TWO_HANDED:
        # Both hands hold the gadget: the back arm moves with the front one.
        find(root, "arm-back").set("transform", f"rotate({spec['arm_front']:.1f} {fx:g} {fy:g})")
    else:
        sx, sy = rig.shoulder_back
        find(root, "arm-back").set("transform", f"rotate({spec['arm_back']:.1f} {sx:g} {sy:g})")
    # A taller astronaut (Sol's antenna) leans less, so the top stays on the canvas.
    lean = spec["lean"] * 250 / rig.sole_y * LEAN.get(rig.name, 1.0)
    top = root.find(q("g"))
    assert top is not None
    # Wrap the astronaut so its own transform (Sol's tall canvas) stays inside the lean and bob.
    # Lifted 5 px: a swung boot's heel and the lean's low side would otherwise reach the canvas's bottom edge.
    shift = SHIFT_X.get(rig.name, 0)
    wrap = ET.Element(q("g"), {"id": f"{rig.name}-pose",
                               "transform": f"translate({shift} {spec['bob'] - 5:g}) rotate({lean:.1f} 128 {rig.sole_y:g})"})
    root.remove(top)
    wrap.append(top)
    root.append(wrap)
    ET.indent(tree, space="  ")
    body = ET.tostring(root, encoding="unicode")
    # The house rule's one comment at the top: the asset, the pose and the anchor.
    note = (f"<!-- {rig.name.capitalize()} L1 side-on {spec['comment']}. Made by tools/art/side_on.py from "
            f"{rig.source.name}; do not edit by hand. Anchor bottom-centre: boot soles about y=245 (5 px up, so a swung heel stays on the canvas). -->")
    body = body.replace(">", ">\n  " + note, 1)
    return body + "\n"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    stale = 0
    for name in ASTRONAUTS:
        rig = Rig(name)
        for key, spec in frames().items():
            out = DIR / f"{name}-l1-{key}.svg"
            text = pose(rig, key, spec)
            if args.check:
                if not out.exists() or out.read_text() != text:
                    print(f"stale {out.relative_to(ROOT)}")
                    stale += 1
            else:
                out.write_text(text)
    if args.check:
        return 1 if stale else 0
    print(f"wrote {len(ASTRONAUTS) * len(frames())} frames")
    return 0


if __name__ == "__main__":
    sys.exit(main())
