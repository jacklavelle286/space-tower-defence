#!/usr/bin/env python3
"""Colony Run's World 1, the Moon (PG1, docs/plan/scope-platform-game.md §4): the three parallax layers, the tile set
and the props, drawn as SVG in the house style (art/STYLE.md) and written to art/svg/worlds/, one SVG per frame.
PG2B (§3.5) adds the level pieces: the bounce pad, low gravity, crumbly floor, the cracked rock, moving and falling
walkways, the oxygen bubble, and the pops of a bubble and of breaking ground.

The drawings are code so the layers and tiles join without a seam: every curve that crosses a layer's left and right
edges repeats over the layer's width, and a tile's outline runs past its edge so neighbours meet. The camera is
side-on (STYLE.md §5's 4:3 ground ellipses are for the battlefield's top-down view). Light from the top-left.

    python3 tools/art/moon_world.py           # writes art/svg/worlds/*.svg
    python3 tools/art/moon_world.py --check   # exit 1 if any written file differs from what the script makes
"""

from __future__ import annotations

import argparse
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / "art" / "svg" / "worlds"

PLUM = "#2A1E3D"
CREAM = "#FFF4D6"
WHITE = "#FFFFFF"
DEEP, NIGHT, NEBULA = "#141633", "#23295E", "#5B3F99"
LAVENDER, PURPLE, CRATER, RIM, DUST = "#9C8FD6", "#6B5CA5", "#4A3F7A", "#B3A8E3", "#C9C0F0"
MID = "#8577C4"  # between lavender and purple (STYLE.md §2: other colours darken a base ~15%)
TEAL = "#3FB8AF"
METAL, METAL_SHADE, METAL_HI = "#A7B0C8", "#7F89A6", "#C9D0E2"
SUIT, SUIT_SHADE = "#F4F1EA", "#D8D2C4"
SHIELD, FROST, GLOW, GOLD = "#5BE0F0", "#CFF6FF", "#FFE79A", "#FFC94A"
BUBBLE = "#9FF3FF"
GLASS = "#CFE9FF"
HEART = "#FF6B8B"  # the hearts in the game's bar (colony-run.css)


def svg(w: int, h: int, comment: str, body: str) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">\n'
            f"  <!-- {comment} Made by tools/art/moon_world.py; do not edit by hand. See art/STYLE.md. -->\n"
            f"{body}\n</svg>\n")


def n(v: float) -> str:
    return f"{v:.1f}".rstrip("0").rstrip(".")


def sparkle(x: float, y: float, r: float, fill: str, opacity: float = 1.0) -> str:
    k = 0.28 * r
    return (f'<path d="M{n(x)} {n(y - r)} Q{n(x + k)} {n(y - k)} {n(x + r)} {n(y)} Q{n(x + k)} {n(y + k)} {n(x)} {n(y + r)} '
            f'Q{n(x - k)} {n(y + k)} {n(x - r)} {n(y)} Q{n(x - k)} {n(y - k)} {n(x)} {n(y - r)} Z" fill="{fill}" '
            f'opacity="{n(opacity)}" stroke="none"/>')


def star_path(cx: float, cy: float, outer: float, inner: float, turn: float = 0.0) -> str:
    pts = []
    for i in range(10):
        r = outer if i % 2 == 0 else inner
        a = math.radians(-90 + i * 36 + turn)
        pts.append(f"{n(cx + r * math.cos(a))} {n(cy + r * math.sin(a))}")
    return "M" + " L".join(pts) + " Z"


def ridge(width: int, base: float, waves: list[tuple[float, int, float]], step: int = 16) -> list[tuple[float, float]]:
    """A skyline that repeats over `width`: each wave is (height, whole cycles across the width, phase)."""
    return [(x, base + sum(a * math.sin(2 * math.pi * c * x / width + p) for a, c, p in waves))
            for x in range(0, width + step, step)]


def poly(points: list[tuple[float, float]]) -> str:
    return " L".join(f"{n(x)} {n(y)}" for x, y in points)


def wrapped(x: float, width: int, margin: float) -> list[float]:
    """Draw a thing again a layer's width away when it crosses an edge, so the layer tiles."""
    xs = [x]
    if x < margin:
        xs.append(x + width)
    if x > width - margin:
        xs.append(x - width)
    return xs


# ---------------------------------------------------------------------------------------------------------- layers

def sky() -> str:
    W, H = 3840, 2112
    rnd = random.Random(1)
    out = [f'<rect width="{W}" height="{H}" fill="{DEEP}"/>']
    for _ in range(5):
        x, y, rx, ry = rnd.uniform(0, W), rnd.uniform(300, 1300), rnd.uniform(260, 480), rnd.uniform(70, 130)
        tilt = rnd.uniform(-12, 12)
        for xx in wrapped(x, W, rx):
            for k, (ox, oy, sc) in enumerate(((0, 0, 1), (rx * 0.45, -ry * 0.5, 0.6), (-rx * 0.5, ry * 0.3, 0.55))):
                out.append(f'<ellipse cx="{n(xx + ox)}" cy="{n(y + oy)}" rx="{n(rx * sc)}" ry="{n(ry * sc)}" fill="{NEBULA}" '
                           f'opacity="0.13" transform="rotate({n(tilt)} {n(xx)} {n(y)})"/>')
    band = ridge(W, 1500, [(70, 2, 0.4), (35, 5, 1.3)])
    out.append(f'<path d="M{poly(band)} L{W} {H} L0 {H} Z" fill="{NIGHT}"/>')
    for _ in range(170):
        x, y, r = rnd.uniform(0, W), rnd.uniform(20, 1700), rnd.choice([2.5, 3, 3.5, 4.5])
        for xx in wrapped(x, W, 6):
            out.append(f'<circle cx="{n(xx)}" cy="{n(y)}" r="{r}" fill="{CREAM}" opacity="{n(rnd.uniform(0.45, 0.95))}"/>')
    for _ in range(26):
        x, y, r = rnd.uniform(0, W), rnd.uniform(40, 1500), rnd.uniform(10, 22)
        fill = rnd.choice([CREAM, CREAM, BUBBLE])
        for xx in wrapped(x, W, r):
            out.append(sparkle(xx, y, r, fill, 0.95))
    # A blue home planet, high on the right; light from the top-left.
    cx, cy, r = 2860, 520, 170
    out.append(f'<clipPath id="planet"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#5AA9F0"/>')
    out.append(f'<g clip-path="url(#planet)" stroke="none">'
               f'<path d="M{cx - 150} {cy - 40} Q{cx - 60} {cy - 90} {cx + 10} {cy - 50} Q{cx + 70} {cy - 20} {cx + 40} {cy + 30} '
               f'Q{cx - 10} {cy + 60} {cx - 80} {cy + 30} Q{cx - 150} {cy + 10} {cx - 150} {cy - 40} Z" fill="{TEAL}"/>'
               f'<path d="M{cx + 60} {cy + 70} Q{cx + 120} {cy + 50} {cx + 150} {cy + 100} Q{cx + 110} {cy + 140} {cx + 60} {cy + 120} Z" fill="{TEAL}"/>'
               f'<path d="M{cx - 170} {cy - 110} Q{cx - 60} {cy - 140} {cx + 40} {cy - 120}" fill="none" stroke="{WHITE}" stroke-width="16" stroke-linecap="round" opacity="0.8"/>'
               f'<path d="M{cx - 90} {cy + 100} Q{cx} {cy + 80} {cx + 90} {cy + 110}" fill="none" stroke="{WHITE}" stroke-width="14" stroke-linecap="round" opacity="0.8"/>'
               f'<circle cx="{cx + 70}" cy="{cy + 70}" r="{r + 10}" fill="none" stroke="{PLUM}" stroke-width="110" opacity="0.18" transform="translate(40 40)"/>'
               f'</g>')
    out.append(f'<path d="M{cx - 120} {cy - 60} Q{cx - 100} {cy - 120} {cx - 40} {cy - 140}" fill="none" stroke="{WHITE}" stroke-width="12" stroke-linecap="round" opacity="0.9"/>')
    out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{PLUM}" stroke-width="10"/>')
    return svg(W, H, "Moon, far layer: the starry sky and the home planet; opaque; repeats across its width. Anchor top-left.",
               "  " + "\n  ".join(out))


