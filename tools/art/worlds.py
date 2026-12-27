#!/usr/bin/env python3
"""Colony Run's Worlds 2 and 3 (PG6, PG7; docs/plan/scope-platform-game.md §4): the ice moon and Mars, drawn in the
house style (art/STYLE.md) and written to art/svg/worlds/, one SVG per frame. The owner chose the places and their
new pieces on 2026-12-27 (PD30): the ice moon's slippery ice and icicles, Mars's lava geysers.

Each world has its own three parallax layers and its own ground: the ground's tiles, crumbly floor, cracked rock and
tunnel are the Moon's drawings (moon_world.py, power_ups.py) in the world's own colours, so the pieces read the same in
every world. The colony's metal (walkways, moving and falling walkways, the ceiling rail) and the props (gates,
beacons, crystals, the airlock) are shared, drawn once for the Moon.

    python3 tools/art/worlds.py           # writes art/svg/worlds/{ice,mars}-*.svg and the new pieces
    python3 tools/art/worlds.py --check   # exit 1 if any written file differs from what the script makes
"""

from __future__ import annotations

import argparse
import math
import random
import sys
from contextlib import contextmanager

import moon_world as mw
from moon_world import CREAM, DIR, GLOW, PLUM, ROOT, WHITE, n, poly, ridge, sparkle, svg, wrapped

T, O = mw.T, mw.O

# The colours each world paints the Moon's drawings with: the ground (LAVENDER the inside, RIM the crust, DUST its
# specks, MID and PURPLE the shades), the hills (CRATER the far ridge) and the sky (DEEP, NIGHT, NEBULA).
PALETTES: dict[str, dict[str, str]] = {
    "ice": {
        "LAVENDER": "#A9D8F2", "RIM": "#EAF7FF", "DUST": "#FFFFFF", "MID": "#86BEE0", "PURPLE": "#5E93C2",
        "CRATER": "#3F6C9E", "DEEP": "#0E2140", "NIGHT": "#1B3964", "NEBULA": "#3F86B8",
    },
    "mars": {
        "LAVENDER": "#D97B4E", "RIM": "#F2A673", "DUST": "#FFD3A6", "MID": "#C2623C", "PURPLE": "#9A452B",
        "CRATER": "#6E2E24", "DEEP": "#2A1230", "NIGHT": "#4C1F3B", "NEBULA": "#A64B5E",
    },
}
NAMES = {"ice": "Ice moon", "mars": "Mars"}
ICE_GLASS, ICE_HI, ICE_DEEP = "#CFF2FF", "#F4FDFF", "#7FC6EA"
LAVA, LAVA_HI, LAVA_DEEP, SMOKE = "#FF7A2E", "#FFD15C", "#C9361E", "#E8C9B8"


@contextmanager
def painted(world: str):
    """The Moon's drawing functions, for a while, in `world`'s colours."""
    saved = {k: getattr(mw, k) for k in PALETTES[world]}
    for k, v in PALETTES[world].items():
        setattr(mw, k, v)
    try:
        yield PALETTES[world]
    finally:
        for k, v in saved.items():
            setattr(mw, k, v)


# ---------------------------------------------------------------------------------------------------------- layers

