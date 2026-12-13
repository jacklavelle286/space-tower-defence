#!/usr/bin/env python3
"""Colony Run's power-ups (PG4A, docs/plan/scope-platform-game.md §3.6): the supply pod (full and empty), the six
capsules, the shots of the blasters (plasma ball, frost ball, bubble, orbit disc, comet), the burst a shot makes when
it hits, and what a frozen or caught alien wears (the ice block, the bubble). Drawn as SVG in the house style
(art/STYLE.md), with moon_world.py's colours and helpers, and written to art/svg/worlds/, one SVG per frame.

The suits are not redrawn: the game tints them in the power-up's colour (PD24). The burst is drawn pale, so the game
tints it in the colour of the shot that made it.

    python3 tools/art/power_ups.py           # writes art/svg/worlds/*.svg
    python3 tools/art/power_ups.py --check   # exit 1 if any written file differs from what the script makes
"""

from __future__ import annotations

import argparse
import math
import sys

from moon_world import (
    CRATER,
    CREAM,
    DIR,
    FROST,
    GLASS,
    GLOW,
    GOLD,
    METAL,
    METAL_HI,
    METAL_SHADE,
    PLUM,
    ROOT,
    WHITE,
    n,
    sparkle,
    svg,
    with_comment,
)

# Each power-up's colour, as the game's (powers.ts POWER_COLOURS), and a shade of it for its outline's inside.
COLOURS = {
    "plasma": ("#FF8A3D", "#D9612A"),
    "frost": ("#8FE3FF", "#5BB8DE"),
    "bubble": ("#7FF5E0", "#4CCDB6"),
    "orbit": ("#8FEF6F", "#5FC248"),
    "comet": ("#FFC94A", "#E0A82E"),
    "tractor": ("#C79BFF", "#9A6EDB"),
}


def group(parts: list[str], extra: str = "") -> str:
    return f'<g stroke="{PLUM}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"{extra}>' + "".join(parts) + "</g>"