def domes(x: float, base: float, s: float) -> str:
    """A tiny colony far away on a ridge: three domes and an antenna, drawn at scale s."""
    o = 6
    parts = [
        f'<path d="M{n(x - 70 * s)} {n(base)} Q{n(x - 70 * s)} {n(base - 66 * s)} {n(x)} {n(base - 66 * s)} Q{n(x + 70 * s)} {n(base - 66 * s)} {n(x + 70 * s)} {n(base)} Z" fill="{SUIT}"/>',
        f'<path d="M{n(x - 120 * s)} {n(base)} Q{n(x - 120 * s)} {n(base - 36 * s)} {n(x - 82 * s)} {n(base - 36 * s)} Q{n(x - 44 * s)} {n(base - 36 * s)} {n(x - 44 * s)} {n(base)} Z" fill="{SUIT_SHADE}"/>',
        f'<path d="M{n(x + 50 * s)} {n(base)} Q{n(x + 50 * s)} {n(base - 42 * s)} {n(x + 92 * s)} {n(base - 42 * s)} Q{n(x + 134 * s)} {n(base - 42 * s)} {n(x + 134 * s)} {n(base)} Z" fill="{SUIT_SHADE}"/>',
        f'<path d="M{n(x + 20 * s)} {n(base - 62 * s)} V{n(base - 120 * s)}" fill="none"/>',
        f'<circle cx="{n(x + 20 * s)}" cy="{n(base - 126 * s)}" r="{n(9 * s)}" fill="{GOLD}" stroke-width="4"/>',
    ]
    lights = "".join(f'<circle cx="{n(x + dx * s)}" cy="{n(base - 26 * s)}" r="{n(7 * s)}" fill="{GLOW}" stroke="none"/>' for dx in (-34, 0, 34))
    return f'<g stroke="{PLUM}" stroke-width="{o}" stroke-linejoin="round" stroke-linecap="round">{"".join(parts)}{lights}</g>'


def hills() -> str:
    W, H = 3840, 1120
    rnd = random.Random(2)
    far = ridge(W, 520, [(110, 2, 0.0), (55, 5, 1.0), (20, 11, 2.0)])
    near = ridge(W, 760, [(80, 3, 2.0), (36, 7, 0.0)])
    out = [f'<path d="M{poly(far)} L{W} {H} L0 {H} Z" fill="{CRATER}"/>']
    # The colony, far off, on the back ridge (where that ridge is high enough to show above the front one).
    for x in (900, 2900):
        y = 520 + 110 * math.sin(2 * math.pi * 2 * x / W) + 55 * math.sin(2 * math.pi * 5 * x / W + 1) + 20 * math.sin(2 * math.pi * 11 * x / W + 2)
        out.append(domes(x, y + 6, 0.9))
    out.append(f'<path d="M{poly(near)} L{W} {H} L0 {H} Z" fill="{PURPLE}"/>')
    for _ in range(9):
        x = rnd.uniform(0, W)
        y = 760 + 80 * math.sin(2 * math.pi * 3 * x / W + 2) + 36 * math.sin(2 * math.pi * 7 * x / W) + rnd.uniform(70, 260)
        rx = rnd.uniform(50, 110)
        for xx in wrapped(x, W, rx + 8):
            out.append(f'<ellipse cx="{n(xx)}" cy="{n(y)}" rx="{n(rx)}" ry="{n(rx * 0.32)}" fill="{CRATER}" stroke="{MID}" stroke-width="7"/>')
    out.append(f'<path d="M{poly(near)}" fill="none" stroke="{PLUM}" stroke-width="8" stroke-linejoin="round"/>')
    return svg(W, H, "Moon, middle layer: the far ridge with the colony, the near hills and their craters; transparent above; "
               "repeats across its width. Anchor bottom-left.", "  " + "\n  ".join(out))


def rock(x: float, y: float, s: float, rnd: random.Random) -> str:
    pts = []
    k = rnd.randint(6, 8)
    for i in range(k):
        a = math.pi + i * math.pi / (k - 1)
        r = s * rnd.uniform(0.75, 1.0)
        pts.append((x + r * math.cos(a) * 1.3, y + r * math.sin(a) * 0.9))
    d = "M" + poly(pts) + " Z"
    hi = f'M{n(x - s * 0.8)} {n(y - s * 0.35)} Q{n(x - s * 0.6)} {n(y - s * 0.75)} {n(x - s * 0.15)} {n(y - s * 0.8)}'
    return (f'<path d="{d}" fill="{PURPLE}" stroke="{PLUM}" stroke-width="9" stroke-linejoin="round"/>'
            f'<path d="{hi}" fill="none" stroke="{RIM}" stroke-width="7" stroke-linecap="round"/>')


def near_layer() -> str:
    W, H = 3840, 720
    rnd = random.Random(3)
    waves = [(60, 4, 0.0), (26, 9, 0.5)]
    dunes = ridge(W, 330, waves)
    out = [f'<path d="M{poly(dunes)} L{W} {H} L0 {H} Z" fill="{MID}"/>']
    for _ in range(10):
        x = rnd.uniform(0, W)
        y = 330 + sum(a * math.sin(2 * math.pi * c * x / W + p) for a, c, p in waves) + rnd.uniform(110, 330)
        rx = rnd.uniform(60, 130)
        for xx in wrapped(x, W, rx + 8):
            out.append(f'<ellipse cx="{n(xx)}" cy="{n(y)}" rx="{n(rx)}" ry="{n(rx * 0.3)}" fill="{PURPLE}" stroke="{PLUM}" stroke-width="6"/>')
    for _ in range(90):
        x, y = rnd.uniform(0, W), rnd.uniform(440, 700)
        for xx in wrapped(x, W, 6):
            out.append(f'<circle cx="{n(xx)}" cy="{n(y)}" r="{rnd.choice([3, 4, 5])}" fill="{DUST}" opacity="0.6"/>')
    out.append(f'<path d="M{poly(dunes)}" fill="none" stroke="{PLUM}" stroke-width="10" stroke-linejoin="round"/>')
    for x in (420, 1500, 2350, 3300):
        y = 330 + sum(a * math.sin(2 * math.pi * c * x / W + p) for a, c, p in waves) + 18
        out.append(rock(x, y, rnd.uniform(34, 58), rnd))
    return svg(W, H, "Moon, near layer: rolling dust, craters and rocks just behind the play; transparent above; repeats "
               "across its width. Anchor bottom-left.", "  " + "\n  ".join(out))