def sky(world: str) -> str:
    """The far layer: stars over the world's sky, and what hangs in it (a ringed planet over the ice moon; a small
    sun and two little moons over Mars)."""
    p = PALETTES[world]
    W, H = 3840, 2112
    rnd = random.Random(11 if world == "ice" else 21)
    out = [f'<rect width="{W}" height="{H}" fill="{p["DEEP"]}"/>']
    for _ in range(5):
        x, y, rx, ry = rnd.uniform(0, W), rnd.uniform(300, 1300), rnd.uniform(260, 480), rnd.uniform(70, 130)
        for xx in wrapped(x, W, rx):
            out.append(f'<ellipse cx="{n(xx)}" cy="{n(y)}" rx="{n(rx)}" ry="{n(ry)}" fill="{p["NEBULA"]}" opacity="0.14"/>')
    band = ridge(W, 1500, [(70, 2, 1.4), (35, 5, 0.3)])
    out.append(f'<path d="M{poly(band)} L{W} {H} L0 {H} Z" fill="{p["NIGHT"]}"/>')
    for _ in range(170):
        x, y, r = rnd.uniform(0, W), rnd.uniform(20, 1700), rnd.choice([2.5, 3, 3.5, 4.5])
        for xx in wrapped(x, W, 6):
            out.append(f'<circle cx="{n(xx)}" cy="{n(y)}" r="{r}" fill="{CREAM}" opacity="{n(rnd.uniform(0.45, 0.95))}"/>')
    for _ in range(22):
        x, y, r = rnd.uniform(0, W), rnd.uniform(40, 1500), rnd.uniform(10, 22)
        for xx in wrapped(x, W, r):
            out.append(sparkle(xx, y, r, rnd.choice([CREAM, ICE_GLASS if world == "ice" else GLOW]), 0.95))
    if world == "ice":
        # A big ringed planet, low on the left, the ring tilted across it (its back half behind the planet).
        cx, cy, r = 900, 640, 230
        out.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{r * 1.9:g}" ry="{r * 0.42:g}" fill="none" stroke="{ICE_DEEP}" stroke-width="34" '
                   f'transform="rotate(-14 {cx} {cy})" opacity="0.8"/>')
        out.append(f'<clipPath id="giant"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>')
        out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#E6B98A"/>')
        out.append(f'<g clip-path="url(#giant)" stroke="none">'
                   + "".join(f'<rect x="{cx - r}" y="{cy - r + k * 70}" width="{2 * r}" height="34" fill="#C98F62" opacity="0.6"/>' for k in range(7))
                   + f'<circle cx="{cx + 90}" cy="{cy + 90}" r="{r + 20}" fill="none" stroke="{PLUM}" stroke-width="140" opacity="0.18"/></g>')
        out.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{PLUM}" stroke-width="10"/>')
        # The ring's front half, over the planet.
        out.append(f'<path d="M{cx - r * 1.84:g} {cy + 46} Q{cx} {cy + r * 0.62:g} {cx + r * 1.84:g} {cy - 46}" fill="none" stroke="{ICE_GLASS}" '
                   f'stroke-width="30" stroke-linecap="round" transform="rotate(-14 {cx} {cy})"/>')
        out.append(f'<path d="M{cx - 150} {cy - 120} Q{cx - 110} {cy - 180} {cx - 40} {cy - 200}" fill="none" stroke="{WHITE}" stroke-width="12" stroke-linecap="round" opacity="0.85"/>')
    else:
        # A small far sun, and two little moons.
        sx, sy = 3000, 420
        out.append(f'<circle cx="{sx}" cy="{sy}" r="150" fill="{GLOW}" opacity="0.18"/>')
        out.append(f'<circle cx="{sx}" cy="{sy}" r="80" fill="{GLOW}" stroke="{PLUM}" stroke-width="8"/>')
        out.append(f'<path d="M{sx - 46} {sy - 30} Q{sx - 34} {sy - 58} {sx - 4} {sy - 64}" fill="none" stroke="{WHITE}" stroke-width="9" stroke-linecap="round"/>')
        for mx, my, mr in ((1100, 380, 54), (1420, 640, 32)):
            out.append(f'<circle cx="{mx}" cy="{my}" r="{mr}" fill="#B49A8A" stroke="{PLUM}" stroke-width="7"/>')
            out.append(f'<ellipse cx="{mx + mr * 0.25:g}" cy="{my + mr * 0.2:g}" rx="{mr * 0.3:g}" ry="{mr * 0.2:g}" fill="#8E7466" stroke="none"/>')
            out.append(f'<path d="M{mx - mr * 0.6:g} {my - mr * 0.3:g} Q{mx - mr * 0.45:g} {my - mr * 0.7:g} {mx - mr * 0.05:g} {my - mr * 0.75:g}" fill="none" stroke="{WHITE}" stroke-width="5" stroke-linecap="round" opacity="0.8"/>')
    return svg(W, H, f"{NAMES[world]}, far layer: the starry sky; opaque; repeats across its width. Anchor top-left.", "  " + "\n  ".join(out))


def peaks(width: int, base: float, height: float, count: int) -> list[tuple[float, float]]:
    """A jagged skyline of ice peaks that repeats over `width`: a valley, then a peak, `count` times."""
    step = width / count
    pts: list[tuple[float, float]] = []
    for i in range(count):
        pts.append((i * step, base - height * 0.2))
        pts.append((i * step + step * 0.5, base - height * (0.55 + 0.45 * ((math.sin(i * 1.7) + 1) / 2))))
    pts.append((width, base - height * 0.2))
    return pts


