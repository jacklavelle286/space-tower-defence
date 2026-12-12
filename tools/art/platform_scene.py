#!/usr/bin/env python3
"""PG1's review pictures (docs/validation/pg1-art.md): World 1's art put together as a level would show it, so the
owner judges the pieces side by side, not only one at a time in the gallery. Needs google-chrome (as render.py).

    python3 tools/art/platform_scene.py     # writes docs/validation/pg1/scene.png and docs/validation/pg1/cast.png

scene.png: the three layers, the ground and a crater, walkways, a beacon, a gate, a crystal, the airlock, two
astronauts and two aliens on the 1920 x 1056 logical screen with 64-pixel tiles. cast.png: every astronaut's
platform frames (idle 01, run 01-06, jump, fall, bump) beside the aliens' walk frame 01, on a ground line, so the
aliens' side-on look is checked against the astronauts'.
"""

from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from render import CHROME, ROOT  # noqa: E402

SVG = ROOT / "art" / "svg"
OUT = ROOT / "docs" / "validation" / "pg1"
T = 64
LEVEL = [
    "..............................",
    "...............---............",
    "..............................",
    "..........................c...",
    ".....---......................",
    "..............................",
    "##########.....###############",
    "##########.....###############",
    "##########.....###############",
]
TOP = 1056 - len(LEVEL) * T


def img(src: str, x: float, y: float, w: float, h: float, flip: bool = False) -> str:
    style = f"position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px" + (";transform:scaleX(-1)" if flip else "")
    return f'<img src="{(SVG / src).as_uri()}" style="{style}">'


def tile_name(row: int, col: int) -> str | None:
    line = LEVEL[row]
    ch = line[col]
    if ch == "#":
        top = row == 0 or LEVEL[row - 1][col] != "#"
        left = 0 < col and line[col - 1] != "#"
        right = col < len(line) - 1 and line[col + 1] != "#"
        side = "-left" if left else "-right" if right else ("-2" if (col * 7 + row * 3) % 4 == 0 else "")
        return f"worlds/moon-ground-{'top' if top else 'fill'}{side}.svg"
    if ch == "-":
        left, right = line[col - 1] != "-", line[col + 1] != "-"
        return f"worlds/moon-platform-{'left' if left else 'right' if right else 'mid'}.svg"
    return None


def scene() -> str:
    els = [img("worlds/moon-sky.svg", 0, 0, 1920, 1056), img("worlds/moon-hills.svg", 0, 1056 - 560 - 150, 1920, 560),
           img("worlds/moon-near.svg", 0, 1056 - 360 - 40, 1920, 360)]
    for r, line in enumerate(LEVEL):
        for c, _ in enumerate(line):
            name = tile_name(r, c)
            if name:
                els.append(img(name, c * T, TOP + r * T, T, T))
    ground = TOP + 6 * T
    els += [
        img("worlds/beacon-on-03.svg", 1 * T, ground - 128, 64, 128),
        img("astronauts/nova-l1-run-02.svg", 3 * T, ground - 128, 128, 128),
        img("aliens/alien-blob-walk-01.svg", 7 * T, ground - 128, 128, 128, flip=True),
        img("astronauts/pip-l1-jump.svg", 11 * T, ground - 330, 128, 128),
        img("worlds/star-crystal-03.svg", 16 * T, TOP + 1 * T - 72, 64, 64),
        img("worlds/gate-closed-01.svg", 19 * T, ground - 256, 64, 256),
        img("aliens/alien-shell-walk-01.svg", 21 * T, ground - 128, 128, 128),
        img("worlds/beacon-off.svg", 24 * T, ground - 128, 64, 128),
        img("worlds/airlock-closed.svg", 26 * T, ground - 192, 192, 192),
    ]
    return f'<html><body style="margin:0;width:1920px;height:1056px;position:relative;overflow:hidden">{"".join(els)}</body></html>'


def cast() -> str:
    keys = ["idle-01", *[f"run-{i:02d}" for i in range(1, 7)], "jump", "fall", "bump"]
    rows = []
    for name in ["nova", "pip", "juno", "orion", "mira", "sol"]:
        h = 192 if name == "sol" else 128
        cells = "".join(f'<div class="c" style="height:{h}px"><img src="{(SVG / "astronauts" / f"{name}-l1-{k}.svg").as_uri()}" width="128"></div>' for k in keys)
        rows.append(f'<div class="r">{cells}</div>')
    aliens = ["blob", "mite", "shell", "guard", "patch", "slime"]
    cells = "".join(f'<div class="c" style="height:128px"><img src="{(SVG / "aliens" / f"alien-{a}-walk-01.svg").as_uri()}" width="128"></div>' for a in aliens)
    rows.append(f'<div class="r">{cells}</div>')
    style = ("body{margin:0;background:#23295E;padding:8px}.r{display:flex;gap:4px;margin-bottom:6px;align-items:flex-end;"
             "border-bottom:6px solid #9C8FD6}.c{width:128px;display:flex;align-items:flex-end}")
    return f"<html><head><style>{style}</style></head><body>{''.join(rows)}</body></html>"


def shoot(html: str, png: Path, w: int, h: int) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / "page.html"
        page.write_text(html)
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
                        f"--window-size={w},{h}", f"--screenshot={png}", page.as_uri()],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=60)


def main() -> int:
    if not CHROME:
        print("google-chrome or chromium is required", file=sys.stderr)
        return 2
    OUT.mkdir(parents=True, exist_ok=True)
    shoot(scene(), OUT / "scene.png", 1920, 1056)
    shoot(cast(), OUT / "cast.png", 1340, 1060)
    print(f"wrote {OUT.relative_to(ROOT)}/scene.png and cast.png")
    return 0


if __name__ == "__main__":
    sys.exit(main())
