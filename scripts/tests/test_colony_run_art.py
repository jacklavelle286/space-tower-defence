"""PG1: Colony Run's art is made by scripts (tools/art/side_on.py, tools/art/moon_world.py, tools/art/power_ups.py; PG6 and
PG7: tools/art/worlds.py, the ice moon and Mars). These tests keep the committed SVGs equal to what the scripts make, and
every catalogue entry they back drawn and rendered (PG2B adds the level pieces, PG4A and PG4B the power-ups)."""

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CATALOGUE = json.loads((ROOT / "docs" / "art" / "asset-catalogue.json").read_text())["assets"]
PLATFORM = [e for e in CATALOGUE if e["atlas"] in ("atlas-platform", "atlas-platform-moon", "atlas-platform-ice", "atlas-platform-mars")]


def frames(entry):
    if entry["frames"] <= 1:
        return [entry["file"]]
    return [entry["framePattern"].replace("{nn}", f"{n:02d}") for n in range(1, entry["frames"] + 1)]


def test_the_scripts_made_the_committed_svgs():
    for script in ("side_on.py", "moon_world.py", "power_ups.py", "worlds.py"):
        run = subprocess.run([sys.executable, str(ROOT / "tools" / "art" / script), "--check"], capture_output=True, text=True)
        assert run.returncode == 0, f"{script}: run it to remake the SVGs\n{run.stdout}{run.stderr}"


def test_every_platform_entry_is_drawn_and_rendered():
    # six astronauts x (run, jump, fall, bump), three layers, eleven tiles, nine props; PG2B: nine tiles, four props;
    # PG4A: the pod full and empty, six capsules, five shots, the burst, the ice block and the bubble; PG4B: six
    # capsules, the rocket pack and the moon boots, the tunnel and the ceiling rail; PG4C: three capsules and the drone;
    # PG6 and PG7: each world's three layers and eleven tiles, the ice moon's slippery ice and icicle, Mars's geyser.
    assert len(PLATFORM) == 90 + 2 * 14 + 3
    for entry in PLATFORM:
        for name in frames(entry):
            stem = Path(name).stem
            assert (ROOT / "art" / "svg" / entry["family"] / f"{stem}.svg").exists(), stem
            assert (ROOT / entry["appPath"]).with_name(name).exists(), f"{name}: run tools/art/render.py --id {entry['id']}"


def test_each_astronaut_has_its_platform_moves_sized_as_its_idle():
    by_id = {e["id"]: e for e in CATALOGUE}
    for name in ("nova", "pip", "juno", "orion", "mira", "sol"):
        idle = by_id[f"{name}-l1-idle"]
        for move, count in (("run", 6), ("jump", 1), ("fall", 1), ("bump", 1)):
            entry = by_id[f"{name}-l1-{move}"]
            assert entry["frames"] == count
            assert (entry["authorSize"], entry["displaySize"], entry["anchor"]) == (idle["authorSize"], idle["displaySize"], [0.5, 1.0])