# ----------------------------------------------------------------------------------------------------------- tiles
# 128 x 128 (64 on screen). Outer outline 5, inner lines 3 (STYLE.md §3). The ground is lavender with a pale dusty
# crust on top; the floating platforms are the colony's metal walkways, so a child can tell them from the ground.

T = 128
O = 5


def crust_path(left: bool, right: bool) -> str:
    """The crust's lower edge waves twice across a tile, so neighbouring tiles meet."""
    x0 = 2.5 if left else -2
    x1 = T - 2.5 if right else T + 2
    pts = [(x, 30 + 4 * math.sin(2 * math.pi * x / 64)) for x in range(int(x1), int(x0) - 1, -8)]
    return f"M{n(x0)} 0 L{n(x1)} 0 L" + poly(pts) + " Z"


def ground(top: bool, left: bool, right: bool, variant: int = 1) -> str:
    r = 18 if top else 0
    lx = 2.5 if left else -O
    rx = T - 2.5 if right else T + O
    shape = (f"M{n(lx)} {T + O} V{n(2.5 + r if left else 2.5 if top else -O)} "
             + (f"Q{n(lx)} 2.5 {n(lx + r)} 2.5 " if (left and top) else "")
             + f"H{n(rx - (r if (right and top) else 0))} "
             + (f"Q{n(rx)} 2.5 {n(rx)} {n(2.5 + r)} " if (right and top) else "")
             + f"V{T + O} Z")
    if not top:
        shape = f"M{n(lx)} {-O} H{n(rx)} V{T + O} H{n(lx)} Z"
    parts = [f'<clipPath id="g"><path d="{shape}"/></clipPath>', f'<path d="{shape}" fill="{LAVENDER}" stroke="none"/>',
             '<g clip-path="url(#g)" stroke="none">']
    if top:
        parts.append(f'<path d="{crust_path(left, right)}" fill="{RIM}"/>')
        for x, y, rr in ((22, 14, 3), (58, 10, 2.5), (90, 16, 3), (112, 9, 2.5)):
            parts.append(f'<circle cx="{x}" cy="{y}" r="{rr}" fill="{DUST}"/>')
    # Pebbles and the odd dent, kept off the edges so the tiles repeat without a seam; two variants to mix, so the
    # ground does not show a grid.
    pebbles = ((34, 80, 7), (96, 106, 5)) if variant == 1 else ((88, 70, 6), (26, 110, 4), (60, 96, 3))
    for x, y, rx in pebbles:
        parts.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{n(rx * 0.6)}" fill="{MID}" opacity="0.7"/>')
    if variant == 1:
        dy = 58 if top else 40
        parts.append(f'<ellipse cx="74" cy="{dy}" rx="12" ry="4.5" fill="{PURPLE}" opacity="0.6"/>')
        parts.append(f'<path d="M63 {dy - 2} Q74 {dy - 7} 85 {dy - 2}" fill="none" stroke="{RIM}" stroke-width="3" opacity="0.8"/>')
    if right:
        parts.append(f'<rect x="{T - 18}" y="-10" width="20" height="{T + 20}" fill="{PLUM}" opacity="0.13"/>')
    parts.append("</g>")
    # The outline only where the ground meets the air.
    edge = ""
    if top and left and right:
        edge = f"M2.5 {T + O} V{2.5 + r} Q2.5 2.5 {2.5 + r} 2.5 H{T - 2.5 - r} Q{T - 2.5} 2.5 {T - 2.5} {2.5 + r} V{T + O}"
    elif top and left:
        edge = f"M2.5 {T + O} V{2.5 + r} Q2.5 2.5 {2.5 + r} 2.5 H{T + O}"
    elif top and right:
        edge = f"M{-O} 2.5 H{T - 2.5 - r} Q{T - 2.5} 2.5 {T - 2.5} {2.5 + r} V{T + O}"
    elif top:
        edge = f"M{-O} 2.5 H{T + O}"
    elif left:
        edge = f"M2.5 {-O} V{T + O}"
    elif right:
        edge = f"M{T - 2.5} {-O} V{T + O}"
    if edge:
        parts.append(f'<path d="{edge}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round" stroke-linecap="round"/>')
    if top:
        parts.append(f'<path d="M{18 if left else 8} 9 H{40 if left else 30}" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" opacity="0.8"/>')
    return "  " + "\n  ".join(parts)


def platform(left: bool, right: bool) -> str:
    y0, y1 = 8, 70
    lx = 4 if left else -O
    rx = T - 4 if right else T + O
    r = 22
    shape = (f"M{n(lx + (r if left else 0))} {y0} H{n(rx - (r if right else 0))} "
             + (f"Q{n(rx)} {y0} {n(rx)} {(y0 + y1) / 2:g} Q{n(rx)} {y1} {n(rx - r)} {y1} " if right else f"V{y1} ")
             + f"H{n(lx + (r if left else 0))} "
             + (f"Q{n(lx)} {y1} {n(lx)} {(y0 + y1) / 2:g} Q{n(lx)} {y0} {n(lx + r)} {y0} Z" if left else f"V{y0} Z"))
    parts = [f'<clipPath id="p"><path d="{shape}"/></clipPath>', f'<path d="{shape}" fill="{METAL}" stroke="none"/>',
             '<g clip-path="url(#p)" stroke="none">',
             f'<rect x="-10" y="{y0}" width="{T + 20}" height="12" fill="{METAL_HI}"/>',
             f'<rect x="-10" y="{y1 - 12}" width="{T + 20}" height="14" fill="{METAL_SHADE}"/>']
    for x in (32, 96):
        parts.append(f'<circle cx="{x}" cy="{(y0 + y1) / 2 + 2:g}" r="7" fill="{TEAL}"/><circle cx="{x - 2}" cy="{(y0 + y1) / 2:g}" r="2.5" fill="{FROST}"/>')
    for x in (12, 64, 116):
        parts.append(f'<circle cx="{x}" cy="{(y0 + y1) / 2 + 2:g}" r="3" fill="{METAL_SHADE}"/>')
    parts.append("</g>")
    if left and right:
        parts.append(f'<path d="{shape}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>')
    else:
        # Top and bottom edges run past the open side(s) so walkway pieces join.
        if left:
            parts.append(f'<path d="M{T + O} {y0} H{lx + r} Q{lx} {y0} {lx} {(y0 + y1) / 2:g} Q{lx} {y1} {lx + r} {y1} H{T + O}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>')
        elif right:
            parts.append(f'<path d="M{-O} {y0} H{rx - r} Q{rx} {y0} {rx} {(y0 + y1) / 2:g} Q{rx} {y1} {rx - r} {y1} H{-O}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>')
        else:
            parts.append(f'<path d="M{-O} {y0} H{T + O} M{-O} {y1} H{T + O}" fill="none" stroke="{PLUM}" stroke-width="{O}"/>')
        parts.append(f'<path d="M{n(lx + 12 if left else 0)} {y0 + 6} H{n(rx - 30 if right else T)}" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" opacity="0.8" fill="none"/>')
    return "  " + "\n  ".join(parts)