def mesas(width: int, base: float, height: float, count: int) -> list[tuple[float, float]]:
    """Flat-topped red mesas that repeat over `width`."""
    pts: list[tuple[float, float]] = [(0, base)]
    step = width / count
    for i in range(count):
        x = i * step
        h = height * (0.6 + 0.4 * ((math.sin(i * 2.3) + 1) / 2))
        w = step * (0.45 + 0.2 * ((math.cos(i * 1.3) + 1) / 2))
        pts += [(x + step * 0.15, base), (x + step * 0.22, base - h), (x + step * 0.22 + w, base - h), (x + step * 0.3 + w, base)]
    pts.append((width, base))
    return pts


def hills(world: str) -> str:
    p = PALETTES[world]
    W, H = 3840, 1120
    if world == "ice":
        far = peaks(W, 760, 420, 12)
        near = ridge(W, 800, [(70, 3, 1.0), (30, 8, 0.4)])
        out = [f'<path d="M{poly(far)} L{W} {H} L0 {H} Z" fill="{p["CRATER"]}" stroke="{PLUM}" stroke-width="8" stroke-linejoin="round"/>']
        # Snow on the peaks' tips.
        for (x0, y0), (x1, y1), (x2, y2) in zip(far[0::2], far[1::2], far[2::2]):
            out.append(f'<path d="M{n(x1 - (x1 - x0) * 0.28)} {n(y1 + (y0 - y1) * 0.28)} L{n(x1)} {n(y1)} L{n(x1 + (x2 - x1) * 0.28)} {n(y1 + (y2 - y1) * 0.28)} '
                       f'Q{n(x1)} {n(y1 + (y0 - y1) * 0.18)} {n(x1 - (x1 - x0) * 0.28)} {n(y1 + (y0 - y1) * 0.28)} Z" fill="{p["RIM"]}" stroke="none"/>')
    else:
        far = mesas(W, 780, 360, 7)
        near = ridge(W, 820, [(60, 3, 0.2), (26, 9, 1.1)])
        out = [f'<path d="M{poly(far)} L{W} {H} L0 {H} Z" fill="{p["CRATER"]}" stroke="{PLUM}" stroke-width="8" stroke-linejoin="round"/>']
        # Bands across the mesas (only on them).
        out.append(f'<clipPath id="mesas"><path d="M{poly(far)} L{W} {H} L0 {H} Z"/></clipPath>')
        out.append(f'<g clip-path="url(#mesas)">' + "".join(f'<path d="M0 {700 - k * 90} H{W}" stroke="{p["PURPLE"]}" stroke-width="16" opacity="0.35"/>' for k in range(3)) + "</g>")
    for x in (1500, 3300):
        out.append(mw.domes(x, 800 + 70 * math.sin(2 * math.pi * 3 * x / W + 1.0) - 4, 0.8))
    out.append(f'<path d="M{poly(near)} L{W} {H} L0 {H} Z" fill="{p["PURPLE"]}"/>')
    out.append(f'<path d="M{poly(near)}" fill="none" stroke="{PLUM}" stroke-width="8" stroke-linejoin="round"/>')
    what = "jagged ice peaks with snow on top" if world == "ice" else "flat-topped red mesas"
    return svg(W, H, f"{NAMES[world]}, middle layer: {what}, the colony's outposts and the near hills; transparent above; "
               "repeats across its width. Anchor bottom-left.", "  " + "\n  ".join(out))


def ice_spike(x: float, y: float, s: float) -> str:
    return (f'<path d="M{n(x - s * 0.5)} {n(y)} L{n(x - s * 0.1)} {n(y - s * 1.9)} L{n(x + s * 0.2)} {n(y - s * 0.9)} L{n(x + s * 0.45)} {n(y - s * 1.4)} L{n(x + s * 0.6)} {n(y)} Z" '
            f'fill="{ICE_GLASS}" stroke="{PLUM}" stroke-width="8" stroke-linejoin="round"/>'
            f'<path d="M{n(x - s * 0.2)} {n(y - s * 0.3)} L{n(x - s * 0.08)} {n(y - s * 1.4)}" stroke="{WHITE}" stroke-width="6" stroke-linecap="round"/>')


