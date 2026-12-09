# 0062. Publish anyway: the operator may publish a level past red balance results
Status: Proposed (asked for by the owner 2026-12-08; Accepted when its gate is approved) · Date: 2026-12-08 ·
Amended 2026-12-09 (the competent player's check retired)

Context: ADR-0032 made two balance-check results block a level's publish outright: the minimal player clears waves 1-5
of a campaign, and the competent player with no learning success clears the whole wave set. The block is in three
places: the admin Publish tab, R49 (`review.blocking` must be 0) and the publisher's own bot run (step 5,
`CHECKS_FAILED`) [VERIFIED api/shared/gamedata_admin.py, api/shared/gd_publish.py, web/admin/src/levels/publish].
A campaign the owner designed stopped at wave 20 for the competent bot at 0%, and the owner asked to "overide these
warnings and publish anyway" **[CONFIRMED by owner, 2026-12-08]**. The other findings (short waves, the naive child's
reach) already only warn.

Decision [PROPOSAL for the shape; the ability is the owner's ask]:
- **Publish anyway.** When the checks on this draft revision found red results, the Publish tab shows them with a
  "Publish anyway: I have read the red results and accept them" tick. It counts for that revision only. With it ticked,
  Send to testers and Publish work, and the confirm dialog repeats that the version goes out with red results.
- **What it does not pass.** The checks must still have run on this revision against the live version (R49 still
  refuses `NOT_TEST_PLAYED` without them). A design problem, a file problem, a picture or the question bank still
  refuses: those make wrong or unplayable game data, not just a hard level.
- **Wire.** R49 takes an optional `overrideBlocking: true`, keeps it on the PUB# item and passes it to the publisher.
  The publisher still runs the bots; with the flag, blocking bot findings are all that may be passed.
- **A record.** The findings it went past (`[{waveSetId, rule, wave}]`) are kept as `overridden` on the PUB# claim,
  the V# row, the GDPUBLISH history row and the AUDIT row, and the finished publish says "Published past N red
  results".
- **The competent player's check is retired** (amended 2026-12-09). The owner, shown "Red: wave 20: The competent
  player with no learning success does not clear every wave", answered "i don't actually mind if they don't clear any
  wave - can we skip this warning?" **[CONFIRMED by owner, 2026-12-09]**. It is no longer a finding, red or warning,
  in the Test tab or the publisher; the results table and the verdict still say where that player stops. Only "the
  minimal player clears waves 1-5" stays red. Older publish records that passed it still read (`CHECK_TEXT` keeps it).
- **Get it ready** no longer stops at red results: it validates and points at Publish anyway. Checks already run on
  the revision are not run again.

Alternatives: lower the thresholds or turn the two checks into warnings for everyone (loses the default stop); a
per-level "balance not checked" switch (hides the results instead of recording them); keep the block and change the
waves (the owner wants the choice).

Consequences:
- **Amends ADR-0032** ("Two bot results block publish from the start"): they now stop a publish unless the operator
  overrides them, and the override is recorded.
- A child can meet a campaign the bots could not clear. The C targets are no longer guaranteed for published levels;
  Gate L playtests and the Versions page's retire or Make live (rollback) remain the safety net.
- The Test tab calls the red findings "Red" rather than "Blocks publishing".
- With the competent check retired, nothing flags a level that even a strong player cannot win (a challenge has no
  minimal-player check at all); the results table shows it. Amends ADR-0032's second blocking result.

Evidence: owner's message in chat, 2026-12-08, with the Test tab's campaign report; tests in
api/tests/unit/test_gd_publish.py, test_gamedata_admin.py and web/admin/src/levels (publish/PublishTab.test.tsx,
TestTab.test.tsx).
