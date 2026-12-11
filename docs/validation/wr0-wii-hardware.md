# WR0: Wii Remote hardware check

The owner's run of the test page (`web/player/wii-test.html`, dev server only) on the Linux Mint PC, with the
standard Wii Remote, the Nunchuk and the Mayflash DolphinBar. Set-up and steps: [tools/wii/README.md](../../tools/wii/README.md).
Scope: [scope-wii-remote.md](../plan/scope-wii-remote.md) §7, WR0's exit criteria.

Status: **run on 2026-12-11; rows 7 and 9 not tried (proposed for WR1, which builds connecting and reconnecting).**
The set-up to use: **the DolphinBar in mode 4 with the remote synced to it** (rows 6 and 10); Bluetooth to the PC (row 2)
is the fallback. Results are the owner's observations in chat and
Claude's read-only checks of the PC (`bluetoothctl info`, `/sys/class/hidraw`, `getfacl`, the system log).

| # | Check | Result |
|---|---|---|
| 1 | The udev rule installed; `/dev/hidraw*` for the remote shows the `+` (access for the logged-in user) | **Yes.** `/dev/hidraw3` `crw-rw----+`, the ACL names the user |
| 2 | The remote pairs with the PC's Bluetooth (`bluetoothctl` or Mint's Bluetooth window) | **Yes, with a setting changed; not needed once row 10 worked, and kept only as the fallback.** `pair` bonded it, but the controller connection then failed ("Software caused connection abort", "Host is down") and reconnecting asked for a PIN. `connect` without `pair` was refused by BlueZ (`Rejected connection from !bonded device`) until `ClassicBondedOnly=false`; then `connect` during the sync window worked and light 1 stayed on. The kernel driver `wiimote` took the remote (`057E:0306`) |
| 3 | Chrome offers the remote in its device chooser and opens it | **Yes**, with the kernel driver still loaded |
| 4 | Every remote button lights on the page (Up, Down, Left, Right, A, B, −, Home, +, 1, 2) | **Yes** (owner: "all remote and nunchuk buttns works") |
| 5 | The Nunchuk is named, its stick moves the dot, C and Z light | **Yes.** At rest the stick reads about x 0x81-0x82, y 0x7a-0x7b (129-130, 122-123), so WR1 calibrates the centre rather than assuming 128 |
| 6 | The camera sees the DolphinBar's two spots; the pointer dot follows the remote | **Yes, with the bar in mode 4 and the remote synced to it, camera sensitivity 1.** The bar's lights stay on only while a remote is synced to it: in modes 1-3, with the remote on the PC's Bluetooth, they went out a short time after the bar's sync was pressed, and every report's IR bytes were then `ff` with the camera on (owner: "i have to keep clicking sync"). With the remote synced to the bar in mode 4 they were still on after 5 minutes (owner). At sensitivity 3 the spots came only at odd angles; at **1** both stayed through wide sweeps for the whole recording, and held still they moved about 2 points in 1,024 (owner: "seems to work bes on 1"). The camera's picture is mirrored across but not up and down; the pointer's first version flipped both, and the fix was confirmed by the owner ("all good") |
| 7 | The Nunchuk pulled out and plugged back in is noticed and set up again | |
| 8 | Data reports arrive with Linux's `hid-wiimote` driver loaded (if not: the blacklist, README step 4, and the result after it) | **Yes, no blacklist needed.** About 100 reports a second of 0x37. The driver probes the remote on its own (a read of the extension ID, and a write and read answered with error 7, its MotionPlus check); the page's set-up retries a refused write, so a collision does not stop the camera |
| 9 | After the remote switches itself off, pressing a button reconnects it (or the red button is needed) | |
| 10 | The DolphinBar's pass-through (mode 4) offers a Nintendo device over USB on Linux | **Yes; this is the set-up to use.** In mode 4 Linux sees the bar as `057E:0306` on USB ("HJZ Mayflash Wiimote PC Adapter") with four HID slots (`hid-generic`, not `hid-wiimote`), and the udev rule already grants access. With the remote synced to the bar, Chrome opened slot 1 and buttons, Nunchuk and camera all read as over Bluetooth, with no Bluetooth setting needed (owner: "looks like its working great"). While the remote was still on the PC's Bluetooth, the slot was empty and the first write failed with `NotAllowedError: Failed to write the report` |
| 11 | The battery value with fresh or part-used batteries (to set the scale) | **111** with the owner's part-used batteries (status report `00001a00006f`). The scale's top is still unknown |

## Recorded reports

Five recordings were pasted in chat (button presses, motion and light positions only). Four of their reports are
unit tests in `web/player/src/wii/protocol.test.ts`: two steady spots at sensitivity 1, one spot out of view, none,
and a status report. WR2 records a fresh set for the pointer's smoothing.
