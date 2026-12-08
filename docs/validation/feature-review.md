# Feature review: the phases built without the owner's hands-on check

For [Phase 73](../build-phases.md#phase-73--acceptance-pass-playtest-p4). Gate M (LD0–LD13, AM0–AM1) was left "pending:
the owner reviews and tests at the end of the build" on 2026-11-17 ("keep going and merge all at the end and test"), and
LD14–LD23 were built under the same instruction with no gate row. Each row below is that phase's exit check, to try on
production (admin and game) and mark. A row marked done closes that phase's gate; a problem becomes a task.

Names follow the app as it is now: LD22 turned planets into maps, so the planet-era rows (LD9, LD10, LD19, LD20) are
checked as they work after LD22. The automated checks for every row already pass in CI; this list is what a person sees.

| Phase | Try | Done / problem |
|---|---|---|
| LD0 | Nothing to try: the spike results and the agreed bot tolerance are in [ld0-spikes.md](ld0-spikes.md); read and agree | |
| LD1 | Map design rules: in the map editor, break a rule (a route too short, pads off the route) and see it named | |
| LD2 | The Moon map in the game looks as it did before the new map format | |
| LD3 | Edit a map, save, download the level file, upload it again: it comes back the same | |
| LD4 | Waves: change a keyframe, use Vary; the same seed gives the same waves again | |
| LD5 | Test play with the bots: a level that is too hard or too easy is refused with the reason | |
| LD6 | A release leaves the published game data alone (the publisher owns it) | |
| LD7 | Draft → preview → publish → roll back a level, on production | |
| LD8 | Every alien, astronaut and pad picture in the game comes from the art sets (nothing missing) | |
| LD9 | Several maps in the game data at once; an open game from before keeps working | |
| LD10 | Publishing is refused for a map that does not have its 50 waves | |
| AM0 | The derived walk cycle beside the drawn one ([am0-animation.md](am0-animation.md)); judge the frames | |
| AM1 | The alien maker: make an alien, see it walk in a preview, approve it | |
| LD11 | Routes in any direction: the four fixture maps draw correctly | |
| LD12 | The editor's preview plays a draft in the real game renderer | |
| LD13 | Curve tools: drag the difficulty curve and see the waves' health follow it | |
| LD14 | Make a map for me: a few seeds give playable maps | |
| LD15 | Make the waves for me: the waves made for a map play fairly | |
| LD16 | Get it ready: one button saves, runs the checks and validates | |
| LD17 | Copy waves and challenges from another level onto a new map | |
| LD18 | Make the whole level for me (map, waves, challenges) | |
| LD19 | Copy a level; a published level cannot be moved | |
| LD20 | Make a planet (map) from a theme, with approved pictures | |
| LD21 | Make it all again: one button remakes a level's map, waves and challenges; challenge astronauts follow map edits | |
| LD22 | Every map is its own adventure on Home, all open from the start; publishing puts a map on Home | |
| LD23 | Home: one card per map with its drawing, Play, and its challenges as small buttons | |

Owner actions from these phases' entries that may still be open: restore the Moon and make Fire Planet its own map
(LD22). [UNVERIFIED whether done: check Home.]