def walkway(left: bool, right: bool, kind: str) -> str:
    """PG2B's walkways: a moving one (gold lights, a jet under each end, arrows in the middle) and a falling one (hazard
    stripes along its underside, a crack), each told apart from the fixed walkway at a glance."""
    y0, y1 = 8, 70
    lx = 4 if left else -O
    rx = T - 4 if right else T + O
    r = 22
    shape = (f"M{n(lx + (r if left else 0))} {y0} H{n(rx - (r if right else 0))} "
             + (f"Q{n(rx)} {y0} {n(rx)} {(y0 + y1) / 2:g} Q{n(rx)} {y1} {n(rx - r)} {y1} " if right else f"V{y1} ")
             + f"H{n(lx + (r if left else 0))} "
             + (f"Q{n(lx)} {y1} {n(lx)} {(y0 + y1) / 2:g} Q{n(lx)} {y0} {n(lx + r)} {y0} Z" if left else f"V{y0} Z"))
    parts = []
    if kind == "mover" and (left or right):
        # A jet under the end: a nozzle and its flame.
        cx = 40 if left else 88
        parts.append(f'<path d="M{cx - 12} {y1 + 18} Q{cx} {y1 + 52} {cx + 12} {y1 + 18} Z" fill="{GOLD}" stroke="{PLUM}" stroke-width="4" stroke-linejoin="round"/>')
        parts.append(f'<path d="M{cx - 5} {y1 + 20} Q{cx} {y1 + 38} {cx + 5} {y1 + 20} Z" fill="{CREAM}" stroke="none"/>')
        parts.append(f'<path d="M{cx - 16} {y1 - 4} H{cx + 16} L{cx + 12} {y1 + 18} H{cx - 12} Z" fill="{METAL_SHADE}" stroke="{PLUM}" stroke-width="4" stroke-linejoin="round"/>')
    parts += [f'<clipPath id="w"><path d="{shape}"/></clipPath>', f'<path d="{shape}" fill="{METAL}" stroke="none"/>',
              '<g clip-path="url(#w)" stroke="none">',
              f'<rect x="-10" y="{y0}" width="{T + 20}" height="12" fill="{METAL_HI}"/>']
    mid = (y0 + y1) / 2 + 2
    if kind == "mover":
        parts.append(f'<rect x="-10" y="{y1 - 12}" width="{T + 20}" height="14" fill="{METAL_SHADE}"/>')
        if left or right:
            for x in (32, 96):
                parts.append(f'<circle cx="{x}" cy="{mid:g}" r="7" fill="{GOLD}"/><circle cx="{x - 2}" cy="{mid - 2:g}" r="2.5" fill="{CREAM}"/>')
        else:
            # Arrows both ways: it slides to and fro.
            for x, d in ((40, -1), (88, 1)):
                parts.append(f'<path d="M{x - 10 * d} {mid - 11:g} L{x + 10 * d} {mid:g} L{x - 10 * d} {mid + 11:g} Z" fill="{GOLD}" stroke="{PLUM}" stroke-width="3" stroke-linejoin="round"/>')
    else:
        # Hazard stripes along the underside, and a crack: it will not hold for long.
        parts.append(f'<rect x="-10" y="{y1 - 16}" width="{T + 20}" height="18" fill="{GOLD}"/>')
        for x in range(-24, T + 24, 24):
            parts.append(f'<path d="M{x} {y1 + 2} L{x + 12} {y1 - 16} H{x + 24} L{x + 12} {y1 + 2} Z" fill="{PLUM}" opacity="0.85"/>')
        for x in (12, 64, 116):
            parts.append(f'<circle cx="{x}" cy="{mid - 6:g}" r="3" fill="{METAL_SHADE}"/>')
        if not left and not right:
            parts.append(f'<path d="M58 {y0} L66 24 L58 34 L68 {y1 - 16}" fill="none" stroke="{PLUM}" stroke-width="3" stroke-linejoin="round"/>')
    parts.append("</g>")
    if left and right:
        parts.append(f'<path d="{shape}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>')
    elif left:
        parts.append(f'<path d="M{T + O} {y0} H{lx + r} Q{lx} {y0} {lx} {(y0 + y1) / 2:g} Q{lx} {y1} {lx + r} {y1} H{T + O}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>')
    elif right:
        parts.append(f'<path d="M{-O} {y0} H{rx - r} Q{rx} {y0} {rx} {(y0 + y1) / 2:g} Q{rx} {y1} {rx - r} {y1} H{-O}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>')
    else:
        parts.append(f'<path d="M{-O} {y0} H{T + O} M{-O} {y1} H{T + O}" fill="none" stroke="{PLUM}" stroke-width="{O}"/>')
    parts.append(f'<path d="M{n(lx + 12 if left else 0)} {y0 + 6} H{n(rx - 30 if right else T)}" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" opacity="0.8" fill="none"/>')
    return "  " + "\n  ".join(parts)


def crumble() -> str:
    """Crumbly floor: a slab of the Moon's crust, paler than the ground and cracked right through, its underside
    outlined (there may be a hidden place below). Repeats left and right."""
    parts = [f'<rect x="{-O}" y="2.5" width="{T + 2 * O}" height="{T - 8}" fill="{RIM}" stroke="none"/>',
             f'<path d="{crust_path(False, False)}" fill="{DUST}" stroke="none"/>']
    for x, y, rr in ((26, 70, 6), (94, 92, 5), (60, 104, 4)):
        parts.append(f'<ellipse cx="{x}" cy="{y}" rx="{rr}" ry="{n(rr * 0.6)}" fill="{LAVENDER}" stroke="none"/>')
    # Cracks right through, top to bottom, and a few chips.
    parts.append(f'<g fill="none" stroke="{PLUM}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">'
                 f'<path d="M30 2.5 L38 26 L28 48 L40 74 L32 {T - 6}"/><path d="M38 26 L56 34"/>'
                 f'<path d="M92 2.5 L84 30 L98 54 L88 84 L96 {T - 6}"/><path d="M98 54 L114 62"/><path d="M28 48 L12 58"/></g>')
    parts.append(f'<path d="M{-O} 2.5 H{T + O} M{-O} {T - 5.5} H{T + O}" fill="none" stroke="{PLUM}" stroke-width="{O}"/>')
    parts.append(f'<path d="M50 9 H70" stroke="{WHITE}" stroke-width="3" stroke-linecap="round" opacity="0.8"/>')
    return "  " + "\n  ".join(parts)


