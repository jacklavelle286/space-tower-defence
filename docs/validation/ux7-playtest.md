# UX7: the playtest, and the owner's run-through of the admin

The end of the UX stage ([scope §7](../plan/scope-ui-navigation.md)). Run on prod at the end, with everything else
(owner, 2026-12-24: "test all on prod at the end"). UX7's exit is "the playtest notes answered": write what you
saw in the Result column, and Claude answers each note in a follow-up, as MG8's were.

## The children (player, UX5–UX7)

Watch, don't help, unless a child is stuck for more than a minute. Note where they hesitate.

| # | Check | Result |
|---|---|---|
| 1 | From Home, the child finds and starts the big adventure on their own | |
| 2 | The child finds a challenge by its picture and starts it | |
| 3 | The child picks a mini game by its picture (do they press the picture or Play?) | |
| 4 | In Mission Flashcards or Word Lab with more than one deck: the child chooses a deck under its subject | |
| 5 | During a game, the child gets back Home (the game's own exit), then uses the top bar's house | |
| 6 | The child opens My progress with the star and says what the cards and badges show | |
| 7 | The child opens Settings with the cog; About me shows their picture, name and year | |
| 8 | The child tries "For grown-ups": a tap does nothing; does a child hold it for 3 seconds by chance? | |
| 9 | Saved games: after a game is saved, its tile is on Home and opens the list | |
| 10 | On the television in Wii Remote mode: the top bar, the tiles and the deck chooser by the remote | |
| 11 | Anything the children said, liked or got stuck on | |

## The owner (admin, UX1–UX4)

| # | Check | Result |
|---|---|---|
| 12 | Home, "What needs you": every item leads to the page that fixes it | |
| 13 | Add questions: write one by hand, and draft a few with AI, from the one page | |
| 14 | Review and publish: each question is shown as the child sees it; filter by subject, type and year; tick and publish | |
| 15 | All questions: search, open one, Back keeps the search | |
| 16 | Question bank: the summary names the topics that need more questions | |
| 17 | Characters: aliens, bosses and astronauts in one page's tabs | |
| 18 | Versions: each button's help says what it does | |
| 19 | Games: each card's chip (On, Off, Not in the draft); Preview; the Options, Decks and Pictures under "Edit" | |
| 20 | The map editor: the tabs by arrow keys, the Saved / Not saved chip, the problems panel and Go to cell | |
| 21 | Any word in the admin that still reads like the plan (a code in brackets, an internal name) | |

Checked before the gate (not a substitute for this run): every player and admin journey and axe scan in
`web/player/e2e/local/`, including Home's tiles one press away (`home-tiles.spec.ts`) and My progress and Settings
(`progress-settings.spec.ts`) at desktop and phone sizes, and the plain-words test over every admin text
(`web/admin/src/plainWords.test.ts`, which since UX7 also catches a bracketed code such as "(C11)").