def icon(kind: str, cx: float, cy: float, s: float) -> list[str]:
    """The power-up's sign, about 2s across, centred at (cx, cy): a flame, a snowflake, bubbles, a ring, a comet, a
    magnet."""
    fill, _shade = COLOURS[kind]
    if kind == "plasma":
        d = (f"M{n(cx)} {n(cy - s)} C{n(cx + s * 0.9)} {n(cy - s * 0.2)} {n(cx + s * 0.8)} {n(cy + s)} {n(cx)} {n(cy + s)} "
             f"C{n(cx - s * 0.8)} {n(cy + s)} {n(cx - s * 0.9)} {n(cy + s * 0.1)} {n(cx - s * 0.3)} {n(cy - s * 0.3)} "
             f"C{n(cx - s * 0.2)} {n(cy + s * 0.1)} {n(cx)} {n(cy + s * 0.1)} {n(cx)} {n(cy - s)} Z")
        inner = f"M{n(cx)} {n(cy + s * 0.1)} C{n(cx + s * 0.4)} {n(cy + s * 0.4)} {n(cx + s * 0.3)} {n(cy + s * 0.85)} {n(cx)} {n(cy + s * 0.85)} C{n(cx - s * 0.3)} {n(cy + s * 0.85)} {n(cx - s * 0.35)} {n(cy + s * 0.45)} {n(cx)} {n(cy + s * 0.1)} Z"
        return [f'<path d="{d}" fill="{fill}" stroke-width="4"/>', f'<path d="{inner}" fill="{GLOW}" stroke="none"/>']
    if kind == "frost":
        out = []
        for a in (0, 60, 120):
            r = math.radians(a)
            dx, dy = s * math.sin(r), s * math.cos(r)
            out.append(f'<path d="M{n(cx - dx)} {n(cy - dy)} L{n(cx + dx)} {n(cy + dy)}" fill="none" stroke-width="5"/>')
            out.append(f'<path d="M{n(cx - dx)} {n(cy - dy)} L{n(cx + dx)} {n(cy + dy)}" fill="none" stroke="{fill}" stroke-width="2.5"/>')
        return out
    if kind == "bubble":
        return [f'<circle cx="{n(cx - s * 0.3)}" cy="{n(cy + s * 0.2)}" r="{n(s * 0.6)}" fill="{fill}" fill-opacity="0.7" stroke-width="4"/>',
                f'<circle cx="{n(cx + s * 0.45)}" cy="{n(cy - s * 0.4)}" r="{n(s * 0.42)}" fill="{fill}" fill-opacity="0.7" stroke-width="4"/>',
                f'<circle cx="{n(cx - s * 0.48)}" cy="{n(cy)}" r="{n(s * 0.14)}" fill="{WHITE}" stroke="none"/>']
    if kind == "orbit":
        return [f'<ellipse cx="{n(cx)}" cy="{n(cy)}" rx="{n(s)}" ry="{n(s * 0.45)}" fill="none" stroke-width="6" transform="rotate(-20 {n(cx)} {n(cy)})"/>',
                f'<ellipse cx="{n(cx)}" cy="{n(cy)}" rx="{n(s)}" ry="{n(s * 0.45)}" fill="none" stroke="{fill}" stroke-width="3" transform="rotate(-20 {n(cx)} {n(cy)})"/>',
                f'<circle cx="{n(cx)}" cy="{n(cy)}" r="{n(s * 0.32)}" fill="{fill}" stroke-width="4"/>']
    if kind == "comet":
        tail = (f"M{n(cx + s * 0.2)} {n(cy - s * 0.5)} L{n(cx - s)} {n(cy - s * 0.9)} L{n(cx - s * 0.4)} {n(cy)} "
                f"L{n(cx - s)} {n(cy + s * 0.9)} L{n(cx + s * 0.2)} {n(cy + s * 0.5)} Z")
        return [f'<path d="{tail}" fill="{GLOW}" stroke-width="4"/>', f'<circle cx="{n(cx + s * 0.35)}" cy="{n(cy)}" r="{n(s * 0.55)}" fill="{fill}" stroke-width="4"/>']
    # The tractor beam: a magnet, its two poles white.
    w = s * 0.38
    d = (f"M{n(cx - s)} {n(cy - s)} L{n(cx - s)} {n(cy + s * 0.1)} A{n(s)} {n(s)} 0 0 0 {n(cx + s)} {n(cy + s * 0.1)} L{n(cx + s)} {n(cy - s)} "
         f"L{n(cx + s - w * 2)} {n(cy - s)} L{n(cx + s - w * 2)} {n(cy + s * 0.1)} A{n(s - w * 2)} {n(s - w * 2)} 0 0 1 {n(cx - s + w * 2)} {n(cy + s * 0.1)} "
         f"L{n(cx - s + w * 2)} {n(cy - s)} Z")
    return [f'<path d="{d}" fill="{fill}" stroke-width="4"/>',
            f'<rect x="{n(cx - s)}" y="{n(cy - s)}" width="{n(w * 2)}" height="{n(s * 0.4)}" fill="{WHITE}" stroke-width="4"/>',
            f'<rect x="{n(cx + s - w * 2)}" y="{n(cy - s)}" width="{n(w * 2)}" height="{n(s * 0.4)}" fill="{WHITE}" stroke-width="4"/>']


