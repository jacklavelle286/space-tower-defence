# AC-42: the first performance measurement (Phase 34, M2-13)

What this is for: the plan asks for "smooth 60 fps with an explicitly measured minimum under the busiest authored wave"
(`prompt.md:1032`). No target can be honest until it is measured on the laptop the children use, before the final art
adds load ([C §C14](../../plan/C-game-and-learning-design.md#c14-performance-budget-feeds-ac-42),
[I §I.3](../../plan/I-validation.md) AC-42). This file holds the procedure and the record; the target then goes into an
ADR that amends C14.

Status: **first measurement recorded** (owner, 2026-11-17; one run of each scenario). Target: [ADR-0035](../../decisions/0035-ac42-performance-target.md).

**Phase 67 (M6-02), 2026-12-07: the re-measure with the final art and sound.** Use the
[Phase 67 procedure](#phase-67-re-measure-final-art-and-sound) below, not the Phase 34 one.

## Procedure (about 15 minutes, on the children's laptop)

1. On the children's laptop, in the repository: `nvm use`, then
   `npm ci --prefix web && npm run build:perf -w player --prefix web && npm run preview:perf -w player --prefix web`.
   This is a **minified production build** (mode `perf`) that also contains the local battlefield; it is never released.
2. Plug the laptop in, close other apps, use the browser the children use, full screen, at the usual window size.
3. **Scenario (a), C14 (a): wave 37 at 2x with a weak board.** Open
   `http://localhost:4173/play/local?ruleset=r3&roster=all&credits=300&simWave=37&speed=2&perf=1`. Place two or three
   cheap astronauts (a weak board lets the most aliens onto the field), press **Ready** and let the wave finish without
   pausing. Repeat three times.
4. **Scenario (b), C14 (b): the synthetic scene.** Open
   `http://localhost:4173/play/local?ruleset=r3&stress=1&speed=2&perf=1`. Sixteen level-3 astronauts are already
   placed; press **Ready** and let the wave finish. Repeat three times.
5. After each run the frame recorder (top left) shows: minimum fps (the slowest frame), 1%-low fps (the slowest 1% of
   frames), average fps, the slowest frame in ms. Press **Copy the record** and paste it into the table below (or send
   it to Claude).
6. Optional, for the plan's other numbers (`prompt.md:1044`): note the first load and a cached load of
   `aliens.jackgl.com` (browser dev tools, Network, "Load"), and anything that felt slow.

Do not optimise anything during the measurement: the point is the figure as it is (risks: measuring on a faster machine;
art not yet packed into atlases, Phase 64).

## Record

| # | Date | Laptop (model, CPU threads, browser) | Scenario | Speed | Min fps | 1%-low fps | Avg fps | Slowest frame (ms) | Notes |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 2026-11-17 | The children's machine (model not recorded); 8 CPU threads; VS Code's built-in browser (Electron 43, Chrome 150); window 1556×722, canvas 1095×602, DPR 1 | (a) wave 37, weak board (defeated) | 2x | 59.5 | 59.5 | 60.0 | 16.8 | 1428 frames / 23.8 s |
| 2 | 2026-11-17 | same | (b) stress | 2x | 29.9 | 53.0 | 59.9 | 33.4 | 824 frames / 13.7 s; the recorder labelled it "wave 2" (label bug, fixed after this run) |
| 3 | 2026-11-17 | same | the small wave after the stress wave (not a scenario) | 2x | 59.5 | 59.5 | 60.0 | 16.8 | 390 frames / 6.5 s |

For comparison only: a headless Chrome on the build machine (no graphics card) gave 15–21 fps average on the same scenes;
that is the software renderer, not the game.

React commits during combat stay at 10 per second or fewer: proven by test (web/player/src/hud/BattlefieldControls.test.tsx,
"commits at most once per 100 ms of frames"), not measured here.

## Then

Claude writes the AC-42 target into an ADR from these figures: the target is the measured 1%-low with a stated margin, so
Phase 67 can check that art and sound did not push the busiest waves below it.

## Phase 67 re-measure: final art and sound

This is the same machine, browser and scenes as Phase 34, now with Phases 64 to 66's art, effects and sounds. The
targets ([ADR-0035](../../decisions/0035-ac42-performance-target.md)) are all at 2x:

| Scenario | Target | Phase 34 |
|---|---|---|
| (a) wave 37, weak board | 1%-low **≥ 55 fps** and average **≥ 58 fps** | 1%-low 59.5, average 60.0 |
| (b) the stress scene | 1%-low **≥ 45 fps** | 1%-low 53.0, average 59.9 |

**What changed since the Phase 34 steps (Claude, 2026-12-07) [VERIFIED]:**
- **No `ruleset=r3`.** The pages now use the live ruleset (r4), so the measurement is of the game the children play.
  Wave 37's aliens are the same in the live campaign (luna-1-c2) as in the simulator's wave 37.
- **No "New alien!" cards on the measuring page.** Phase 66 added cards that hold a wave while a new alien is
  introduced. Phase 34's frame recorder didn't know about them and kept counting while the wave was held. Now the
  recorder skips any held time, and `perf=1` turns the cards off, so each wave runs straight through.
- **A dry run on Claude's machine:** both scenes ran with no errors.
  - (a) lasted 23.2 s and ended in defeat; Phase 34's run lasted 23.8 s.
  - (b) cleared in 15.5 s.
  - Average 16 to 17 fps, in headless Chrome with no graphics card. That doesn't count for the target. It's in
    the same range as Phase 34's headless 15 to 21 fps, so there's no sign of a large slowdown.

### Steps (about 20 minutes, on the children's laptop)

1. **Get the current game onto the laptop.** In the repository, run:
   ```sh
   git fetch origin && git checkout family && git pull
   nvm use
   npm ci --prefix web
   npm run build:perf -w player --prefix web
   npm run preview:perf -w player --prefix web
   ```
   This builds the measuring version (never released) and serves it on `http://localhost:4173`.
2. **Set up the laptop as in Phase 34:**
   - Plug it in and close other apps.
   - Use the same browser (VS Code's built-in browser), full screen, at the usual window size.
   - Leave the sound on. Sounds are part of what's being measured.
3. **Scenario (a).**
   - Open `http://localhost:4173/play/local?roster=all&credits=300&simWave=37&speed=2&perf=1`.
   - Press **Got it!** if a card shows before the wave.
   - Place three Novas on empty pads, press **Ready!**, and let the wave run until it ends. It ends in defeat.
   - Press **Copy the record** and paste it to Claude.
   - Reload the page and repeat, for three runs in all.
4. **Scenario (b).**
   - Open `http://localhost:4173/play/local?stress=1&speed=2&perf=1`. Sixteen level-3 astronauts are already placed.
   - Press **Ready!** and let the wave clear.
   - Press **Copy the record** and paste it.
   - Reload and repeat, for three runs in all.
5. **Note anything that looked or felt slow.**

Don't pause and don't switch tabs during a run. A hidden page pauses the game, and the recorder skips the paused time,
but the run then has a gap in it.

### Record (Phase 67)

| # | Date | Laptop and browser | Scenario | Speed | Min fps | 1%-low fps | Avg fps | Slowest frame (ms) | Target met? | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| | | | (a) | 2x | | | | | | |
| | | | (a) | 2x | | | | | | |
| | | | (a) | 2x | | | | | | |
| | | | (b) | 2x | | | | | | |
| | | | (b) | 2x | | | | | | |
| | | | (b) | 2x | | | | | | |

**Rule for the result:** a scenario meets its target when its **median** run meets it. Using the median of three keeps
one bad run, such as a browser pause, from deciding the result. Any miss becomes a task with its cause found
(profile the run), and the target isn't lowered **[PROPOSAL]**.
