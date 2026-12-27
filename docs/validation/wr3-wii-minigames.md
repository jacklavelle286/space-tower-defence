# WR3: the mini games by Wii Remote, and the signs

The owner's run on the television, with the end test on prod (owner, 2026-12-24: "test all on prod at the end"),
with the children for the playtest. Wii Remote mode on, Nunchuk in. How it works:
[scope §4.3](../plan/scope-wii-remote.md#43-the-mini-games-the-learning-panel-and-the-signs-wr3).

| # | Check | Result |
|---|---|---|
| 1 | Mission Flashcards: the stick reaches "I knew it" and "Not yet"; A turns and answers; to the end and Home | |
| 2 | Alien Match: the stick moves round the cards; past the grid's edge it goes on to the buttons below; a whole game to the end | |
| 3 | Rocket Countdown: the stick reaches the number keys and Delete; A types a digit and the highlight stays on the key; Check | |
| 4 | Word Lab spell and fix: the stick moves round the letters; past the edge it goes on to Check and Hint | |
| 5 | Word Lab punctuate: left and right move along the gaps; A on a gap opens the marks; down leaves the sentence | |
| 6 | A put-in-order question (in the battlefield's learning panel): left and right along the tiles; down from the spaces goes to the tiles, then to Check | |
| 7 | Press the remote's power button during a wave: the sign "The Wii Remote is asleep…" shows and the wave pauses; wake it, the sign goes, Resume carries on | |
| 8 | The same in Colony Run: the play pauses | |
| 9 | Old batteries (if you have a pair): the battery sign shows; new ones in, it goes | |
| 10 | The children's playtest: what they got stuck on, what they liked | |

Checked before the gate by the fake remote in Playwright (not a substitute for this run): the five mini games to
their end screens and Home by the remote alone (`e2e/local/minigames-remote.spec.ts`), and the sign shown and gone as
the fake remote sleeps, wakes and runs low; the wave pausing when the remote sleeps by a unit test.
