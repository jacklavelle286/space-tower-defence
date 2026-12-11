# Decisions

An architecture decision record (ADR) is one short file per decision: what we chose, what we rejected and why.
Once accepted, an ADR is never rewritten. A change of mind is a new ADR that supersedes the old one, and both stay.
The rules are in [J §J.6](../plan/J-execution-backlog.md#j6-decision-log-practice); new ADRs start from [0000-template.md](0000-template.md).

## Status lifecycle

`Proposed` (not yet agreed) → `Accepted` → `Superseded by NNNN` (or `Rejected`).

- ADR-0001 to 0010 record decisions accepted with the plan on 2026-11-14, so they start as `Accepted`.
- An ADR written during a build phase starts as `Proposed` and becomes `Accepted` when the owner approves that phase's gate.
- A later change to a spine rule is made by an ADR first, then added to the spine change log ([S14](../plan/00-spine.md#s14-change-log-v02--v03)).

## Index

| ADR | Title | Status |
|---|---|---|
| [0001](0001-same-origin-api.md) | Same-origin API through CloudFront | Accepted |
| [0002](0002-two-cognito-pools.md) | Two Cognito user pools with managed login and PKCE | Accepted |
| [0003](0003-four-lambdas.md) | Four Python Lambdas, one role each, no Lambda calls another | Accepted |
| [0004](0004-two-dynamodb-tables.md) | Two DynamoDB tables, no GSI, almost no TTL | Accepted |
| [0005](0005-family-level-trust.md) | Family-level trust with per-op plausibility bounds | Accepted |
| [0006](0006-run-state-and-snapshots.md) | Run state as status, stage and phase, with one snapshot | Accepted |
| [0007](0007-one-write-path-op-batches.md) | One write path: ordered op batches through a shared pure reducer | Accepted |
| [0008](0008-play-session-lease.md) | Account-wide play-session lease with a fencing generation | Accepted |
| [0009](0009-speech-render-path-and-voice.md) | One speech render path; Polly generative en-GB Amy | Accepted |
| [0010](0010-delivery-and-release.md) | Delivery: one manual release, pipelines only | Accepted |
| [0011](0011-oidc-trust-environments-and-artefacts-bucket.md) | OIDC trust, GitHub environments and the artefacts bucket | Accepted |
| [0012](0012-auth-spike.md) | Auth spike results: managed login for the player pool | Accepted |
| [0013](0013-front-end-stack-versions.md) | Front-end stack versions | Accepted |
| [0014](0014-listening-bake-off.md) | Listening bake-off: `tts_phoneme_engine`, per-sound verdicts and SSML templates | Accepted |
| [0015](0015-browser-audio-storage.md) | Browser audio storage (IndexedDB `scd-<sub>`, memory fallback) and the Play rule in code | Accepted |
| [0016](0016-m1-wave-set-challenge.md) | The Milestone 1 wave set is a two-wave CHALLENGE (J-1) | Accepted |
| [0017](0017-m1-session-scope.md) | Milestone 1 session scope: full server fence, a thin client (J-2) | Accepted |
| [0018](0018-m1-minimal-admin-app.md) | The M1 clip goes through a minimal admin app on `admin.aliens.jackgl.com` (J-3) | Accepted |
| [0019](0019-single-release-run-with-approval.md) | One release run with a manual approval (supersedes in part 0010, 0011 once accepted) | Accepted |
| [0020](0020-spike-workflow-destroy-path.md) | A separate spike workflow whose destroy reaches spike state only (amends H §H.7 W-1 and the J M0 order for Phases 5–6) | Accepted |
| [0021](0021-skip-remaining-spikes.md) | Skip the DynamoDB and browser-audio spikes (M0-13, M0-12); their questions move to Phases 17, 19 and 22 | Accepted |
| [0022](0022-accounts-in-terraform.md) | Operator and test accounts in Terraform (supersedes, for those four accounts only, H §H.9.1's "no users in Terraform") | Accepted |
| [0024](0024-content-first-offline-after-launch.md) | Content before game systems; offline play after launch (gate order D, G, H1, I, E, F, J, L, then K) | Accepted |
| [0023](0023-admin-sign-in-without-amplify.md) | Admin sign-in: hand-written code + PKCE, tokens in sessionStorage, no refresh (the player keeps Amplify, E.7.1) | Accepted |
| [0025](0025-speech-takes.md) | Speech takes: a draft's `take` (1..50, absent = 1) is the clip key's generation, so the operator can re-roll a generative render | Accepted |
| [0026](0026-picture-library-generate-and-upload.md) | Picture library: generate with Claude on Bedrock, and upload | Proposed |
| [0027](0027-editor-topics-auto-ids-either-slot.md) | Editor: topic registry, automatic IDs, activities for either slot (`BOTH`), one review tick | Accepted |
| [0028](0028-in-app-listening-verdict-and-auto-published-starter-pack.md) | In-app listening is the phoneme verdict (only `word-only` refused); the starter pack is auto-published by the seed | Accepted |
| [0029](0029-activity-hard-delete.md) | Activities (R31) and unused speech (R32) can be deleted: header, draft and versions; audit item kept; in-progress slots read as withdrawn | Accepted |
| [0030](0030-gate-h1-speech-templates-selection.md) | Gate H1: approve bound to the played clip, 17 template generators (5,000-instance check), starter rules until an age is eligible | Accepted |
| [0031](0031-gate-p-picture-library-and-generation.md) | Gate P: pictures bucket at /pictures/*, browser conversion with strict server PNG check, fifth Lambda picture-gen via SQS (OpenAI gpt-6.1-sol, EU residency, key in Secrets Manager since 2026-11-16; Bedrock Opus 5.5 a variable away), caps 100/day 150/month, budget USD 65 | Accepted |
| [0032](0032-admin-level-designer-gate-m.md) | Admin level and planet designer (all three tiers) as new Gate M after J, before L; export first, runtime publish in LD6; two blocking bot checks; tester preview | Proposed |
| [0033](0033-ruleset-r2-mechanics-2-roster.md) | Ruleset r2 with mechanics 2 holds the six-class roster; current.json stays on r1 until Phase 25 | Accepted |
| [0034](0034-ruleset-r3-mechanics-3-aliens.md) | Ruleset r3 with mechanics 3 holds the alien catalogue (traits as data), carriers, splitters and caps (amended in Phase 27: and the five bosses; in Phase 28: and the meteor powers); current.json stays on r1 | Accepted |
| [0035](0035-ac42-performance-target.md) | The AC-42 performance target, from the first measurement (busiest wave at 2x: 1%-low ≥ 55, average ≥ 58; synthetic scene: 1%-low ≥ 45) | Accepted |
| [0036](0036-ruleset-r4-campaign-live.md) | Ruleset r4 adds the endless generator (mechanics 4); new games play r4 + luna-1-c2; badges are server code | Accepted |
| [0037](0037-game-data-publisher.md) | The game-data publisher: a Python writer and a Node checker; only it and the release write game-data/; current.json is the publisher's; per wave set states | Proposed |
| [0038](0038-asset-manifest.md) | The asset manifest: art bound by catalogue ID with art sets for the map, m1 = the repo art, pinned per run, repo files as fallback | Proposed |
| [0039](0039-several-planets-in-current-json.md) | current.json schema 2: released planets in unlock order, the top-level campaignVersion kept for older readers; readers first, LD10 the first writer | Proposed |
| [0040](0040-planet-registry-and-release.md) | Planets made in the portal: a registry until release, levels per planet from its head (`<planetId>-new` first, campaign first), look in the planet document, append-only release | Proposed |
| [0041](0041-aliens-made-in-the-portal.md) | Aliens made in the portal: drafts with stats inside limits and a six-frame walk made from one drawing; the publisher writes a new ruleset and asset manifest, bounds for every playable version, then both pointers (amends 0037) | Proposed |
| [0042](0042-admin-trusted-browser.md) | Admin stays signed in on a trusted browser: operator refresh token 30 days, silent renewal at /oauth2/token, "Trust this browser" keeps it in localStorage; amends 0023 | Proposed |
| [0043](0043-maps-instead-of-planets.md) | Maps instead of planets: each map is its own adventure on its own hidden planet, made and released by the admin; every map open from the start; amends 0040 and spine S8.1 | Proposed |
| [0044](0044-branches-family-dev-main.md) | Branches: `family` for the family edition (its release workflows accept only `family`), `dev` for the schools platform (feature branches `SCD-<n>-…`, auto-deploy to sca-dev), `main` kept for the platform's one big release; amends 0019 | Proposed |
| [0056](0056-school-years-and-hard-mode.md) | School years and Hard mode instead of ages: a profile's school year picks its questions (band = year + 5), Hard plays the year above; no date of birth is asked for (0045 to 0055 are on `dev`) | Proposed |
| [0057](0057-alien-abilities-and-boss-maker.md) | Alien abilities and a boss maker from the abilities the game already has: bounded data, boss art per phase, a balance check at publish; replaces the makers scope's "no boss maker" | Proposed |
| [0058](0058-offline-deferred-order-to-production.md) | Offline play (57-61, 63) deferred; the order to production is AB4, AB5, YG4, 62 (no offline queue), 64-74; the freeze no longer waits for Stage F | Proposed |
| [0059](0059-astronaut-maker.md) | An astronaut maker from the five attack shapes: bounded data no better value than the six, AI art per level with idle and action frames, the bots buy it as its twin; only in levels the owner ticks; before Phase 65 (changes ADR-0058's order) | Proposed (confirmed by owner 2026-12-06) |
| [0060](0060-scoped-ci-role-and-boundary.md) | The CI role scoped (inline policy, explicit denies, no AdministratorAccess) and a permissions boundary on every role it makes; the main stack's eight roles carry it | Accepted |
| [0061](0061-more-games.md) | Four more games (Flashcards, Alien Match, Rocket Countdown, Word Lab) after the freeze, on the one question bank: plays beside runs, judged by browser and server, every answer in the same `SUM#` record; a published game registry; two new picture kinds | Accepted (D1-D10 confirmed 2026-12-08; MG8 gate approved 2026-12-09) |
| [0062](0062-publish-anyway-past-red-balance-results.md) | Publish anyway: the operator may publish a level past the two red balance results, never past a design problem; the findings passed are recorded on the version; the competent player's check retired (2026-12-09); amends 0032 | Proposed (asked for by owner 2026-12-08) |
| [0063](0063-intuitive-admin-and-player-ui.md) | An intuitive admin and player UI: an admin Home, 9 sidebar links, plain words, reasons on disabled buttons; a player top bar, picture tiles, resets behind a grown-ups hold; no data or API changes | Accepted (UD1-UD11 confirmed 2026-12-09; UX0 gate approved 2026-12-09) |
| [0064](0064-wii-remote-and-tv-play.md) | Family edition only: play the player app with a Wii Remote and Nunchuk on the television, read by Chrome (WebHID) in the browser; a Settings switch with TV sizing; the remote through the DolphinBar (mode 4); no server, API or data change | Accepted (WR0 gate, 2026-12-11) |
| [0065](0065-colony-run-platform-game.md) | Family edition only: Colony Run, a one- or two-player platform game with the questions woven in, on the games foundation; its own tile physics; two remotes for this game only; player 2 a guest | Proposed (PG0) |

## Next in line

Topics still to record when the work happens ([J §J.6.3](../plan/J-execution-backlog.md#j63-the-first-ten-adrs-from-the-spine)). Next: game data as immutable versioned files with `mechanics` compatibility, the fixed 60 Hz timestep, and the data-freeze point when it is named (M6-10).

## Register

[unverified.md](unverified.md): every unverified fact from the plan, the phase that settles it, and its status (M0-14).
