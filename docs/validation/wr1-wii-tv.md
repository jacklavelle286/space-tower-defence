# WR1: Wii Remote mode on the television

The owner's run of [tools/wii/README.md §5](../../tools/wii/README.md#5-play-on-the-television-wr1) at the WR1 gate.
Set-up: the DolphinBar in mode 4, the remote synced to it, Chrome on the Linux Mint PC, the television over HDMI.
Rows 7 and 9 of [the WR0 sheet](wr0-wii-hardware.md) are answered here (rows 3 and 4).

| # | Check | Result |
|---|---|---|
| 1 | Every screen by the remote: the highlight moves where the stick or the + pad points; A presses; B goes back | |
| 2 | A game by the remote: Z, A, C, 1, 2, +, −, Home as on the keys card; an activity answered | |
| 3 | The Nunchuk pulled out and plugged back in: the Settings line changes and the stick works again | |
| 4 | After the remote switches itself off, a button press brings it back by itself (or 1 and 2, or the red button) | |
| 5 | Sound effects play when only the remote has been used on the page | |
| 6 | Text readable from the sofa; nothing cut off at the television's size | |
| 7 | The button map (WD7): keep it, or the changes | |

Checked by the fake remote in Playwright before the gate (not a substitute for this run): every player screen
reached and pressed by the stick and A, both battlefield journeys, the Settings switch on and off, and axe with TV
sizing at 1280×800 (the local journeys' size); screenshots of Home, Settings, the battlefield and the keys card
at 1920×1080 looked over by Claude. Sleep and the Nunchuk replug are covered by unit tests only.