def cracked_rock() -> str:
    """A cracked rock filling its tile: a boulder of the Moon's darker purple, a big crack across it."""
    d = "M18 10 H104 Q120 10 121 28 L123 96 Q123 120 100 121 H26 Q6 120 6 98 L8 30 Q8 10 18 10 Z"
    parts = [f'<clipPath id="r"><path d="{d}"/></clipPath>', f'<path d="{d}" fill="{MID}" stroke="none"/>',
             '<g clip-path="url(#r)" stroke="none">',
             f'<path d="M0 0 H130 V30 Q70 20 0 40 Z" fill="{LAVENDER}"/>',
             f'<path d="M96 0 Q130 60 104 130 H130 V0 Z" fill="{PURPLE}" opacity="0.7"/>',
             f'<ellipse cx="36" cy="88" rx="10" ry="6" fill="{PURPLE}"/><ellipse cx="80" cy="102" rx="7" ry="4" fill="{PURPLE}"/></g>',
             f'<g fill="none" stroke="{PLUM}" stroke-linejoin="round" stroke-linecap="round">'
             f'<path d="M8 58 L34 52 L48 66 L70 46 L86 62 L122 54" stroke-width="5"/>'
             f'<path d="M48 66 L44 90" stroke-width="3.5"/><path d="M70 46 L74 24" stroke-width="3.5"/></g>',
             f'<path d="{d}" fill="none" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>',
             f'<path d="M20 26 Q22 18 32 17" fill="none" stroke="{WHITE}" stroke-width="4" stroke-linecap="round" opacity="0.9"/>']
    return "  " + "\n  ".join(parts)


TILES = {
    "moon-ground-top": (lambda: ground(True, False, False), "ground, top (crust); repeats left and right"),
    "moon-ground-top-left": (lambda: ground(True, True, False), "ground, top at the left end"),
    "moon-ground-top-right": (lambda: ground(True, False, True), "ground, top at the right end"),
    "moon-ground-top-2": (lambda: ground(True, False, False, 2), "ground, top (crust), second variant to mix in"),
    "moon-ground-fill": (lambda: ground(False, False, False), "ground, inside; repeats every way"),
    "moon-ground-fill-2": (lambda: ground(False, False, False, 2), "ground, inside, second variant to mix in"),
    "moon-ground-fill-left": (lambda: ground(False, True, False), "ground, inside at a left edge (a crater's far wall)"),
    "moon-ground-fill-right": (lambda: ground(False, False, True), "ground, inside at a right edge (a crater's near wall)"),
    "moon-platform-left": (lambda: platform(True, False), "floating walkway, left end (jump up through it)"),
    "moon-platform-mid": (lambda: platform(False, False), "floating walkway, middle; repeats left and right"),
    "moon-platform-right": (lambda: platform(False, True), "floating walkway, right end"),
    "moon-mover-left": (lambda: walkway(True, False, "mover"), "moving walkway, left end, with its jet (PG2B)"),
    "moon-mover-mid": (lambda: walkway(False, False, "mover"), "moving walkway, middle, arrows both ways (PG2B)"),
    "moon-mover-right": (lambda: walkway(False, True, "mover"), "moving walkway, right end, with its jet (PG2B)"),
    "moon-faller-left": (lambda: walkway(True, False, "faller"), "falling walkway, left end, hazard stripes (PG2B)"),
    "moon-faller-mid": (lambda: walkway(False, False, "faller"), "falling walkway, middle, cracked (PG2B)"),
    "moon-faller-right": (lambda: walkway(False, True, "faller"), "falling walkway, right end (PG2B)"),
    "moon-crumble": (crumble, "crumbly floor: cracked crust a zoom down breaks; repeats left and right (PG2B)"),
    "moon-rock-cracked": (cracked_rock, "cracked rock a zoom down or a spin breaks (PG2B)"),
}


# ----------------------------------------------------------------------------------------------------------- props

def gate(field: float, phase: float, lit: float) -> str:
    """The question gate, 128 x 512 (one tile wide, four tall): two emitters on a frame, a force field between.
    `field` 0..1 is how much of the field is up (it sinks into the base as it opens); `lit` 0..1 the lights."""
    W, H = 128, 512
    top, base = 64, 450
    parts = [f'<g stroke="{PLUM}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">']
    for x in (18, 110):  # the frame's two rods
        parts.append(f'<path d="M{x} {top} V{base}" fill="none" stroke-width="16"/><path d="M{x} {top} V{base}" fill="none" stroke="{METAL}" stroke-width="6"/>')
    if field > 0:
        fy = base - (base - top) * field
        parts.append(f'<rect x="26" y="{n(fy)}" width="76" height="{n(base - fy)}" fill="{SHIELD}" opacity="{n(0.4 * min(1, field * 1.5))}" stroke="none"/>')
        parts.append(f'<clipPath id="field"><rect x="26" y="{n(fy)}" width="76" height="{n(base - fy)}"/></clipPath><g clip-path="url(#field)" stroke="none">')
        for i in range(7):
            y = top + 30 + i * 56 + 14 * math.sin(phase + i)
            parts.append(f'<path d="M26 {n(y)} Q45 {n(y - 10)} 64 {n(y)} T102 {n(y)}" fill="none" stroke="{FROST}" stroke-width="4" opacity="0.85"/>')
        for i, (x, y0) in enumerate(((44, 380), (82, 250), (56, 150), (78, 420))):
            y = top + (y0 - top - phase * 30) % (base - top)
            parts.append(sparkle(x, y, 9 if i % 2 else 7, WHITE, 0.9))
        parts.append("</g>")
        parts.append(f'<path d="M26 {n(fy)} V{base} M102 {n(fy)} V{base}" fill="none" stroke="{SHIELD}" stroke-width="5" opacity="0.95"/>')
    light = SHIELD if lit > 0.5 else METAL_SHADE
    for y, flip in ((base, 1), (top, -1)):
        # An emitter: a rounded metal block, its light strip facing the field.
        y0 = y if flip == 1 else y - 54
        parts.append(f'<rect x="6" y="{y0}" width="116" height="54" rx="16" fill="{METAL}"/>')
        parts.append(f'<rect x="12" y="{y0 + (34 if flip == 1 else 6)}" width="104" height="12" rx="6" fill="{METAL_SHADE}" stroke="none"/>')
        parts.append(f'<rect x="24" y="{y0 + (6 if flip == 1 else 36)}" width="80" height="12" rx="6" fill="{light}" stroke-width="3"/>')
        parts.append(f'<path d="M18 {y0 + 20} Q18 {y0 + 12} 26 {y0 + 11}" fill="none" stroke="{WHITE}" stroke-width="3.5" opacity="0.9"/>')
    parts.append("</g>")
    return svg(W, H, "", "  " + "\n  ".join(parts))


