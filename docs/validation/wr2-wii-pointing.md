# WR2: pointing with the Wii Remote

The owner's run of [tools/wii/README.md §5, Pointing](../../tools/wii/README.md#pointing-wr2) at the WR2 gate, on
the laptop and on the television. How it works: [scope §4.2](../plan/scope-wii-remote.md#42-pointing-wr2).

| # | Check | Result |
|---|---|---|
| 1 | Where the bar is (above or below the screen), on the laptop and at the television | Below the screen on both (owner, 2026-12-11): the default |
| 2 | Pointing at a button moves the highlight there; A presses it; shop cards and pads on the battlefield | On the laptop, after the release: "it works great" (owner, 2026-12-11) |
| 3 | The ring holds still when the remote is held still | Yes: "it does hold still when the remote is held still" (owner, 2026-12-11) |
| 4 | The ring keeps up with the hand; neither too slow nor too fast to cross the screen (REACH, 600 camera pixels) | |
| 5 | All four corners of the screen reached without the ring vanishing | |
| 6 | The Comet Burst's ring follows the pointer along the path; A drops it | |
| 7 | Holding the ring at the bottom edge scrolls Settings | |
| 8 | Holding Z and pushing the stick down or up scrolls a page (Settings, Home); not too fast or too slow; the highlight stays on screen (asked for by the owner, 2026-12-11) | |

## Recordings

| Recording | Reports | Used for |
|---|---|---|
| WR0, a quick circle round the laptop screen (2026-12-11) | 297, both lights throughout | `web/player/src/wii/fixtures/wr0-pointing.json`: the cursor keeps up (half the time within 20 pixels, nine-tenths within 80, at 1920×1080) |
| A remote resting still | | how still the cursor holds (the exit criterion) |
| A remote held still in the hand | | the same, with a hand's shake |

Checked before the gate by the fake remote in Playwright (not a substitute for this run): every control on Home,
How hard?, the battlefield (every pad), the learning panel and Settings takes the highlight when pointed at; a game
placed, started and answered by pointing; a Comet Burst aimed by pointing, the highlight staying on "Drop it here"
while the cursor crosses the board; screenshots of the ring following the cursor looked over by Claude.
