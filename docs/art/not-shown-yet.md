# Art not shown in the game yet

Phase 66c (D10.9), 2026-12-07. This is the record of drawn art that the game doesn't show, and of art the plan
expects that isn't drawn yet, each with its reason and who decides. After Phases 65 and 66, everything else in
[asset-catalogue.json](asset-catalogue.json) that ships is shown somewhere.

**How this was checked [VERIFIED]:** every catalogue id was searched for in the player, admin and shared source,
`index.html`, `shell.css` and the web app manifest (tests excluded). Names built from parts (for example
`badge-${id}`, `power-${id}-icon`, `${class}-card-locked`) were followed by hand.

## Drawn and shipped, but nowhere to show them

| Art | Meant for (plan) | Why it isn't shown | What would show it | Decides |
|---|---|---|---|---|
| `icon-menu` | the board's menu button ([D10.8](../plan/D-ux-and-content-operations.md#d108-interface-avatars-and-badges)) | The board has no menu button. Its controls are speed, pause and Keys, and Esc puts a choice down | a menu button on the board | owner, if a menu is wanted |
| `icon-sound-loading` | the Play button while a clip loads | 66a kept the shared spinner for loading (owner, 2026-12-07: spinners on long waits) | nothing planned | — |
| `icon-sync-device` | the sync chip's "Saved on this device — waiting to sync" ([D7.1](../plan/D-ux-and-content-operations.md#d71-sync-chip-home-and-hud-icon--words-ac-31)) | The game runs online only, so nothing is saved only on the device | offline play, Gate K (Phases 57–63), after launch ([ADR-0024](../decisions/0024-content-first-offline-after-launch.md)) | built with Gate K |
| `icon-offline-ready`, `icon-offline-preparing`, `icon-offline-missing` | the offline readiness badges (D7) | Same reason: there's no offline play yet | Gate K, after launch (ADR-0024) | built with Gate K |
| `planet-luna-1`, `planet-silhouette` | the galaxy map (P6): Moonbeam, and the "coming later" outline | No galaxy map is built. Home lists each planet as a card with its map's own picture | a galaxy map page (P6, `/galaxy`) | owner, when more planets come |
| `galaxy-background` | the galaxy map's backdrop | Same: no galaxy map | Same | Same |

**Already recorded in Phase 65, shown nowhere by design:**
- `boss-bubbla-bubble-none`: zero layers means no bubble is drawn.
- `boss-glorp-base`: a reference image.
- `fx-sol-buffed`: the gold pluses do this job (owner, 2026-12-06: "keep the pluses").

**Not shipped by design:** the reference images, which have no `appPath`: `style-anchor`, `height-guide`,
`alien-lineup` and the six `<class>-sheet` character sheets.

## Planned in D10.9, not drawn in the repository

| Art | Plan | Status |
|---|---|---|
| Age 6–7 noun pictures (about 15) | "chosen while authoring those banks" | Made in the admin as each bank is written, not in the repository. The **Pictures** page can upload a picture or draw one with Claude (Phase 42), and approve it with the "no letters, numbers or words" tick. An approved picture is stored and served to the activities that use it. The repository already holds 42 `pic-*` noun pictures: the 25 age-5 starters and 17 more. |
| Demonstration card art (about 20) | the learning panel's **Show me** button ([B D-2](../plan/B-scope-and-decisions.md)) | **Waits for "Show me", which isn't built.** No build phase schedules it yet. Its cards would be made per concept, with the same picture tools, once the button exists. Owner decides whether and when "Show me" is built. |

The other D10.9 groups are all drawn and in the repository:
- the counting objects (`obj-*`);
- the 2-D and 3-D shapes (`shape-*`);
- the number pictures (`ten-frame`, `dice-1` to `dice-6`, `group-frame`);
- the sorting bins and zones (`bin-plain`, `zone-plain`, `tray`).