def beacon(glow: float | None) -> str:
    """The checkpoint beacon, 128 x 256: off (glow None) or on, its lamp glowing at radius `glow`."""
    parts = [f'<g stroke="{PLUM}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">']
    if glow is not None:
        parts.append(f'<circle cx="64" cy="78" r="{n(glow)}" fill="{GLOW}" opacity="{n(0.18 + (glow - 40) / 60)}" stroke="none"/>')
    parts.append('<path d="M64 108 V222" fill="none" stroke-width="20"/><path d="M64 108 V222" fill="none" stroke="#A7B0C8" stroke-width="10"/>')
    parts.append(f'<rect x="56" y="150" width="16" height="12" rx="4" fill="{TEAL}" stroke-width="3"/>')
    parts.append(f'<path d="M26 250 Q30 218 52 216 H76 Q98 218 102 250 Z" fill="{METAL}"/>')
    parts.append(f'<path d="M34 244 H94" stroke="{METAL_SHADE}" stroke-width="6" fill="none"/>')
    parts.append(f'<path d="M40 112 H88 Q92 112 90 104 L84 94 H44 L38 104 Q36 112 40 112 Z" fill="{METAL}"/>')
    if glow is None:
        parts.append(f'<circle cx="64" cy="74" r="26" fill="{GLASS}" fill-opacity="0.6" stroke="none"/><circle cx="64" cy="78" r="13" fill="{CRATER}" stroke-width="3"/>')
    else:
        parts.append(f'<circle cx="64" cy="74" r="26" fill="{GLOW}" stroke="none"/><circle cx="64" cy="78" r="13" fill="{CREAM}" stroke-width="3"/>')
    parts.append(f'<path d="M48 64 Q52 54 62 52" fill="none" stroke="{WHITE}" stroke-width="4.5" opacity="0.9"/>')
    parts.append('<circle cx="64" cy="74" r="26" fill="none"/>')
    parts.append(f'<path d="M64 48 V40" fill="none" stroke-width="5"/><circle cx="64" cy="36" r="6" fill="{GOLD if glow is not None else METAL}" stroke-width="4"/>')
    parts.append("</g>")
    return svg(128, 256, "", "  " + "\n  ".join(parts))


def crystal(dy: float, glint: float) -> str:
    """The star crystal, 128 x 128: a five-point gem that bobs (dy) and catches the light (glint 0..1)."""
    cy = 66 + dy
    d = star_path(64, cy, 50, 25)
    parts = [f'<clipPath id="c"><path d="{d}"/></clipPath>',
             f'<g stroke="{PLUM}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">',
             f'<path d="{d}" fill="{BUBBLE}" stroke="none"/>',
             f'<g clip-path="url(#c)" stroke="none"><path d="M64 {n(cy)} L130 {n(cy - 10)} L130 140 L40 140 Z" fill="{SHIELD}"/>'
             f'<path d="M64 {n(cy)} L64 {n(cy - 60)} L0 {n(cy - 60)} L0 {n(cy - 6)} Z" fill="{FROST}"/></g>']
    for i in range(5):
        a = math.radians(-90 + i * 72)
        parts.append(f'<path d="M64 {n(cy)} L{n(64 + 50 * math.cos(a))} {n(cy + 50 * math.sin(a))}" fill="none" stroke-width="3" opacity="0.55"/>')
    parts.append(f'<path d="{d}" fill="none"/>')
    parts.append(f'<path d="M44 {n(cy - 14)} L54 {n(cy - 28)}" fill="none" stroke="{WHITE}" stroke-width="4.5" opacity="0.95"/>')
    parts.append("</g>")
    if glint > 0:
        parts.append(sparkle(92, cy - 30, 6 + 10 * glint, WHITE, 0.6 + 0.4 * glint))
    return svg(128, 128, "", "  " + "\n  ".join(parts))


def crystal_sparkle(frame: int) -> str:
    """Collecting a crystal, 256 x 256, centred: STYLE.md §8's pop in cyan and gold, six frames."""
    scale = [0.25, 0.65, 1.0, 1.1, 1.18, 1.25][frame]
    fade = [1, 1, 1, 0.8, 0.5, 0.2][frame]
    puff = [0.6, 1, 0.8, 0.4, 0, 0][frame]
    stars = [((0, -62), -8, BUBBLE, 1), ((58, -20), 12, GOLD, 0.8), ((38, 50), -14, FROST, 0.9),
             ((-42, 46), 10, GOLD, 0.85), ((-60, -14), -18, BUBBLE, 0.75)]
    parts = [f'<g transform="translate(128 128)" opacity="{n(fade)}">']
    if puff:
        parts.append(f'<circle r="{n(30 * puff)}" fill="{CREAM}" stroke="{PLUM}" stroke-width="4"/>')
    parts.append(f'<g stroke="{PLUM}" stroke-width="4" stroke-linejoin="round">')
    for (x, y), rot, fill, s in stars:
        parts.append(f'<path d="{star_path(0, 0, 20, 9)}" fill="{fill}" transform="translate({n(x * scale)} {n(y * scale)}) rotate({rot}) scale({n(s * min(1, scale))})"/>')
    parts.append("</g>")
    parts.append(f'<circle cx="{n(30 * scale)}" cy="{n(-52 * scale)}" r="5" fill="{CREAM}"/><circle cx="{n(-34 * scale)}" cy="{n(-44 * scale)}" r="4" fill="{CREAM}"/>')
    parts.append("</g>")
    return svg(256, 256, "", "  " + "\n  ".join(parts))


