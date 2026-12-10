# WR0: Wii Remote hardware check

The owner's run of the test page (`web/player/wii-test.html`, dev server only) on the Linux Mint PC, with the
standard Wii Remote, the Nunchuk and the Mayflash DolphinBar. Set-up and steps: [tools/wii/README.md](../../tools/wii/README.md).
Scope: [scope-wii-remote.md](../plan/scope-wii-remote.md) §7, WR0's exit criteria.

Status: **waiting for the owner's run.** Every row below is UNVERIFIED until it is filled in.

| # | Check | Result |
|---|---|---|
| 1 | The udev rule installed; `/dev/hidraw*` for the remote shows the `+` (access for the logged-in user) | |
| 2 | The remote pairs with the PC's Bluetooth (`bluetoothctl` or Mint's Bluetooth window) | |
| 3 | Chrome offers the remote in its device chooser and opens it | |
| 4 | Every remote button lights on the page (Up, Down, Left, Right, A, B, −, Home, +, 1, 2) | |
| 5 | The Nunchuk is named, its stick moves the dot, C and Z light | |
| 6 | The camera sees the DolphinBar's two spots; the pointer dot follows the remote | |
| 7 | The Nunchuk pulled out and plugged back in is noticed and set up again | |
| 8 | Data reports arrive with Linux's `hid-wiimote` driver loaded (if not: the blacklist, README step 4, and the result after it) | |
| 9 | After the remote switches itself off, pressing a button reconnects it (or the red button is needed) | |
| 10 | The DolphinBar's pass-through (mode 4) offers a Nintendo device over USB on Linux | |
| 11 | The battery value with fresh or part-used batteries (to set the scale) | |

## Recorded reports

(Pasted from the page's "Copy the last 300 reports": button presses and light positions only. They become the
fixtures for WR1 and WR2's decoder tests.)
