# 0063. An intuitive admin and player UI: homes, fewer pages, plain words, pictures for children
Status: Accepted (UD1–UD11 confirmed by the owner 2026-12-09, "all as recommended, start UX1"; UX0 gate approved) · Date: 2026-12-09

Context: The owner asked to "improve the ui and navigabilty for the admin portal then the players portal ... very
intuitive". A review of every admin and player screen on 2026-12-09 found: no admin home, 13 sidebar links with
one job split across pages, plan references and internal terms in the text, disabled buttons that look focused and
do not say why, a Review and publish page that labels every answer as a number; on the player side, text-only game
cards, an unclear main adventure, the important places as small buttons at the bottom, and the resets and tester
code open to children [VERIFIED by screenshots; findings in [scope-ui-navigation.md](../plan/scope-ui-navigation.md)
§3–§4].

Decision [CONFIRMED by owner, 2026-12-09, for UD1–UD11; the design details are PROPOSAL until each phase's gate]:
- **Admin**: a "What needs you" Home; a sidebar of 9 links in four groups (Questions, Pictures and sound,
  Tower defence, Mini games); Add questions and Characters as tabbed pages; one page header, one button set whose
  disabled state gives a reason, toasts, and the unsaved guard on every form; no plan references in rendered text,
  held by a test; "questions" instead of "activities" in what the operator reads.
- **Player**: a top bar with picture buttons on every screen but play; Home ordered Continue, the big adventure,
  challenges, mini games, each a picture tile; decks grouped by subject; resets and the tester code behind a
  3-second press-and-hold "For grown-ups".
- **Limits**: no data, API or game-rule changes, except a read for Home's counts if UX2 shows one is needed, named
  at its gate. Old admin links redirect. Built on `family` in phases UX0–UX7; the schools platform takes the ideas
  later on `dev` through SCD tickets, never by merge.

Consequences: The Playwright journeys and admin tests that name pages or labels change with each phase. Two new
tile SVGs (Flashcards, Word Lab). Reading names aloud is a backlog item (UD8).
