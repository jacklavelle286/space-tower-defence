# Scope: play with a Wii Remote and Nunchuk on the television (WR stage)

Status: decisions WD1–WD9 **[CONFIRMED by owner, 2026-12-10]** ("all as recommended, build the test page now"); the
design details stay **[PROPOSAL]** until each phase's gate. Written 2026-12-10 at the owner's ask, for the
family edition only: "i would like to be able to connect a wii remote and nunchuk and play the game through a connected
wii remote and through the television (hdmi)". ADR-0064 records the decisions.

## 1. Goal

A child sits on the sofa and plays the whole player app on the family television with a Wii Remote and a Nunchuk:
choosing a profile, the menus, the tower defence game, every learning activity and the mini games. The remote points
at the screen, its buttons and the Nunchuk's stick do the rest, and the screen is sized to be read from across the room.
A grown-up turns this on or off in Settings.

What the owner has said **[CONFIRMED by owner, 2026-12-10]**:

| Question | Answer |
|---|---|
| Which branch | `family` only ("idea for only the family branch") |
| Which computer | The Linux Mint PC this repo is worked on, connected to the television by HDMI ("yes") |
| Which remote | A standard Wii Remote, not the Plus ("pretty sure it's standard") |
| Pointing | Yes: "i would like o use the sensor bar and the buttons (and a nunchuk) but we can come up with all the button mapping later" |
| Sensor bar | A Mayflash W010 DolphinBar (USB), ordered, "it will arrive today" |
| How much of the app | "full functionality across the web app" |
| How it is turned on | "i could go to settings and toggle wii remote mode enabled / disabled" |

## 2. What was checked on the PC

Read-only checks on 2026-12-10 **[VERIFIED: `/etc/os-release`, `modinfo`, `bluetoothctl --version`,
`google-chrome --version`, `/sys/class/bluetooth`, `ls -l /dev/hidraw*`]**:

| Needed | Found |
|---|---|
| Operating system | Linux Mint 22.3, kernel 7.0 |
| The kernel's Wii Remote driver (`hid-wiimote`) | Present |
| A Bluetooth adapter | Present (`hci0`) |
| Bluetooth software (BlueZ) | 5.72 |
| A browser with WebHID | Google Chrome 157 |
| Permission for Chrome to open a controller | **Missing**: `/dev/hidraw*` is `root` only (`crw-------`), so Chrome, running as the user, cannot open the remote until a permission rule is added (§5.1) |

## 3. How it works: all in the browser

Nothing changes on the server: no API route, no data, no infrastructure, no change to the game's rules
**[PROPOSAL]**. The remote talks to Chrome on the PC; the player app reads it and turns it into the same actions the
keyboard and mouse already give.

```
Wii Remote + Nunchuk --Bluetooth--> DolphinBar, mode 4 --USB--> the PC (Linux) --hidraw--> Chrome (WebHID) --> the player app
                                     (also the infrared lights the remote's camera sees)              |
                     pointer: an on-screen cursor; A presses what it is over  <-----------------------+
                     stick and buttons: move the highlight, choose, go back, the battlefield's actions
```

- **WebHID** lets a web page read a controller directly. It is in Chrome and Edge only, needs HTTPS (the family site
  has it) and a press on a button the first time, when Chrome asks which device to allow
  ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebHID_API)). After that the page can reopen the same remote
  on later visits without asking (`navigator.hid.getDevices()`).
- **The site allows WebHID already** [VERIFIED 2026-12-10, `infrastructure/main/main.tf`]: the CloudFront response
  headers set no `Permissions-Policy`, and the browser's default lets the site's own pages use WebHID. The
  Content-Security-Policy does not cover WebHID.