def near_layer(world: str) -> str:
    p = PALETTES[world]
    W, H = 3840, 720
    rnd = random.Random(13 if world == "ice" else 23)
    waves = [(60, 4, 1.0), (26, 9, 0.2)]
    dunes = ridge(W, 330, waves)
    out = [f'<path d="M{poly(dunes)} L{W} {H} L0 {H} Z" fill="{p["MID"]}"/>']
    for _ in range(90):
        x, y = rnd.uniform(0, W), rnd.uniform(440, 700)
        for xx in wrapped(x, W, 6):
            out.append(f'<circle cx="{n(xx)}" cy="{n(y)}" r="{rnd.choice([3, 4, 5])}" fill="{p["DUST"]}" opacity="0.6"/>')
    out.append(f'<path d="M{poly(dunes)}" fill="none" stroke="{PLUM}" stroke-width="10" stroke-linejoin="round"/>')
    for x in (420, 1500, 2350, 3300):
        y = 330 + sum(a * math.sin(2 * math.pi * c * x / W + ph) for a, c, ph in waves) + 18
        if world == "ice":
            out.append(ice_spike(x, y, rnd.uniform(40, 64)))
        else:
            with painted(world):
                out.append(mw.rock(x, y, rnd.uniform(34, 58), rnd))
    what = "snow drifts and ice spikes" if world == "ice" else "red dust and boulders"
    return svg(W, H, f"{NAMES[world]}, near layer: {what} just behind the play; transparent above; repeats across its width. "
               "Anchor bottom-left.", "  " + "\n  ".join(out))


# ----------------------------------------------------------------------------------------------------------- tiles

def tunnel(world: str) -> str:
    """The Moon's tunnel (power_ups.py) in the world's rock."""
    p = PALETTES[world]
    parts = [f'<rect x="{-O}" y="{-O}" width="{T + 2 * O}" height="{T + 2 * O}" fill="{p["LAVENDER"]}" stroke="none"/>',
             f'<ellipse cx="40" cy="30" rx="8" ry="5" fill="{p["MID"]}" opacity="0.7" stroke="none"/>',
             f'<ellipse cx="98" cy="22" rx="6" ry="4" fill="{p["MID"]}" opacity="0.7" stroke="none"/>',
             f'<path d="M{-O} {T + O} V64 Q{T / 2:g} 50 {T + O} 64 V{T + O} Z" fill="{p["PURPLE"]}" stroke="none"/>',
             f'<path d="M{-O} {T + O} V76 Q{T / 2:g} 62 {T + O} 76 V{T + O} Z" fill="{p["CRATER"]}" stroke="none"/>',
             f'<path d="M{-O} 64 Q{T / 2:g} 50 {T + O} 64" fill="none" stroke="{PLUM}" stroke-width="{O}"/>',
             f'<path d="M20 116 h10 M70 110 h8" fill="none" stroke="{p["RIM"]}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>']
    return "  " + "\n  ".join(parts)


def slippery() -> str:
    """The ice moon's slippery ice (PG6), one tile (anchor top-left): a slab of clear blue ice, glossy on top with long
    shines, so a child sees at once it is not the snowy ground. Repeats left and right."""
    parts = [f'<rect x="{-O}" y="2.5" width="{T + 2 * O}" height="{T + O}" fill="{ICE_DEEP}" stroke="none"/>',
             f'<rect x="{-O}" y="2.5" width="{T + 2 * O}" height="40" fill="{ICE_GLASS}" stroke="none"/>',
             f'<path d="M{-O} 42 Q{T / 4:g} 50 {T / 2:g} 42 T{T + O} 42" fill="none" stroke="{ICE_HI}" stroke-width="4" opacity="0.8"/>',
             f'<path d="M14 14 H58 M76 22 H112" stroke="{WHITE}" stroke-width="6" stroke-linecap="round"/>',
             f'<path d="M30 70 L46 96 M84 60 L96 80" stroke="{ICE_HI}" stroke-width="4" stroke-linecap="round" opacity="0.7"/>',
             f'<path d="M{-O} 2.5 H{T + O}" fill="none" stroke="{PLUM}" stroke-width="{O}"/>']
    return "  " + "\n  ".join(parts)


def icicle(frame: int) -> str:
    """An icicle (PG6), 128 x 128 (one tile, anchor top-centre: it hangs from the ceiling above). Frame 1 hangs still;
    frame 2 shakes (about to fall)."""
    dx = 0 if frame == 0 else 6
    tip = 118
    d = f"M{18 + dx} 0 L{110 + dx} 0 L{86 + dx} 30 L{70 + dx} {tip} L{52 + dx} 34 Z"
    parts = [f'<path d="{d}" fill="{ICE_GLASS}" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>',
             f'<path d="M{40 + dx} 8 L{60 + dx} 58" stroke="{WHITE}" stroke-width="6" stroke-linecap="round"/>',
             f'<path d="M{84 + dx} 10 L{72 + dx} 40" stroke="{ICE_DEEP}" stroke-width="5" stroke-linecap="round"/>']
    if frame == 1:
        parts.append(f'<path d="M8 20 L0 26 M120 20 L128 26 M10 46 L2 52 M118 46 L126 52" stroke="{PLUM}" stroke-width="4" stroke-linecap="round"/>')
    return svg(128, 128, "", "  " + "\n  ".join(parts))


