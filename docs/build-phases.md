# Build phases

This file cuts the [execution backlog](plan/J-execution-backlog.md) into **sequential build phases**. Claude implements one phase at a
time; you review the code at the end of each phase (the *gate*) and approve it before the next one starts. It is the working order for
the build and supersedes the milestone ordering of [J §J.2](plan/J-execution-backlog.md#j2-milestones-and-dependencies) for execution
purposes. J stays the source for each task's scope, dependencies and "Done when"; this file holds the cut, the owner actions, the review
guide per phase and the gate log. Every J task is delivered by exactly one phase, or split across named phases
([Appendix A](#appendix-a-j-task--phase)).

**Way of working** **[CONFIRMED by owner, 2026-11-14]** (O-4, [spine S0.1](plan/00-spine.md#s01-way-of-working-confirmed-by-owner-2026-11-14)):
Claude builds in sequential phases and you review at each gate; work happens on `main`; Claude or you commit and push; deployment happens
only through GitHub Actions pipelines; the bootstrap root is the one thing you apply locally, with your existing bootstrap script.
The cut itself, the phase sizes and everything below not otherwise labelled are **[PROPOSAL]**.

Labels as in the plan: **[CONFIRMED]** spec · **[CONFIRMED by owner, 2026-11-14]** your chat decisions O-1…O-4 · **[PROPOSAL]** ·
**[ASSUMPTION]** · **[VERIFIED]** (source given) · **[UNVERIFIED]** (how to check given). Paths that exist are links; planned paths are in
backticks and are to be created.

> **Start here: [Phase 0 — Repository hygiene and pipeline trust](#phase-0--repository-hygiene-and-pipeline-trust).**

---

## Overview of all phases

"Owner" lists what only you can do. "Release" means you dispatch `release.yml` in the GitHub UI after approving the gate, read its
plan and approve the run's `prod-apply` deployment (one run, one approval, [ADR-0019](decisions/0019-single-release-run-with-approval.md);
until then it was `release.yml` then `apply.yml`, and older rows still say "dispatch apply"); nothing deploys on push.

| # | Phase | M | J tasks | Observable at the gate | Owner |
|---|---|---|---|---|---|
| **0** | **Repository hygiene and pipeline trust** ← start | M0 | M0-01, M0-02, M0-03, M0-05, M0-07 | `oidc-smoke` run prints the assumed-role ARN; ADR-0011 | GitHub env `prod` (and `prod-apply` or B-3 fallback); dispatch smoke; bootstrap apply; confirm local-writes table |
| 1 | Web workspace scaffold and push CI | M0 | M0-08a, M0-08b | Phaser rectangle in a local browser; green CI on push | Run `npm run dev` |
| 2 | Main root, certificate and DNS hand-off | M0/M1 | M0-04, M1-01, M1-02, M1-03 | Certificate `ISSUED` (read-only `describe-certificate`) | CAA/wildcard checks; 2 CNAMEs; dispatch interim pipeline |
| 3 | Static sites and the release pipeline, plan side | M1 | M1-07 (part 1), M1-10 (part 1) | Release run ends at "dispatch apply.yml with plan_run_id" | Dispatch release; read plan |
| 4 | Walking skeleton live | M1 | M1-10 (part 2), M1-11 (part 1) | `https://aliens.jackgl.com` shows the app shell | Dispatch apply; 2 alias records |
| 5 | Spike workflow and auth spike | M0 | M0-15, M0-10, M0-14 | ADR-0012; spike stack destroyed | Dispatch spike runs; sign up in managed login |
| 6 | DynamoDB and browser-audio spikes; spike tooling removed (**slimmed**: spikes skipped, [ADR-0021](decisions/0021-skip-remaining-spikes.md)) | M0 | ~~M0-13, M0-12~~ (skipped), M0-15 (end), M1-10 (part 3) | `spike.yml` and `spikes/` gone; G-5 (first rules) green | — |
| 7 | Python API skeleton | M1 | M1-09, M1-12 (part 1), M1-15 (part 1) | `pytest` + `ruff` green locally and in CI; identical zip hashes twice | — |
| 8 | Data, sign-in and functions deployed | M1 | M1-04, M1-05, M1-06 (part 1), M1-10 (part 4) | Test child signs up through managed login; operator signs in with TOTP | Release; operator account; test accounts |
| 9 | Same-origin API live | M1 | M1-06 (part 2), M1-07 (part 2), M1-08, M1-10 (part 5), M1-11 (part 2) | Every route 401 without a token on both hostnames; alarm e-mail | Release; confirm SNS |
| 10 | Fixed-timestep clock | M0 | M0-09 (M0-06 check) | Vitest: 60 steps per second at 30/60/144 Hz | — |
| 11 | Contracts and the TypeScript rules reducer | M1 | M1-12 (part 2), M1-13 | Vitest runs every M1 fixture | — |
| 12 | Python reducer mirror | M1 | M1-14 | pytest runs the same fixtures, same results | — |
| 13 | First game data | M1 | M1-23 | Game-data build + bounds file; G-15 refuses an oversized fixture | — |
| 14 | Battlefield slice (local) | M1 | M1-21 | Two-wave run playable in a local browser | Play it (maybe with the children) |
| 15 | Profile routes | M1 | M1-15 (part 2) | DOB-leak test green; `GET /api/me` with a token after release | Release |
| 16 | Runs and the session lease | M1 | M1-16 | moto tests for create/claim/takeover | — |
| 17 | The ops endpoint | M1 | M1-17 | Replay = `ALREADY_APPLIED`; DynamoDB Local tests green in CI | Release |
| 18 | Polly listening bake-off | M0 | M0-11 | ADR-0014; `content/listening-verdicts.json` | Listening sessions (adult + child) |
| 19 | Speech service | M1 | M1-18 | pytest: one Polly call per input; `sha256` matches | Release |
| 20 | Minimal admin app and seed | M1 | M1-19 | You preview, play and approve the clip on `admin.aliens.jackgl.com` | Release; run seed; approve clip |
| 21 | Player shell | M1 | M1-20 | Sign up → profile → Home on `aliens.jackgl.com` | Release |
| 22 | Learning panel and Play: the slice joined | M1 | M1-22 | Activity with Play mid-run, three tries, reward | Release |
| 23 | M1 demonstrated, playtest P1 | M1 | M1-24 | B3.2 "done when" walked on production; P1 notes | Playtest P1 |
| 24 | Roster and economy | M2 | M2-01 | Rapid buy/sell never goes negative | — |
| 25 | Targeting and support rules | M2 | M2-02 | One test per C5.4–C5.6 rule | — |
| 26 | Aliens, carriers and caps | M2 | M2-03 | Carrier releases per C6.3; caps hold in a stress wave | — |
| 27 | Bosses | M2 | M2-04 | Simulator and Vitest agree a baseline beats each boss | — |
| 28 | Meteor powers and determinism tests | M2 | M2-05, M2-10 | Boss wave identical at 30/60/144 Hz | — |
| 29 | Full run lifecycle ops | M2 | M2-06 | Every F §3.5 matrix cell has a fixture; both reducers pass | Release |
| 30 | Plausibility bounds and the fixtures gate | M2 | M2-07, M2-08 | Forged checkpoint refused; G-3 gates the release | Release |
| 31 | HUD, shop and battlefield keys | M2 | M2-09 | No per-frame React commits; keyboard-only and mouse-only | Try both |
| 32 | Saved games | M2 | M2-12 | Sixth open run refused; pruning beyond 50 | Release |
| 33 | Backup and restore runbook draft | M2 | M2-11 | Vault, plan and selection deployed; two-day recovery-point check as a follow-up | Release; later read-only check |
| 34 | First performance measurement, playtest P2 | M2 | M2-13 | AC-42 target written down; P2 notes | Measure on the children's laptop; P2 |
| 35 | Admin app shell | M3 | M3-01 | Operator in, player "not authorised" | Release |
| 36 | Activity lifecycle API | M3 | M3-02 | Stale draft 409; locked identity fields | Release |
| 37 | Interaction types I: picture and number select | M3 | M3-03 (part 1) | Answer vectors + keyboard tests for two types | — |
| 38 | Interaction types II: move, arrange, typed, two-step | M3 | M3-03 (part 2) | All six types pass vectors | — |
| 39 | Admin editor and preview-solve | M3 | M3-04 | One activity of each type published | Release; author six |
| 40 | Speech lifecycle and listening checklist | M3 | M3-05 | Approve disabled until played + ticked; G-14 live | Release |
| 41 | Templates | M3 | M3-06 | Snapshot tests per `(kind, version)` | — |
| 42 | Selection and bank status | M3 | M3-07 | Property test: no repeats, every slot filled | Release |
| 43 | Learning summaries | M3 | M3-08 | Replay leaves counters unchanged | Release |
| 44 | Withdrawal and VOID | M3 | M3-09 | Withdrawn → `VOIDED`, reward once | Release |
| 45 | Content phase C: worked records | M3 | M3-10a | ~17 activities, 12 clips approved | Review and approve clips |
| 46 | Content phase D: maths generators | M3 | M3-10b | Maths groups at threshold | Review rows |
| 47 | Content phase E: phonics | M3 | M3-10c | Phonics groups at threshold; every clip reviewed | Listening and approval |
| 48 | Content phase F: spelling | M3 | M3-10d | Spelling groups at threshold | Review and approval |
| 49 | Spreadsheet import (optional) | M3 | M3-11 | Second import creates nothing | Decide if wanted |
| 50 | Campaign data | M4 | M4-01 | 50 waves pass G-15; simulator green | — |
| 51 | Meteor offers | M4 | M4-02 | Grant never exceeds the cap | Release |
| 52 | Badges and planet eligibility | M4 | M4-03 | Each badge once | Release |
| 53 | Challenges | M4 | M4-04 | Challenge never touches best wave | Release |
| 54 | Endless | M4 | M4-05 | Nothing planned above interval 998 | Release |
| 55 | Resets | M4 | M4-06 | F §12.5 matrix per reset type | Release |
| 56 | Balance playtests P3 | M4 | M4-07 | Session notes; simulator run behind each change | Playtests |
| LD0 | Spikes: TypeScript bots, admin bundle, check run time | M | — (Gate M) | TS bots agree with the simulator; gzip and run time recorded | Agree the tolerance |
| LD1 | Design rules and the shared map module | M | — | One failing fixture per rule; published planets pass | — |
| LD2 | Planet document schema 2 and the player's map art | M | — | v1 and v2 parse; Moonbeam pixel-identical | Release |
| LD3 | Map editor, level file download and upload | M | — | Edit, save, download, upload round trip | Release (optional) |
| LD4 | Waves and wave sets: keyframes, fill-in, Vary | M | — | Same seed, same roll | — |
| LD5 | Test play with the bots | M | — | Known-bad levels fail for their reason | — |
| LD6 | The publisher | M | — | Release stops overwriting `current.json`; parity with build-bounds | Release (infra) |
| LD7 | Publish, preview and versions | M | — | Draft → preview → publish → rollback on production | Release; end-to-end check |
| LD8 | Asset manifest and art sets | M | — | Every sprite through the manifest | Release |
| LD9 | Several planets in `current.json` | M | — | Old clients keep working | Release |
| LD10 | The Planets page | M | — | Release refused without 50 waves | Release |
| AM0 | Alien animation spike | M | — | Derived walk cycle beside the drawn one | Judge the frames |
| AM1 | The alien maker | M | — | A made alien plays in a preview | Release; approve an alien |
| LD11 | Routes in any direction | M | — | Four fixture maps render | Review art; release |
| LD12 | Real-renderer preview | M | — | A draft plays with no API call | Release |
| LD13 | Curve tools | M | — | hpMult from the curve | Release |
| LD14 | Make a map for me | M | — | 150 seeds: no blocking problem | Release; try it |
| LD15 | Make the waves for me | M | — | 40 seeds parse; tuned margins within 15 % on ordinary waves | Release; try it |
| LD16 | Get it ready | M | — | One button: save, checks recorded, Validate | Release; try it |
| LD17 | Copy from another level | M | — | Copied waves and challenges pass the rules on the new map | Release; try it |
| LD18 | Make the whole level for me | M | — | Made challenges parse and the competent player wins each at 0 % | Release; try it |
| LD19 | Levels by planet; copy and move a level | M | — | A copy owns its IDs and parses; a published level never moves | Release (one new route, R62); try it |
| LD20 | Make a planet for me | M | — | A theme makes a planet with approved pictures and its campaign level | Release; try it |
| LD21 | Make it all again | M | — | One button in the editor remakes a level's map, waves and challenges together; challenge astronauts follow map edits | Release; try it |
| LD22 | Maps instead of planets | M | — | Each map is its own adventure on Home, all open from the start; publish puts a map on Home | Release; restore the Moon; make Fire Planet its own map |
| LD23 | Home is a list of maps | M | — | One card per map: a drawing of the map, Play (its 50 waves), its challenges as small buttons | Release; look at Home |
| YG1 | School years and Easy or Hard | YG | — | A profile's school year picks its band; Hard plays the year above; no date of birth asked | Release; set each child's school year |
| YG2 | Grammar, and topics for Years 3 to 5 | YG | — | Topic tables for Years 3–5 (maths, grammar and punctuation, spelling); bands 8+ rotate maths, grammar, spelling | Review the topic tables |
| YG3 | AI drafting in the admin | YG | — | A year, a subject and a topic give OpenAI drafts that pass the activity checks; nothing reaches children unapproved | Release; draft and approve a few |
| YG4 | The first Year 3–5 questions | YG | — | Years 3, 4 and 5 each have enough approved questions for a game (bank status: not Blocked) | Draft and approve; play Year 2 Hard and Year 4 |
| AB1 | Alien abilities in the alien maker | AB | — | A made alien with armour and a heal plays in a preview and passes publish | Release; make and approve an alien with abilities |
| AB2 | The Boss picture kind and per-phase art | AB | — | A boss drawn and redrawn for each phase, with its walks, approved | Release; draw a boss |
| AB3 | Made bosses in the game | AB | — | A made boss plays in a preview with its phases, art and releases | — |
| AB4 | The boss maker and its balance check | AB | — | A boss that fails the C17.4 check is refused; one that passes is published | Release; make, check and publish a boss |
| AB5 | Made aliens and bosses in waves and on screen | AB | — | A level with a made boss and an alien with abilities is published and played | Release; play a boss wave |
| AS1 | Astronaut art: three levels, idle and action | AS | — | One drawing makes a level's idle loop and action; level 1 makes the shop cards | — (you draw one in AS3) |
| AS2 | Made astronauts in the game | AS | — | A test ruleset's made astronaut is bought, upgraded and fights in the preview, and the bots use it | — |
| AS3 | The astronaut maker and publish | AS | — | A made astronaut inside the bounds publishes; one better value than the six is refused with the reason | Release; make and publish an astronaut |
| AS4 | Made astronauts in levels | AS | — | A level offering a made astronaut passes the level checks, publishes and is played | Release; put your astronaut in a level and play it |
| AS5 | The shop on a tablet | AS | — | Six shop cards read in full from a 700 px to a 1920 px window, landscape and upright | Release; look at the shop on a tablet |
| 57 | Local database (**deferred**, ADR-0058) | M5 | M5-01 | Upgrade keeps queued ops | — |
| 58 | Offline queue (**deferred**, ADR-0058) | M5 | M5-02 | Playwright: offline then flush in order | Release |
| 59 | Offline preparation and audio cache (**deferred**, ADR-0058) | M5 | M5-03 | Network cut after "Ready offline": play continues | Release; try it |
| 60 | Divergence and recovery (**deferred**, ADR-0058) | M5 | M5-04 | F §11.3 scenario end to end | Release |
| 61 | Takeover and lease timing (**deferred**, ADR-0058) | M5 | M5-05 | "Play here instead?" only after a lapse | Release; two browsers |
| 62 | Version compatibility (after YG4, without the offline queue; ADR-0058) | M5 | M5-06 | `PROTOCOL_UNSUPPORTED` keeps the queue | Release |
| 63 | Hard-case scenarios (**deferred**, ADR-0058) | M5 | M5-07 | Every automatable I §I.4 case green in CI | — |
| 64 | Asset pipeline and manifest | M6 | M6-01a | The existing art loads through the manifest | Release |
| 65 | Battlefield art | M6 | M6-01b | Every D10.2–D10.7 row integrated and polished | Review art in the game |
| 66 | Interface art and combat sounds | M6 | M6-01c | Every D10.8–D10.10 row final, sounds and app icons made | Review art; approve sounds and font |
| 67 | Performance against the budget | M6 | M6-02 | Measurement meets the C14 target | Measure |
| 68 | Keyboard and accessibility pass | M6 | M6-03 | Keyboard-only journeys + axe clean | — |
| 69 | Scoped CI role | M6 | M6-04 | Release with the scoped role; table delete denied | Bootstrap apply |
| 70 | Restore drill | M6 | M6-05 | Runbook entry with time and result | Run the drill |
| 71 | Rollback rehearsal and game-data lock | M6 | M6-06 | Earlier release re-published; G-8 refuses an edit | Dispatch rollback |
| 72 | Monitoring proof, runbooks and README | M6 | M6-07, M6-08 | Three alarm e-mails (one test, two real failures); each runbook followed once | Follow runbooks |
| 73 | Acceptance pass, playtest P4 | M6 | M6-09 | Every AC has evidence | Playtest P4; browsers |
| 74 | Data-freeze release | M6 | M6-10 | Freeze release tagged; guard enforcing | Release; tag |
| MG0 | More games: decisions, ADR-0061, contracts, routes reserved | MG | — | The registry and play schemas validate and are held to `limits.json` | Review the scope and ADR-0061 |
| MG1 | Plays: start, answers, finish; speech and resets | MG | — | A play's answers, judged again by the server, add to `SUM#` in one transaction; a second device is fenced | Release |
| MG2 | The game registry and the admin Games page | MG | — | Make it for me fills a game from published questions and approved pictures; publish writes `games/<v>.json` and moves its own pointer | Release; make and publish one game |
| MG3 | Home's game row, My progress per game, Mission Flashcards | MG | — | A deck is played; a missed card comes back in the deck; a known card is due on a later day | Release; play it |
| MG4 | Alien Match, with the `card` picture kind | MG | — | 6 or 8 pairs; a made pair counts in the record, a wrong turn-over does not | Release; draw cards; play it |
| MG5 | Rocket Countdown, with the `rocket` picture kind | MG | — | The rocket always launches; Years 1–2 get the longer countdown | Release; draw a rocket; play it |
| MG6 | Word Lab: spell it | MG | — | The existing spelling questions are played by catching letter aliens | Release; play it |
| MG7 | Word Lab: punctuate and fix it (PUNCTUATE type) | MG | — | A PUNCTUATE question is drafted, approved and played; both checkers agree on its fixtures | Release; write and approve a few; play it |
| MG8 | Keys and accessibility over the four games; playtest | MG | — | Each game played to the end by keys alone; axe clean | Playtest with the children |
| UX0 | Intuitive UI: scope, decisions UD1–UD11, ADR-0063 | UX | — | The owner answers the decisions | Review the scope |
| UX1 | Admin foundations: sidebar, page header, buttons with reasons, plain words, toasts, unsaved guard | UX | — | No plan reference in rendered admin text (test); axe clean | Review screenshots |
| UX2 | Admin navigation: Home "What needs you", 9 links in four groups, tabbed Add questions and Characters | UX | — | Every old link lands on its new page (test) | Release; use it |
| UX3 | Admin workflows: Review and publish as the child sees it, question search, bank summary, Games cards | UX | — | A question of every type shows as the child sees it (test per type) | Release; review some drafts |
| UX4 | The level editor tidied | UX | — | Level journeys pass unchanged; axe clean | Release; edit a map |
| UX5 | Player foundations: top bar, one layout, the grown-ups area | UX | — | Top bar works by keys from every non-play screen; resets need the hold (test) | Release |
| UX6 | Player Home and choosers: picture tiles, adventure first, decks by subject | UX | — | Every game and map one press from Home; journeys and axe at desktop and phone sizes | Release; watch a child choose |
| UX7 | Polish, journeys and axe updated, playtest | UX | — | The playtest notes answered | Playtest with the children |

Reading the table: phases 0–9 build the platform and a deployed walking skeleton (a page, sign-in and an API that refuses strangers)
before any game code is large. Phases 10–23 build the M1 slice layer by layer, each reviewable on its own. Phases 24 onwards follow J's
milestone order M2 → M3 → M4 → M5 → M6 ([B §B3.3](plan/B-scope-and-decisions.md#b33-milestone-path)); since phases are strictly
sequential, "M2 and M3 in parallel" becomes "M2 first, then M3". **[PROPOSAL]**

---

## How we work

### The loop for every phase

| Step | Who | What |
|---|---|---|
| 1. Start | Claude | Reads this file's entry for the phase and each task's row in [J §J.3](plan/J-execution-backlog.md#j3-the-backlog). Says which owner actions are needed and when. |
| 2. Build | Claude | Implements on `main` in small commits (conventions below). Tests first where the phase says so. Runs every local check that exists at that point. Never runs `terraform apply` on the main stack; `fmt`, `validate`, `init -backend=false` and read-only AWS calls are fine. |
| 3. Push | Claude or you | Pushing to `main` runs **CI checks only** (`.github/workflows/ci.yml`, from Phase 1). CI never assumes the AWS role and never deploys. |
| 4. Stop at the gate | Claude | Writes a gate summary in the reply and in the [gate log](#gate-log): what changed, commits since the last gate, how to run the tests, what to look at, open questions, owner actions still due. Then stops. |
| 5. Review | You | Follow the phase's "How to review this phase" and [J §J.4.3](plan/J-execution-backlog.md#j43-how-to-review-a-phase-proposal). Ask anything; Claude explains. |
| 6. Fix | Claude | Requested changes land as follow-up commits on `main`; you re-review only those. |
| 7. Approve | You | Record date, commit SHA and notes in the gate log. Then dispatch any release the phase needs. ADRs written in the phase move from `Proposed` to `Accepted`. |

Deployments are always **manual workflow dispatches** in the GitHub UI (`gh` is not authenticated on your machine; authenticating it
later also works: `gh workflow run release.yml -f ref=main`). Until Phase 4, the interim pipeline
[tf-apply-destroy-env.yml](https://github.com/jacklavelle286/space-tower-defence/blob/61160df0788cabc79f387f68e6713af878c172e3/.github/workflows/tf-apply-destroy-env.yml) (deleted in Phase 4) was the deployment path; in Phase 4, `release.yml` then
`apply.yml` (two dispatches, [H §H.7.1](plan/H-infrastructure-and-delivery.md#h71-decisions) W-4). From the end of Phase 4
([ADR-0019](decisions/0019-single-release-run-with-approval.md), backlog B-3, H.7.1 W-5) a release is **one** `release.yml` run:
it plans, waits for your approval on the `prod-apply` environment (Review deployments, after reading the plan), then applies,
publishes, smoke-checks and records in the same run. Wherever a later phase says "dispatch the release and apply", that means
this one run and its approval. **[PROPOSAL]**

**Push-triggered CI** (`.github/workflows/ci.yml`, to create in Phase 1): runs on `push` to `main`, with `permissions: contents: read`
only, no `id-token`, no environment, so it cannot assume the CI role. It runs the same checks as the release's `checks` job that need no
AWS. This is an addition to [H §H.7](plan/H-infrastructure-and-delivery.md#h7-workflows-what-replaces-the-two-copies), whose four
workflows stay `workflow_dispatch` only; it matches I's "every push" test runs ([I §I.2.1](plan/I-validation.md#i21-test-levels)).
**[PROPOSAL]**

### Local toolchain and how tests run on your machine

| Tool | Local | CI / AWS | How the gap is handled |
|---|---|---|---|
| Node | 24 via nvm **[CONFIRMED by owner, 2026-11-14]** | 24 (`setup-node` reads `.nvmrc`) | Same everywhere. `nvm use` in `web/`. |
| Python | 3.12.3 **[VERIFIED]** ([spine S0](plan/00-spine.md#s0-verified-starting-point)) | 3.14 (`setup-python` reads `.python-version`; Lambda `python3.14`) | CI on 3.14 is the authority. Locally, `api/` tests run on 3.12: `ruff` is configured with `target-version = "py312"` until you install 3.14, so no syntax newer than 3.12 slips in, and the code then runs on both. Lambda zips are built with `pip --python-version 3.14 --platform manylinux_2_28_aarch64 --only-binary=:all:` ([H §H.9.2](plan/H-infrastructure-and-delivery.md#h92-build-rules-that-keep-the-plan-honest)), which downloads 3.14 wheels whatever the local interpreter is. Installing 3.14 (e.g. `uv python install 3.14`, no root needed) is optional and recommended before Phase 15; then `target-version` moves to `py314`. **[PROPOSAL]** Whether every pinned dev package installs on 3.12 is **[UNVERIFIED]**; Phase 7 finds out. |
| DynamoDB Local | not available (no Docker or Java) **[VERIFIED]** ([I §I.2.2](plan/I-validation.md#i22-the-order-the-tools-arrive-in)) | service container in CI (G-13) | Tests marked `ddblocal` are skipped locally and run in CI; moto covers the rest locally. |
| Web tests | `npm test` in `web/`: every package in one run, without the tests tagged `slow` (about 18 s) **[CONFIRMED by owner, 2026-12-07]** | `npm run test:all` (everything, about 65 s) | The eight `slow` tests (whole campaigns, golden replays, 2,000 random waves, 150 generated maps, made challenges; tagged in `web/vitest.tags.ts`) run in CI on every push and in every release (G-2). Claude runs `npm test` while building and `npm run test:all` before each commit. `npm test -w <package>` still runs one package in full. |
| Playwright | installs its own Chromium via npm | Chromium in CI | Works locally without Docker. |
| Terraform | 1.17.2 **[VERIFIED]** ([common.auto.tfvars.json](../infrastructure/envs/common.auto.tfvars.json)) | 1.17.2 exact | `fmt`, `validate`, `init -backend=false` locally; `plan` locally only with read-only credentials; never `apply` on the main stack. |
| AWS CLI | your profile for this account | OIDC role | Read-only calls locally (e.g. `describe-certificate`, `head-bucket`). The Polly bake-off's `SynthesizeSpeech` creates nothing ([D §D9.1](plan/D-ux-and-content-operations.md#d91-milestone-0-listening-spike-before-any-phonics-authoring)). Every call that is *not* read-only is in the next table. |

### Local AWS writes that are not deployments

The rule is "read-only AWS calls from the laptop are fine; everything that changes infrastructure goes through a pipeline"
([spine S0.1](plan/00-spine.md#s01-way-of-working-confirmed-by-owner-2026-11-14)). The calls below change something in the account
but are not deployments: data, users, alarm states, or (for the restore drill) scratch tables outside Terraform. Each one has a plan
basis. **You confirm this list once, at the Phase 0 gate** (owner action 6); anything not on it needs a new row and your approval at
the gate where it first appears. **[PROPOSAL]**

| Phase | Call (who runs it) | What it changes | Plan basis | Label |
|---|---|---|---|---|
| 0 | Test-bucket clean-up, **only** in the fallback case (bucket exists but is not in any state): `aws s3 rb --force` (you) | Deletes a throwaway bucket and its objects | One-off **break-glass**, recorded as a line in ADR-0011. The preferred path is the interim pipeline (import, then apply), which needs no local write; see Phase 0 owner action 5 | **[PROPOSAL]** |
| ~~6~~ | ~~`spikes/ddb-transactions/capture.py` (you)~~ | Withdrawn: the DynamoDB spike was skipped ([ADR-0021](decisions/0021-skip-remaining-spikes.md)); this write never happens | — | — |
| ~~8, 72~~ | ~~`cognito-idp admin-create-user` for the operator, `test-player-1`, `test-player-2`, `test-operator`; `admin-add-user-to-group` (operator into `admin`); `admin-set-user-password --permanent` (test players)~~ | Withdrawn: these four accounts, their passwords and the operator's `admin` membership are created by the release ([infrastructure/main/accounts.tf](../infrastructure/main/accounts.tf), [ADR-0022](decisions/0022-accounts-in-terraform.md), owner decision 2026-11-15) | — | — |
| 8, 72 | `cognito-idp admin-delete-user` for the self-signed-up test child (you), per [docs/runbooks/operator-accounts.md](runbooks/operator-accounts.md) section 4 | One self-signed-up test user in the player pool | [I §I.2.10](plan/I-validation.md#i210-test-accounts-and-test-data) (AC-01 sign-up test) | **[PROPOSAL]**; for approval at the Phase 8 gate |
| 8 onwards, on need | Account recovery and disabling per the runbook (sections 5 and 6): `admin-set-user-password` (a child's or your own reset; the AC-02 drill on `test-player-2`, then back to its SSM value), `admin-set-user-mfa-preference` (lost authenticator), `admin-user-global-sign-out`, `admin-disable-user` / `admin-enable-user`, `admin-remove-user-from-group`, `admin-delete-user` (you) | One user's password, MFA setting, sessions, enabled flag or `admin` membership | [E §E.7.1](plan/E-architecture.md#e71-design-summary) admin-only recovery; [docs/runbooks/operator-accounts.md](runbooks/operator-accounts.md) | **[PROPOSAL]**, new in Phase 8; for approval at the Phase 8 gate |
| 9, 72 | `cloudwatch set-alarm-state` on one alarm (you) | An alarm's state, until its next evaluation | [I §I.2.9](plan/I-validation.md#i29-manual-and-operational-tests) alarm delivery; AC-40 | **[PROPOSAL]** |
| 72 | `lambda invoke` of `player-api` with a malformed event (you) | Nothing persistent; produces one function error and log lines | I §I.3 AC-40 step 2 | **[PROPOSAL]** |
| 20, 45–48, 51 | `scripts/seed_content.py` (dry run, then real) (you) | Create-only conditional writes to the `content` table | [H §H.13.3](plan/H-infrastructure-and-delivery.md#h133-procedures-docsrunbooksrestoremd-to-create) operator data procedures | **[PROPOSAL]** |
| 70 | Restore drill ([restore.md §E](runbooks/restore.md#e-the-drill-phase-70-then-quarterly)): `start-restore-job` of each table's latest vault recovery point to a scratch table; the fencing rehearsal `restore_copy.py bump-generations --apply` on the **scratch** `game` table; then `delete-table` on the scratch tables (you) | **Creates and deletes DynamoDB tables outside Terraform** (not just data); writes SESSION items in the scratch table only; nothing written to a live table | [H §H.13.3](plan/H-infrastructure-and-delivery.md#h133-procedures-docsrunbooksrestoremd-to-create), [H §H.13.4](plan/H-infrastructure-and-delivery.md#h134-restore-drill-ac-39) | Approved by the owner in chat, 2026-12-08 |
| 33 onwards, on need | A real restore per [docs/runbooks/restore.md](runbooks/restore.md) procedures A–C (you): restore to a scratch table, `scripts/restore_copy.py --apply` (copies chosen `U#<sub>` items back, raising `SESSION.generation`; to create before Phase 70), `--bump-generations` (B.5), create-only copies into `content` (C.2); B.3's `terraform state rm` is break-glass with an ADR | Player or content items in the live tables; scratch tables outside Terraform; state (B.3 only) | [H §H.13.3](plan/H-infrastructure-and-delivery.md#h133-procedures-docsrunbooksrestoremd-to-create) | Approved at the Gate F review, 2026-11-17 |
| 42b | `bedrock create-foundation-model-agreement` for `anthropic.claude-opus-5-5` in eu-west-2 (you; ran 2026-11-16) | Accepts the model's AWS Marketplace offer once for the account; needed before any Claude call (calls were refused with 403 until it was accepted) | [ADR-0031](decisions/0031-gate-p-picture-library-and-generation.md) Bedrock checks | Approved at the Gate P review, 2026-11-16 |
| 42b | `secretsmanager put-secret-value` on `space-tower-defence-prod-openai-api-key` (you; once, then on each rotation), per [docs/runbooks/openai-key.md](runbooks/openai-key.md) | The OpenAI API key's value (a new secret version). Terraform creates the secret without a value so the key never enters state; picture-gen answers `not_set_up` until this runs | [ADR-0031](decisions/0031-gate-p-picture-library-and-generation.md) "Provider: OpenAI" (owner decision 2026-11-16) | Approved at the Gate P review, 2026-11-16 |
| 74 | F-8 pre-freeze test data removal (you) | Player data and users that are not test accounts or the canary | Proposed mechanism: the in-app whole-profile reset (Phase 55) signed in as each affected account, then `admin-delete-user` for accounts that should not survive; no direct table writes. Anything else is written up as a dry-run-first script and added here before it runs | **[PROPOSAL]** |

Phase 69's denied-delete check uses `iam simulate-principal-policy`, which is read-only and so is not in this table.

### Phase sizes and split gates

J sizes an L task at 1–2 weeks and an M at 2–4 days ([J §J.1.2](plan/J-execution-backlog.md#j12-effort-scale-assumption)). A gate
should be reviewable in about one to two hours, so the phases below have **two gates, `a` then `b`**, each with its own gate summary,
gate-log row and approval. The phase number, its J tasks and its exit criteria stay as written; part `a`'s gate checks only what `a`
built, and part `b`'s gate checks the whole exit list. A release is dispatched after `b` unless the table says otherwise. **[PROPOSAL]**

| Phase | Part a | Part b |
|---|---|---|
| 3 | `static_site` module; `scripts/plan_guard.py`, `scripts/scan_dist.py` and their tests | `release.yml` plan side (`config`, `checks`, `build`, `plan`) and `plan.yml` |
| 6 | One gate (slimmed, [ADR-0021](decisions/0021-skip-remaining-spikes.md)): `spike.yml` and spike roots removed; G-5 (first rules) | — |
| 8 | Both tables, audio bucket, `lambda_function` ×4 with roles, release build job (release and apply after `a`) | Both Cognito pools (the trigger function already exists) and the operator/test accounts (release and apply after `b`) **Superseded 2026-11-15: the split is not used; Phase 8 ships as one release inside Gate A ([Gate bundles](#gate-bundles-owner-decision-2026-11-15)).** |
| 9 | `http_api`, `/api/*` behaviour, G-12, route smoke, full `config.json` (release and apply after `a`) | `monitoring`, SNS, alarms in `lambda_function`, the G-5 alarm rule, G-13 (release and apply after `b`) |
| 11 | Schemas, limits, fixtures | Reducer and canonicaliser |
| 14 | Headless simulation and snapshot tests | Phaser scene and `GameBridge` |
| 16 | `POST`/`GET /api/runs` (G7) | Session lease routes (`PUT`/`DELETE /api/session`) |
| 17 | Check order (duplicate, fence, revision) and the non-answer ops | `SUBMIT_ATTEMPT` outcomes and rewards, retry, G5 `ddblocal` tests |
| 21 | `config.json` load, PKCE, `ownerSub` check, profile, Home | Serial queue and sync chip |
| 24 | Buy and upgrade | Sell, refund and caps |
| 26 | Catalogue and traits | Carriers, splitters and caps |
| 29 | `METEOR`, `DISMISS_SLOT` | `COMPLETION_OFFER`, `FINISH_RUN`, `CHOOSE_ENDLESS`, `ABANDON`, best wave |
| 36 | Draft and validate | Publish, retire, withdraw, audit |
| 39 | Editors for the Phase 37 types | Editors for the Phase 38 types |
| 41 | Generator framework and snapshots | Publish check and materialisation |
| 42 | Selection algorithm | Bank-status page |
| 46, 47, 48 | One gate per age band: age 5, age 6, age 7 (three gates, `a`/`b`/`c`; J already orders them so) | — |
| 54 | `game-core` scaling | Server block planning |
| 57 | Store schema and upgrade | Durability rule and online-only banner |
| 58 | Queue and flush | Web Lock, identity checks, sign-out |
| 59 | Pack download and readiness | Audio cache |
| 60 | Option (a) | Option (b) and the recovery download |
| 63 | pytest cases | Playwright cases |
| 65 | One gate per D10 group, D10.2 to D10.7 (six gates, `a`…`f`), if the polish list is long | — |
| 66 | One gate per D10 group, D10.8 to D10.10 (three gates, `a`…`c`); favicon, app icons and font go with `a` | — |
| 73 | AC evidence | Browser matrix and P4 |

Optional: ADR-0001…0010 can move out of Phase 0 into a small docs-only gate `0b` straight after it, if Phase 0's diff feels too big.
The overview table keeps one row per phase; the gate log gets one row per part.

### Commit messages

| Rule | Example |
|---|---|
| Subject: `P<nn> <area>: <imperative summary>`, at most 72 characters. Areas: `infra`, `ci`, `web`, `core`, `player`, `admin`, `shared`, `api`, `contracts`, `data`, `content`, `docs`, `tools`. | `P03 infra: add static_site module with OAC and SPA function` |
| Body: why (one or two lines), the J task IDs, and the checks run. | `Delivers M1-07 part 1. Checks: terraform fmt/validate, plan_guard tests.` |
| One concern per commit; tests in the same commit as the code they test. | — |
| Decisions: the ADR goes in the same commit as the change that made the decision ([J §J.6.1](plan/J-execution-backlog.md#j61-what-and-why-proposal)). | `P05 docs: ADR-0012 auth spike results` |
| Gate M phases have no number: the subject starts `PLD<n>` or `PAM<n>` (the Stage M entries were committed as `P57 docs`, before this row). | `PLD0 core: C17.1 bots in game-core` |
| Gate commits: `P<nn> docs: gate summary` updates the gate log; your approval edit is `P<nn> docs: gate approved`. | — |
| Claude's commits end with a `Co-Authored-By:` trailer naming Claude. Never commit secrets, tokens, `.terraform*` folders or clip audio. | — |

### What "done" means

A **task** is done when its "Done when" in J holds and J's definition of done holds
([J §J.1.3](plan/J-execution-backlog.md#j13-definition-of-done-for-every-task-proposal)). A **phase** is done when all of these hold:

1. Every task (or task part) the phase lists meets its "Done when", or the gate log says which part moved to a named later phase and why.
2. The phase's exit criteria below are observable: a passing suite, a page, a pipeline run, a deployed URL, a recorded file.
3. CI on `main` is green at the gate commit.
4. Anything deployed went through a pipeline. The bootstrap root is the only local apply.
5. New decisions are ADRs; README, runbooks and the [unverified register](#phase-5--spike-workflow-and-auth-spike) are updated.
6. You have reviewed and approved the gate, recorded in the [gate log](#gate-log).

### Two things to settle before Phase 0 starts

Both are settled.

| Item | State | Outcome |
|---|---|---|
| The plan edits in `docs/plan/` and `docs/art/` were modified but not committed | **Settled** | Committed as `1812208` "docs: plan v0.3, design doc and build phases", so the first gate's diff contains only Phase 0. |
| `art/` and `web/player/public/assets/` were untracked | **Settled** | Committed as `bc454c2`: `art/` (minus `review/`, which [.gitignore](../.gitignore) ignores), `web/player/public/assets/`, the gallery and `tools/art/`. All 352 catalogue entries are drawn in-repo as SVG ([asset catalogue](art/asset-catalogue.json)); the ChatGPT prompt route is superseded. Phase 1 must not overwrite `web/player/public/assets/`. |

---
## Gate bundles (owner decision, 2026-11-15)

From Phase 7 on, phases are reviewed in bundles, not one by one. Each bundle ends with one gate: a gate-log row, a release
through the one-run pipeline ([ADR-0019](decisions/0019-single-release-run-with-approval.md)) and the owner's review. Inside a
bundle Claude carries on from phase to phase and stops only when an owner action or decision is needed. Each phase's own
entry below still says what it builds, how to test it and what to look at.

| Gate | Phases | What the owner reviews |
|---|---|---|
| A | 7–9 | API skeleton, tables, sign-in pools and functions deployed; API live behind sign-in at `/api/*` |
| B | 10–14 | The game engine locally: clock, rules reducer (TypeScript and Python), first planet data, a playable battlefield slice |
| C | 15–19 | Server side of a run: profiles, runs and the session lease, the ops endpoint, Polly checks, speech service |
| D | 20–23 | First playable slice live: admin seed, player shell, learning panel with Play; playtest P1 |
| G | 35–39 | Admin shell, activity API, the six interaction types, editor and preview-solve |
| H1 | 40–42 | Speech lifecycle, templates, selection |
| P | 42a–42b | Picture library: upload, and generate in the house style with Claude on Bedrock; approve before use ([ADR-0026](decisions/0026-picture-library-generate-and-upload.md)) |
| I | 45–48 | Content: worked records, maths, phonics, spelling (49, spreadsheet import, only if the owner asks) |
| E | 24–28 | Roster, targeting, aliens, bosses, meteor powers |
| F | 29–34, 43–44 | Run lifecycle, plausibility bounds, HUD and shop, saved games, backup runbook, learning summaries, withdrawal; playtest P2 |
| J | 50–56 | Campaign, meteor offers, badges, challenges, endless, resets; playtest P3 |
| M | LD0–LD13 + alien maker (new, about 16) | **Level and planet designer, all three tiers** (maps, pads, waves, wave sets, backgrounds, decorations, bot checks, tester preview, file export, then runtime publish; new planets with art, tile sets, campaign, unlock and Home choice; routes turning any direction, real-graphics test play, difficulty-curve tools) ([ADR-0032](decisions/0032-admin-level-designer-gate-m.md), [scope](plan/scope-level-designer.md)). Phase entries in [Stage M](#stage-m--level-and-planet-designer-gate-m-phases-ld0ld13-am0am1) |
| L | 64–74 | Art and sound polish, performance, accessibility, scoped CI role, drills, monitoring, acceptance P4 (without AC-30..34), data freeze: **launch, online only** |
| K | 57–63 | **After launch.** Offline: local database, queue, audio cache, divergence, takeover, versions, hard cases; AC-30..34 accepted here |

Order reworked by the owner on 2026-11-15: content before game systems, offline after launch
([ADR-0024](decisions/0024-content-first-offline-after-launch.md)). Rows are in build order. Phase 69 and Phase 71 no longer
wait for Phases 63 and 62. Gate M added by the owner on 2026-11-16 ([ADR-0032](decisions/0032-admin-level-designer-gate-m.md)): level and planet
designer (all three tiers) after J and before L; launch waits for all of it.

## How each phase is described

Every phase has the same fields: **Goal** (one sentence) · **Why now** · a field table (J tasks, in scope, out of scope, files, depends on,
owner actions, tests and how to run them, what gets deployed and how to see it, exit criteria, risks) · **How to review this phase**
(concrete things to look at, then the one or two concepts worth learning). File paths that exist are links; planned paths are in
backticks and are to be created. Task scope, risks and "Done when" are not repeated in full: open the task's row in
[J §J.3](plan/J-execution-backlog.md#j3-the-backlog).

---

## Stage A — Foundations and the walking skeleton (phases 0–9)

### Phase 0 — Repository hygiene and pipeline trust

> **This is the phase to start with.**

**Goal.** Make the repository safe to build in and prove that GitHub Actions can assume the CI role with a narrowed, correct trust.

**Why now.** Nothing can deploy until the OIDC trust matches the subject GitHub actually sends (blocker BL-1,
[B §B7](plan/B-scope-and-decisions.md#b7-genuine-blockers)). It is mostly platform work, your strongest area, so the first gate is
quick and sets the review rhythm before application code arrives ([J §J.4.2](plan/J-execution-backlog.md#j42-the-first-build-phase-hygiene-oidc-trust-and-the-bootstrap)).

| Field | Detail |
|---|---|
| J tasks | M0-01 (what is left), M0-02, M0-03, M0-05, M0-07 |
| In scope | `.gitignore` check against [H §H.16](plan/H-infrastructure-and-delivery.md#h16-gitignore-to-create-before-the-first-git-add-infrastructure); `CLAUDE.md` with project conventions; docs index; ADR folder, template, index, ADR-0001…0010 (already accepted decisions) and ADR-0011 (OIDC outcome); `.nvmrc` and `.python-version`; trust fix and artefacts bucket in the bootstrap root; Phase 0 test-bucket clean-up; removing the interim workflow's `destroy` action |
| Out of scope | Any `infrastructure/main` resource (except the temporary test-bucket import in owner action 5, only if the bucket exists outside any state); any application code; the scoped CI policy (Phase 69); env keys for the main stack (Phase 2) |
| Files | [.gitignore](../.gitignore) (already ignores `.terraform-*/`, which covers `infrastructure/bootstrap/.terraform-prod/` **[VERIFIED]**; add `release.tfvars.json`, `*.local`, `.vscode/` from H.16); `CLAUDE.md`; `docs/README.md` (index: plan, build phases, decisions, runbooks, releases, validation, art); `docs/decisions/README.md`, `docs/decisions/0000-template.md`, `docs/decisions/0001-…` to `0011-…`; `.nvmrc` (`24`), `.python-version` (`3.14`); [README.md](../README.md) (links); [common.auto.tfvars.json](../infrastructure/envs/common.auto.tfvars.json) (`trusted_subs`, only if the smoke test prints something else, plus `prod-apply` if reviewers exist); `infrastructure/bootstrap/artifacts.tf` (B-6, beside the module call in [bootstrap/main.tf](../infrastructure/bootstrap/main.tf)); [bootstrap/outputs.tf](../infrastructure/bootstrap/outputs.tf) (bucket name output); [tf-apply-destroy-env.yml](https://github.com/jacklavelle286/space-tower-defence/blob/61160df0788cabc79f387f68e6713af878c172e3/.github/workflows/tf-apply-destroy-env.yml) (drop `destroy` and `confirm`); [oidc-smoke.yml](../.github/workflows/oidc-smoke.yml) (unchanged unless the run shows a problem) |
| Depends on | The plan commit (see "Two things to settle") |
| Owner actions | (1) GitHub → Settings → Environments: create `prod` with deployment branches "selected: `main`" **before** the first run; note whether required reviewers can be added. Then one of three branches ([J §J.4.2](plan/J-execution-backlog.md#j42-the-first-build-phase-hygiene-oidc-trust-and-the-bootstrap) outcome table, [H §H.7.1](plan/H-infrastructure-and-delivery.md#h71-decisions) W-3/W-5): **(1a)** reviewers available and you want one dispatch: also create `prod-apply` with deployment branch `main` and you as required reviewer; Claude adds its subject to `trusted_subs`; **(1b)** environments available, no reviewers: `prod` only (the two-dispatch default); **(1c)** environments unavailable on this plan/visibility: no environment, Claude sets `trusted_subs` to the fallback B-3 subject `repo:…:ref:refs/heads/main` and no job declares an environment. (2) Dispatch `oidc-smoke` on `main`; read the outcome table in [J §J.4.2](plan/J-execution-backlog.md#j42-the-first-build-phase-hygiene-oidc-trust-and-the-bootstrap). (3) Review Claude's bootstrap diff; run your bootstrap script's plan, then apply, locally. (4) Re-run `oidc-smoke` on `main`; dispatch it once from a throwaway branch (negative test) and delete the branch. (5) `aws s3api head-bucket --bucket testing-bucket-9489424594` (read-only). The test-bucket resource is already gone from [main.tf](../infrastructure/main/main.tf) **[VERIFIED]** (commit `f88439c`), so if the bucket still exists and is in state, dispatch the interim pipeline `plan` then `apply` (Terraform destroys a resource that is in state but not in code); if it exists but is **not** in state, prefer the pipeline: Claude commits the resource back (with `force_destroy = true`) plus an `import` block, you dispatch the interim `plan` then `apply` (import), then Claude removes both and you dispatch `plan` then `apply` again (destroy). Only if that is impractical, delete it by hand as a **break-glass** one-off and Claude records it as a line in ADR-0011 ([local writes table](#local-aws-writes-that-are-not-deployments)). (6) Read the [local AWS writes table](#local-aws-writes-that-are-not-deployments) and confirm it once; the confirmation goes in the gate log, including your yes or no to the Phase 6 `capture.py` row. |
| Tests and how to run | No code tests yet. Checks: `git check-ignore -v infrastructure/bootstrap/.terraform-prod/x` names the `.terraform-*/` rule; `git ls-files \| grep -c terraform-prod` prints 0; `terraform fmt -check -recursive infrastructure/`; your bootstrap plan output; the smoke run log searched for `eyJ` (finds nothing) |
| Deployed / how to see | Bootstrap only (your local apply): the updated trust policy and the artefacts bucket `263185198757-eu-west-2-prod-artifacts-bucket` ([H §H.5](plan/H-infrastructure-and-delivery.md#h5-bootstrap-changes-you-make-no-replacement-bootstrap) B-6). See them in the smoke log and with `aws s3api head-bucket` |
| Exit criteria | `oidc-smoke` on `main` prints the `sub` line and `arn:aws:sts::263185198757:assumed-role/space-tower-defence-prod-github-oidc/…`; the run from another branch is refused; the artefacts bucket exists; the test bucket returns 404; the interim workflow offers only `plan` and `apply`; ADR-0011 records the branch taken (1a, 1b or 1c), the subject(s), whether `prod-apply` exists and the bucket name; ten more ADRs exist, each one screen; the gate log records that M0-07 is accepted against the adjusted Done when (local Python 3.12, `.python-version` = 3.14, CI on 3.14; see [How we work](#local-toolchain-and-how-tests-run-on-your-machine)) until J's row is changed, and your confirmation of the local-writes table |
| Risks | A typo in the subject locks CI out (recoverable from your laptop); the environment created without its branch rule; the test bucket's removal destroys it on the next apply (its state carries `force_destroy = true`, so contents go with it — it was a throwaway); required reviewers unavailable (fine: two-dispatch default, D-13) |

**How to review this phase**

1. [.gitignore](../.gitignore): the `.terraform-*/` rule; that `.terraform.lock.hcl` and `*.tfvars.json` are *not* ignored; the new lines from H.16.
2. `CLAUDE.md`: does it say exactly what you agreed (O-4: phases, gates, pipelines only, bootstrap the only local apply, labels, layout)? Anything you would not want an assistant to do should be written there.
3. `infrastructure/bootstrap/artifacts.tf`: beside the module call, not inside it; public access block, BucketOwnerEnforced, SSE-S3, versioning, TLS-only policy, `prevent_destroy`, no `force_destroy`; lifecycle: multipart abort 1 day, `plans/` expiry 30 days.
4. Your bootstrap plan: an in-place update of the role's trust policy and new bucket resources; nothing replaced, nothing destroyed. Under branch 1c, no workflow file declares `environment:`; under 1a, `trusted_subs` has exactly two entries.
5. `trusted_subs` equals the printed `sub` character for character (owner ID and repo ID included).
6. The smoke run log: only the `sub` line, the caller identity, and no `eyJ` anywhere.
7. The negative test: the run from another branch stopped at the environment's branch rule (or at `AssumeRoleWithWebIdentity`).
8. [tf-apply-destroy-env.yml](https://github.com/jacklavelle286/space-tower-defence/blob/61160df0788cabc79f387f68e6713af878c172e3/.github/workflows/tf-apply-destroy-env.yml) (deleted in Phase 4): no `destroy`, no `confirm`, no `-destroy` flag left in the plan step.
9. ADR-0001…0010: each matches its spine section and says `Accepted`; ADR-0011 says `Proposed` until you approve this gate.

*Concepts worth learning:* how a GitHub **environment** changes the OIDC `sub` claim and adds branch rules (why naming one changes what IAM sees);
**tracked versus untracked** files in git (an ignore rule does nothing for a file already tracked).

---

### Phase 1 — Web workspace scaffold and push CI

**Goal.** Create the four front-end packages and a push-triggered CI that builds and tests them, with a Phaser scene mounted in a React page.

**Why now.** It removes the biggest front-end unknown (TypeScript 7 + Vite 8 + Phaser 4.2.1 + React 19 working together,
**[UNVERIFIED]** until tried), and the walking skeleton in Phases 3–4 needs a real build to publish. It needs no AWS.

| Field | Detail |
|---|---|
| J tasks | M0-08a, M0-08b; plus the push CI workflow (an addition, see [How we work](#how-we-work)) |
| In scope | npm workspaces `game-core`, `player`, `admin`, `shared`; Vitest in `game-core`; one React page per app; a Phaser scene drawing a rectangle in the player app with keyboard capture disabled; oxlint and `tsc -p` per package ([ADR-0013](decisions/0013-front-end-stack-versions.md)); a check that `game-core` imports no Phaser or DOM; `ci.yml` |
| Out of scope | Any game rule (the clock is Phase 10); routing, sign-in, API calls; deployment |
| Files | `web/package.json`, `web/package-lock.json`, `web/tsconfig.base.json`, `web/.oxlintrc.json`; `web/game-core/` (`package.json`, `tsconfig.json`, `vitest.config.ts`, `src/index.ts`, `src/purity.test.ts`); `web/player/` (`index.html`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/game/BootScene.ts`) — keeping the existing committed `web/player/public/assets/` untouched; `web/admin/` (Vite + React page); `web/shared/` (empty package with its import rule); `.github/workflows/ci.yml`; `docs/decisions/0013-front-end-stack-versions.md` |
| Depends on | Phase 0 (`.nvmrc`) |
| Owner actions | Run the app locally once (`npm run dev -w player`) and look at it |
| Tests and how to run | `cd web && nvm use && npm ci && npm run lint && npm run typecheck && npm test && npm run build`. `purity.test.ts` fails if any `game-core` source imports `phaser`, `react` or touches `window`/`document` |
| Deployed / how to see | Nothing deployed. Locally: `npm run dev -w player`, open the printed `localhost` URL, see the rectangle. CI: the push's run in the Actions tab is green |
| Exit criteria | Fresh clone → `npm ci && npm run build && npm test` green; the page shows the scene; adding `import 'phaser'` to `game-core` fails the check (try it, then revert); CI green on push; ADR-0013 lists exact versions |
| Risks | Version incompatibilities between TS 7, Vite 8 and Phaser 4 types; Phaser mounting twice under React strict mode; the scaffold overwriting `web/player/public/assets/` |

**How to review this phase**

1. `web/package.json`: the `workspaces` list and the root scripts; `package-lock.json` committed (it is what makes `npm ci` reproducible).
2. Each package's `package.json`: exact versions as in ADR-0013 and [H §H.17](plan/H-infrastructure-and-delivery.md#h17-version-pins); `game-core` has no `phaser` or `react` dependency.
3. `web/player/src/App.tsx`: Phaser is created inside an effect and destroyed in its cleanup. Ask Claude to show what happens in strict mode without the cleanup.
4. `BootScene.ts`: keyboard capture disabled (so the page's own keys keep working later).
5. `purity.test.ts`: would it actually fail? Make the bad import and run `npm test`.
6. `.github/workflows/ci.yml`: `on: push` to `main`; `permissions: contents: read`; no `id-token`, no `environment`, no AWS action.
7. `npm run build` output in `web/player/dist/`: hashed file names, and no hostname or account ID baked in (the build is environment-free; runtime values come from `config.json` later).

*Concepts worth learning:* **npm workspaces** (one lockfile, several packages that import each other by name);
**React effects and cleanup** (why strict mode runs them twice in development, and why a cleanup makes that harmless).

---

### Phase 2 — Main root, certificate and DNS hand-off

**Goal.** Give the main root its real structure and its first real resource, the us-east-1 certificate, issued through the pipeline with your validation records.

**Why now.** Distributions cannot be planned with aliases until the certificate is `ISSUED`, and validation waits on records only you can
create (BL-2). Doing it before the site phases means DNS propagation never blocks a review.

| Field | Detail |
|---|---|
| J tasks | M0-04, M1-01, M1-02, M1-03 |
| In scope | DNS hand-off runbook (record names, outputs, CAA and wildcard checks, never-touch rules); H.6 env keys in both env files and declared in **both** roots (B-5 in the bootstrap root, [main/variables.tf](../infrastructure/main/variables.tf) for main); `us_east_1` provider alias; `locals.tf`, `data.tf`, `outputs.tf`; module wiring; `certificate` module (both hostnames, DNS validation with a 30-minute create timeout); the interim pipeline's job `timeout-minutes: 60` |
| Out of scope | Distributions and buckets (Phase 3); Route 53 resources of any kind (never: DNS is yours, `prompt.md:822`) |
| Files | `docs/runbooks/dns-hand-off.md`; [common.auto.tfvars.json](../infrastructure/envs/common.auto.tfvars.json), [prod.tfvars.json](../infrastructure/envs/prod.tfvars.json); [bootstrap/variables.tf](../infrastructure/bootstrap/variables.tf); [main/variables.tf](../infrastructure/main/variables.tf), [main/provider.tf](../infrastructure/main/provider.tf), [main/main.tf](../infrastructure/main/main.tf); `infrastructure/main/locals.tf`, `data.tf`, `outputs.tf`; `infrastructure/modules/certificate/`; [tf-apply-destroy-env.yml](https://github.com/jacklavelle286/space-tower-defence/blob/61160df0788cabc79f387f68e6713af878c172e3/.github/workflows/tf-apply-destroy-env.yml) (timeout) |
| Depends on | Phase 0 (trust works; destroy action gone) |
| Owner actions | Supply `notification_email` and the two auth domain prefixes. DNS-2: `dig CAA jackgl.com`. DNS-3: read the apex CloudFront distribution's alternate domain names in its own account (read-only) for `*.jackgl.com`. Run the bootstrap plan locally: the Phase 2 declarations add nothing, but the Phase 0 artefacts bucket (not yet applied on 2026-11-15) shows as to-add; apply it now. Nothing changed or destroyed, no undeclared-variable warnings. Dispatch the interim pipeline `plan`, then `apply`; while the apply waits, read the two records with `aws acm describe-certificate --region us-east-1` and create both CNAMEs in your DNS account. Keep them forever |
| Tests and how to run | `terraform fmt -check -recursive infrastructure/`; `terraform -chdir=infrastructure/main init -backend=false && terraform -chdir=infrastructure/main validate`; bootstrap plan "No changes" with no undeclared-variable warnings |
| Deployed / how to see | The certificate (us-east-1), through the interim pipeline. `aws acm describe-certificate --region us-east-1 --certificate-arn …` shows `ISSUED`; the pipeline's `terraform output acm_validation_records` lists two records |
| Exit criteria | Certificate `ISSUED`; runbook filled in, including the CAA and wildcard results; both roots declare every env key |
| Risks | A CAA record without `amazon.com`, or a wildcard alias on the apex distribution in the other account **[UNVERIFIED]**: either stops the walking skeleton until resolved; ACM gives up after 72 h; the apply outliving the role session (hence the timeouts) |

**How to review this phase**

1. `modules/certificate/`: provider alias `aws.us_east_1` passed explicitly; both hostnames as SANs; no Route 53 resource; the validation resource's 30-minute create timeout.
2. `outputs.tf`: `acm_validation_records` gives name, type and value per record (what the runbook tells you to copy).
3. `variables.tf` in both roots: every key in the env files is declared; bootstrap-only and main-only keys say so in their descriptions.
4. `data.tf` holds only managed CloudFront policy lookups, nothing that reads your other account.
5. The runbook: the four record names, where each value comes from, DNS-1 to DNS-5 from [H §H.15.1](plan/H-infrastructure-and-delivery.md#h151-what-terraform-gives-you-and-what-you-create), and "never `allow_overwrite`".
6. The pipeline run: the plan was saved and the apply used that saved plan.

*Concept worth learning:* nothing new on the AWS side. On the delivery side: **one env file, two roots** — every key must be declared in
both or every run warns, which is why config changes in this repo always touch both `variables.tf` files.

---

### Phase 3 — Static sites and the release pipeline, plan side

**Goal.** Add both static sites to the main root and build the release workflow up to a saved, guarded plan, without applying anything.

**Why now.** The certificate is issued, so the distributions can be planned. Splitting the release workflow into a plan half (here) and
an apply half (Phase 4) keeps each review to one idea: "what will change" before "how it changes".

| Field | Detail |
|---|---|
| J tasks | M1-07 (part 1: sites without the `/api/*` behaviour), M1-10 (part 1: plan side) |
| In scope | `static_site` ×2: private bucket + OAC, CloudFront Function SPA fallback on the default behaviour only, response headers policy with the CSP owned by [H](plan/H-infrastructure-and-delivery.md), aliases on the issued certificate, no `custom_error_response`, protection flags on from the first apply (P26). `release.yml` jobs `config` (main only, `release_id`), `checks` (G-1, G-2, G-4 — whatever exists), `build` (both apps, G-6 asset scan, static archive to `static/<build-hash>/`, manifest to `releases/<release_id>/`), `plan` (`-detailed-exitcode` captured, plan guard G-7 in report mode, tarball to `plans/<run_id>/plan.tar.gz` with its SHA-256). `plan.yml` (manual plan-only drift check). `scripts/plan_guard.py` and its tests |
| Out of scope | `apply.yml`, publishing, smoke, DNS aliases (Phase 4); Lambda zips (Phase 8); the `/api/*` behaviour (Phase 9) |
| Files | `infrastructure/modules/static_site/`; [main/main.tf](../infrastructure/main/main.tf), `outputs.tf`; `.github/workflows/release.yml`, `.github/workflows/plan.yml`; `scripts/plan_guard.py`, `scripts/tests/test_plan_guard.py` (with three saved `terraform show -json` samples, [I §I.2.8](plan/I-validation.md#i28-infrastructure-checks)); `infrastructure/plan-guard.json` (`enforce: false`); `scripts/scan_dist.py` (G-6) |
| Depends on | Phase 1 (a build to publish), Phase 2 (issued certificate) |
| Owner actions | Dispatch `release.yml` with `ref=main`; read the plan in the run summary. Do **not** dispatch `apply.yml` yet: it does not exist |
| Tests and how to run | `python3 -m pytest scripts/tests` (plan guard: update passes, table replace and app-client delete listed, exit non-zero with `enforce: true`); G-6 test with a fixture `dist/`; `terraform validate`; `ci.yml` now also runs the script tests |
| Deployed / how to see | Nothing applied. The saved plan sits in the artefacts bucket: `aws s3 ls s3://263185198757-eu-west-2-prod-artifacts-bucket/plans/` (read-only) |
| Exit criteria | A release run on `main` ends with "dispatch apply.yml with plan_run_id = N"; the plan shows two distributions, two buckets, OAC, one CloudFront Function, one response headers policy and no `custom_error_response`; a dispatch from another branch fails in `config`; plan-guard tests green |
| Risks | Inputs interpolated into shell (W-9); the plan tarball missing `.terraform/` or the lock file (apply later refuses it); a CloudFront Function size limit **[UNVERIFIED]** |

**How to review this phase**

1. `static_site`: the bucket policy allows only this distribution's ARN through OAC; the function is attached to the default behaviour only.
2. The CSP and security headers: compare with H; no `unsafe-inline` scripts.
3. `release.yml`: every `${{ inputs.* }}` reaches shell through `env:`; runner `ubuntu-24.04`; Terraform version read from the env file; actions at the H.17 majors.
4. The plan step: `set +e … rc=$?` around `-detailed-exitcode`, and only exit code 1 fails.
5. The tarball: includes `.terraform/`, the lock file, the var files and the manifest; uploaded to S3, never `actions/upload-artifact`.
6. `scripts/plan_guard.py` and its three samples: would a table replace actually be listed?
7. `infrastructure/plan-guard.json`: the protected types include Cognito app clients (replacing one signs everyone out), even though none exist yet.
8. G-6: the forbidden-string list matches [H §H.10](plan/H-infrastructure-and-delivery.md#h10-quality-gates) and does not match the bare word "Polly".

*Concepts worth learning:* **GitHub Actions job graph** (`needs`, job outputs, why each job gets a fresh runner);
**why a saved plan must be applied by the same Terraform, providers and OS** (and so travels with its `.terraform/`).

---

### Phase 4 — Walking skeleton live

**Goal.** Finish the release (apply the saved plan, publish, smoke, record) and serve the app shells at `https://aliens.jackgl.com` and `https://admin.aliens.jackgl.com`.

**Why now.** It proves the whole delivery path end to end with almost no application risk, and it retires the interim pipeline so there
is exactly one way to deploy from here on.

| Field | Detail |
|---|---|
| J tasks | M1-10 (part 2: apply, publish, smoke, record), M1-11 (part 1: first release, alias records, first release entry) |
| In scope | `apply.yml` (download `plans/<plan_run_id>/`, verify SHA-256 and commit, apply the saved plan, capture outputs); publish: hashed assets first with immutable cache headers (only Vite's content-hashed bundles; the unhashed art copied from `player/public/assets/` gets `no-cache` until Phase 64 hashes it, [ADR-0013](decisions/0013-front-end-stack-versions.md)), then `config.json` (only `apiBase: "/api"` and the release ID for now), then `index.html` last with `no-cache`, no `--delete`; invalidation of `/index.html`, `/config.json` (and `/game-data/current.json` on the player site, P25); smoke: 200 on both hostnames and both `*.cloudfront.net` names, a deep link returns the app, `/missing.js` returns 404 not HTML; record: final manifest, `releases/latest.json`, tag `release-<release_id>` (that job alone gets `contents: write`), a line in `docs/releases/`; one concurrency group for `release.yml` and `apply.yml` (`terraform-prod`, shared by `release.yml` and `apply.yml`; H.7.1 W-6 names it `prod-release`); delete the interim workflow in the same commit |
| Out of scope | Any API or sign-in; alarms (Phase 9) |
| Files | `.github/workflows/apply.yml` (apply, publish, smoke, record jobs); `.github/workflows/release.yml` (header and summary comments only); [tf-apply-destroy-env.yml](https://github.com/jacklavelle286/space-tower-defence/blob/61160df0788cabc79f387f68e6713af878c172e3/.github/workflows/tf-apply-destroy-env.yml) (deleted in Phase 4); `scripts/publish_static.py` or equivalent shell steps; `scripts/smoke.py`; `docs/releases/README.md`, `docs/releases/<release_id>.md` |
| Depends on | Phase 3 |
| Owner actions | Dispatch `release.yml`, read the plan, dispatch `apply.yml` with the plan's run ID (the first release). From the second release on, a release is one run with an approval ([ADR-0019](decisions/0019-single-release-run-with-approval.md)): dispatch `release.yml`, read the plan, approve `prod-apply` under Review deployments. After the distributions exist, create A + AAAA alias records for both hostnames to the output distribution domains (alias target zone `Z2FDTNDATAQYW2`, CloudFront's; the records go in zone `Z015416730SXD3BLJNAR2`, profile `productivity-prod`), per the [runbook](runbooks/dns-hand-off.md#phase-4-alias-records-records-3-and-4); check the apex `jackgl.com` still answers as before |
| Tests and how to run | `python3 -m pytest scripts/tests` (smoke script against a recorded response set); the release's own smoke job |
| Deployed / how to see | Both sites: open `https://aliens.jackgl.com` (the Phase 1 page with the rectangle) and `https://admin.aliens.jackgl.com`; check the certificate in the browser; `curl -I https://aliens.jackgl.com/index.html` shows `cache-control: no-cache` |
| Exit criteria | Smoke green on both hostnames, not only `*.cloudfront.net`; tag `release-<release_id>` exists; `docs/releases/` has the entry; the interim workflow is gone; a stale plan (dispatch `apply.yml` with an old run ID after a newer apply) is refused |
| Risks | Publishing `index.html` before its assets (a blank page for a minute); a missing distribution ID silently skipping invalidation (must fail); alias records created before the distribution exists |

**How to review this phase**

1. `apply.yml`: it applies only `tfplan` from the tarball, after checking the digest and commit; no `plan` inside apply.
2. Publish order and headers: assets, then `config.json`, then `index.html`; no `--delete` anywhere.
3. Invalidation paths: exactly the entry points, never `/*`.
4. The tag job: the only one with `contents: write`.
5. Smoke: the 404 check would catch a distribution-wide error page rewriting missing files into `index.html` ([E §E.2.2](plan/E-architecture.md#e22-why-custom-error-responses-must-not-be-distribution-wide)).
6. The release entry: release ID, commit, plan run ID, what changed.
7. `git ls-files .github/workflows`: `oidc-smoke.yml`, `ci.yml`, `release.yml`, `apply.yml`, `plan.yml` only. (`spike.yml` appears temporarily in Phases 5–6 and is gone again at Phase 6's gate; `ci.yml` is this file's addition to H's list, see the open points.)

*Concepts worth learning:* **content-hashed assets and cache headers** (why hashed files can be cached forever and `index.html` never);
**why `index.html` goes last** (a browser that loads the new `index.html` must find every asset it names).

---

### Phase 5 — Spike workflow and auth spike

**Goal.** Answer the managed-login and token questions on a throwaway stack before any Cognito resource is built for real.

**Why now.** Phase 8 builds the real pools. If managed login cannot do username-only, auto-confirmed sign-up, you must decide the N-8
fallback ([B §B4](plan/B-scope-and-decisions.md#b4-where-this-plan-narrows-or-reinterprets-the-spec)) before that, not after.

| Field | Detail |
|---|---|
| J tasks | M0-15, M0-10, M0-14 |
| In scope | `spike.yml` (spike name from a choice list, `plan`/`apply`/`destroy`, backend key `spikes/<spike>/terraform.tfstate`, `environment: prod`); throwaway auth stack (player pool with pre sign-up trigger, operator pool with TOTP and `admin` group, a tiny HTTP API with a JWT authoriser whose Lambda logs the event and checks `zoneinfo.ZoneInfo("Europe/London")` on `python3.14`); every check listed in M0-10 and [E §E.7.5](plan/E-architecture.md#e75-main-risk-managed-login-sign-up), plus whether the chosen auth library verifies token signatures in the browser ([I §I.2.6](plan/I-validation.md#i26-front-end-tests-what-runs-where)); the unverified-facts register |
| Out of scope | Production pools; any player-facing UI |
| Files | `.github/workflows/spike.yml`; `spikes/auth-cognito/` (Terraform root, check notes); `api/tests/fixtures/authorizer/` (the captured event, redacted); `docs/decisions/0012-auth-spike.md`; `docs/decisions/unverified.md` |
| Depends on | Phase 0 (trust), Phase 4 (only one deploy pipeline besides this one). This order conflicts with [H §H.7](plan/H-infrastructure-and-delivery.md#h7-workflows-what-replaces-the-two-copies) ("never a destroy path once real resources exist") and J M0 (spikes before any M1 resource): the certificate, distributions and site buckets exist while `spike.yml` has a `destroy` action. Claude writes an ADR in this phase (next free number) recording the decision and its guard (the review check below), for your approval at this gate; the planner amends H §H.7 and J M0 to match, or the spikes move before Phase 2 (see open points) **[PROPOSAL]** |
| Owner actions | Dispatch `spike.yml` (`auth-cognito`: plan, apply); sign up a test child through managed login; sign in as an operator with TOTP; run the token checks Claude scripts in `spikes/auth-cognito/` (they call the spike API with your tokens; nothing is created); screenshot the cap message; dispatch `destroy`. If sign-up fails: decide N-8 at the gate |
| Tests and how to run | The spike's checks are manual and recorded; the captured event is replayed later as a pytest fixture (Phase 7) |
| Deployed / how to see | The spike stack, through `spike.yml` only, then destroyed. `aws s3 ls s3://prod-state-bucket-space-tower-defence/spikes/` (read-only) shows only spike keys |
| Exit criteria | ADR-0012 records each check with evidence; the spike stack's state is empty after `destroy`; the register lists every "Unverified items to check" row of A–J with the phase that settles it |
| Risks | Managed login unable to do the pool shape (owner decision N-8); `cognito:groups` serialised differently than expected in the authoriser event; forgetting to destroy |

**How to review this phase**

1. `spike.yml`: the `spike` input is a choice list, the working directory is built only from it, and the backend key always starts `spikes/`. Check that no input value, default or expression can make the backend key or the working directory resolve to `main/` or `infrastructure/main` (a `destroy` there would hit production); ideally a step fails the job if either does.
2. The spike's resource names start `space-tower-defence-spike-`.
3. The captured authoriser event: tokens removed; `cognito:groups` and `scope` shapes noted in the ADR (the router in Phase 7 depends on them).
4. ADR-0012: findings with evidence, not opinions; the 401-versus-403 answer for a token without the route scope.
5. The register: every row has a phase number; nothing settled is left unticked.

*Concepts worth learning:* **OAuth authorisation code flow with PKCE** (why a browser app cannot keep a client secret, and what the code
verifier proves); **access token versus ID token** (scopes live in the access token, which is the one the API accepts).

---

### Phase 6 — DynamoDB and browser-audio spikes; spike tooling removed

> **Slimmed (owner, 2026-11-15, [ADR-0021](decisions/0021-skip-remaining-spikes.md)).** The DynamoDB (M0-13) and browser-audio (M0-12)
> spikes are skipped. Remaining scope: delete `spike.yml` and `spikes/` (end of M0-15), and add `scripts/check_invariants.py`
> (G-5, first rules) with its tests, wired into `ci.yml` and `release.yml`. The cancellation shapes move to Phases 16 (G7) and 17 (G5),
> tested against DynamoDB Local in CI (G-13; `api/tests/fixtures/ddb/` starts in Phase 16), the `sha256` source to Phase 19, IndexedDB, persist, quota and autoplay to
> Phase 22 (ADR-0015 is written there). The table below is the original plan, kept for reference; only the G-5 and deletion parts apply.

**Goal.** Capture real DynamoDB transaction failures as fixtures, prove browser audio storage and offline playback, then delete every spike stack and the spike workflow.

**Why now.** The server code in Phases 7 and 15–17 classifies transaction cancellations, and the speech service (Phase 19) needs the
`sha256` source; both answers must be real before that code is written. Deleting `spike.yml` before any table or user pool exists
(Phase 8) means a workflow with a `destroy` action never coexists with children's data.

| Field | Detail |
|---|---|
| J tasks | M0-13, M0-12; the end of M0-15 (workflow and spike roots deleted); M1-10 (part 3: gate G-5 repository invariants, now that no workflow may contain `destroy`) |
| In scope | Throwaway table: G5-shaped `TransactWriteItems`, `CancellationReasons` per failure, `ReturnValuesOnConditionCheckFailure`, nested-map `SET` after `planets = {}`, reserved words; the same in moto. Throwaway bucket with CORS for `localhost`, one MP3 uploaded by Terraform with `checksum_algorithm = "SHA256"`; a small standalone page that fetches via a presigned GET, stores with `idb`, plays offline; `navigator.storage.persist()`, a quota error, a Web Lock; Safari `play()` after an awaited fetch; `HeadObject` with checksum mode. `scripts/check_invariants.py` (G-5) in `release.yml` and `ci.yml`, **with the first two G-5 rules only**: no `destroy`, `-auto-approve` or `update-function-code` in `.github/`, and no `custom_error_response` in modules. The rule "every `lambda_function` call has alarms" lands in Phase 9 (functions arrive in Phase 8 without alarms) and "both tables in the backup selection" in Phase 33; adding either earlier would fail every release in between |
| Out of scope | Production tables; the real audio module (Phase 22); the G-5 alarm rule (Phase 9) and backup rule (Phase 33) |
| Files | `spikes/ddb-transactions/` (Terraform root, `capture.py`, `test_moto_vs_real.py`); `api/tests/fixtures/ddb/`; `spikes/audio-idb/` (Terraform root, `page/`); `docs/decisions/0015-browser-audio-storage.md`; `scripts/check_invariants.py`, `scripts/tests/test_check_invariants.py`; deleted at the end: `.github/workflows/spike.yml`, every Terraform root under `spikes/` |
| Depends on | Phase 5 (`spike.yml`), Phase 1 (`idb` and Vite available) |
| Owner actions | Dispatch `spike.yml` apply for `ddb-transactions` and `audio-idb`. Run `capture.py` from your laptop against the throwaway table (it writes items to that table only; if you prefer every AWS write in CI, say so and `spike.yml` gains a `run` action). Generate the presigned URL locally (signing makes no AWS call); open the spike page in each browser the family uses; run `aws s3api head-object --checksum-mode ENABLED` (read-only). Dispatch `destroy` for both, then approve deleting the workflow |
| Tests and how to run | `pytest spikes/ddb-transactions` (moto versus the captured real responses); `python3 -m pytest scripts/tests` (each G-5 rule fed a small bad file) |
| Deployed / how to see | Two spike stacks, then destroyed. Browser notes or a short screen recording of offline playback in ADR-0015 |
| Exit criteria | Fixture files hold real cancellation responses for session-fence, revision and slot-status failures; the moto comparison test passes or documents each difference; ADR-0015 records the playback API, persist/quota behaviour and the checksum result (or the metadata fallback); every spike state under `spikes/` is empty; `spike.yml` and the Terraform under `spikes/` are deleted; `grep -rn -- 'destroy\|-auto-approve\|update-function-code' .github/` finds nothing and G-5 (its first two rules) is green |
| Risks | moto's cancellation reasons differ from the real service (that is why real ones are captured); autoplay rules block playback; a spike left undestroyed when the workflow is deleted (check the state keys first) |

**How to review this phase**

1. `api/tests/fixtures/ddb/`: real responses, with the `CancellationReasons` order matching the transaction's action order.
2. `test_moto_vs_real.py`: where moto differs, is the difference written down where Phase 16 will see it?
3. ADR-0015: which browsers were tried, and what happens in a private window (storage refused → online-only).
4. The checksum result: does `HeadObject` give the SHA-256 directly, or does `tts` need to store it as metadata?
5. `scripts/check_invariants.py`: each rule has a failing sample in its test; only the workflow-string and `custom_error_response` rules exist yet.
6. The S3 listing under `spikes/`: only empty states before the workflow is deleted.

*Concepts worth learning:* **DynamoDB transactions from the application's side** (all-or-nothing, and how a cancellation tells you which
condition failed); **IndexedDB** (a database in the browser per origin, asynchronous, cleared by the browser under storage pressure unless persisted).

---

### Phase 7 — Python API skeleton

**Goal.** Create the `api/` package with four function entry points, the shared helpers every handler will use, the route catalogue and reproducible Lambda zips, tested locally.

**Why now.** Phase 8 deploys the functions and needs real zips; the route catalogue must exist before the API (Phase 9) so the plan gate
and smoke test have something to compare against. The first pytest + moto tests arrive with the first Python code
([I §I.2.2](plan/I-validation.md#i22-the-order-the-tools-arrive-in)).

| Field | Detail |
|---|---|
| J tasks | M1-09, M1-12 (part 1: `contracts/routes.json`), M1-15 (part 1: `cognito_presignup` with the daily cap, fail closed) |
| In scope | `api/functions/{player_api,admin_api,tts,cognito_presignup}/`; `api/shared/` (data-access helper with `ConsistentRead` and `ExpressionAttributeNames`, error envelope, allow-list logger, route-key authorisation that denies unknown keys before any lookup); Powertools, ruff (`target-version = "py312"` locally, see [How we work](#local-toolchain-and-how-tests-run-on-your-machine)), pytest + moto; `scripts/build_lambdas.py` (arm64, 3.14 wheels, fixed timestamps, sorted entries); `contracts/routes.json` (R1–R30 from [G §2](plan/G-api-contracts.md#2-route-catalogue)); the pre sign-up handler (auto-confirm, cap in `SYS#SIGNUPS`, raise at the cap, never `autoConfirmUser=false`); Python job in `ci.yml` on 3.14 |
| Out of scope | Real route handlers (stubs answer catalogued routes with a `501` envelope **[ASSUMPTION]**); any deployment |
| Files | `api/requirements.txt`, `api/requirements-dev.txt`, `api/pyproject.toml` (tool settings) **[ASSUMPTION]**; `api/functions/*/handler.py`; `api/shared/`; `api/tests/unit/`; `scripts/build_lambdas.py`, `scripts/tests/test_build_lambdas.py`; `contracts/routes.json`; `.github/workflows/ci.yml` |
| Depends on | Phase 5 (authoriser event fixture), Phase 6 (spike tooling gone). No DynamoDB fixtures: the data-access helper is written against the documented response shapes and moto; real cancellation shapes are tested in Phase 17 ([ADR-0021](decisions/0021-skip-remaining-spikes.md)) |
| Owner actions | None beyond the review. Optional: install Python 3.14 (`uv python install 3.14`) |
| Tests and how to run | `cd api && python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements-dev.txt && pytest && ruff check .`; `python3 scripts/build_lambdas.py` twice, then `sha256sum build/*.zip` gives identical hashes |
| Deployed / how to see | Nothing. CI shows the Python job green on 3.14 |
| Exit criteria | pytest and ruff green locally (3.12) and in CI (3.14); a test proves an unknown route key is denied before any DynamoDB call (the fake records zero calls); the presignup test at the cap raises; two builds give identical zip hashes; `routes.json` has 30 entries, each with method, path, function, authoriser |
| Risks | A pinned dev package not installing on 3.12 **[UNVERIFIED]** (fall back to installing 3.14 locally); a missing arm64 wheel; non-reproducible zips (every release would show every function changing) |

**How to review this phase**

1. `api/shared/` logger: only allow-listed fields are ever written; ask Claude to show what happens to an unexpected field.
2. The router: the route key comes from the gateway event, and anything not in this function's allow-list is refused first.
3. The presignup handler and its tests: at the cap it raises; it never lets a user in unconfirmed.
4. `scripts/build_lambdas.py`: what makes the zip reproducible (file order, timestamps, permissions).
5. `contracts/routes.json` against [G §2](plan/G-api-contracts.md#2-route-catalogue): same routes, same authoriser per route.
6. A moto test: read one and ask "would this fail if the condition expression were wrong?"
7. `ci.yml`: the Python job uses 3.14; the local `ruff` target keeps the code 3.12-compatible.

*Concepts worth learning:* **pytest fixtures** (setup shared between tests, injected by name) and **moto** (an in-process fake of AWS APIs:
fast, but not a perfect copy, which is why DynamoDB Local runs in CI from Phase 9 (G-13) and checks the transaction code from Phase 16).

---

### Phase 8 — Data, sign-in and functions deployed

**Goal.** Deploy both tables, the audio bucket, both Cognito pools and the four functions through the release, and sign in through managed login for real.

**Why now.** The auth spike has answered the sign-up question and the zips are reproducible. Deploying data and identity before the API
keeps this gate to resources you review at expert speed, with protection flags on from the first apply (P26).

| Field | Detail |
|---|---|
| J tasks | M1-04, M1-05, M1-06 (part 1: `lambda_function` ×4 with stub handlers, per-function roles), M1-10 (part 4: Lambda build, content-hash upload, manifest, `lambda_artifacts`) |
| In scope | `dynamodb_table` ×2 (PITR, deletion protection, `prevent_destroy`, TTL attribute only on `game`); `private_bucket` for audio (CORS from the two origins, clips under `tts/v1/`); `cognito_pool` ×2 per ADR-0012 (player pool + trigger + cap; operator pool with TOTP and `admin` group; prefix domains; resource servers and scopes `game/play`, `ops/content`; PKCE clients); `lambda_function` ×4 (log group first, role beside function, zip by `s3_key` + hash, `player-api` timeout 25 s, `tts_*` variables to `tts` and `admin-api`, `tts` role with prefix-scoped `s3:ListBucket` on `tts/v1/*` and no `content` read); release build of four zips to `lambda/<key>/<sha256>.zip` with `If-None-Match: *`; `release.tfvars.json`; operator-accounts runbook |
| Out of scope | The HTTP API and the `/api/*` behaviour, alarms (Phase 9); any real handler logic |
| Files | `infrastructure/modules/dynamodb_table/`, `private_bucket/`, `cognito_pool/`, `lambda_function/`; [main/main.tf](../infrastructure/main/main.tf), `outputs.tf`; `.github/workflows/release.yml` (build job); `infrastructure/plan-guard.json`; `docs/runbooks/operator-accounts.md`; added 2026-11-15: [main/accounts.tf](../infrastructure/main/accounts.tf) (operator and test accounts, [ADR-0022](decisions/0022-accounts-in-terraform.md)) |
| Depends on | Phases 5, 6, 7 |
| Owner actions | Dispatch the release and apply. The release creates your operator login (in `admin`), `test-operator`, `test-player-1` and `test-player-2` ([I §I.2.10](plan/I-validation.md#i210-test-accounts-and-test-data); [ADR-0022](decisions/0022-accounts-in-terraform.md), owner decision 2026-11-15). Then, per [the runbook](runbooks/operator-accounts.md): read your one-time password from SSM, sign in through managed login, set a new password and enrol TOTP; the same for `test-operator`. Self-sign-up one test child through managed login, then `AdminDeleteUser` it |
| Tests and how to run | `terraform validate`; plan-guard report lists the new protected types; the release's checks |
| Deployed / how to see | Tables, bucket, pools, functions. Read-only: `aws dynamodb describe-table` (deletion protection, PITR), `aws cognito-idp describe-user-pool` (deletion protection `ACTIVE`, trigger), managed-login sign-up page on the player prefix domain |
| Exit criteria | A test child signs up and signs in through managed login; the operator signs in with TOTP; plan showed four functions with the E.6.4 roles; both tables and both pools have native deletion protection and `prevent_destroy`; the manifest lists four zips by hash |
| Risks | An app-client attribute change that forces replacement (the guard reports it); TTL enabled on the wrong attribute; IAM wider than E.6.4 |

**How to review this phase**

1. Each function's role against [E §E.6.4](plan/E-architecture.md#e64-per-function-iam): one table where possible, actions listed, no wildcards that are not needed.
2. `tts`: `s3:ListBucket` with an `s3:prefix` condition on `tts/v1/*`, no `content` table permission (P13).
3. Pools: callback and logout URLs are exactly the two hostnames; clients have no secret; scopes match `routes.json` authorisers.
4. Tables: `prevent_destroy`, deletion protection, PITR; `game` has the TTL attribute and nothing else expires.
5. The build job: zips uploaded by content hash; the manifest is the only thing that feeds `lambda_artifacts`; no `update-function-code` anywhere.
6. The runbook: how an operator is created and recovered, without a password ever in git or chat.

*Concept worth learning:* **artefact ownership** — Terraform owns Lambda code through the manifest's hash keys and the workflow owns static
files; nothing is owned twice ([H §H.9](plan/H-infrastructure-and-delivery.md#h9-artefact-ownership)). On the app side, how managed login
hands the browser a code that becomes tokens (seen for real here; the app uses it in Phase 21).

---

### Phase 9 — Same-origin API live

**Goal.** Put the HTTP API behind both distributions at `/api/*`, add monitoring, and prove that every route refuses a request without a token on both hostnames.

**Why now.** It completes the walking skeleton (page, sign-in, API) so every later phase can deploy real behaviour onto a path that already works.

| Field | Detail |
|---|---|
| J tasks | M1-06 (part 2: `http_api`), M1-07 (part 2: `/api/*` behaviour), M1-08, M1-10 (part 5: G-12, G-13, API smoke, full `config.json`), M1-11 (part 2: smoke on both hostnames, SNS, test alarm, sign-in checks) |
| In scope | `http_api`: payload 2.0, `$default` stage, access-log allow-list including `integrationLatency`, `integrationError`, `authorizerError` (P24), two JWT authorisers, every route from `routes.json` with its scope, explicit throttles, Lambda permissions; `/api/*` behaviour with `CachingDisabled` and `AllViewerExceptHostHeader`; `monitoring` (SNS + us-east-1 mirror, e-mail subscriptions, the H.14 alarms that exist now, alarms wired into `lambda_function`); G-12 (plan route keys equal `routes.json`); G-13 (DynamoDB Local service container in `checks`, one trivial `ddblocal` test); smoke iterating `routes.json` without a token on both distributions; `config.json` with pool IDs, client IDs, managed-login domains, `apiBase` |
| Out of scope | Real route behaviour (stubs until their phases) |
| Files | `infrastructure/modules/http_api/`, `infrastructure/modules/monitoring/`; `infrastructure/modules/static_site/`, `lambda_function/` (alarms); `.github/workflows/release.yml`; `scripts/check_route_keys.py` and tests; `scripts/smoke.py`; `scripts/check_invariants.py` and `scripts/tests/test_check_invariants.py` (G-5 rule "every `lambda_function` call has alarms", added in the same commit that wires the alarms); `api/tests/integration/` |
| Depends on | Phase 8 |
| Owner actions | Dispatch the release and apply; confirm both SNS subscriptions within 48 h; then [operator-accounts runbook section 7](runbooks/operator-accounts.md#7-phase-9-alarm-e-mail-and-one-signed-in-call-through-each-distribution): `set-alarm-state` on `api-5xx` and one CloudFront alarm (U-046), `get-stage` (U-045), one signed-in `GET /api/me` through each hostname and `*.cloudfront.net` name (U-042, U-044), one `DELETE /api/session` with a body (U-043); record the results and the release. Signed-in calls get the stubs' `501`, which fires the 5xx alarms: expected until real handlers land |
| Tests and how to run | `python3 -m pytest scripts/tests` (route-key check fails on a mismatching fixture); `pytest -m ddblocal` runs in CI only |
| Deployed / how to see | `curl -i https://aliens.jackgl.com/api/me` returns a 401 JSON body from the gateway, never HTML; the same on `admin.aliens.jackgl.com`; the release smoke summary lists 30 routes × 2 distributions |
| Exit criteria | Every H.8.6 smoke check green on both hostnames; every route 401 without a token on both distributions; G-12 and G-13 green; G-5's alarm rule green, and red on a test module call without alarms; both subscriptions confirmed and a test alarm e-mail received; `docs/releases/` entry |
| Risks | `source_arn` format for API Gateway permissions **[UNVERIFIED]**; bare `default_route_settings` meaning zero throttling **[UNVERIFIED]**; a CloudFront cache policy that drops the `Authorization` header |

**How to review this phase**

1. `http_api`: every route has an authoriser and a scope; there is no route without one; route keys keep `/api` (P3).
2. Throttles are explicit numbers, not module defaults.
3. Access-log format: only allow-listed fields, no headers, no bodies.
4. The `/api/*` behaviour: caching disabled, the origin request policy forwards everything except `Host`, and the SPA function is not attached to it.
5. Alarms: one `Errors` and one `Throttles` per function; CloudFront alarms in us-east-1 on the mirror topic; the new G-5 rule would catch a fifth function added without them.
6. `scripts/check_route_keys.py`: what it reads from `terraform show -json`, and its failing test.
7. `config.json` contents: identifiers only, no secrets.

*Concept worth learning:* **two layers of authorisation** — the gateway's JWT authoriser rejects a missing or wrong token before your code
runs, and the function still checks the route key and groups itself ([E §E.7.3](plan/E-architecture.md#e73-token-checks-gateway-versus-function)).

---
## Stage B — Game core and the M1 slice (phases 10–23)

The slice's scope is [B §B3.2](plan/B-scope-and-decisions.md#b32-side-by-side) and J's choices J-1 to J-3
([J, M1](plan/J-execution-backlog.md#m1--thin-vertical-slice-one-planet-two-waves-one-activity-with-play-cloud-save)). From here on most
phases are application code, so the review guides lean towards the software ideas rather than AWS.

### Phase 10 — Fixed-timestep clock

**Goal.** Write the simulation's clock as a pure, tested function that gives exactly 60 steps per simulated second at any frame rate.

**Why now.** It is the first real game code, it needs nothing but Vitest, and it is the best small place to learn what a good test looks
like before the reducer arrives ([J §J.5](plan/J-execution-backlog.md#j5-the-fixed-timestep-clock-m0-09-background-for-its-review)).

| Field | Detail |
|---|---|
| J tasks | M0-09; M0-06 re-check (`tools/sim` self-test still green) |
| In scope | Tests first, then `clock.ts`: integer accumulator in units of 1/60,000 s, 250 ms clamp, speed multiplier, `MAX = 30` steps per frame with the remainder discarded, zero steps while paused |
| Out of scope | The simulation itself; anything Phaser |
| Files | `web/game-core/src/clock.ts`, `web/game-core/src/clock.test.ts` |
| Depends on | Phase 1 |
| Owner actions | — |
| Tests and how to run | `cd web && npm test -w game-core`; `python3 -B tools/sim/selftest.py` prints "selftest: all checks passed" |
| Deployed / how to see | Nothing; the test output |
| Exit criteria | 60 steps per simulated second at 30, 60 and 144 Hz; a 2 s gap at 2x gives at most 30 steps and an empty accumulator; paused gives zero; the module imports nothing and never calls `performance.now()` |
| Risks | A float accumulator that passes at 60 Hz and fails at 144 Hz; tests that pass because they test the wrong thing |

**How to review this phase**

1. Read the tests before the code: do they say, in plain words, what the clock promises?
2. The 144 Hz test feeds the repeating 417/417/416 pattern, not `1000/144` floats ([J §J.5](plan/J-execution-backlog.md#j5-the-fixed-timestep-clock-m0-09-background-for-its-review)).
3. Change `MAX` to 31 or remove the discard: does a test fail? It should.
4. The function takes the elapsed time as an argument; nothing reads a real clock.
5. The commit order: the test commit came first and failed, then the code made it pass.

*Concepts worth learning:* the **fixed timestep** (same inputs, same steps, same result on any laptop) and **test-first** (write the
promise as a test, watch it fail, then make it pass).

---

### Phase 11 — Contracts and the TypeScript rules reducer

**Goal.** Define the M1 op schemas, shared limits and fixtures, and implement the reducer and the multiple-choice canonicaliser in TypeScript against them.

**Why now.** Every later layer (server mirror, ops endpoint, player sync) obeys this one set of rules; writing them first, as data and as
a pure function, means the server and client can be checked against the same files.

| Field | Detail |
|---|---|
| J tasks | M1-12 (part 2: schemas, limits, fixtures), M1-13 |
| In scope | JSON Schemas for the op envelope and the six M1 ops (`SAVE_PREP`, `START_WAVE`, `COMPLETE_WAVE`, `SUBMIT_ATTEMPT`, `DEFEAT`, `ABANDON`); TypeScript types generated from the schemas; the shared limits file; first op-sequence and answer fixtures; the reducer `(state, op) → new state or refusal` and the next-phase rule in `game-core`; the canonicaliser in `web/shared` for `MULTIPLE_CHOICE` (one string ≤ 64 characters, P6) |
| Out of scope | M2 ops; other interaction types (Phases 37–38) |
| Files | `contracts/schemas/`, `contracts/fixtures/ops/`, `contracts/fixtures/answers/`; `web/shared/src/limits.ts`; `web/game-core/src/rules/`; `web/shared/src/learning/canonical.ts` |
| Depends on | Phases 7 (routes catalogue), 10 |
| Owner actions | — |
| Tests and how to run | `cd web && npm test` runs every fixture sequence and answer vector; a payload with an unknown field fails schema validation |
| Deployed / how to see | Nothing |
| Exit criteria | Vitest runs every M1 fixture and produces the expected views and refusals; types come from the schemas, not hand-written twice |
| Risks | Fixtures written from the implementation's output instead of from [F §3](plan/F-state-and-data.md#3-run-state-machine) and the spine (they must come from the spec) |

**How to review this phase**

1. Pick one fixture file and read it as a story: starting state, ops, expected result. Does it match [F §3.3](plan/F-state-and-data.md#33-operations-the-only-ways-run-state-changes)?
2. The reducer never mutates its input; every refusal has a named reason.
3. The next-phase rule: one function that says what phase follows; no copy of it elsewhere.
4. `canonical.ts`: no `trim()`, `Number()` or case folding built-ins ([C §C20.1](plan/C-game-and-learning-design.md#c201-canonical-answers-one-normaliser-exact-equality)).
5. Schemas: `additionalProperties: false`; limits come from the shared file.

*Concepts worth learning:* the **reducer** (a pure function from state and action to new state; it is how the client decides whether an
op may exist at all) and **schemas as contracts** (one definition, checked on both sides).

---

### Phase 12 — Python reducer mirror

**Goal.** Implement the same M1 rules in Python and prove, with the same fixture files, that both reducers agree.

**Why now.** The ops endpoint (Phase 17) runs this mirror; agreeing now, on fixtures, is far cheaper than finding a disagreement in a live save.

| Field | Detail |
|---|---|
| J tasks | M1-14 |
| In scope | `api/shared/rules/` mirroring `game-core/src/rules/`; pytest loading `contracts/fixtures/` directly |
| Out of scope | Persistence; handlers |
| Files | `api/shared/rules/`, `api/tests/unit/test_rules_fixtures.py` |
| Depends on | Phases 7, 11 |
| Owner actions | — |
| Tests and how to run | `cd api && pytest tests/unit/test_rules_fixtures.py`; CI runs both suites |
| Deployed / how to see | Nothing |
| Exit criteria | pytest runs the same fixture files as Phase 11 with identical results |
| Risks | Integer and rounding differences between languages; a fixture "fixed" in one language only |

**How to review this phase**

1. Put the TypeScript and Python reducers side by side: same structure, same names, same refusal reasons.
2. Integer arithmetic only; no floats in credits or health.
3. The pytest reads the fixture files, it does not copy them.
4. Break one fixture's expected value: both suites must fail.

*Concept worth learning:* **shared fixtures as an executable specification** — two implementations, one set of examples, so neither can drift quietly.

---

### Phase 13 — First game data

**Goal.** Publish the first ruleset, the M1 challenge wave set, `current.json` and the bounds file through the release.

**Why now.** The battlefield (Phase 14) and run creation (Phase 16) should use real, versioned game data rather than ad hoc fixtures.

| Field | Detail |
|---|---|
| J tasks | M1-23; gate G-15 (wave-set action limit), brought forward from M4 because the first wave set appears here **[PROPOSAL]** |
| In scope | Ruleset (`mechanics` 1) and planet document with the M1 `CHALLENGE` wave set (J-1); `current.json`; the bounds-file build script; `load_bounds` in Python; G-15 test with an oversized fixture; create-only publish in the release |
| Out of scope | The 50-wave campaign (Phase 50) |
| Files | `game-data/ruleset/`, `game-data/campaign/`, `game-data/current.json`; `web/game-core/scripts/build-bounds.ts`; `api/shared/bounds.py`; `.github/workflows/release.yml` (game-data publish) |
| Depends on | Phases 9, 11, 12 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd web && npm test` (G-15 and campaign-shape tests); `cd api && pytest -k bounds`; `python3 -B tools/sim/selftest.py` |
| Deployed / how to see | `curl https://aliens.jackgl.com/game-data/current.json` returns the version pointers |
| Exit criteria | The release publishes the files create-only; `player-api` loads the bounds file via `load_bounds` in a test; version strings match `^[a-z0-9.-]{1,40}$` |
| Risks | Editing a published file in place (allowed before the freeze, but it should be a habit to add, not edit) |

**How to review this phase**

1. Compare the M1 numbers with `tools/sim/game_data.json`: where they differ, the commit says why.
2. The publish step refuses to overwrite an existing game-data object.
3. The bounds file is generated, never hand-edited.
4. G-15's oversized fixture is refused.

*Concept worth learning:* **versioned, immutable data files** — a run pins a version, so changing the game means adding a new file,
never editing the one a saved run uses ([spine S5.1](plan/00-spine.md#s51-pins-and-game-data)).

---

### Phase 14 — Battlefield slice (local)

**Goal.** Play the two-wave M1 run in a local browser: the real art, one route, a few pads, one class, one alien, a pause for the activity, completion and defeat.

**Why now.** It needs only the clock, the rules and the game data, not the deployed stack, so you can see and play the game long before
the first full slice release. A good moment to show the children ([B §B3.1](plan/B-scope-and-decisions.md#b31-two-different-things)).

| Field | Detail |
|---|---|
| J tasks | M1-21 |
| In scope | `game-core/src/sim/` (movement, firing, damage, wave flow, seeded RNG); Phaser scene drawing state only; `GameBridge` between React and Phaser; a local development entry that loads `game-data/` directly **[ASSUMPTION]**; the real art from `web/player/public/assets/` (already drawn, see [Phase 64](#phase-64--asset-pipeline-and-manifest)), loaded by path until the manifest exists |
| Out of scope | Sign-in, saving, the real learning panel (a placeholder "activity" pause stands in until Phase 22) |
| Files | `web/game-core/src/sim/`, `web/player/src/game/`, `web/player/src/game/GameBridge.ts` |
| Depends on | Phases 10, 11, 13 |
| Owner actions | Play it; optionally let the children try it |
| Tests and how to run | `cd web && npm test` (same seed and inputs → same post-wave snapshot); `npm run dev -w player` and open the battlefield |
| Deployed / how to see | Nothing deployed; local browser |
| Exit criteria | A two-wave run completes in the browser and a lost run reaches defeat; the snapshot test passes; `game-core` stays free of Phaser and DOM |
| Risks | Simulation logic leaking into the scene; React re-rendering every frame |

**How to review this phase**

1. The scene reads state and draws it; it decides nothing.
2. Randomness comes from a seeded generator passed in; no `Math.random`.
3. `GameBridge`: events out at most 10 per second; React does not re-render per frame.
4. The snapshot test: change one alien's speed and watch it fail.
5. Play with the browser's dev tools at a throttled CPU: it slows down rather than skipping (the clock's cap).

*Concepts worth learning:* **separating simulation from rendering** (the same rules can run in a test with no screen) and
**seeded randomness** (random-looking but repeatable).

---

### Phase 15 — Profile routes

**Goal.** Implement profile setup and the dashboard reads with the date of birth write-only and the age band derived in Europe/London.

**Why now.** Every other player route needs a profile, and the DOB rules are a privacy promise that is easiest to get right in a small handler.

| Field | Detail |
|---|---|
| J tasks | M1-15 (part 2) |
| In scope | `PUT /api/me/profile`, `PATCH /api/me/profile`, `GET /api/me` (optional `?sessionId=` for `activeElsewhere`, P16), `GET /api/planets`; age band with an injected clock; the AC-06 test cases ([I §I.3.1](plan/I-validation.md#i31-identity-and-ownership)) |
| Out of scope | Runs and sessions (Phase 16) |
| Files | `api/functions/player_api/`, `api/tests/unit/test_profile.py` |
| Depends on | Phases 7, 9 |
| Owner actions | Dispatch the release and apply (the routes go live behind the token check; token-level checks come with the player shell in Phase 21) |
| Tests and how to run | `cd api && pytest` |
| Deployed / how to see | Release smoke still 401 on every route without a token |
| Exit criteria | A test posts a known DOB and asserts it appears in no response body and no captured log line; the Europe/London birthday edge case passes |
| Risks | DOB leaking into an error detail or a log line |

**How to review this phase**

1. Search the handler and the logger for the DOB field name: it is written once and never read back into a response.
2. The clock is injected; tests set it to the eve of a summer birthday at 23:30 UTC.
3. Validation errors use the shared envelope and never echo input values.
4. `ConsistentRead` on the reads that need it.

*Concept worth learning:* **dependency injection for time** — passing "now" in, so a test can stand on any date.

---

### Phase 16 — Runs and the session lease

**Goal.** Create runs in one transaction, read them and their packs, and claim, renew and release the account-wide play session.

**Why now.** The ops endpoint (Phase 17) fences every op with the session generation and appends to a run; both must exist first.

| Field | Detail |
|---|---|
| J tasks | M1-16 |
| In scope | `POST /api/runs` (G7: lookup first, one transaction with `ConditionCheck PROFILE attribute_exists(pk)`, claim, run and slots; `takeover` and `409 TAKEOVER_CONFIRM_REQUIRED`; `409 CONTENT_VERSION_UNSUPPORTED`; `CONTENT_UNAVAILABLE{reason: PLANET_LOCKED}`), selection with threshold 1 (N-7), `GET /api/runs/{runId}`, `/pack`, `PUT`/`DELETE /api/session`; first `ddblocal` tests for G7 |
| Out of scope | Ops (Phase 17); takeover UI (Phase 61) |
| Files | `api/functions/player_api/`, `api/shared/selection/`, `api/tests/unit/`, `api/tests/integration/` |
| Depends on | Phases 12, 13, 15; G-13 (DynamoDB Local in CI, Phase 9). No captured fixtures: the Phase 6 spike was skipped ([ADR-0021](decisions/0021-skip-remaining-spikes.md)) |
| Owner actions | — (deployed with Phase 17's release) |
| Tests and how to run | `cd api && pytest` locally (moto); `ddblocal` tests run in CI |
| Deployed / how to see | Nothing new until Phase 17 |
| Exit criteria | moto tests: repeating a create returns the same run; a second session gets `ACTIVE_SESSION_ELSEWHERE` with `deviceLabel`; a claim on a terminal run gets `409 RUN_TERMINAL`; a create without a profile is refused; another player's `runId` is `NOT_FOUND`; CI's G7 integration test green |
| Risks | Mis-classifying a transaction cancellation. The G7 `ddblocal` tests are the first real-shape evidence; record the shapes they see as the first files in `api/tests/fixtures/ddb/` (ADR-0021). DynamoDB Local may still differ from the real service (U-060) |

**How to review this phase**

1. The create path: a lookup first, so a repeat returns the existing run without a second transaction.
2. The transaction's action list against [F §12.3](plan/F-state-and-data.md#123-transaction-composition-and-action-counts): count them.
3. Cancellation handling reads `CancellationReasons` by position, matching the shapes the G7 `ddblocal` tests record in `api/tests/fixtures/ddb/`.
4. `NOT_FOUND` for another child's run, never `FORBIDDEN` (no hint that it exists).
5. The lease: renew never falls back to claim.

*Concepts worth learning:* **idempotency** (doing the same request twice has the effect of doing it once) and the
**lease with a fencing token** (a numbered permission to write, so an old writer is refused even if it wakes up late).

---

### Phase 17 — The ops endpoint

**Goal.** Accept ordered op batches with revision checks, the session fence, duplicate detection and at-most-once rewards.

**Why now.** It is the one write path for run state; the player sync (Phase 21) and the learning panel (Phase 22) both depend on it.

| Field | Detail |
|---|---|
| J tasks | M1-17 |
| In scope | `POST /api/runs/{runId}/ops`: per-op order (a)–(i), G5 transaction, jittered retry, `recentOps`, per-op `outcome` (`VOIDED`, `NO_OP_VOIDED_SLOT`, `INCORRECT`, `RESOLVED_SUCCEEDED`, `RESOLVED_FAILED`, `DECLINED`; P18), HTTP status rules, one structured log line per op; `ddblocal` tests for G5 |
| Out of scope | M2 ops; `PROTOCOL_UNSUPPORTED` (Phase 62) |
| Files | `api/functions/player_api/`, `api/tests/unit/test_ops.py`, `api/tests/integration/test_g5.py` |
| Depends on | Phase 16 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest`; CI runs the integration tests |
| Deployed / how to see | Release smoke; behaviour is seen end to end in Phase 22 |
| Exit criteria | A replayed batch returns `ALREADY_APPLIED` with the original result; a wrong `expectedRevision` stops the batch and later ops are `NOT_PROCESSED`; the third wrong answer resolves `FAILED`; a correct one grants the reward exactly once |
| Risks | The duplicate check placed after the fence (breaks idempotency); retries that reuse a stale read |

**How to review this phase**

1. The order of checks (a)–(i) in [G §5](plan/G-api-contracts.md#5-the-ops-batch--post-apirunsrunidops-r11): duplicate check first.
2. Each op's transaction: session condition, revision condition, slot condition.
3. The log line: allow-listed fields only, one per op, `result` present (the `ops-rejected` alarm counts it).
4. The retry: re-reads before retrying, with jitter.
5. A test that sends the same batch twice concurrently (integration, CI).

*Concept worth learning:* **optimistic concurrency** — every write says which revision it expects, and the database refuses it if
someone else got there first.

---

### Phase 18 — Polly listening bake-off

**Goal.** Decide, by listening, which engine renders isolated phonemes and letter names, and which sounds may be published in isolation.

**Why now.** The speech service (Phase 19) hard-codes the engine selection and the SSML templates; this phase settles both
**[CONFIRMED by owner, 2026-11-14]** (O-1: Amy, generative, with `tts_phoneme_engine` decided here).

| Field | Detail |
|---|---|
| J tasks | M0-11 |
| In scope | A render script using the AWS CLI `SynthesizeSpeech` with exactly the canonical inputs the clip key will hash; the ~24-item test set on generative and neural; variants for risky sounds; other en-GB voices only where Amy fails on both engines ([D §D9.1](plan/D-ux-and-content-operations.md#d91-milestone-0-listening-spike-before-any-phonics-authoring)); an ignore line for the clip folder |
| Out of scope | The preview route (clips are re-rendered through it in Phases 19–20) |
| Files | `spikes/polly-listening/` (script, test set, SSML templates; clips ignored, never committed); [.gitignore](../.gitignore); `content/listening-verdicts.json`; `docs/decisions/0014-listening-bake-off.md` |
| Depends on | — (placed here because it de-risks Phase 19) |
| Owner actions | Run the render script with your credentials (creates nothing in the account); listen on speakers and headphones with a second adult, then the shortlist with one child; record scores |
| Tests and how to run | A small test that the script builds the same canonical input string the clip key will hash |
| Deployed / how to see | Nothing |
| Exit criteria | ADR-0014 records `tts_phoneme_engine` (`neural` unless generative passes), that Amy suits every kind, the frozen SSML templates; `content/listening-verdicts.json` has a verdict per sound (publishable · with small schwa · word-only) |
| Risks | Phonemes failing on both engines (fewer isolated sounds, or human recordings, the confirmed fallback); listening fatigue |

**How to review this phase**

1. The script's input strings are the canonical form, byte for byte, that Phase 19 hashes.
2. No clip files in git (`git ls-files spikes/polly-listening`).
3. The verdicts file's shape matches what G-14 will read.
4. The ADR says who listened and on what devices (no names needed).

*Concept worth learning:* **content addressing** — a clip's key is a hash of exactly what produced it, so the same input always finds the same clip.

---

### Phase 19 — Speech service

**Goal.** Serve approved clips to players by slot and render previews for operators, with clip keys that include voice and engine.

**Why now.** The admin approval path (Phase 20) and the Play button (Phase 22) both call it; the engine choice is now settled.

| Field | Detail |
|---|---|
| J tasks | M1-18; gate G-14 (speech definitions checked against `content/listening-verdicts.json`), brought forward because the first speech definition appears in Phase 20 **[PROPOSAL]** |
| In scope | `tts`: `POST /api/speech` (one consistent slot read under the caller's `sub`; clip from the slot's pinned clips map; `{clipKey, sha256, url (300 s), contentType, bytes}`; `503 SPEECH_UNAVAILABLE` on a missing object with one ERROR line for the metric filter) and `POST /api/admin/speech/preview` (synthesise only if absent, `PutObject If-None-Match: *`); `api/shared/clipkey.py`; engine by kind (`tts_engine` for WORD, INSTRUCTION, DICTATION; `tts_phoneme_engine` for PHONEME, LETTER_NAME); voice/engine allow-list in code; `tts_phoneme_engine` updated in [prod.tfvars.json](../infrastructure/envs/prod.tfvars.json) if ADR-0014 says `generative` |
| Out of scope | Admin pages (Phase 20); the client audio module (Phase 22) |
| Files | `api/functions/tts/`, `api/shared/clipkey.py`, `api/tests/unit/test_tts.py`; `scripts/check_speech_defs.py` and test (G-14) |
| Depends on | Phases 6 (`sha256` source), 16, 18 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest` (fake Polly client) |
| Deployed / how to see | Release smoke: both speech routes 401 without a token |
| Exit criteria | Preview of the same input twice calls Polly once; a changed `tts_engine` gives a different clip key and leaves approved bytes untouched; `sha256` equals the stored bytes' hash; another child's slot is `NOT_FOUND`; a missing clip returns 503 with the right log line |
| Risks | A missing object answered 403 instead of 404 if the `ListBucket` permission is wrong (checked in Phase 8's IAM) |

**How to review this phase**

1. `clipkey.py`: the exact inputs hashed, including voice, engine and format.
2. The player route never calls Polly (D-12, N-1).
3. The allow-list of voices and engines lives in code, with a test.
4. The presigned URL lifetime is 300 s and the response carries `sha256`.
5. G-14: a PHONEME definition for a `word-only` sound fails.

*Concept worth learning:* **the cache key is the identity** — because voice and engine are in the key, changing a setting creates new
clips instead of silently changing approved ones (O-1).

---

### Phase 20 — Minimal admin app and seed

**Goal.** Let the operator preview, play and approve the M1 clip and publish the M1 activity on `admin.aliens.jackgl.com`.

**Why now.** The slice needs one approved clip and one published activity, through the real paths (J-3).

| Field | Detail |
|---|---|
| J tasks | M1-19 |
| In scope | `admin-api`: speech draft and approve (definitions carry `kind`, `provider = polly`, `engine`, `voiceId`; approval records `clipKey`, `sha256`, render date), activity draft, validate and publish (subset); `scripts/seed_content.py` (dry-run by default, create-only) loading `ph-0102` and `phoneme-sh`; `web/admin`: operator sign-in, Speech page, Activity page |
| Out of scope | The full admin app (Phases 35–40) |
| Files | `api/functions/admin_api/`; `scripts/seed_content.py`; `content/seed/`; `web/admin/src/` |
| Depends on | Phases 8, 9, 19 |
| Owner actions | Dispatch the release and apply. Run the seed: dry run, then for real (it makes conditional writes to the `content` table from your laptop: data, not infrastructure **[PROPOSAL]**). Sign in as the operator; preview, listen, approve the clip; validate and publish the activity |
| Tests and how to run | `cd api && pytest`; `cd web && npm test -w admin`; `api/.venv/bin/python scripts/seed_content.py --profile space-tower-defence --dry-run` (dry run is also the default; `--apply` writes) |
| Deployed / how to see | `https://admin.aliens.jackgl.com`: sign in, Speech page, Activity page |
| Exit criteria | The approved version records the same `clipKey` as the preview; a second seed run reports "skipped, exists"; a player token is refused on every `/api/admin/*` route (401, never 2xx); an operator without `admin` gets `403 FORBIDDEN` |
| Risks | The seed overwriting (must be conditional); approving a clip that was never previewed |

**How to review this phase**

1. The approve handler refuses a speech version without a preview of the same draft revision.
2. The seed script: conditional writes, dry run by default, a clear report.
3. The admin sign-in uses the operator pool's client and the admin hostname's callback.
4. The group check happens in the function as well as the authoriser.
5. The admin bundle contains no Phaser (check the build output size and imports).

*Concept worth learning:* **draft → publish lifecycle** — drafts change freely, published versions never change, and a publish records
exactly which draft revision was reviewed.

---

### Phase 21 — Player shell

**Goal.** Sign in, set up a profile and reach Home on `aliens.jackgl.com`, with a serial, generation-stamped op queue and a sync chip.

**Why now.** The learning panel and the battlefield need a signed-in player and a way to send ops.

| Field | Detail |
|---|---|
| J tasks | M1-20 |
| In scope | `config.json` load; managed-login PKCE sign-in and sign-out; profile setup; Home; API client checking `ownerSub` before every request; serial queue with generation-stamped ops (online only); sync chip (`SYNCED`, `PENDING`, `RETRYING`, `AUTH_REQUIRED`); one page load = one account |
| Out of scope | Offline queue (Phase 58); takeover dialog (Phase 61) |
| Files | `web/player/src/` (app shell, routes, `sync/`, `api/`); `web/shared/src/api/` |
| Depends on | Phases 9, 11, 15 |
| Owner actions | Dispatch the release and apply; sign in as `test-player-1` |
| Tests and how to run | `cd web && npm test` (React Testing Library for the chip and queue with a fake transport) |
| Deployed / how to see | `https://aliens.jackgl.com`: sign up or sign in → profile → Home |
| Exit criteria | Sign up → profile → Home works on the real hostname; signing in as another child in a second tab makes the first tab stop and reload |
| Risks | Token refresh races; React re-rendering on every queue change |

**How to review this phase**

1. Where tokens live and how they are refreshed; nothing in `localStorage` that the plan does not allow.
2. The queue: one request in flight; every op stamped with the session generation.
3. The `ownerSub` check before each request.
4. The sync chip's copy against [D §D7](plan/D-ux-and-content-operations.md#d7-player-facing-copy-for-saving-sync-and-offline-states).
5. A component test: would it fail if the chip showed `SYNCED` while ops were pending?

*Concept worth learning:* **client state machines** — the sync chip is a small state machine; naming the states makes impossible
combinations impossible ([F §7](plan/F-state-and-data.md#7-client-sync-state-machine-per-account-client-only)).

---

### Phase 22 — Learning panel and Play: the slice joined

**Goal.** Join battlefield, panel, speech and saving: a run pauses for the activity, the child plays the clip, gets three tries and one reward, and a refresh keeps the attempts.

**Why now.** Every piece exists; this phase joins them into the M1 slice.

| Field | Detail |
|---|---|
| J tasks | M1-22 |
| In scope | Learning panel in `web/shared` (no Phaser), letters and words set in the self-hosted Andika reading font ([ADR-0013](decisions/0013-front-end-stack-versions.md)), greyed tries (D-8), feedback, reward, resume per phase; audio module with the Play rule **[CONFIRMED by owner, 2026-11-14]** (O-2: stored clip plays at once while `POST /api/speech` runs concurrently; otherwise wait, download, verify `sha256`, store, play; a different `clipKey` is logged and used next time); battlefield wired to the real run and ops |
| Out of scope | Other interaction types; offline |
| Files | `web/shared/src/learning/`, `web/shared/src/audio/`; `web/player/src/` (run screen) |
| Depends on | Phases 14, 19, 20, 21 |
| Owner actions | Dispatch the release and apply; play the run as `test-player-1` |
| Tests and how to run | `cd web && npm test` (panel and Play states with a fake transport and fake audio element) |
| Deployed / how to see | On `aliens.jackgl.com`: start the run, reach the activity, press Play, answer wrong twice, refresh, answer |
| Exit criteria | After two wrong answers and a refresh, two greyed tries and one attempt left; the third resolves; Play works after refresh; with the network throttled, a second Play starts before the `POST /api/speech` response and the request still appears in the network log |
| Risks | A speech failure counted as an attempt (it must not); a stored clip skipping the request (AC-19 needs every online Play to reach the service) |

**How to review this phase**

1. The Play handler: local bytes start playing and the request is still sent, in that order.
2. The `sha256` check before storing a downloaded clip.
3. A failed speech request leaves the attempt count unchanged.
4. Greyed tries are client-only; the server still counts every attempt it receives.
5. Resume: the panel's state comes from the saved slot, not from memory.

*Concept worth learning:* **optimistic UI with an authoritative server** — the browser shows the result at once but the server's answer decides what is saved.

---

### Phase 23 — M1 demonstrated, playtest P1

**Goal.** Walk the M1 "done when" list on production, record the decisions and run the first child playtest.

**Why now.** It closes M1 with evidence before M2 adds breadth.

| Field | Detail |
|---|---|
| J tasks | M1-24; first speech-latency measurement and one-clip browser check ([I §I.2.9](plan/I-validation.md#i29-manual-and-operational-tests)) |
| In scope | The [B §B3.2](plan/B-scope-and-decisions.md#b32-side-by-side) list on `aliens.jackgl.com`; ADR-0016…0018 for J-1…J-3; playtest P1 per [I §I.5](plan/I-validation.md#i5-child-playtest-protocol-ages-57); first E2E-D journey |
| Out of scope | Fixing everything P1 finds (findings become tasks) |
| Files | `docs/releases/`, `docs/decisions/0016-…` to `0018-…`, `docs/validation/playtests/`, `docs/validation/performance/`, `docs/validation/browsers.md`, `web/player/e2e/deployed/` |
| Depends on | Phase 22 |
| Owner actions | Run P1 with the children (notes without names); run the E2E-D journey from your laptop; measure Play latency per browser |
| Tests and how to run | `cd web/player && npx playwright test e2e/deployed` (Playwright is a dev dependency of `web/player`, whose config holds the deployed journeys; test-account passwords from SSM into your shell only, never committed: [web/player/e2e/deployed/README.md](../web/player/e2e/deployed/README.md)) |
| Deployed / how to see | The slice on production |
| Exit criteria | A clip plays through the real service; three attempts and one reward; refresh keeps the attempts; leaving and returning resumes from the cloud save; release entry; P1 notes; latency and browser rows recorded |
| Risks | Declaring done on `*.cloudfront.net` only |

**How to review this phase**

1. Walk the list yourself on the real hostname.
2. Read the P1 notes: which findings change numbers (through the simulator) and which become tasks.
3. The three ADRs say `Accepted` after this gate.
4. The deployed Playwright test uses only test accounts.

*Concept worth learning:* **evidence over assertion** — "done" is a recorded observation, not a passing build.

---
## Stage C — Core game systems, M2 (phases 24–34)

Goal of the milestone: six classes, upgrades, selling, targeting, powers, the alien catalogue, carriers, bosses and the explicit run
lifecycle (`prompt.md:1273-1274`). Numbers are initial playtest settings from [C](plan/C-game-and-learning-design.md) **[PROPOSAL]**;
every number change goes through the simulator first.

### Phase 24 — Roster and economy

**Goal.** Six classes at three levels with purchase, upgrade, sell and refund, and deployment caps, validated at tick boundaries.
**Why now.** Everything else in M2 (targeting, aliens, HUD, bounds) acts on placed astronauts and credits.

| Field | Detail |
|---|---|
| J tasks | M2-01 |
| In scope | Roster data in the ruleset; economy commands applied at tick boundaries; refunds per C5.7 |
| Out of scope | Targeting modes (Phase 25); HUD (Phase 31) |
| Files | `web/game-core/src/sim/`, `game-data/ruleset/` |
| Depends on | Phase 23 |
| Owner actions | — |
| Tests and how to run | `cd web && npm test -w game-core`; `python3 -B tools/sim/selftest.py` |
| Deployed / how to see | Nothing; local battlefield with the new classes (`npm run dev -w player`) |
| Exit criteria | Rapid buy/sell commands never produce negative credits (AC-09); refunds match C5.7 |
| Risks | UI races producing negative balances |

**How to review this phase**
1. Commands are queued and applied at a tick, never mid-tick.
2. One test fires buy and sell in the same tick in both orders.
3. Class numbers come from the ruleset, not from code.
4. Refund rounding is integer and matches C5.7.
5. A new ruleset version was added rather than the M1 one edited, or the commit says why editing is still fine before the freeze.

*Concept:* **command queues at tick boundaries** — input becomes data that the simulation applies at a defined moment, which keeps it deterministic.

---

### Phase 25 — Targeting and support rules

**Goal.** Targeting modes (`FRONT`, `FAST`, `CROWD`, `STRONG`), slow cap and stacking, shield and repair limits, and the strongest-buff rule.
**Why now.** Aliens and bosses (Phases 26–27) are tuned against these rules.

| Field | Detail |
|---|---|
| J tasks | M2-02 |
| In scope | C5.3–C5.6 rules with one test each |
| Out of scope | New aliens |
| Files | `web/game-core/src/sim/` |
| Depends on | Phase 24 |
| Owner actions | — |
| Tests and how to run | `cd web && npm test -w game-core` |
| Deployed / how to see | Nothing; local battlefield |
| Exit criteria | Each C5.4–C5.6 rule has a passing test, including "no loops" between buffs |
| Risks | Feedback loops between buffs |

**How to review this phase**
1. Each targeting mode's tie-break is explicit and tested.
2. Buffs do not stack beyond the strongest; there is a test that would catch a loop.
3. Iteration order over units is fixed (determinism).
4. No floating-point comparisons in tie-breaks.
5. Names match the spine's enum (P5).

*Concept:* **deterministic ordering** — iterating a set in insertion or ID order, never "whatever order the engine picks".

---

### Phase 26 — Aliens, carriers and caps

**Goal.** The alien catalogue with traits, carriers and splitters, and object caps.
**Why now.** Bosses and the performance measurement need the full catalogue.

| Field | Detail |
|---|---|
| J tasks | M2-03 |
| In scope | Catalogue, traits, carrier release per C6.3, object caps; scene drawing them with the existing art from `web/player/public/assets/` |
| Out of scope | Bosses |
| Files | `web/game-core/src/sim/`, `web/player/src/game/` |
| Depends on | Phase 25 |
| Owner actions | — |
| Tests and how to run | `cd web && npm test` |
| Deployed / how to see | Local battlefield |
| Exit criteria | A carrier releases its descendants per C6.3; caps never exceeded in a stress wave |
| Risks | Object counts above the caps (performance) |

**How to review this phase**
1. The stress-wave test: what happens when a release would exceed the cap?
2. Traits are data, read from the ruleset.
3. Despawn and release order is deterministic.
4. The scene creates and recycles sprites rather than leaking them.
5. Carrier numbers match C6.3.

*Concept:* **object pooling** — reusing sprites instead of creating new ones, to keep frame time steady.

---

### Phase 27 — Bosses

**Goal.** Five bosses with phases.
**Why now.** The campaign and determinism tests need them.

| Field | Detail |
|---|---|
| J tasks | M2-04 |
| In scope | Boss definitions and phase transitions per C7 |
| Out of scope | Campaign placement (Phase 50) |
| Files | `web/game-core/src/sim/`, `game-data/ruleset/`, `tools/sim/` (if numbers change) |
| Depends on | Phase 26 |
| Owner actions | — |
| Tests and how to run | `cd web && npm test`; `python3 -B tools/sim/selftest.py` |
| Deployed / how to see | Local battlefield boss wave |
| Exit criteria | Simulator and Vitest agree a baseline defence beats each boss (C17.4: none requires a class or power) |
| Risks | A boss that needs a specific class or power |

**How to review this phase**
1. Each boss's phase change is a pure function of its health and time.
2. The baseline-defence test per boss.
3. Simulator output recorded in the commit message.
4. No boss state leaks between waves.
5. Numbers labelled as initial playtest settings.

*Concept:* **two models, one answer** — the Python simulator and the TypeScript game must agree; disagreement is a bug in one of them.

---

### Phase 28 — Meteor powers and determinism tests

**Goal.** Meteor powers in the simulation (`usePower`, charges, inventory cap) and the frame-rate determinism test over a boss wave.
**Why now.** Determinism (`prompt.md:303`, AC-13) can only be proved once powers and bosses exist.

| Field | Detail |
|---|---|
| J tasks | M2-05, M2-10 |
| In scope | Powers per C10; charges change only through use or the server grant; nothing crosses a wave except counts; the 30/60/144 Hz boss-wave test |
| Out of scope | Meteor offers UI (Phase 51) |
| Files | `web/game-core/src/sim/`, `web/game-core/src/**/*.test.ts` |
| Depends on | Phase 27 |
| Owner actions | — |
| Tests and how to run | `cd web && npm test -w game-core` |
| Deployed / how to see | Nothing |
| Exit criteria | Charges tests pass; a boss wave at 30, 60 and 144 Hz gives identical tick count and post-wave snapshot |
| Risks | A cooldown crossing a wave boundary (spine S4 forbids it); hidden wall-clock or `Math.random` use |

**How to review this phase**
1. The determinism test compares whole snapshots, not one number.
2. Search `game-core` for `Date`, `performance`, `Math.random`: none.
3. Power cooldowns reset at wave end.
4. Charge cap is enforced in one place.
5. The test runs in CI on every push.

*Concept:* **determinism as a test** — the claim "same on every laptop" is checked by running the same wave at three frame rates.

---

### Phase 29 — Full run lifecycle ops

**Goal.** The full op set and phase machine: `METEOR`, `DISMISS_SLOT`, `COMPLETION_OFFER`, `FINISH_RUN`, `CHOOSE_ENDLESS` plumbing, `ABANDON` UI, and the `PROFILE` best-wave write.
**Why now.** Bounds, saved games, summaries and offline all depend on the complete op set.

| Field | Detail |
|---|---|
| J tasks | M2-06 |
| In scope | Both reducers; fixtures for every cell of [F §3.5](plan/F-state-and-data.md#3-run-state-machine)'s phase × op matrix; `player-api` handling; `POST /api/runs/{runId}/endless` route plumbing |
| Out of scope | Endless content (Phase 54) |
| Files | `web/game-core/src/rules/`, `api/shared/rules/`, `api/functions/player_api/`, `contracts/fixtures/`, `contracts/schemas/` |
| Depends on | Phase 23 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd web && npm test`; `cd api && pytest` |
| Deployed / how to see | Release smoke; the ABANDON control on production. The completion offer has no player screen yet (M2-06 adds only the ABANDON UI); it is seen through the fixtures and API tests here and on screen from Phase 54 ("Choose endless after a campaign completion") |
| Exit criteria | Every matrix cell has a fixture; both reducers pass; a `player-api` test drives a run to `COMPLETION_OFFER` and then `FINISH_RUN` and `CHOOSE_ENDLESS` through the handler |
| Risks | Gaps in the phase × op matrix |

**How to review this phase**
1. Print the matrix and tick each cell against a fixture name.
2. Refusals are fixtures too, not only successes.
3. The `PROFILE` write happens in the same transaction as the wave completion.
4. Challenge runs never write best wave.
5. Schemas for new ops have `additionalProperties: false`.

*Concept:* **exhaustive state × event tables** — listing every combination is how you find the ones nobody thought about.

---

### Phase 30 — Plausibility bounds and the fixtures gate

**Goal.** Per-op plausibility checks against the stored snapshot, and shared fixtures as a release gate (G-3).
**Why now.** The full op set exists, so bounds can cover it and the fixtures can gate it.

| Field | Detail |
|---|---|
| J tasks | M2-07, M2-08 |
| In scope | Bounds file with `maxBounty`, prices, caps; S6 checks in `player-api`; property test over simulated legitimate waves; G-3 in `checks` |
| Out of scope | Server-side combat simulation (not in the design) |
| Files | `web/game-core/scripts/build-bounds.ts`, `api/shared/bounds.py`, `api/functions/player_api/`, `contracts/fixtures/`, `.github/workflows/release.yml`, `.github/workflows/ci.yml` |
| Depends on | Phase 29 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest -k bounds`; `cd web && npm test` |
| Deployed / how to see | Release run shows G-3 |
| Exit criteria | Thousands of simulated legitimate waves never trip a bound; a forged `COMPLETE_WAVE` with extra credits is `CHECKPOINT_OUT_OF_BOUNDS`; G-3 fails the release on any mismatch |
| Risks | Bounds too tight (false `REJECTED`, alarm fires) |

**How to review this phase**
1. The property test's generator: does it produce the worst legitimate case?
2. The forged-checkpoint fixture.
3. Bounds are generated from the ruleset, not typed in.
4. G-3 runs both reducers on the same files in the release.
5. The family-level trust model is respected: bounds limit gains, they do not try to prove play ([E §E.10](plan/E-architecture.md#e10-family-level-trust-model)).

*Concept:* **property-based testing** — instead of a few examples, generate many inputs and check a rule that must always hold.

---

### Phase 31 — HUD, shop and battlefield keys

**Goal.** Speed control, pause on hidden page or dialog, keyboard actions (D5.2), and HUD events at most 10 per second.
**Why now.** The roster and powers need controls; keyboard support is an acceptance criterion.

| Field | Detail |
|---|---|
| J tasks | M2-09 |
| In scope | HUD and shop in React; keyboard map; pause rules |
| Out of scope | Full accessibility pass (Phase 68) |
| Files | `web/player/src/hud/` |
| Depends on | Phase 28 |
| Owner actions | Play keyboard-only and mouse-only |
| Tests and how to run | `cd web && npm test -w player` |
| Deployed / how to see | Local at this gate; on production with the Phase 32 release (the next phase that dispatches one) |
| Exit criteria | The React profiler shows no per-frame commits; every battlefield action works mouse-only and keyboard-only |
| Risks | React re-rendering every frame |

**How to review this phase**
1. Record a React profile during a wave.
2. Every action has a key and a visible focus state.
3. Hidden tab and open dialog both pause.
4. HUD updates are throttled in the bridge, not in components.
5. Keys do not clash with browser shortcuts.

*Concept:* **throttling between a fast loop and a slow UI** — the game runs at 60 Hz, the interface only needs a few updates a second.

---

### Phase 32 — Saved games

**Goal.** List runs with a cursor, the soft cap of five open runs, best-effort pruning beyond 50 finished runs, and the Saved games screen.
**Why now.** With the full lifecycle, children accumulate runs.

| Field | Detail |
|---|---|
| J tasks | M2-12 |
| In scope | `GET /api/runs`; `RUN_LIMIT_REACHED`; pruning that never changes an op's result |
| Out of scope | Offline saved games |
| Files | `api/functions/player_api/`, `web/player/src/` |
| Depends on | Phase 29 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest`; `cd web && npm test` |
| Deployed / how to see | Saved games screen on production |
| Exit criteria | A sixth open run returns `RUN_LIMIT_REACHED`; the 51st finished run triggers pruning of the oldest |
| Risks | A prune failure changing an op result |

**How to review this phase**
1. Pruning runs after the op's write and swallows its own errors.
2. The cursor is opaque to the client.
3. Limits come from the shared limits file.
4. Tests for both caps.
5. The screen's copy for the limit.

*Concept:* **best-effort side work** — housekeeping that may fail without affecting the main result.

---

### Phase 33 — Backup and restore runbook draft

**Goal.** AWS Backup for both tables (daily, seven recovery points) with a failure alarm, and the restore runbook's first draft.
**Why now.** Real saves now exist on production; backups should start well before the freeze.

| Field | Detail |
|---|---|
| J tasks | M2-11 |
| In scope | `backup` module (vault, plan, selection by table ARN), `backup-job-failed` alarm; runbook procedures A–D |
| Out of scope | The drill (Phase 70) |
| Files | `infrastructure/modules/backup/`, [main/main.tf](../infrastructure/main/main.tf), `docs/runbooks/restore.md`, `scripts/check_invariants.py` (both tables in the selection) |
| Depends on | Phase 9 |
| Owner actions | Dispatch the release and apply; check recovery points after two days (read-only) and record the result in the gate log |
| Tests and how to run | `terraform validate`; invariants test |
| Deployed / how to see | `aws backup list-recovery-points-by-backup-vault` (read-only) |
| Exit criteria | At the gate: the deployed vault, plan and selection (both table ARNs) seen with read-only `describe` calls; G-5's backup rule green; runbook A–D written. Follow-up, not blocking: daily recovery points for both tables after two days, recorded in the gate log (at the latest at Phase 34's gate). Phase 34 does not wait for it |
| Risks | The Backup trust principal string **[UNVERIFIED]** |

**How to review this phase**
1. Selection by ARN, not by tag.
2. Vault and plan protected like the tables.
3. The alarm goes to the right topic.
4. The runbook's cut-over step bumps every `SESSION.generation` (spine S8.4).
5. G-5 now checks both tables are selected.

*Concept:* (AWS side, familiar) — the new idea is in the runbook: **fencing after a restore**, so no browser holding an old lease can write.

---

### Phase 34 — First performance measurement, playtest P2

**Goal.** Measure the busiest M2 waves on the children's laptop at 2x, set the AC-42 target, and run playtest P2.
**Why now.** The heaviest content exists; the target must be set from a real measurement before art adds load.

| Field | Detail |
|---|---|
| J tasks | M2-13 |
| In scope | Frame-time measurement procedure and record; ADR with the AC-42 target and a note for C14; P2 |
| Out of scope | Optimisation work (becomes tasks if needed) |
| Files | `docs/validation/performance/`, `docs/validation/playtests/`, `docs/decisions/` |
| Depends on | Phases 26, 27, 31 |
| Owner actions | Run the measurement on the children's laptop; run P2 |
| Tests and how to run | The measurement procedure in the record |
| Deployed / how to see | Production build on the children's laptop |
| Exit criteria | A recorded measurement with device, wave and frame-time figures; the AC-42 target written in an ADR; P2 notes |
| Risks | Measuring on a faster machine; art not yet packed into atlases (Phase 64) giving a different draw cost |

**How to review this phase**
1. The device is the one the children use.
2. The wave is the busiest one, at 2x.
3. The target is stated with its margin.
4. P2 findings are sorted into "number change (simulator first)" and "task".
5. The ADR updates C14 by reference.

*Concept:* **measure before optimising** — a target from the real device beats a guess.

---

## Stage D — Content and administration, M3 (phases 35–49)

Goal of the milestone: the age-banked content model, six interaction types, subject rotation, summaries, immutable publication and audio
review (`prompt.md:1276-1277`). D-1, D-2, D-4, D-5, D-7 and D-9 are built in here **[CONFIRMED by owner, 2026-11-14]**.

### Phase 35 — Admin app shell

**Goal.** Navigation, operator route guard, activity list and a bank-status placeholder, building on the minimal M1 pages.
**Why now.** Every later M3 phase adds a page to it.

| Field | Detail |
|---|---|
| J tasks | M3-01 |
| In scope | Shell, guard, list; "not authorised" for player accounts |
| Out of scope | Editor (Phase 39) |
| Files | `web/admin/src/` |
| Depends on | Phase 23 |
| Owner actions | Dispatch the release and apply; sign in |
| Tests and how to run | `cd web && npm test -w admin` |
| Deployed / how to see | `https://admin.aliens.jackgl.com` |
| Exit criteria | Operator signs in with TOTP; a player account sees "not authorised"; player token refused on every `/api/admin/*` (401) and operator without `admin` gets 403 |
| Risks | The admin app pulling in Phaser |

**How to review this phase**
1. The admin bundle has no Phaser.
2. The guard runs before any admin data request.
3. Server-side checks do not rely on the guard.
4. Navigation is keyboard-usable.
5. The bank page is clearly a placeholder.

*Concept:* **client guards are convenience, server checks are security.**

---

### Phase 36 — Activity lifecycle API

**Goal.** Draft, validate, publish, retire and withdraw activities with replay protection, locked identity fields and an audit trail.
**Why now.** The editor, templates and selection all build on it.

| Field | Detail |
|---|---|
| J tasks | M3-02 |
| In scope | `draftRevision` with `409 DRAFT_CONFLICT`; validation (one answer string ≤ 64 characters; separators `;` `=` `,` `\|` refused); publish with approved-speech condition checks, `fromDraftRevision` replay protection and `review{checklist, previewSolvedDraftRevision}` (P9); retire; withdraw `{version, reason}`; audit items; locked identity fields |
| Out of scope | Speech withdrawal (a runbook in v1, P10) |
| Files | `api/functions/admin_api/`, `api/tests/` |
| Depends on | Phase 35 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest` |
| Deployed / how to see | Through the admin app in Phase 39 |
| Exit criteria | Stale `draftRevision` → 409; replayed publish refused; locked field change refused; published versions never modified; withdraw writes the audit item |
| Risks | A publish race between two tabs |

**How to review this phase**
1. Published versions are written with "must not exist" conditions.
2. The locked fields list matches P9.
3. Validation errors name the field and rule.
4. The audit item is in the same transaction.
5. A test for two tabs publishing at once.

*Concept:* **immutability by condition** — the database itself refuses a second write to a published version.

---

### Phase 37 — Interaction types I: picture and number select

**Goal.** Player panels and canonicalisation for `PICTURE_SELECT` and `NUMBER_SELECT`.
**Why now.** Splitting M3-03 (an L task) keeps each review to a few types; selection types come first because they share the multiple-choice pattern from M1.

| Field | Detail |
|---|---|
| J tasks | M3-03 (part 1) |
| In scope | Two panels in `web/shared/src/learning/`; canonicaliser cases; answer vectors; keyboard and mouse operation per [D §D6](plan/D-ux-and-content-operations.md#d6-the-six-interaction-types-as-the-child-experiences-them) |
| Out of scope | The other types (Phase 38) |
| Files | `web/shared/src/learning/`, `web/shared/src/learning/canonical.ts`, `contracts/fixtures/answers/` |
| Depends on | Phase 22 |
| Owner actions | Try both types keyboard-only |
| Tests and how to run | `cd web && npm test -w shared`; `cd api && pytest -k answers` (shape only) |
| Deployed / how to see | Nothing deployed; a local development preview page for the panels **[ASSUMPTION]** |
| Exit criteria | Answer vectors pass; each type works mouse-only and keyboard-only |
| Risks | A second normaliser creeping in |

**How to review this phase**
1. One canonicaliser, extended, not a new one.
2. Vectors include tricky inputs from C20.
3. Each option has an accessible name.
4. Python checks shape only.
5. Four to six options enforced (D-8).

*Concept:* **accessible names** — tests and screen readers find controls by role and name, so both benefit from the same markup.

---

### Phase 38 — Interaction types II: object move, arrange, typed, two-step

**Goal.** Panels and canonicalisation for `OBJECT_MOVE`, `ARRANGE`, `TYPED` and two-step activities.
**Why now.** Completes the six types before the editor renders them.

| Field | Detail |
|---|---|
| J tasks | M3-03 (part 2) |
| In scope | Four panels; ARRANGE uses tile values; two-step answers joined by `\|`; letter tiles for age 5 (D-7) |
| Out of scope | Editor |
| Files | as Phase 37 |
| Depends on | Phase 37 |
| Owner actions | Try each keyboard-only |
| Tests and how to run | as Phase 37 |
| Deployed / how to see | Local preview |
| Exit criteria | All six types pass answer vectors and keyboard/mouse tests |
| Risks | Drag-only interactions with no keyboard path |

**How to review this phase**
1. Every drag has a keyboard equivalent.
2. `TYPED` disables spellcheck and autocorrect.
3. Two-step canonical form matches C20.3.
4. Tile values, not tile IDs, in ARRANGE answers.
5. Vectors for whitespace and leading zeros.

*Concept:* **canonical form** — turning many ways of saying the same answer into one string, so checking is a plain comparison.

---

### Phase 39 — Admin editor and preview-solve

**Goal.** Create, validate, preview-solve and publish one activity of each type, rendering the real player panel.
**Why now.** Content authoring (Phases 45–48) needs it.

| Field | Detail |
|---|---|
| J tasks | M3-04 |
| In scope | Editor per type; preview-solve with the shared panel; publish flow with checklist |
| Out of scope | Import (Phase 49) |
| Files | `web/admin/src/editor/` |
| Depends on | Phases 36, 38 |
| Owner actions | Dispatch the release and apply; author one activity per type |
| Tests and how to run | `cd web && npm test -w admin` |
| Deployed / how to see | Admin app |
| Exit criteria | One activity of each type created, validated, preview-solved and published |
| Risks | The editor allowing a choice activity with fewer than four options (publish must refuse) |

**How to review this phase**
1. Preview-solve uses the same component as the player.
2. Publish is disabled until preview-solve passed on this draft revision.
3. Validation messages are readable.
4. Unsaved changes are not lost on navigation.
5. Server validation is the authority.

*Concept:* **one component, two apps** — the operator sees exactly what the child will see.

---

### Phase 40 — Speech lifecycle and listening checklist

**Goal.** Full speech definitions, a listening checklist before Approve, and the machine check against listening verdicts.
**Why now.** Phonics authoring needs approved clips at scale.

| Field | Detail |
|---|---|
| J tasks | M3-05 |
| In scope | Kinds WORD · PHONEME · LETTER_NAME · INSTRUCTION · DICTATION; `provider`, `engine`, `voiceId`; checklist; G-14 over drafts as well as seed files |
| Out of scope | Speech withdrawal route (runbook only, P10) |
| Files | `web/admin/src/speech/`, `api/functions/admin_api/` |
| Depends on | Phases 18, 35 |
| Owner actions | Dispatch the release and apply; approve a few clips |
| Tests and how to run | `cd api && pytest`; `cd web && npm test -w admin` |
| Deployed / how to see | Admin Speech pages |
| Exit criteria | Approve disabled until preview played and checklist ticked; approved `clipKey` and `sha256` match the preview; a PHONEME draft for a `word-only` sound fails |
| Risks | Approving without listening (the checklist is a declaration, not proof) |

**How to review this phase**
1. The approve request carries the previewed `clipKey` and the server compares it.
2. The verdict check runs on the server, not only in the UI.
3. Kinds map to engines as O-1 says.
4. The render date is recorded.
5. Re-preview after a variable change creates a new key.

*Concept:* **binding approval to bytes** — the operator approves a specific clip, identified by its hash.

---

### Phase 41 — Templates

**Goal.** A pure, versioned Python generator module, exhaustive publish checks, and materialisation into slots at run creation.
**Why now.** Maths content depends on generators; selection (Phase 42) draws from them.

| Field | Detail |
|---|---|
| J tasks | M3-06 |
| In scope | Generators per C25; publish check up to 5,000 instances; materialisation |
| Out of scope | Content rows (Phase 46) |
| Files | `api/shared/generators/` |
| Depends on | Phase 36 |
| Owner actions | — |
| Tests and how to run | `cd api && pytest -k generators` |
| Deployed / how to see | Nothing visible |
| Exit criteria | Snapshot tests per `(kind, version)`; publish refuses a template whose domain has an invalid instance |
| Risks | A generator's output changing for the same `(kind, version)` |

**How to review this phase**
1. Generators take a seed and return data; no I/O.
2. Snapshot files exist per version and are never edited.
3. Generated answers are already canonical (checked against the vectors).
4. The 5,000 cap is enforced.
5. A new behaviour means a new version number.

*Concept:* **snapshot tests** — store the output once; any change fails the test until someone decides it is intended.

---

### Phase 42 — Selection and bank status

**Goal.** Subject rotation, seeded draws, no repeats, real eligibility thresholds, `CONTENT_UNAVAILABLE`, and the bank-status page.
**Why now.** Runs must be fillable from the real bank before content is authored at scale.

| Field | Detail |
|---|---|
| J tasks | M3-07 |
| In scope | Selection per C24; thresholds replace the M1 value of 1; bank-status page |
| Out of scope | Endless planning (Phase 54) |
| Files | `api/shared/selection/`, `web/admin/src/bank/` |
| Depends on | Phase 41 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest -k selection` |
| Deployed / how to see | Admin bank-status page |
| Exit criteria | Property test over many seeds: every slot filled, no activity repeated within a run; bank status matches counts |
| Risks | An age band reported eligible that cannot fill a run |

**How to review this phase**
1. Seeds come from the run, so a re-create gives the same draw.
2. The no-repeat rule is tested over many seeds.
3. Thresholds are configuration, labelled.
4. The status page and the selector use the same counting function.
5. `CONTENT_UNAVAILABLE` carries a reason.

*Concept:* **seeded selection** — random-looking but reproducible, so a bug report can be replayed.

---

### Phase 42a — Picture library and upload

**Goal.** Operators upload PNG or JPEG pictures, approve them, and pick approved pictures in the activity editor.
**Why now.** Content (Gate I) needs pictures beyond the repo art ([ADR-0026](decisions/0026-picture-library-generate-and-upload.md)).

| Field | Detail |
|---|---|
| In scope | Presigned PUT to a private `uploads/` prefix; type check by magic bytes; re-encode to PNG, strip metadata, cap size; content-addressed key; draft → approved lifecycle; editor picker shows approved pictures; served as PNG from the site origin |
| Out of scope | Generation (Phase 42b); SVG uploads (refused) |
| Depends on | Phase 39 |
| Owner actions | Dispatch the release and apply; upload and approve one picture |
| Exit criteria | A non-image or SVG is refused; an approved picture appears in the picker and plays in an activity; unapproved pictures are never served to players |

### Phase 42b — Generate pictures with Claude

**Goal.** "Generate picture" draws a picture in the house style from a description, for approval.
**Why now.** As Phase 42a.

| Field | Detail |
|---|---|
| In scope | Bedrock `anthropic.claude-opus-5-5` in eu-west-2 via the function's IAM role; fixed cached system prompt (STYLE.md + example SVGs); one SVG out; allow-list sanitiser; render to PNG; Try again / Approve / Discard; daily cap; budget alarm |
| Out of scope | Game art (towers, aliens, UI stay repo-only) |
| Depends on | Phase 42a |
| Owner actions | Enable Anthropic model access in the Bedrock console (eu-west-2) once; dispatch the release and apply; generate and approve a few pictures |
| Exit criteria | A malicious SVG (script, foreignObject, external href, event handler) is neutralised by the sanitiser tests; the cap refuses the next generation; an approved generated picture works in an activity |

---

### Phase 43 — Learning summaries

**Goal.** Summary counters written in the resolving transaction, `GET /api/me/progress`, and the My progress screen.
**Why now.** Badges and eligibility (Phase 52) read them.

| Field | Detail |
|---|---|
| J tasks | M3-08 |
| In scope | `SUM#` counters; route; screen; D-5 (meteor results count) |
| Out of scope | Learning-outcome badges (dropped in v1, P7) |
| Files | `api/functions/player_api/`, `web/player/src/progress/` |
| Depends on | Phase 29 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest`; `cd web && npm test` |
| Deployed / how to see | My progress screen |
| Exit criteria | Replaying a resolving op leaves counters unchanged; `DECLINED` and `VOIDED` never count |
| Risks | Double counting on replay |

**How to review this phase**
1. Counters update inside the resolving transaction, not after it.
2. Replay test.
3. The screen shows binary summaries only, no scores.
4. Copy is child-appropriate.
5. Counter keys match the spine.

*Concept:* **writing derived data atomically** — the summary changes in the same transaction as the fact it summarises.

---

### Phase 44 — Withdrawal and VOID

**Goal.** The server VOID path, `withdrawn` flag in the run view, child copy, and `DISMISS_SLOT` for withdrawn slots.
**Why now.** Withdrawal must work before real content is published at scale.

| Field | Detail |
|---|---|
| J tasks | M3-09 |
| In scope | VOID per F §4.4; D-9 (resolved slots stay as they were) |
| Out of scope | Offline VOID (Phase 60) |
| Files | `api/functions/player_api/`, `web/player/src/learning/` |
| Depends on | Phases 36, 29 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest`; `cd web && npm test` |
| Deployed / how to see | Withdraw a test activity and see the child copy |
| Exit criteria | Fixture: withdrawn version → `VOIDED`, reward once, summary unchanged |
| Risks | Voiding already-resolved slots |

**How to review this phase**
1. Only unresolved slots are voided.
2. The reward for a voided slot is granted once.
3. The child copy is calm and blame-free.
4. Fixtures in both reducers.
5. Audit trail of the withdrawal.

*Concept:* **compensating actions** — instead of rewriting history, record a new event that makes the outcome fair.

---

### Phase 45 — Content phase C: worked records

**Goal.** Author the worked records (about 17 activities, 12 clips) covering every type and mode.
**Why now.** Real content proves the editor and panels before bulk authoring.

| Field | Detail |
|---|---|
| J tasks | M3-10a |
| In scope | Seed files drafted by Claude from C's worked examples; your review, preview and approval |
| Out of scope | Bulk content |
| Files | `content/seed/`; `docs/validation/content-c-keyboard-checklist.md` |
| Depends on | Phases 39, 40 |
| Owner actions | Run `seed_content.py` dry run, then real; preview, listen, approve, publish; fill in the keyboard/mouse checklist |
| Tests and how to run | G-14 in CI; `api/.venv/bin/python scripts/seed_content.py --profile space-tower-defence --dry-run` (dry run is also the default; `--apply` writes) |
| Deployed / how to see | Admin bank status; a child account plays them |
| Exit criteria | The admin bank-status page shows the C-phase counts (about 17 published activities, 12 approved clips, each clip with a review record); a keyboard/mouse checklist (each type and mode, mouse-only and keyboard-only, pass or fail) recorded in `docs/validation/` and linked from the gate log |
| Risks | Answer-key mistakes |

**How to review this phase**
1. Each record's answer against its question, by hand.
2. British spelling throughout.
3. Pictures are text-free where the type requires it.
4. Clips listened to, not only previewed.
5. No test-only activity published (I.2.10).

*Concept:* **content is code** — it goes through review and validation like any change.

---

### Phase 46 — Content phase D: maths generators

**Goal.** The first eight generator kinds and about 30 maths template rows.
**Why now.** Maths groups reach threshold mostly through templates.

| Field | Detail |
|---|---|
| J tasks | M3-10b |
| In scope | Generators and rows per C25 and C26.3 |
| Out of scope | Phonics, spelling |
| Files | `content/seed/`, `api/shared/generators/` |
| Depends on | Phases 41, 42, 45 |
| Owner actions | Dispatch the release and apply (the new generator kinds in `api/shared/generators/` must be deployed before their rows can be published); run `seed_content.py` dry run, then real; review rows; publish |
| Tests and how to run | `cd api && pytest -k generators`; `api/.venv/bin/python scripts/seed_content.py --profile space-tower-defence --dry-run` (dry run is also the default; `--apply` writes) |
| Deployed / how to see | Bank status |
| Exit criteria | Maths groups at threshold in every band |
| Risks | Domains too small for the no-repeat rule |

**How to review this phase**
1. Domain sizes against the per-run need.
2. Snapshots for each new kind.
3. Age-band pitch per C.
4. Answers canonical.
5. Bank status screenshot in the gate log.

*Concept:* **domain size** — how many distinct questions a template can make, which limits how long a child can play without repeats.

---

### Phase 47 — Content phase E: phonics

**Goal.** Phonics items for age 5, then 6, then 7, with every clip reviewed.
**Why now.** Follows the verdicts and the speech lifecycle.

| Field | Detail |
|---|---|
| J tasks | M3-10c |
| In scope | Drafts by Claude; your listening and approval; tier B/C sounds per verdicts |
| Out of scope | Sounds marked word-only (refused by G-14) |
| Files | `content/seed/` |
| Depends on | Phases 42, 45 |
| Owner actions | Run `seed_content.py` dry run, then real; listening sessions; approval; publish |
| Tests and how to run | G-14 in CI; `api/.venv/bin/python scripts/seed_content.py --profile space-tower-defence --dry-run` (dry run is also the default; `--apply` writes) |
| Deployed / how to see | Bank status |
| Exit criteria | Phonics groups at threshold; every clip has a review record |
| Risks | Listening fatigue; tier B/C sounds |

**How to review this phase**
1. Sample clips per band on speakers and headphones.
2. No word-only sound used in isolation.
3. Review records complete.
4. Distractors follow C's rules.
5. Bank status per band.

*Concept:* none new; this phase is mostly your listening time. If authoring is slow, you may move Phases 47–48 after Phase 63 at a gate (record it in the gate log); M4 needs only selection, not a full bank. **[PROPOSAL]**

---

### Phase 48 — Content phase F: spelling

**Goal.** Spelling items for age 5 (tiles and pictures), then 6, then 7.
**Why now.** Completes the three subjects.

| Field | Detail |
|---|---|
| J tasks | M3-10d |
| In scope | Drafts; D-1 dictation clips; D-7 tiles at age 5 |
| Out of scope | Typed words at age 5 |
| Files | `content/seed/` |
| Depends on | Phases 42, 45 |
| Owner actions | Run `seed_content.py` dry run, then real; review, approve, publish |
| Tests and how to run | G-14; validation; `api/.venv/bin/python scripts/seed_content.py --profile space-tower-defence --dry-run` (dry run is also the default; `--apply` writes) |
| Deployed / how to see | Bank status |
| Exit criteria | Spelling groups at threshold |
| Risks | British spelling errors in AI-assisted drafts |

**How to review this phase**
1. Spelling checked against a British dictionary.
2. "Which is spelt correctly?" distractors are not real homophones.
3. Dictation clips approved.
4. Age-5 items use tiles or pictures only.
5. Bank status.

*Concept:* none new.

---

### Phase 49 — Spreadsheet import (optional)

**Goal.** Import drafts from a spreadsheet export, create-only, with a skip report.
**Why now.** Last M3 item; skip it if seed files are enough (decide at the Phase 48 gate).

| Field | Detail |
|---|---|
| J tasks | M3-11 |
| In scope | Admin import page creating drafts only |
| Out of scope | Publishing through import |
| Files | `web/admin/src/import/` |
| Depends on | Phase 39 |
| Owner actions | Decide whether you want it; if yes, dispatch the release and apply, then try it on the admin app |
| Tests and how to run | `cd web && npm test -w admin` |
| Deployed / how to see | Admin import page |
| Exit criteria | Importing a file twice creates nothing the second time and reports every row skipped |
| Risks | Overwriting operator content |

**How to review this phase**
1. Conditional creates only.
2. The skip report lists every row.
3. Nothing is published.
4. Large files handled in pages.
5. Errors per row, not one failure for the file.

*Concept:* **idempotent imports** — running the same import twice is harmless.

---
## Stage E — Campaign, progression, challenges and endless, M4 (phases 50–56)

Goal of the milestone: the 50-wave schedule, meteor challenges, badges, planet eligibility, short challenges and endless, with balance set
by playtests (`prompt.md:1279-1280`). D-6 and D-11 are built in here **[CONFIRMED by owner, 2026-11-14]**.

### Phase 50 — Campaign data

**Goal.** The 50-wave campaign with pads opening in stages, unlocks and meteor slots `M-009…M-049`, checked by the simulator and the action-limit gate.
**Why now.** Meteor offers, challenges and endless all hang off the campaign.

| Field | Detail |
|---|---|
| J tasks | M4-01 |
| In scope | Campaign and ruleset versions; G-15 over the real campaign; simulator re-run |
| Out of scope | Balance changes from playtests (Phase 56) |
| Files | `game-data/campaign/`, `game-data/ruleset/`, [tools/sim/](../tools/sim/) |
| Depends on | Phases 27, 28 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd web && npm test` (campaign shape, G-15); `python3 -B tools/sim/selftest.py` |
| Deployed / how to see | New game-data version under `/game-data/` |
| Exit criteria | The 50-wave campaign passes `3 + (finalWave − 1) + len(meteorAfter) ≤ 100` (P20); bosses only on 10/20/30/40/50; simulator margins recorded |
| Risks | A long wave set tripping the transaction-size gate |

**How to review this phase**
1. Simulator margins in the commit or `tools/sim/results.md`.
2. New files, not edited ones, for the new version.
3. Pad opening schedule matches C3.
4. Meteor slot IDs follow `^[NM]-[0-9]{3}$`.
5. The gate's arithmetic in the test is the spine's formula.

*Concept:* **data-driven content with gates** — the campaign is data, and the build refuses data that would break a server limit.

---

### Phase 51 — Meteor offers

**Goal.** The meteor phase UI, server-granted powers, skip only before the first attempt, and the meteor content pool.
**Why now.** Needs the campaign's meteor slots and selection.

| Field | Detail |
|---|---|
| J tasks | M4-02 |
| In scope | D-11; P8 (success at the cap counts, no charge added); meteor pool content (phase G) |
| Out of scope | Endless meteor behaviour beyond P8 |
| Files | `web/player/src/learning/`, `api/functions/player_api/`, `content/seed/` |
| Depends on | Phases 42, 50 |
| Owner actions | Dispatch the release and apply; run `seed_content.py` dry run, then real, for the meteor pool; review meteor content |
| Tests and how to run | `cd web && npm test`; `cd api && pytest` |
| Deployed / how to see | A meteor offer after wave 9 on production |
| Exit criteria | Dismiss after an attempt is refused by the reducer; a grant never exceeds the cap; success at cap leaves the slot `SUCCEEDED` and counted with no charge added |
| Risks | Treating a success at the cap as a failure |

**How to review this phase**
1. The skip button disappears after the first attempt, and the reducer refuses it anyway.
2. The grant happens on the server only.
3. Fixtures for the cap case.
4. Meteor results count in summaries (D-5).
5. Copy for the offer.

*Concept:* **the server grants, the client asks** — rewards are never minted by the browser.

---

### Phase 52 — Badges and planet eligibility

**Goal.** Campaign and progress badges and planet eligibility, re-evaluated on `COMPLETE_WAVE`.
**Why now.** Needs summaries and the full lifecycle.

| Field | Detail |
|---|---|
| J tasks | M4-03 |
| In scope | C12 badges (learning-outcome badges dropped in v1, P7); eligibility |
| Out of scope | Challenge badges (Phase 53) |
| Files | `api/functions/player_api/`, `web/player/src/progress/` |
| Depends on | Phases 43, 50 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest` |
| Deployed / how to see | Badges on My progress |
| Exit criteria | Each C12 badge awarded once; a campaign reset lets it be earned again |
| Risks | A badge awarded twice |

**How to review this phase**
1. Badge writes use a map key with `if_not_exists`.
2. Eligibility rules match C12 and F §10.2.
3. Tests per badge.
4. The UI shows earned and not-yet badges kindly.
5. Reset interaction tested.

*Concept:* **write-once fields** — a condition makes "award once" a database guarantee.

---

### Phase 53 — Challenges

**Goal.** The short wave sets, the planet/run setup screen and challenge badges.
**Why now.** Needs badges and the campaign.

| Field | Detail |
|---|---|
| J tasks | M4-04 |
| In scope | Final `COMPLETE_WAVE` of a CHALLENGE run writes `PROFILE.badges` only; slot rewards from the campaign interval table (P7) |
| Out of scope | Endless |
| Files | `game-data/campaign/`, `web/player/src/`, `api/functions/player_api/` |
| Depends on | Phase 52 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest`; `cd web && npm test` |
| Deployed / how to see | Run setup screen with challenges |
| Exit criteria | Each challenge completes without touching best wave, planets or eligibility; its badge once; rewards match the interval table |
| Risks | A challenge write leaking into planets or eligibility |

**How to review this phase**
1. The transaction for a challenge's final wave: only `badges` on PROFILE.
2. Tests that best wave is unchanged.
3. Challenge wave sets pass G-15.
4. Setup screen keyboard path.
5. Reward table reuse.

*Concept:* none new; the review is about **scope of a write**.

---

### Phase 54 — Endless

**Goal.** Bounded endless scaling, block planning inside `CHOOSE_ENDLESS` and endless `COMPLETE_WAVE`, the "done every activity" message, and the wave-999 end.
**Why now.** Last gameplay mode; offline preparation (Phase 59) depends on its planning.

| Field | Detail |
|---|---|
| J tasks | M4-05 |
| In scope | C11 scaling; F §3.6 planning; D-6 fallback order; nothing planned above interval 998 (P17) |
| Out of scope | Offline readiness copy (Phase 59) |
| Files | `web/game-core/src/sim/`, `api/shared/selection/`, `api/functions/player_api/` |
| Depends on | Phases 42, 50 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd web && npm test`; `cd api && pytest` |
| Deployed / how to see | Choose endless after a campaign completion |
| Exit criteria | `plannedThrough` stays ahead by K; an exhausted bank writes no slot and never repeats; no slot above interval 998; wave 999 completes the run |
| Risks | Off-by-one at the end of endless |

**How to review this phase**
1. Boundary tests at 997, 998, 999.
2. Fallback order maths → phonics → spelling.
3. Planning writes are bounded per transaction.
4. Scaling is capped (C11).
5. The message copy.

*Concept:* **boundary testing** — bugs live at the edges, so test the last valid and first invalid values.

---

### Phase 55 — Resets

**Goal.** All four reset types and the settings screen.
**Why now.** Needs badges, summaries and runs to reset.

| Field | Detail |
|---|---|
| J tasks | M4-06 |
| In scope | `POST /api/me/resets {type, confirm}` per F §12.5; leftover `RESET#<requestId>` holder treated as released (P16) |
| Out of scope | Operator-side resets |
| Files | `api/functions/player_api/`, `web/player/src/settings/` |
| Depends on | Phases 43, 52 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest` |
| Deployed / how to see | Settings screen |
| Exit criteria | One test per reset type checks the F §12.5 matrix; repeating a reset is harmless; a leftover holder gives no takeover prompt |
| Risks | An interrupted whole-profile reset |

**How to review this phase**
1. `confirm` must equal `type`.
2. 200 only when finished.
3. The matrix test per type.
4. Copy makes the consequence clear to a parent.
5. Interrupted-reset test.

*Concept:* **resumable multi-step operations** — a long reset records progress so a retry finishes it.

---

### Phase 56 — Balance playtests P3

**Goal.** Run playtest sessions with the children and tune numbers through the simulator.
**Why now.** The full campaign exists.

| Field | Detail |
|---|---|
| J tasks | M4-07 |
| In scope | Sessions per I.5; number changes as new game-data versions |
| Out of scope | New features |
| Files | `docs/validation/playtests/`, `game-data/` |
| Depends on | Phases 50–55 |
| Owner actions | Run the sessions; dispatch the release and apply for each tuned game-data version |
| Tests and how to run | `python3 -B tools/sim/selftest.py` and the simulator runs |
| Deployed / how to see | Releases with tuned data |
| Exit criteria | Each session has a short note; every number change has a simulator run behind it |
| Risks | Tuning to one child |

**How to review this phase**
1. Notes contain no names.
2. Each change links its simulator run.
3. New data versions, not edits.
4. Findings that are not numbers become tasks.
5. The schedule of sessions.

*Concept:* none new.

---

## Stage M — Level and planet designer, Gate M (phases LD0–LD13, AM0–AM1)

Goal of the gate: from the admin portal, with no code release, the owner designs maps (route, pads, backdrop, decorations), writes
waves and wave sets, checks them with test players, previews them with a tester profile, publishes, rolls back and retires; adds
new planets; and (tier 3) draws routes in any direction and tests in the real renderer. Scope and rules:
[scope-level-designer.md](plan/scope-level-designer.md) (§3 tiers, §4 test play, §5 design rules) and
[scope-asset-kinds-and-makers.md §3.0, §3.2, §3.6](plan/scope-asset-kinds-and-makers.md#3-part-2-makers); decision
[ADR-0032](decisions/0032-admin-level-designer-gate-m.md). Written 2026-11-17 when Gate J was approved. **[PROPOSAL]** for the
order and sizes below; the tier contents are **[CONFIRMED by owner, 2026-11-16]**.

Gate M has no J tasks: J was written before the owner added the gate. Each entry names the scope section it builds instead.

What changed since the scope was written (2026-11-16), checked on 2026-11-17 **[VERIFIED in the repo]**:
- Phase 50 wrote the 50 campaign waves; the live pair is `r4` + `luna-1-c2` (campaign, three challenges, endless). "Copy
  Moonbeam" therefore copies a full campaign, not two waves.
- Bosses (Phase 27) and endless (Phase 54) exist, so the "bosses only on 10/20/30/40/50" rule applies from LD1 (as a
  publishing block: the simulation can play a boss on any wave), and the "editing waves 41–49 changes endless" warning
  applies from LD4.
- Pads already open in stages during a campaign (`padOpen`, Phase 50), so the designer's "Opens after wave" field has a
  consumer.

**Order inside the gate.** Tier 1 (LD0–LD7), then tier 2 (LD8–LD10), then the alien maker (AM0–AM1, needs the LD8 manifest),
then tier 3 (LD11–LD13). Releases stay bundled at the owner's choice, but three points need a release before the next step can
be used on production, and each entry says so: the schema-2 player (LD2) before any schema-2 data is live; the `current.json`
ownership fix and the publisher infrastructure (LD6) before the first runtime publish; the any-direction route art (LD11)
before the parser accepts such routes.

---

### Phase LD0 — Spikes: TypeScript bots, admin bundle, check run time

**Goal.** Prove the three unknowns the rest of the gate rests on, before building on them.
**Why now.** Every check in LD5 and LD6 depends on bots that do not exist in TypeScript yet; the Python Competent bot only knows
Moonbeam (scope §4).

| Field | Detail |
|---|---|
| Scope | Scope §3.1 "Phases (tier 1)" row LD0 |
| In scope | `web/game-core/src/bot/`: the C17.1 policies (none, presets-only, minimal, naive with a seed, competent) with a learning-success rate, driving `createBattle`/`step`. Comparison against the Python simulator on the `luna-1-c2` campaign: waves reached per policy and learning rate. Admin build importing game-core (gzip size before and after; `no-phaser.test.ts` still green). Run time of the full check (policies × 3 learning rates × 20 naive seeds × the set's waves) in Node and in a browser Worker |
| Out of scope | Any admin UI; the bots judging new maps (LD5) |
| Files | `web/game-core/src/bot/`, `web/game-core/scripts/bot-vs-sim.ts`, `docs/validation/ld0-spikes.md` |
| Depends on | Phase 50 (campaign), Phase 56 (live pair) |
| Owner actions | Agree the tolerance (proposal: the TS competent bot's waves reached within ±2 of Python's at each learning rate) |
| Tests and how to run | `cd web && npx vitest run --project game-core`; `npx tsx web/game-core/scripts/bot-vs-sim.ts` |
| Deployed / how to see | Nothing deployed; the record in `docs/validation/ld0-spikes.md` |
| Exit criteria | Waves reached agree within the tolerance, or the gap is explained and the blocking rules are narrowed; gzip delta recorded; run time recorded, which sets the Worker budget (LD5) and the publisher Lambda timeout (LD6) |
| Risks | Bots give no useful signal [UNVERIFIED, scope §4]: then only the two C-target rules block and the rest stay warnings (ADR-0032) |

**How to review this phase**
1. The record's table: TS against Python per policy and learning rate.
2. That bots only use classes the wave set offers.
3. The gzip delta and the run time, and the budgets they set.

*Concept:* **spikes** — a small, throwaway-or-keep experiment that settles a risk before the expensive work commits to it.

---

### Phase LD1 — Design rules and the shared map module

**Goal.** One collect-all checker of the §5 map, pad and wave rules, and one map-drawing module shared by game and editor.
**Why now.** The editor (LD3), the publisher (LD6) and the player all need the same rules and the same drawing maths.

| Field | Detail |
|---|---|
| Scope | Scope §3.1 "Game-core, renderer and simulator changes"; §5 rules marked H and P |
| In scope | `planetProblems(doc, ruleset) -> {field, rule, severity}[]` (Block or Warn); `parsePlanet` throws on any hard problem, so the player behaves as before; `map/rules.ts`, `map/coverage.ts` (route length, integer units), `map/order.ts` (pad order by route progress, D5.2 arrow neighbours). Move `tileToPx`, `routeTiles` and the map ART entries from `web/player/src/game/layout.ts` and `assets.ts` to `@scd/shared/map`, adding ART entries for the catalogued decorations |
| Out of scope | Schema 2 (LD2); bot rules (S, LD5) |
| Files | `web/game-core/src/map/`, `web/game-core/src/data/game-data.ts`, `web/shared/src/map/`, `web/player/src/game/` |
| Depends on | LD0 |
| Owner actions | None |
| Tests and how to run | `cd web && npx vitest run`: every published planet passes; one known-bad fixture per rule; property test (any document with no hard problems runs through `routeTiles` and builds bounds); layout tests moved; sim-agreement green |
| Deployed / how to see | Nothing visible (the player draws the same map) |
| Exit criteria | `luna-1-c1` and `luna-1-c2` have no Block problems; each rule has a failing fixture; `build-bounds --check` unchanged |
| Risks | A new hard rule refusing a published document would break pinned runs: hard rules are only those the renderer already needs |

**How to review this phase**
1. The rule table in `map/rules.ts` against scope §5.
2. A problem names a field and a rule, never a value.
3. The move to `@scd/shared/map` changes no pixel.

*Concept:* **collect-all validation** — report every problem at once (for an editor), rather than stop at the first (for a loader).

---

### Phase LD2 — Planet document schema 2 and the player's map art

**Goal.** Several maps per planet, challenge-only waves, and per-map backdrop and decorations, read by both languages and drawn
by the player.
**Why now.** The editor writes schema 2; the player must read it first.

| Field | Detail |
|---|---|
| Scope | Scope §3.1 "Data model: planet document schema 2" |
| In scope | `schema: 2`, `maps{}`, `mapId` per wave set, `challengeWaves` with string IDs (C13 amendment), `map.art {backdrop, decorations}`; schema 1 still parses (absent `schema` = 1). `compileBattleConfig` picks the set's map; bounds gain `waveSets.<id>.pads`; Python passthrough and player-api refuses a pad from another map. Player: backdrop from `/pictures/v1/` with fallback to `luna-backdrop.webp`, decorations at depth 10 + y/1000, skipped on load failure, document pictures preloaded |
| Out of scope | Admin UI; asset manifest (LD8) |
| Files | `web/game-core/src/data/`, `web/game-core/src/sim/config.ts`, `web/game-core/scripts/build-bounds.ts`, `api/shared/bounds.py`, `api/shared/ops.py`, `web/player/src/game/`, `contracts/fixtures/` |
| Depends on | LD1 |
| Owner actions | **Release** (the schema-2 player must be live before any schema-2 data is) |
| Tests and how to run | Vitest and pytest: v1 and v2 parse; saved runs replay identically; bounds contract tests; published bounds files byte-identical; Moonbeam pixel-identical (Playwright screenshot) |
| Deployed / how to see | Nothing changes on screen; the release carries the parser |
| Exit criteria | All suites green; `build-bounds --check` unchanged for published pairs; a schema-2 fixture plays locally with a backdrop and decorations |
| Risks | An open browser tab still running the old player loading a schema-2 document: no schema-2 document becomes current until a release after this one (LD6 guard) |

**How to review this phase**
1. How schema 1 maps onto schema 2 in the parser.
2. Pad IDs unique across the document; per-set pads in bounds.
3. The skip-on-fail decoration loader.

*Concept:* **schema versioning** — new readers accept old documents; old readers never see new ones.

---

### Phase LD3 — Map editor, with level file download and upload

**Goal.** Admin → Levels: draw a route, place pads, backdrop and decorations, see problems live, save drafts, and download or
upload a level file.
**Why now.** From here the designer is useful with no new infrastructure: download, commit, normal release (scope §3.1).

| Field | Detail |
|---|---|
| Scope | Scope §3.1 walkthrough steps 1–7, 14 |
| In scope | Levels nav, list and pages; SVG canvas over the 20×11 grid; Route, Pads (coverage overlay), Decorations, Backdrop tools; keyboard cursor (arrows, Enter, Backspace, Esc); one undo/redo across the level; problems panel with jump-to-cell; unsaved edits per tab; second-tab warning; LEVEL draft lifecycle in the content table (create, `PUT draft` with DRAFT_CONFLICT, delete rules); conflict screen; **Download level file** and **Upload level file**; Background and Decoration picture kinds gain `consumer: "level"`; `picture_users` scans level drafts |
| Out of scope | Waves (LD4), test play (LD5), publishing (LD6) |
| Files | `web/admin/src/levels/`, `api/functions/admin_api/`, `api/shared/levels.py`, `contracts/routes.json`, `contracts/limits.json` |
| Depends on | LD2 |
| Owner actions | Release (optional, to use it on production) |
| Tests and how to run | Reducer and undo tests; keyboard-only Playwright run; pytest on moto; routes contract; ddblocal race test |
| Deployed / how to see | `admin.aliens.jackgl.com/#/levels` after a release |
| Exit criteria | A copy of Moonbeam edited, saved, downloaded and re-uploaded gives the same document; every editor action works by keyboard |
| Risks | Admin bundle growth (LD0 measured it); draft byte cap of 64 KB with 50 waves [ASSUMPTION; measure] |

**How to review this phase**
1. The editor reducer: every action is a pure function of state.
2. Undo is one history for the whole level.
3. The draft conflict path.

*Concept:* **command pattern undo** — store actions or snapshots so any edit can be reversed.

---

### Phase LD4 — Waves and wave sets: keyframes, fill-in, Vary

**Goal.** Edit campaign and challenge waves, build wave sets, and shape a ramp from a few keyframes.
**Why now.** Maps need waves before they can be tested.

| Field | Detail |
|---|---|
| Scope | Scope §3.1 walkthrough steps 8–9; §3.1a keyframes and Vary |
| In scope | Wave table (group chips, hpMult, speedMult; copy, scale over a range, introduce alien); derived columns (total aliens, HP, duration, peak live); keyframes with fill-in (counts and mixes interpolate; bosses stay on every tenth wave; hand overrides kept); Vary (seeded re-roll inside a difficulty budget, shown before keeping); challenge waves; wave-set and challenge editor with friendly ranges and presets on a mini map; impact warnings (waves a challenge uses; waves 41–49 feed endless) |
| Out of scope | Randomness per play (none: published waves are fixed, prompt.md:409) |
| Files | `web/admin/src/levels/waves/`, `web/game-core/src/map/keyframes.ts`, `contracts/fixtures/` |
| Depends on | LD3 |
| Owner actions | None |
| Tests and how to run | Model tests (fill-in, Vary with a fixed seed); TS/Python contract fixtures; G-15 errors land on the right cells |
| Deployed / how to see | Waves and Wave sets tabs |
| Exit criteria | Keyframes 1 and 50 regenerate a ramp that passes the hard rules; the same seed gives the same Vary roll |
| Risks | Fill-in breaking boss placement: bosses are fixed by wave number, not interpolated |

**How to review this phase**
1. The interpolation for counts and mixes.
2. Overrides surviving a keyframe move.
3. Vary's budget and its seed.

*Concept:* **seeded randomness** — the same seed gives the same result, so a design-time roll is reproducible.

---

### Phase LD5 — Test play with the bots

**Goal.** Run checks in a Web Worker and show, per wave and test player, whether the colony survives.
**Why now.** The balance rules (§5, S) need the LD0 bots wired to the editor.

| Field | Detail |
|---|---|
| Scope | Scope §3.1 walkthrough step 10; §4 option A; §5 balance and performance rules |
| In scope | Worker runner on the saved revision; bots at 0/60/100% learning; presets-only board; results table (green, amber, red) with a verdict; `testPlayedDraftRevision`; the two blocking rules (minimal clears 1–5; competent at 0% clears the set) and the warnings |
| Out of scope | The real renderer (LD12) |
| Files | `web/admin/src/levels/test/`, `web/game-core/src/bot/checks.ts` |
| Depends on | LD0, LD4 |
| Owner actions | None |
| Tests and how to run | The same revision gives the same table twice; known-bad levels (unwinnable, plays itself, too long) each raise their rule; run time within the LD0 budget |
| Deployed / how to see | Test tab |
| Exit criteria | The live campaign passes; each known-bad fixture fails for its reason |
| Risks | Run time on the laptop; the Worker reports progress and can be cancelled |

**How to review this phase**
1. Which rules block and which warn.
2. The Worker message protocol.

*Concept:* **Web Workers** — run heavy work off the page's main thread so the page stays responsive.

---

### Phase LD6 — The publisher

**Goal.** A Node Lambda that turns a checked draft into immutable game-data files and moves `current.json`, and the infrastructure
that lets only it do so.
**Why now.** Runtime publish is what makes the designer "entirely from the admin portal".

| Field | Detail |
|---|---|
| Scope | Scope §3.1 "Admin-api, publisher and infra changes"; scope-asset-kinds §3.0 |
| In scope | **First**: `scripts/publish_static.py` writes `current.json` only if absent or with a reseed flag, and `artefacts_from` rollback never overwrites it. Then: publisher Lambda (freeze flag → draft at revision → STALE_SOURCE check and section merge → `planetProblems` → pictures approved and of the right kind → bots → bank readiness → `buildBounds` → backdrop WebP under a byte cap → create-only `campaign/luna-1-a<n>.json` and `bounds/...` → `current.json` with If-Match → V#, GDPUBLISH and AUDIT rows in one transaction); `versions.json` per (version, wave set); create-run allow-list; publisher IAM; site bucket Deny on `game-data/*` writes except publisher and CI roles; throttles; Lambda timeout from LD0; one ADR (Proposed) amending spine S5.1, D-T10, ADR-0010, G-8, C13 |
| Out of scope | Publish UX (LD7) |
| Files | `scripts/publish_static.py`, `api/functions/publisher/` (Node 24), `infrastructure/modules/publisher/`, `infrastructure/main/`, `api/functions/player_api/handler.py`, `docs/decisions/` |
| Depends on | LD5 |
| Owner actions | **Release** (infrastructure: new Lambda, IAM, bucket policy; read the plan) |
| Tests and how to run | `terraform fmt`, `validate`, read-only `plan`; moto and ddblocal tests; player-api retire, invalid and resume per wave set; stale-source refusal; publisher bounds byte-identical to `build-bounds.ts` for the same input |
| Deployed / how to see | The publisher in the release plan; no admin button yet |
| Exit criteria | Plan shows only additions and the bucket policy change; parity test green; the release no longer overwrites `current.json` |
| Risks | A release reverting an admin publish (fixed first); two publishes at once (If-Match, one wins) |

**How to review this phase**
1. The order of the publisher's steps and where each can refuse.
2. The bucket Deny and who is excepted.
3. The ADR's account of what G-8 no longer sees.

*Concept:* **optimistic concurrency** — write only if the object is still the version you read (If-Match), else retry or refuse.

---

### Phase LD7 — Publish, preview and versions in the portal

**Goal.** Diff, checklist, tester preview, Publish, Make live, Retire, Mark invalid and version history in the admin portal.
**Why now.** The last tier 1 step: the owner can run the whole loop.

| Field | Detail |
|---|---|
| Scope | Scope §3.1 walkthrough steps 11–13; §3.1a planet versions |
| In scope | Diff against live; publish checklist (automatic ticks from validate, hand ticks); tester profiles and `preview` versions shown only to them on Home; Make live (rollback), Retire, Mark invalid per wave set; versions list with who and when; drawing spend per level and the Background sub-cap |
| Out of scope | New planets (LD9–LD10) |
| Files | `web/admin/src/levels/publish/`, `api/functions/admin_api/`, `api/functions/player_api/`, `web/player/src/shell/Home.tsx` |
| Depends on | LD6 |
| Owner actions | **Release**, then the end-to-end check: draft → preview with a tester → publish → new run pinned → rollback → old run resumes; mark a version invalid → resume ends gracefully |
| Tests and how to run | pytest (preview never reaches a non-tester; retire and invalid per set); Vitest for the diff; rollback test |
| Deployed / how to see | Publish tab and Versions panel |
| Exit criteria | The owner's end-to-end check passes on production |
| Risks | A preview leaking to a child: tester list checked server-side on create-run and resume |

**How to review this phase**
1. The tester check is on the server, not only the Home screen.
2. Invalid never counts as a loss (prompt.md:556).

*Concept:* **immutable versions with a moving pointer** — rollback is only a pointer change.

---

### Phase LD8 — Asset manifest and art sets

**Goal.** A versioned asset manifest the player loads art from, with tile sets, so a new planet can look different.
**Why now.** Tier 2 planets and the alien maker need art that is not hard-coded.

| Field | Detail |
|---|---|
| Scope | Scope §3.2 tier 2 row LD8; scope-asset-kinds §3.0 |
| In scope | Manifest schema and `m1` seed from the ART table; manifest preload; tile-set keys; Route tile picture kind (192 px, tiles join); extended picture delete guard; a run saved before the manifest resumes on `m1` |
| Out of scope | Atlas and performance work (Phase 64) |
| Files | `web/shared/src/manifest/`, `web/player/src/game/assets.ts`, `contracts/`, `api/shared/pictures.py`, `contracts/limits.json` |
| Depends on | LD7 |
| Owner actions | Release |
| Tests and how to run | Contract tests in TS and Python; old runs resume; Moonbeam pixel-identical; a manifest URL that 404s loads the repo sprite |
| Deployed / how to see | No visible change |
| Exit criteria | Every sprite the player draws comes through the manifest |
| Risks | Load time (AC-42): the manifest adds one request; measured |

**How to review this phase**
1. The fallback path for a missing picture.
2. The `m1` migration for saved runs.

*Concept:* **indirection through a manifest** — code names an asset; data says which file it is.

---

### Phase LD9 — Several planets in `current.json`

**Goal.** `current.json` lists released planets; the player offers a planet choice on Home.
**Why now.** The pointer must hold more than one planet before a second can be released.

| Field | Detail |
|---|---|
| Scope | Scope §3.2 "Data model" and "Changes" |
| In scope | `current.json` v2 (`planets[]`, top-level `campaignVersion` kept for one release); readers in TS and Python; one bounds file per listed pair; `newGame.ts` sends the chosen planet's version; Home planet choice; unlock after wave 20 on the previous planet; per-planet badge IDs; endless reads the planet's own waves 41–50 |
| Out of scope | The admin Planets page (LD10) |
| Files | `web/game-core/src/data/`, `api/shared/game_data.py`, `web/player/src/run/newGame.ts`, `web/player/src/shell/Home.tsx` |
| Depends on | LD8 |
| Owner actions | Release |
| Tests and how to run | Old-client contract tests; unlock tests; "an unreleased planet is never shown as playable" |
| Deployed / how to see | Home shows one planet until a second is released |
| Exit criteria | v1 and v2 readers agree; old clients keep working |
| Risks | R30 question demand grows with each planet |

**How to review this phase**
1. The one-release overlap for old clients.
2. The unlock rule on the server.

*Concept:* **expand and contract** — add the new field beside the old, move readers, then remove the old.

---

### Phase LD10 — The Planets page

**Goal.** Add a planet with name, icon, tile set and default backdrop, build its campaign, and release it.
**Why now.** The last tier 2 step.

| Field | Detail |
|---|---|
| Scope | Scope §3.2 "Admin UX" |
| In scope | Planets list; Add planet; Release (disabled until the campaign has 50 published waves and every check passes); append-only order; badge IDs |
| Out of scope | Reordering or removing a released planet (never) |
| Files | `web/admin/src/levels/planets/`, `api/functions/admin_api/`, `api/functions/publisher/` |
| Depends on | LD9 |
| Owner actions | Release; design a second planet when wanted |
| Tests and how to run | pytest lifecycle; release refused without 50 waves |
| Deployed / how to see | Levels → Planets |
| Exit criteria | A test planet released in a test, refused when incomplete |
| Risks | Each planet adds playtest, accessibility and acceptance work in Gate L (ADR-0032) |

**How to review this phase**
1. Why order is append-only (unlocks depend on it).

*Concept:* **append-only lists** — earlier entries never move, so references to them stay valid.

---

### Phase AM0 — Alien animation spike

**Goal.** Show whether a shared animator can make an acceptable walk cycle from one drawn frame.
**Why now.** The alien maker depends on it (scope-asset-kinds §3.2).

| Field | Detail |
|---|---|
| Scope | Scope-asset-kinds §3.2 "Animation" |
| In scope | Frame 01 with STYLE §9 group IDs; a TypeScript animator applying the STYLE §11 transform table to make 6 walk frames; compared with the hand-drawn `alien-blob-walk` frames; list of every state the renderer requests per kind and how each is made or falls back |
| Out of scope | Bosses (no boss maker) |
| Files | `web/shared/src/animator/`, `docs/validation/am0-animation.md` |
| Depends on | LD8 |
| Owner actions | Judge the frames against the hand-drawn ones |
| Tests and how to run | Vitest on the transforms; preview sheet |
| Deployed / how to see | Nothing; preview sheet in the record |
| Exit criteria | Owner verdict: good enough, or use the whole-sprite bob fallback |
| Risks | Derived frames look simpler than hand-drawn [UNVERIFIED] |

**How to review this phase**
1. The preview sheet side by side.

*Concept:* **procedural animation** — frames computed from transforms instead of drawn one by one.

---

### Phase AM1 — The alien maker

**Goal.** Make a plain alien (name, bounded hp, speed, leak, bounty, drawn art) that waves can use.
**Why now.** After the manifest and the animation verdict.

| Field | Detail |
|---|---|
| Scope | Scope-asset-kinds §3.2 |
| In scope | Sliders inside bounds; Draw with Claude, Alien kind; walk-cycle preview; a new ruleset version adding `aliens.<id>` (mechanics 1, no traits); art in the manifest; balance re-run for every wave set using it; approval with the kind checklist; a made alien's announcement card text (name and "what it does"), checked like other child-facing text, if Phase 66's announcement exists by then |
| Out of scope | Bosses; traits; tower maker (deferred past launch) |
| Files | `web/admin/src/levels/aliens/`, `api/functions/publisher/`, `web/game-core/src/data/` |
| Depends on | AM0 |
| Owner actions | Release; draw and approve an alien |
| Tests and how to run | Parser and bounds tests for the new ruleset; publisher test; a wave using the alien passes the checks |
| Deployed / how to see | Levels → Aliens; the alien appears in the wave table |
| Exit criteria | A made alien plays in a previewed challenge |
| Risks | A new ruleset version per alien; the publisher rebuilds bounds for every listed planet |

**How to review this phase**
1. The bounds on each slider.
2. Saved runs keep their ruleset.

*Concept:* **data-driven content** — new content is data the engine already knows how to run.

---

### Phase LD11 — Routes in any direction

**Goal.** Routes that turn left and enter or leave on any edge.
**Why now.** First tier 3 step; needs drawn tiles before the parser loosens.

| Field | Detail |
|---|---|
| Scope | Scope §3.3 |
| In scope | 11 route SVGs in `art/svg/map` (drawn, not mirrored); cap choice by first and last direction; portal, colony and leak offsets by direction; parser loosens only after the art is released |
| Out of scope | Several spawns, branches, diagonals (never; prompt.md and integer determinism) |
| Files | `art/svg/map/`, `web/shared/src/map/`, `web/player/src/game/BattleScene.ts`, `web/game-core/src/map/rules.ts` |
| Depends on | LD10 |
| Owner actions | Review the art; **release** before the parser change ships |
| Tests and how to run | Layout tests for all 12 tile cases; screenshots of 4 fixture maps (one per entry edge); Moonbeam pixel-identical; STYLE review |
| Deployed / how to see | The route tool stops greying out left turns |
| Exit criteria | Four fixture maps render correctly |
| Risks | Colony near the top edge needs inward framing [ASSUMPTION; screenshots prove it] |

**How to review this phase**
1. The screenshots.

*Concept:* **lookup tables over special cases** — one table maps (in, out) directions to a tile.

---

### Phase LD12 — Real-renderer preview

**Goal.** Watch or play a draft in the real game, in a new tab on the admin site.
**Why now.** Numbers from bots miss what a level looks like.

| Field | Detail |
|---|---|
| Scope | Scope §4 option C |
| In scope | `battle-preview.html`, a second build entry of web/player published to the admin bucket under `/preview/`; draft passed by same-origin BroadcastChannel; bot or self play; jump to wave; 1x/2x/4x |
| Out of scope | Iframe preview (needs a CSP change on the children's site) |
| Files | `web/player/battle-preview.html`, `web/player/src/preview/`, `scripts/publish_static.py`, release manifest |
| Depends on | LD11 |
| Owner actions | Release |
| Tests and how to run | No network writes (Playwright request log); AC-04 test; release manifest allows the entry |
| Deployed / how to see | Test tab → Watch wave N / Play it yourself |
| Exit criteria | A draft plays with no API call |
| Risks | Phaser leaking into the admin bundle (the no-phaser test guards it) |

**How to review this phase**
1. The request log: nothing written.

*Concept:* **same-origin messaging** — BroadcastChannel passes data between tabs of one site with no server.

---

### Phase LD13 — Curve tools

**Goal.** Shape difficulty with curves against the C8 anchors.
**Why now.** The last tier 3 step.

| Field | Detail |
|---|---|
| Scope | Scope §3.3 "Admin UX" (Waves tab) |
| In scope | Curve panel: toughness against C8.1 anchors, simulated margin against the C8.3 sawtooth, duration against the C17 bands; "set hpMult from curve" over a range; curve presets; endless preview for waves 51–60 |
| Out of scope | Anything that changes per play |
| Files | `web/admin/src/levels/waves/curves/`, `web/game-core/src/map/curves.ts` |
| Depends on | LD12 |
| Owner actions | Release at the gate |
| Tests and how to run | Model tests |
| Deployed / how to see | Waves tab curve panel |
| Exit criteria | Setting hpMult from the curve gives margins within 15% of the target |
| Risks | Low |

**How to review this phase**
1. One curve against its anchor table.

*Concept:* **piecewise interpolation** — a curve through a few points defines every value between them.

### Phase LD14 — Make a map for me

**Goal.** A button that makes a map (route, pads, decorations) meeting the design rules, to start from or keep.
**Why now.** Owner, 2026-11-18: "it'd be cool to have a feature which auto creates a map with route, pads, decorations
etc which fits the specs as it's quite hard to design". Added after LD13; [PROPOSAL] design agreed in chat the same day.

| Field | Detail |
|---|---|
| In scope | game-core `generateMap` (seeded; route by trial with 4–5, 6–7 or 8–9 turns between chosen edges; 12–16 pads greedy on reach; decorations where the rule allows; or keep the designer's route), scored with the new `mapProblems` and `routeDesignProblems`; the Map tab panel (portal and colony edge, turns, pads, decorations and their source, keep my route, map number, Make a map, Another one); one undoable edit |
| Out of scope | Waves (the LD13 curve tools); a test-player check of each map (Measure margins does that) |
| Files | `web/game-core/src/map/generate.ts`, `web/game-core/src/map/rules.ts`, `web/admin/src/levels/MapMaker.tsx`, `web/admin/src/levels/editorModel.ts` |
| Depends on | LD11 |
| Owner actions | Release; try it |
| Tests and how to run | `generate.test.ts` (150 seeds over every edge, twist and pad count), `MapMaker.test.tsx`, `editorModel.test.ts` |
| Deployed / how to see | Level editor → Map tab → Make a map for me |
| Exit criteria | Every generated map has no hard or blocking problem; the same map number makes the same map; Ctrl+Z restores the map before |
| Risks | Low: it only proposes a map; the designer still publishes it through the same checks |

[Record](validation/ld14-map-maker.md).

### Phase LD15 — Make the waves for me

**Goal.** A button that makes all 50 campaign waves for a level, then tunes them with the test player.
**Why now.** Owner, 2026-11-18: "can we get it to auto-create everything? number of rounds, alien dispersal across
waves". Choices agreed the same day: campaign waves (challenges later), tuned automatically.

| Field | Detail |
|---|---|
| In scope | game-core `generateWaves` (seeded; aliens in `introductionOrder`, each first on its own at the Moon's introduction waves; a boss with a light escort on every tenth wave; mixed waves from a scheduled-health budget read from luna-1-c2; hpMult on C8.1, speedMult the Moon's late rise; spaced to 25 s and the soft cap); the Waves tab panel (aliens to use, difficulty preset, tune, waves number, Make the waves, Another set, Stop); `curves/tune.ts` (measure on three workers, fit, up to three fits); a level without the campaign gets the campaign card |
| Out of scope | Challenge wave sets; changing the campaign's fixed shape (50 waves, meteors after 9, 19, 29, 39, 49) |
| Files | `web/game-core/src/waves/generate.ts`, `web/admin/src/levels/WaveMaker.tsx`, `web/admin/src/levels/curves/tune.ts`, `web/admin/src/levels/levelFile.ts` (`campaignCard`, `routeTiles`) |
| Depends on | LD13 |
| Owner actions | Release; try it |
| Tests and how to run | `waves/generate.test.ts` (40 seeds through the parser), `WaveMaker.test.tsx` |
| Deployed / how to see | Level editor → Waves tab → Make the waves for me |
| Exit criteria | Generated waves parse and keep the designer's limits; each alien arrives alone; tuning leaves ordinary waves within 15 % of the margin target or names the ones that are not; Ctrl+Z restores the waves before |
| Risks | Medium: tuning time on the children's laptop is unmeasured (node: 24 s a pass on one core, three workers per pass) |

[Record](validation/ld15-wave-maker.md).

### Phase LD16 — Get it ready

**Goal.** One button on the Publish tab that does the checklist's automatic steps: save, run the checks, Validate.
**Why now.** Owner, 2026-11-18, pasting the checklist with three steps "Not yet": a button that does all three agreed
the same day.

| Field | Detail |
|---|---|
| In scope | Publish tab → Get it ready: stops first on a problem the editor shows; saves unsaved edits (as Save); runs the checks on the saved draft and records them (as the Test tab, which then shows that run); runs Validate on the server; says which step stopped it and why, or "Ready" |
| Out of scope | The hand ticks (a person looks at the map) and Publish itself |
| Files | `web/admin/src/levels/LevelEditor.tsx` (`getReady`), `web/admin/src/levels/publish/PublishTab.tsx`, `web/admin/src/levels/TestTab.tsx` (`lastReports`) |
| Depends on | LD5, LD7 |
| Owner actions | Release; try it |
| Tests and how to run | `TestTab.test.tsx` ("Publish tab → Get it ready") |
| Deployed / how to see | Level editor → Publish tab → Get it ready |
| Exit criteria | With an unsaved edit, one press saves (revision +1), records the checks on that revision and validates it; a design problem stops it before anything is sent |
| Risks | Low: it runs the same calls as the three buttons; the server repeats every check at publish |

### Phase LD17 — Copy from another level

**Goal.** Bring another level's campaign waves and challenges, or the live campaign's waves, into this level.
**Why now.** Owner, 2026-11-18: "also add the ability to copy waves wave sets etc from another map".

| Field | Detail |
|---|---|
| In scope | Waves tab → Copy from another level: any other level's saved draft (any planet) or the live campaign's waves; campaign waves with the campaign card and keyframe marks; every challenge wave set and challenge wave, renamed "<other>-x" to "<this>-x" with their references; preset astronauts kept where this map has the pad, the rest left out and counted; one undoable edit |
| Out of scope | The live planet's challenges (tied to the live maps); merging two campaigns |
| Files | `web/admin/src/levels/copyWaves.ts`, `web/admin/src/levels/CopyWaves.tsx`, `web/admin/src/levels/WavesTab.tsx` |
| Depends on | LD4 |
| Owner actions | Release; try it |
| Tests and how to run | `copyWaves.test.ts` (the copied level has no hard problem), `CopyWaves.test.tsx` |
| Deployed / how to see | Level editor → Waves tab → Copy from another level |
| Exit criteria | A level with a campaign and a challenge copied onto another map passes the design rules; nothing outside the choice changes |
| Risks | Low: it only edits the draft; the usual checks still run before publishing |

### Phase LD18 — Make the whole level for me

**Goal.** One button on New level makes a complete level from one number: a map, the 50 campaign waves (tuned when
asked) and challenge wave sets, each a sensible default the operator can change afterwards.
**Why now.** Owner, 2026-11-18: "i'd like to make wave sets also - so essentially there's one button which makes it all
for me - a complete new level - randomised within sensible defaults".

| Field | Detail |
|---|---|
| In scope | Levels → New level → Start from "Make it all for me" (the default): the map (LD14's generator; turns, 13–15 pads and 6–10 Moon decorations drawn from the number, the next number tried when one makes no map); the waves (LD15; tuning with the test player on by default); 0–4 challenges (default 3): an opening (waves 1 to 3–5, no presets, the campaign's credits), a boss fight (the 2–3 waves before wave 10 or 20, and the boss), then middles in 11–19 and 21–29. Each challenge starts from the board the competent test player had built by its first wave at 0 % learning: 60 % of those astronauts stay as presets and half the price of the rest comes back as credits; the astronauts unlocked by then are offered and the pads open by then are open; a meteor challenge halfway through a set of 4 or more waves. Each is played: the competent player at 0 % must clear it (astronauts, then credits, given back until it does; left out with a note otherwise), and astronauts are taken away while the presets alone would clear it. One worker per challenge. The campaign waves are ticked when the planet has no campaign yet; otherwise the waves are made on this map only as the challenges' own challenge waves ("<levelId>-w12"), with no boss challenge (challenge waves hold no boss). The editor opens with a line saying what was made |
| Out of scope | A backdrop picture (the planet's default is used, as for any new level); library decorations; badges |
| Files | `web/game-core/src/bot/challenges.ts`, `web/admin/src/levels/maker/` (`wholeLevel.ts`, `challenges.ts`, `challenges.worker.ts`, `LevelMaker.tsx`), `web/admin/src/levels/LevelListPage.tsx`, `web/admin/src/levels/LevelEditor.tsx` (the carried message) |
| Depends on | LD5, LD14, LD15 |
| Owner actions | Release; try it |
| Tests and how to run | `game-core/src/bot/challenges.test.ts` (generated maps and campaigns: every challenge parses and the competent player wins it at 0 %, the same from the same number, a worker's single challenge equals the list's, own challenge waves without bosses); `admin/src/levels/LevelListPage.test.tsx` (one button with and without the campaign, Stop) |
| Deployed / how to see | Admin → Levels → New level: give a name, keep "Make it all for me", Make the level |
| Exit criteria | A made level opens in the editor with no problem that stops publishing, and its challenges pass the checks that block publishing |
| Risks | Time: in node one level's four challenges take 15–27 s one after another (2026-11-18), so about the furthest one alone with a worker each, plus about half a minute of tuning; the time on the children's laptop is **[UNVERIFIED]** (the owner times it) |

### Phase LD19 — Levels by planet; copy and move a level

**Goal.** The Levels page shows each planet with its levels under it and what each has live there, and a level can be
copied to any planet or, while it has never been published, moved to another.
**Why now.** Owner, 2026-11-19: a level meant for a new planet went onto the Moon (the planet choice was hidden with one
planet) and its campaign replaced the Moon's; "mapping maps to planets" (chosen: levels grouped by planet, copy a level
to a planet, move a level's planet).

| Field | Detail |
|---|---|
| In scope | R62 `PUT /api/admin/levels/{id}/planet {planetId}`: a level still DRAFT moves (its last test play is dropped: it was against the old planet's version); a published one (live or sent to testers) is 409 LEVEL_PUBLISHED, since saved games are pinned to its versions. Levels page: one table per planet (released ones in unlock order, then the rest) with "Live here" (campaign map, challenges) from each planet's live document; Copy to planet… (any level: new name and ID, the map, pads, challenges and challenge waves renamed to the new ID; "Bring the 50 campaign waves" ticked when the planet has no campaign yet, with a warning when publishing would replace one); Move to planet… (drafts only) |
| Out of scope | Moving a published level (copy it); deleting a planet |
| Files | `api/shared/level_admin.py`, `contracts/routes.json`, `api/functions/admin_api/handler.py`, `web/admin/src/levels/copyLevel.ts`, `web/admin/src/levels/PlanetLevels.tsx`, `web/admin/src/levels/LevelListPage.tsx` |
| Depends on | LD10, LD17 |
| Owner actions | Release (the plan adds one API Gateway route, R62); try it |
| Tests and how to run | `api/tests/unit/test_planet_admin.py` (move and back, unknown planet, published refused); `admin/src/levels/copyLevel.test.ts`; `admin/src/levels/LevelListPage.test.tsx` (grouping, copy a published level onto another planet, move a draft) |
| Deployed / how to see | Admin → Levels: the planets with their levels; Copy to planet… on any level |
| Exit criteria | A copy opens in the editor on the chosen planet with no problem that stops publishing; a published level offers no Move |
| Risks | A copy without the campaign keeps challenges that name campaign wave numbers: on a planet with no campaign yet the editor shows the problem until the planet has one |

### Phase LD20 — Make a planet for me

**Goal.** From a theme, one panel draws a planet's icon and backdrop for approval, adds the planet and makes its
campaign level, ready to send to testers.
**Why now.** Owner, 2026-11-19: "a concept of planet being made automatically should also be a thing" (chosen: "theme
in, everything out").

| Field | Detail |
|---|---|
| In scope | Planets → Make a planet for me: a theme (3–40 characters) suggests the name ("ice crystals" → "Ice Crystals Planet") and the ID; the icon (kind planet) and the backdrop (kind background, 3 drawing places) are drawn from fixed descriptions built on the theme (the backdrop asks for no paths, creatures or buildings), or chosen from approved pictures (the backdrop may be none: the Moon ground). Each drawing is shown with the "no letters, numbers or words" tick and kept only on "Approve and use it" (R34 approve). Then one button adds the planet (R54, look "moon") and makes its campaign level "<planetId>-map" with Make it all (LD18: the 50 campaign waves, tuned by default, 0–4 challenges, default 3) against the new planet's empty base, on the planet's backdrop, and opens it in the editor |
| Out of scope | Sending to testers and Release (the person's steps); new route-tile looks; more than one level |
| Files | `web/admin/src/levels/planets/makePlanet.ts`, `web/admin/src/levels/planets/PlanetMaker.tsx`, `web/admin/src/levels/planets/PlanetsPage.tsx` |
| Depends on | LD10, LD18, Phase 42b (drawing) |
| Owner actions | Release; try it: make a planet, send its level to testers, play it as a tester |
| Tests and how to run | `admin/src/levels/planets/PlanetsPage.test.tsx` (theme to planet and level with both drawings approved; a drawing cap; approved pictures instead); `admin/src/levels/planets/makePlanet.test.ts` (names, descriptions within 200 characters) |
| Deployed / how to see | Admin → Levels → Planets → Make a planet for me |
| Exit criteria | A theme gives an unreleased planet with an approved icon and backdrop and a campaign level that opens in the editor with no problem that stops publishing |
| Risks | Drawing quality: the backdrop description is a **[PROPOSAL]**, and a backdrop that looks like a path or an alien fails the Publish tab's hand ticks (draw again); the drawing caps (a background takes 3 places) |

### Phase LD21 — Make it all again

**Goal.** One button in the editor remakes the open level (a new map, with waves and challenges made for it), and a
map edit can no longer leave a challenge astronaut on a pad that is gone or not open yet.
**Why now.** Owner, 2026-11-19: "pad "lava-meltdown-p11" is not open when preparing wave 14" after Make a map for me on
a level with challenges, and "surely it'd be better to have a single button which does EVERYTHING". The map maker
replaced the pads but kept the challenges' preset astronauts on the old pad IDs, which now meant other pads, some
opening after the challenge starts.

| Field | Detail |
|---|---|
| In scope | Map tab → Make it all again (LevelMaker in the editor): makeWholeLevel for this level ID (the level's own campaign ticked when it has one; as many challenges as it has; tuned by default), keeping the name, the map's name and the backdrop, as one undo step, not saved until saved. Every map edit fits the presets (`fitPresets`): an astronaut moves with its pad when the pad is renumbered (same cell), and goes when no pad is left on its cell or the pad opens at or after the challenge's `padsOpenAsForWave`; the status line names the challenges that lost one. A draft saved with such a preset is fitted when it opens (shown as unsaved). Make a map for me is now "Make only a new map" |
| Out of scope | Keeping published challenge IDs across a remake (the impact warnings show what a publish removes) |
| Files | `web/admin/src/levels/levelFile.ts`, `web/admin/src/levels/editorModel.ts`, `web/admin/src/levels/maker/LevelMaker.tsx`, `web/admin/src/levels/LevelEditor.tsx`, `web/admin/src/levels/MapMaker.tsx` |
| Depends on | LD14, LD18 |
| Owner actions | Release; open Lava Meltdown: the broken astronaut is taken off (save), or press Make it all again |
| Tests and how to run | `admin/src/levels/editorModel.test.ts` (generated map, renumbered pad, pad opening too late, a draft fitted when it opens); `admin/src/levels/LevelEditor.test.tsx` (a broken draft fitted, then Make it all again and saved with every preset on an open pad) |
| Deployed / how to see | Admin → Levels → a level → Map tab → Make it all again |
| Exit criteria | No editor action leaves a "pad … is not open when preparing wave …" problem; one button remakes map, waves and challenges |
| Risks | A remake replaces challenges the level already published under new IDs; children's started games keep their pinned version |

### Phase LD22 — Maps instead of planets

**Goal.** The admin speaks only of maps: each map is its own adventure on Home (50 waves and its challenges), every
map is open from the start, and publishing a map puts it on Home (ADR-0043, Proposed).
**Why now.** Owner, 2026-11-20, after "Fire Planet" (a level on the Moon) replaced the Moon's campaign: "drop the
concept of planets - and just do maps as i think its overly complicated"; chosen: "Each map is its own adventure" and
"All open from the start".

| Field | Detail |
|---|---|
| In scope | `player-api`: every released planet unlocked, no PLANET_LOCKED. Player: the Home and My progress heading reads "Maps". Admin: the Levels tab is Maps; New map (no planet choice; ID a letter first, at most 34) makes the map's planet (R54, the map's name, look "moon", its backdrop) and its level, always with 50 waves (made by Make it all, or the Moon's for a template or upload); the list shows each map's place ("On Home", "Testers only", "Not yet") and the older levels on the Moon with "Make it its own map" (a draft moves with R62 and gets the Moon's waves if it has none; a published level is copied into a new map and stays on the Moon). Publish on a map not on Home publishes, then releases its planet (R56); "Put it on Home" releases alone. Make it all for me always makes the 50 waves. The Planets page, Make a planet for me (LD20) and Copy/Move to planet (LD19) are removed; `#planets` opens Maps |
| Out of scope | Changing game data, routes or infrastructure (planets stay underneath); a map picture on Home other than the silhouette (the planet icon stays null); taking a map off Home (release is irreversible; retire its wave sets in Versions) |
| Files | `api/functions/player_api/handler.py`, `web/player/src/copy/en-GB.ts`, `web/admin/src/levels/maps.ts`, `web/admin/src/levels/MapList.tsx`, `web/admin/src/levels/LevelListPage.tsx`, `web/admin/src/levels/publish/PublishTab.tsx`, `web/admin/src/levels/maker/LevelMaker.tsx`, `web/admin/src/levels/levelFile.ts`, `web/admin/src/routes.ts`, `docs/decisions/0043-maps-instead-of-planets.md` |
| Depends on | LD10, LD18, LD19, LD21 |
| Owner actions | Release. Then restore the Moon: Versions → make luna-1-a1 live (luna-1-a2 put the Fire Planet map in as the Moon's campaign). Then Maps → Older levels on the Moon → Fire Planet → Make it its own map, Get it ready, Publish: it goes on Home. In Versions, retire the Fire Planet challenges on the Moon if they should not stay there. Review ADR-0043 |
| Tests and how to run | `api/tests/unit/test_runs.py`, `api/tests/unit/test_current.py` (open from the start); `admin/src/levels/maps.test.ts`; `admin/src/levels/LevelListPage.test.tsx` (template map, made map, older Moon level copied into a map, taken IDs, upload, delete); `admin/src/levels/publish/PublishTab.test.tsx` (Publish then release, Put it on Home, a refused release) |
| Deployed / how to see | Admin → Maps; the child's Home lists every published map |
| Exit criteria | A new map, published, is on Home for every child without any planet step; no admin screen mentions planets |
| Risks | A map published live cannot leave Home; a release refused after a good publish (the question bank) leaves the map "Testers only" until Put it on Home works |

### Phase LD23 — Home is a list of maps

**Goal.** The child's Home is one simple list of maps.
**Why now.** Owner, 2026-11-20: "i think we scrap planets and just have a list of maps - really simple"; chosen: "Play,
plus small challenge buttons" and "A small drawing of the map itself".

| Field | Detail |
|---|---|
| In scope | Home keeps the Continue card and the bottom buttons; below it, "Maps": one card per map with a drawing of the map (its ground, route and pads, read from the map's published planet document, `/game-data/campaign/<version>.json`; the Moon ground when it cannot be read), its name, Play (its 50-wave adventure; the live one before a tester's preview) and its challenges as small buttons. Removed: the "New game: <planet>" sections, the single New game button and the planet panel (icons, the wave-set list, "Coming later") |
| Out of scope | API changes (the cards come from `GET /api/planets` as before); a map picture drawn by hand |
| Files | `web/player/src/shell/Home.tsx`, `web/player/src/shell/mapSketch.tsx`, `web/player/src/shell/shell.css`, `web/player/src/copy/en-GB.ts`, `web/player/e2e/local/keyboard.spec.ts`, `web/player/e2e/deployed/support.ts` |
| Depends on | LD22 |
| Owner actions | Release; look at Home as a child |
| Tests and how to run | `player/src/shell/Home.test.tsx` (cards, Play and challenges start the right game, previews, the sketch reader); `npx playwright test -c playwright.local.config.ts` in `web/player` (keyboard-only game and axe scans, Home included) |
| Deployed / how to see | The child's Home |
| Exit criteria | Each map appears once, with a picture, its name and Play; no planet words on Home |
| Risks | Each card fetches its map's planet document once (immutable, cached); a map that fails to load shows the plain ground |

### Phase LD24 — Take a map off Home

**Goal.** Every map on Home is managed in the admin, Moonbeam Colony included (owner 2026-12-06: "it's probably easier
if we just remove it as i want all games to be handled through the admin portal").

| Field | Detail |
|---|---|
| In scope | R71 `POST /api/admin/planets/{id}/hide` through the publisher (`hide_planet`): the map leaves current.json's planets (If-Match), so no new game starts on it (POST /api/runs already refuses a planet current.json does not list); versions.json and the pinned versions are untouched, so games already started resume; the registry item becomes HIDDEN with the version that was live (luna-1 gets an item the first time), so R56 puts it back; the last map on Home is refused (LAST_MAP). Admin → Maps: Take off Home… (with a confirm) on every map on Home, Moonbeam Colony included; Put back on Home on a map taken off. Saved games names a game on a map off Home "An older map" |
| Out of scope | Deleting the repository's game data (released files are never deleted, G-8); the old Moon levels (still hidden, as LD22 left them) |
| Files | `api/shared/{gd_publish,planet_admin,planets}.py`, `api/functions/{game_data_publish,admin_api}/handler.py`, `contracts/routes.json` (R71), `web/admin/src/{api.ts,levels/MapList.tsx,levels/LevelListPage.tsx}`, `web/player/src/shell/SavedGames.tsx` |
| Owner actions | Release (one new API route, so the release's plan adds it). Then Admin → Maps → Moonbeam Colony → Take off Home…; check Home as a child; a saved game on Moonbeam still continues |
| Tests and how to run | `api/tests/unit/test_gd_publish.py` (off Home and back, the last map refused), `test_planet_admin.py`, route counts (71); `admin/src/levels/LevelListPage.test.tsx`; `player/src/shell/SavedGames.test.tsx` |
| Exit criteria | Moonbeam Colony can be taken off Home and put back from the admin; a game already started on it still plays |
| Risks | With Moonbeam off Home, current.json's top-level `campaignVersion` is the first map left on Home: a new map without waves of its own then starts from that map's 50 waves, and the boss trial plays that map's campaign. The first map on Home must therefore have a full campaign with boss waves (a release requires both) |

### Phase LD25 — Every map editable, no "Moon" in the admin

**Goal.** Maps are standalone and all editable in the admin; the admin no longer talks about "the Moon" (owner
2026-12-06: "you need to remove all prior references to the moon can't we just have them completely edtiable standalone
maps").

| Field | Detail |
|---|---|
| In scope | Admin → Maps: the intro and the older-levels notice no longer mention the Moon ("N older levels are not maps yet. Turn them into maps…"); the built-in Moonbeam Colony row says it is built into the game and offers **Make an editable copy**, which makes a new map from Moonbeam Colony's 50 waves for the owner to edit, publish and put on Home; once the built-in one is taken off Home (LD24) it is no longer listed. "Moon decorations" in the map maker is "Built-in decorations" |
| Out of scope | Internal names (`MOON`, `onTheMoon`, the art set `"moon"`): stored in released game data, not shown, so they stay. The repository's built-in campaign itself (released files are never deleted, G-8) |
| Files | `web/admin/src/levels/{MapList,LevelListPage,MapMaker}.tsx`, `LevelListPage.test.tsx` |
| Owner actions | After the release: Admin → Maps → Turn them into maps… (once, for the 3 older levels); Make an editable copy of Moonbeam Colony, edit, publish and Put on Home; then Take off Home… on the built-in Moonbeam Colony |
| Tests and how to run | `npx vitest run admin/src/levels` (the copy has 50 waves and its own planet; no "the Moon" on the page; the built-in row goes once off Home) |
| Exit criteria | Every map on Home is one the admin can edit; the admin shows no "Moon" wording |
| Risks | The copy is a new map, so saved games on the built-in Moonbeam Colony stay on it (they resume; LD24) and do not move to the copy |

---

## Stage YG — School years: Year 2 and Year 4, Easy or Hard (owner 2026-11-28)

The owner, 2026-11-28: "on the family branch i would like to now make a module for year 4s and years 2s ... when you
choose a game mode you can do easy / hard mode and hard mode does the year above in terms of the curriculum - stick on
this for now" [CONFIRMED by owner 2026-11-28]. Chosen in chat: a School year setting, Easy or Hard per game at Play,
grammar and punctuation as the third subject for Years 3–5, questions drafted with AI in the admin
([ADR-0056](decisions/0056-school-years-and-hard-mode.md)). The `family` branch is open again for this stage; nothing
from it is merged into `dev`.

### Phase YG1 — School years and Easy or Hard

**Goal.** A child's school year, not their age, picks their questions, and each new game can be Easy (their year) or
Hard (the year above).
**Why now.** The first step for Year 2 and Year 4: Year 4 had no band at all (ages 5–7 only).

| Field | Detail |
|---|---|
| In scope | `contracts/limits.json`: `ageBands` 5–11 and `schoolYears` (names, firstBand 5). `api/shared/profile.py`: `schoolYear` on PUT/PATCH (PUT needs it, or a date of birth from an older player), `band_for` (school year + 5, Hard + 1; an older profile's age 5–7). `player-api`: GET /api/me and /api/planets give `schoolYear`, `ageBand` and `hardAgeBand`; POST /api/runs takes `difficulty` and pins it; run summaries and views carry it. Player: setup asks the school year (the birthday picker goes); Home shows the year with Change (PATCH) and asks "How hard?" at Play and at each challenge; Continue marks Hard. Admin: bands shown as school years (lists, filters, editor, new activity, bank status) |
| Out of scope | Questions for Years 3–6 (YG2–YG4); renaming the `ageBand`/`minAge`/`maxAge` fields |
| Files | `contracts/limits.json` (and the generated `web/shared/src/limits.ts`, `web/game-core/src/rules/contracts.generated.ts`), `api/shared/profile.py`, `api/shared/runs.py`, `api/functions/player_api/handler.py`, `web/shared/src/schoolYears.ts`, `web/shared/src/api/types.ts`, `web/player/src/shell/{ProfileSetup,SchoolYearPicker,Home,Shell}.tsx`, `web/player/src/run/newGame.ts`, `web/player/src/dev/devServices.ts`, `web/admin/src/{activityList.ts,pages/ActivityListPage.tsx,editor/*,bank/*}` |
| Depends on | LD23 |
| Owner actions | Release; on each child's Home press Change and set their school year (Year 2, Year 4) |
| Tests and how to run | `api/tests/unit/test_school_years.py` (bands per year, Hard, an older profile, bad years and difficulties, Hard with no questions); `test_profile.py`, `test_runs.py` (shapes); `player/src/shell/Home.test.tsx` (YG1 block), `Shell.test.tsx` (setup); `shared/src/schoolYears.test.ts`; admin list, editor, identity and bank tests; `npx playwright test -c playwright.local.config.ts keyboard` |
| Deployed / how to see | A new profile asks the school year; Home: "School year: Year 2 · Change"; Play → How hard? |
| Exit criteria | A Year 2 profile's Easy game pins band 7, Hard band 8; a Year 4 profile pins 9 and 10; existing profiles keep playing |
| Risks | Until YG4, Year 4 and Year 2 Hard answer "Questions for this year are still being made" |

### Phase YG2 — Grammar, and topics for Years 3 to 5

**Goal.** The curriculum, written down: topic tables for Years 3, 4 and 5 in maths, spelling and a new subject, grammar
and punctuation, so drafting and selection know what each year covers.

| Field | Detail |
|---|---|
| In scope | Plan C19.11–C19.19: topic tables for Years 3 (band 8), 4 (band 9) and 5 (band 10) in maths, grammar and punctuation, and spelling (98 topics; Appendix 1 spelling shared 8–9 and 10–11); `scripts/gen_topics.py` reads "Band n (Year m)" tables; `contracts/topics.json` regenerated (186 topics). The `grammar` subject through content validation, selection (`subjects_for`, `for_band`: bands 8+ rotate maths, grammar, spelling; a band takes only its own subjects; grammar has phonics's thresholds), endless mode, the publisher's bank check, bank status (all seven bands), the admin (prefix `gr-`, "Grammar and punctuation") and My progress (phonics and grammar cards only once played) |
| Out of scope | Questions for these topics (YG3, YG4); generators for Year 3–5 maths (the drafting tool comes first) |
| Files | `docs/plan/C-game-and-learning-design.md`, `scripts/gen_topics.py`, `contracts/topics.json`, `api/shared/selection/{bank,plan,eligibility,endless}.py`, `api/shared/{content,ops,gd_publish}.py`, `api/functions/player_api/handler.py`, `web/game-core/scripts/gen-contracts.ts` (and the generated `web/shared/src/topics.ts`), `web/admin/src/editor/{identity,model}.ts`, `web/player/src/progress/MyProgress.tsx`, `web/player/src/copy/en-GB.ts` |
| Depends on | YG1 |
| Owner actions | Review the topic tables in C19.11–C19.19 (the curriculum codes are marked UNVERIFIED until checked against the DfE documents) |
| Tests and how to run | `api/tests/unit/test_grammar_rotation.py`; `test_selection_eligibility.py`, `test_selection_bank_status.py`, `test_gd_publish.py`, `test_topics.py` (seven bands, grammar thresholds, 186 topics); `python3 scripts/gen_topics.py --check`; `shared/src/topics.test.ts`; admin `identity.test.ts` |
| Exit criteria | A Year 3 game's slots rotate maths, grammar, spelling; bank status lists grammar for Years 3–6 and phonics to Year 2; the registry holds every Year 3–5 topic |
| Risks | The curriculum references are from memory until checked; a topic list the owner wants changed is a C19 edit and a regenerate (topic IDs are append-only once questions use them) |

### Phase YG3 — AI drafting in the admin

**Goal.** The owner drafts questions for a year, subject and topic with OpenAI (the key picture generation uses), reads
them in the editor, and approves the good ones.

| Field | Detail |
|---|---|
| In scope | R63 `POST /api/admin/draft-jobs` and R64 `GET /api/admin/draft-jobs/{jobId}` on admin-api (`shared/draft_admin.py`): a job item `DRAFTJOB`, one place in the drawing caps, an `activity-drafts` message on the picture-jobs queue. picture-gen takes it (`draft_job`): the same claim, queue age, key, deadline and error codes as a drawing; OpenAI `responses.create` with structured output; result.json with the drafts that pass the editor's checks and the rejected ones with their problem names; one `draft_usage` line (counts only). `shared/drafting.py`: the request rules, the fixed instructions (British English, the year's curriculum, one correct answer, no pictures), the answer shape, and each draft built into a FIXED activity (MULTIPLE_CHOICE with four options in an order drawn from the job ID, or TYPED: a number to 999 or a word with a clue), checked by `content.definition_problems`. Admin: Activities → Draft questions with AI (`#draft-questions`): year, topic, type, how many, notes; the job followed; each draft shown with its answer; Save as a draft (the subject's next ID, R23 then R25) or Discard; rejected drafts listed. **Draft a whole year** (owner 2026-11-30): every ticked topic of Year 3, 4 or 5, two jobs at a time (the queue runs two and drops a job that waits 15 minutes), each draft saved at once as an unpublished activity, the run kept in the browser so Resume carries on after a reload or the daily limit; Reception to Year 5 (topics that need a sound start unticked). **Review and publish drafts** (owner 2026-12-05): every unpublished draft on one screen, ticked; one confirming tick validates and publishes the ticked ones (changes C22.3's per-activity review) |
| Out of scope | Pictures or sounds in drafts; other interaction types; saving without the owner pressing Save; a separate queue, function or cap (drafting shares the picture machinery, so no new AWS resource) |
| Files | `api/shared/{drafting,draft_admin}.py`, `api/functions/picture_gen/handler.py`, `api/functions/admin_api/handler.py`, `api/shared/log.py`, `contracts/routes.json` (R63, R64), `web/admin/src/{api.ts,routes.ts,App.tsx,pages/DraftPage.tsx,pages/ActivityListPage.tsx,testing/fakeApi.ts}` |
| Depends on | YG2 |
| Owner actions | Release (two new API routes; no other infrastructure change). Then Admin → Activities → Draft questions with AI: try Year 4 maths, read the drafts, save the good ones, open each in the editor, validate and publish |
| Tests and how to run | `api/tests/unit/test_drafting.py`, `test_picture_gen_drafts.py`, `test_admin_drafts.py`; routes contract (64 routes) and the scripts' route counts; `admin/src/pages/DraftPage.test.tsx` |
| Exit criteria | A job for a Year 3–5 topic returns drafts that pass the editor's checks; a saved draft opens in the editor; a broken draft is listed, never saved |
| Risks | [UNVERIFIED] the request's `text.format` (structured output) with the pinned SDK 3.48 and gpt-6.1-sol: the first real job confirms it, and a failure shows as `bedrock_error`/`unusable` on the page. Drafts share the drawing caps (100 a day, 150 a month), so heavy drafting leaves fewer drawings |

### Phase YG4 — The first Year 3–5 questions

**Goal.** Enough approved questions that Year 4, and Year 2 on Hard, can play.

| Field | Detail |
|---|---|
| In scope | Drafting runs per topic; the bank status page shows each year not Blocked |
| As found (2026-12-05) | [VERIFIED] by running `bank_status` (api/shared/selection/eligibility.py, LIVE_CONFIG) on the 1,090 published activity headers of the prod content table, read with the read-only profile: Year 3 has 198 activities (maths 94, grammar 44, spelling 60), Year 4 303 (136, 63, 104), Year 5 175 (90, 35, 50). Each is **Starter rules, not Blocked**: the 50-wave campaign (49 normal and 5 meteor slots) can be filled, every unit threshold and the five-topics rule are met; the one gap to Ready is maths template instances (none for Years 3-5; 500 normal and 50 meteor wanted), which needs new generator versions: backlog B-7. Reception to Year 2 are Ready. Year 6 has nothing, so Year 6 and Year 5 on Hard say "still being made". The released wave sets were not read here (the campaign check stands in for them; the Bank status page reads them) |
| Depends on | YG3 |
| Owner actions | Draft and approve; play as each child |

### Phase YG5 — Topics for Year 6

**Goal.** Year 6 has topics, so its questions can be drafted (owner 2026-12-06: "add year 6 topics"). Year 6 is band 11,
which Year 5 on Hard also plays.

| Field | Detail |
|---|---|
| In scope | Plan C19.20 (21 maths topics) and C19.21 (9 grammar topics); spelling stays C19.19's shared Years 5–6 list (10 topics already count for band 11); `contracts/topics.json` regenerated (216 topics); the admin's Draft a whole year offers Year 6 |
| Out of scope | The questions themselves (the owner drafts them, as in YG4); maths templates (backlog B-7) |
| Files | `docs/plan/C-game-and-learning-design.md`, `contracts/topics.json`, `web/shared/src/topics.ts`, `web/admin/src/pages/BulkDraft.tsx` |
| Owner actions | Release. Then Activities → Draft questions with AI (or Draft a whole year → Year 6), approve the good ones and publish; Bank status says when Year 6 is no longer Blocked |
| Tests and how to run | `scripts/gen_topics.py --check`; `api/tests/unit/test_topics.py`; `web/shared/src/topics.test.ts`; `admin/src/pages/BulkDraft.test.tsx` |
| Exit criteria | Year 6 topics in both apps; drafting can target them |
| Risks | Curriculum codes are from memory, marked UNVERIFIED as for Years 3–5 |

## Stage AB — Alien abilities and the boss maker (owner 2026-12-05)

The owner, 2026-12-05: "plan the boss maker and alien abilities so we have it completely ready"
([ADR-0057](decisions/0057-alien-abilities-and-boss-maker.md), Proposed). What exists [VERIFIED]: the game runs
mechanics 4, whose simulation applies every ability of C6.1 and every boss behaviour of C7; ability cues are drawn
from the rules, so any alien with an ability shows it; bounds come from the ruleset through game-core, and the
publisher rebuilds them when a ruleset changes. What is missing: the alien maker writes `traits: {}`; there is no
boss item, maker or Boss picture kind; the renderer draws only the five built-in bosses as bosses.

Order: AB1 is useful on its own and smallest. AB2-AB4 build a boss from the art up (art, then the game drawing it,
then the maker that publishes it). AB5 puts both into levels and checks the whole on screen.

### Phase AB1 — Alien abilities in the alien maker

**Goal.** A made alien can have up to two of the game's abilities, inside bounds that keep every alien beatable
without a particular astronaut.

| Field | Detail |
|---|---|
| In scope | limits.json `alienMaker.traits` (armour 1-5; flying; bubbles 1-4; cluster; healer amount 2-8, radius 1-2 in half tiles, on the ruleset's one healer clock [VERIFIED game-data.ts:941: every healer shares one period, so the maker has none]; releases on defeat 1-4 each of up to 2 kinds of the live ruleset's aliens that release nothing themselves [splitter and carrier are one trait, `children`]; at most two abilities; an alien that releases may have health up to 120, as the Craft). `api/shared/aliens.py`: the item's `traits`, checked; published as the ruleset entry's `traits` (today always `{}`). game-core already parses and runs them. Admin Aliens page: an Abilities section (toggles and sliders, each with its plain-words rule from C6.1), the "what it does" card text made from the abilities. Publish (`publishAlien`): the abilities written into the ruleset entry, bounds rebuilt as today. Balance: a new alien is in no wave until a level uses it, and publishing that level runs the blocking balance checks on every wave (LD6, game-data-check), so that is the alien's balance gate; no separate alien trial [decided while building, 2026-12-05]. The new-alien card already reads its lines from the abilities |
| Out of scope | New ability behaviours; abilities on the nine catalogue aliens |
| Files | `contracts/limits.json`, `api/shared/aliens.py`, `api/shared/gd_publish.py`, `web/game-data-check/` (the trial), `web/admin/src/levels/aliens/` |
| Depends on | AM1 |
| Owner actions | Release; make an alien with abilities, approve it, use it in a wave |
| Tests and how to run | Bounds and shape tests in Python and TypeScript (each ability, each limit, the forbidden pairs, children of a splitter refused); a published ruleset with an armoured healer parses and its bounds build; the trial refuses an alien made too strong; admin tests for the Abilities section |
| Exit criteria | A made alien with armour and a heal plays in a previewed wave and publishes; one past the bounds is refused with the reason |
| Risks | A pairing the bounds allow that is still too strong: the publish trial is the backstop |

### Phase AB2 — The Boss picture kind and per-phase art

**Goal.** A boss can be drawn, and redrawn for each of its phases, with a walk made for each phase.

| Field | Detail |
|---|---|
| In scope | A `boss` picture kind (contracts/limits.json picture kinds, picture-gen's kind file and example drawings: a giant alien on the Alien kind's 256 canvas, so the same walk animator and PNG pipeline make its frames, and the game shows a made boss at 256 px, twice an alien [decided while building, 2026-12-05: the built-in bosses' 768 drawings at 384 would need a second animator canvas], feet on the baseline, no text, one clear silhouette per phase); Draw with AI for it; Redraw with a change note per phase (the existing previousJobId + change); the shared animator's walk for each phase drawing (six frames); approval with the kind checklist |
| Out of scope | Hand-drawn boss art; animated phase one-shots per boss (a generic burst plays instead) |
| Files | `contracts/limits.json`, `api/functions/picture_gen/kinds/boss.md` and examples, `api/shared/pictures.py`, `web/admin/src/pictures/`, the animator |
| Depends on | AB1 is not needed; AM0 (the animator) |
| Owner actions | Release; draw a boss and its phases |
| Tests and how to run | Kind and canvas tests; the redraw keeps the kind; the animator's frames for a 384 drawing |
| Exit criteria | Two to four approved drawings of one boss, each with its walk |
| Risks | A redraw that changes the boss too much to read as the same boss: the change notes ask for one visible change |

### Phase AB3 — Made bosses in the game

**Goal.** The game draws and plays a boss that has no art of its own: its phase walks from the manifest, the phase
change with the generic burst, the arrival ring, bubbles and releases as for built-in bosses.

| Field | Detail |
|---|---|
| In scope | `web/player/src/game/assets.ts` `bossArt`: for a boss without its own art, `boss-<id>-p<n>-walk` from the manifest (each phase's), the phase burst and arrival ring shared, the built-in bosses unchanged; BattleScene uses it; the bridge's new-alien card for a made boss (its name and phases in words); the level designer's preview and the local battlefield play it |
| Out of scope | The maker (AB4) |
| Files | `web/player/src/game/assets.ts`, `BattleScene.ts`, the announcement card copy |
| Depends on | AB2 |
| Tests and how to run | assets tests (a made boss's phases resolve to manifest assets; a missing frame falls back as made aliens do); a scene test with a test ruleset holding a made boss; the C7 rules (releases before defeat, a leaked boss releases nothing) unchanged |
| Exit criteria | A test ruleset's made boss plays through its phases in the preview |

### Phase AB4 — The boss maker and its balance check

**Goal.** Make a boss in the admin and publish it only when a normal defence can beat it.

| Field | Detail |
|---|---|
| In scope | `BOSS` / <bossId> items (name, health 300-4000, speed 0.3-0.6, leak 5-20, bounty 30-150, 2-4 phases with thresholds falling from 100%, speed x1.0-1.4, armour 0-5, on entering: own bubbles 0-10, a one-layer bubble gift within 2 tiles, releases of up to 14 aliens in all (the Mothership's 14; 8 was planned, built 2026-12-05); releases on defeat; the boss wave it is for, 10-50; the phase drawings), checked in Python and TypeScript; routes for drafts, check and publish (as aliens, R57-R61); the publisher's `publishBoss`: a ruleset version with `bosses.<id>`, the manifest with each phase's walk, bounds rebuilt; the balance trial: the competent player at 0% learning, no meteor powers, plays the campaign boss wave the boss is for with that wave's boss replaced, and needs a margin of at least 1.10 with every class and 0.90 with any one class removed (C17.4; as built 2026-12-05: the planned 1.15 at a fixed wave 30 refused the Mothership and the Great Glorp themselves; ADR-0057 decision 5). Admin Aliens -> Bosses: the form, a phase editor, each phase's drawing (later phases redrawn from the one before), Check (the trial in a Web Worker, in words), Publish. Preview in the real renderer moved to AB5 (a made boss is previewed in a wave) |
| Out of scope | Bosses that harm astronauts or pads, or fire (C7, prompt.md:403); boss music |
| Files | `api/shared/bosses.py`, `api/shared/boss_admin.py`, `api/shared/gd_publish.py`, `contracts/routes.json` (new routes), `contracts/limits.json` `bossMaker`, `web/game-data-check/`, `web/admin/src/levels/bosses/` |
| Depends on | AB3 |
| Owner actions | Release; make a boss, check it, publish it |
| Tests and how to run | Bounds and phase-order tests; the trial refuses a boss made too strong and passes a fair one; publish writes the ruleset, manifest and bounds create-only; admin tests for the form, Check and Publish |
| Exit criteria | A made boss is published; a too-strong one is refused with the reason |
| Risks | The trial's time: up to six runs of up to 50 waves (about 1-3 minutes locally for wave 50; seconds for wave 10). It runs in the browser's Check (a Web Worker) and again in the publisher's check function (timeout 600 s; the publisher's 900 s). Lambda's speed is [UNVERIFIED] until the first publish |

### Phase AB5 — Made aliens and bosses in waves and on screen

**Goal.** Both reach a child's game: in waves the owner builds, with their cards, and checked end to end.

| Field | Detail |
|---|---|
| In scope | One click still makes a whole level (owner 2026-12-05): Make the whole level for me and Make it all again can use the owner's published made aliens (with abilities), made bosses and approved backgrounds, picked automatically or chosen; the Waves tab offers published made bosses beside the five (by name); the wave maker keeps the built-in bosses unless the owner picks made ones; Make it all again keeps a chosen boss; endless mode's boss waves stay the built-in five; a deployed check: a level with a made boss and an alien with abilities published and played to the boss's defeat; accessibility (the cards' text, keyboard) and the performance budget with a boss's releases at the object caps (C6.4) |
| As built (2026-12-05) | `web/admin/src/levels/maker/cast.ts`: the built-in bosses are the repo ruleset's five; a published made boss is offered only for the boss wave it was tried in. Make it all for me (and again): under "Bosses and backdrop", each boss wave defaults to "one of mine made for this wave, picked by the level number" (else the built-in) and the backdrop to "one of my approved backgrounds" (else Moonbeam ground); Make it all again starts from the open level's bosses and backdrop. Made aliens are in the waves as before (AM1); the notes name your bosses and aliens, and any alien left without an introduction wave (15 slots). Make the waves for me: the five unless you pick yours. The Waves tab marks made bosses "(yours)". Found and fixed: with no boss list, the wave maker used every boss in the live ruleset by health, so a weak made boss would have replaced King Wobble. Endless: publishBoss leaves `endless.bossCycle` alone (test). Caps: a boss at the maker's limit (14 releases, carriers and splitters) on a full route reaches 60 and never passes a cap (sim test). Not checked here: frame rate in the browser and the deployed preview of a made boss (owner's deployed check) |
| Depends on | AB1, AB4 |
| Owner actions | Release; publish a level with your boss; play it |
| Exit criteria | A child's game plays a made boss wave with a made alien with abilities, inside the performance budget |

### Decisions for the owner (recommendations in ADR-0057)

1. Abilities: the seven the game has, as above; no new behaviours. Recommended.
2. Ability bounds and "at most two abilities": as above. Recommended (keeps C6.5 and C17.4).
3. Boss limits and phase effects: as in AB4, the effects of C7 only. Recommended.
4. Boss art: one AI drawing per phase, each redrawn from the last with a change. Recommended.
5. The publish balance check (margin 1.15, also with each class removed). Recommended. As built (2026-12-05): 1.10 with every class and 0.90 with one removed, in the boss's own wave, so the five bosses pass.
6. Made bosses only where the owner puts them; endless mode keeps the five. Recommended.

## Stage AS — The astronaut maker (owner 2026-12-06)

The owner, 2026-12-06: "i would like to be able to make new astronauts entirely through the admin UI also"
([ADR-0059](decisions/0059-astronaut-maker.md), Proposed). This replaces the makers scope's "defer past launch"
([scope §3.3](plan/scope-asset-kinds-and-makers.md)).

What exists [VERIFIED 2026-12-06]:
- The simulation works from each class's `attack` shape (single, slow, blast, shield, buff), not its ID
  (`web/game-core/src/sim/battle.ts`), so a new class in a ruleset already fights.
- The admin's Waves tab lists every class of the live ruleset (`WaveSetsTab.tsx`), and the shop and its tips are
  built from the ruleset (`Shop.tsx`, `classSummary`).
- The Astronaut picture kind is in `limits.json`, marked "later". The shared animator takes any list of poses.

What is missing:
- The player draws only the six classes, from a table keyed by class ID (`assets.ts` `astronautArt` throws for any
  other), and the shop card is a fixed path (`/assets/ui/<id>-card.png`).
- The test players (bots) plan by class ID: the Moonbeam blueprint and Mira's rules (`bot/board.ts`, `bot/policies.ts`).
  A class they do not know is never bought, so the level checks would not see it.
- There is no astronaut item, no maker, and nothing in the publisher.

Order: art first (AS1), then the game drawing and the bots using a made astronaut (AS2), then the maker that
publishes one (AS3), then levels (AS4). It mirrors Stage AB.

### Phase AS1 — Astronaut art: three levels, idle and action

**Goal.** An astronaut can be drawn for each of its three levels, and each drawing becomes the frames the game needs.

| Field | Detail |
|---|---|
| In scope | The Astronaut picture kind made live: picture-gen's kind file and example drawings (STYLE §6: boots on y 250, helmet, three-quarter right, gadget in the front mitten, no text), Draw with AI, the kind checklist. Levels 2 and 3 redrawn from the level before with a change note ("a bigger helmet and a glowing gadget"), as boss phases (previousJobId). The shared animator gets two pose lists: IDLE (4 frames, a breathing bob, looped) and ACTION (4 frames, a lean back and forward with a squash, played once per shot or pulse); the `gadget` group, when named, glows on the action. The shop card (the level-1 drawing on the card frame) and its locked card (flat `#23295E` with a plum rim, as the six) made in the browser |
| Out of scope | Hand-drawn astronaut art; a beam or shot effect per astronaut (only Nova's beam is drawn today: `BattleScene.ts:459`) |
| Files | `contracts/limits.json` (the kind live), `api/functions/picture_gen/kinds/astronaut.md` and examples, `web/shared/src/animator/`, `web/admin/src/pictures/`, a new `web/admin/src/levels/astronauts/` |
| Depends on | AB2 (redraw with a change note), AM0 (the animator) |
| Owner actions | None now: the drawing screen keeps its drawings in the astronaut item, so you draw an astronaut in AS3 (as the boss drawings came with AB4) |
| Tests and how to run | `npx vitest run shared/src/animator admin/src/levels/astronauts` |
| As built (2026-12-06) | `web/shared/src/animator/astronaut.ts`: IDLE and ACTION with Nova level 1's numbers read from her hand-drawn frames (squash, the arm about the shoulder from `rotate(-10 158 148)`, the head drift, the glow 12 → 22 → 16 → 12); a test checks that from her frame 01 they make her frames' moves. A made drawing squashes as a whole about its feet (Nova squashes above her boots: under a pixel of difference). `astronautCard` finds the helmet from the drawing's `glass` circle (else STYLE's place) and enlarges it to the cards' helmet; `lockedCard` is an SVG filter (solid alpha, a 4 px plum rim, night-blue fill), so the same renderer makes it. `web/admin/src/levels/astronauts/art.ts`: `makeLevelArt` (4 + 4 PNG frames, shrunk to fit) and `makeCards`, on the alien maker's render tools. Kind file: the part ids the motions move, no transform above the helmet, and the level redraw rule; the kind's label is "Astronaut (one look per level)". Checked by eye: Nova's, Juno's and Sol's level-1 frames and cards rendered in Chrome. The approval checks (text-free, friendly, edges) are the maker's, in AS3, as the boss maker's are. Moved to AS3: the drawing screen and your first drawing |
| Exit criteria | Three approved drawings of one astronaut, each with its idle and action frames, and its two cards |
| Risks | Made frames look simpler than the six hand-drawn ones (scope §3.3). A redraw that changes the astronaut too much: the change note asks for one visible change |

### Phase AS2 — Made astronauts in the game

**Goal.** The game draws, sounds and plays an astronaut that has no art of its own, and the test players use it.

| Field | Detail |
|---|---|
| In scope | `assets.ts`: a class without its own art draws from the manifest (`astronaut-<id>-l<n>-idle`, `astronaut-<id>-l<n>-action`, `astronaut-<id>-card`, `astronaut-<id>-card-locked`); the six unchanged; a missing frame falls back to Nova's art with a loud console error (as Phase 64). The shop's card picture through the same lookup. Its sound: the built-in sound of its attack shape (single: Nova, or Orion when its range is 4 tiles or more; slow: Pip; blast: Juno; shield: Mira; buff: Sol). Bots: a made astronaut is planned and bought as that same "twin" (`bot/board.ts`, `bot/policies.ts`), so the level checks and the boss trial include it. The new-astronaut card and tips already read the ruleset |
| Out of scope | The maker (AS3) |
| Files | `web/player/src/game/{assets,BattleScene}.ts`, `web/player/src/hud/Shop.tsx`, `web/player/src/sound/recipes.ts`, `web/game-core/src/bot/` |
| Depends on | AS1 (frame names) |
| Tests and how to run | assets tests (a made class resolves to manifest assets; a missing one falls back); a scene test and a bot test with a test ruleset holding a made astronaut of each shape; the six classes' bot results unchanged (the existing balance tests) |
| Exit criteria | A test ruleset's made astronaut is bought, upgraded and fights in the local battlefield (`?astronaut=made`), and the bots buy it |
| As built (2026-12-06) | `web/game-core/src/data/twins.ts`: `twinOf` (single: Nova, or Orion from a level-1 range of 4 tiles; slow Pip; blast Juno; shield Mira; buff Sol) and `BUILT_IN_CLASSES`; `configTwin` in `bot/board.ts`. The competent player's plan still names the six as roles; each role is filled in turn by the made astronauts offered that play like it, then the class itself, so a made astronaut is bought (with only the six, every role is its own class and the existing bot and balance tests are unchanged). Mira's rule holds the colony shield with a made shield astronaut when one is offered. `web/player/src/game/assets.ts`: `astronautArt` gives a class with no art of its own `astronaut-<id>-l<n>-idle` and `-action` (Nova's level as the shape and the fallback files), `madeAstronautAnimations` for the scene to load and register, `cardArt` for the cards (`astronaut-<id>-card`, `-card-locked`, Nova's as the fallback). The scene loads them; a made astronaut's shot plays its twin's sound. The shop and the pad panel draw cards through `ClassCard`, which reads the run's art binding from a new `ArtContext` (Battlefield provides it) and shows Nova's card, with a loud console error, when a card fails. Local battlefield: `?astronaut=made` adds Gizmo, a copy of Juno with no art, from wave 1. Checked in the browser: three Gizmos bought (1670 credits left of 2000) and drawn with Nova's art, the shop's Gizmo card, no console errors. Found for AS3: the shop's keys choose a class by its name's initial, and U, X, T, F and R are other keys (upgrade, send home, aim, speed, Ready), so a made astronaut's name must not start with them, or it has no key |

### Phase AS3 — The astronaut maker and publish

**Goal.** Make an astronaut in the admin and publish it only when it is no better value than the six.

| Field | Detail |
|---|---|
| In scope | `ASTRONAUT` / <id> items: name (its initial, for the shop key), role (a few words), attack shape, three levels of stats, unlock after wave 0-25, deploy cap 1-4 or none, targeting modes, the three drawings and their frames. `limits.json` `astronautMaker`: for each shape, every stat inside the range the six use for that shape [PROPOSAL, to be measured: no level gives more damage per second per credit (single, slow, blast), shield per credit (shield) or buff per credit (buff) than the best level of the six with that shape; upgrades cost at least as much as the level before]; checked in Python and TypeScript. Routes for drafts and publish, as aliens and bosses (R72 onwards). The publisher's `publishAstronaut`: a ruleset version with `classes.<id>`, the manifest with the frames and cards, bounds rebuilt. Admin Aliens → Astronauts: the form, each level said in words ("hits one alien for 10 every second, up to 2.5 tiles away"), the "better value than" check in words beside each level, draw each level, publish with hand ticks (friendly; the levels look like the same astronaut; the numbers suit its look) |
| Out of scope | New attack behaviours (healing the colony, freezing in place, harming aliens off the route): engine work, and C5's balance rules |
| Files | `api/shared/astronauts.py`, `api/shared/astronaut_admin.py`, `api/shared/gd_publish.py`, `contracts/routes.json`, `contracts/limits.json`, `web/admin/src/levels/astronauts/` |
| Depends on | AS2 |
| Owner actions | Release; make an astronaut, publish it |
| Tests and how to run | Bounds tests per shape (each limit; the six themselves pass the value check); publish writes the ruleset, manifest and bounds create-only; route counts; admin tests |
| Exit criteria | A made astronaut is published; one better value than the six is refused with the reason |
| Risks | A value rule per shape that the six do not all pass: measured first, as AB4 measured the five bosses |
| As built (2026-12-06) | `api/shared/astronauts.py`: `maker_bounds` reads the bounds from the live ruleset's six (those it has; a shape none of them has is not offered): each level's cost inside the six's costs at that level (50-170, 60-200, 150-330 in r4); range, period and damage inside the six attackers'; the shape's own stats inside its classes'; unlock from its shape's earliest to the six's latest; a cap up to its shape's largest, or none where one of its classes has none (single, by Nova). The value rule, per level n, for what has been paid for levels 1 to n: damage ÷ period × range (single, slow, blast), shield points ÷ period (shield), boost × reach² (buff); no level above the best of its shape's classes at that level. Measured on r4: the six all pass, and a cheap long-range sharpshooter or a bigger level-3 blast fails. Shield repair after a wave only as much as Mira gives at that level. Name: 1-12 letters, starting with a letter that is not U, X, T, F or R (AS2's finding); role 1-20. `contracts/fixtures/astronaut-maker/cases.json`: 20 cases both languages check. Routes R72-R76 (`api/shared/astronaut_admin.py`; operator; 76 routes now): R72 also returns the six's levels so a new astronaut starts as a copy of one. The publisher's `publishAstronaut`: the checks again, the frames and cards approved Astronaut pictures, the ID not a class already, then a ruleset `r4-a<n>` with `classes.<id>` and a manifest with 8 assets (3 levels × idle and action, the card, the locked card; anchors and sizes as Nova's), bounds for every playable version, both pointers moved together. Admin Aliens → Astronauts (`web/admin/src/levels/astronauts/`): make one as a copy of one of the six, each level's numbers within the bounds, each level in words with its value as a percentage of the six's best, the twin it plays like; draw level 1 (the cards come with it) and redraw levels 2 and 3 from the level before; publish with three hand ticks. Changed from the plan: targeting is the twin's (modes, default, the level they open at), not chosen, since the test players play it as the twin; "each upgrade costs at least the level before" became each level's cost inside the six's at that level. Not checked in a browser against the live API: that needs the release |

### Phase AS4 — Made astronauts in levels

**Goal.** A made astronaut reaches a child's game, in the levels the owner puts it in.

| Field | Detail |
|---|---|
| In scope | The Waves tab marks made astronauts "(yours)". A level offers at most 6 astronauts (the shop's room [UNVERIFIED]: measured on a laptop and a tablet in this phase), and no two with the same initial (the shop's keys, D5.2). Nova stays in every level (rule `noNova`, unchanged). Make the whole level for me and Make it all again can use your published astronauts (picked, or chosen). Publishing a level runs the existing balance checks with the bots buying it as its twin. The built-in Moonbeam campaign and endless mode keep the six. The owner's deployed check |
| Files | `web/admin/src/levels/{WaveSetsTab.tsx,maker/}`, `web/game-core/src/map/rules.ts` |
| Depends on | AS3 |
| Owner actions | Release; put your astronaut in a level, publish it and play it |
| Exit criteria | A child's game offers a made astronaut, which is bought, upgraded and fights |
| As built (2026-12-06) | Design rules (`web/game-core/src/map/rules.ts`, so the editor shows them and the publisher's check refuses them): `tooManyAstronauts` (more than 6 in a wave set), `sameInitial` (two with the same first letter), `campaignNova` (a campaign without Nova); `noNova` for challenges unchanged. Wave sets tab: the campaign card now picks its astronauts too (Nova always ticked), challenges as before, both listed in unlock order with made ones marked "(yours)" and the count of 6. Make it all for me and Make it all again (`maker/cast.ts`): Nova stays; each of the other five is a slot that gets one of your published astronauts that plays like it (picked by the level number), else the built-in one; under "Bosses, astronauts and backdrop" you can keep the built-in one or put any of yours in its place. A made one whose first letter another astronaut in the level has, or that is already in, leaves the slot to the built-in one, and the notes say so; remaking keeps the open level's astronauts. Tuning and the challenges play them (the bots buy a made astronaut as its twin, AS2), and the bot-made challenges now offer only the level campaign's astronauts (they offered every class in the ruleset). The Moonbeam campaign and endless keep the six unless you change a level (endless continues the level's campaign). The shop measured in Chrome (local battlefield, 6 and 7 cards): six cards fit with nothing cut off from 1280 px wide (laptop 1366×768 and 1280×720); seven never fit (the cards shrink and their words are cut off). Found: on a 1024×768 tablet even the six are cut off (each card's role line and Pip's price), at 1180×820 two cards lose a few pixels, and in portrait (768×1024) the cards overlap: the shop as it is now, not AS4's change; recorded for you to decide |


### Phase AS5 — The shop on a tablet

**Goal.** The six shop cards read in full on a tablet, as on a laptop (owner, 2026-12-06: "yes fix the tablet shop").

| Field | Detail |
|---|---|
| In scope | The shop's layout only, found in AS4's measurement: below a 1280 px window each card's words ran past its edge (cut off on a 1024×768 tablet, overlapping upright at 768×1024), and the spacer before the Keys button took a card's share of the row |
| Out of scope | The cards' content; the board's size |
| Files | `web/player/src/battlefield/battlefield.css`, `web/player/src/hud/Shop.tsx` |
| Owner actions | Release; look at the shop on a tablet |
| Exit criteria | At every measured size no card's words leave the card, no cards overlap, one row, the page does not scroll |
| As built (2026-12-06) | The shop is a CSS container, so its cards follow the shop's own width. The spacer takes no share (the Keys button keeps the right end). Under 1100 px: a smaller portrait, the cost under the name, no role line (the card's summary on hover and focus still names the role). Under 820 px (upright): the portrait above the words, centred. A name too long for its card ends in an ellipsis. Measured in Chrome with the six (local battlefield): 1920×1080, 1366×768, 1280×720, 1180×820, 1100×800, 1024×768, 900×700, 820×1180, 768×1024 and 700×900 all pass (no spill, no overlap, one row, no scrolling); the board is not smaller than before (1024×768: 1002×551, was 981×540). Laptop cards unchanged. Also: a YG3 admin test (BulkDraft, every year's topics at once) timed out on CI at 5 s in AS4's run (1.2 s here): given 30 s |

### Decisions for the owner (recommendations in ADR-0059)

1. What a made astronaut can do: the five attack shapes the game has (one alien, a slow, a blast, a colony shield, a
   boost for astronauts nearby), with three levels each, as the six. No new behaviours. Recommended.
2. Bounds: every stat inside the range the six use for its shape, and no level better value for its price than the
   six's best. Recommended.
3. Art: one AI drawing per level, levels 2 and 3 redrawn from the one before; the animator makes the idle loop and
   the action; the shop cards are made from level 1. Recommended.
4. Balance: the bounds, plus the bots buying it as its twin in every level's publish checks; no separate trial.
   Recommended.
5. Where: only in levels where you tick it, at most 6 astronauts a level with different initials, Nova always there;
   the built-in campaign and endless keep the six. Recommended.
6. Sound and shots: the twin's sound; no beam (as five of the six today). Recommended.
7. **This changes an earlier decision of yours (ADR-0058's order, 2026-12-05):** build Stage AS now, before Phase 65,
   then go on with 65-74. Recommended, so it is in before Phase 74's data freeze.

---

## Stage F — Robust persistence and offline, M5 (phases 57–63)

**Deferred except Phase 62 (owner, 2026-12-05, [ADR-0058](decisions/0058-offline-deferred-order-to-production.md)).**
The order to production is AB4, AB5, YG4, then Phase 62 (without the offline queue: a client on an old protocol is
told to refresh, and nothing is queued), then Stage G (64–74). Phases 57–61 and 63 wait until offline play is wanted
(for example by schools with unreliable wifi). The freeze follows Phase 74, not the end of this stage.

Goal of the milestone: local packs and audio caching, attempt persistence, reconnect idempotency, session exclusivity and stale-writer
handling (`prompt.md:1282-1283`). The freeze comes no earlier than the end of this stage ([B §B3.4](plan/B-scope-and-decisions.md#b34-the-data-freeze-point-proposal-spine-s114)).

### Phase 57 — Local database

**Goal.** The per-account IndexedDB `scd-<sub>` with versioned stores and the online-only fallback.
**Why now.** Every offline feature stores data here.

| Field | Detail |
|---|---|
| J tasks | M5-01 |
| In scope | Stores `ops`, `runs`, `packs`, `audio`, `recovery`, `meta`; durability rule; online-only banner when storage is unavailable |
| Out of scope | Queue behaviour (Phase 58) |
| Files | `web/player/src/sync/db.ts` |
| Depends on | Phase 29 |
| Owner actions | Dispatch the release and apply; try a private window on production |
| Tests and how to run | `cd web && npm test -w player` (fake-indexeddb) |
| Deployed / how to see | Online-only banner in a private window on production, after this phase's release |
| Exit criteria | Upgrade test from the M1 schema keeps queued ops; private window shows the banner |
| Risks | A schema upgrade dropping `ops` or `recovery` |

**How to review this phase**
1. The upgrade function handles every older version.
2. No store is deleted in an upgrade.
3. The database name includes the account `sub`.
4. Errors from storage lead to online-only, not a crash.
5. ADR-0015's findings are reflected.

*Concept:* **schema migrations in the browser** — the database on a child's laptop is upgraded by the new code, so upgrades must never lose data.

---

### Phase 58 — Offline queue

**Goal.** `OFFLINE_PENDING`, background flush for all the account's runs, the `scd-play` Web Lock, identity checks, and sign-out disabled offline.
**Why now.** Needs the local database.

| Field | Detail |
|---|---|
| J tasks | M5-02 |
| In scope | Spine S7.4 rules; P11 (sign-out connection-required); pending-ops warning online |
| Out of scope | Divergence (Phase 60) |
| Files | `web/player/src/sync/` |
| Depends on | Phase 57 |
| Owner actions | Dispatch the release and apply; try offline mid-activity |
| Tests and how to run | `cd web && npm test`; `npx playwright test e2e/local` |
| Deployed / how to see | Offline and back on production |
| Exit criteria | Playwright: second tab cannot play; offline mid-activity then back flushes in order; Sign out disabled offline |
| Risks | Two tabs flushing at once |

**How to review this phase**
1. One flusher per account, held by the Web Lock.
2. Order preserved across runs.
3. Identity checked before each flush.
4. Playwright uses `setOffline`.
5. Copy per D7.

*Concept:* **Web Locks** — a browser-wide mutex so two tabs never do the same work at once.

---

### Phase 59 — Offline preparation and audio cache

**Goal.** Pack download, readiness states, clip bytes pre-fetched and verified, offline Play from local bytes, and "Ready offline up to wave N" for endless.
**Why now.** Needs the queue and endless planning.

| Field | Detail |
|---|---|
| J tasks | M5-03 |
| In scope | E.8 and E.9; O-2 offline rule (local bytes only) |
| Out of scope | Divergence |
| Files | `web/player/src/offline/` |
| Depends on | Phases 54, 58 |
| Owner actions | Dispatch the release and apply; prepare a run and play it offline |
| Tests and how to run | `npx playwright test e2e/local` |
| Deployed / how to see | "Ready offline" on production |
| Exit criteria | With the network cut after "Ready offline", a prepared campaign continues and every clip plays |
| Risks | Asset chunks not loaded into memory in this page session |

**How to review this phase**
1. Readiness is only shown when every needed byte is stored and verified.
2. Code-split chunks needed offline are loaded during preparation.
3. Each clip's `sha256` checked.
4. Storage quota errors handled.
5. Endless readiness says up to which wave.

*Concept:* **"ready" must be provable** — readiness is a checklist of stored things, not a hope.

---

### Phase 60 — Divergence and recovery

**Goal.** The divergence procedure (options a and b), the recovery store, the "Progress that was not saved" panel and its download.
**Why now.** Offline writers can now diverge.

| Field | Detail |
|---|---|
| J tasks | M5-04 |
| In scope | Spine S7.5; P16 (option b all-or-nothing; copy "some of this may already be saved"; offline VOID versus locally FAILED keeps the local result) |
| Out of scope | Automatic replay (never) |
| Files | `web/player/src/sync/`, `web/player/src/recovery/` |
| Depends on | Phase 58 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `npx playwright test e2e/local` |
| Deployed / how to see | The panel in a forced divergence on a test account |
| Exit criteria | F §11.3 scenario passes end to end; the recovery file downloads as JSON |
| Risks | Automatic replay sneaking in |

**How to review this phase**
1. Nothing is replayed without the child or parent choosing it.
2. Frozen ops are kept until resolved.
3. The panel's copy.
4. The download contains no tokens.
5. Scenario test names match F §11.

*Concept:* **conflict resolution by explicit choice** — when two histories disagree, a person picks.

---

### Phase 61 — Takeover and lease timing

**Goal.** The "Play here instead?" dialog and renew rules (only while visible and recently used).
**Why now.** Needs the queue and the session lease from Phase 16.

| Field | Detail |
|---|---|
| J tasks | M5-05 |
| In scope | Takeover dialog; renew timing; `takeover` input on create (P15) in the UI |
| Out of scope | — |
| Files | `web/player/src/sync/` |
| Depends on | Phase 58 |
| Owner actions | Dispatch the release and apply; try two browsers |
| Tests and how to run | Playwright with two contexts and `context.clock` |
| Deployed / how to see | Two laptops or two browsers on production |
| Exit criteria | A Playwright test with two contexts and an injected clock (`context.clock`) asserts no "Play here instead?" dialog before the lease expires and the dialog after it lapses without a release; a second case asserts no dialog after a clean release |
| Risks | The lease expiring during a long activity |

**How to review this phase**
1. Renew only while visible and recently used.
2. Release on sign-out and page hide.
3. Dialog copy.
4. Two-context test.
5. A `RESET#` holder never prompts.

*Concept:* **leases with timers** — a lease expires unless renewed, so timing rules decide the experience.

---

### Phase 62 — Version compatibility

**Goal.** Current and previous `protocolVersion`, `CLIENT_UPGRADE_REQUIRED`, `409 PROTOCOL_UNSUPPORTED` holding the queue, `playable(run)` and supported `mechanics`.
**Why now.** Must exist before the freeze and before rollback rehearsal.

| Field | Detail |
|---|---|
| J tasks | M5-06 |
| In scope | P19; previous-release batch replay test |
| Out of scope | Golden scenarios as a gate (Phase 71) |
| Files | `api/functions/player_api/`, `web/player/src/sync/`, `contracts/fixtures/` |
| Depends on | Phase 57 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd api && pytest`; `cd web && npm test` |
| Deployed / how to see | Release |
| Exit criteria | A recorded previous-release batch is accepted; a newer `protocolVersion` gets 409 and the queue keeps every op; an unsupported run shows `playable:false` and Continue skips it |
| Risks | A client treating `PROTOCOL_UNSUPPORTED` as a rejection |
| As built (2026-12-06, without the offline queue, [ADR-0058](decisions/0058-offline-deferred-order-to-production.md)) | **Server:** `api/shared/ops.py` reads `protocolVersion` before the envelope schema (another version's envelope may not fit this one's strict schema): newer than `PROTOCOL_VERSION` is `409 PROTOCOL_UNSUPPORTED`, older than `OLDEST_PROTOCOL` (`api/shared/runs.py`; current and previous, so 1 while only 1 exists) is `426 CLIENT_UPGRADE_REQUIRED`, both before anything is read, on R11 and R12. **Recorded batch:** `contracts/fixtures/protocol/v1.json` holds the request bodies the player's own sync code (SyncedRun, then SyncQueue) sends for the start of the Milestone 1 game; the player code is unchanged since release `release-20261205T1609Z-8288736` (AB4), so these are that release's bodies. `api/tests/unit/test_protocol_versions.py` replays them byte for byte on a fresh run and every op applies; `web/player/src/sync/protocolRecord.test.ts` fails when what the client sends changes (then raise the version and record `v2.json`). The G-8 lock now covers `contracts/fixtures/protocol/` (only added, never changed). **Player:** the queue already held ops in RETRYING on 409 ("Saving paused while the game updates") and showed Reload on 426 (Phase 21); the 426 grown-up line now says "Your game is kept. The last move may need doing again.", because without the offline queue a reload loses moves not yet saved. **Mechanics, a change from the plan:** the server's `playable` (its bounds file loads) is unchanged, and Continue skips such a run; a run whose ruleset's mechanics this page cannot run (only an old page, open across a release) now shows "Reload to update the game" with Reload, instead of "check the internet". The plan says Continue skips it, but a reload is what fixes it. Not built (ADR-0058): a queue that survives a reload |

**How to review this phase**
1. The queue state stays `RETRYING`, never `REJECTED`.
2. The recorded batch is a real one from a previous release.
3. Supported lists only grow.
4. Copy "Saving paused while the game updates".
5. Tests on both sides.

*Concept:* **backward and forward compatibility** — old clients and new servers (and, after a rollback, the reverse) must both behave safely.

---

### Phase 63 — Hard-case scenarios

**Goal.** The F §11 scenarios and the automatable parts of the nine I §I.4 hard cases as named tests in CI.
**Why now.** Closes M5 with proof.

| Field | Detail |
|---|---|
| J tasks | M5-07 |
| In scope | Playwright and pytest tests per [I §I.4](plan/I-validation.md#i4-the-named-hard-cases) |
| Out of scope | Human listening parts (Phases 18, 40) |
| Files | `web/player/e2e/`, `api/tests/` |
| Depends on | Phases 59–62 |
| Owner actions | — |
| Tests and how to run | `npx playwright test`; `cd api && pytest`; CI |
| Deployed / how to see | CI run |
| Exit criteria | Every automatable I §I.4 case has a named, green test in CI |
| Risks | Flaky timing in offline emulation |

**How to review this phase**
1. Each test name maps to an I §I.4 case.
2. No arbitrary sleeps; use Playwright's clock and events.
3. Lost-response cases use `route.fetch()` then `abort()`.
4. Tests fail when the guarded behaviour is removed (try one).
5. CI runtime acceptable.

*Concept:* **testing failure paths on purpose** — dropping a response after the server acted is the only way to prove idempotency end to end.

---

## Stage G — Art, performance and release confidence, M6 (phases 64–74)

Goal of the milestone: the existing drawn art served through a manifest, the missing sounds and icons made, measured frame rate and audio latency, full keyboard coverage, verified backup and
restore, compatible rollback, and documentation of what was built (`prompt.md:1285-1286`).

All 352 images in the [asset catalogue](art/asset-catalogue.json) already exist: drawn as SVG in `art/svg/` following `art/STYLE.md`,
rendered by [tools/art/render.py](../tools/art/render.py) into `web/player/public/assets/`, and viewable in the
[gallery](art/gallery.html). Phases 64–66 therefore wire the art in and polish it rather than produce it. Still to make: the 25 combat
and feedback sounds of D10.10 (including the correct chime and the not-quite "bloop",
[D §D6.4](plan/D-ux-and-content-operations.md#d64-feedback-words)), the favicon and app icons (from the logo), the choice of UI font,
and the rest of [D10.9](plan/D-ux-and-content-operations.md#d109-activity-pictures): the remaining age 6–7 noun pictures (about 8,
chosen while authoring those banks) and the demonstration card art (about 20, one per concept as authored), drawn here in the same style.

### Phase 64 — Asset pipeline and manifest

**Goal.** Asset-manifest versions, naming conventions and a loader, built from the [asset catalogue](art/asset-catalogue.json).
**Why now.** Until now the game loads the existing art from `web/player/public/assets/` by path; production needs hashed, versioned
URLs and atlases. (It depends only on M1, so you may move it earlier at any gate.)

| Field | Detail |
|---|---|
| J tasks | M6-01a |
| In scope | `asset-manifest` game-data kind generated from the catalogue; loader; atlas packing (D10.1); the existing art through the manifest; labelled placeholders only for entries added later; the art tools in [tools/art/](../tools/art/render.py) and the house style in `art/STYLE.md` |
| Out of scope | Polishing the art (Phases 65, 66) |
| Files | `game-data/asset-manifest/`, `web/player/src/assets/` |
| Depends on | Phase 23 |
| Owner actions | Dispatch the release and apply |
| Tests and how to run | `cd web && npm test` |
| Deployed / how to see | The existing art renders on production through the manifest |
| Exit criteria | The existing art loads through the manifest |
| Risks | Manifest edits after the freeze (additive only) |
| As built (2026-12-06) | The manifest itself already existed (Gate M, LD8: `asset-manifest` game data, m1 from the repo's art tables, the live m3 from the admin, `bindManifest`, pinned per run), so this phase added what it lacked. **Hashed URLs:** `web/player/assetHashes.ts`, a Vite plugin, writes every picture under `public/assets/` (797 files) a second time as `<name>-<8 hex of its SHA-256>.<ext>` and gives the app a table from plain path to hashed path (`virtual:scd-asset-urls`, registered by `main.tsx` before the first render). `assetUrl` (`@scd/shared/assets`) is used wherever the player loads a picture: the battle scene (every manifest frame and its fallback, map pictures), the HUD, shop, pads, powers, Home, setup, Saved games, progress, offers. The release already uploads `assets/<name>-<8>.<ext>` that is not a public file as immutable (`scripts/release_manifest.py`, new test), so pictures are cached for a year and a redrawn one (Phases 65–66) gets a new name. Manifests keep plain paths, so m1–m3 and admin-made ones work unchanged; the plain copies stay (no-cache) for open pages, the CSS backdrop, the admin and its battle preview. **Loud failures:** a picture that fails to load is logged as `art missing: <key> (<url>)` before the repo fallback (a battle never stops); a test checks that every `/assets/` frame of every released manifest exists, and that the repo manifest's IDs are asset catalogue IDs. **Not built, recommended for later:** atlas packing (D10.1). Phase 34 measured 60 fps average at wave 37 on 2x without atlases; Phase 67 measures again and packs atlases only if the draw cost needs it. Release size: each release uploads the art twice (about 34 MB more; identical hashed files overwrite themselves) |

**How to review this phase**
1. Manifest naming matches the existing frame names (e.g. `nova-l1-idle-01`).
2. The loader fails loudly on a missing asset.
3. Hashed asset URLs.
4. Manifest is versioned game data.
5. No art bytes in `game-core`.

*Concept:* **indirection through a manifest** — code asks for "nova level 1 idle", the manifest says which file.

---

### Phase 65 — Battlefield art

**Goal.** Integrate and polish the existing planet, colony, astronauts × levels, aliens, bosses and power effects: check each in the
game at 1x and 2x and redraw any SVG that reads badly there.
**Why now.** Performance must be measured with the final art.

| Field | Detail |
|---|---|
| J tasks | M6-01b |
| In scope | Every D10.2–D10.7 row: in-game check, anchors and stand points, animation timing, fixes to `art/svg/` re-rendered with `tools/art/render.py`; **colony shield shown while held** (owner report, 2026-11-17): Mira's shield points (and a meteor Colony Shield) raise `colony.shield`, but the colony only flashes the dome once for the power (`fx-colony-shield-boost`); draw a dome on the colony while shield > 0, fading as points are used |
| Out of scope | Interface art |
| Files | `art/svg/`, `web/player/public/assets/`, `game-data/asset-manifest/` |
| Depends on | Phase 64 |
| Owner actions | Review the art in the game; dispatch the release and apply |
| Tests and how to run | Manifest completeness test |
| Deployed / how to see | Release |
| Exit criteria | Every D10.2–D10.7 row has a final asset in the manifest |
| Risks | Inconsistent style between redrawn and untouched SVGs |

**How to review this phase**
1. Contact sheets at 1x and 2x.
2. Style matches `art/STYLE.md` and the style anchor.
3. Sizes within the budget.
4. Every row ticked.
5. Source noted (drawn in-repo; `source` is `drawn-svg` in the catalogue).

*Concept:* none new.

**Split gates (2026-12-06).** The audit found a long polish list, so Phase 65 is split by D10 group, as planned
([split gates](#phase-sizes-and-split-gates)): one gate per group, each checked in the game at 1x and 2x.

| Gate | D10 group | Polish list (from the audit, 2026-12-06) |
|---|---|---|
| 65a | D10.2 planet, map and colony | the valid-target pad ring (drawn, never used: armed pads wore the hover ring); the lamp's 2-frame blink (drawn as two stills, never blinked); check the backdrop, route tiles in every direction, portal idle, colony moods, shield (done 2026-11-17), pad states and decorations |
| 65b | D10.3 astronauts | anchors and stand points on the pads for the six × three levels; idle and action timing; cards and locked shapes |
| 65c | D10.4 class effects | only Nova's beam is drawn: wire Pip's bolt and slow ring, the slowed overlay, Juno's comet and blasts, Mira's shield pulse and repair, Orion's tracer, Sol's beacon and buffed chevron (all drawn and catalogued, none used) |
| 65d | D10.5 aliens | the trait icons (armour, flying, bubbles, healer, splitter, carrier; drawn, never shown); check walks, pops and leaks |
| 65e | D10.6 bosses | the unused boss pictures (`boss-bubbla-bubble-none`, `boss-glorp-base`); arrive and phase effects; per-phase cues |
| 65f | D10.7 powers | the unused `fx-comet-target` and `meteor-offer-art`; then the exit criterion (below) |

**The manifest.** m1 is released and pinned by runs, so it never changes. Art the battlefield first draws in Phase 65
goes in `AFTER_M1_ART` (`web/player/src/game/assets.ts`), outside m1's seed, and is drawn from the repo files, as any
asset a run's manifest leaves out. The exit criterion ("every row has a final asset in the manifest") is met at 65f by a
manifest that names them; 65f recommends how (a new repo seed, or the admin's manifest page).

| Field | Detail |
|---|---|
| As built 65a (2026-12-06) | **Valid-target ring:** with a shop card chosen, every open empty pad that would take it wears `pad-valid-target` (the dashed cream ring), its opacity pulsing slowly between 0.7 and 1 (1.2 s, never a flash); the pad under the pointer or keyboard focus wears the solid hover ring, as before. **Lamp blink:** a placed lit lamp (`deco-lamp-on`) shows `deco-lamp-off` for 0.4 s of every 2.4 s; its dark frame is loaded with it, and an unlit lamp stays dark. **Shop tip:** a card's summary showed on `:focus-within`, so after a click (the card keeps focus) it stayed open over the left-hand pads while the child placed; it now shows on hover and on keyboard focus only (`:focus-visible`). **Dev:** `/play/local?decorations=all` places every repo decoration on free cells. **Checked in Chrome at 1x and 2x (1366×768):** backdrop, route tiles and arrows, portal idle, colony healthy / worried (10 of 20) / very worried (4 of 20), pads empty / hover / valid target / closed, every decoration, the blink (dark 2 frames in 6 samples 0.45 s apart); no console errors. **Seen, not changed (yours to decide):** on Moonbeam the locked pad at the top right sits inside a crater drawn in the backdrop; moving the pad is a level change, redrawing the crater is an art change. Selected pad not re-checked (unchanged code) |
| As built 65b (2026-12-06) | **Checked in Chrome at 2x (1600×1000) and 1x:** the six classes at levels 1, 2 and 3 on every Moonbeam pad: boots on the pad's top, level 2's badges and level 3's extras read, Sol's boost lines and pluses clear; the six shop cards and five locked shapes on the campaign; no console errors. **Fixed:** at 2x game speed the animations still played at 1x, so Nova at level 2 (a shot every 0.3 s) restarted her 0.5 s action before it ended; the battlefield now plays every animation at the game speed. **Top-row pads:** an astronaut stands about a tile tall above its pad, so on a top-row pad its head leaves the canvas (Moonbeam's p01, open from wave 21). A new design rule warns (`padTopRow`, warn: the level still publishes), and Make a map for me no longer puts pads on the top row. **Dev:** `/play/local?placed=<1..3>` puts the six on every pad at that level. **Yours to decide:** move Moonbeam's p01 down a row (a level change in the editor, then publish) |
| As built 65c (2026-12-06) | Every class's effects, drawn and catalogued since the art phase but never shown, now play (`web/player/src/game/effects.ts` says which; BattleScene plays them). A made astronaut looks like its twin, as it already sounds like it. **Nova:** her beam, as before. **Orion:** a tracer from his telescope to the target, drawn as Nova's beam is. **Pip:** a frost puff on the target; at level 3 a ring on the ground the slow radius each way (1 tile). **Slowed aliens:** icicles at their feet (half the alien's width) while the slow lasts, as well as the frost tint, so the slow does not rest on colour alone. **Juno:** a comet flies from the launcher to the target (0.18 s), then the blast ring lies on the ground the splash radius each way (level 1: 1 tile; 2 and 3: 1.4 tiles), its art by level. **Mira:** at each pulse her emit plays and a ripple shows round her; when a wave is cleared her repair shows over the colony. **Sol:** every 2.4 s during a wave a beacon ring pulses 2.5 tiles round Sol, with Sol's pulse (not the 4.5 to 6 tile reach: a ring that size would wash over a third of the map; the pad preview's gold ring shows the reach). Effects follow the game speed and use the effect pool (64 at once, C14). All twelve are in `AFTER_M1_ART`, outside m1. **Not used:** `fx-sol-buffed` (the chevron over a boosted astronaut): the gold pluses drawn since Phase 25 do that job; say if you want the chevron instead. **Checked in Chrome at 2x:** the six on every pad at levels 2 and 3 in a wave of Moon Blobs and Shellbacks: beams, tracers, frost puffs and rings, icicles, blast rings and Sol's beacon seen; no console errors. Mira's pulse (every 12 to 15 s) and repair not caught on screen |
| As built 65d (2026-12-06) | **Trait icons** (D10.5: "behaviour is shown by silhouette, equipment, motion and a small trait icon"; drawn, never shown): each alien with a trait wears its icon above it on the battlefield, 40 px, side by side when it has several (up to 4); the new-alien card puts the same icon beside each trait's line. Read from the alien's stats (`web/player/src/game/traits.ts`), so a made alien with abilities shows its own; a boss shows none (its phases have their cues); a Bubble Swarm (cluster) has none, as D10.5 says. Splitter or carrier: an alien whose children all never come on their own (Slimelets) splits; one that releases ordinary aliens (the Craft's Moon Blobs) carries. **Also:** the card blew a Bubble Swarm's 32 px picture up to 160 px, blurred; a card picture is now at most 1.5 times its file's pixels (the Swarm 96 px, the rest 160 as before). `icon-lock` is left for Phase 66 (interface art): the closed pad already has its lock drawn. **Checked in Chrome at 2x:** `?aliens=all`: icons over Shellbacks, Flutters, Bubble Guards, Patchlings, Split Slimes and the Craft; all eight cards; walks, pops and leaks as before; no console errors. In a crowded queue an icon overlaps the alien behind |
| As built 65e (2026-12-06) | **Bosses checked in Chrome at 1x** (`?boss=boss1` to `boss5`, `?placed=1`): each arrives with its ring and its "A boss is coming!" card; every phase change flashes and changes the boss's look (King Wobble blue to pink; Captain Clank's plates full, cracked, off; Queen Bubbla's bubble full, thin, gone, and her wand; the Mothership's three doors; the Great Glorp's plates, bubble, hatch and dash); no console errors. **The two unused pictures:** `boss-glorp-base` is a reference image, not shipped (its catalogue entry: no app path); `boss-bubbla-bubble-none` is not drawn by design (no layers, no bubble; its note: "'none' may simply not be drawn"). Nothing to wire. **Added: the boss bar** (D10.6: "the boss health bar and phase name are DOM, not bitmap"; C7 Queen Bubbla: "a counter of layers floats above"; neither existed): while a boss is on the route the HUD row shows its name, its phase's name (C7), its health with a tick where each later phase begins, and its bubble layers as bubbles, not a number (`web/player/src/battlefield/BossBar.tsx`, `bossHud` in GameBridge). It sits in the HUD row's free space, so it covers no map and moves nothing. **Spinners (owner ask in chat, 2026-12-06: "way more spinners used for loading states across the entire app"):** one shared spinner (`@scd/shared/spinner`: decoration only, hidden from screen readers, so every label and test reads the same; it stands still under reduced motion). Trimmed the next day to where they help (owner, 2026-12-07: "i only want spinners really where appropriate"): a spinner only where a wait is long enough to notice and nothing else shows it. Player: the first page load, every loading screen, a cover over the board until its pictures are loaded (it was blank), the loading of Home's maps, Saved games and My progress, Play or a challenge while the game is made, Save and exit (and a "Saving…" card when leaving from the learning panel), and Keep going after the campaign. Learning panel: "Getting the sound ready…" and the Play button while its sound loads. Admin: every "Loading…", the lines of long jobs (drawing, AI drafts, bulk drafts, publishing, the test player's checks, making a map or its waves, turning levels into maps), a Validate and publish run, and Polly's Preview and Try another take. Quick buttons (saves, creates, approves, renames, deletes, sign in and out, Check) have none. **Not changed:** the sync chip's drawn "saving" icon stays still (it shows at every save; a spinner there would flicker through play) |
| As built 65f (2026-12-07) | **Comet Burst aim:** the drawn target (`fx-comet-target`, unused) replaces the plain orange ellipse, at the burst's true size on the route; its two frames swap every 0.45 s so the dashes turn slowly (never a flash). **Meteor offer:** the card shows its own picture (`meteor-offer-art`, unused) above "Win a power for the boss.", then the power it wins, as before. **Tray:** a power with no charges left shows its faded, dashed "used" icon (`power-*-icon-used`, drawn and never shown), not only a greyed button. **Checked in Chrome at 1x and 2x** (`/play/local?powers=…&placed=1`): aiming, moving and dropping the Comet Burst, its impact, the Frost Pulse overlay, the Colony Shield boost, the used icons; no console errors. The offer card is not on the local page (it needs a saved run); its picture is covered by its test. **Exit criterion ("every row has a final asset in the manifest"):** every D10.2 to D10.7 row now has its final art in the game. The art first drawn in Phase 65 (`AFTER_M1_ART`: the valid-target ring, the twelve class effects, the aiming ring) is drawn from the repo files, because m1 is pinned and the publisher numbers every later manifest (m2, m3… as aliens, bosses and astronauts are published), so a repo-made m2 would collide. Two ways to have a manifest name it: (a) leave it drawn from the repo files and read the criterion as met by the repo art tables (no work; nothing in the family edition precaches by manifest); or (b) the publisher adds the repo art a live manifest lacks whenever it writes the next one, with an admin button to do it on its own (API, admin and tests; a Lambda release). **Recommendation: (a)** for the family edition; (b) only if art ever needs to be swapped without a release. **Decided (owner, 2026-12-07): (a)** |

---

### Phase 66 — Interface art and combat sounds

**Goal.** Integrate and polish the existing interface art and activity pictures, and make what is still missing: the D10.10 sound set
(25 sounds, including the correct chime `sfx-correct` and the not-quite "bloop" `sfx-not-quite`), the favicon and app icons (from the
logo), the UI font choice, and the rest of D10.9 (remaining age 6–7 noun pictures, about 8; demonstration card art, about 20).
**Why now.** Completes the inventory.

| Field | Detail |
|---|---|
| J tasks | M6-01c |
| In scope | Every D10.8–D10.10 row, including the remaining age 6–7 noun pictures and the demonstration card art (D10.9), drawn in-repo in the same style; favicon and app icons; the UI font (a free, child-friendly face with a single-storey "a"; which one is your call at this gate); **new-alien announcement** (owner ask, 2026-11-17): when an alien type appears for the first time in a run, the battle pauses and a card shows its picture, name and what it does (from the C6.1 trait, in words a 5-year-old follows), read aloud, with Continue (keyboard and mouse) [PROPOSAL: once per type per run; bosses too; text and speech approved like other child-facing copy] |
| Out of scope | Speech (Polly clips are content) |
| Files | as Phase 65, plus the sound files and their provenance note in the manifest (paths settled in Phase 64) |
| Depends on | Phase 64 |
| Owner actions | Review the art in the game; approve the sounds and the font; dispatch the release and apply |
| Tests and how to run | Manifest completeness test |
| Deployed / how to see | Release |
| Exit criteria | Every D10.8–D10.10 row has a final asset; favicon and app icons ship; the font is chosen and loaded |
| Risks | Picture count larger than estimated (new words each need a drawn picture); sound licence or provenance unclear |

**How to review this phase**
1. Activity pictures are text-free where required.
2. Alt text present.
3. Sound volume levels consistent.
4. Every row ticked.
5. Asset sizes.

*Concept:* none new.

**Split gates (2026-12-07).** The audit (2026-12-07) found every catalogued file present, the new-alien announcement
built, the badges shown on My progress and 23 of the 25 sounds playing, but much of the D10.8 interface art drawn and
never shown. Phase 66 is split in three, one gate each ([split gates](#phase-sizes-and-split-gates)):

| Gate | Rows | Work (from the audit, 2026-12-07) |
|---|---|---|
| 66a | D10.8 interface art | the learning panel's Play states, "Read it to me", tries, tick and tried marks (glyphs today); the correct sparkle and reward-credits animations; the aim icons on the pad panel; deploy-cap tokens and the padlock on shop cards; subject icons on My progress |
| 66b | D10.10 sounds, app icons, font | play the two silent sounds (`sfx-sol`, `sfx-click`); a web app manifest with `app-icon-192` and `app-icon-512`; the font is already chosen and loaded (Unkempt for the interface, Andika for reading; owner, 2026-11-15) |
| 66c | D10.9 activity pictures | record that the remaining age 6–7 noun pictures are made with the admin's picture tools; demonstration card art waits for "Show me", which is not built; the art with nowhere to show it (`icon-menu`, `icon-sync-device`, the offline icons, `planet-luna-1`, `planet-silhouette`, `galaxy-background`) listed with the reason |

| Field | Detail |
|---|---|
| As built 66a (2026-12-07) | **Learning panel** (player and admin preview): the Play button shows the drawn speaker for each state (play, stop, play again, try again; loading keeps the spinner), and "Read it to me" the small speaker; the tries are gold stars, an empty star for each try used; a chosen answer has the drawn tick, a tried one the grey ring beside "tried", Check the tick, and a two-step question marks a part it got right with the tick. When an answer turns right the sparkle plays once over the message, and a coin flies up beside a credits reward (not when a panel opens on an item already solved; not drawn at all with reduced motion; hidden from screen readers). The panel names its art by player path through `assetUrl`; the admin, which has no copy of the player's public folder, bundles exactly those 25 files (`web/admin/src/panelArt.ts`, tested). **Battlefield:** each Aim button has its target icon beside the word; a shop card for a class with a deploy cap shows a token per astronaut it may have out, bright while free and dim once placed ("2 of 3 left" to a screen reader); a locked card's note has the padlock. **My progress:** each subject card has its icon (grammar has none drawn). **Checked in Chrome:** the panel preview (picture and letter choices: tick, tried, stars, sparkle, coin) and the admin's editor preview (Play icon, stars; no 404s); the board's Aim icons and shop tokens. Not seen in the browser: the padlock (the local board unlocks every class) and the subject icons (My progress needs a signed-in child); both covered by tests |
| As built 66b (2026-12-07) | **The two silent sounds play.** `sfx-click`: choosing a shop card or a pad clicks, however it is chosen (pointer, keys, pad buttons); putting one down is silent, and a card dropped on a pad plays the place sound instead. `sfx-sol`: Sol never shoots, so it sounds once a wave, on its first beacon pulse at least 0.6 s after the wave-start chime (not every pulse: one every 2.4 s from each Sol would drone) **[PROPOSAL]**. Both are read from the bridge in the battle scene (`web/player/src/sound/cues.ts`, tested); a new test fails if any of the 25 sounds is not played anywhere. **App icons:** a web app manifest (`web/player/public/site.webmanifest`, linked from the page with a theme colour) names the game, "Space Colony" under the icon, and the drawn 192 and 512 icons (the 512 also as maskable: the logo sits inside the safe circle); "Add to Home screen" opens it full screen without the browser bar (`standalone`) **[ASSUMPTION]**: to be checked on the tablet, as sign-in leaves the site and comes back. The publisher already serves `.webmanifest` as `application/manifest+json` (no-cache, as a public file). **Font:** already chosen and loaded (Unkempt for the interface, Andika for reading; owner, 2026-11-15); nothing to do. **Checked in Chrome** (pitches recorded from the page): card chosen, clicks; card put down, silent; card placed, place sound only; an empty pad chosen, clicks; with a Sol and a Nova out, wave 1 played the chime at 0 s and Sol's sound once at 2.4 s, nothing more in 12 s. Chrome parsed the manifest with no errors and both icons load |
| As built 66c (2026-12-07) | **Recorded, not built** ([docs/art/not-shown-yet.md](art/not-shown-yet.md)). The 9 drawn files the game doesn't show, each with why, what would show it and who decides: `icon-menu` (the board has no menu button); `icon-sound-loading` (found by the check, not in the plan's list: 66a kept the spinner for loading); `icon-sync-device` and the three `icon-offline-*` badges (offline play is Gate K, after launch, ADR-0024); `planet-luna-1`, `planet-silhouette` and `galaxy-background` (no galaxy map: Home lists planets as map cards). The age 6–7 noun pictures are made in the admin's Pictures page (upload, or draw with Claude, then approve) as each bank is written; 42 `pic-*` pictures are already in the repository. Demonstration card art waits for "Show me", which no phase schedules (owner decides whether to build it). Every other D10.9 group is drawn. **How checked:** every catalogue id searched for in the web source, `index.html`, `shell.css` and the manifest, with names built from parts followed by hand; everything else unshown is a reference image (not shipped) or already recorded in Phase 65. **Also (owner ask):** the Vite warning on every test run is gone (`web/package.json` declares ES modules; the configs import `vitest.tags.ts` with its extension), and so is the older one in the player's build (`./assetHashes.ts`) |

---

### Phase 67 — Performance against the budget

**Goal.** Measure the busiest waves with final art and audio latency from Play against the targets.
**Why now.** Final art is in.

| Field | Detail |
|---|---|
| J tasks | M6-02 |
| In scope | C14 budget; speech latency re-measure |
| Out of scope | — |
| Files | `docs/validation/performance/` |
| Depends on | Phases 34, 65 |
| Owner actions | Measure on the children's laptop |
| Tests and how to run | The recorded procedure |
| Deployed / how to see | Production |
| Exit criteria | A recorded measurement on the children's laptop meets the documented target |
| Risks | Measuring on a faster machine |
| Prepared (2026-12-07) | Claude: the frame recorder skips time a new alien's card holds the wave (Phase 66 added the card and the recorder kept counting), and `perf=1` turns the cards off so each wave runs straight through; the procedure now uses the live ruleset (r4) and the current `family` branch ([ac42-measurement.md, Phase 67](validation/performance/ac42-measurement.md#phase-67-re-measure-final-art-and-sound)); both scenes dry-run with no errors on the build machine (headless, so not counted: 16 to 17 fps, the same range as Phase 34's headless 15 to 21). Speech latency has never been measured; it is timed after the next release ([speech-latency.md](validation/performance/speech-latency.md)). **Waiting on the owner:** the laptop runs and the speech presses |

**How to review this phase**
1. Same device and procedure as Phase 34.
2. Both frame time and audio latency.
3. Any miss becomes a task.
4. Numbers in the record.
5. AC-42 evidence linked.

*Concept:* none new.

---

### Phase 68 — Keyboard and accessibility pass

**Goal.** Every essential control and interaction works with keyboard and mouse; axe scans clean.
**Why now.** All screens exist.

| Field | Detail |
|---|---|
| J tasks | M6-03 |
| In scope | Player and admin; axe on every screen. Learning panel (owner ask, 2026-11-17): Tab stays inside an open activity (today aria-modal only, so Tab can reach the HUD behind it), and a short on-screen keys line per interaction type. Battlefield (owner report, 2026-11-17): after placing an astronaut from a pad button, that button's focus ring (`.bf-pad-btn:focus-visible`, an HTML outline and halo over the canvas) covers the astronaut until focus moves; a pad that holds one needs a ring that leaves it visible |
| Out of scope | — |
| Files | `web/player/e2e/`, `web/admin/` |
| Depends on | Phases 38, 31 |
| Owner actions | Dispatch the release and apply; try keyboard-only journeys on production |
| Tests and how to run | `npx playwright test` |
| Deployed / how to see | CI; the fixed screens on production after the release |
| Exit criteria | Keyboard-only journeys pass; axe reports no serious issues |
| Risks | Focus traps in dialogs |
| As built (2026-12-07) | Started before the Phase 67 gate at the owner's ask ("start 68 while i measure"). [docs/validation/phase-68-keyboard.md](validation/phase-68-keyboard.md) has the results and the keyboard map. **Checks:** the local journeys (`web/player/e2e/local`: keyboard, boss wave, admin) now run in CI (`a11y` job, axe record kept as an artefact); 50 screens scanned, 0 axe findings at any level; Tab walks check every stop draws a focus ring. **Fixes:** every player dialog gives the focus back to its opener (`ReturnFocus` in `@scd/shared`); Esc takes the safe choice in six more dialogs; the school year dialog focuses the chosen year; sort bins and admin picture tiles named by what they show (WCAG 2.5.3). The admin's signed-in layout is now `AdminShell`, so a development page (`/app-preview.html`, not built) shows every page on the fake API for the scans |

**How to review this phase**
1. Dialogs return focus.
2. Visible focus everywhere.
3. axe results attached.
4. Keyboard map documented.
5. No mouse-only control left.

*Concept:* **focus management** — where keyboard focus goes after a dialog opens or closes.

---

### Phase 69 — Scoped CI role

**Goal.** Replace `AdministratorAccess` with the scoped inline policy (B-4) and a permissions boundary or equivalent.
**Why now.** The module set is stable; required before the freeze.

| Field | Detail |
|---|---|
| J tasks | M6-04 |
| In scope | [H §H.5.1](plan/H-infrastructure-and-delivery.md#h51-scoped-ci-policy-outline-not-json) policy; one variable and one line in the bootstrap root |
| Out of scope | Main-stack changes |
| Files | [bootstrap/main.tf](../infrastructure/bootstrap/main.tf), [bootstrap/variables.tf](../infrastructure/bootstrap/variables.tf), [prod.tfvars.json](../infrastructure/envs/prod.tfvars.json) |
| Depends on | Phase 63 |
| Owner actions | Bootstrap plan and apply locally; run a full release; run `aws iam simulate-principal-policy --policy-source-arn <CI role ARN> --action-names dynamodb:DeleteTable --resource-arns <both table ARNs>` (read-only) |
| Tests and how to run | Your bootstrap plan; a release; the simulation |
| Deployed / how to see | Release succeeds with the scoped role |
| Exit criteria | A full release succeeds with the scoped role; `simulate-principal-policy` returns `explicitDeny` for `dynamodb:DeleteTable` on both tables (no workflow ever tries a real delete, which G-5 would forbid anyway). The rollback rehearsal is not part of this gate: it is built in Phase 71, which therefore runs with the scoped role already in place, and its exit says so. J's M6-04 has the same order problem (see open points) |
| Risks | A missing permission found mid-release |
| Prepared (2026-12-07) | Claude: the scoped inline policy and a permissions boundary in the bootstrap root (`infrastructure/bootstrap/ci_policy.tf`, ADR-0060 Proposed), `role_policy_arns: []`, and the boundary on the main stack's eight roles (a required module input; the one main-stack change, which the boundary needs). Rendered offline: 5,731 characters of the 10,240 allowed. Checked read-only ([phase-69-ci-role.md](validation/phase-69-ci-role.md), `tools/iam/check_ci_policy.py`): of the 162 actions in the role's 90-day CloudTrail history, 149 are allowed and the other 13 are explained (AWS-managed KMS keys used through services; bucket settings allowed on the app buckets only; deletes now denied on purpose); IAM's simulator gives the expected verdict in all 47 cases; Access Analyzer finds nothing. The check found one gap, `iam:CreateServiceLinkedRole`, now allowed for three services. **Order:** the owner's bootstrap apply first, then a release; a release of this before the bootstrap apply fails at the roles. Moved onto `family` after the owner's release of `0940d5a`. **Owner's bootstrap apply done (2026-12-07):** the live policies match the checked ones; `simulate-principal-policy` gives `explicitDeny` for `dynamodb:DeleteTable` on both tables. **Released with the scoped role (run 47940355859, 2026-12-07):** the 8 roles gained the boundary in place, nothing else changed, no AccessDenied |

**How to review this phase**
1. Explicit denies for state buckets, tables, pools, vault, the CI role and OIDC provider.
2. `iam:PassRole` limited by `iam:PassedToService`.
3. The escalation caveat addressed by a boundary.
4. Bootstrap plan: in-place policy change only.
5. The `simulate-principal-policy` output recorded in the gate log: `explicitDeny` on both table ARNs, and also on the state bucket and the CI role itself.

*Concept:* your territory; nothing new.

---

### Phase 70 — Restore drill

**Goal.** Restore both tables to scratch tables, verify, record time and result.
**Why now.** Required before the freeze (AC-39).

| Field | Detail |
|---|---|
| J tasks | M6-05 |
| In scope | Procedure from Phase 33's runbook; canary profile and run checks |
| Out of scope | Restoring over production |
| Files | `docs/runbooks/restore.md`, `scripts/restore_copy.py`, `scripts/verify_pins.py` |
| Depends on | Phase 33 |
| Owner actions | Run the drill (a restore to a scratch table is an operational action you take, not a deployment) |
| Tests and how to run | `python3 -m pytest scripts/tests` for the helper scripts |
| Deployed / how to see | Runbook entry |
| Exit criteria | Runbook entry with date, duration and result for both tables |
| Risks | Restored table lacks protections (expected; it is scratch) |
| Prepared (2026-12-08) | Claude: `scripts/restore_copy.py` (`count`, `compare`, `copy` for procedure A, `bump-generations` for B.5; write commands dry run unless `--apply`; SESSION raised to max(live, restored) + 1, released and held by `RESTORE#`, never lowered; the copy's transactions re-check the SESSION, so a browser that claims meanwhile stops it) and `scripts/verify_pins.py` (read-only; activity and speech versions pinned by unfinished games); 17 tests on moto in `api/tests/unit/test_restore_scripts.py`, including that nothing printed holds an account ID or a value; both scripts in CI's ruff list; the drill, step by step, in [restore.md §E](runbooks/restore.md#e-the-drill-phase-70-then-quarterly). Read-only check (2026-12-08): the vault holds a COMPLETED point for both tables each day at 02:00; no restore has ever been run. Writes row approved (owner, 2026-12-08). **First drill, 2026-12-08** ([drill log](runbooks/restore.md#drill-log-phase-70-then-quarterly)): both tables restored from the 02:00 points in about 6 minutes; counts explained; fence rehearsed on the scratch `game` table (5 of 5 raised); 0 of 455 pins unresolved; scratch tables deleted. **Open:** the canary read-back: `test-player-1` had never played. The owner plays as it, then repeats the `game` restore after the next backup |

**How to review this phase**
1. The scripts are read-only against production.
2. The cut-over step bumps every `SESSION.generation`.
3. Canary run compared before and after.
4. Timing recorded.
5. Scratch tables cleaned up.

*Concept:* none new.

---

### Phase 71 — Rollback rehearsal and game-data lock

**Goal.** Rehearse `artefacts_from=<release_id>` rollback and turn the game-data/golden lock (G-8) and golden scenarios (G-9) into gates.
**Why now.** Required before the freeze.

| Field | Detail |
|---|---|
| J tasks | M6-06 |
| In scope | P21 rollback; G-8 with the rollback rule; G-9 |
| Out of scope | Rolling back Terraform code (a forward commit) |
| Files | `.github/workflows/release.yml`, `scripts/gamedata_lock_check.py`, `contracts/golden/`, `contracts/replay/` |
| Depends on | Phase 62 |
| Owner actions | Dispatch a rollback release |
| Tests and how to run | `python3 -m pytest scripts/tests` (throwaway git repo test per I.2.8) |
| Deployed / how to see | The earlier release re-published |
| Exit criteria | An earlier release re-published from its archived manifest without a rebuild, **using the scoped CI role from Phase 69** (this closes M6-04's rollback condition); a modified game-data or golden file fails G-8 |
| Risks | Rolling back past a mechanics or protocol addition |
| Prepared (2026-12-08) | Built earlier (2026-11-17, under the Gate M "keep going"): G-8 (`scripts/gamedata_lock_check.py`, throwaway-repo tests, advisory in the release until the freeze), G-9 golden scenarios for mechanics 1–4 (`contracts/golden/`, `web/game-core/src/golden.test.ts`, in CI), the rollback path in `release.yml` (`artefacts_from`). Now: G-9 also runs in the release's checks; the golden coverage test compares against `SUPPORTED_MECHANICS`, not only the repository's rulesets; the rollback runbook names the release tags. Checked: G-8 holds against `release-20261207T2302Z-bccdc62` and as a rollback from `0940d5a`; in a throwaway clone an edited golden file and an edited ruleset each fail it (exit 1; a warning with `--advisory`). Rehearsal target: `20261207T2129Z-0940d5a`, whose static archives and seven Lambda zips are byte-identical to the current release's [VERIFIED both archived manifests], so the rehearsal runs the whole reuse path with no change for players. **Deferred by the owner (2026-12-08, "i'll skip this for now"):** the rehearsal itself. A first dispatch (run 48007120784) had `artefacts_from` empty, so it was an ordinary release (plan: no changes); it waits at `prod-apply` and should be rejected (or it times out). Still open before Phase 74: dispatch `release.yml` with `artefacts_from=20261207T2129Z-0940d5a`. **Proposal, not in this phase:** golden scenarios for made content (abilities, made bosses and astronauts run under mechanics 4 from published rulesets, which no golden replays) |

**How to review this phase**
1. The rollback path skips the build and checks every archived object.
2. G-8's ancestry rule.
3. Golden scenarios per `mechanics` number.
4. Release entry for the rehearsal.
5. Canary run unaffected.

*Concept:* **additive-only data** — if files are only ever added, any older release still finds what it needs.

---

### Phase 72 — Monitoring proof, runbooks and README

**Goal.** Prove alarm delivery with a test alarm and two real failures, and finish every runbook and the README.
**Why now.** Documentation of what was actually built.

| Field | Detail |
|---|---|
| J tasks | M6-07, M6-08 |
| In scope | AC-40 evidence; runbooks: operator password reset, sign-up kill switch, rollback, restore, DNS, speech withdrawal (runbook only, P10); README with local setup, build, test and release |
| Out of scope | — |
| Files | `docs/runbooks/`, [README.md](../README.md), `docs/releases/` |
| Depends on | Phases 70, 71 |
| Owner actions | Trigger a test alarm (`aws cloudwatch set-alarm-state` on `api-5xx`) and two real failures per I §I.3 AC-40: (a) `aws lambda invoke` of `player-api` with a malformed event, so `lambda-player-api-errors` fires; (b) as `test-player-1`, a crafted out-of-bounds `COMPLETE_WAVE` (the Phase 30 forged-checkpoint fixture) sent to the deployed ops route, so the op is `REJECTED CHECKPOINT_OUT_OF_BOUNDS` and `ops-rejected` fires. Follow each runbook once |
| Tests and how to run | — |
| Deployed / how to see | E-mails; runbook entries |
| Exit criteria | The test-alarm e-mail and both real-failure e-mails received within 10 minutes and noted with times; each runbook says it has been followed once |
| Risks | Runbooks describing intended rather than actual behaviour |

**How to review this phase**
1. Follow the README on a fresh clone.
2. Each runbook's "last followed" line.
3. The real-failure alarm evidence.
4. No secrets in runbooks.
5. Links from `docs/README.md`.

*Concept:* none new.

---

### Phase 73 — Acceptance pass, playtest P4

**Goal.** Demonstrate AC-01…AC-43 per [I](plan/I-validation.md), complete the browser matrix and run playtest P4.
**Why now.** Last check before the freeze.

| Field | Detail |
|---|---|
| J tasks | M6-09 |
| In scope | AC table with evidence; `browsers.md`; P4; the owner's hands-on review of the admin and level-maker phases that never had one ([feature-review.md](validation/feature-review.md): Gate M's LD0–LD13 and AM0–AM1, pending since 2026-11-17, and LD14–LD23, which have no gate row) |
| Out of scope | New features; gaps become tasks |
| Files | `docs/validation/` (AC table, `browsers.md`), `docs/validation/playtests/` |
| Depends on | Phases 64–72 |
| Owner actions | P4; browser checks; token-level API checks from your laptop |
| Tests and how to run | Full CI; E2E-D and API-D from your laptop |
| Deployed / how to see | Production |
| Exit criteria | Every AC has evidence recorded; `browsers.md` filled in; P4 notes; every row of `feature-review.md` tried by the owner and marked, which closes Gate M and gates LD14–LD23 |
| Risks | Treating a test as proof of a behaviour it does not exercise |

**How to review this phase**
1. Spot-check five ACs: open the evidence and check it proves the criterion.
2. Every browser the family uses is listed.
3. P4 notes without names.
4. Gaps listed as tasks with phases.
5. The unverified register is fully ticked.

*Concept:* **traceability** — each requirement points to its evidence.

---

### Phase 74 — Data-freeze release

**Goal.** Release the first version whose saves the children keep, with the plan guard enforcing.
**Why now.** Everything that might reshape data is done ([B §B3.4](plan/B-scope-and-decisions.md#b34-the-data-freeze-point-proposal-spine-s114)).

| Field | Detail |
|---|---|
| J tasks | M6-10 |
| In scope | Checklist F-1…F-8 ([H §H.11.3](plan/H-infrastructure-and-delivery.md#h113-data-freeze-point-spine-s114)); `enforce: true`; tag `release-<release_id>` noted as the freeze |
| Out of scope | — |
| Files | `infrastructure/plan-guard.json`, `docs/releases/` |
| Depends on | Phases 69–73 |
| Owner actions | Dispatch the release and apply; remove pre-freeze test data by the mechanism in the [local AWS writes table](#local-aws-writes-that-are-not-deployments) (F-8) and confirm it is gone |
| Tests and how to run | Plan-guard tests; full CI |
| Deployed / how to see | The freeze release on production |
| Exit criteria | All eight checklist items have evidence; the freeze release is tagged |
| Risks | Freezing with pre-freeze test data left by accident |

**How to review this phase**
1. Each F item's evidence.
2. `enforce: true` and a plan that would replace a table now fails (test).
3. Test accounts and canary are the only non-child data.
4. The release entry names the freeze.
5. Tell the children their saves are now real.

*Concept:* none new.

---

## Stage MG — More games (owner 2026-12-08)

The owner, 2026-12-08: "build them all out on family", then "all as recommended" for decisions D1–D10
([scope](plan/scope-more-games.md), [ADR-0061](decisions/0061-more-games.md), Proposed). Backlog B-6.

Four games beside tower defence, on the one question bank and the one learning record: **Mission Flashcards**,
**Alien Match**, **Rocket Countdown** and **Word Lab**. After the freeze (D1): MG1 onwards follow Phase 74; MG0 is
documents and contracts only, so it was done while Phases 72–73 wait on the owner. **D1 changed by the owner,
2026-12-08** ("approved, start MG1 now"): MG1 is built now, before Phases 72–74. It is additive (new item kinds in the
`game` table, three new routes, no table or index change), so the freeze is unaffected; whether MG1 is released before
the freeze release is the owner's choice at its gate.

What exists and what is missing: [scope §2](plan/scope-more-games.md#2-what-exists-and-what-is-missing). In short:
questions reach a child only through a run's slots, attempts reach `SUM#` only through the run ops route, and R15
speech needs a run. Order: the record outside a run first (MG1), then the registry and admin (MG2), then one game per
phase, simplest first, so Flashcards proves the foundation.

### Phase MG0 — More games: decisions, contracts and routes

**Goal.** The decisions, the registry and play contracts and the route numbers are fixed before any code.

| Field | Detail |
|---|---|
| In scope | ADR-0061. `contracts/schemas/games.schema.json` (the registry), `play-start.schema.json` (R77) and `play-answers.schema.json` (R79); the `games` block of `contracts/limits.json`; the generated TypeScript (`gen-contracts.ts`); routes R77–R82 reserved in [scope §3.8](plan/scope-more-games.md#38-routes-planned-reserved-in-this-document-only); these phase entries |
| Out of scope | Any route in `contracts/routes.json` (it must equal what is deployed; G-12); any handler or screen |
| Files | `docs/plan/scope-more-games.md`, `docs/decisions/0061-more-games.md`, `contracts/schemas/{games,play-start,play-answers}.schema.json`, `contracts/limits.json`, `web/game-core/src/rules/contracts.generated.ts`, `web/shared/src/limits.ts`, `api/tests/unit/test_games_contracts.py` |
| Depends on | — (documents and contracts only) |
| Owner actions | Review the scope and ADR-0061 |
| Tests and how to run | `cd api && pytest tests/unit/test_games_contracts.py -o addopts=""` (the schemas' bounds equal `limits.json`; a sample registry, start and answer batch validate; eight broken registries and the bad answers are refused); `node game-core/scripts/gen-contracts.ts --check` |
| Exit criteria | The schemas validate and are held to the limits; the routes and phases are written down |

### Phase MG1 — Plays: start, answers, finish

**Goal.** A child's answers in a game outside a run are judged by the server and added to the same learning record.

| Field | Detail |
|---|---|
| In scope | PLAY, GAME and CARD items in the `game` table ([scope §3.2](plan/scope-more-games.md#32-plays-the-record-outside-a-run)). R77 start: the session lease claimed (as R8), questions chosen by topic, year band and type from the published bank, seeded and pinned (§3.3; a new `api/shared/selection/by_topic.py`); template topics make fresh instances. R78 read. R79 answers: fenced by session and generation, judged again with the canonical answers, idempotent by `(itemId, n)`; `finish` closes the play and adds to `SUM#`, GAME and CARD in one transaction. R15 accepts `{playId, itemId, variant}`. R5 resets also delete PLAY, GAME and CARD. The three routes in `contracts/routes.json`, player-api's allow-list and Terraform |
| Out of scope | The registry (a test registry file is used until MG2); any game screen |
| Files | `api/shared/plays.py` (new), `api/shared/selection/by_topic.py` (new), `api/functions/player_api/`, `api/functions/tts/`, `api/shared/resets.py`, `contracts/routes.json`, `infrastructure/main/` (routes) |
| Depends on | MG0 (D1 changed: built before Phase 74, owner 2026-12-08) |
| Owner actions | Release |
| Tests and how to run | Unit tests for selection by topic (seeded, no repeats, types narrowed by the topic's allowed types); integration tests on DynamoDB Local: a replayed start returns the same play, a stale generation is refused, a replayed batch counts once, finish adds exactly the server's verdicts to `SUM#`, resets remove plays; route contract and G-12 tests |
| Exit criteria | A play's answers, judged again by the server, add to `SUM#` in one transaction; a second device is fenced |
| Risks | player-api's size and cold start ([scope §7](plan/scope-more-games.md#7-risks-and-unknowns); measured here). Pinned question versions must survive a content restore: `verify_pins.py` learns PLAY items |
| As built (2026-12-08) | `api/shared/games.py`: each game's types, question count and minimum in code (Flashcards: multiple choice, picture select, number select, typed; `deckSize`, at least 6. Alien Match: multiple choice, number select, typed; `pairs`. Rocket Countdown: number select, typed; up to 60, at least 6. Word Lab by deck mode: spell ARRANGE and typed, fix multiple choice and ARRANGE, punctuate nothing until MG7); `parse_games` (the schema, its own name, no game or deck twice) and `parse_pointer`. `GameDataReader.games_version()` reads `game-data/games/current.json` (cached a minute) and `games(version)` the registry (cached). `api/shared/selection/by_topic.py`: the pool is the band's published units in the deck's topics and the game's types (any subject: `units_for_band(..., any_subject=True)`); topics shuffled with the seed and taken round-robin; inside a topic each FIXED activity once, then its templates in turn, each up to its `domainSize` different instances; planned with the run's own instance, option-order and clip code. `api/shared/plays.py`: the PLAY item (every item pinned, UNRESOLVED), the views (R77/R78 send each item in the run pack's allow-listed form, so the browser can show and judge it, plus its status and attempts), `apply_answers` (in order; each answer independent: APPLIED, ALREADY_APPLIED by `(itemId, n)`, or REJECTED `PLAY_FINISHED`, `ITEM_NOT_FOUND`, `ITEM_RESOLVED`, `OUT_OF_ORDER`; a withdrawn version voids the item), and the write forms. player-api R77–R79 (`contracts/routes.json`, 79 routes; Terraform reads the catalogue; `POST /api/plays` throttled at 1 rps, burst 5, as `POST /api/runs`). R77: the live games version only (else 409 CONTENT_VERSION_UNSUPPORTED, so the player re-reads the pointer), the deck in an enabled game (else 400 `deckId` enum), the school-year band (Easy or Hard, as runs), fewer than the minimum is 409 CONTENT_UNAVAILABLE BANK_NOT_READY; one transaction: the lease claimed (its `runId` holds the playId; information only, so R13 renew works unchanged), PLAY put, PROFILE checked; a repeat is a replay, a finished play 409 PLAY_FINISHED (new code). R79: the fence read first and in the transaction (409 STALE_SESSION, nothing written); PLAY updated at the revision read; a lost race reads again and answers ALREADY_APPLIED; three refusals are 503 THROTTLED. R15 (tts) accepts `{playId, itemId, variant}`. Resets: LEARNING_HISTORY also deletes CARD; WHOLE_PROFILE also PLAY, GAME, CARD. `scripts/verify_pins.py` checks IN_PROGRESS plays' items. **Changed from the plan:** an item counts in `SUM#` in the batch that resolves it, not at finish, so answers count even when a play is left unfinished (as a run's slot counts when it resolves); finishing fails items that were tried but not resolved, closes the play and writes GAME (plays, best score, conditioned on the plays count read) and, for Flashcards, CARD (right at the first try: up a box, at most 3; otherwise box 1; a card never seen starts in box 1; due after 0, 1 or 3 days). `play-start.schema.json` gained `difficulty` (as R8). Tests: `test_plays.py` (32, moto), `test_ddblocal_plays.py` (4, DynamoDB Local in CI: start, answers and finish in real transactions; a lost race; a takeover between read and write; two finishes racing on GAME; also run here on in-process moto), speech, resets and `verify_pins` tests. Not measured: the deployed cold start (needs a release: the Init Duration in player-api's logs); the source added is 28 KB |

### Phase MG2 — The game registry and the admin Games page

**Goal.** The owner turns games on, gives them decks, options and pictures, previews them and publishes, in one click if wanted.

| Field | Detail |
|---|---|
| In scope | The publisher's registry action: `game-data/games/<version>.json` create-only, then its own pointer `game-data/games/current.json` moved with If-Match (not a field in `current.json`, whose readers refuse unknown keys, so a rollback stays safe: [scope §3.1](plan/scope-more-games.md#31-the-game-registry-game-data-published-like-levels)); G-8 covers the new files. R80–R82. Admin sidebar "Games": per game on or off, decks (topics by year, with the bank's counts), options inside the limits, pictures by kind from approved ones, the types the game can draw (from code), a preview on fake data. **Make it for me** (§3.7): decks from topics with at least `minItemsPerDeck` published questions of a type the game can draw, per year; pictures of the right kinds; default options |
| Out of scope | The games themselves (MG3–MG7; the preview shows a placeholder until each exists) |
| Files | `api/shared/games_admin.py` (new), `api/shared/gd_publish.py`, `api/functions/game_data_publish/`, `scripts/gamedata_lock_check.py`, `web/admin/src/games/` (new), `web/admin/src/Sidebar.tsx` (as built: the links are in `web/admin/src/routes.ts`) |
| Depends on | MG1 |
| Owner actions | Release; make and publish one game's registry entry |
| Tests and how to run | Publisher tests (create-only, the games pointer moved last with If-Match, `current.json` untouched); Make it for me on fixture banks (a thin topic is not offered); admin tests; route counts |
| Exit criteria | Make it for me fills a game from published questions and approved pictures; publish writes `games/<v>.json` and moves `current.json` |
| Risks | Bank depth per year (scope §7, **[UNVERIFIED]**: counted here) |
| As built (2026-12-08) | **Publisher** `publishGames {revision, by}` (synchronous, as makeLive): freeze switch; the draft at that revision (`GAMES/DRAFT`; else DRAFT_CONFLICT); `games.draft_problems` (the schema, no game or deck twice, known topics, a game's own options and picture kinds, deck mode on Word Lab only: INVALID_GAMES); every picture approved and of the kind it is listed under (PICTURES); every deck of a game that is **on** can start a play in each of its years (BANK_NOT_READY with the deck, year, have and need; the bank counted by `games.bank_counts` exactly as plays draw it). Then `g<n>` from GDCOUNTER `games`, `games/g<n>.json` create-only (immutable cache), `games/current.json` with If-Match on the ETag read (If-None-Match before the first; LIVE_MOVED otherwise); `current.json` is neither read nor written. A draft equal to the live registry answers `unchanged` and writes nothing. Rows: `GAMES/V#<v>` (the version's pictures, for good), GDPUBLISH `publish-games`, AUDIT `gamedata.publish-games`; the draft's `published`. `picture_users` names `games:draft` and `games:<v>`, so R37 never deletes a picture a registry uses. Terraform: the publisher may PutObject on `game-data/games/*` (and its test). **G-8** rule 4: `game-data/games/` is the publisher's alone, so any file there in the repository is a finding, with or without a release tag. **admin-api** R80–R82 (`contracts/routes.json`, 82 routes): R80 the live registry (via `GameDataReader.live_games_version`, None before the first publish), the draft, the rules from code, every topic's counts per year and type, the approved pictures of the games' kinds, and Make it for me's entry per game; R81 saves `{games, revision}` (create-only at 0, else conditioned on the revision; pictures checked on save; `bodyMaxBytes.adminGames` 256 KiB); R82 calls the publisher and answers its version or 409 PUBLISH_REFUSED. **Make it for me** (`games.make_for_me`): a deck per topic for the years it holds 12 drawable questions; each game's subjects (Rocket Countdown maths and spelling, Word Lab spelling); a mixed deck per subject and year where no single topic is deep enough; approved pictures of the game's kinds, newest first, up to 20; default options. **Admin** "Games" under The game (`web/admin/src/routes.ts` holds the sidebar's links): per game the types it draws, play size, Make it for me (asks before replacing decks), add by hand or take out, On Home, options, decks with the bank's counts per year (too few marked when the game is on), a new deck (title, topics with counts, years, Word Lab mode), pictures by kind (card and rocket say their kinds arrive in MG4 and MG5), and a placeholder preview on made-up questions; Save draft and Publish, with problems listed first and refusals in words. **Bank depth counted** (scope §7, now [VERIFIED]): with one deck per topic, Years 3 to 5 got almost nothing (Flashcards 1, 0, 0 decks), hence the mixed decks: Flashcards and Alien Match 8, 14, 13, 3, 3, 3 decks from Reception to Year 5; Rocket Countdown 4, 10, 5, 0, 1, 0; Word Lab 1, 1, 1, 0, 0, 0. Tests: `test_publish_games.py` (20: rules, Make it for me, the publisher's writes and refusals), `test_games_admin.py` (11), G-8 (2 more), `gamesForm.test.ts` (6), `GamesPage.test.tsx` (4); the admin keyboard and axe journey covers the new page through the sidebar |

### Phase MG3 — Home's game row, My progress per game, Mission Flashcards

**Goal.** A child picks a game on Home and plays a flashcard deck that remembers what they knew.

| Field | Detail |
|---|---|
| In scope | Home: a row of game cards under the maps (games turned on only), each with Play and the child's best. My progress: one card per game played (R2 `games`), and a line that every game feeds the topic cards. Mission Flashcards: a deck of `deckSize` cards from the deck's topics, questions shown with `LearningPanel`; three boxes (D5): wrong goes to box 1 and comes back in this deck, right moves up and is due again after 1 or 3 days (CARD items); no timer; a finish screen |
| Out of scope | Badges (D9) |
| Files | `web/player/src/games/` (new: the shell and `flashcards/`), `web/player/src/shell/` (Home), `web/player/src/progress/`, `api/shared/plays.py` (box rules) |
| Depends on | MG2 |
| Owner actions | Release; play a deck |
| Tests and how to run | Box rules in Python and TypeScript from shared fixtures; component tests; a Playwright journey from Home to a finished deck by keys |
| Exit criteria | A deck is played; a missed card comes back in the deck; a known card is due on a later day |
| As built (2026-12-08) | **Server** (`api/shared/plays.py`, `selection/by_topic.py`, player-api): a Flashcards start reads the child's CARD items and draws the cards that are due or new first, the others only to fill the deck (`choose_for_play(..., later=)`, a second round-robin; unchanged when nothing is held back); R77 and R78 give each Flashcards item its card's `box`; a Flashcards finish (R79) answers with `cards` (each card's new box and `dueAt`); R2 gains `games` (`{gameId, plays, bestScore, lastPlayedAt}` per game finished). Box rules from one fixture, `contracts/fixtures/flashcards/boxes.json`, run by pytest (`card_updates`) and Vitest (`games/flashcards/boxes.ts`). **Player:** `web/player/src/games/`: the registry reader (its own pointer; none = no games), `GameRow` on Home under the maps (games that are on with a deck for the child's year; Play, or a deck chooser when the year has several; the best from R2, read only when there is a game), `/game/:gameId/:deckId` (`GameScreen`: start with a kept playId, takeover and elsewhere as for runs, the lease renewed on input and released on leaving; the other games say "coming soon"), `PlayAnswers` (answers to R79 through the serial queue in batches of 20, the finish with the last), `flashcards/` (the deck: right leaves, wrong says "This card will come back later" and goes to the back until its third try; the learning panel per card, the earlier wrong tries greyed; Save and exit ends the deck; the finish screen: cards right and the three boxes with when each comes back). R15's play form `{playId, itemId, variant}` (`SpeechRequest.play`). My progress: a card per game played and the line that every game's questions count on the subject cards. The development backend serves a made-up registry and deck (`src/dev/fakePlays.ts`). **[ASSUMPTION]** games start at the child's own year (no Easy or Hard question); a play left without finishing stays open (its answers already count; no resume from Home yet) |

### Phase MG4 — Alien Match

**Goal.** A memory game pairing a question with its answer on alien cards.

| Field | Detail |
|---|---|
| In scope | A 3×4 (6 pairs) or 4×4 (8 pairs) grid by `pairs`; only questions whose answer fits a card (a number, one word, a short choice); tries counted, never limited; a made pair counts in the record, a wrong turn-over does not (D8). The `card` picture kind (picture-gen kind file and examples), card backs from the registry |
| Files | `web/player/src/games/alien-match/`, `api/functions/picture_gen/kinds/card.md`, `contracts/limits.json` (the kind) |
| Depends on | MG3 |
| Owner actions | Release; draw and approve card backs; play it |
| Tests and how to run | Pair selection (fits a card; no two pairs with the same answer); what is recorded; a keys-only journey |
| Exit criteria | 6 or 8 pairs; a made pair counts in the record, a wrong turn-over does not |
| Risks | Too few short-answer questions in some topics: Make it for me offers only decks that pass |
| As built (2026-12-08) | **Server** (`api/shared/selection/pairs.py`): a question can be a pair when it is one step, its prompt is at most 60 characters, and its first accepted answer is a short label (a multiple-choice option's text with no picture, or the number or word itself: at most 12 characters, no spaces). An Alien Match start (R77) draws up to 60 candidates, keeps the first `pairs` that fit a card with no two answers the same (case ignored), and numbers them `i-01` on; fewer than the game's minimum is BANK_NOT_READY. R77 and R78 give each Alien Match item its `pair` (the answer card's text). A made pair is sent to R79 as the item's first accepted answer, so the server judges it right and it counts in `SUM#`; a wrong turn-over is never sent (D8). Deck depth for Alien Match is counted as card pairs (`CARD_PAIR`: a fixed question 1, a template its domain size when its first instance fits) in R80's counts, Make it for me, the Games page's "too few" and the publisher's check, so only decks that can deal a full grid are offered or published. **`card` kind**: `contracts/limits.json` (256×256), `picture_gen/kinds/card.md` and a hand-drawn example, `art/svg/games/card-back-stars.svg`; the Games page offers approved card pictures. **Player** (`web/player/src/games/alien-match/`): a grid four across (3×4 or 4×4), cards dealt in an order fixed by the playId; the arrow keys, Home and End move between cards (one tab stop), Enter or Space turns one; a question card plays its clip and shows its picture; a miss stays up until the next card is turned; tries counted; the card back is the game's first approved `card` picture, else a built-in one; Save and exit; the finish says pairs and tries; Home's best reads "Best: N pairs". **Fixed on the way (MG3 bug):** the shell passed a new sign-in function on every render, which restarted a game's play; now it is stable and `GameScreen` starts once. **[ASSUMPTION]** the 60- and 12-character limits; a template's first instance stands for all of them; a multiple-choice question loses its options on the card (its prompt must read alone); no sound on a miss; tries are not stored, only pairs found as the best. **[UNVERIFIED]** how many Alien Match decks the live bank supports per year (MG2's counts were by type, before card pairs): the Games page shows them after the release |

### Phase MG5 — Rocket Countdown

**Goal.** A fast-facts sprint where every right answer fuels a rocket that always launches.

| Field | Detail |
|---|---|
| In scope | Countdown from `countdownSeconds`, or `youngCountdownSeconds` for Years 1–2 (D4); each right answer adds fuel; at zero the rocket launches, higher with more fuel; no fail state. Template questions (times tables, bonds) and spelling words; typed or number-select answers. The `rocket` picture kind (the rocket and its stages). Best height in GAME |
| Files | `web/player/src/games/rocket-countdown/`, `api/functions/picture_gen/kinds/rocket.md`, `contracts/limits.json` (the kind) |
| Depends on | MG3 |
| Owner actions | Release; draw and approve a rocket; play it |
| Tests and how to run | The countdown on the fixed clock; fuel and height; the young countdown chosen by school year; a keys-only journey |
| Exit criteria | The rocket always launches; Years 1–2 get the longer countdown |
| Risks | Time pressure at 5 to 7 (D4): watched in the MG8 playtest |
| As built (2026-12-08) | **Server:** an R77 start of Rocket Countdown pins the play's countdown, `countdownSeconds` on the PLAY item, chosen by the child's own school year (`games.countdown_seconds`: Reception to Year 2 get `youngCountdownSeconds`, Year 3 to Year 5 `countdownSeconds`, each the registry's option or its limits.json default, 90 and 60); R77, R78 and R79 answer with it. A play draws up to 60 questions (`itemsPerPlayMax`); the server never ends a play on time. Fuel is right answers, so GAME `bestScore` is the most right in one play. **`rocket` kind:** `contracts/limits.json` (256×256, as the other object kinds: a tall kind would need the admin's previews and uploads changed), `picture_gen/kinds/rocket.md` and a hand-drawn example, `art/svg/games/rocket-two-stage.svg`. **Player** (`web/player/src/games/rocket-countdown/`): a start screen with the countdown and Start (the focus on it); the countdown runs on the clock (a tick a quarter of a second, so a slow tick never adds time), says 30 and 10 seconds left; the questions one at a time in the shared learning panel beside a sky with the rocket on its pad and a fuel gauge; a right answer adds fuel and brings the next question at once (no Continue); a wrong one is tried again, and after the third the panel shows the answer and Continue; at zero, or when the questions run out, the rocket always launches (no fail state), higher with more fuel, and the play finishes; Save and exit; the rocket is the game's first approved `rocket` picture, else a built-in one. Heights are places, not numbers (`flight.ts`): just off the launch pad (no fuel), above the clouds (1), into space (4), to the Moon (8), to Mars (12), to Jupiter (18), to the stars (25), each drawn in the sky at the height the rocket reaches for it; Home's best says the place. The admin labels the two countdowns by school year. The development backend serves a Rocket Countdown deck of typed sums. **[ASSUMPTION]** Reception gets the young countdown (D4 says Years 1–2; limits.json says Reception to Year 2); the places and their fuel; no Skip; three tries a question; the countdown does not pause when the tab is hidden; a launch before the countdown ends when the questions run out |

### Phase MG6 — Word Lab: spell it

**Goal.** Spelling words are played by catching letter aliens.

| Field | Detail |
|---|---|
| In scope | Letter aliens float past; tapping or pressing a letter catches it in order. It is ARRANGE LETTERS shown as catching, so the existing spelling questions work unchanged (D6). Letters drawn by code on any approved alien. Decks with `mode: spell` |
| Files | `web/player/src/games/word-lab/` |
| Depends on | MG3 |
| Owner actions | Release; play it |
| Tests and how to run | The catch order is judged as the ARRANGE LETTERS answer; keys-only journey; reduced motion slows or stops the floating |
| Exit criteria | The existing spelling questions are played by catching letter aliens |
| As built (2026-12-08) | **Player only** (`web/player/src/games/word-lab/`); the server needed nothing new: a spell deck already draws ARRANGE and TYPED (`games.WORD_LAB_TYPES`), and a caught word is sent as its ARRANGE LETTERS answer (the tiles' values in order, C20.1), judged by the server as the panel's answer is. A spelling question (ARRANGE LETTERS in one part) is played by catching: its cue (picture, text) and its sound (played when the word opens, and a Hear the word button); the word's spaces; the letter aliens float in the lab, each tile (a letter, or a sound such as "sh") drawn by code on a cream badge on the alien's belly, on the game's approved `alien` pictures in turn, else a built-in alien. Tap an alien, or Tab to them (one tab stop; the arrow keys, Home and End move; Enter or Space catches); a letter key catches a one-letter tile anywhere on the screen; Backspace or Let the last letter go frees the last one. When the spaces are full the word is checked: right says it and Next word; a miss frees the letters to try again (three tries), then the word is shown. Any other question of the deck (a typed word, a two-part question, and so Word Lab's `fix` decks of grammar questions already) is shown in the learning panel. The aliens stand still under reduced motion. Word Lab's finish: words right; Home's best "Best: N words". The three games' copies of the panel wrapper became one, `games/ItemPanel.tsx`. The development backend serves a Word Lab spell deck of six words (one with "sh", one with two o tiles). **[ASSUMPTION]** the aliens float in place (they do not cross the screen, so a young child can always reach each one); the word is checked when the spaces are full (no Check button); a sound tile is caught by its button only; the prompt clip plays when a word opens; a `punctuate` deck still starts nothing until MG7 |

### Phase MG7 — Word Lab: punctuate and fix it

**Goal.** A new question type, PUNCTUATE, and Word Lab's punctuate and fix modes.

| Field | Detail |
|---|---|
| In scope | The PUNCTUATE interaction (tap the gaps in a sentence and choose the mark): its schema, both checkers and canonical answers, the admin editor, the topics' allowed types, AI drafting's prompt and checks. Word Lab `mode: punctuate` and `mode: fix` (fix uses the existing multiple-choice and arrange-sequence grammar questions, and PUNCTUATE where a topic allows it) |
| Files | `contracts/schemas/` (the type), `contracts/topics.json`, `web/shared/src/` (parser and canonical answer), `api/shared/activity_types.py`, `api/shared/verdicts.py`, `api/shared/drafting.py`, `web/admin/src/editor/`, `web/player/src/games/word-lab/` |
| Depends on | MG6 |
| Owner actions | Release; write or draft and approve a few PUNCTUATE questions; play them |
| Tests and how to run | Shared fixtures judged the same in Python and TypeScript; editor tests; drafting checks; a keys-only journey |
| Exit criteria | A PUNCTUATE question is drafted, approved and played; both checkers agree on its fixtures |
| Risks | A new type touches the checkers, the editor, the topics and drafting at once: the largest MG phase |
| As built (2026-12-08) | **The type.** `PUNCTUATE`, a seventh interaction type (C20 and C20.1 rows). Payload `{words[2-16], marks[2-4], stimulus?}`: each word 1-24 characters of letters, digits, `'` and `-`, written with its capitals, and may end in a fixed mark (. , ? !); a gap follows every word that does not; the marks are named (`stop`, `comma`, `question`, `exclaim`), because "," is a reserved separator. The canonical answer is every mark placed as `n=mark`, n the number of the word the gap follows (from 1), in sentence order (2 before 10), joined by `;`: `"3=comma;6=stop"`. **Python** (`api/shared/activity_types.py`): the payload checks and the accepted-answer rule (format, each gap once and in order, only gaps, only the marks offered; more than one accepted answer needs a reviewer note). **TypeScript** (`web/shared/src/learning/canonical.ts`): the canonicaliser (one entry per word, the mark's name or null; none placed is INCOMPLETE; a mark after a word with no gap, or not offered, NOT_AN_OPTION); `activity.ts` parses it, restores a recorded answer and writes "The answer was" as the punctuated sentence. **Both checkers on the same fixtures:** `contracts/fixtures/answers/vectors.json` has 12 PUNCTUATE canonical vectors (Python checks every output against its own rule for the same words and marks) and `punctuateJudged`, 14 accepted answers judged valid or not by Python's rule and by the TypeScript restore-and-canonicalise round trip, run by pytest and Vitest; `contracts/fixtures/activities/editor-drafts.json` has a PUNCTUATE draft both sides accept. **The panel** (`PunctuateArea.tsx`): the sentence with a gap button after each word (one tab stop; arrows, Home, End), the marks offered and Take it out; tap a gap then a mark (the same mark again takes it out); keys: type . , ? or !, Backspace takes it out, Enter goes to the marks and Enter there puts it in and comes back. **Topics:** type code PU in C19's legend and on three topics (sentence punctuation, Year 3; fronted adverbials, Year 4; commas for meaning, Year 5); `contracts/topics.json` regenerated. **Admin:** the editor's kind "Punctuate: put marks in a sentence" (the sentence typed with its capitals, the marks offered as ticks, the right mark after each word as a select; a topic listing PU sorts first); Draft questions with AI offers Punctuate for a topic that lists PU, and shows a draft as its punctuated sentence. **AI drafting** (`api/shared/drafting.py`): the model writes the sentence correctly punctuated (fixed instructions and a three-field output schema); the mark after each word becomes the answer; the child is offered the marks used and one more; refused for a topic without PU (`not_a_topic_type`), and a draft with two marks together, other punctuation or no mark is rejected with its problems. **Word Lab:** `games.WORD_LAB_TYPES` punctuate PUNCTUATE; fix multiple choice, put in order and PUNCTUATE. A PUNCTUATE question is shown in the learning panel inside Word Lab; the count and the finish say sentences for a punctuate deck, questions for a fix deck, words for spell. The development backend serves a punctuate deck of six sentences and a fix deck (three sentences and three grammar questions), for Years 3 to 5. **[ASSUMPTION]** 2-16 words and 2-4 marks; speech marks, apostrophes and capital letters are not marks in v1 (capitals are written in the words); Make it for me still makes spelling decks only for Word Lab (a punctuate or fix deck is added by hand on the Games page); Home's best line for Word Lab stays "Best: N words" whatever the deck |

### Phase MG8 — Keys, accessibility and the playtest

**Goal.** The four games are checked by keys and axe, and played by the children.

| Field | Detail |
|---|---|
| In scope | The Phase 68 journeys for each game (keys only, axe clean, reduced motion); fixes from the playtest |
| Files | `web/player/tests/` (journeys), the four game folders |
| Depends on | MG4–MG7 |
| Owner actions | Playtest with the children; tell me what was hard, slow or confusing |
| Exit criteria | Each game played to the end by keys alone; axe clean; the playtest notes answered |
| As built (2026-12-08) | **Tests only; no game needed a fix.** The journeys are in `web/player/e2e/local/` (the entry's `web/player/tests/` does not exist). Each game's keys-only journey now runs twice, once with reduced motion asked for (`MOTIONS` in `a11y.ts`), and checks the motion is off: the Flashcards and punctuate sparkle not drawn, Alien Match's cards not lifting, Rocket Countdown's rocket not flying and its flame not flickering, Word Lab's aliens still. A Tab walk on each game screen checks every stop shows a focus ring. A new journey plays Word Lab's fix deck (Year 4: three sentences to punctuate and three word questions, mixed). 11 game journeys, 38 axe scans of 20 game screens, **0 findings at any level**. Record: [validation/mg8-games-keyboard.md](validation/mg8-games-keyboard.md). **The playtest** is the owner's: sheet [validation/playtests/MG8.md](validation/playtests/MG8.md) (what to watch per game, Rocket Countdown's countdown first); its findings become fixes, Games page option changes or backlog items |

---

## Stage UX — An intuitive admin and player UI (owner 2026-12-09)

The owner, 2026-12-09: "can we improve the ui and navigabilty for the admin portal then the players portal? i want it
to be very intuitive please scope it out" ([scope](plan/scope-ui-navigation.md),
[ADR-0063](decisions/0063-intuitive-admin-and-player-ui.md), Accepted). Then: "all as recommended, start UX1" (UD1–UD11
confirmed 2026-12-09). Admin first (UX1–UX4), then player (UX5–UX7).
Layout, navigation and words only: no data, API or game-rule changes.

### Phase UX0 — An intuitive admin and player UI: scope and decisions

**Goal.** The owner reads the scope and answers its decisions before any screen changes.

| Field | Detail |
|---|---|
| In scope | [plan/scope-ui-navigation.md](plan/scope-ui-navigation.md) (findings, proposals, decisions UD1–UD11, phases UX1–UX7); [ADR-0063](decisions/0063-intuitive-admin-and-player-ui.md) Proposed |
| Files | `docs/plan/scope-ui-navigation.md`, `docs/decisions/0063-intuitive-admin-and-player-ui.md`, this file |
| Depends on | MG8 |
| Owner actions | Accept or change UD1–UD11 |
| Exit criteria | Every decision answered; ADR-0063 Accepted at the gate |

### Phases UX1–UX7 — Admin first, then player

Each is one gate, built on `family` (UD10), with before-and-after screenshots shown in chat (UD11). The detail and
exit criteria are in [the scope §7](plan/scope-ui-navigation.md#7-phases); no data, API or game-rule change except a
read for the admin Home's counts if UX2 finds one is needed, named at its gate.

| Phase | In scope | Exit criteria |
|---|---|---|
| UX1 | Admin foundations: page header, one button set whose disabled state gives a reason, a plain-words sweep and its test, toasts, the unsaved guard on every form (the sticky sidebar was already there: finding A3 was wrong) | Every admin page has the header; no plan reference in rendered text (test); axe clean |
| UX2 | Admin navigation: Home "What needs you"; 9 links in four groups; Add questions and Characters as tabbed pages; redirects from every old route | Every old link lands on its new page (test); Home's counts match their pages |
| UX3 | Admin workflows: Review and publish with the child's panel, filters and a sticky publish bar; All questions with search and kept filters; the Question bank summary; Versions in plain words; Games as cards | A question of every type shows as the child sees it (test per type) |
| UX4 | The level editor: real tabs, saved state, problems panel, grouped toolbar | Level journeys pass unchanged; axe clean |
| UX5 | Player foundations: the top bar, one centred layout, "For grown-ups" behind a press-and-hold | Top bar by keys from every non-play screen; resets unreachable without the hold (test) |
| UX6 | Player Home and choosers: Continue, the big adventure, challenges and mini games as picture tiles; two new tile SVGs; decks grouped by subject | Every game and map one press from Home; journeys and axe at desktop and phone sizes |
| UX7 | My progress and Settings polish; every journey and axe scan updated; playtest and the owner's admin run-through | The playtest notes answered |

**UX1 as built (2026-12-09).**
- **Page header** (`web/admin/src/ui/PageHeader.tsx`) on all 15 admin pages and the template view: the page's name as its
  one `<h1>` (signed in, the admin had no `<h1>` at all before), one or two sentences on what the page is for, a way back
  where there is one, and the main action on the right (All questions: Write a question, Draft with AI, Review and
  publish; Question bank: Refresh). The map editor gets one too (it had none).
- **Buttons that say why** (`ui/WhyButton.tsx`): about 40 main buttons (Save, Validate, Publish, Approve, Preview, Draw
  it, Make…, Add, Compare, Run checks, Create…) show their reason under them when they are off, linked by
  `aria-describedby`; reasons that sat beside a button as loose text are now this. A button that is only busy for a
  moment gives none. Disabled main buttons are faded, never dashed (the dashed border read as a focus ring).
- **Plain words** (UD1): "question" for "activity" in everything the operator reads, including the two picture kinds
  ("Question picture (one object)", "Question scene (fills the square)"; the labels in `contracts/limits.json`, the IDs
  unchanged). Sidebar labels: All questions, Write a question, Question bank. Plan references removed from the admin and
  from six game-core strings the admin shows (a design rule, a check's text, a curve's name, three data errors).
  `web/admin/src/plainWords.test.ts` reads every admin, game-core and shared source file with the oxc parser (through
  rolldown: TypeScript 7 has no JavaScript API) and fails on a plan reference in any string or JSX text, or on
  "activity" in admin text; the admin journey checks what is on screen, server text included.
- **Toasts** (`ui/toast.tsx`): one message after a save, publish, approve or delete, bottom right, `role="status"`,
  gone after 6 seconds unless pointed at or focused, × to dismiss; it survives a change of page, so a delete that goes
  back to the list still says so (it replaces the one-off flash for deletes and conversions). Errors stay on the page.
  Messages that move the focus on purpose (Speech after a delete, Upload after an add) are unchanged.
- **Leaving with changes not saved** (`ui/unsaved.tsx`): a page link asks "Leave without saving?" (Stay first, focus
  given back) and closing the tab asks, for Games, Versions' testers, Speech's words, the Aliens, Bosses and Astronauts
  editors, a drafted set not saved, a bulk draft or publish run, and an upload not added. The question and map editors
  keep their edits in the tab, as before, so they do not ask. The browser's Back is not asked about.
- **Number boxes** (`ui/NumberInput.tsx`; owner, 2026-12-09: "all the number pickers when deleted go to 0 and i have to
  delete that zero before typing"). The old boxes turned every keystroke into a number and clamped it, so an emptied
  box became 0 or its lowest value at once. Every number box in the map editor (waves, wave sets, map maker,
  preview, curves), the level and wave makers, Games, and the Aliens, Bosses and Astronauts makers now keep what is
  typed while the box has the focus: an allowed number is passed on as it is typed (previews follow), anything else
  waits. Leaving the box brings a number back inside its bounds (a boss group's count back to 1, shields back to 4) or
  puts back the last good one when it was left empty. A click selects what is in the box, so typing replaces it. A
  value changed from elsewhere (a group made a boss) shows at once. A curve's "from" and "to" now bound each other.
  The question editor's number fields did not have the fault (an empty one stays empty until saved) and are unchanged.
- **Tests**: 10 for the new pieces (`ui/ui.test.tsx`), the plain-words test, 59 page tests updated for the words and
  toasts; admin journey: one `<h1>` in the page header and no plan reference on every sidebar page, a question and each
  map editor tab, and a new keyboard journey for the leave dialog (axe clean). Number boxes: 8 tests
  (`ui/NumberInput.test.tsx`) and a journey in Chrome (empty a box, type, Tab, click to select, type over it).

**UX2 as built (2026-12-09).**
- **Home, "What needs you"** (`web/admin/src/home/HomePage.tsx`), the admin's first page (an empty or unknown address
  opens it). Cards with a count and a link to where the work is done: questions to publish (unpublished drafts) →
  Review and publish; pictures to approve → the library showing drafts (`#pictures/library/drafts`); speech to listen
  to → Speech; school years not ready, with Question bank's word for each → Question bank; characters not published,
  per kind, with refused ones → that Characters tab; maps never published → Maps; unpublished Games changes → Games.
  Then "What children have now": the maps on children's Home, the last change made live from Versions, the mini games
  turned on. A card with something waiting has a gold edge. Each card loads on its own; a failed read says so on that
  card only. **No new API route**: every count is a read the admin already had (`home/needs.ts`), and the linked pages
  count with the same functions, so the numbers match (Review and publish now also says how many drafts it leaves out
  for having no question written yet, so its total is Home's).
- **Sidebar**: Home, then 10 links in four groups: Questions (All questions, Add questions, Review and publish, Question
  bank), Pictures and sound (Pictures, Speech), Tower defence (Maps, Characters, Versions), Mini games (Games). 13
  before; the scope said 9, a miscount, corrected there.
- **Tabbed pages** (`ui/TabbedPage.tsx`): Add questions (Write one, Draft with AI) and Characters (Aliens, Bosses,
  Astronauts). Each tab has its own address (`#add-questions/ai`, `#characters/bosses`); the tab's header becomes an
  `<h2>` under the page's `<h1>`. The Pictures tabs use the same tab links.
- **Old addresses**: `#new-activity`, `#draft-questions`, `#aliens`, `#bosses`, `#astronauts` (and `#planets`, as
  before) open their new page and tab, and the address bar is rewritten to the new address without a new history
  entry (`routes.ts` `canonicalHash`, `useRoute.ts`).
- **Not on Home, as the scope listed**: maps with design problems (the checks would run over every map on opening
  Home), and a level's or the games registry's failed publish (the lists the API returns do not carry it). Recorded in
  the scope.
- **Tests**: routes (every old address → its new page and address; every route round-trips), Home's counts against
  Review and publish, the picture library and the listening queue on the same fake API, the counting functions, the
  shell (opens on Home; old Write a question and Bosses links). Admin journey: every sidebar page including Home by
  keyboard, and a new one that opens every old address and every tab (axe clean, one `<h1>`, no plan reference) and
  follows Home's picture card to the drafts.

## Stage WR — Play with a Wii Remote on the television (owner 2026-12-10, family only)

The owner, 2026-12-10: "idea for only the family branch - i would like to be able to connect a wii remote and nunchuk
and play the game through a connected wii remote and through the television (hdmi)"; then the sensor bar, "full
functionality across the web app" and a Settings switch ([scope](plan/scope-wii-remote.md),
[ADR-0064](decisions/0064-wii-remote-and-tv-play.md), Proposed). All in the browser (WebHID in Chrome): no server,
API, data or game-rule change.

### Phase WR0 — Wii Remote: scope, decisions and the hardware check

**Goal.** The owner answers the decisions, and the remote, the Nunchuk and the sensor bar are shown to work with
Chrome on the PC before any app code is written.

| Field | Detail |
|---|---|
| In scope | [plan/scope-wii-remote.md](plan/scope-wii-remote.md) (decisions WD1–WD9, phases WR0–WR3); [ADR-0064](decisions/0064-wii-remote-and-tv-play.md) Proposed; the udev rule in `tools/wii/`; a dev-only test page `web/player/wii-test.html` |
| Files | the scope, the ADR, this file, `tools/wii/`, `web/player/wii-test.html` and its module, `docs/validation/wr0-wii-hardware.md` |
| Depends on | Nothing in the app; the remote and the DolphinBar on hand |
| Owner actions | Answer WD1–WD9; install the udev rule (sudo); connect the remote (in the end: synced to the DolphinBar in mode 4); run the test page with the DolphinBar |
| Exit criteria | Every decision answered; on the PC the remote connects in Chrome and all buttons, the Nunchuk and the camera read; the `hid-wiimote` question and the DolphinBar's pass-through answered; results recorded; ADR-0064 Accepted at the gate |

### Phase WR1 — Wii Remote mode: the switch, TV sizing, the stick and the buttons

**Goal.** A child can play the family edition from the sofa with the remote and Nunchuk, by the highlight and the
buttons (pointing is WR2), and nothing changes with the switch off.

| Field | Detail |
|---|---|
| In scope | Settings' Wii Remote section; TV sizing; connecting, reconnecting and waking the remote through the DolphinBar; the highlight by the stick and the + pad on every player screen; A, B and Home; the battlefield's actions from the buttons; the keys card's remote table; the button map proposed for WD7 ([scope §4](plan/scope-wii-remote.md#4-what-the-child-and-the-grown-up-see)) |
| Files | `web/player/src/wii/` (`controls`, `spatial`, `drive`, `service`, `remoteMode`, `testing`; `remote` wakes), `settings/WiiSettingsPanel.tsx`, `hud/` (battlefield keys, controls, pads, keys card), `global.css`, `battlefield.css`, `copy/en-GB.ts`, `e2e/local/fakeWii.ts` and `remote.spec.ts`; the scope, ADR-0064, `tools/wii/README.md` §5, `docs/validation/wr1-wii-tv.md` |
| Depends on | WR0 approved |
| Owner actions | Play on the television ([README §5](../tools/wii/README.md#5-play-on-the-television-wr1)) and fill [validation/wr1-wii-tv.md](validation/wr1-wii-tv.md); settle the button map (WD7); confirm the ADR-0064 change; dispatch a family release if approved (WD9) |
| Exit criteria | Every keyboard journey has a remote twin that finishes the same (the battlefield's two in WR1; the five mini games' in WR3, flagged at the gate); axe clean with TV sizing; the switch off changes nothing (the existing journeys pass unchanged) |

### Phase WR2 — Wii Remote: pointing

**Goal.** The child points at the screen and presses A, on every screen and on the battlefield's pads, with a
cursor that holds still when the hand does.

| Field | Detail |
|---|---|
| In scope | The camera's spots to a steady cursor (midpoint, roll taken out, one light out of view, One Euro smoothing); where the sensor bar is (Settings); the highlight following the cursor; the pads found by their box; the Comet Burst's ring following the cursor; scrolling at the window's edge; scrolling by holding Z and pushing the stick up or down (owner, 2026-12-11) ([scope §4.2](plan/scope-wii-remote.md#42-pointing-wr2)) |
| Files | `web/player/src/wii/` (`pointer`, `drive`, `controls`, `service`, `remoteMode`, a WR0 recording in `fixtures/`), `settings/WiiSettingsPanel.tsx`, `hud/PadButtons.tsx` (inert while aiming), `game/BattleScene.ts` (the ring follows a move), `global.css`, `shell.css`, `copy/en-GB.ts`, `e2e/local/fakeWii.ts` (a camera) and `pointing.spec.ts`; the scope, `tools/wii/README.md` §5, `docs/validation/wr2-wii-pointing.md` |
| Depends on | WR1 approved |
| Owner actions | Record a still remote on the test page (for the smoothing); point on the laptop and the television and fill [validation/wr2-wii-pointing.md](validation/wr2-wii-pointing.md); say where the bar is; dispatch a family release if approved (WD9) |
| Exit criteria | A pointed press reaches every button and pad in the journeys; the cursor holds still within a small distance when the remote is held still (measured from recorded reports) |

### Phases WR1–WR3

Each is one gate, built on `family`; detail and exit criteria in [the scope §7](plan/scope-wii-remote.md#7-phases).
Order: WR1 started 2026-12-11, before UX3 (owner: "approved, start WR1 now"). WR2 started 2026-12-11 after the WR1 gate, also before UX3 (owner: "start WR2 now").

| Phase | In scope | Exit criteria |
|---|---|---|
| WR1 | The Settings switch, TV sizing, connecting and reconnecting, the highlight by stick and D-pad on every player screen, A, B, Home and the battlefield's actions; the button map settled with the owner | Every keyboard journey has a fake-remote twin that finishes the same; axe clean with TV sizing; switch off changes nothing |
| WR2 | Pointing: the camera's spots to a steady cursor; point and A on every screen and on the battlefield's pads | A pointed press reaches every button and pad in the journeys; the cursor holds still when the remote does (approved 2026-12-11; stillness checked by the owner by eye) |
| WR3 | The mini games' and learning panel's remote details; the disconnect and low-battery signs; a playtest on the television | The playtest notes answered |

WR3 started 2026-12-27 after PG7, then UX3 (owner: "start WR3 and UX3 now"). Its playtest is with the end test on
prod (owner, 2026-12-24: "test all on prod at the end"), so the gate is reviewed then.

WR2 also gained scrolling by holding Z and pushing the stick up or down (owner, 2026-12-11).

## Stage PG — A one- or two-player platform game with the questions woven in (owner 2026-12-11, family only)

The owner, 2026-12-11: "it would be good to have a 1/2 player platform style game like mario with the same questions
interweaved - this will need new backgrounds but can reuse the same aliens, astronauts bossess etc - again only on
this laptop", and "i want to control and move the astronaut and have them jump up and down". An original game in the
platform genre on the games foundation (stage MG): its own astronauts, aliens, bosses, worlds and levels
([scope](plan/scope-platform-game.md); ADR-0065 in PG0). Decisions PD1–PD12 confirmed 2026-12-11 ("all as
recommended, start PG0 after WR2"); PD4 changes WD5 for this game only.

Order: **PG0 follows WR2's gate, before WR3** (owner: "start PG0 after WR2"; PD12 had proposed after WR3). The order
of WR3, UX3 and PG1 onwards is settled at PG0's gate: **PG1 then PG2 next** (owner, 2026-12-12: single player
released first, the art drawn before the game, "Art first, as planned"); where WR3 and UX3 go after them is still open. At
PG2's gate (owner, 2026-12-12) two phases are added, **PG2A** (moves and hearts) and **PG2B** (level pieces), and
**two players (PG4) come before the boss (PG3)**: PG2A, PG2B, PG4, PG3, then PG5 onwards (scope PD13–PD19). At
PG2B's gate (owner, 2026-12-13: "now we need two players and a series of powerups - just like how they work in mario
... but they all need to be space themed") **PG4A** (power-ups) is added after PG4: PG4, PG4A, PG3, then PG5 onwards
(scope §3.6, PD20–PD25). At PG4's gate (owner, 2026-12-13: "i love it all ... i want all the powerups") all
fifteen power-ups are taken, in three phases (scope PD20, PD26): **PG4A** (the blasters), **PG4B** (moving), **PG4C**
(protections), then PG3.

### Phase PG0 — Colony Run: the decisions and the feel check

**Goal.** The astronaut's run and jump feel right to the owner on the television, with one and two players, before
any art is drawn or the game is built.

| Field | Detail |
|---|---|
| In scope | [ADR-0065](decisions/0065-colony-run-platform-game.md) Proposed; the movement as plain functions in tiles and seconds (`web/player/src/games/colony-run/`: the feel's numbers, the level as text, the astronaut's run, jump, grace period, early press, short hop, platforms, falls back to safety and bumps, the aliens' patrol and jump-on, the controls for the keyboard and a remote held sideways or with a Nunchuk); a dev-only feel check `web/player/platform-test.html` (never in the build) with a grey-box level, placeholder astronauts, sliders for the numbers and **Copy the numbers**; a remote lights its player's number |
| Files | `web/player/src/games/colony-run/{feel,level,hero,aliens,input}.ts` and tests; `web/player/src/dev/platformTest.tsx`, `web/player/platform-test.html`; `web/player/src/wii/remote.ts` (the player's light); the scope, ADR-0065, [validation/pg0-feel.md](validation/pg0-feel.md) |
| Depends on | WR2 approved |
| Owner actions | Sync a second remote to the DolphinBar; play the feel check on the television (one and two players, keyboard and remotes), tune the numbers and paste them to Claude; fill [validation/pg0-feel.md](validation/pg0-feel.md) |
| Exit criteria | The owner says the run and jump feel right, and the numbers are kept as the game's starting feel; two remotes read at once, or the answer recorded |

### Phase PG1 — Colony Run: World 1's art

**Goal.** Every picture World 1 needs, drawn in the house style and approved by the owner, before the game is built
in PG2.

| Field | Detail |
|---|---|
| In scope | All six astronauts side-on at suit level 1 (PD5, changed 2026-12-12): run (6 frames), jump, fall and bump, made from each astronaut's idle frame 01 by `tools/art/side_on.py`; the battle idle is the platform idle. World 1, the Moon, by `tools/art/moon_world.py`: three parallax layers that repeat across their width, 11 tiles, the question gate (closed, opening, open), the beacon (off, on), the star crystal and its pop, the airlock (closed, open). Catalogue entries (`atlas-platform`, `atlas-platform-moon`), PNGs rendered into `web/player/public/assets/platform{,-moon}/`; the gallery; review pictures by `tools/art/platform_scene.py`; the aliens' walks checked side-on. Not in scope: the boss arena's edge (PG3), any game code |
| Files | `tools/art/{side_on,moon_world,platform_scene}.py`; `art/svg/astronauts/*-l1-{run-0n,jump,fall,bump}.svg`, `art/svg/worlds/`; `docs/art/asset-catalogue.json`, `docs/art/gallery.html`; `web/player/public/assets/platform/`, `web/player/public/assets/platform-moon/`; `scripts/tests/test_colony_run_art.py`; `art/STYLE.md` (side-on worlds); the scope §2 and §4; [validation/pg1-art.md](validation/pg1-art.md) and `docs/validation/pg1/` |
| Depends on | PG0 approved |
| Owner actions | Look at the review pictures and the gallery and fill [validation/pg1-art.md](validation/pg1-art.md); approve the art or say what to change |
| Exit criteria | The owner approves the gallery |

### Phase PG2 — Colony Run: the game for one player, World 1

**Goal.** A child picks an astronaut and plays World 1's three levels on the television, by remote or keyboard,
answering a question at each gate, and the answers count as any play's do.

| Field | Detail |
|---|---|
| In scope | The registry entry `colony-run` (contracts, `api/shared/games.py`, the admin's Games page): every type the panel draws but typed answers, 12 questions a play, any subject, no options. The start screen: the six astronauts and three levels, the choice remembered on the device. The level format (`# - . S a E G * B`) and its finishability test (`reach.ts`: the real jump's reach, every gate in turn, no gate got past while closed, every beacon and crystal reached, a beacon within 16 columns before every crater). World 1's three levels. The world (`world.ts`: gates, crystals, beacons, falls back to the last beacon, the end) at a fixed 120 steps a second; Phaser draws it (`scene.ts`) with the PG1 art. Gates and crystals ask the next question in the learning panel; the stars are the right answers. Pause (Esc, P, the remote's +); Save and exit. Sounds from the board's set; the question read aloud as in the other games. Reduced motion: still backgrounds and props. Home's card only where Wii Remote mode is on (PD1); My progress. The remote held sideways or with a Nunchuk (`RemoteService.onState`, `setCommandMap`). A test hook (development server only) takes the astronaut to the next gate. Not in scope: the boss (PG3), two players (PG4) |
| Files | `contracts/{limits.json,schemas/games.schema.json}` and the generated files; `api/shared/games.py`, `api/tests/unit/test_colony_run.py`; `web/admin/src/{api.ts,games/gamesForm.ts,testing/fakeApi.ts}`; `web/player/src/games/colony-run/{ColonyRun.tsx,colony-run.css,art.ts,tiles.ts,level.ts,levels.ts,levels/*.json,reach.ts,world.ts,scene.ts}` and tests; `web/player/src/games/{registry.ts,GameRow.tsx,GameScreen.tsx}`; `web/player/src/wii/service.ts`; `web/player/src/copy/en-GB.ts`; `web/player/src/dev/fakePlays.ts`; `web/player/e2e/local/{colony-run.spec.ts,fakeWii.ts}`; the scope §3 and §5; [validation/pg2-game.md](validation/pg2-game.md) |
| Depends on | PG1 approved |
| Owner actions | Dispatch the family release; on the PC by the television, with Wii Remote mode on, play the three levels by remote (and the keyboard if wanted) and fill [validation/pg2-game.md](validation/pg2-game.md); approve, or say what to change |
| Exit criteria | A level played to the end by keyboard and by the fake remote in Playwright; the answers reach `SUM#` (API tests); axe clean. The owner plays it on the television |

### Phase PG2A — Colony Run: moves and hearts

**Goal.** The astronaut sprints, double jumps, spins and zooms down, has three hearts, and meets tougher aliens, as
the owner asked after playing PG2 (scope §3.5, PD13–PD18).

| Field | Detail |
|---|---|
| In scope | Sprint (1.6 times the run), a double jump (2 tiles, once a jump), a spin from shaking the remote or Nunchuk (the accelerometer read from report 0x37; 0.4 s, a 0.6 s rest), a zoom down in the air. 3 hearts in the bar; an alien's bump costs one; none left goes back to the last beacon with 3 hearts, stars and open gates kept; a right answer gives one back. Aliens of 2 and 3 hits (new level characters), their pips; a zoom down hits twice. Gates from the ground to the sky. The remote's rumble (on a hit, a jump onto an alien, a gate opening). The keyboard's keys for each; the fake remote's shake and rumble; World 1's levels given a few tougher aliens. Not in scope: PG2B's level pieces |
| Files | `web/player/src/games/colony-run/{hero,aliens,input,level,world,scene,ColonyRun}.ts(x)`, `colony-run.css`, `levels/moon-{1,2,3}.json` and tests (with the new `moves.test.ts`); `web/player/src/wii/{protocol,remote,service}.ts` and tests; `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/{colony-run.spec.ts,fakeWii.ts}`; the scope §3.1, §3.4, §3.5, §7, §8, §11; ADR-0065 amended; [validation/pg2a-moves.md](validation/pg2a-moves.md) |
| Depends on | PG2 approved |
| Owner actions | Dispatch the family release; on the PC by the television, with Wii Remote mode on, try each move and the hearts and fill [validation/pg2a-moves.md](validation/pg2a-moves.md) (the numbers are assumptions to tune); approve, or say what to change |
| Exit criteria | Each move by keyboard and by the fake remote in Playwright; the levels still finishable with the plain run and jump; a level finished after losing every heart once; axe clean |

### Phase PG2B — Colony Run: level pieces

**Goal.** World 1's levels get bounce pads, low gravity, crumbly floors, moving platforms, combos, oxygen bubbles and
crystals grabbed by pointing (scope §3.5, PD17).

| Field | Detail |
|---|---|
| In scope | Each piece as a level character with its rule in the world and the finishability test; the art each needs, drawn in the house style for the owner's look; World 1's three levels redrawn to use them; stomp combos and oxygen bubbles give a heart back; point to grab with the remote's pointing (WR2) and B |
| Files | `web/player/src/games/colony-run/{level,hero,world,reach,pieces,input,tiles,art,scene,ColonyRun}.ts(x)`, `levels/moon-{1,2,3}.json` and tests (the new `pieces.test.ts`); `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/colony-run.spec.ts`; `tools/art/moon_world.py`, `art/svg/worlds/`, `web/player/public/assets/platform{,-moon}/`, `docs/art/{asset-catalogue.json,gallery.html}`, `scripts/tests/test_colony_run_art.py`; the scope §3.5, §5; [validation/pg2b-pieces.md](validation/pg2b-pieces.md) |
| Depends on | PG2A approved |
| Owner actions | Dispatch the family release; on the PC by the television, play World 1's three levels and fill [validation/pg2b-pieces.md](validation/pg2b-pieces.md), the new pieces' art included; approve, or say what to change |
| Exit criteria | Each piece unit tested; the levels finishable; a crystal grabbed by pointing in Playwright; axe clean |

### Phase PG4 — Colony Run: two players

**Goal.** Two children play a level together on one screen, each with their own remote (or one on the keyboard),
taking turns at the gates; player 2 is a guest with their own school year, whose answers are kept nowhere (scope
§3.3, §6, PD4, PD6).

| Field | Detail |
|---|---|
| In scope | R77's optional `guest: {schoolYear}` (Colony Run only): the guest's questions drawn for their year, kept on the PLAY item as `g-01` …, sent by R77 and R78, never taken by R79 or counted. The start screen before the play (how many, player 2's astronaut and school year). A second remote from the DolphinBar's other slots while two play, lit as player 2; which remote works the page (`setDriver`); each remote's rumble. The world for two: each one's moves, hearts, combo and crystal; gates in turn; crystals by whoever reached them; falls and no hearts back beside the other; one far behind brought up. The shared camera (`camera.ts`). The scene: both astronauts with their numbers, the gates' turn badges. The bar (each one's stars and hearts), the panel saying whose question and ringed in their colour, leave and come back. Player 2's keys (W A S D, Q, E). Not in scope: power-ups (PG4A), the boss (PG3) |
| Files | `contracts/schemas/play-start.schema.json`, `web/game-core/src/rules/contracts.generated.ts`; `api/shared/{plays,games}.py`, `api/shared/selection/by_topic.py`, `api/functions/player_api/handler.py`, `api/tests/unit/test_colony_run.py`; `web/player/src/wii/service.ts` and its tests; `web/player/src/games/{GameScreen.tsx,types.ts,playSession.ts}`; `web/player/src/games/colony-run/{world,scene,camera,input,ColonyRun}.ts(x)`, `colony-run.css` and tests (the new `players.test.ts`, `camera.test.ts`); `web/player/src/dev/fakePlays.ts`; `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/{fakeWii.ts,colony-run.spec.ts}`; the scope §3.3, §3.4, §6; [validation/pg4-two-players.md](validation/pg4-two-players.md) |
| Depends on | PG2B approved |
| Owner actions | Dispatch the family release; sync a second remote to the DolphinBar; on the PC by the television, play World 1 with two players and fill [validation/pg4-two-players.md](validation/pg4-two-players.md), the two-remote check from PG0 included; approve, or say what to change |
| Exit criteria | A two-player level finished in Playwright with two fake remotes; the guest's answers recorded nowhere (API tests); two real remotes read at once through the DolphinBar (the owner); axe clean |

### Phase PG4A — Colony Run: power-ups, the blasters

**Goal.** Power-ups as the genre has them, space themed: supply pods to bump, one power-up held at a time and lost to a
bump before a heart, and six blasters fired with a tap of the sprint button (scope §3.6, PD20–PD26).

| Field | Detail |
|---|---|
| In scope | The rules for every power-up phase: the supply pod (`P`, solid; bumped from below or zoomed onto, it pops a capsule; the level's `pods` list says which), one held at a time, a bump takes it before a heart, lost when the hearts run out, a right answer at a crystal drops one, fire on a tap of sprint, the suit tinted, the bar naming it, each astronaut their own. The six blasters: plasma blaster, frost blaster (the ice block stood on, shattered by a zoom down), bubble blaster, orbit disc, comet lobber, tractor beam (B on an alien the remote points at, or fire on the nearest ahead). Their art by `tools/art/power_ups.py`. World 1's levels given pods. Not in scope: the moving power-ups (PG4B), the protections (PG4C), the boss (PG3) |
| Files | `web/player/src/games/colony-run/{powers,world,aliens,hero,level,levels,scene,art,ColonyRun}.ts(x)`, `colony-run.css` and tests (the new `powers.test.ts`); `levels/moon-{1,2,3}.json`; `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/colony-run.spec.ts`; `tools/art/power_ups.py`, `art/svg/worlds/`, `docs/art/asset-catalogue.json`, `web/player/public/assets/platform/`, `scripts/tests/test_colony_run_art.py`; the scope §3.6; `docs/validation/pg4a-blasters.md` |
| Depends on | PG4 approved |
| Owner actions | Dispatch the family release; on the TV, try each blaster (one and two players) and fill `docs/validation/pg4a-blasters.md`; approve, or say what to change |
| Exit criteria | Each blaster unit tested and used by keyboard and by the fake remote in Playwright; a bump takes the power-up before a heart; the levels finishable without any; axe clean |

### Phase PG4B — Colony Run: power-ups, the moving ones

**Goal.** Six power-ups that change how the astronaut moves, and the level pieces they open up: tunnels into secret
rooms for a shrunk astronaut, and ceiling rails for the gravity boots (scope §3.6).

| Field | Detail |
|---|---|
| In scope | The rocket pack (a shake blasts up, jump held floats down), moon boots (higher jumps, a landing's shockwave), comet dash (a tap of fire dashes through aliens and cracked rocks), shrink ray (half size, through tunnels), mega suit (three times the size for 10 s, through aliens and rocks), gravity boots (a tap of fire turns gravity over, to run along a rail). Each astronaut's own size and gravity (`hero.w`, `hero.h`, `hero.gravity`, its `gear`). The pieces `t` (tunnel), `:` (secret room) and `T` (ceiling rail). A right answer at a crystal drops all twelve power-ups in turn. Their art by `tools/art/power_ups.py`. World 1's levels given a hill with a tunnel and secret room, a rail, and pods holding every power-up. Not in scope: the protections (PG4C), the boss (PG3); no release (PD27) |
| Files | `web/player/src/games/colony-run/{hero,world,powers,aliens,level,levels,scene,art,tiles,camera,ColonyRun}.ts(x)` and tests (the new `movers.test.ts`); `levels/moon-{1,2,3}.json`; `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/colony-run.spec.ts`; `tools/art/power_ups.py`, `art/svg/worlds/`, `docs/art/asset-catalogue.json`, `web/player/public/assets/platform{,-moon}/`, `scripts/tests/test_colony_run_art.py`; the scope §3.6; `docs/validation/pg4b-movers.md` |
| Depends on | PG4A approved (2026-12-24) |
| Owner actions | On the TV, from the development server (no release until after PG4C, PD27), try each moving power-up and the new pieces, and fill `docs/validation/pg4b-movers.md`; approve, or say what to change |
| Exit criteria | Each unit tested and used by keyboard and by the fake remote in Playwright; the levels finishable without any; no secret room reachable at full size; axe clean |

### Phase PG4C — Colony Run: power-ups, the protections

**Goal.** Three protections held on top of a blaster or moving power-up: the star shield, the bubble helmet and the
satellite buddy (scope §3.6). The last of the power-up phases before the release of PG4B and PG4C together (PD27).

| Field | Detail |
|---|---|
| In scope | The star shield (8 s: nothing hurts, aliens touched go home, a faster run, the suit cycling colours), the bubble helmet (takes the next bump, before the power-up and the hearts), the satellite buddy (20 s: zaps an alien within 2.5 tiles once a second); one held at a time beside the power-up, a chip each in the bar; their capsules and the drone's art; pods for them in World 1's levels |
| Files | `web/player/src/games/colony-run/{hero,world,powers,scene,art,ColonyRun}.ts(x)`, `colony-run.css` and tests (the new `protections.test.ts`); `levels/moon-{1,2,3}.json`; `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/colony-run.spec.ts`; `tools/art/power_ups.py`, `art/svg/worlds/{capsule-star,capsule-helmet,capsule-buddy,satellite-buddy-01,satellite-buddy-02}.svg`, the PNGs, the catalogue and gallery; `docs/validation/pg4c-protections.md` |
| Depends on | PG4B approved (2026-12-24) |
| Owner actions | On the TV, from the development server, try each protection and fill `docs/validation/pg4c-protections.md`; approve, or say what to change; then dispatch the one family release for PG4B and PG4C (PD27) |
| Exit criteria | Each unit tested and used by keyboard and by the fake remote in Playwright; the levels still finishable; axe clean |

### Phase PG3 — Colony Run: World 1's boss

**Goal.** Queen Bubbla's arena at the end of World 1: she walks and hops behind her bubble; each question at a shield
crystal weakens it; with it popped, three jumps on her win, and the airlock opens (scope §3.2).

| Field | Detail |
|---|---|
| In scope | The arena (`levels/moon-boss.json`, a fourth choice after World 1's three levels); the boss's rules (`boss.ts`: walking, hopping, the shield, hits, beaten); shield crystals one at a time, in turn, their questions taking turns with two players; the boss's bump as an alien's (the helmet, the power-up, then a heart); the airlock shut until she is beaten; the bar's count of questions and jumps; her walk, wand and bubble (the battlefield's art) |
| Files | `web/player/src/games/colony-run/{boss,level,levels,reach,world,scene,art,ColonyRun}.ts(x)` and tests (the new `boss.test.ts`); `levels/moon-boss.json`; `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/colony-run.spec.ts` |
| Depends on | PG4C approved (2026-12-24) |
| Owner actions | None before the end (PD28): try the boss on prod after the one release |
| Exit criteria | The boss beaten by keyboard and by the fake remote in Playwright; the arena finishable with every shield crystal reachable; axe clean |

### Phases PG6 and PG7 — Colony Run: Worlds 2 and 3

**Goal.** The ice moon and Mars, each with three levels and a boss's arena, built before the children's playtest of
World 1 (PD29, changing PD8), and tested with everything else at the end (PD28). The places and bosses are the
owner's choice (PD30, PD31; scope §3.2).

| Field | Detail |
|---|---|
| In scope | The world choice on the start screen; each world's sky, layers and ground (`tools/art/worlds.py`); slippery ice and icicles (PG6) and lava geysers (PG7) as level pieces; six levels and two arenas; Clank (no hop: a shake, then a charge) and the Great Glorp (hops and charges), each with its own size, pictures and words; each world's pods holding every power-up |
| Files | `tools/art/worlds.py`, `art/svg/worlds/`, `web/player/public/assets/platform-{ice,mars}/`, `docs/art/asset-catalogue.json`; `web/player/src/games/colony-run/{art,boss,hero,level,levels,pieces,scene,tiles,world,ColonyRun}.ts(x)` and tests (the new `worlds.test.ts`); `levels/{ice,mars}-*.json`; `web/player/src/copy/en-GB.ts`; `web/player/e2e/local/colony-run.spec.ts` |
| Depends on | PG3 (2026-12-24); the owner's choices 2026-12-27 |
| Owner actions | None before the end (PD28): try both worlds on prod after the one release |
| Exit criteria | Every new level and arena finishable; an icicle falls on the astronaut (keyboard) and a geyser throws it (fake remote) in Playwright; Clank and the Glorp beaten; axe clean |

| Phase | In scope | Exit criteria |
|---|---|---|
| PG0 | ADR-0065; these entries in detail; a dev-only feel check (`platform-test.html`, never in the build): a grey-box level and a placeholder astronaut that runs and jumps by keyboard and by a remote held sideways; a second remote synced to the DolphinBar and shown on the test page | The owner, on the TV, says the run and jump feel right (the numbers kept); two remotes read at once, or the answer recorded |
| PG1 | World 1's art: all six astronauts side-on at suit level 1 (PD5 changed 2026-12-12; 78 frames), the Moon's parallax layers and tiles, the gate, beacon, crystal and level end; the aliens' walks checked side-on | The owner approves the gallery |
| PG2 | The game for one player, World 1's three levels: the registry entry `colony-run`, the astronaut picked on the start screen (any of the six), the level format and its finishability test, moving, aliens, beacons, gates and crystals with the question panel, plays and the score, Home's card where Wii Remote mode is on, My progress | A level played to the end by keyboard and by the fake remote; the answers reach `SUM#`; axe clean |
| PG2A | Moves and hearts: sprint, double jump, spin by shaking, zoom down, 3 hearts (back to the last beacon when none are left), tougher aliens, gates to the sky, rumble, a heart back for a right answer | Each move by keyboard and by the fake remote; the levels still finishable; a level finished after losing every heart once |
| PG2B | Level pieces: bounce pads, low gravity, crumbly floors and cracked rocks, moving and falling platforms, stomp combos, oxygen bubbles, point to grab; World 1's levels redrawn to use them | Each piece unit tested; the levels finishable; a crystal grabbed by pointing |
| PG3 | World 1's boss | The boss beaten by keyboard and by the fake remote |
| PG4 | Two players: two remotes (or a remote and the keyboard), join and leave, the shared camera, gates in turn, R77's guest questions | A two-player level finished with two fake remotes; the guest's answers recorded nowhere; two real remotes read at once through the DolphinBar (moved from PG0) |
| PG4A | Power-ups, the blasters (scope §3.6): supply pods, holding one and losing it to a bump, a right answer at a crystal drops one; the plasma blaster, frost blaster, bubble blaster, orbit disc, comet lobber and tractor beam; their art; World 1's levels given pods | Each blaster unit tested and used by keyboard and by the fake remote; the levels finishable without any |
| PG4B | Power-ups, moving (scope §3.6): rocket pack, moon boots, comet dash, shrink ray, mega suit, gravity boots; tunnels, secret rooms and ceilings in World 1's levels; their art | Each unit tested and used by keyboard and by the fake remote; the levels finishable without any |
| PG4C | Power-ups, protections (scope §3.6): star shield, bubble helmet, satellite buddy | Each unit tested and used in Playwright |
| PG5 | Playtest of World 1 on the TV with the children | The playtest notes answered |
| PG6 | World 2, the ice moon (PD30): its art, three levels with slippery ice and icicles, and Clank's arena (PD31); the world chosen on the start screen | Played by keyboard and by the fake remote, the icicle and Clank in Playwright; each level finishable |
| PG7 | World 3, Mars (PD30): its art, three levels with lava geysers, and the Great Glorp's arena (PD31) | As PG6, the geyser and the Glorp |
| PG8 | Suit levels 2 and 3 side-on, if the children want them (PD5 changed 2026-12-12) | The gallery approved; each one played |

---

## Gate log

Claude fills "Summary" at each gate; you fill "Approved". The last approved commit is the base for the next gate's
`git diff <sha>..main` ([J §J.4.3](plan/J-execution-backlog.md#j43-how-to-review-a-phase-proposal)).

| Phase | Gate commit | Summary (Claude) | Approved (date, by, notes) |
|---|---|---|---|
| 0 | `43fc22b` (Claude's part; owner actions open) | Plan v0.3 committed (`1812208`), art committed (`bc454c2`). Added CLAUDE.md, docs index, `.nvmrc`/`.python-version`, H.16 ignore lines; artefacts bucket in `infrastructure/bootstrap/artifacts.tf` + output; interim workflow is plan/apply only; ADR template, index, ADR-0001…0010 (Accepted) and ADR-0011 (Proposed). Art phases 64–66 kept in place but reworded (art already drawn; real art used from Phase 14). Owner request: human cast redrawn as white European men. Found: `prod` has no deployment-branch rule (fix first). M0-07 accepted against the adjusted Done when (local 3.12, CI 3.14). Open: owner actions 1–6, ADR-0011 pending list. | 2026-11-15, owner (in chat). Branch rule set to `main`; branch 1b (no `prod-apply`); test bucket 404. Deferred: negative test, smoke re-run, local-writes table confirmation. **Bootstrap apply (artefacts bucket) due before Phase 3.** |
| 1 | `6ea00e4` | npm workspaces `game-core`, `shared`, `player`, `admin` (TS 7.0.2, Vite 8.3.8, React 19.3.1, Phaser 4.2.1, Vitest 5.1.0, oxlint 1.93.0; ADR-0013 Proposed). Player page mounts a Phaser scene (rectangle + Nova), keyboard input off, destroyed in the effect cleanup. `game-core` purity enforced by lint, tsc (no DOM/Node types) and `purity.test.ts`; bad import proven to fail. Push CI `ci.yml` (read-only) green on run 43692712122. Review: 9 findings, all fixed. Carried to Phase 4: unhashed art must not get the immutable cache rule. Owner: run `npm run dev -w @scd/player` and look. | 2026-11-15, owner (in chat). Page seen; global font changed to Unkempt (`eb36d89`); Andika chosen as the reading font for Phase 22. |
| 2 | `ca05483` | Main root structure: H.6 env keys in `prod.tfvars.json` and declared in both roots; `us_east_1` alias; `locals.tf`, `data.tf` (managed CloudFront policies only), `outputs.tf`; `modules/certificate` (both hostnames, DNS validation, 30 min wait, no Route 53); interim job `timeout-minutes: 60`; `docs/runbooks/dns-hand-off.md` with DNS-1…5 results (no CAA, no apex wildcard, no HSTS/cookies, zone in 060421969689). Local read-only plan: 2 to add, 0 change, 0 destroy, no warnings. Review: 7 findings, 5 fixed in the runbook; interim workflow action majors behind H.17 (left until release.yml replaces it). Owner: bootstrap plan+apply, dispatch plan then apply, create the 2 CNAMEs while it waits. Result: CNAMEs created by the owner (CREATE), certificate `14aa0591-…` **ISSUED** 2026-11-15, interim apply run 43695288228 green. Backlog B-1: DNS through Terraform later. | 2026-11-15, owner (in chat). Bootstrap applied: artefacts bucket exists. |
| 3 | `5c89c13` | `static_site` module ×2 (private versioned buckets, OAC-only + TLS-only policy, CloudFront on the issued certificate, one SPA fallback function on the default behaviour, one response headers policy: CSP **report-only**, HSTS 1 y + subdomains, nosniff, DENY, no-referrer; no `custom_error_response`; buckets `prevent_destroy`). Read-only plan: 18 add / 0 change / 0 destroy. `release.yml` plan side: config (main only) → checks → build (**no AWS**: npm runs without credentials) → upload (SHA-256 verified, create-only) → plan (detailed-exitcode, guard report, tarball with `.terraform/` + lock to `plans/<run_id>/`, `plan-info.json` last as completion marker). `plan.yml`, `plan_guard.py`, `scan_dist.py`, SPA function tests (44 pass), actionlint clean. Deviations to note: bucket policy also grants `s3:ListBucket` (same distribution only) so missing files are 404 not 403; build/upload split carries the build as a 1-day GitHub artefact (public content; the plan is never one); concurrency group `terraform-prod` (shared with the interim workflow) instead of W-6's `prod-release`; CSP report-only header sent as a custom header (CloudFront acceptance [UNVERIFIED] until the Phase 4 apply). Owner: dispatch `release.yml`, read the plan. Result: release run 43697548780 green on `101f353`: release `20261115T0905Z-101f353`, plan 18 add / 0 change / 0 delete (exit 2), plan tarball + `plan-info.json` in `plans/43697548780/`, no `eyJ` in the log. | 2026-11-15, owner (in chat). |
| 4 | `a06f432` (Claude's part) | `apply.yml`: config (main only, plan run must be a successful release.yml run on an ancestor of main) → apply (verified tarball: SHA-256 ×2, single S3 version, byte-identical plan-info; `applied/<id>.json` marker then `terraform apply tfplan` only) → publish (hashed bundles immutable, unhashed art `no-cache`, `config.json`, `index.html` last; no `--delete`; invalidate entry points only, fail on a missing ID) → smoke (cloudfront names required; hostnames skipped until DNS is live, then required) → record (`record.json`, `latest.json`, tag; only job with `contents: write`; entry text printed, never pushed). Scripts run from apply's own commit. Interim workflow deleted; workflows are exactly the five. Tests 89 pass, actionlint clean. Owner: release → apply → 4 alias records → release → apply (hostnames green) → stale-plan check. Results: releases `20261115T0936Z-addfb9f` (18 added, hostnames skipped), `20261115T0955Z-0d9918d` (hostnames green; tag 403 because main moved mid-run, fixed `c7ef737`), `20261115T1008Z-12f1f17` (first one-run release with approval, B-3/ADR-0019); all tagged, entries in `docs/releases/`; `latest.json` `hostnamesLive: true`. Open: stale-plan refusal check. | 2026-11-15, owner (in chat: "continue with phase 5"). Stale-plan refusal check deferred by the owner. ADR-0019 Accepted. |
| A (7–9) | `fdfd597` | **Phase 7** API skeleton (4 functions, router denying unknown routes first, allow-list logger, fail-closed sign-up cap, 30-route catalogue, reproducible zips). **Phase 6 slimmed** (ADR-0021: spikes skipped; G-5 invariants in CI/release; spike tooling deleted). **Phase 8** tables (PITR, deletion protection), audio bucket, two Cognito pools per ADR-0012, four functions with E.6.4 roles; Lambda build/upload by hash; post-apply CodeSha256 check; provider bug (rotation grace null) fixed `fa0d263`; operator login by e-mail invitation + test accounts in Terraform (ADR-0022). **Phase 9** HTTP API behind `/api/*` (30 JWT routes from `routes.json`, explicit throttles 20/40, access-log allow-list), 19 alarms + SNS in two regions, G-12/G-13, route sweep smoke, full `config.json`; `routes.json` added to the plan tarball (`fdfd597`). Releases `20261115T1227Z-fa0d263`, `20261115T1311Z-fdfd597`. Owner: admin login CONFIRMED with TOTP (PreferredMfaSetting reads null; MFA is required by the pool), both SNS subscriptions confirmed. Recorded [PROPOSAL]s: duration alarms, DynamoDB throttle metric math, `/api/*` https-only, shared CSP connect-src; throttles above Lambda concurrency 10 (request a quota increase before players). Test-child sign-up on the narrowed client: works (owner, then deleted). Skipped by the owner: alarm e-mail test, signed-in API call (runbook §7). | 2026-11-15, owner (in chat). ADR-0012, 0020, 0021, 0022 Accepted. |
| B (10–14) | `24b7f29` | **10** clock (integer accumulator, 60 steps/s at any frame rate, clamp, MAX 30, pause). **11** op schemas + generated types, one `contracts/limits.json`, op-sequence/answer fixtures, TS reducer + next-phase rule, MC canonicaliser. **12** Python reducer mirror, same fixtures. **13** ruleset r1, luna-1 with the M1 CHALLENGE wave set, `current.json`, bounds file (with per-class targeting), `load_bounds`, G-15, create-only game-data publish. **14** pure deterministic sim, Phaser draws state only, GameBridge, two-wave local run in the real art with a placeholder activity pause, completion and defeat (screenshots checked). Review: 7 findings fixed (fixture pads, endless fixture, bounds targeting, single-sourced limits, HUD speed toggle). Tests: web 324, api+scripts 476. Owner: play locally; release (publishes game data). | 2026-11-15, owner (in chat): "looks great". |
| C (15–19) | `8ec4ef6` | **15** profile routes (GET /api/me, PUT/PATCH profile, GET /api/planets): DOB validated and stored, never returned or logged (leak test over every route and log line); age band from the Europe/London date (tzdata bundled, ~500 KB per zip); limits.json gains nickname, avatars, dob, age bands. **16** POST /api/runs: selection pinned per run, session lease with a monotonic generation (race tests pin each DynamoDB condition); replay of an ended run answers 409 RUN_TERMINAL [PROPOSAL]. **17** POST /api/runs/{runId}/ops (G-5, G-7 on DynamoDB Local in CI); R12 endless still 501. **18** Polly bake-off: 24 items, 68 variants, 136 renders on generative and neural, 0 failures; owner listened on headphones; `tts_phoneme_engine` = generative, generative SSML allow-list gains `phoneme`; 12 sounds publishable, th/ch/ng/a/i and letter S pending (refused by G-14); ADR-0014 Proposed; U-048 closed. **19** speech service: clip key byte-identical to the spike (vectors), cached synthesis to `tts/v1/<key>.mp3`, G-14 in ci.yml and release.yml. Review: 6 findings fixed (generation-pin race tests, R8 terminal replay documented, flat object key in ADR/vectors/spike, D9.1 step 2 forms). Tests: api+scripts+spike 812 passed (12 ddblocal skipped locally, run in CI), web 324; ruff, invariants, terraform fmt/validate, gen-contracts clean; CI green on `e3a4c31`. Owner: approve the gate; R8 409 decision; dispatch release (plan shows Lambda code + `TTS_PHONEME_ENGINE` env change) and approve prod-apply. | 2026-11-15, owner (in chat). ADR-0014 Accepted; R8 terminal replay 409 confirmed. |
| D (20–23) | `88d67ca` | **20** admin-api R17–R27 (speech draft/preview/approve: approve recomputes the clip key and refuses unless that clip exists, G-14 verdict check incl. `phoneme_no_verdict`; activity draft/validate/publish for FIXED MULTIPLE_CHOICE), group check in the function (15 routes × 5 non-operator tokens → 403, no DB call), `scripts/seed_content.py` (dry run default, create-only transaction, "skipped, exists"), seed `phoneme-sh` (owner's chosen clip form) + `ph-0102`; admin web: hand-written PKCE sign-in (ADR-0023), Speech and Activity pages, no Phaser (245 kB). **21** player shell: config.json, managed-login PKCE via Amplify, profile setup, Home, ownerSub check, serial generation-stamped queue, sync chip (SYNCED/PENDING/RETRYING/AUTH_REQUIRED, D7 copy), one page load = one account. **22** learning panel in web/shared (Andika, greyed tries, one reward, resume from the saved slot), audio module with the O-2 Play rule (local bytes play first, request still sent; sha256 before storing; failure is not an attempt; ADR-0015), battlefield wired to the real run, lease and ops. CSP Report-Only gains cognito-idp and the audio bucket origin (CORS already in place). **23 prep** E2E-D Playwright journey (passwords from env only), done-when checklist, P1/browser/latency templates, ADR-0016…0018 drafts, release entries for the four earlier releases. Review: 12 findings fixed (retry keeps runId, DOM presses no longer reach pads, run screen fits 1024×768, Andika in admin preview, single Save and exit, profile form fit and errors). Tests: api+scripts+spike 917 passed (12 ddblocal skipped locally), web 239+89+115+21; ruff, invariants, G-14, terraform fmt/validate, gen-contracts clean. Owner: release; seed dry run then `--apply`; admin approve + publish; play as test-player-1; E2E-D; playtest P1; decisions taken 2026-11-15 (owner, in chat): ADR-0023 (admin re-signs in hourly), profile layout (80 px avatars, Done beside Birthday), error colours (#b3261e / #fde7e4), wave-restart wording: all accepted. Post-gate: speech takes (ADR-0025, `1c8b9c9`), backlog B-5. | 2026-11-15, owner (in chat): slice played end to end, "all worked great". ADR-0015, 0016, 0017, 0018, 0023, 0024, 0025 Accepted. E2E-D and playtest P1 still to run (do not block Gate G). |
| G (35–39) | `7b848d1`..`c7b85ed` | **35** admin shell: hash routes, guard (pool, client, `admin` group; server still enforces), activity list with filters, bank-status placeholder, offline banner. **36** activity lifecycle API: payload and answer checks for all six types and their modes (`api/shared/activity_types.py`), 72 activity pictures from the art catalogue, publish race fixed, retire (R28), withdraw with audit (R29), D-7 rule `typed_word_age5`; R30 still 501. **37–38** panels for PICTURE_SELECT, NUMBER_SELECT, OBJECT_MOVE (share, sort), ARRANGE (letters, sequence, grapheme tiles), TYPED (number, word) and two-step, TS + Python canonicalisers on shared vectors, keyboard and mouse, wired into the run screen; seeded per-run tile order. B-5 fixed: tap-friendly birthday pickers. **39** editor: New activity, every type, picture and speech pickers by name, validate, preview-solve with the real panel, publish checklist. Review: 10 findings fixed (tile shuffle, letters check, withdraw projection, flaky audio test, D-7, picker scroll, drop on zone body, grapheme typing, answer shown after third try, plain labels). Tests: api+scripts+spike 1081 passed (13 ddblocal skipped locally), web 239+365+127+139; ruff, invariants, G-14, fmt, gen-contracts, scan_dist clean. Owner: release; create one activity of each type; decisions: OBJECT_MOVE and two-step second part not shuffled; D-7 as a publish rule; grapheme typing; no ALGORITHM_VERSION bump.  Follow-ups from the owner's review (2026-11-16), ADR-0027: topic registry from C19 (88 topics), topic-first New activity with automatic IDs, reward `BOTH` (either slot; swap step in selection), curriculum and source fields removed, one review tick, thumbnail picture picker, no "+0 space credits" line; apply guard accepts a queued caller run (`c41d3d9`). ADR-0028: in-app Approve is the phoneme verdict (only word-only refused); `seed_content.py --publish`; starter pack of 64 activities, 21 phonics held until their clips are approved. | 2026-11-16, owner (in chat): "approve gate g, fine to all four" (OBJECT_MOVE and two-step second part not shuffled; D-7 as a publish rule; grapheme typing; no ALGORITHM_VERSION bump). Releases on `43b40ad` (failed at the apply guard, nothing applied), `c41d3d9` and `c7b85ed`. ADR-0027, 0028 Accepted. Activity Delete button follows as a small release. |
| H1 (40–42) | `855167b`..`98b6661` | **40** speech: approve sends the played `clipKey` (refused `clip_mismatch`), Approve waits for the clip to end; verdict rule (ADR-0028) at R18/R20/R21; `phoneme_prefix`; New speech = kind + word (auto ID, starting body from the bake-off); list search and filters; `check_speech_defs.py --drafts`. **41** templates: `api/shared/generators/` 17 pure v1 kinds with immutable snapshots; publish checks every instance (5,000 cap, 50,000 enumeration limit, never sampled); instruction clip only; seeded materialisation pinned per slot; pack `resolved` fields so the player is unchanged; 4 kinds deferred. **42** selection: `PLAN_CONFIG` (C24.7) + eligibility (thresholds, topic spread, template totals, full campaign fillable); live `starter_until_eligible`; one counting function for selector and R30; R30 bank status live (READY/STARTER/BLOCKED, what to add), admin Bank status page; admin-api reads released game data (S3 GetObject). Content: 21 held phonics items get 20 speech drafts and return to the pack (85 activities). Review: 12 findings fixed. Tests: api 1101 passed (12 ddblocal skipped locally), scripts 228; web 239+736+128+191; ruff, G-14, gen_topics, sim selftest, terraform fmt/validate. ADR-0030. Owner: release (plan shows admin-api S3 read + env vars, Lambda code, admin site); open Bank status (each age "Starter rules"); try New speech; run the seed `--apply --publish` (21 fail on speech_not_approved), approve the 20 clips, run it again. | 2026-11-16, owner (in chat): "approve gate h1". ADR-0030 Accepted. Released after the flaky clip-player test fix (`98b6661`). Still to do: approve the 20 phonics clips and re-run the seed. |
| P (42a–42b) | `851d8d5`..`f22d99d` | **42a** pictures bucket (explicit-Deny single writers) served at `/pictures/*` on both sites (in-place); upload PNG/JPEG ≤5 MB, browser letterbox to 256×256 PNG, stdlib PNG canonicaliser (strict chunks, bounded inflate, fresh encode); `lib-<32 hex>` IDs; draft → approved with the text-free tick; delete refused while used, S3 delete + invalidation; picker and publish checks include approved library pictures; player loads `/pictures/v1/`. **42b** R38 start → SQS (DLQ, no paid retries) → picture-gen (5th Lambda, `AnthropicBedrock`, `eu.anthropic.claude-opus-5-5`, cached STYLE.md + 4 SVG system prompt, no DynamoDB) → fail-closed SVG sanitiser → `jobs/`; browser renders to PNG; caps 100/day, 150/month; job timeouts; hourly token alarm; Budgets USD 65. Hash-pinned lock for picture-gen (B-4; httpx2/httpcore2 held at 2.16.0). Routes R33–R39. Design: 3 independent designs + judge. Review: 17 findings fixed. Tests: api 1513 passed (12 ddblocal skipped locally), scripts 245, web 239+756+129+275, terraform tests 9, read-only plan 34 add / 5 change / 0 destroy. ADR-0031. Owner: release (plan 34/5/0; both distributions in place); upload and approve a picture; draw a few; see the exit checks in the gate message. **Added before approval (owner, 2026-11-16):** **42c–42d picture kinds** (menu of 9: activity picture, activity scene, avatar, alien, astronaut, decoration, planet, badge, background; per-kind size, SVG cap, output tokens, PNG cap and cap weight in limits.json; activities accept only activity kinds; background 1920×1056 counts as 3 drawings; 780 s job deadline; faster PNG unfilter; admin-api 1769 MB / 20 s; picture-gen 840 s). **Provider switch:** every Anthropic model on Bedrock is refused for this account, so picture-gen calls OpenAI gpt-6.1-sol on the EU endpoint (`store=false`, key in Secrets Manager set by the owner, `picture_provider` switches back); fixes for a Lambda-layout IndexError and the Bedrock agreement (owner write). **Admin restyle** (mission control look, Unkempt headings only, WCAG AA) and provider-neutral wording. Scopes written and accepted: picture kinds and makers, the level and planet designer (ADR-0032, Gate M). Releases: `b7d1d2d`, `edc1be8`, `0bc2c10`, `b75dbc4`; drawing confirmed working by the owner. | 2026-11-16, owner (in chat): "approve gate p". Drawing tested working (OpenAI), admin restyle reviewed. ADR-0029 and ADR-0031 Accepted; the Bedrock agreement and OpenAI key writes approved. Upload/fake-SVG, library picture in an activity and delete not yet re-tested by the owner. |
| I (45–48) | `a8254f9`..`6d8a7b2` | **45** the starter pack (ADR-0028) already covers every type and mode; the keyboard/mouse checklist is [docs/validation/content-c-keyboard-checklist.md](validation/content-c-keyboard-checklist.md) (owner to fill in). **46** 35 maths template rows over the 17 generators (ma-2001..2035), published by the owner. **47** 84 phonics activities (ph-2001..2025, 2101..2128, 2201..2231). **48** 84 spelling activities (sp-2001..2028, 2101..2128, 2201..2228). 25 new speech definitions (21 words, the alien name `jound`, 4 shared instructions). Drafted by parallel agents, reviewed by Claude (answer keys, British spelling, topic types and ages; one distractor swapped). Simulated against the live bank: every age eligible (maths 36/38/36 of 34, phonics 40/45/42 and spelling 38/45/36 of 32, every topic and template rule met). Live 2026-11-16: 232 published, 57 waiting only for the new clips. Seed tests now count waiting activities from the pack. **Owner, 2026-11-16: "keep building": Gate E starts while Gate I waits for the clip approvals and the second seed run.** | 2026-11-16, owner (in chat): "seed done, approve gate I". Verified live (read-only): 289 activities published, 50 clips approved, bank status eligible for ages 5, 6 and 7. Keyboard/mouse checklist still to be filled in by the owner (does not block). |
| E (24–28) | `0f7245e`..`2e07bb3` | **24** ruleset r2 (mechanics 2, ADR-0033): six classes at three levels from the simulator; commands queue and apply at tick boundaries; refunds, deploy caps, unlock waves; 400 seeded sequences never go negative. **25** FRONT/FAST/CROWD/STRONG with integer tie-breaks, Pip's slow (cap 50%), Mira's shield and repair caps, Sol's strongest-wins buff with a loop test; r2 gains the slow block before publication. **26** ruleset r3 (mechanics 3, ADR-0034): ten aliens with traits as data, carriers and splitters on C6.3 timing, soft/hard/descendant caps (240-alien stress wave peaks at exactly 60 and 24); pooled sprites. **27** five bosses with phases as a pure function of health, slows at half strength, boss-wave repair; a Nova-only baseline beats every boss in both models (C17.4). **28** usePower for three meteor powers, charges capped in one place, once per wave and a 3 s lockout; determinism test: the boss-5 wave is identical at 30/60/144 Hz, jitter and 2x (AC-13); purity test forbids clock and randomness sources. Whole-wave TS/Python agreement in every phase; where C and the simulator differ, game-core follows C (ADR-0034 lists four timing details). r2 published 2026-11-17 (unused); r3 unpublished; current.json still r1, so the live game is unchanged. Local: `/play/local?ruleset=r3&roster=all&credits=5000&boss=all&powers=all`. Tests: game-core 239 → 521; api 1889 passed. **Owner decisions:** slow stacking (C's wording kept, simulator to align); ADR-0033/0034 to Accepted. **Not in this gate:** switching current.json to r3 needs a new planet document and meteor slots (Phases 29-30, 50-51), bounds regeneration, and player-api placement checks for level-gated modes (Phase 30).  **Review additions (owner, 2026-11-17):** shop card summary on hover and focus with 1-5 star ratings from the ruleset (`a5d9b28`..`63a18a4`); Sol's boost shown as a glow, a gold link from the applying Sol (game-core `buffSourceAt`) and rising pluses (`c2f2549`, `4d65c60`, `2e07bb3`). | 2026-11-17, owner (in chat): "approve gate E". ADR-0033 and ADR-0034 Accepted. Slow stacking: C's wording stands; the simulator is aligned later. Releasing publishes r3 (frozen); current.json stays r1 until Gates F and J. |
| F (29–34, 43–44) | `f4e85b6`..`23a3432` | **29** DISMISS_SLOT, FINISH_RUN, CHOOSE_ENDLESS in both reducers; R12 endless route (no slot planning until Phase 54); 13 matrix fixtures cover every phase × op cell of F §3.5 (a coverage test per language); Give up / Finish button. **30** plausibility bounds (spine S6) in TS and Python with 25 shared vectors; step (h) refuses CHECKPOINT_OUT_OF_BOUNDS; 2000 random legal waves on the 50 simulator waves never trip a bound (20000 run once); bounds gain targetingFromLevel only where needed (r1 file unchanged); G-3 gate in the release; endless COMPLETE_WAVE fails closed until Phase 54 [ASSUMPTION]. **31** shop, keyboard pads (D5.2 names, arrows), astronaut panel (benefit line, Aim, Send home confirm), powers tray with Comet Burst aiming (pauses, C2.1), the D5.2 key map and Keys card; ≤ 10 React commits a second (Profiler test); fits one window at 1366×768 / 1024×768 (pads ≈ 50 px at 1366×768, below D1's 64 px target: owner to judge). **32** GET /api/runs with an opaque cursor; G9 prune after a run ends (never changes the op result); Saved games screen (known gap: a non-playable game shows no Give up until Phase 71). **33** daily AWS Backup of both tables (7 points, by ARN), backup-job-failed alarm (dimensions [UNVERIFIED]), G-5 backup-selection rule, restore runbook A–D. **34** perf build, frame recorder, wave 37 / stress scenarios; first measurement by the owner (2026-11-17): wave 37 at 2x avg 60 / 1%-low 59.5, stress scene avg 59.9 / 1%-low 53; AC-42 target in [ADR-0035](decisions/0035-ac42-performance-target.md) (Proposed); P2 template. **43** GET /api/me/progress and My progress (counts only). **44** withdrawn slots dismissed with DISMISS_SLOT, VOID audit line, D-9 test. Tests: game-core 521 → 579; player 236 → 268; api full suite green. Released: Phases 29–32 (`134b01a`). **Owner to do:** playtest P2 (Phase 34); the backup checks two days after the release with Phase 33; the Phase 31 mouse-only and keyboard-only play; approve the proposed Local AWS writes row for restores. | 2026-11-17, owner (in chat): "approve gate f" ("I can do it later, I am quite confident in its performance"). ADR-0035 Accepted. The restore writes row approved. Follow-ups, not blocking: playtest P2, the backup checks two days after the release that creates the vault, mouse-only and keyboard-only play. |
| J (50–56) | `6168985`..`9745873` | **50** `luna-1-c2`: the simulator's 50 waves exactly, meteors after 9/19/29/39/49, bosses only on 10–50, every class in unlock order, pads opening as waves clear (game-core `padOpen`); G-15 57 ≤ 100; lowest simulator margin 1.08 (wave 48, competent, 0% learning). **51** the meteor offer (Have a go / No thanks; none after an attempt; "already full" wording at the cap); the server's power rotation now comes from the bounds file. **52** C12 badges, awarded once with if_not_exists on COMPLETE_WAVE, re-earned after a reset; the badge shelf on My progress (names and the code-not-ruleset choice [PROPOSAL]). **53** the three C13 challenges in `luna-1-c2` and their badges; a run setup list on Home when more than one wave set is offered. **54** r4 (mechanics 4): the C11 endless generator, matching every simulator sample; endless bosses with their own health and bounty; endless maxBounty in the bounds file; the server plans 10-interval blocks (never a repeat, maths → phonics → spelling fallback, nothing above 998); the Campaign complete screen (Keep going / Finish). **55** `POST /api/me/resets` (the three types, fenced whole-profile reset) and the Settings screen. **56** `current.json` now names r4 + `luna-1-c2`: new games are the campaign or a quick challenge; P3 template. Decisions in [ADR-0036](decisions/0036-ruleset-r4-campaign-live.md) (Proposed). Tests: game-core 579 → 593; player 268 → 280; api full suite green. **Owner to do:** release and try a campaign (a meteor offer after wave 9 is the gate's deploy check); playtest P3 over several visits; carried over from F: P2, the backup checks, mouse-only and keyboard-only play. | 2026-11-17, owner (in chat): approve Gate J and start Gate M; releases bundled ("lets bundle it and keep going"). ADR-0036 Accepted. Follow-ups, not blocking: try the campaign on production at the next release (a meteor offer after wave 9 is the deploy check), playtest P3, and the F follow-ups. |
| M (LD0–LD13, AM0–AM1) | `4a51685`..`3d7a31e` | **LD0** C17.1 test players on the game's own simulation. **LD1–LD5** the level designer: maps (route, pads, decorations, backdrops), design rules shared by editor and publisher, challenge waves and wave sets, the Test tab's balance checks in Web Workers. **LD6–LD7** the game-data publisher (ADR-0037): publish a level without a release, previews for testers, versions, make live and rollback, wave set states. **LD8** the asset manifest, m1 seeded from the repo art (ADR-0038). **LD9** current.json schema 2, several planets (ADR-0039). **LD10** the Planets page, planet registry and release (ADR-0040). **LD11** routes in any direction: 11 route tiles, pieces and portal/colony/leak placement by direction (Moonbeam pixel-identical), `ANY_DIRECTION_ROUTES` on. **LD12** See it in the game: the real battlefield on the admin site under /preview/, the draft over a BroadcastChannel, watch or play from any wave at 1x/2x/4x, no API call. **LD13** the difficulty curve: toughness, measured margin and length against C8/C17, set health from either curve, endless 51–60. **AM0** the walk animator (owner verdict: good enough with legs and fit). **AM1** the alien maker (ADR-0041): make, draw, walk, publish a plain alien; the publisher writes a ruleset and manifest. Records in docs/validation (ld0, am0, ld11, ld12, ld13). ADR-0037–0041 Proposed. CI green through `3d7a31e` except `861611c` (fixed in `f706cdf`). **Owner to do (one release at the end of the build, owner 2026-11-17):** release (new routes R53–R61, two publisher write grants, two throttles, the admin site gains /preview/ and ~34 MB of battle art; `reseed_current` unticked); review the LD11 route tiles; after the release reload open player tabs before publishing a map that turns left; try a made alien in a previewed challenge (AM1 exit); LD7's end-to-end check. | Pending: the owner reviews and tests at the end of the build (2026-11-17: "keep going and merge all at the end and test"). |
| YG (YG1–YG5) | `309fc4d`..`1f1e568`, YG4 `4235fc0`, YG5 (this commit) | **YG1** (owner 2026-11-28, ADR-0056): a profile's school year picks its questions (band = year + 5: Reception, Year 1, Year 2 keep bands 5–7; Year 3 is 8 ... Year 6 is 11); POST /api/runs takes EASY or HARD, Hard plays the band above, the run pins both; setup asks the school year (no date of birth); Home shows it with Change and asks How hard? at Play; the admin shows bands as school years; an older profile's age 5–7 still works until its year is set. **YG2**: plan C19.11–C19.19, 98 topics for Years 3–5 (maths, grammar and punctuation, spelling; curriculum codes UNVERIFIED until checked); the grammar subject and a band rotation (maths, grammar, spelling from Year 3) through selection, endless mode, the publisher, bank status (seven bands), the admin and My progress. **YG3**: AI drafting in the admin (R63, R64): a job on the picture queue, picture-gen drafts with OpenAI (structured output), every draft checked as the editor checks it; Activities → Draft questions with AI shows each draft with its answer to save as a draft or discard; no new AWS resource, the drawing caps cover drafting. Checks: full API suite, script tests, web typecheck/lint/tests/builds, local keyboard Playwright, CI on family. **For you:** release; set each child's school year (Change on Home); review C19.11–C19.19; draft a few Year 4 questions and publish the good ones. Year 4, and Year 2 on Hard, say "still being made" until YG3–YG4 give them questions. **YG4** (2026-12-05, read-only check of the live bank): Years 3, 4 and 5 are Starter rules, not Blocked (198, 303 and 175 published activities; every threshold met but maths template instances, backlog B-7), so Year 4 and Year 2 on Hard play now; Year 6 and Year 5 on Hard still say "still being made". **For you (YG4):** play as each child (Year 2 Hard, Year 4); open Bank status to see the same. **YG5** (2026-12-06): 30 Year 6 topics (C19.20 maths 21, C19.21 grammar 9; spelling is the shared Years 5–6 list), 216 topics in all; Draft a whole year offers Year 6. **For you (YG5):** release; draft and publish Year 6 questions until Bank status shows Year 6 as Starter (this also opens Year 5 on Hard). | 2026-12-06, owner in chat: "all approved" |
| AB (AB1–AB5) | `225e691`..(this commit) | **AB1** (ADR-0057) up to two abilities for a made alien (armour, bubbles, flying, cluster, healer, releases), checked in Python and TypeScript. **AB2** the Boss picture kind; a later phase is redrawn from the one before (previousJobId and a change note). **AB3** made bosses drawn from their phase walks (`boss-<id>-p<n>-walk`, Wobble's walk as the fallback; `?boss=made` on the local battlefield). **AB4** the boss maker: routes R66–R70 (`BOSS` items), `limits.json` `bossMaker`, the publisher's `publishBoss` (ruleset with `bosses.<id>`, manifest with each phase's walk), and the boss trial (game-core `bossTrial`, run by game-data-check `mode: bossTrial` before publish and by the admin's Check in a Web Worker). Changes from the plan, found by measuring the five bosses: each boss names the boss wave it is for and is tried there; the bar is 1.10 with every class and 0.90 with one removed (the five measure 1.13–2.08 and 0.91 at worst); releases up to 14 in all (the Mothership releases 14). Lambda timeouts: game-data-check 300 → 600 s, game-data-publish 600 → 900 s. Admin Aliens → Bosses: make, phases in words, Check, draw and redraw each phase, publish with three ticks; a TOO_STRONG refusal shows the trial. Checks: full API suite (DynamoDB Local tests in CI), script tests, CI ruff, web lint/typecheck/tests/builds, terraform fmt/validate and the publisher test. **AB5** one click still makes a whole level with what you made: each boss wave gets one of your published bosses made for that wave (else the built-in one) and the map one of your approved backgrounds, unless chosen under Bosses and backdrop; Make it all again keeps the level's bosses and backdrop; Make the waves for me keeps the five unless you pick yours; the Waves tab marks yours; endless keeps the five; a maxed-out boss stays inside the caps. Fixed: the wave maker's default would have let a weak made boss replace King Wobble. **For you:** release (five new routes, the two timeouts); make a boss, Check it, publish it; see a too-strong one refused; then Make it all for me (or again) on a map, see your boss in its wave with See it in the game, publish the map and play the boss wave. | 2026-12-06, owner in chat: "all approved" |
| F (62) | `bd53240` | **62** (ADR-0058: without the offline queue) the API checks `protocolVersion` before the envelope schema: newer is 409 PROTOCOL_UNSUPPORTED, older than current-and-previous is 426 CLIENT_UPGRADE_REQUIRED, nothing read; a batch recorded from release `release-20261205T1609Z-8288736`'s player code (`contracts/fixtures/protocol/v1.json`) is replayed in CI and every op applies; a client test fails if what the player sends changes without a new version; G-8 locks the recordings. A run that needs a newer game than the open page shows Reload, not an error. Also (owner 2026-12-06): the admin's Maps list shows Moonbeam Colony first, read-only (built in, in game-data/; copy it with New map). Checks: API suite, script tests, web lint/typecheck/tests/build. **For you:** release; open the admin's Maps page and see Moonbeam Colony listed; nothing else to see unless a later release changes the protocol. | 2026-12-06, owner in chat: "all approved" |
| G (64) | e61e366 | **64** the art manifest existed (LD8); added content-hashed copies of every picture (797) and `assetUrl`, so the player loads `<name>-<8 hex>` files the release uploads as immutable; plain copies stay for open pages and the admin; a failed picture is logged loudly before its fallback; tests check every manifest frame exists and the IDs are catalogue IDs. Atlases deferred to Phase 67, only if the frame rate needs them (recommended). Also in this push: **YG5** Year 6 topics (`9747ad8`) and **LD24** take a map off Home (`056e026`). Checks: web lint/typecheck/tests/build, API and script tests, terraform validate. **For you:** release (R71 is a new API route); then on the player site, the browser's network panel shows pictures loading as `name-1a2b3c4d.png`; Admin → Maps → Moonbeam Colony → Take off Home…; draft Year 6 questions. | 2026-12-06, owner in chat: "all approved" |
| LD (25) | d6534ec | **LD25** every map editable, no "Moon" in the admin: Make an editable copy of the built-in Moonbeam Colony (its 50 waves, its own map); the Maps page and map maker no longer say "Moon"; the built-in row goes once it is off Home. Checks: web lint/typecheck/tests/build. **For you:** release; Admin → Maps → Turn them into maps… (once); Make an editable copy of Moonbeam Colony, publish it, Put on Home; then Take off Home… on the built-in one. | 2026-12-06, owner in chat: "all approved" |
| AS (AS1) | 07c5789 | **Plan** Stage AS, the astronaut maker (ADR-0059; your seven decisions, 2026-12-06: "go with all your recommendations, start AS1"), before Phase 65. **AS1** a made astronaut's art: the animator's idle loop and action (4 frames each, Nova's numbers), the shop card from the helmet and its locked shape, made in the browser from one drawing per level; the Astronaut kind's drawing rules name the parts that move and how a level is redrawn. Checks: web lint/typecheck/tests/build, picture-gen and admin picture tests. **For you:** nothing yet: you draw your first astronaut when the maker arrives (AS3). | 2026-12-06, owner in chat: "all approved" |
| AS (AS2) | 3876a69 | **AS2** made astronauts in the game: drawn from the manifest (Nova's art until their own frames exist), the twin's sound, cards in the shop and pad panel from the manifest; the test players buy a made astronaut in place of its twin (in turn with it), so a level's balance checks include it; `?astronaut=made` on the local battlefield. Checks: web lint/typecheck/tests/build; the game in Chrome with Gizmo bought and fighting. **For you:** nothing yet (no made astronauts exist until AS3). | 2026-12-06, owner in chat: "all approved" |
| AS (AS3) | 82c1a22 | **AS3** the astronaut maker: bounds read from the live game's six (each stat inside theirs; no level better value for its price than the best of its shape at that level; the six themselves pass); routes R72-R76; the publisher's `publishAstronaut` (a new ruleset with the class, a manifest with its frames and cards); Aliens → Astronauts in the admin (start as a copy of one of the six, each level in words with its value, draw level 1 and the cards, redraw levels 2 and 3, publish with three ticks). Checks: ruff (CI's list), pytest api (2505 passed) and scripts/tests, web lint/typecheck/tests/build, the Lambda build. **For you:** release (new routes R72-R76), then Aliens → Astronauts: make one, draw its three levels, publish it. It reaches a level in AS4. | 2026-12-06, owner in chat: "all approved" |
| AS (AS4) | 56db7d3 | **AS4** made astronauts in levels: at most 6 a level, each with its own first letter, Nova always in the campaign (design rules the publisher's check enforces); the campaign card picks its astronauts, made ones marked "(yours)"; Make it all for me and again put one of yours in place of the built-in one it plays like (or the one you choose), keeping the letters apart; bot-made challenges keep to the level's astronauts. Shop measured: six fit from 1280 px wide; seven never do. Checks: web lint/typecheck/tests/build, game data, asset scan, invariants. **For you:** release (no new routes; the publisher's check bundle changes), then put your astronaut in a level (Wave sets → the campaign's astronauts, or Make it all again), publish it and play it. Decide: the shop is cut off on a 1024×768 tablet even with the six (and overlaps in portrait); fix it as its own phase? | 2026-12-06, owner in chat: "all approved" |
| AS (AS5) | a50f72f | **AS5** the shop on a tablet: the cards follow the shop's width (smaller portrait, cost under the name, no role line under 1100 px; portrait above the words under 820 px), and the spacer no longer takes a card's share. Measured at ten sizes from 700 to 1920 px wide: every card reads in full. A flaky YG3 test timeout lengthened. **Fix (owner report, 2026-12-06):** saving a made astronaut's level was refused ("Not accepted: art[n] (pattern)"): the idle's frames 1 and 3 are the same pose (as Nova's are), so the same picture ID, and the server wanted eight different pictures; a level's frames may now repeat a picture (the two cards must still differ). Checks: web lint/typecheck/tests/build; ruff and pytest api (2505); the shop in Chrome. **For you:** release; look at the shop on your tablet. | 2026-12-06, owner in chat: "all approved" |
| 65 (65a) | b927e1b | **65a** planet, map and colony: Phase 65 split into six gates by D10 group, with the audit's polish list. Pads that would take the chosen card wear the drawn valid-target ring, gently pulsing (it was drawn but never used); a lit lamp blinks; a clicked shop card no longer leaves its summary open over the pads. Art first drawn in Phase 65 stays out of m1 (released, pinned) and is drawn from the repo files. Checks: web lint/typecheck/tests/build; the map in Chrome at 1x and 2x. **For you:** release with AS5; choose a card in a game and see the pads ring. | 2026-12-06, owner in chat: "all approved" |
| 65 (65b) | 46f3322 | **65b** astronauts: the six at every level checked on the pads at 1x and 2x, and the shop cards and locked shapes; animations now follow the game speed (at 2x Nova's action restarted before it ended); a design rule warns about a pad on the top row (its astronaut's head is cut off), and the map maker no longer puts one there. Checks: web lint/typecheck/tests/build; the board in Chrome. **For you:** move Moonbeam's p01 off the top row if you agree; release. | 2026-12-06, owner in chat: "all approved" |
| 65 (65c) | 8052a43 | **65c** class effects: Orion's tracer, Pip's frost puff and level-3 ring, icicles on slowed aliens, Juno's comet and blast rings, Mira's pulse and repair, Sol's beacon; made astronauts look like their twins. Checks: web lint/typecheck/tests/build; a wave in Chrome at 2x. **For you:** release; watch a wave with every class; say if you want the chevron over boosted astronauts instead of the pluses. | 2026-12-06, owner in chat: "approved, keep the pluses" (fx-sol-buffed stays unused) |
| 65 (65d) | b330167 | **65d** aliens: trait icons above every alien with a trait (armour, flying, bubbles, healer, splitter, carrier) and beside each trait's line on the new-alien card, read from the stats so made aliens show theirs; the Bubble Swarm's card picture no longer blurred. Checks: web lint/typecheck/tests/build; a wave of every alien in Chrome at 2x. **For you:** release; watch a wave of mixed aliens. | 2026-12-06, owner in chat: "approved" |
| 65 (65e) | 7bfe108 | **65e** bosses: the five checked in the game (arrival, phase flashes, every phase's look); the two unused pictures are by design (a reference image; "no bubble"). New: a boss bar in the HUD with the boss's name, phase name, health (ticks where it changes) and bubble layers. Also, as you asked: spinners where a wait is long enough to notice (loading screens, the board while its pictures load, starting and saving a game, the sound, the admin's long jobs); none on quick buttons. Checks: web lint/typecheck/tests/build; the bosses and the boot in Chrome. **For you:** release 65b to 65e together; watch a boss wave; open the game on a slow connection. | 2026-12-07, owner in chat: "approved" |
| 65 (65f) | e058c14 | **65f** powers: the Comet Burst aims with its drawn target ring; the meteor offer shows its picture; a used-up power shows its faded icon. Phase 65 is complete: every D10.2 to D10.7 row has its final art in the game. Checks: web lint/typecheck/tests/build; the powers in Chrome at 1x and 2x. **For you:** release 65b to 65f together; decide how the manifest should name the Phase 65 art (recommended: leave it drawn from the repo files). | 2026-12-07, owner in chat: "approved, go with (a)": the Phase 65 art stays drawn from the repo files; the exit criterion is met by the repo art tables |
| Admin sidebar (owner ask, 2026-12-07) | 6a80a43 | **Admin navigation:** "sort out the navigation on the side bar, as it's not very intuitive". Six links reached fourteen pages: New activity, AI drafts and Publish drafts were only buttons on Activities, Bosses and Astronauts small links on Aliens (and lit up "Aliens"), Versions only a link inside a level's Publish tab, and some pages said "Levels" for Maps. Now every page has its own link, in three groups by job (Questions; Sound and pictures; The game), the page shown is the one lit (an activity or map being edited lights its list), the duplicate link rows at the top of Aliens, Bosses, Astronauts and Versions are gone, and "Levels" reads "Maps". On a narrow screen each group is one labelled row. Dev: `/sidebar-preview.html#<page>` (admin dev server, not published). Checks: web lint/typecheck/tests/build; the sidebar in Chrome at 1366×768 and 800 px. **For you:** release with 65b to 65f; open the admin. | 2026-12-07, owner in chat: "approved, start 66b" |
| 66 (66a) | 5b04d54 | **66a** interface art: the learning panel's drawn Play icons, tries stars, tick and tried marks, and the correct sparkle and credits coin (player and admin preview); the Aim icons; deploy-cap tokens and the padlock on shop cards; subject icons on My progress. Checks: web lint/typecheck/tests/build, scan_dist; the panel, the admin preview and the board in Chrome. **For you:** look at a question in a game (stars, tick, sparkle) and the shop's tokens; approve 66a, then 66b (the two silent sounds and the app icons) follows. | 2026-12-07, owner in chat: "approved, start 66b" |
| Admin bosses (owner ask, 2026-12-07) | 4076357 | **Bosses on any wave:** "how do I change which bosses are used on rounds 10 to 50?" The Bosses choices under Make it all for me, Make it all again and Make the waves for me now always show and offer every boss on every boss wave: the wave's usual one, the other four built-in bosses, and each of your published bosses (marked with the wave it was made for, if another). Make it all again keeps a built-in boss you moved (it used to put back the wave's usual one). The Test tab's boss trial still says if a boss is too strong where it is put. **Bug fixed** (owner screenshot): in the Waves tab, changing a group of four aliens to a boss kept the count at 4 ("a wave schedules at most one boss, once"); choosing a boss now makes the group one boss, a boss's count cannot be typed above 1, and only the boss's own group offers bosses, so a second boss cannot be added. Checks: web lint/typecheck/tests/build; the picker in Chrome (admin level preview). **For you:** release with 66a. | 2026-12-07, owner in chat: "approved, start 66b" |
| Test speed (owner ask, 2026-12-07) | 2a57e95 | **Faster tests:** "the tests take ages to run". `npm test` took about 80 s: five packages one after another, and eight long simulation tests (5 to 42 s each) in the game engine. Now all five packages run in one Vitest pool (`web/vitest.config.ts`), and the eight are tagged `slow` (two-minute limit each): `npm test` leaves them out (about 18 s), `npm run test:all` runs everything (about 65 s, was 80) and CI and the release's G-2 step run `test:all`. Nothing is deleted or weakened. Checks: both runs green locally (2,576 + 8 skipped; 2,584); CI. **For you:** nothing to release (tests only). | 2026-12-07, owner in chat: "approved, start 66b" |
| 66 (66b) | e46e488 | **66b** sounds and app icons: a chosen shop card or pad clicks; Sol sounds once a wave, on its first beacon pulse after the chime; every one of the 25 sounds now plays somewhere (tested). A web app manifest gives "Add to Home screen" the game's name and the drawn icons, opening full screen. The font was already done. Checks: web lint/typecheck/test:all/build, bounds, scan_dist, invariants, scripts tests; the sounds (by pitch) and the manifest in Chrome. **For you:** release; on the tablet, choose a card (click), start a wave with a Sol out (Sol's chime once), and try "Add to Home screen", then sign in from the icon; approve 66b, then 66c (docs only) follows. | 2026-12-07, owner in chat: "approved, start 66c" |
| 66 (66c) | 4ab9e13 | **66c** activity pictures and unused art, recorded in `docs/art/not-shown-yet.md`: 9 drawn files with nowhere to show them yet (menu, sound-loading, sync-device, three offline badges, two planets, galaxy backdrop), each with its reason and who decides; age 6–7 nouns are made in the admin's Pictures page; demonstration cards wait for "Show me" (not scheduled). Phase 66 is complete. Also: the Vite warnings in the test and build output are fixed. Checks: web lint/typecheck/test/test:all/build (no warnings), bounds, scan_dist, invariants, scripts tests. **For you:** read the list; say if you want "Show me", a galaxy map or a board menu scheduled; release when ready (66a to 66c ship together). | 2026-12-07, owner in chat: "approved" |
| 68 | 9cdd584 | **68** keyboard and accessibility, started before the 67 gate (owner: "start 68 while i measure"). The local journeys cover the player by keys (profile to a finished game, Saved games, My progress, Settings), a boss wave (boss bar, aiming a Comet Burst, pause) and every admin sidebar page by keys (through a new development page on the fake API); they run in CI from now on. 50 screens scanned by axe: 0 findings at any level. Fixed: dialogs give the focus back to what opened them; Esc closes six more dialogs on their safe choice; the school year dialog starts on the chosen year; sort bins and picture tiles are named by what they show. Keyboard map in `docs/validation/phase-68-keyboard.md`. Checks: web lint/typecheck/test:all/build, the local Playwright suite (6 pass), bounds, scan_dist, invariants, scripts tests. **For you:** read the keyboard map; after the release, try a game with the keyboard only and the dialogs the local run cannot reach (listed on the page); screen-reader listening is yours if wanted. || 2026-12-07, owner in chat: "approved" |
| 69 | `df465f6`..`bccdc62` | **69** the CI role scoped: one inline policy in place of AdministratorAccess, and a permissions boundary that every role the pipeline makes must carry (ADR-0060). Checked read-only before the apply against the role's 90-day CloudTrail history (162 actions: 149 allowed, 13 explained), IAM's simulator (47 cases) and Access Analyzer (0 findings); one gap found and fixed (`iam:CreateServiceLinkedRole` for three services). Owner's bootstrap plan 2 add / 1 destroy, applied 2026-12-07; the live documents match the checked ones. `simulate-principal-policy` on the role: **explicitDeny** for `dynamodb:DeleteTable` on both tables, and on the state bucket's settings and the CI role itself. Release run 47940355859 with the scoped role: plan 0 add, 8 change (the boundary on the 8 roles), 0 destroy; apply, publish, smoke and record succeeded; all 8 roles carry the boundary; no AccessDenied in CloudTrail since the release (545 calls). Not yet seen: a Lambda run under the boundary (no traffic overnight). Evidence: `docs/validation/phase-69-ci-role.md`. Also: a flaky admin keyboard test fixed (`5c09010`) | 2026-12-08, owner in chat: "approved". ADR-0060 Accepted |
| 70 | `c7d6152`..`671f40b` | **70** the restore drill: `scripts/restore_copy.py` (count, compare, copy for procedure A, bump-generations for B.5; dry run unless `--apply`; a generation never lowered) and `scripts/verify_pins.py` (read-only), 17 tests on moto; the drill in restore.md §E. The owner's drill, 2026-12-08: both tables restored from the 02:00 vault points in about 6 minutes; counts explained; the fence rehearsed on the scratch `game` table (5 of 5 raised); 0 of 455 pins unresolved; scratch tables deleted. **Follow-up:** the canary read-back (`test-player-1` had never played): the owner plays as it, then repeats the `game` restore after the next backup | 2026-12-08, owner in chat: "approved with the canary as a follow-up" |

| MG0 | `087e76e` | **MG0** more games, documents and contracts only (no route, handler or screen): ADR-0061 (Proposed; D1–D10 confirmed 2026-12-08); `games.schema.json` (the registry: four game IDs fixed in code, decks by topic and school year, options, approved pictures by kind), `play-start.schema.json` (R77) and `play-answers.schema.json` (R79, up to 20 answers, `finish`), and `limits.json` `games`, all [PROPOSAL] until MG1; 17 tests hold the schemas to the limits and refuse bad registries and answers. Routes R77–R82 reserved in scope §3.8, not in `routes.json` (it must equal what is deployed). **Changed from the scope:** the registry has its own pointer `game-data/games/current.json`, not a `gamesVersion` field in `current.json`: `parse_current` refuses unknown keys in Python and TypeScript, so the field would have broken a rollback to any older release. Scope §3.2 corrected: plays send the questions in the pack's allow-listed form so the browser can judge first. Phase entries MG0–MG8 after Phase 74 (D1). Also recorded: Phase 71's rehearsal deferred by the owner. Checks: invariants, 2,539 API unit, 270 scripts, web 2,590, gen-contracts `--check` || 2026-12-08, owner in chat: "approved, start MG1 now" (so D1 changed: MG1 before the freeze) |
| MG1 | `f549bd1`, `0c600fe` | **MG1** plays, the record outside a run: R77 start (the deck from the registry, questions chosen by topic for the child's school year, seeded, planned as a run's; the session claimed in one transaction with the PLAY item), R78 read, R79 answers (up to 20, judged as ops judge; a retried batch is ALREADY_APPLIED; `finish` closes the play and adds to `SUM#`, GAME and CARD in one transaction). R15 speaks a play's item; resets wipe PLAY, GAME and CARD; `verify_pins.py` counts plays in progress. Flashcard boxes: right first try moves a card up, anything else to box 1. `0c600fe` added the `content_table` fixture the four DynamoDB Local tests needed (CI run 48050536341 failed at their setup; 48051585683 green). Checks: 2,580 API unit, 270 scripts, web, invariants, Terraform test; CI green || 2026-12-08, owner in chat: "approved, start MG2" |
| MG2 | `412310a`, `a1bce1e` | **MG2** the game registry: the publisher's `publishGames` (freeze switch; the draft at its revision; the draft's checks, its pictures, and every deck of a game that is on able to start a play in each of its years; then `games/g<n>.json` create-only and `games/current.json` with If-Match; `current.json` untouched; `GAMES/V#<v>` keeps each version's pictures from the library's delete). The publisher may write `game-data/games/*`; G-8 keeps that folder out of the repository. admin-api R80–R82 (82 routes; `bodyMaxBytes.adminGames` 256 KiB). Admin "Games": per game Make it for me, on or off, options, decks with the bank's counts per year, pictures by kind, a placeholder preview, Save draft and Publish. **Bank depth counted** on the live bank (scope §7 now [VERIFIED]): one deck per topic left Years 3–5 almost empty, so Make it for me adds a mixed deck per subject and year. `a1bce1e` fixed a lint finding CI's newer ruff raised (run 48054951103 failed at ruff; 48055539171 green). Checks: 2,626 API unit, 273 scripts, web, Terraform test 11, invariants, the admin axe journey; CI green || 2026-12-08, owner in chat: "approved, start MG3" (so the mixed decks, subjects per game and picture kinds per game are accepted) |
| MG3 | `13b0949`, `a77f88d` | **MG3** Home's game row (games that are on with a deck for the child's school year; Play, or a deck chooser; the best from R2 `games`), My progress per game, and Mission Flashcards (`/game/:gameId/:deckId`: a missed card says it will come back later and goes to the back of the deck; the finish shows the three boxes; due and new cards are drawn first; box rules from one shared fixture in Python and TypeScript). `a77f88d` the admin's "not used in the game yet" label only on picture kinds not used anywhere yet (avatar, planet, badge, route tile). Assumptions accepted with the gate: games at the child's own year, Save and exit finishes the deck, an unfinished play stays open with no resume. Checks: 2,639 API unit, 273 scripts, 2,628 web, the games and keyboard journeys with axe; CI 48062106393 (MG3's own run) cancelled at the api job by the next push, 48062985621 on `a77f88d` (both commits) green || 2026-12-08, owner in chat: "approved, start MG4" |
| MG4 | `df97e50`, `976520a` | **MG4** Alien Match: 6 or 8 pairs of a question and its answer card, only questions whose answer fits a card (one step, a prompt of at most 60 characters, an answer of at most 12 with no spaces, no two pairs with the same answer); a made pair is sent to R79 as the first accepted answer and counts in `SUM#`, a wrong turn-over is never sent (D8); deck depth counted in card pairs (`CARD_PAIR`) in R80, Make it for me, the Games page and the publisher. The `card` picture kind (256×256, `kinds/card.md`, a hand-drawn example card back). The grid by keys (one tab stop), the approved card back or a built-in one, "Best: N pairs" on Home. Fixed an MG3 bug: the shell's new sign-in function on every render restarted a game's play. `976520a` stopped the test loops at the finish (the deal order follows the playId: failed 2 runs in 12 before, 12 in 12 after). Assumptions accepted with the gate: the 60- and 12-character limits, a template's first instance standing for all, multiple-choice questions shown without their options, four across, a miss up until the next card and silent, tries not stored. Checks: 2,654 API unit, 273 scripts, 2,641 web, the Alien Match, games and keyboard journeys with axe; CI 48081032386 failed at that test (web), 48082189708 on `976520a` green || 2026-12-08, owner in chat: "approved, start MG5" |
| MG5 | `e2034b6` | **MG5** Rocket Countdown: the play pins its countdown at the start by the child's school year (Reception to Year 2 `youngCountdownSeconds`, 90 by default; Year 3 to Year 5 `countdownSeconds`, 60), R77–R79 answer with it; a start screen, then the questions in the shared learning panel beside a sky with the rocket and a fuel gauge; a right answer adds fuel and brings the next question at once, a wrong one is tried again (three tries); at zero, or when the questions run out, the rocket always launches, higher with more fuel; heights are places (just off the launch pad to the stars) drawn in the sky where the rocket reaches them; Home's best says the place. The `rocket` picture kind (256×256, as the other object kinds; a tall kind would have needed the admin's previews and uploads changed), `kinds/rocket.md` and a hand-drawn example rocket. Assumptions accepted with the gate: Reception gets the young countdown (D4 named Years 1–2), the places and their fuel, no Skip, three tries, no pause when the tab is hidden, a launch when the questions run out, a square rocket. Checks: 2,662 API unit, integration (the known moto-only `test_ddblocal_levels` apart), 273 scripts, 2,651 web, all 9 Playwright journeys with axe; CI 48106395627 green || 2026-12-08, owner in chat: "approved, start MG6" |
| MG6 | `5016ce3` | **MG6** Word Lab, spell it: an ARRANGE LETTERS question played by catching letter aliens (each tile drawn by code on the game's approved aliens, else a built-in one; floating in place, still under reduced motion); the word checked when its spaces are full and sent as its ARRANGE LETTERS answer, so the existing spelling questions work unchanged (D6); a miss frees the letters (three tries), then the word is shown; keys: one tab stop with the arrow keys and Enter, a letter key for a one-letter tile, Backspace to let go; any other question of a Word Lab deck in the learning panel (so `fix` decks play already). No server change. The three games' panel wrappers became one (`games/ItemPanel.tsx`). Assumptions accepted with the gate: aliens float in place, no Check button, a sound tile caught by its button only, the word's sound played when it opens, `punctuate` decks wait for MG7. Checks: 2,662 API unit, 273 scripts, 2,661 web, all 10 Playwright journeys with axe; CI 48176208601 green || 2026-12-08, owner in chat: "approved, start MG7" |
| MG7 | `017814e` | **MG7** Word Lab, punctuate it and fix it: PUNCTUATE, a seventh interaction type (a sentence's words, a gap after each word that does not end in a fixed mark, 2-4 marks offered by name; the answer `n=mark` in sentence order, `"3=comma;6=stop"`), in both checkers with shared fixtures both suites run (12 canonical vectors, 14 answers judged the same), the learning panel (tap a gap then a mark, or type . , ? !), C19's type code PU on three grammar topics, the admin editor, and AI drafting (the model writes the punctuated sentence; only for PU topics). Word Lab: punctuate decks draw PUNCTUATE, fix decks multiple choice, put in order and PUNCTUATE; counted as sentences or questions. Assumptions accepted with the gate: 2-16 words and 2-4 marks; no speech marks, apostrophes or capitals as marks in v1; Make it for me still makes spelling decks only for Word Lab; Home's best stays "Best: N words". Checks: 2,701 API unit, 273 scripts, 2,712 web, all 11 Playwright journeys with axe; CI 48188800544 green || 2026-12-08, owner in chat: "approved, start MG8" |
| MG8 | `6cdb5f7` | **MG8** the four games by keys, axe and reduced motion; no game needed a fix. Each game's keys-only journey runs twice, once with reduced motion asked for, and checks its motion is off (the sparkle, Alien Match's lifting cards, the rocket's flight and flame, Word Lab's floating aliens); a Tab walk on each game screen; a new journey for Word Lab's fix deck. 11 game journeys (17 local journeys in all), 38 axe scans of 20 game screens, 0 findings at any level ([validation/mg8-games-keyboard.md](validation/mg8-games-keyboard.md)). Journeys in `web/player/e2e/local/`, not the entry's `web/player/tests/`. The playtest sheet [validation/playtests/MG8.md](validation/playtests/MG8.md) is the owner's; its notes are still to come. ADR-0061 Accepted with this gate. CI 48191275336 green || 2026-12-09, owner in chat: "approved, I'll send the playtest notes later". **Open:** the playtest notes (exit criterion "the playtest notes answered") |
| UX0 | `b9f8bf6` | **UX0** scope for an intuitive admin and player UI: findings from every admin and player screen, proposals, decisions UD1–UD11, phases UX1–UX7, ADR-0063 ([plan/scope-ui-navigation.md](plan/scope-ui-navigation.md)). Documents only. CI 48294162851 green | 2026-12-09, owner in chat: "all as recommended, start UX1". ADR-0063 Accepted |
| UX1 | `cbd9e84`, `be08c70` | **UX1** admin foundations: a page header (the page's one `<h1>`, what it is for, a way back, its main action) on all 15 pages and the map editor; about 40 main buttons say why they are off; disabled main buttons fade (no dashed border); "question" for "activity" in admin text and the two picture kind labels; plan references removed from the admin and six game-core strings, held by `plainWords.test.ts` (admin, game-core and shared sources) and the admin journey (on screen); toasts after save, publish, approve and delete; "Leave without saving?" before a link or tab close loses changes on the forms that do not keep them. Finding A3 (the sidebar) was wrong and is corrected in the scope. 2,728 web tests, 18 local journeys (admin: one `<h1>`, no plan reference, axe clean on every page, a new leave-dialog journey), builds clean. No data or API change; the two picture labels are in `contracts/limits.json`. Admin-only screens, so a release is optional. CI 48298259168 green. Then `be08c70`, the owner's number-box report (an emptied box became 0): every admin number box keeps what is typed while focused, a click selects its contents, and leaving it settles inside its bounds or puts back the last good number; 8 unit tests and a Chrome journey; 2,736 web tests, 19 local journeys. CI 48307569734 green | 2026-12-09, owner: "approved, start UX2" |
| UX2 | `d0d9b24` | **UX2** admin navigation: Home "What needs you" is the first page (cards counting unpublished drafts, pictures to approve, speech to listen to, school years not ready, characters and maps not published, unpublished Games changes, each linking to where the work is done; then the maps on children's Home, the last change made live and the games turned on); the sidebar is Home and 10 links in four groups (13 before; the scope's "9" was a miscount, corrected); Add questions (Write one, Draft with AI) and Characters (Aliens, Bosses, Astronauts) are tabbed pages; every old address opens its new page and tab and the address bar is rewritten. **No new API route**: every count is a read the admin already had, shared with the linked pages, and tests compare Home's counts with Review and publish, the picture library and the listening queue. Not on Home: maps with design problems and failed level or games publishes (recorded in the scope). 2,764 web tests, 20 local journeys (a new one through every old address and tab, axe clean), builds clean. Admin only, so a release is optional. CI 48317407300 green | |
| WR0 | `ef15148`, `ad386d9`, `5f17fec`, `9529e68` | **WR0** scope for playing the family edition with a Wii Remote, Nunchuk and sensor bar on the television: all in the browser (WebHID in Chrome on the Linux Mint PC), no server, API, data or game-rule change; read-only checks of the PC (driver, Bluetooth, BlueZ 5.72, Chrome 157 present; `/dev/hidraw*` root-only); decisions WD1-WD9, phases WR0-WR3, ADR-0064 ([plan/scope-wii-remote.md](plan/scope-wii-remote.md)). CI 48518545206 green. Then `ad386d9`: the remote's reports as plain functions after WiiBrew and `WiiRemote` (opens over WebHID, sets up the camera and Nunchuk, report 0x37, re-asks after a status report, keeps 300 raw reports) in `web/player/src/wii/`, 17 unit tests with a fake remote; `/wii-test.html` on the dev server only (not in the build; leak grep clean), checked in Chrome with a fake remote; the udev rule and the owner's steps in `tools/wii/`; the results sheet [validation/wr0-wii-hardware.md](validation/wr0-wii-hardware.md). 2,781 web tests, 20 local journeys, builds clean. CI 48522487932 green. Then `5f17fec` and `9529e68`, the owner's run on 2026-12-11 ([results](validation/wr0-wii-hardware.md)): the remote connects in Chrome and every button, the Nunchuk and the camera read; `hid-wiimote` needs no blacklist; **the DolphinBar's pass-through (mode 4) works on Linux** and is the set-up, because the bar's lights stay on only with a remote synced to it (still on after 5 minutes); Bluetooth to the PC is the fallback and needs `ClassicBondedOnly=false`, which can now be put back. Camera sensitivity 1 the default; the pointer (`pointer.ts`, mirrored across only) follows the hand (owner: "all good"); camera writes pause and retry; four recorded reports as unit tests. Not tried: Nunchuk replug and sleep/reconnect (rows 7 and 9), proposed for WR1. 2,791 web tests, 20 local journeys, builds clean, leak grep clean. CI 48773489188 green. **WD6 changed** (was "the DolphinBar is a light; its pass-through mode is only tried") | WD1-WD9 confirmed 2026-12-10, owner in chat: "all as recommended, build the test page now". **Approved 2026-12-11** with WD6's change (owner: "approved, start WR1 now"); ADR-0064 Accepted |
| WR1 | `60d4ca0`, `92b642b`, `f21cf16` | **WR1** Wii Remote mode in the player: a Settings section with one switch (remembered on this computer) that turns on TV sizing (every screen but the battlefield a quarter bigger, the battlefield's shop words bigger, a thick highlight ring) and reads the remote over WebHID through the DolphinBar; Chrome remembers the device, so the game finds it by itself; sleep noticed when the reports stop, and the remote asked every second until it answers. The stick and the + pad move the highlight on every player screen (the key goes first to what has the highlight, else the nearest button that way; answer choices by position); A presses, B goes back; Z, C, 1, 2, +, − and Home are the battlefield's actions, the map proposed for WD7 and shown on the keys card ([scope §4, §4.1](plan/scope-wii-remote.md#4-what-the-child-and-the-grown-up-see)). Pad fixes for the keyboard too: an arrow at the pads' edge no longer swallowed, the pad ring drawn on the pad, a chosen pad's press reads the live selection. A fake remote in Playwright: the two battlefield journeys' twins and the switch on/off, axe with TV sizing; the five mini games' twins move to WR3. Profile setup still needs a keyboard (typing the name). **ADR-0064's wording changed** (was "the remote does not fake key presses"; it now sends the key to the app's handlers and does the browser's part itself). 2,833 web tests, 23 local journeys, builds clean, leak grep clean. CI 48810429454 and 48812599401 red (the fake remote pressed before the app had set it up; its route search too slow for CI), fixed in the test only; CI 48817667034 green. The owner's TV run: [validation/wr1-wii-tv.md](validation/wr1-wii-tv.md) | **Approved 2026-12-11** with the button map as built (WD7) and ADR-0064's change (owner: "approved, I'll test it on the TV tonight"); the TV run follows |
| WR2 | `9575483`, `3efa9d3` | **WR2** pointing with the Wii Remote ([scope §4.2](plan/scope-wii-remote.md#42-pointing-wr2)): the camera's two lights to a cursor (their midpoint; the remote's roll taken out; one light out of view placed from the last pair; the whole screen mapped onto 600 camera pixels across, an **[ASSUMPTION]** to tune on the TV), smoothed by a One Euro filter that keeps up with the WR0 recording (half the time within 20 pixels, nine-tenths within 80 at 1920×1080). A large yellow ring drawn over everything, gone a quarter of a second after the remote points away. Pointing moves the highlight (only when the cursor goes onto a different control), so A presses what the ring is on; the battlefield's pads found by their box; over the board the cursor moves as a mouse (Phaser takes the page's mouse moves). Settings asks where the sensor bar is (below unless chosen). Scrolling by holding the ring at the top or bottom edge, and (`3efa9d3`, owner's ask) by holding Z and pushing the stick up or down, up to 1,500 pixels a second **[ASSUMPTION]**, the highlight kept in sight. **Changes for the mouse and keyboard too:** while a Comet Burst is aimed the ring follows the mouse, and the pads are inert (Tab no longer reaches them while aiming). **A second Settings choice** (the bar's place) beside WD3's one switch. Two pointing journeys in Playwright (every control on Home, How hard?, the battlefield, the panel and Settings by pointing; a game placed, started and answered; a Comet Burst aimed; Z scrolling on Settings). 2,861 web tests, 25 local journeys, builds clean, leak grep clean. CI 48838036910 and 48858025090 green. The owner on the laptop, after a release: "it works great"; the bar is below the screen on the laptop and at the TV ([validation/wr2-wii-pointing.md](validation/wr2-wii-pointing.md)). The cursor's stillness was checked by the owner by eye rather than measured from recordings ("it does hold still when the remote is held still"); the remote journeys meet the other criterion | **Approved 2026-12-11** with the mouse and keyboard changes, the bar setting and the two assumptions (owner: "approved, start PG0 now - … it does hold still when the remote is held still"); no still recordings taken |
| PG0 | `a279b36`, `32b1d46`, `76f089f`, `0fc889d` | **PG0** Colony Run, a one- or two-player platform game ([scope](plan/scope-platform-game.md); decisions PD1-PD12 confirmed 2026-12-11, PD12 changed to "PG0 after WR2"; PD4 changes WD5 for this game only; [ADR-0065](decisions/0065-colony-run-platform-game.md) Proposed). The movement as plain functions in tiles and seconds (`web/player/src/games/colony-run/`): the feel's numbers, the level as text, run and stop, a held jump and a tapped hop, a grace period after an edge, an early press, platforms jumped up through, falls back to the last safe place, bumps, the aliens' patrol and jump-on, the keyboard for two players and a remote held sideways or with a Nunchuk; 21 unit tests. Phaser draws only (not its Arcade Physics, so the same rules can check levels in PG2). A dev-only feel check, `/platform-test.html` (not in the build; leak grep clean): a grey-box level, placeholder astronauts, sliders and **Copy the numbers**; 60 frames a second at 1920×1080 in headless Chrome. A remote lights its player's number. 2,882 web tests, 25 local journeys, builds clean. CI 48870194285 red (the boss remote journey: the wave ended before the remote reached Frost Pulse), fixed in the test only (Frost Pulse first, the powers' lockout waited out); CI 48873708768 green. The owner's feel check on 2026-12-11 ([validation/pg0-feel.md](validation/pg0-feel.md)): the first guess kept unchanged (owner: "felt great"), 61 frames a second in a 2880×1558 window; on 2026-12-12 played with one remote, the numbers unchanged (owner: "it worked"), 60 frames a second. Two remotes at once not tried; moved to PG4 | **Approved 2026-12-12** with the numbers kept and the two-remote check moved to PG4 (owner's answers: "Approve now", "Art first, as planned"); PG1 then PG2 next; ADR-0065 Accepted |
| PG1 | `19e41d4`, `f39ce77` | **PG1** World 1's art for Colony Run ([scope §4](plan/scope-platform-game.md#4-the-art)). All six astronauts at suit level 1 (PD5, changed 2026-12-12) get run (6 frames), jump, fall and bump, 54 frames made by `tools/art/side_on.py` from each one's idle frame 01, so they look as in the battle game; the battle idle is the platform idle (so 54 new frames, not 78). World 1, the Moon, by `tools/art/moon_world.py`: three parallax layers repeating across their width (sky with a home planet, ridges with the far-off colony, near dust and rocks), 11 tiles (the ground with two variants of its top and inside, its ends and crater walls, and a metal walkway told apart from the ground), the question gate (closed, opening, open; four tiles tall, higher than a jump), the beacon (off, on), the star crystal and its pop, the airlock (closed, open). 47 catalogue entries, PNGs in `web/player/public/assets/platform{,-moon}/`, the gallery; review pictures by `tools/art/platform_scene.py` ([validation/pg1-art.md](validation/pg1-art.md)). **The aliens' walks read side-on** beside the astronauts, so none is redrawn. `STYLE.md` notes side-on worlds. Not in PG1: the boss arena's edge (PG3). Script tests 275 (a new one keeps the SVGs equal to the scripts' output and every entry rendered), asset tests 172, builds clean, scan_dist clean; in the full local web run three game-core simulation tests timed out under load and pass alone. CI 49020393087 green | **Approved 2026-12-12**, the art as drawn (owner: "i love the art keep going"); PG2 next |
| PG2 | `c1753a9`, `e795637`, `707829a` | **PG2** Colony Run for one player, World 1 ([scope §3, §5, §8](plan/scope-platform-game.md#8-phases-stage-pg)). The registry entry `colony-run` (every type the panel draws but typed answers, 12 a play, any subject, no options; contracts, `api/shared/games.py`, the admin's Games page). The start screen: any of the six astronauts and any of the three levels ("Out of the airlock", "Walkway hop", "The long ridge"; 4, 5 and 6 gates, 2 crystals each), remembered on the device. Levels as rows of characters, each checked by `reach.ts`, which runs the real movement (every gate in turn, none got past while closed, beacons and crystals reached, a beacon within 16 columns before each crater). The world at 120 steps a second; Phaser (loaded only when a level starts) draws it with the PG1 art. Gates and crystals ask in the learning panel; a gate opens once its question ends, right or not; **the stars are the right answers** (the server's count, the game's best; no new field). Pause (Esc, P, +), sounds, reduced motion (still backgrounds and props). Home's card only where Wii Remote mode is on (PD1); My progress "Best: n stars". The remote held sideways or with a Nunchuk (`RemoteService.onState`, `setCommandMap`). API 2,704 tests (Colony Run's 3: no typed answers, 12 drawn, answers in `SUM#`); 2,976 web tests; 28 local journeys (3 new: a level to the airlock by keyboard with and without reduced motion, and by a fake remote with a Nunchuk; axe clean); builds clean, scan_dist clean, the test hook not in the build. CI 49034971059 red (the journeys ran for a set time, and CI's slow browsers covered 2 tiles, not 3), fixed in the tests only (run until 3 tiles; checked with the CPU slowed 8 times); CI 49038020017 green. To play: release, then add Colony Run with a deck on the admin's Games page ([validation/pg2-game.md](validation/pg2-game.md)) | **Approved 2026-12-12** after playing it (owner: "okay i love it", then "yeah all approved"); next, new moves and health, then two players (owner's asks, 2026-12-12) |
| PG2A | `a71f9af`, `d865bb1`, `0735f7a` | **PG2A** Colony Run's moves and hearts, the owner's asks after playing PG2 ([scope §3.5](plan/scope-platform-game.md#35-more-moves-hearts-and-level-pieces-pg2a-pg2b), PD13–PD19; ADR-0065 amended; PG4 now before PG3). Sprint (1.6 times the run; Shift, 1, or the Nunchuk's C), a double jump (2 tiles, once a jump; only clear of the ground, so PG0's early press still works), a spin (0.4 s, 0.6 s rest; X or a shake of the remote or Nunchuk past 2.2 g), a zoom down in the air (a short stop, then straight down; ↓, the pad's down held sideways, or Z; two hits on landing). 3 hearts in the bar: a bump costs one, none left goes back to the last beacon with 3 (stars and open gates kept), a right answer gives one back. Aliens of 2 and 3 hits (level characters `2`, `3`; pips, a hurt flash), a few in each World 1 level. Closed gates' force fields go up to the sky. The Wii driver reads the remote's and Nunchuk's accelerometers (report 0x37) and rumbles (report 0x10); a buzz on a hit, a stomp, a gate opening. All numbers [ASSUMPTION] to tune on the TV. 3,001 web tests (13 new in `moves.test.ts`); 30 local journeys (2 new: every move by keyboard, and by a fake remote with a Nunchuk that shakes and counts rumbles; a level finished after losing every heart), also run with the CPU slowed 8 times; builds clean, scan_dist clean, the test hook not in the build; screenshots at 1920×1080 looked over (spin ring, hearts, a tough alien's pips, a gate's field). CI 49051254674 green. To play: release; nothing to change in the admin ([validation/pg2a-moves.md](validation/pg2a-moves.md)) | **Approved 2026-12-13** after playing it (owner: "works amazingly!"); the numbers kept as they are; next, PG2B's level pieces |
| PG2B | `b104e50`, `170e8a4`, `37d8eec` | **PG2B** Colony Run's level pieces ([scope §3.5, §5](plan/scope-platform-game.md#35-more-moves-hearts-and-level-pieces-pg2a-pg2b), PD17). New level characters, each with its rule: `^` a bounce pad (6.5 tiles, the double jump back), `~` low gravity (a third; slow falls), `%` crumbly floor and `o` a cracked rock (a zoom down breaks them, the floor along its run, and drops on through; a spin breaks a rock), `=` a moving walkway (2 tiles a second along its row, carrying its rider), `v` a falling walkway (drops 0.6 s after it is landed on, back 3 s later), `O` an oxygen bubble (a heart back; back after 15 s); three aliens jumped on without landing is a combo and a heart back; a crystal pointed at with the remote and B (or clicked), within 8 tiles, is pulled in along a beam, then asks. All numbers [ASSUMPTION] to tune on the TV. The finishability test counts a moving walkway's whole track and a falling one as walkways, keeps breakable ground solid, and checks each level again with all of it broken (still finishable, every hidden place with a way out, crystals may hide there). Art by `tools/art/moon_world.py`: 8 tiles, low gravity's haze, the bounce pad, the bubble and two pops (13 catalogue entries). World 1's three levels redrawn with the pieces (hidden rooms with a third crystal in Levels 1 and 3). 3,032 web tests (31 new); 31 local journeys (1 new: a crystal pulled in by a fake remote's pointing and B, then answered by the remote), the Colony Run ones also run 3 times with the CPU slowed 8 times; a journey that sprinted onto a bounce pad at Level 1's start found it bouncing on and on, so the pad moved onto the block after the start; builds clean, scan_dist clean, the tests' hook not in the build; screenshots of each piece at 1920×1080 looked over. CI 49090471090 green. To play: release; nothing to change in the admin ([validation/pg2b-pieces.md](validation/pg2b-pieces.md)) | **Approved 2026-12-13** after a release and play (owner: "just released it's a hit - and i love it"); the numbers kept as they are; next, two players (PG4), then power-ups (PG4A, a new phase from the same message) |
| PG4 | `6b0b14b`, `e2bd1ab`, `efd88e2`, `3788ecf`, `4fa706b` | **PG4** Colony Run for two players ([scope §3.3, §6](plan/scope-platform-game.md#33-two-players), PD4, PD6). The start screen now comes before the play: how many play, player 2's astronaut and school year (joining moved there from "at any time", because the guest's questions are drawn when the play starts). R77's optional `guest: {schoolYear}`, Colony Run only: the guest's questions drawn for their year with a seed of their own, kept on the PLAY item as `g-01` …, sent by R77 and R78; R79 refuses a guest answer whole, so nothing of the guest reaches `SUM#` (5 API tests). A second remote from the DolphinBar's other slots while two play, lit as player 2, with its own rumble; the page worked only by whoever's question is open (`setDriver`). Player 2's keys W A S D, Q sprints, E spins. Gates alternate (player 1 first); crystals go to whoever reached or pulled them; each has their own hearts, moves and combo; a fall or no hearts left brings one back beside the other; one more than 18 tiles behind floats up beside the other; the camera frames both, 11 tiles tall out to 15. Leave and come back from the pause. All numbers [ASSUMPTION] to tune on the TV. 3,059 web tests (27 new); 32 local journeys (1 new: two fake remotes, gates in turn, each answered by its own remote, the guest's answers not in the stored play), the Colony Run ones also run 3 times with the CPU slowed 8 times; builds clean, scan_dist clean, the tests' hook not in the build; screenshots at 1920×1080 looked over. CI's keyboard journeys ran past their 15 minutes twice on a slow runner (the long journeys nearly twice PG2B's times; the same code timed the same as PG2B's locally), so the job now has 25 (`4fa706b`). CI 49118834306 green. To play: release; sync a second remote; nothing to change in the admin ([validation/pg4-two-players.md](validation/pg4-two-players.md)) | **Approved 2026-12-13** after a release and play on the TV (owner: "i tried on the TV earlier and i worked great"); the numbers kept as they are; the sheet's items not answered one by one; next, all fifteen power-ups ("i want all the powerups") in three phases, PG4A, PG4B, PG4C, then PG3 |
| PG4A | `bf21d68`, `ab6f201`, `f6d99c3` | **PG4A** Colony Run's power-ups, the blasters ([scope §3.6](plan/scope-platform-game.md#36-power-ups-pg4a-pg4b-pg4c), PD20–PD26; at PG4's gate the owner took all fifteen power-ups offered, so three phases: PG4A the blasters, PG4B moving, PG4C protections). Supply pods (`P`, solid): bumped from below with the head or zoomed onto, a pod pops a capsule that slides off the way the astronaut faces onto the ground ahead (changed from resting on the pod, so a child runs into it); the level file's `pods` list says what each holds. One power-up held at a time, the suit tinted its colour and the bar naming it; a tap of sprint fires; a bump takes the power-up before a heart, and with no hearts left it goes too; a right answer at a crystal drops one, the six in turn; each astronaut their own, shots never hurting the other. The six: plasma blaster (bouncing ball, one hit, breaks a cracked rock, two out), frost blaster (a 5 s block of ice to stand on, shattered by a zoom down), bubble blaster (the alien floats away; landing on it is a big bounce), orbit disc (5 tiles out and back, a hit each way), comet lobber (an arc, two hits, breaks crumbly floor where it lands), tractor beam (fire lifts the nearest alien ahead, or B on one the remote points at; fire again throws it through the others). All numbers [ASSUMPTION] to tune on the TV. World 1 given 13 pods, the levels still finishable without any. Art by `tools/art/power_ups.py`: 16 catalogue entries. 3,109 web tests (50 new, 27 in `powers.test.ts`); 34 local journeys (2 new: a pod bumped, its capsule taken and the plasma blaster fired by keyboard and by a fake remote with a Nunchuk, a bump taking the power-up and not a heart, an alien lifted by pointing and B and thrown, the frost blaster freezing one; axe clean with a power-up held), the Colony Run ones also run 3 times with the CPU slowed 8 times; builds clean, scan_dist clean, the tests' hook not in the build; screenshots at 1920×1080 looked over (the suit's tint lightened so faces still read). CI 49147501239 green (the keyboard journeys 17.6 minutes, inside the 25 set at PG4). To play: release; nothing to change in the admin ([validation/pg4a-blasters.md](validation/pg4a-blasters.md)) | **Approved 2026-12-24** (owner: "approved, start PG4B now - i will do a bigger release after all of these options"). The release now waits for one bigger release after PG4B and PG4C, not one per phase |
| PG4B | `805b688`, `9db3bda`, `378740f` | **PG4B** Colony Run's moving power-ups ([scope §3.6](plan/scope-platform-game.md#36-power-ups-pg4a-pg4b-pg4c)): the rocket pack (a shake blasts 5 tiles up, spinning; jump held floats down), moon boots (jumps 1.5 times as high; a landing's shockwave hits aliens within 2 tiles), comet dash (a tap of fire, about 4 tiles through aliens and cracked rocks, once a second), shrink ray (half size, through tunnels), mega suit (three times the size for 10 s once there is room, every alien met sent back, cracked rocks broken), gravity boots (a tap of fire turns gravity over for up to 8 s, standing on the underside of anything solid; out of the top it rights itself). Each astronaut has its own size and gravity. New pieces `t` (tunnel), `:` (secret room, drawn as rock until found) and `T` (ceiling rail); each World 1 level 12 columns wider for a hill with a tunnel into a secret room with an oxygen bubble, plus a 12-tile rail; the pods now hold every power-up (7, 9 and 11), and a right answer at a crystal drops all twelve in turn. Art: six capsules, the rocket pack and moon boots worn, the tunnel and rail tiles (10 entries). Changed from the scope: the shrink ray's "runs on low gravity's haze" not built (unclear; it falls a little slower instead), the levels wider, no pods in secret rooms (so nobody grows in one and is stuck). Checks: 3,145 unit tests (`movers.test.ts` 23 new; the levels finishable, every power-up in a pod, no secret room reachable at full size); all 36 local journeys, among them two new ones by keyboard and by a fake remote with a Nunchuk (through the tunnel to the secret room, the rocket, a dash, gravity over and back, the boots' shockwave, the mega suit grown and worn off; axe clean); lint, typecheck, builds clean; scan_dist 0 findings; the browser test hook not in the build; check_invariants OK; screenshots at 1920×1080 looked over. CI 51551670908 green. No release (PD27: one release after PG4C); to try it, the development server on this PC ([validation/pg4b-movers.md](validation/pg4b-movers.md)) | **Approved 2026-12-24** (owner: "approved, start PG4C now") |
| PG4C | `903cbb8`, `4e93f36`, `58421f3` | **PG4C** Colony Run's protections ([scope §3.6](plan/scope-platform-game.md#36-power-ups-pg4a-pg4b-pg4c)), held on top of the blaster or moving power-up: the star shield (8 s: nothing hurts, aliens touched go home, the run 1.2 times as fast, the suit cycling colours), the bubble helmet (takes the next bump before the power-up and the hearts, then pops), the satellite buddy (20 s: zaps the nearest alien within 2.5 tiles once a second). A chip each in the bar; pods for them in World 1 (8, 11 and 14 pods); a right answer drops all fifteen in turn. Art: three capsules and the drone. Checks: 3,158 unit tests (`protections.test.ts` 9 new), lint, typecheck, builds, build-bounds, scan_dist 0 findings, invariants, speech defs, pytest 275, sim selftest, art checks; all 38 local journeys (2 new, by keyboard and by fake remote); CI green (run 51558887932). Flagged: the buddy's reach is 2.5 tiles middle to middle [CHANGED from 2]; the helmet's bump still knocks back; a protection given by the tests' hook is told at the next step (`#told`); the shrink ray's "low gravity's haze" (PG4B) still unanswered. No release yet: the owner dispatches the one release for PG4B and PG4C after this gate (PD27). TV sheet: `docs/validation/pg4c-protections.md` | **Approved 2026-12-24** (owner: "happy to just keep going without testing - will test all on prod at the end": no TV checks between phases, PD28) |
| PG3 | `dc1a870`, `649cc17`, `e959d39`, `6786626` | **PG3** World 1's boss ([scope §3.2](plan/scope-platform-game.md#32-the-questions-woven-in)): Queen Bubbla in her arena, a fourth choice after World 1's levels. She walks and hops behind her bubble; three shield crystals, one at a time, each question weakening it whatever the answer (taking turns with two players); with it popped, three jumps on her win and the airlock opens. Her bump is an alien's (helmet, power-up, heart). The battlefield's own art; no new art. Checks: 3,177 unit tests (`boss.test.ts` 9 new), lint, typecheck, builds, build-bounds, scan_dist 0 findings, invariants, speech defs, pytest 275, sim selftest, art checks; all 40 local journeys (2 new, by keyboard and by fake remote); CI green (run 51921341372) after two journey fixes: the last bounce can land on the airlock, and the PG4A plasma journeys now try again when a shot misses on CI's slow browsers. Flagged: the arena edge prop not drawn (Moon rock walls); only jumps hurt her; the numbers are guesses. Under PD28, no TV check now: the owner tries it on prod at the end (`docs/validation/pg3-boss.md`). Next: PG5 is the owner's playtest with the children; PG6 and PG7 (Worlds 2 and 3) wait on the owner's word about PD8 | No stop (PD28); the owner reviews at the end |
| PG6 | `4da798d`, `a749d21`, `28a3e52` | **PG6** World 2, the ice moon (PD29 built before PG5's playtest, changing PD8; PD30, PD31; [scope §3.2](plan/scope-platform-game.md#32-the-questions-woven-in)): a world choice on the start screen; the ice moon's sky, layers and ground (`tools/art/worlds.py`, 31 catalogue entries with Mars's); slippery ice (`i`) and icicles (`y`) as level pieces; three levels and Clank's ice rink, Clank with his own size and moves (no hop: a shake, then a charge to the wall), his armour full, cracked, off, and his own words. Each world's pods hold every power-up. Checks: 3,268 unit tests (`worlds.test.ts` new), lint, typecheck, builds, build-bounds, scan_dist 0 findings, the colonyRunTest leak grep, invariants, speech defs, pytest (scripts) 275, sim selftest, the art scripts' checks; 41 of 42 local journeys first time, the two-player one failing once while the screenshot script shared the dev server, then passing twice on its own; the new ice-moon journey (keyboard: World 2, an icicle on the astronaut, the level finished, Clank beaten); CI green (run 52137485073). Flagged: no new aliens or props per world; the numbers are guesses; Clank is the battlefield's armoured turtle (I called him a robot when asking). Under PD28, tried on prod at the end (`docs/validation/pg6-pg7-worlds.md`) | No stop (PD28); the owner reviews at the end |
| PG7 | (with PG6) | **PG7** World 3, Mars, in the same commits: its sky, mesas and red ground; lava geysers (`g`) that erupt in turn and throw an astronaut 6 tiles up (never needed to finish); three levels and the Great Glorp's volcano, the Glorp quicker, hopping higher and charging, armoured, then bubbled, then bare. The Mars journey (fake remote: World 3 chosen, a geyser throw, the Glorp beaten). Checks and CI as PG6. Next: PG5 (the owner's playtest with the children) and PG8 (suit levels 2 and 3, if the children want them) are the owner's; then the one family release, which the owner dispatches | No stop (PD28); the owner reviews at the end |
| WR3 | `e69fc61` | **WR3** the mini games and the learning panel by Wii Remote ([scope §4.3](plan/scope-wii-remote.md#43-the-mini-games-the-learning-panel-and-the-signs-wr3)). Alien Match's cards and Word Lab's letters move by their own arrow keys and, at the grid's edge, hand the stick on to the next control (`data-remote-edge`); PUNCTUATE's gaps and put-in-order's spaces and tiles are rows that up and down leave; Rocket Countdown's and the typed answers' keypad keys and Delete are stops for the remote (`data-remote-stop`), the highlight staying on a key pressed by A. A sign at the top, while Wii Remote mode is on: asleep, not connected (only once one has been), batteries nearly empty; a remote that drops out pauses a wave (as Esc does) and a Colony Run play. The fake remote can sleep, wake and run low. Checks: 3,275 unit tests (new: the grid, row and keypad rules; the sign; the wave pausing), lint, typecheck, builds, bounds, scan (0 findings), invariants, speech, sim, 275 script tests; five new mini-game journeys by the fake remote alone and one for the sign, all pass; the full run 47 of 48, the one failure the two-player Colony Run journey, which passed 3 of 3 alone and had also failed once in PG7's run, before WR3 (an open flake, under load). Not checked by a journey: put-in-order by remote (no journey reaches one; its row rule is unit-tested). The TV playtest with the children is the owner's ([wr3-wii-minigames.md](validation/wr3-wii-minigames.md)) | No stop (owner, 2026-12-24: "test all on prod at the end"); the owner reviews at the end |
| UX3 | `5d4d097` | **UX3** the admin's workflows ([scope §5.1, as built](plan/scope-ui-navigation.md#51-admin)). Review and publish draws each draft in the child's own panel (pictures included; `inert`, a picture of the question, the words given to screen readers beside it) with its right answer named by type, filters by subject, school year and type, and keeps the publish bar ("n of m shown ticked", the confirming tick, Validate and publish) on one row at the bottom of the screen. All questions: a search box, a whole row opens its question, the filters and sort in the address (`#activities?search=…`) so Back returns to them. Question bank opens with "Topics that need more questions" by school year and subject, every count folded beneath. Versions: plain column names and one line per action, each button described by it. Games: a card per game with an On / Off / Not in the draft chip, its decks and topics in one line, Preview and Edit folded. An answer area inside an inert element takes no typing (shared `typeAnywhere`). Not built, flagged: the "made by AI or by hand" filter (a draft does not record which; it needs a contract and API field) and a "Testers only" chip for games (the registry has no such setting); no bulk actions added (publishing is the only bulk action the API has). Checks: 3,292 unit tests (new: each of the 11 development drafts, every type, drawn with its right answer; the filters and count; search, the address and row clicks; the bank summary; the game chips), lint, typecheck, builds, scan (0 findings); the 9 admin journeys pass, two new: every type drawn and the publish bar on screen at the top, middle and bottom of the list, axe clean; Back from a question keeps the search. CI on `5d4d097` failed once in PG7's Mars-by-remote journey (the geyser loop gave up after 8 seconds on a slow runner; not paused, no sign): it now tries for up to 24 seconds | No stop; the owner reviews at the end |
| UX4 | `ec4fb70` | **UX4** the map editor tidied ([scope §5.1, as built](plan/scope-ui-navigation.md#51-admin); finding A8). Real tabs (only the open one a Tab stop; arrows, Home and End move and open; drawn as tabs joined to the panel), a Saved / Not saved chip by the title, the problems and warnings folded into a count beside the tabs that opens a panel on the right from any tab (Go to cell opens the map there; Close or Escape gives the focus back), and the toolbar in groups (Level, Edit, Save; the map's tools named Draw). The tab names are unchanged, so the level journeys are too. Checks: 3,295 unit tests (new: the tab keys, the chip, the panel from another tab and Escape; the "Go to cell" test opens the panel first), lint, typecheck, builds, scan (0 findings); the 10 admin journeys pass unchanged plus one new (the tabs by arrow keys, the panel by keyboard, axe clean). Flagged: warnings ending "(C11)", from the game's rule texts, for UX7's sweep | No stop; the owner reviews at the end |
| UX5 | `201d698` | **UX5** the player's layout ([scope §5.2, as built](plan/scope-ui-navigation.md#52-player); UD6, UD7). A top bar on every screen but play: Home, My progress and Settings (three new icons, catalogued) and the avatar, the screen shown marked (aria-current). Home, Settings, My progress and Saved games share one centred column, and their own Home, My progress and Settings buttons go. Settings: the resets and the tester code sit in "For grown-ups", opened only by a 3-second press-and-hold (pointer, Space or Enter; let go early and nothing opens). Checks: 3,300 unit tests (new: the top bar, the hold), lint, typecheck, builds, scan (0 findings), art check; 52 local journeys, one new (the top bar from /home, /progress, /settings and /games to each place by keys alone, axe clean; the resets not reachable by Tab without the hold; a quick Enter opens nothing). Fixed: the flashcards journey backs up to My progress in the top bar; Colony Run's double jump is tried again when a slow browser lands first. Before-and-after screenshots shown in chat (UD11). [ASSUMPTION] The hold is not done with the Wii Remote's A (A is one press); a grown-up uses the mouse or keyboard | No stop; the owner reviews at the end |
| UX6 | `e1e3966` | **UX6** the player's Home ([scope §5.2, as built](plan/scope-ui-navigation.md#52-player); P1, P2, P6). Continue, then The big adventure (a large tile per map, its picture and Play), Challenges (a picture tile each, the challenge art or the wave icon, still grouped "Challenges on <map>" for the deployed smoke test), Mini games (was "Games"; a picture on each, which plays too, hidden from Tab and screen readers that have Play), and Saved games as a tile only when there are any. Two new tile SVGs (Mission Flashcards, Word Lab), catalogued and in the gallery; Alien Match, Rocket Countdown and Colony Run reuse their art. The deck chooser puts the decks under Maths, Phonics, Spelling and Grammar with their icons ("More" for any other). Checks: 3,303 unit tests (new: the pictures, decks by subject, the Saved games tile), lint, typecheck, builds, scan (0 findings), art check, 275 script tests; 54 local journeys, two new (every map and game one Tab stop and one press from Home at desktop and phone sizes, axe clean on Home and the deck chooser), 52 passed: two Colony Run journeys failed on timing under the full run's load and passed 2 of 2 alone (open flake, now also with the double-jump retry). Screenshots at desktop and phone sizes shown in chat (UD11). Colony Run is on Home only in Wii Remote mode (PD1) | No stop; the owner reviews at the end |
| UX7 | `e6193dd` | **UX7** polish and the end of the UX stage ([scope §5.2, as built](plan/scope-ui-navigation.md#52-player)). My progress: Maths and Spelling cards from the start ("Not started yet."), the games and maps in panels with each game's picture, the badges earned first. Settings: About me first (the child's picture, name and school year). Admin plain words: the test now catches a bracketed code such as "(C11)"; the map editor's endless-waves warning lost its code, and the topic list's curriculum lines (generated from the plan) are shown without theirs. Checks: 3,307 unit tests (new: About me, cards before play, game pictures, earned first, the code strip), lint, typecheck, builds, scan (0 findings), art check; all 56 local journeys passed in one run, one new (My progress and Settings scanned and Tab-walked at desktop and phone sizes). Screenshots shown in chat (UD11). The playtest with the children and the owner's admin run-through are the owner's, at the end test on prod: [validation/ux7-playtest.md](validation/ux7-playtest.md); the exit ("the playtest notes answered") follows them | No stop; the owner reviews at the end |
(One row is added per phase as it reaches its gate; a phase with [split gates](#phase-sizes-and-split-gates) gets one row per part, e.g. `8a`, `8b`.)

---

## Appendix A: J task → phase

Every task in [J §J.3](plan/J-execution-backlog.md#j3-the-backlog), in J's order. "Part" means the task is split; each part's content is
in the named phase.

| J task | Phase(s) | Note |
|---|---|---|
| M0-01 | 0 | Test-bucket resource already removed from code (`f88439c`); destroy action removed here |
| M0-02 | 0 | |
| M0-03 | 0 | Your local bootstrap apply |
| M0-04 | 2 | Runbook ahead of the certificate |
| M0-05 | 0 | Includes ADR-0001…0011 and the docs index |
| M0-06 | 10 | Done during planning; self-test re-run at Phases 10, 13, 27, 50, 56 |
| M0-07 | 0 | Done-when adjusted: local Python stays 3.12 (see How we work) |
| M0-08a | 1 | |
| M0-08b | 1 | |
| M0-09 | 10 | |
| M0-10 | 5 | |
| M0-11 | 18 | Placed just before the speech service |
| M0-12 | 6 (skipped) | Skipped, [ADR-0021](decisions/0021-skip-remaining-spikes.md); its questions move to Phases 19 and 22 |
| M0-13 | 6 (skipped) | Skipped, [ADR-0021](decisions/0021-skip-remaining-spikes.md); its questions move to Phases 16 and 17 |
| M0-14 | 5 | |
| M0-15 | 5 (create), 6 (delete) | |
| M1-01 | 2 | Declaration-only bootstrap change: plan, no apply |
| M1-02 | 2 | |
| M1-03 | 2 | Through the interim pipeline |
| M1-04 | 8 | |
| M1-05 | 8 | |
| M1-06 | 8 (part 1: functions), 9 (part 2: HTTP API) | |
| M1-07 | 3 (part 1: sites), 9 (part 2: `/api/*` behaviour) | |
| M1-08 | 9 | |
| M1-09 | 7 | |
| M1-10 | 3 (plan side), 4 (apply, publish, smoke, record), 6 (G-5 workflow and `custom_error_response` rules), 8 (Lambda build), 9 (G-12, G-13, API smoke, G-5 alarm rule) | G-5's backup rule arrives with M2-11 in Phase 33. Gates G-15 (13) and G-14 (19) arrive with the first data they check |
| M1-11 | 4 (part 1: sites, aliases), 9 (part 2: API smoke, SNS, sign-in) | |
| M1-12 | 7 (part 1: `routes.json`), 11 (part 2: schemas, limits, fixtures) | |
| M1-13 | 11 | |
| M1-14 | 12 | |
| M1-15 | 7 (part 1: pre sign-up), 15 (part 2: profile routes) | |
| M1-16 | 16 | |
| M1-17 | 17 | |
| M1-18 | 19 | |
| M1-19 | 20 | |
| M1-20 | 21 | |
| M1-21 | 14 | |
| M1-22 | 22 | |
| M1-23 | 13 | |
| M1-24 | 23 | |
| M2-01 | 24 | |
| M2-02 | 25 | |
| M2-03 | 26 | |
| M2-04 | 27 | |
| M2-05 | 28 | |
| M2-06 | 29 | |
| M2-07 | 30 | |
| M2-08 | 30 | |
| M2-09 | 31 | |
| M2-10 | 28 | |
| M2-11 | 33 | |
| M2-12 | 32 | |
| M2-13 | 34 | |
| M3-01 | 35 | |
| M3-02 | 36 | |
| M3-03 | 37 (part 1), 38 (part 2) | Split by interaction type |
| M3-04 | 39 | |
| M3-05 | 40 | |
| M3-06 | 41 | |
| M3-07 | 42 | |
| M3-08 | 43 | |
| M3-09 | 44 | |
| M3-10a | 45 | |
| M3-10b | 46 | |
| M3-10c | 47 | May move after Phase 63 at a gate |
| M3-10d | 48 | May move after Phase 63 at a gate |
| M3-11 | 49 | Optional |
| M4-01 | 50 | |
| M4-02 | 51 | |
| M4-03 | 52 | |
| M4-04 | 53 | |
| M4-05 | 54 | |
| M4-06 | 55 | |
| M4-07 | 56 | |
| M5-01 | 57 | |
| M5-02 | 58 | |
| M5-03 | 59 | |
| M5-04 | 60 | |
| M5-05 | 61 | |
| M5-06 | 62 | |
| M5-07 | 63 | |
| M6-01a | 64 | J's "Placeholder art loads through the manifest" is met with the existing drawn art |
| M6-01b | 65 | Art already drawn in-repo; the phase integrates and polishes it |
| M6-01c | 66 | Art already drawn in-repo; the sounds, favicon, app icons and font are still to make |
| M6-02 | 67 | |
| M6-03 | 68 | |
| M6-04 | 69 | Your local bootstrap apply |
| M6-05 | 70 | |
| M6-06 | 71 | |
| M6-07 | 72 | |
| M6-08 | 72 | |
| M6-09 | 73 | |
| M6-10 | 74 | |

93 tasks; every one has a phase. Additions that are not J tasks: the push CI workflow `ci.yml` (Phase 1).

Plan gates without a J task of their own ([H §H.10](plan/H-infrastructure-and-delivery.md#h10-quality-gates)):

- **G-10** (human plan review) is the approval: you read the saved plan in the `release.yml` run summary before the apply. It exists from Phase 3 (plan side) and is used from Phase 4 (first apply) on every release: first as the W-4 two-dispatch approval (dispatching `apply.yml`), then, from [ADR-0019](decisions/0019-single-release-run-with-approval.md), as the `prod-apply` approval inside the release run (W-5).
- **G-11** (smoke) is the release's smoke job: hostnames, deep link and 404 checks from Phase 4, extended in Phase 9 to every route in `contracts/routes.json` returning 401 without a token on both distributions.
- **G-5** (repository invariants) is staged: workflow strings and `custom_error_response` in Phase 6, "every `lambda_function` has alarms" in Phase 9, "both tables in the backup selection" in Phase 33.

---

## Open points for the planner

- **Push CI is a flagged addition; H and J need a line.** H W-2 says the four workflows are `workflow_dispatch` only, and neither the
  W-1 list nor H's repository layout (the `.github/workflows/` tree in H §H.7) shows `ci.yml`. Required edits: add
  "`ci.yml` (push to `main`, `permissions: contents: read`, no `id-token`, no environment, never assumes the role)" to H §H.7 (W-2 and the
  layout tree) and to the J M0-08a scope. `spike.yml` also appears in the workflow folder during Phases 5–6 only.
- **Required J edits (J §J.4.2 and J.4.4 still describe the old first phase).** (a) J.4.2's scope includes M0-04; this file puts M0-04 in
  Phase 2, so J.4.2's scope should drop it. (b) J.4.2's M0-01 row has Claude remove the test-bucket resource "after the destroy run" and the
  owner "dispatch the destroy run first"; the resource is already gone from code (`f88439c`) and Phase 0 removes it from AWS through an
  interim `apply` (or an import-then-apply), so the row should be rewritten to that. (c) M0-07's Done when (`python3.14 -V` prints 3.14) and
  J.4.2's "owner installs Python 3.14" cannot be met at the Phase 0 gate; relax both to "`.python-version` = 3.14, CI on 3.14, local 3.12 with
  `ruff target-version = py312`". Until then, Phase 0's gate log records M0-07 as accepted against the adjusted Done when. (d) J.4.4 orders
  M0-08a, M0-09 (clock), M0-08b; this file does M0-08a and M0-08b in Phase 1 and the clock in Phase 10. J.4.4 should point to this file.
- **Spike ordering contradicts H §H.7 and J M0; needs a decision.** H says the interim pipeline goes with release/apply/plan so "there is
  always exactly one working pipeline and never a destroy path once real resources exist"; J M0 runs spikes before any M1 resource and
  deletes `spike.yml` "at the end of M0" (J.4.4 orders the spikes before M1). This file deploys the certificate, distributions and site
  buckets (Phases 2–4) and then runs `spike.yml`, which has `destroy`, in Phases 5–6: two working deploy pipelines and a destroy path while
  production resources exist. Two ways out: **(1)** keep the order, record it as an ADR in Phase 5 (owner approval at that gate), amend H §H.7's
  sentence and J M0's "at the end of M0", and rely on Phase 5's review check that the backend key and working directory can never resolve to
  `main/`; or **(2)** move Phases 5–6 before Phase 2 (they need only Phase 0's trust and Phase 1's `idb`), which keeps H's invariant and puts
  the N-8 auth risk earlier, at the cost of renumbering. I lean to (2) if you are happy to renumber; this file currently describes (1).
  Either way J's M1-10 "Done when" (grep finds no `destroy`) is met at Phase 6, not at the first `release.yml`.
- **M6-04 order (also in J).** J's M6-04 depends only on M5-07, yet its Done when needs a rollback rehearsal, which M6-06 builds. This file
  drops the rehearsal from Phase 69's exit and puts "with the scoped role" into Phase 71's exit; J should either do the same or make M6-04
  depend on M6-06.
- **G-5 is staged across three phases.** H lists G-5 as one gate "required from M1"; this file adds its rules in Phases 6, 9 and 33 so that
  no release in between fails on a rule whose subject does not exist yet. H §H.10 could say so.
- **Gates brought forward.** G-15 lands with the first game data (Phase 13) and G-14 with the first speech definition (Phase 19); J places
  the related work in M4-01 and M3-05. H already says "required from M1", so this follows H.
- **Local AWS writes.** Every non-read-only call from the laptop is now listed in the
  [local AWS writes table](#local-aws-writes-that-are-not-deployments), with its plan basis, for one confirmation at Phase 0. One row has
  no plan basis yet: the Phase 0 break-glass bucket delete (fallback only). (Phase 6's `capture.py` row is withdrawn, ADR-0021.) The restore drill creates and deletes tables outside Terraform; H.13.3/H.13.4 sanction it, but spine S0.1's wording
  ("read-only AWS calls are fine") should mention these exceptions.
- **Phase sizes.** The split gates in [How we work](#phase-sizes-and-split-gates) keep the phase numbers; if you prefer one phase per gate,
  the overview table and cross-references need renumbering.
- **Stub handlers answering `501`** for catalogued routes until their phase is an **[ASSUMPTION]** not in G.
- **Token-level checks of deployed routes before the player shell.** Phases 15–19 deploy routes that can only be exercised with a token from
  managed login; this file defers token-level checks to Phase 21 and E2E-D. If you want them earlier, a small local script that drives managed
  login with Playwright would do it.
- **The art is already drawn** (committed in `bc454c2`), so J's M6-01b/c ("generated" art, "inconsistent style across generations") describe
  work that is now integration and polish; J could say so. The phase numbers stay (64–66 were not moved earlier, as first suggested
  to you): instead the art is used early, from Phase 14, by loading it by path until the Phase 64 manifest exists. Phase 64 can still
  be moved earlier at any gate if you prefer.
- Phase 37's "local preview page" for interaction types is an **[ASSUMPTION]**; D does not specify a development preview.