def supply_pod(glow: float | None) -> str:
    """The supply pod, 128 x 128 (one tile, anchor top-left): a metal crate with bolts and a window showing a capsule
    inside, lit (two frames, the light breathing) or dark once emptied."""
    parts = [f'<rect x="6" y="6" width="116" height="116" rx="16" fill="{METAL}"/>',
             f'<rect x="12" y="98" width="104" height="16" rx="8" fill="{METAL_SHADE}" stroke="none"/>',
             f'<path d="M16 30 Q16 16 30 16 L60 16" fill="none" stroke="{METAL_HI}" stroke-width="6"/>']
    for x, y in ((22, 22), (106, 22), (22, 106), (106, 106)):
        parts.append(f'<circle cx="{x}" cy="{y}" r="5" fill="{METAL_HI}" stroke-width="3"/>')
    if glow is None:
        parts.append(f'<rect x="32" y="32" width="64" height="64" rx="14" fill="{CRATER}"/>')
        parts.append(f'<path d="M44 84 L84 44" fill="none" stroke="{PLUM}" stroke-width="3" opacity="0.5"/>')
    else:
        parts.append(f'<rect x="26" y="26" width="76" height="76" rx="18" fill="{GLOW}" opacity="{n(glow * 0.45)}" stroke="none"/>')
        parts.append(f'<rect x="32" y="32" width="64" height="64" rx="14" fill="{GOLD}"/>')
        parts.append(f'<rect x="38" y="38" width="52" height="52" rx="11" fill="{GLOW}" opacity="{n(glow)}" stroke="none"/>')
        # The capsule inside, upright.
        parts.append(f'<rect x="52" y="42" width="24" height="44" rx="12" fill="{CREAM}" stroke-width="4"/>')
        parts.append(f'<path d="M52 64 L76 64 L76 74 Q76 86 64 86 Q52 86 52 74 Z" fill="{COLOURS["plasma"][0]}" stroke-width="4"/>')
        parts.append(f'<path d="M57 50 Q58 46 62 46" fill="none" stroke="{WHITE}" stroke-width="3"/>')
    return svg(128, 128, "", "  " + group(parts))


def capsule(kind: str) -> str:
    """A power-up capsule, 128 x 128, centred: a pill, half the power-up's colour and half cream, with its sign on a
    white disc, and a glow round it."""
    fill, _shade = COLOURS[kind]
    parts = [f'<circle cx="64" cy="64" r="58" fill="{fill}" opacity="0.25" stroke="none"/>',
             f'<rect x="14" y="34" width="100" height="60" rx="30" fill="{CREAM}"/>',
             f'<path d="M64 34 L84 34 Q114 34 114 64 Q114 94 84 94 L64 94 Z" fill="{fill}"/>',
             '<path d="M64 34 L64 94" fill="none" stroke-width="4"/>',
             f'<path d="M26 52 Q28 42 40 42" fill="none" stroke="{WHITE}" stroke-width="5"/>',
             f'<circle cx="64" cy="64" r="25" fill="{WHITE}" stroke-width="4"/>',
             *icon(kind, 64, 64, 15),
             sparkle(108, 26, 9, WHITE, 0.9)]
    return svg(128, 128, "", "  " + group(parts))


def ball(kind: str, frame: int) -> str:
    """A plasma or frost ball, 96 x 96, centred: a glowing core with flickering tongues (plasma) or a turning sparkle
    (frost). Two frames."""
    fill, _shade = COLOURS[kind]
    turn = frame * 22
    parts = [f'<circle cx="48" cy="48" r="38" fill="{fill}" opacity="0.3" stroke="none"/>']
    if kind == "plasma":
        for i in range(6):
            a = math.radians(i * 60 + turn)
            x, y = 48 + 26 * math.cos(a), 48 + 26 * math.sin(a)
            parts.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="9" fill="{fill}" stroke-width="4"/>')
        parts.append(f'<circle cx="48" cy="48" r="22" fill="{fill}"/>')
        parts.append(f'<circle cx="48" cy="48" r="12" fill="{GLOW}" stroke="none"/>')
    else:
        parts.append(f'<circle cx="48" cy="48" r="22" fill="{FROST}"/>')
        parts.append(f'<g transform="rotate({turn} 48 48)">' + "".join(icon("frost", 48, 48, 15)) + "</g>")
    parts.append('<path d="M36 38 Q38 32 44 31" fill="none" stroke="#FFFFFF" stroke-width="4"/>')
    return svg(96, 96, "", "  " + group(parts))


