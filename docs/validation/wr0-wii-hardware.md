# WR0: Wii Remote hardware check

The owner's run of the test page (`web/player/wii-test.html`, dev server only) on the Linux Mint PC, with the
standard Wii Remote, the Nunchuk and the Mayflash DolphinBar. Set-up and steps: [tools/wii/README.md](../../tools/wii/README.md).
Scope: [scope-wii-remote.md](../plan/scope-wii-remote.md) §7, WR0's exit criteria.

Status: **run on 2026-12-11; rows 7, 9, 10 and 11 still to try.** Results are the owner's observations in chat and
Claude's read-only checks of the PC (`bluetoothctl info`, `/sys/class/hidraw`, `getfacl`, the system log).

| # | Check | Result |
|---|---|---|
| 1 | The udev rule installed; `/dev/hidraw*` for the remote shows the `+` (access for the logged-in user) | **Yes.** `/dev/hidraw3` `crw-rw----+`, the ACL names the user |
| 2 | The remote pairs with the PC's Bluetooth (`bluetoothctl` or Mint's Bluetooth window) | **Yes, with a setting changed.** `pair` bonded it, but the controller connection then failed ("Software caused connection abort", "Host is down") and reconnecting asked for a PIN. `connect` without `pair` was refused by BlueZ (`Rejected connection from !bonded device`) until `ClassicBondedOnly=false`; then `connect` during the sync window worked and light 1 stayed on. The kernel driver `wiimote` took the remote (`057E:0306`) |
| 3 | Chrome offers the remote in its device chooser and opens it | **Yes**, with the kernel driver still loaded |
| 4 | Every remote button lights on the page (Up, Down, Left, Right, A, B, −, Home, +, 1, 2) | **Yes** (owner: "all remote and nunchuk buttns works") |
| 5 | The Nunchuk is named, its stick moves the dot, C and Z light | **Yes.** At rest the stick reads about x 0x81-0x82, y 0x7a-0x7b (129-130, 122-123), so WR1 calibrates the centre rather than assuming 128 |
| 6 | The camera sees the DolphinBar's two spots; the pointer dot follows the remote | **Yes, in mode 1 after pressing the bar's sync button.** Before that the camera was on (status flag) and set up ("camera: done") but every report's IR bytes were `ff`: the bar's lights were off. Then: two spots, and the dot follows (owner) |
| 7 | The Nunchuk pulled out and plugged back in is noticed and set up again | |
| 8 | Data reports arrive with Linux's `hid-wiimote` driver loaded (if not: the blacklist, README step 4, and the result after it) | **Yes, no blacklist needed.** About 100 reports a second of 0x37. The driver probes the remote on its own (a read of the extension ID, and a write and read answered with error 7, its MotionPlus check); the page's set-up retries a refused write, so a collision does not stop the camera |
| 9 | After the remote switches itself off, pressing a button reconnects it (or the red button is needed) | |
| 10 | The DolphinBar's pass-through (mode 4) offers a Nintendo device over USB on Linux | |
| 11 | The battery value with fresh or part-used batteries (to set the scale) | |

## Recorded reports

(Pasted from the page's "Copy the last 300 reports": button presses and light positions only. They become the
fixtures for WR1 and WR2's decoder tests.)
