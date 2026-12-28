# Scope: an intuitive admin and player UI (UX stage)

Status: decisions UD1–UD11 **[CONFIRMED by owner, 2026-12-09]** ("all as recommended, start UX1"); the design details
stay **[PROPOSAL]** until each phase's gate. Written 2026-12-09 at the owner's ask: "can we improve the ui and
navigabilty for the admin portal then the players portal? i want it to be very intuitive please scope it out".
ADR-0063 records the decisions. Admin first, then player, as asked.

## 1. Goal and what "intuitive" means here

Two people use this product, and they need different things:

| Who | Today | What "intuitive" means for them |
|---|---|---|
| **The operator** (the owner, an adult, on a laptop) | 13 sidebar links, pages named after build phases, jargon from the plan | Opening the admin tells you what needs doing next. Every page says what it is for. Every button that cannot be pressed says why. Nothing needs the plan to understand |
| **The children** (5–7, some not reading yet, on a laptop or tablet) | Text-only cards, the main adventure hard to spot, small buttons for the important places | One big obvious thing to press. Pictures before words. The same bar in the same place on every screen. Nothing a child can break by accident |

**Principles** used for every proposal below [PROPOSAL]:
1. **One home per portal** that answers "what now?".
2. **Same place, same look.** One page header, one button style, one way to go back, on every page.
3. **Say why.** A disabled button, an empty list or a refused action says why in plain words and what to do.
4. **Plain words.** No plan references (C8.3, R71, D9.4), no internal names (slot, meteor slot, wave set, canonical
   answer) in what a person reads. They stay in code comments.
5. **Pictures first for children.** Every choice a child makes has a picture and a short name; reading is optional.
6. **Grown-up things are behind a grown-up gate** on the player side.
7. **Nothing changes in the data, the API or the games' rules.** This stage is layout, navigation and words.

## 2. How the findings were gathered

On 2026-12-09, every admin page in the dev preview (`app-preview.html`, 1440×900), the level editor and its Publish
tab, and the player's Home (desktop and phone), My progress and Settings were screenshotted and read
**[VERIFIED by screenshots; not committed]**. The source was read for the sidebar (`web/admin/src/Sidebar.tsx`,
`routes.ts` NAV), Home (`web/player/src/shell/Home.tsx`), the flash message (`flash.ts`), the activity editor's
unsaved-changes keeper (`editor/unsaved.ts`) and the player's art (`web/player/public/assets/`).

## 3. Admin findings

| # | Finding | Where |
|---|---|---|
| A1 | **No home.** The admin opens on the Activities list. Nothing says what is waiting (drafts to review, pictures to approve, a publish that failed, a map with problems) | `routes.ts` default route |
| A2 | **13 links in three groups**, some splitting one job across pages: New activity and Draft with AI both add questions; Aliens, Bosses and Astronauts are all characters; Games (four mini games) sits under "The game" beside the tower-defence pages | `routes.ts` NAV |
| A3 | ~~The sidebar's dark background stops at the screen's height on a long page~~ **Wrong** (found in UX1): the sidebar is already sticky and full height; the gap was in the full-page screenshot only, which stretches the page but not the sidebar. Scrolled in a real window it stays put [VERIFIED 2026-12-09, Chrome at 1440×900] | `global.css` `.top` |
| A4 | **Plan references in the text**: "Listening checks (D9.4)" and others; terms such as slot, meteor slot, threshold, wave set, Retire, Mark invalid | `SpeechEditor.tsx`, `BankStatus.tsx`, Versions |
| A5 | **Disabled buttons look focused** (a dashed border) and do not say why they are disabled | `global.css`, every page |
| A6 | **Review and publish** labels every answer "Answer (a number)", also for words and for canonical strings such as `z1=3;z2=3`; shows picture options as empty bullets; one long unfiltered list; the Publish button is at the bottom | `pages/DraftPage.tsx` `DraftView` (line 283: anything not a word is "a number"), used by `PublishDrafts.tsx` |
| A7 | **Bank status** is very long and reads like a report for the developer (slots, meteor, thresholds), not "which topics need more questions" | `bank/BankStatus.tsx` |
| A8 | **Level editor**: tabs look like buttons; a dense toolbar; a long problems and warnings list above the work; no clear "saved / not saved" state | `levels/LevelEditor.tsx` |
| A9 | **Games page** is one long page; "Publish style" is unclear | `games/GamesPage.tsx` |
| A10 | **Draft with AI** has two forms on one page (one question, and many at once) | `pages/DraftPage.tsx` with `BulkDraft.tsx` |
| A11 | **A message after an action** exists only as the one-off flash after a delete; saves and publishes say nothing consistent | `flash.ts` |
| A12 | **Unsaved changes** are kept for the activity and level editors only; the other forms (speech, games, characters) lose edits on a link click | `editor/unsaved.ts`, `LevelEditor.tsx` |