def bubble_shot() -> str:
    """The bubble blaster's bubble, 128 x 128, centred: glass with an aqua rim and a shine."""
    fill, _ = COLOURS["bubble"]
    parts = [f'<circle cx="64" cy="64" r="44" fill="{GLASS}" fill-opacity="0.45"/>',
             f'<circle cx="64" cy="64" r="36" fill="none" stroke="{fill}" stroke-width="6" opacity="0.85"/>',
             f'<path d="M36 56 Q38 36 58 32" fill="none" stroke="{WHITE}" stroke-width="6"/>',
             f'<circle cx="88" cy="86" r="5" fill="{WHITE}" stroke="none" opacity="0.8"/>']
    return svg(128, 128, "", "  " + group(parts))


def orbit_disc(frame: int) -> str:
    """The orbit disc, 96 x 96, centred: a green ring with three bright notches that turn. Four frames."""
    fill, shade = COLOURS["orbit"]
    parts = [f'<circle cx="48" cy="48" r="40" fill="{fill}" opacity="0.25" stroke="none"/>',
             '<circle cx="48" cy="48" r="30" fill="none" stroke-width="16"/>',
             f'<circle cx="48" cy="48" r="30" fill="none" stroke="{fill}" stroke-width="9"/>']
    for i in range(3):
        a = math.radians(i * 120 + frame * 30)
        x, y = 48 + 30 * math.cos(a), 48 + 30 * math.sin(a)
        parts.append(f'<circle cx="{n(x)}" cy="{n(y)}" r="6" fill="{WHITE}" stroke-width="3"/>')
    parts.append(f'<circle cx="48" cy="48" r="8" fill="{shade}" stroke-width="4"/>')
    return svg(96, 96, "", "  " + group(parts))


def comet(frame: int) -> str:
    """The comet lobber's comet, 128 x 128, centred: a gold rock to the right with its flame tail to the left (the game
    turns it the way it flies). Two frames, the tail flickering."""
    fill, shade = COLOURS["comet"]
    k = (0, 6)[frame]
    tail = f"M70 40 L{10 + k} {28 - k} L36 64 L{10 + k} {100 + k} L70 88 Z"
    inner = f"M70 50 L{30 + k} 44 L48 64 L{30 + k} 84 L70 78 Z"
    parts = [f'<path d="{tail}" fill="{COLOURS["plasma"][0]}"/>', f'<path d="{inner}" fill="{GLOW}" stroke="none"/>',
             f'<circle cx="80" cy="64" r="28" fill="{fill}"/>',
             f'<circle cx="72" cy="58" r="6" fill="{shade}" stroke="none"/>', f'<circle cx="90" cy="74" r="5" fill="{shade}" stroke="none"/>',
             f'<path d="M66 50 Q70 42 80 41" fill="none" stroke="{WHITE}" stroke-width="4"/>']
    return svg(128, 128, "", "  " + group(parts))


def zap(frame: int) -> str:
    """A shot's burst, 256 x 256, centred, drawn pale so the game tints it the shot's colour: a ring and eight rays that
    spread and fade. Four frames."""
    spread = (0.4, 0.7, 0.95, 1.1)[frame]
    fade = (1, 0.9, 0.6, 0.3)[frame]
    parts = [f'<g transform="translate(128 128)" opacity="{n(fade)}">',
             f'<circle r="{n(70 * spread)}" fill="none" stroke="{WHITE}" stroke-width="{n(10 - frame * 2)}"/>']
    for i in range(8):
        a = math.radians(i * 45 + 22.5)
        r0, r1 = 40 * spread, 100 * spread
        parts.append(f'<path d="M{n(r0 * math.cos(a))} {n(r0 * math.sin(a))} L{n(r1 * math.cos(a))} {n(r1 * math.sin(a))}" '
                     f'fill="none" stroke="{PLUM}" stroke-width="12" stroke-linecap="round"/>')
        parts.append(f'<path d="M{n(r0 * math.cos(a))} {n(r0 * math.sin(a))} L{n(r1 * math.cos(a))} {n(r1 * math.sin(a))}" '
                     f'fill="none" stroke="{WHITE}" stroke-width="6" stroke-linecap="round"/>')
    if frame < 2:
        parts.append(sparkle(0, 0, 30 - frame * 8, WHITE))
    parts.append("</g>")
    return svg(256, 256, "", "  " + "\n  ".join(parts))