def geyser(frame: int) -> str:
    """A lava geyser (PG7), 128 x 384 (one tile wide, three tall; anchor bottom-centre, standing on the ground).
    Frames: 1 quiet (a vent with a glow); 2 rumbling (smoke puffs, the warning); 3 and 4 erupting (a tall plume of
    hot gas and sparks, which throws an astronaut high)."""
    base = 384
    parts = [f'<path d="M12 {base} Q20 {base - 46} 46 {base - 52} H82 Q108 {base - 46} 116 {base} Z" fill="#8E3B25" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round"/>',
             f'<ellipse cx="64" cy="{base - 50}" rx="22" ry="8" fill="{LAVA_DEEP if frame == 0 else LAVA}" stroke="{PLUM}" stroke-width="4"/>',
             f'<path d="M24 {base - 20} Q30 {base - 38} 44 {base - 42}" fill="none" stroke="#C66A45" stroke-width="5" stroke-linecap="round"/>']
    if frame == 1:
        for x, y, r in ((50, base - 80, 14), (78, base - 96, 11), (60, base - 118, 9)):
            parts.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{SMOKE}" stroke="{PLUM}" stroke-width="4" opacity="0.9"/>')
    if frame >= 2:
        sway = 8 if frame == 2 else -8
        plume = (f"M42 {base - 52} Q{30 + sway} {base - 180} {44 + sway} {base - 300} Q{64 + sway} {base - 360} {84 + sway} {base - 300} "
                 f"Q{98 + sway} {base - 180} 86 {base - 52} Z")
        parts.append(f'<path d="{plume}" fill="{LAVA}" stroke="{PLUM}" stroke-width="{O}" stroke-linejoin="round" opacity="0.92"/>')
        parts.append(f'<path d="M54 {base - 60} Q{48 + sway} {base - 180} {60 + sway} {base - 290}" fill="none" stroke="{LAVA_HI}" stroke-width="10" stroke-linecap="round"/>')
        for x, y in ((30, base - 220), (104, base - 250), (24 + sway, base - 320), (100, base - 150)):
            parts.append(sparkle(x, y, 10, LAVA_HI, 0.95))
    return svg(128, 384, "", "  " + "\n  ".join(parts))


def everything() -> dict[str, str]:
    files: dict[str, str] = {}
    for world in ("ice", "mars"):
        name = NAMES[world]
        files[f"{world}-sky"] = sky(world)
        files[f"{world}-hills"] = hills(world)
        files[f"{world}-near"] = near_layer(world)
        with painted(world):
            for moon_name, (draw, what) in mw.TILES.items():
                if "platform" in moon_name or "mover" in moon_name or "faller" in moon_name:
                    continue  # the colony's metal: shared
                files[moon_name.replace("moon-", f"{world}-")] = svg(T, T, f"{name} tile, {what}. 128 x 128 (64 on screen). Anchor top-left.", draw())
        files[f"{world}-tunnel"] = svg(T, T, f"{name} tile, a tunnel only a shrunk astronaut fits (PG4B); repeats left and right. 128 x 128 (64 on screen). Anchor top-left.", tunnel(world))
    files["ice-slippery"] = svg(T, T, "Ice moon tile, slippery ice (PG6): the astronaut slides on it; repeats left and right. 128 x 128 (64 on screen). Anchor top-left.", slippery())
    for i, what in enumerate(("hanging", "shaking, about to fall")):
        files[f"icicle-{i + 1:02d}"] = icicle(i).replace("<!--  Made", f"<!-- Icicle (PG6), frame {i + 1:02d} of 2: {what}. Anchor top-centre. Made", 1)
    for i, what in enumerate(("quiet", "rumbling, the warning", "erupting", "erupting")):
        files[f"geyser-{i + 1:02d}"] = geyser(i).replace("<!--  Made", f"<!-- Lava geyser (PG7), frame {i + 1:02d} of 4: {what}. Anchor bottom-centre. Made", 1)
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
