# Phase 68: keyboard and accessibility pass

[build-phases.md Phase 68](../build-phases.md#phase-68--keyboard-and-accessibility-pass). A first pass on 2026-11-17
(`5dc781b`) was never gated; this page is the pass at the gate, 2026-12-07, after every screen exists.

## Run it

```sh
cd web/player && npx playwright test -c playwright.local.config.ts
```

It starts the player and admin development servers (fake sign-in, in-memory API; no account, no AWS) and uses the
installed Chrome. About 2 minutes. **CI runs it on every push** (the `a11y` job in `ci.yml`, from Phase 68) and keeps
`test-results/axe-summary.jsonl`, one line per scanned screen with every finding, as the `a11y-results` artefact.

## What it proves (2026-12-07: 6 tests pass, 50 screens scanned)

| Test | What it does | Result |
|---|---|---|
| Keyboard journey (`keyboard.spec.ts`) | A new player by keys only: profile, Home, a two-wave game with an activity, the end screen, Saved games, My progress, Settings. Every dialog on the way opens with the focus inside, closes with Esc and gives the focus back to the control that opened it: school year, How hard?, Keys, Send home, Give up, a reset. Tab walks over Home, the battlefield, Saved games, My progress and Settings check every stop shows a focus ring, the ring round a pad that holds an astronaut included | Pass |
| Boss wave (`battle.spec.ts`) | The local slice with a Queen Bubbla wave: the boss bar, a Comet Burst aimed with ← → and dropped with Enter, Frost Pulse, pause and resume with Space | Pass |
| Admin pages (`admin.spec.ts`) | Every page in the sidebar reached by Tab and Enter from the top, scanned, and walked with Tab (every stop shows its focus); the Pictures tabs, an activity, every tab of a map's editor (a copy made and saved by keys), a confirm dialog giving the focus back, the activity editor of each of the 10 types and a new activity | Pass |
| **axe**, WCAG 2.0/2.1 A and AA rules, on 50 screens: 18 player screens and dialogs, 32 admin pages, tabs and editors | Serious and critical findings fail the run | **0 findings at any level** (moderate and minor included) |

The admin pages behind sign-in are scanned through a new development page, `/app-preview.html` (the real pages and
sidebar on the fake API; not part of the build, so never published). The last pass could not reach them.

## Fixed in this pass

- **Dialogs give the focus back.** Closing one put the focus on the page itself, so the next Tab started again at the
  top. Every player dialog now returns it to the control that opened it (`ReturnFocus`, in `@scd/shared`); the
  admin's confirm dialogs already did.
- **Esc takes the safe choice** in How hard? (Cancel), the school year (Cancel), "play here?" (Not now), sign out with
  unsaved progress (Stay), the resets (Keep everything) and the new-alien card (Got it). Give up, Keys and Send home
  already did. The learning panel and the meteor and completion offers keep Esc off: they hold a choice.
- **The school year dialog** opened with the focus behind it; now the chosen year has it, and the group is named by
  the dialog's heading.
- **Sort bins** (player and admin preview): named "Put in 1: like tree", the number on the bin included, so the name
  holds what is on screen (WCAG 2.5.3) and says which key drops there.
- **Picture library tiles** (admin): named by their visible text ("moon Draft · Upload Activity picture (one
  object)") instead of "moon (Draft)", which axe flagged (WCAG 2.5.3).
- From the first pass, still in place: Tab stays inside every dialog; a keys line under each learning answer area; the
  ring round an occupied pad's base; the meteor buttons' names.

## Keyboard map

**Everywhere (player and admin):** Tab and Shift+Tab move; Enter or Space presses; arrows move within a group of
choices (avatar, school year); Esc closes a dialog that has a safe choice. Focus always shows a ring.

**The battlefield** (the Keys card, `?`, lists these):

| Keys | What |
|---|---|
| N P J O M S | Choose Nova, Pip, Juno, Orion, Mira or Sol (goes to the first empty pad) |
| Arrow keys | Move between pads |
| Enter or Space | Place, or choose the astronaut on a pad |
| U / X / T | Upgrade / send home / change where it aims, for the chosen astronaut |
| 1 2 3 | Frost Pulse, Comet Burst, Colony Shield (during a wave) |
| ← → then Enter | Move the Comet Burst ring, then drop it |
| R | Ready: start the wave |
| Space | Pause or resume (when no button has the focus) |
| F | Speed 1x or 2x |
| Esc | Put down a card, cancel aiming, or let go of a pad |
| ? | The Keys card |

Shortcuts stand down while a dialog or the learning panel is open, and while typing.

**The learning panel** (the keys line under each answer area says the same):

| Type | Keys |
|---|---|
| Multiple choice, picture select | Arrows choose, then Tab to Check and Enter |
| Number select | Arrows or the number on a choice, then Tab to Check and Enter |
| Distribute | Tab to a group; + or Enter puts one in, - takes one out |
| Sort | Arrows pick one, Enter picks it up, arrows choose a group (or its number), Enter puts it down; Esc cancels |
| Arrange (letters, sequence) | Arrows pick a tile and Enter places it, or type the letters; Backspace takes the last back |
| Typed (word, number) | Type the answer and Enter |

Tab stays inside the panel. Focus starts on the question; after Check it moves to Continue.

**Admin:** the sidebar by Tab. A map's grid: arrows move the cursor, Enter or Space places, Backspace or Delete removes,
1 2 3 choose the tool (route, pads, decorations), Ctrl+Z undo, Ctrl+Shift+Z or Ctrl+Y redo, Ctrl+S save (anywhere on
the page). The picture picker: type to search, arrows and Home/End through the results, Enter picks, Esc closes.

## Not covered here

- **Dialogs a local run cannot reach:** "play here?" (needs a game open on another computer), sign out with unsaved
  progress, the meteor offer and the completion offer (need a full campaign). They use the same `ReturnFocus` and Tab
  trap as the dialogs the journey checks. [PROPOSAL: try them by keyboard on production after the release.]
- **Keyboard-only play of every learning type in the browser:** the journey answers one multiple choice; each type's
  keys have unit tests (`web/shared/src/learning/*Types.test.tsx`), and axe scans every type in the admin's editor.
- **Focus ring contrast:** the check is that a ring is drawn, not how well it shows on every background.
- **Screen readers** (NVDA, VoiceOver): by hand, owner.
