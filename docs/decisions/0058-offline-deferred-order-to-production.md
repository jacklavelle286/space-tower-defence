# 0058. Offline play deferred; the order to a production-ready tower-defence game
Status: Accepted (gates approved by owner 2026-12-06, "all approved"); was Proposed (confirmed by owner 2026-12-05: "go with your order, defer offline, start AB4") · Date: 2026-12-05

Context: the owner wants the tower-defence game production ready before more games (backlog B-6) and before the
schools offering resumes. Stage F (phases 57-63, M5) builds offline play: a local database, a queue of moves made
offline, divergence recovery and takeover timing. Families and schools mostly play with steady wifi, and the stage is
large. B §B3.4 put the data freeze no earlier than the end of Stage F.

Decision:
1. The order is AB4, AB5, YG4, Phase 62, then Stage G (64-74), the data freeze last (Phase 74).
2. Phases 57-61 and 63 are deferred until offline play is wanted.
3. Phase 62 runs without the offline queue (its dependency on Phase 57 is dropped): the API refuses an unsupported
   `protocolVersion` as planned, and the player tells the child to refresh; nothing is queued, so nothing is held.
4. The freeze no longer waits for the end of Stage F.

Alternatives: build Stage F first (months of work for a case the owner does not see now); drop Phase 62 too (a
release would then break an open game in an old browser with errors instead of a clear "please refresh").

Consequences: a game in progress needs the network, as today; a lost connection shows the existing offline banner,
and a move that fails is retried by the existing code only. B §B3.4's freeze rule changes as point 4 says.