def ice_block() -> str:
    """The block of ice a frozen alien wears, 128 x 128, anchor bottom-centre: see-through blue, with highlights and a
    crack."""
    parts = [f'<rect x="10" y="14" width="108" height="108" rx="14" fill="{FROST}" fill-opacity="0.6"/>',
             f'<rect x="20" y="24" width="88" height="88" rx="10" fill="none" stroke="{WHITE}" stroke-width="3" opacity="0.7"/>',
             f'<path d="M24 46 L24 30 L42 30" fill="none" stroke="{WHITE}" stroke-width="6"/>',
             f'<path d="M86 112 L92 96 L84 86 L96 74" fill="none" stroke="{COLOURS["frost"][1]}" stroke-width="3"/>',
             sparkle(100, 30, 10, WHITE)]
    return svg(128, 128, "", "  " + group(parts))


def trap_bubble() -> str:
    """The bubble a caught alien floats away in, 128 x 128, centred: like the bubble blaster's, larger and fainter."""
    fill, _ = COLOURS["bubble"]
    parts = [f'<circle cx="64" cy="64" r="58" fill="{GLASS}" fill-opacity="0.25"/>',
             f'<circle cx="64" cy="64" r="51" fill="none" stroke="{fill}" stroke-width="5" opacity="0.8"/>',
             f'<path d="M24 58 Q26 30 54 22" fill="none" stroke="{WHITE}" stroke-width="6"/>',
             f'<circle cx="98" cy="96" r="5" fill="{WHITE}" stroke="none" opacity="0.8"/>']
    return svg(128, 128, "", "  " + group(parts))


NAMES = {"plasma": "plasma blaster", "frost": "frost blaster", "bubble": "bubble blaster", "orbit": "orbit disc",
         "comet": "comet lobber", "tractor": "tractor beam"}


def everything() -> dict[str, str]:
    files: dict[str, str] = {}
    for i, g in enumerate((0.75, 1.0)):
        files[f"supply-pod-{i + 1:02d}"] = with_comment(supply_pod(g), f"Supply pod (PG4A), frame {i + 1:02d} of 2: its light breathes. One tile, anchor top-left.")
    files["supply-pod-empty"] = with_comment(supply_pod(None), "Supply pod (PG4A), emptied: dark. One tile, anchor top-left.")
    for kind, name in NAMES.items():
        files[f"capsule-{kind}"] = with_comment(capsule(kind), f"Power-up capsule (PG4A): the {name}. Anchor centre.")
    for kind in ("plasma", "frost"):
        for i in range(2):
            files[f"shot-{kind}-{i + 1:02d}"] = with_comment(ball(kind, i), f"The {NAMES[kind]}'s ball (PG4A), frame {i + 1:02d} of 2. Anchor centre.")
    files["shot-bubble"] = with_comment(bubble_shot(), "The bubble blaster's bubble (PG4A). Anchor centre.")
    for i in range(4):
        files[f"shot-orbit-{i + 1:02d}"] = with_comment(orbit_disc(i), f"The orbit disc (PG4A), frame {i + 1:02d} of 4: it turns. Anchor centre.")
        files[f"fx-zap-{i + 1:02d}"] = with_comment(zap(i), f"A shot's burst (PG4A), frame {i + 1:02d} of 4, pale to be tinted. Anchor centre.")
    for i in range(2):
        files[f"shot-comet-{i + 1:02d}"] = with_comment(comet(i), f"The comet lobber's comet (PG4A), frame {i + 1:02d} of 2: the tail flickers. Anchor centre.")
    files["ice-block"] = with_comment(ice_block(), "A frozen alien's block of ice (PG4A). Anchor bottom-centre.")
    files["trap-bubble"] = with_comment(trap_bubble(), "A caught alien's bubble (PG4A). Anchor centre.")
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