def airlock(open_: bool) -> str:
    """The level's end, 384 x 384: the colony's airlock, a white dome with a round-topped door (closed or open)."""
    parts = [f'<clipPath id="dome"><path d="M24 378 V250 Q24 92 192 92 Q360 92 360 250 V378 Z"/></clipPath>',
             f'<g stroke="{PLUM}" stroke-width="9" stroke-linejoin="round" stroke-linecap="round">',
             # the antenna and its gold light, as on the colony
             '<path d="M300 130 V54" fill="none" stroke-width="9"/>',
             f'<circle cx="300" cy="46" r="14" fill="{GOLD}" stroke-width="6"/><circle cx="296" cy="42" r="4" fill="{WHITE}" stroke="none"/>',
             f'<path d="M24 378 V250 Q24 92 192 92 Q360 92 360 250 V378 Z" fill="{SUIT}" stroke="none"/>',
             f'<g clip-path="url(#dome)" stroke="none"><path d="M330 100 Q372 220 340 390 H400 V80 Z" fill="{SUIT_SHADE}"/>'
             f'<rect x="0" y="352" width="400" height="30" fill="{METAL}"/></g>',
             f'<path d="M24 352 H360" fill="none" stroke-width="5"/>']
    for x in (78, 306):  # portholes
        parts.append(f'<circle cx="{x}" cy="220" r="24" fill="{GLASS}" stroke-width="6"/><path d="M{x - 12} 212 Q{x - 8} 202 {x + 1} 200" fill="none" stroke="{WHITE}" stroke-width="4"/>')
    door = "M122 352 V214 Q122 150 192 150 Q262 150 262 214 V352 Z"
    parts.append(f'<path d="{door}" fill="{METAL_SHADE}" stroke-width="7"/>')
    if open_:
        parts.append(f'<path d="M136 352 V218 Q136 166 192 166 Q248 166 248 218 V352 Z" fill="{GLOW}" stroke-width="5"/>')
        parts.append(f'<path d="M150 352 V230 Q150 186 192 184" fill="none" stroke="{CREAM}" stroke-width="10" opacity="0.9"/>')
        parts.append(f'<path d="M136 182 Q192 140 248 182" fill="none" stroke="{METAL}" stroke-width="12"/>')
    else:
        parts.append(f'<path d="M136 352 V218 Q136 166 192 166 Q248 166 248 218 V352 Z" fill="{METAL}" stroke-width="5"/>')
        parts.append(f'<path d="M192 168 V350" fill="none" stroke-width="5"/>')
        parts.append(f'<rect x="150" y="250" width="84" height="16" rx="8" fill="{SHIELD}" stroke-width="4"/>')
        parts.append(f'<path d="M150 230 Q150 186 180 176" fill="none" stroke="{WHITE}" stroke-width="5" opacity="0.8"/>')
    parts.append(f'<circle cx="192" cy="126" r="11" fill="{GLOW if open_ else METAL}" stroke-width="5"/>')
    parts.append('<path d="M24 378 V250 Q24 92 192 92 Q360 92 360 250 V378" fill="none"/>')
    parts.append(f'<path d="M52 200 Q60 130 120 106" fill="none" stroke="{WHITE}" stroke-width="9" opacity="0.9"/>')
    parts.append("</g>")
    return svg(384, 384, "", "  " + "\n  ".join(parts))


def bounce_pad(frame: int) -> str:
    """The bounce pad, 128 x 128 (one tile): a spring on a metal base under a gold cushion with an arrow up. Frames: at
    rest, squashed, sprung."""
    top = (58, 80, 24)[frame]
    parts = [f'<g stroke="{PLUM}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">']
    if frame == 2:
        for x in (22, 106):
            parts.append(f'<path d="M{x} {top + 30} V{top + 58}" fill="none" stroke="{WHITE}" stroke-width="4" opacity="0.8"/>')
    # The spring: a zigzag from the base up to the cushion.
    y0, y1 = 106, top + 20
    pts = [(64, y0)]
    for i in range(1, 8):
        pts.append((40 if i % 2 else 88, y0 - (y0 - y1) * i / 8))
    pts.append((64, y1))
    zig = "M" + " L".join(f"{n(x)} {n(y)}" for x, y in pts)
    parts.append(f'<path d="{zig}" fill="none" stroke-width="14"/><path d="{zig}" fill="none" stroke="{METAL_HI}" stroke-width="6"/>')
    parts.append(f'<rect x="14" y="104" width="100" height="20" rx="8" fill="{METAL}"/>')
    parts.append(f'<rect x="20" y="114" width="88" height="6" rx="3" fill="{METAL_SHADE}" stroke="none"/>')
    parts.append(f'<rect x="8" y="{top}" width="112" height="26" rx="13" fill="{GOLD}"/>')
    parts.append(f'<rect x="14" y="{top + 16}" width="100" height="6" rx="3" fill="#E0A82E" stroke="none"/>')
    parts.append(f'<path d="M52 {top + 18} L64 {top + 6} L76 {top + 18}" fill="none" stroke="{CREAM}" stroke-width="5"/>')
    parts.append(f'<path d="M18 {top + 8} Q20 {top + 4} 28 {top + 4}" fill="none" stroke="{WHITE}" stroke-width="3.5" opacity="0.9"/>')
    parts.append("</g>")
    return svg(128, 128, "", "  " + "\n  ".join(parts))


def low_gravity(frame: int) -> str:
    """Low gravity, 128 x 128, drawn over each of its cells: a faint violet haze with bubbles rising (four frames, each
    a quarter tile higher; a bubble leaving the top comes in at the bottom, so the cells repeat every way)."""
    parts = [f'<rect width="128" height="128" fill="{NEBULA}" opacity="0.3"/>']
    for x, y, r in ((24, 100, 8), (78, 40, 6), (104, 116, 5), (50, 70, 4), (100, 70, 3.5), (16, 30, 4.5)):
        yy = (y - frame * 32) % 128
        for shift in (0, 128, -128):
            cy = yy + shift
            if -12 < cy < 140:
                parts.append(f'<circle cx="{x}" cy="{n(cy)}" r="{r}" fill="{FROST}" opacity="0.55" stroke="{SHIELD}" stroke-width="1.5"/>')
                parts.append(f'<circle cx="{n(x - r * 0.35)}" cy="{n(cy - r * 0.35)}" r="{n(r * 0.3)}" fill="{WHITE}" opacity="0.9"/>')
    return svg(128, 128, "", "  " + "\n  ".join(parts))


def oxygen_bubble(frame: int) -> str:
    """The oxygen bubble, 128 x 128: a floating bubble with a heart inside (it gives one back). Four frames: it wobbles."""
    sx, sy = ((1, 1), (1.05, 0.95), (1, 1), (0.95, 1.05))[frame]
    rx, ry = 46 * sx, 46 * sy
    heart = "M64 82 C40 66 42 46 56 46 C60 46 63 49 64 53 C65 49 68 46 72 46 C86 46 88 66 64 82 Z"
    parts = [f'<ellipse cx="64" cy="64" rx="{n(rx)}" ry="{n(ry)}" fill="{GLASS}" fill-opacity="0.55" stroke="{PLUM}" stroke-width="5"/>',
             f'<ellipse cx="64" cy="64" rx="{n(rx - 8)}" ry="{n(ry - 8)}" fill="none" stroke="{BUBBLE}" stroke-width="5" opacity="0.8"/>',
             f'<path d="{heart}" fill="{HEART}" stroke="{PLUM}" stroke-width="4" stroke-linejoin="round"/>',
             f'<path d="M54 52 Q55 49 58 49" fill="none" stroke="{WHITE}" stroke-width="3" stroke-linecap="round"/>',
             f'<path d="M{n(64 - rx * 0.62)} {n(64 - ry * 0.18)} Q{n(64 - rx * 0.6)} {n(64 - ry * 0.62)} {n(64 - rx * 0.16)} {n(64 - ry * 0.7)}" '
             f'fill="none" stroke="{WHITE}" stroke-width="5" stroke-linecap="round" opacity="0.95"/>',
             f'<circle cx="{n(64 + rx * 0.55)}" cy="{n(64 + ry * 0.5)}" r="4" fill="{WHITE}" opacity="0.8"/>']
    return svg(128, 128, "", "  " + "\n  ".join(parts))


