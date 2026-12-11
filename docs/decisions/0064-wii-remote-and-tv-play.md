# 0064. Play the family edition with a Wii Remote and Nunchuk on the television, read in the browser
Status: Accepted (WD1–WD9 confirmed by the owner 2026-12-10, "all as recommended"; WR0 gate approved and WD6's change confirmed 2026-12-11, "approved, start WR1 now") · Date: 2026-12-10

Context: The owner, 2026-12-10, for the family branch only: "i would like to be able to connect a wii remote and
nunchuk and play the game through a connected wii remote and through the television (hdmi)", with the sensor bar,
"full functionality across the web app", and a switch in Settings. The PC is the Linux Mint 22.3 machine the repo is
worked on, connected to the television; it has the kernel's `hid-wiimote` driver, a Bluetooth adapter, BlueZ 5.72 and
Chrome 157, but `/dev/hidraw*` is root-only [VERIFIED 2026-12-10, read-only checks]. A Mayflash DolphinBar (USB) is
the sensor bar. The player is already playable by keys alone (Phases 31, 68, MG8). The site sends no
`Permissions-Policy`, so WebHID is allowed on its own pages [VERIFIED, `infrastructure/main/main.tf`]. Details in
[scope-wii-remote.md](../plan/scope-wii-remote.md).

Decision [CONFIRMED by owner, 2026-12-10, for WD1–WD9; the design details are PROPOSAL until each phase's gate]:
- **Where**: `family` only, never `dev` (WD1); the player app only, not the admin (WD4); one remote at a time (WD5).
- **How**: Chrome's WebHID reads the remote, the Nunchuk and the infrared camera directly, from the format documented
  by WiiBrew; no library, and no server, API, data, infrastructure or game-rule change (WD2, WD6). The remote moves
  the highlight and presses buttons itself, and the pointer presses what it is over. For the stick, A and B it
  first sends the matching key (an arrow, Enter, Esc) to what has the highlight, so a screen's own key handling
  (the battlefield's pads, a slider, a dialog's Esc) works unchanged; its other buttons call the battlefield's
  `KeyAction`s ([scope §4.1](../plan/scope-wii-remote.md#41-how-the-remote-drives-the-screens-wr1)). [Changed in
  WR1, 2026-12-11, confirmed by the owner at the WR1 gate the same day: was "the remote does not fake key presses: it calls the app's own
  actions". A sent key reaches the app's handlers only, never the browser's own actions, which the remote does.] The remote connects through the DolphinBar in mode 4,
  which passes it to the PC over USB and is also the light; Bluetooth to the PC is the fallback (WD6 as changed after
  WR0 found this works; confirmed by the owner at the WR0 gate, 2026-12-11).
- **Switch**: one "Wii Remote mode" in Settings, off by default, remembered on this computer, which also turns on TV
  sizing (WD3); open to the child (WD8).
- **The PC**: a udev rule and, if needed, a `hid-wiimote` blacklist, written by Claude in `tools/wii/` and installed
  by the owner.
- **Phases** WR0 (this scope, the hardware check with a dev-only test page), WR1 (switch, TV sizing, stick and
  buttons, the button map settled with the owner, WD7), WR2 (pointing), WR3 (mini games, playtest). Releases are
  family releases the owner dispatches (WD9).

Consequences: Works in Chrome and Edge only; other browsers show the section as unavailable. Every keyboard journey
gets a twin played by a fake remote. The owner tests the feel on the television at each gate. If WebHID cannot open
the remote on Linux, WR0 finds it before any app code is written.