## 4. Player findings

| # | Finding | Where |
|---|---|---|
| P1 | **The main adventure is hard to spot.** The map card shows a backdrop without its route and one "Play" button beside small challenge buttons; a child cannot tell the big adventure from the challenges | `Home.tsx` map cards |
| P2 | **Game cards are text only.** A 5-year-old who does not read yet cannot choose a game | `games/GameRow.tsx` |
| P3 | **Saved games, My progress and Settings are three small buttons at the bottom** of Home, below the fold on a phone, and there is no way back to Home except each screen's own Back | `Home.tsx` `.home-actions` |
| P4 | **Layouts differ.** Home is centred panels; My progress and Settings are full width | `shell.css` |
| P5 | **Settings shows children the destructive resets and the tester code** with nothing in the way | `settings/Settings.tsx` |
| P6 | **The deck chooser** is a flat grid of deck names, not grouped by subject (better since MG8's fix, still long) | `GameRow.tsx` |

## 5. Proposals

### 5.1 Admin

**Home: "What needs you" (A1).** A new first page with cards that link straight to the work:
- Questions waiting for review (count) → Review and publish.
- Pictures waiting for approval (count) → Pictures.
- Topics with too few questions for a Year (count) → Bank status, filtered.
- Maps with design problems, and the last publish of each kind (level, game registry, boss) if it failed.
- What is live: the live game-data version, the games turned on, and the last release time if the API has it.
Only counts the admin API already returns are used. **Checked in UX2: no new read was needed** [VERIFIED 2026-12-09,
`web/admin/src/home/needs.ts`]. As built, two items above changed: the bank card names each school year that is not
ready with its state (the per-topic shortfall stays on Question bank, whose summary is UX3), and maps with design
problems are not counted (that needs the design checks run over every map on opening Home; it stays in the map
editor). A level's failed publish is not in the maps list the API returns, so only characters' refused publishes show.

**A regrouped sidebar (A2).** With a Home link on top:

| Group | Links |
|---|---|
| — | Home |
| **Questions** | All questions · Add questions (tabs: Write one, Draft with AI) · Review and publish · Question bank |
| **Pictures and sound** | Pictures · Speech |
| **Tower defence** | Maps · Characters (tabs: Aliens, Bosses, Astronauts) · Versions |
| **Mini games** | Games |

13 links become 10 under Home (this said 9 at UX0: a miscount of the table above). Every old link still works (the
old hash routes redirect to the new page and tab).

**Foundations on every page (A4, A5, A11, A12).**
- A page header: the page's name, one sentence on what it is for, and its main action on the right.
- One button set: main, secondary, danger. Disabled is greyed (no dashed border) and carries a reason shown under it
  and read by screen readers (`aria-describedby`).
- A plain-words sweep of every admin string (§1 principle 4), with a test that fails on a plan reference in the
  rendered text.
- One message ("toast") after every save, publish and delete, read out by screen readers (`role="status"`); errors
  stay on the page until dismissed.
- The unsaved-changes guard on every form: a link click asks first.

**Workflows (A6–A10).**
- **Review and publish** shows each question as the child will see it (the real `LearningPanel`, pictures included,
  answer labels from the question's type), with filters (subject, Year, type, made by AI or by hand), a selected-count,
  and a publish bar that stays at the bottom of the screen.
- **All questions** (the Activities list): a search box, whole rows clickable, filters kept in the address so Back
  returns to the same view, and bulk actions where the API already has them.
- **Question bank** (Bank status): a top table "topics that need more questions" by Year, with the full detail
  folded away beneath.
- **Versions**: plain labels and a one-line explanation per action (for example "Retire: hide this version from new
  games; saved games still finish").
- **Games**: one card per game with a status chip (On, Off, Testers only), its topics and decks, Preview and Edit.
- **Level editor**: real tabs, a "Saved" / "Not saved" chip by the title, the problems list folded into a count that
  opens a side panel, and the toolbar grouped (Draw, Waves, Test, Publish).

**Workflows as built (UX3, 2026-12-27).**
- **Review and publish** (`web/admin/src/pages/PublishDrafts.tsx`, `ChildView.tsx`): each draft is drawn in the
  child's own panel, pictures included, with "Right picture: …", "Right order: …", "Right sentence: …" and so on by
  type under it. With many on one page the panels are pictures, not something to answer: they are `inert` (no focus,
  clicks or typing; screen readers get the question's words beside it instead), and a phonics question's sound is
  played in the editor's Preview and solve, not here. Filters: subject, school year, type. The publish bar, with
  "n of m shown ticked", stays at the bottom of the screen. **Not built: "made by AI or by hand"**, because a draft
  does not record it (both are saved the same way); recording it needs a new field in the activity contract and API
  **[PROPOSAL: add it when the owner wants the filter]**.
- **All questions**: a search box over the ID, title, topic (code and name) and subject; a click anywhere on a row
  opens the question (the ID stays the link, for the keyboard and a new tab); the filters and sort are kept in the
  address (`#activities?subject=maths&search=add`) as well as for the tab, so Back returns to the same view and a
  filtered list can be bookmarked. **Bulk actions: none added**: the only bulk action the API has is publishing,
  which is Review and publish.
- **Question bank**: a first table, "Topics that need more questions", one row per school year and subject that is
  short (topics with enough questions against the target, more questions needed, topics with none yet); every count
  by school year is folded beneath it.
- **Versions**: plain column names ("Where it came from", "Wave sets, and who can start them") and one line per
  action above the table, which each button is described by.
- **Games**: each game a card with a chip (On, Off, Not in the draft), what it draws, its decks and their topics in
  one line, then Preview and Edit, each folded. **No "Testers only" chip**: a game is on or off for everyone.

**The level editor as built (UX4, 2026-12-27).** `web/admin/src/levels/LevelEditor.tsx`.
- **Real tabs**: drawn as tabs joined to the panel; only the open tab is a Tab stop, and the arrow keys, Home and End
  move between them and open them. The tabs keep their names (Map, Waves, Wave sets, Test, Publish), so the journeys
  are unchanged; they are the "Draw, Waves, Test, Publish" grouping the proposal named.
- **Saved state**: a "Saved" or "Not saved" chip by the title.
- **Problems**: a count beside the tabs ("No problems", "2 problems, 16 warnings") opens a panel on the right of the
  window from any tab; "Go to cell" opens the map with the cursor there; Close or Escape shuts it and gives the focus
  back. The route line (length, turns, waypoints, pads) stays under the tabs.
- **The toolbar** is in three groups: Level (the name), Edit (Undo, Redo), Save (Save, the main button, and Download
  level file); the map's own tool group is named Draw.
- **Not changed, flagged:** some warnings end in a plan reference such as "(C11)", from the game's rule texts
  (`@scd/game-core`); the UX1 test does not catch it (no full stop in it). A sweep of those texts is for UX7.

### 5.2 Player

**A top bar on every screen except during play (P3, P4).** Big picture buttons: Home (house), My progress (star),
Settings (cog), plus the child's avatar. During a game the game's own pause and exit stay as they are. Every screen
uses the same centred column.

**Home, reordered (P1, P2).**
1. **Continue** first, as today, when there is a saved game.
2. **The big adventure**: one large tile per map, with the map's planet picture and its route drawn, and a big Play.
3. **Challenges**: smaller picture tiles (the challenge art already exists: `ui/challenge-*.png`).
4. **Mini games**: one picture tile per game.
Saved games moves into the top bar's Home screen as a "Saved games" tile only when there are any.

**Picture tiles for the games (P2).** Existing art covers part of it **[VERIFIED by listing `public/assets/`]**:
Rocket Countdown can use `activity/obj-rocket.png`, Alien Match an alien from `common/`. Flashcards and Word Lab
have no fitting picture; two new tile SVGs are drawn in the house style ([art/STYLE.md](../../art/STYLE.md)) and
rendered as the rest. Each tile keeps its name as text under the picture.

**The deck chooser (P6)** groups decks under subject headings (Maths, Phonics, Spelling) with the subject icons that
already exist (`ui/icon-maths.svg`, `icon-phonics.svg`, `icon-spelling.svg`).

**A grown-ups area (P5).** Settings shows the child's things (avatar, name, sound, Year). Resets and the tester code
move to "For grown-ups", behind a press-and-hold (3 seconds) on its button, which a young child is unlikely to do by
chance and which needs no reading or sums.

**My progress** uses the same column and a picture per subject; no data changes.

**Player foundations as built (UX5, 2026-12-28).**
- **The top bar** (`web/player/src/shell/TopBar.tsx`) on Home, My progress, Settings and Saved games, never on a
  game's or a map's own screens: Home, My progress and Settings as big buttons with a new picture each (a house, a
  star, a cog: `art/svg/ui-icons/icon-home.svg`, `icon-progress.svg`, `icon-settings.svg`, drawn for this phase) and
  their names under them, the screen it is on marked, and the child's avatar and name on the right. They are buttons,
  not links, as Home's were, so the remote and the keyboard reach them as before. Home lost its own My progress and
  Settings buttons and its avatar; My progress, Settings and Saved games lost their own Home buttons (the bar's does
  it). Saved games stays a button on Home until UX6's tiles.
- **One centred column**: those four screens sit in one column, 1,100 pixels at most, under the bar.
- **For grown-ups** (`settings/HoldButton.tsx`): Settings shows sound and the Wii Remote; the three resets and the
  tester code open only after "For grown-ups" is held for 3 seconds (mouse, finger, or Space or Enter held down),
  the button filling as it is held. A click or a quick Enter opens nothing. "Hide the grown-ups' settings" closes it.
  **[ASSUMPTION]** By the Wii Remote, A is a press, not a hold, so the grown-up uses the mouse or keyboard for it.

**Player Home as built (UX6, 2026-12-28).**
- **The order**: Continue (when there is a saved game), then **The big adventure** (one large tile per map: its
  picture, its name and a big Play), then **Challenges** (one picture tile per challenge, grouped per map as
  "Challenges on <map>", the map's name over them when there are several), then **Mini games** (was "Games"), then
  **Saved games** as a picture tile, shown only when the child has any games saved.
- **The pictures**: a challenge uses its `ui/challenge-<id>.png`, or the wave icon when it has none. The games:
  Mission Flashcards and Word Lab have new tiles drawn for this phase (`art/svg/ui-icons/tile-flashcards.svg`,
  `tile-word-lab.svg`); Alien Match uses the blob alien, Rocket Countdown `activity/obj-rocket.png`, Colony Run Nova
  running side-on. A game's picture plays too (the same press as Play); it is hidden from screen readers and from Tab,
  which have Play, but the Wii Remote's pointer can land on it.
- **The deck chooser**: the decks under their subjects (Maths, Phonics, Spelling, Grammar, then "More" for a deck
  whose topic names none), each subject's icon beside it (Grammar has none drawn yet).
- **One press**: every map's Play, every challenge and every game's Play is one Tab stop and one press from Home
  (`e2e/local/home-tiles.spec.ts`, at desktop and phone sizes, axe clean). Colony Run is on Home only in Wii Remote
  mode (PD1), so the journey without the remote does not reach it.

**My progress, Settings and the plain-words sweep as built (UX7, 2026-12-28).**
- **My progress**: the Maths and Spelling cards show from the start ("Not started yet." until their first
  question); the games played and the maps' bests are panels like Home's, each game with its tile picture; the
  badges earned come first on the shelf.
- **Settings**: "About me" first: the child's picture, name and school year, with "Change your school year on Home."
  (the year is changed on Home, as before).
- **Plain words**: the admin's plain-words test now also catches a bracketed code such as "(C11)" or "(S12)". The
  map editor's "endless waves are built from it (C11)" lost its code; the topic list's curriculum lines, generated
  from the plan, keep theirs in the contract and the admin shows them without (`web/admin/src/plainText.ts`).
- **The playtest and the owner's run-through** are in
  [docs/validation/ux7-playtest.md](../validation/ux7-playtest.md), for the end test on prod.

## 6. Decisions for the owner (one recommendation each)

| # | Decision | Recommendation |
|---|---|---|
| UD1 | Call them "questions" in the admin's text instead of "activities" | **Yes.** The code and API keep `activity` |
| UD2 | An admin Home page, "What needs you", as the first page | **Yes** |
| UD3 | Merge Aliens, Bosses and Astronauts into one Characters page with tabs | **Yes** |
| UD4 | Merge New activity and Draft with AI into one Add questions page with tabs | **Yes** |
| UD5 | Review and publish shows the real child's panel for each question | **Yes** |
| UD6 | A player top bar with picture buttons (Home, My progress, Settings) on every screen but play | **Yes** |
| UD7 | The grown-ups gate is a 3-second press-and-hold | **Yes** [PROPOSAL; a sum to solve is the alternative, but some 7-year-olds can do it] |
| UD8 | Read tile names aloud on tap or hover | **Not in this stage**: it needs new speech clips; backlog item |
| UD9 | Game tiles use existing art, plus two new SVGs (Flashcards, Word Lab) | **Yes** |
| UD10 | Build on `family`, as the games were; the schools platform takes the ideas later on `dev` through SCD tickets, never by merge | **Yes** |
| UD11 | Before-and-after screenshots for each gate, shown in chat, not committed | **Yes** |

## 7. Phases

Each phase is one gate, as before (build, run every local check, commit, push, CI green, gate summary, stop).

| Phase | What | Exit criteria |
|---|---|---|
| **UX0** | This scope, ADR-0063 | The owner answers §6 |
| **UX1** | Admin foundations: sticky full-height sidebar, page header, button set with reasons, plain-words sweep and its test, toasts, the unsaved guard on every form | Every admin page has the header; no plan reference in rendered text (test); axe clean on every page |
| **UX2** | Admin navigation: Home "What needs you", the regrouped sidebar, Add questions and Characters as tabbed pages, redirects from old links | Every old link lands on its new page (test); Home's counts match the pages they link to |
| **UX3** | Admin workflows: Review and publish with the child's panel and filters, All questions with search and kept filters, Question bank summary, Versions words, Games cards | A question of every type shows as the child sees it (test per type); the publish bar stays on screen |
| **UX4** | The level editor tidied: real tabs, saved state, problems panel, grouped toolbar | The level journeys pass unchanged; axe clean |
| **UX5** | Player foundations: the top bar, one centred layout, the grown-ups area | The top bar reaches Home, My progress and Settings from every non-play screen by keys alone; the resets are not reachable without the hold (test) |
| **UX6** | Player Home and choosers: Continue first, adventure, challenges and game picture tiles, the two new SVGs, the deck chooser by subject | A child's path to every game and map is one press from Home; journeys and axe pass at desktop and phone sizes |
| **UX7** | My progress and Settings polish; every Playwright journey and axe scan updated; a playtest with the children and a run-through by the owner of the admin | The playtest notes answered, as MG8's were |

## 8. Risks

| Risk | Answer |
|---|---|
| Moving pages breaks the owner's bookmarks and the tests' routes | Redirects from every old hash route, tested; journeys updated in the same phase |
| The children are used to today's Home | The playtest in UX7; the Play buttons keep their words |
| A merged page (Characters, Add questions) gets too long | Tabs, each one the old page unchanged inside |
| Home's counts need reads the admin API does not have | Checked in UX2; any new route is named at its gate, not added silently |
| Scope creep into features | §1 principle 7: no data, API or rule changes; anything else becomes a backlog item |

## 9. Out of scope

New features, new question types, data or API changes (beyond a read for Home's counts if UX2 shows one is needed),
reading names aloud (UD8), a dark/light theme, the schools platform's admin on `dev`, and the games' own screens
(MG8 settled them).