def bubble_pop(frame: int) -> str:
    """An oxygen bubble popping, 256 x 256, centred: droplets fly out and the heart floats up. Five frames."""
    spread = (0.35, 0.65, 0.9, 1.05, 1.15)[frame]
    fade = (1, 1, 0.85, 0.55, 0.25)[frame]
    rise = (0, 10, 24, 40, 56)[frame]
    parts = [f'<g transform="translate(128 128)" opacity="{n(fade)}">']
    if frame < 2:
        parts.append(f'<circle r="{n(52 * (1 + frame * 0.2))}" fill="none" stroke="{BUBBLE}" stroke-width="{6 - 2 * frame}"/>')
    for i in range(8):
        a = math.radians(i * 45 + 20)
        x, y = 80 * spread * math.cos(a), 80 * spread * math.sin(a)
        parts.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="{7 if i % 2 else 5}" fill="{BUBBLE}" stroke="{PLUM}" stroke-width="3"/>')
    heart = "M0 18 C-24 2 -22 -18 -8 -18 C-4 -18 -1 -15 0 -11 C1 -15 4 -18 8 -18 C22 -18 24 2 0 18 Z"
    parts.append(f'<path d="{heart}" fill="{HEART}" stroke="{PLUM}" stroke-width="4" stroke-linejoin="round" transform="translate(0 {-rise}) scale({n(1 + frame * 0.08)})"/>')
    parts.append("</g>")
    return svg(256, 256, "", "  " + "\n  ".join(parts))


def rubble(frame: int) -> str:
    """Ground breaking (crumbly floor or a cracked rock), 256 x 256, centred: chunks fly out and fall, in a dust puff.
    Five frames."""
    t = frame / 4
    parts = [f'<g transform="translate(128 128)">']
    puff = (0.7, 1, 1.15, 1.25, 1.3)[frame]
    parts.append(f'<ellipse cx="0" cy="10" rx="{n(70 * puff)}" ry="{n(40 * puff)}" fill="{DUST}" opacity="{n(0.75 * (1 - t))}" stroke="none"/>')
    chunks = ((-50, -40, 16, -20), (40, -50, 13, 30), (-20, -64, 10, 10), (62, -10, 11, -40), (-66, 0, 12, 50), (14, -30, 9, 70))
    for i, (dx, dy, size, turn) in enumerate(chunks):
        x = dx * (0.4 + t)
        y = dy * (0.4 + t) + 120 * t * t
        fill = MID if i % 2 else LAVENDER
        s_ = size * (1 - 0.25 * t)
        parts.append(f'<path d="M{n(-s_)} {n(-s_ * 0.6)} L{n(s_ * 0.4)} {n(-s_)} L{n(s_)} {n(s_ * 0.2)} L{n(-s_ * 0.2)} {n(s_)} Z" '
                     f'fill="{fill}" stroke="{PLUM}" stroke-width="4" stroke-linejoin="round" '
                     f'transform="translate({n(x)} {n(y)}) rotate({turn * frame})" opacity="{n(1 - 0.6 * t * t)}"/>')
    parts.append("</g>")
    return svg(256, 256, "", "  " + "\n  ".join(parts))


def with_comment(text: str, comment: str) -> str:
    return text.replace("<!--  Made", f"<!-- {comment} Made", 1)


def everything() -> dict[str, str]:
    files: dict[str, str] = {
        "moon-sky": sky(),
        "moon-hills": hills(),
        "moon-near": near_layer(),
    }
    for name, (draw, what) in TILES.items():
        files[name] = svg(T, T, f"Moon tile, {what}. 128 x 128 (64 on screen). Anchor top-left.", draw())
    for i in range(4):
        files[f"gate-closed-{i + 1:02d}"] = with_comment(gate(1, i * math.pi / 2, 1), f"Question gate, closed, frame {i + 1:02d} of 4: the field shimmers. Anchor bottom-centre.")
    for i, f in enumerate((0.75, 0.5, 0.25, 0.06)):
        files[f"gate-opening-{i + 1:02d}"] = with_comment(gate(f, i, 1 if i < 2 else 0), f"Question gate, opening, frame {i + 1:02d} of 4: the field sinks into its base. Anchor bottom-centre.")
    files["gate-open"] = with_comment(gate(0, 0, 0), "Question gate, open: the field is down, the lights off. Anchor bottom-centre.")
    files["beacon-off"] = with_comment(beacon(None), "Beacon (checkpoint), off. Anchor bottom-centre.")
    for i, g in enumerate((42, 48, 54, 48)):
        files[f"beacon-on-{i + 1:02d}"] = with_comment(beacon(g), f"Beacon (checkpoint), on, frame {i + 1:02d} of 4: the lamp's glow breathes. Anchor bottom-centre.")
    for i, (dy, glint) in enumerate(((0, 0), (-4, 0.4), (-6, 1), (-3, 0.3))):
        files[f"star-crystal-{i + 1:02d}"] = with_comment(crystal(dy, glint), f"Star crystal, frame {i + 1:02d} of 4: it bobs and glints. Anchor centre.")
    for i in range(6):
        files[f"fx-crystal-collect-{i + 1:02d}"] = with_comment(crystal_sparkle(i), f"Star crystal collected, frame {i + 1:02d} of 6 (STYLE.md §8's pop). Anchor centre.")
    files["airlock-closed"] = with_comment(airlock(False), "Level end: the colony's airlock, closed. Anchor bottom-centre.")
    files["airlock-open"] = with_comment(airlock(True), "Level end: the colony's airlock, open and lit. Anchor bottom-centre.")
    for i, what in enumerate(("at rest", "squashed", "sprung")):
        files[f"bounce-pad-{i + 1:02d}"] = with_comment(bounce_pad(i), f"Bounce pad (PG2B), frame {i + 1:02d} of 3: {what}. Anchor bottom-centre.")
    for i in range(4):
        files[f"low-gravity-{i + 1:02d}"] = with_comment(low_gravity(i), f"Low gravity (PG2B), frame {i + 1:02d} of 4: the haze's bubbles rise. One tile, anchor top-left.")
        files[f"oxygen-bubble-{i + 1:02d}"] = with_comment(oxygen_bubble(i), f"Oxygen bubble (PG2B), frame {i + 1:02d} of 4: it wobbles. Anchor centre.")
    for i in range(5):
        files[f"fx-bubble-pop-{i + 1:02d}"] = with_comment(bubble_pop(i), f"Oxygen bubble popping (PG2B), frame {i + 1:02d} of 5. Anchor centre.")
        files[f"fx-rubble-{i + 1:02d}"] = with_comment(rubble(i), f"Ground breaking (PG2B), frame {i + 1:02d} of 5. Anchor centre.")
    return files


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    DIR.mkdir(parents=True, exist_ok=True)
    stale = 0
    files = everything()
    for name, text in files.items():
        out = DIR / f"{name}.svg"
        if args.check:
            if not out.exists() or out.read_text() != text:
                print(f"stale {out.relative_to(ROOT)}")
                stale += 1
        else:
            out.write_text(text)
    if args.check:
        return 1 if stale else 0
    print(f"wrote {len(files)} files")
    return 0


if __name__ == "__main__":
    sys.exit(main())