- **The remote's data format** is not published by Nintendo; it was worked out and written up by the WiiBrew community
  ([WiiBrew: Wiimote](https://wiibrew.org/wiki/Wiimote)): the buttons, the Nunchuk (an extension read through the
  remote's registers) and the infrared camera (switched on by writing to its registers, then reporting up to four
  bright spots). The app reads this itself; no library is needed. [`browser-wii-remote`](https://www.npmjs.com/package/browser-wii-remote)
  exists on npm but nothing shows it reads the Nunchuk, so it is not used [PROPOSAL].
- **Pointing** comes from the remote's own camera, which sees the two groups of infrared lights in the sensor bar and
  reports where they are. **The DolphinBar in mode 4** [VERIFIED, WR0 2026-12-11; changes WD6, see §6] is both the
  lights and the remote's connection: the remote syncs to the bar, and the bar passes its reports through to the PC
  over USB as a Nintendo device (`057e:0306`, four slots), so the app's code is the same as over Bluetooth and no
  Bluetooth setting is needed. Older reports said this did not work on Linux
  ([Dolphin forum](https://forums.dolphin-emu.org/Thread-mayflash-dolphinbar-on-linux?pid=447503), 2016–2019); on
  this PC it did. The bar's lights also stay on only while a remote is synced to it, so with the remote on the PC's
  Bluetooth they went out. Its other modes are a fixed mouse-and-keyboard (the bar decides which button does what:
  [RetroArch #9732](https://github.com/libretro/RetroArch/issues/9732)), not used.
- **The existing keyboard play is the base.** The battlefield already has a full keyboard map
  (`web/player/src/hud/battlefieldKeys.ts`: a tower by its letter, the arrow keys between pads, U upgrade, X send home,
  T aim, 1–3 powers, Space pause, F speed, R ready, Esc, ? for the keys), and every screen and mini game is
  playable by keys alone (MG8, Phase 68). The remote is a new way of giving those same actions, so the rules and the
  screens' logic do not change.
- **Not fake key presses.** A key press made by a script does not move the focus or press a button in a browser, so
  the remote does not pretend to be a keyboard. It calls the app's actions directly: move the highlight to the nearest
  button in a direction, press the highlighted button, go back, and on the battlefield the same `KeyAction`s the keys
  produce. The pointer finds what it is over and presses it; on the battlefield's canvas it sends the pointer events
  the scene already handles [UNVERIFIED that Phaser accepts them from a script; checked in WR2].

## 4. What the child and the grown-up see

**Settings, "Wii Remote"** (a new section beside Sound) **[PROPOSAL]**:
- One switch, **Wii Remote mode**, off by default. It is remembered on this computer only (in the browser's local
  storage, as the sound settings are: `web/player/src/sound/board.ts`), so a tablet or laptop on the same account is
  unchanged.
- Switching it on also turns on **TV sizing** (WD3): bigger text and buttons, a thick highlight on what is chosen,
  and the cursor drawn large.
- A **Connect Wii Remote** button (Chrome asks which device, once), a line saying whether a remote is connected, and
  short steps when it is not ("Press 1 and 2 on the remote together…"). In a browser without WebHID the section says
  it needs Chrome or Edge.

**While playing**:
- A large cursor follows the remote when it points at the screen; it fades when the remote points away, and the
  highlight takes over for the stick and the buttons.
- The highlight moves to the nearest button in the direction pushed, on every screen, so nothing needs a mouse.
- A small sign appears when the remote disconnects or its battery is low (the remote reports its battery).

**A starting button map**, to be settled with the remote in hand in WR1 (the owner: "we can come up with all the
button mapping later") **[PROPOSAL]**:

| Control | Starting idea |
|---|---|
| Point + **A** | Press what the cursor is over (a button, a pad, an answer, a letter alien, a card) |
| **A** (not pointing) | Press what is highlighted |
| **B** (the trigger underneath) | Back, or cancel, as Esc does |
| Nunchuk stick, or the D-pad | Move the highlight; on the battlefield, between pads as the arrow keys do |
| Nunchuk **C** / **Z** | The battlefield's shop: next tower / place it (to be settled) |
| **1** / **2** | Powers, or upgrade and send home (to be settled) |
| **+** / **−** | Speed up / pause (to be settled) |
| **Home** | Pause and show the game's menu |

## 5. One-off set-up on the PC (the owner runs it)

These change the PC, not the project, so the owner runs them; Claude writes them into the repo and explains each line.

1. **A permission rule** (`tools/wii/60-wii-remote.rules`, copied to `/etc/udev/rules.d/` with `sudo`; steps in [tools/wii/README.md](../../tools/wii/README.md)) that lets the
   logged-in user open Nintendo controllers only (vendor `057e`, products `0306` the standard remote and `0330` the
   Plus) through `hidraw`, over Bluetooth and USB. The exact rule is tested in WR0.
2. **The DolphinBar in mode 4**, centred above or below the television, and the remote **synced to the bar** (the
   bar's sync button, then the red one inside the remote's battery cover) [VERIFIED, WR0 2026-12-11]. Its lights
   stay on while the remote is synced, and the camera works best at sensitivity 1 with it. A remote connects to one
   thing at a time, so it must not also be connected to the PC's Bluetooth.
3. **The fallback, Bluetooth to the PC**, only for trying the buttons without the bar: it needs the Bluetooth setting
   `ClassicBondedOnly=false` in `/etc/bluetooth/input.conf`, without which Linux refuses the remote
   (`Rejected connection from !bonded device`). That setting reopens CVE-2023-45866 (a nearby device posing as a
   keyboard) while the PC's Bluetooth is on, so with the bar it is put back. Steps and the undo in the README.
4. **Only over Bluetooth, and only if needed**: stop the kernel's `hid-wiimote` driver claiming the remote (a
   one-line `modprobe` blacklist). Not needed in WR0: Chrome read the remote with the driver loaded, and over the
   bar Linux uses its plain HID driver [VERIFIED, WR0 2026-12-11].

## 6. Decisions for the owner (one recommendation each)

| # | Decision | Recommendation |
|---|---|---|
| WD1 | Build on `family` only; never `dev`, never merged | **Yes** [CONFIRMED by owner, 2026-12-10] |
| WD2 | All in the browser (WebHID in Chrome); no server, API, data, infrastructure or game-rule change | **Yes** |
| WD3 | One switch, "Wii Remote mode", remembered on this computer, that also turns on TV sizing | **Yes**: from the sofa the two always go together; a second switch is one more thing to remember |
| WD4 | The player app only; the admin stays mouse and keyboard | **Yes**: writing questions with a remote would be slow |
| WD5 | One remote at a time (one child plays) | **Yes** for this stage; a second remote is a later idea |
| WD6 | The app reads the remote itself (buttons, Nunchuk, camera); the remote connects **through the DolphinBar in mode 4**, which is also the light; Bluetooth to the PC is the fallback | **Yes** [changed after WR0, 2026-12-11: confirmed as "the DolphinBar is a light; its pass-through mode is only tried"; WR0 found the pass-through works and the lights stay on only with a remote synced to the bar. Change confirmed by the owner at the WR0 gate, 2026-12-11] |
| WD7 | The button map is settled with the remote in hand in WR1; §4's table is the starting point | **Yes** |
| WD8 | The Settings section is open to the child, not behind "For grown-ups" | **Yes**: the switch is harmless (it changes the sizing and the input, nothing saved); the resets stay behind the gate when UX5 builds it |
| WD9 | Each phase that changes the player ships in a family release the owner dispatches, as before | **Yes** |

## 7. Phases

Each phase is one gate, as before (build, run every local check, commit, push, CI green, gate summary, stop).

| Phase | What | Exit criteria |
|---|---|---|
| **WR0** | This scope and ADR-0064. Then the hardware check: the permission rule (§5), a test page on the player's dev server only (`wii-test.html`, like the other preview pages, never in the build) that connects to the remote and shows its buttons, the Nunchuk's stick and buttons, the camera's spots and the battery. The owner pairs the remote and runs it with the DolphinBar; results and a few recorded reports (no personal data) go in `docs/validation/wr0-wii-hardware.md` | The owner answers §6. On the PC: the remote connects in Chrome; all buttons, the Nunchuk and the camera read; the `hid-wiimote` question and the DolphinBar's pass-through answered; reconnecting after the remote sleeps tried |
| **WR1** | The Settings section and the switch; TV sizing; connecting and reconnecting; the highlight moved by the stick and D-pad on every player screen; A, B and Home; the battlefield's actions from the buttons. The button map settled with the owner | Every keyboard journey has a remote twin, driven by a fake remote in Playwright, that finishes the same; axe clean with TV sizing; the switch off changes nothing (the existing journeys pass unchanged) |
| **WR2** | Pointing: the camera's spots to a cursor (the two lights' midpoint, the remote's roll corrected, smoothed so it does not shake), point and A on every screen and on the battlefield's pads | A pointed press reaches every button and pad in the journeys; the cursor holds still within a small distance when the remote is held still (measured from recorded reports) |
| **WR3** | The mini games and the learning panel's remote details (Alien Match's grid, Word Lab's letters, PUNCTUATE's gaps, put in order), the low-battery and disconnect signs; a playtest on the television with the children | The playtest notes answered |

**Order** [PROPOSAL; the owner chooses]: WR0's hardware check as soon as the remote and the bar are here, since it
needs only the test page; WR1 onwards after UX3, so the admin's UI work stays in one piece.

## 8. How it is tested

- **The decoders are plain functions** (a report's bytes in, buttons, stick, spots out), tested with reports recorded
  from the real remote in WR0 and with the formats in WiiBrew.
- **A fake remote** stands in for `navigator.hid` in unit tests and in Playwright (an init script), so CI needs no
  hardware and every journey can be played "by remote".
- **The owner tests on the television** at each gate: the fake remote cannot show whether the pointer feels right.

## 9. Risks

| Risk | Answer |
|---|---|
| Chrome on Linux cannot open the remote | Settled in WR0: it opens through the DolphinBar (mode 4) and over Bluetooth |
| The kernel's driver and the app fight over the remote | Tried in WR0; a one-line blacklist (§5.3) if so |
| The pointer shakes or drifts | Smoothing and a dead zone in WR2, tuned from recorded reports; the stick and buttons work without pointing |
| A child swings the remote into the television | The wrist strap on, a line in the Settings steps |
| The remote sleeps or its batteries run out mid-game | The game pauses on a disconnect (the existing pause), and a sign says to press 1 and 2 |
| Chrome or the browser's WebHID support changes | The switch off brings back the mouse and keyboard; nothing else depends on the remote |
| The TV sizing breaks a layout | Axe and the journeys run with TV sizing at 1920×1080; screenshots in each gate |

## 10. Out of scope

The admin site (WD4), two remotes at once (WD5), motion controls (swinging or tilting the remote), the remote's
speaker and rumble (possible later, not needed to play), the Wii Remote Plus's motion sensor, other controllers
(Xbox, PlayStation, Switch), and anything on `dev`.
