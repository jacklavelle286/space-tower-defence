# Wii Remote: one-off set-up on the PC (WR0)

For the hardware check in [scope-wii-remote.md](../../docs/plan/scope-wii-remote.md) §5 and §7. These steps change the
PC, not the project, so the owner runs them. Nothing here touches AWS or the family site.

## 1. Let Chrome open the remote (once)

Linux lets only root open controllers directly (`/dev/hidraw*` is `crw-------`), and Chrome runs as you.
[60-wii-remote.rules](60-wii-remote.rules) gives the person logged in at the PC access to Nintendo remotes only.

```sh
sudo cp tools/wii/60-wii-remote.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
sudo udevadm trigger
```

The rule applies when the device appears, so plug in the bar or connect the remote (step 2) after installing, or
unplug and replug it.

To check: with the remote connected, `ls -l /dev/hidraw*` shows a `+` at the end of one line's permissions
(`crw-------+`), and `getfacl` on that file names you. To undo: `sudo rm /etc/udev/rules.d/60-wii-remote.rules`.

## 2. Connect the remote through the DolphinBar (mode 4)

What worked on 2026-12-11 (WR0, [results](../../docs/validation/wr0-wii-hardware.md)): the bar passes the remote
through to the PC over USB, so no Bluetooth set-up is needed, and its lights stay on for as long as a remote is
synced to it.

1. Plug the DolphinBar into a USB port and sit it centred just above or below the screen.
2. Press its **MODE** button until **light 4** is on. Linux then sees it as a Nintendo device (`057e:0306`, "HJZ
   Mayflash Wiimote PC Adapter") with four slots, one per remote; the udev rule (step 1) already covers it.
3. Press the bar's **SYNC** button, then the red **SYNC** button inside the remote's battery cover. The remote's
   light 1 stays on when it has joined the bar.

A remote connects to one thing at a time. If it is still connected to the PC's Bluetooth, the bar's slot stays
empty and Chrome says `NotAllowedError: Failed to write the report`: disconnect it from Bluetooth
(`bluetoothctl disconnect <address>`, or Mint's Bluetooth window) and sync it to the bar again.

In modes 1 to 3 the bar is a mouse and keyboard (modes 1 and 2) or something Chrome cannot use as a remote, and its
lights go out a short time after its sync button is pressed unless a remote is synced to it. Use mode 4.

**Undo the Bluetooth setting from the first try**, if it was changed (it is not needed with the bar in mode 4, and
it reopens CVE-2023-45866, where someone in Bluetooth range pretends to be a keyboard and types into the PC):

```sh
sudo sed -i 's/^ClassicBondedOnly=false/#ClassicBondedOnly=true/' /etc/bluetooth/input.conf
sudo systemctl restart bluetooth
```

### Fallback: the PC's own Bluetooth

Only if the bar is not to hand. Linux's Bluetooth refuses a controller that has not completed a full pairing
("bonded"), and the Wii Remote does not complete one reliably (the log says
`hidp_add_connection() Rejected connection from !bonded device`), so it needs the setting the undo above restores:

```sh
sudo sed -i 's/^#ClassicBondedOnly=true/ClassicBondedOnly=false/' /etc/bluetooth/input.conf
sudo systemctl restart bluetooth
```

Then, one command at a time (pasting several at once garbles them):

```sh
bluetoothctl
  scan on
  # Press the red SYNC button inside the battery cover; the lights blink for about 20 seconds.
  connect <address>      # the remote's address, shown by scan as "Nintendo RVL-CNT-01"
  scan off
  quit
```

Light 1 stays on when it has connected. If a PIN box appears from Mint's Bluetooth icon, cancel it: `pair` is not
needed. The bar still has to be lit for pointing, which in modes 1 to 3 needs a remote synced to it, so this is
for trying the buttons only.

## 3. Run the test page

```sh
cd web && npm run dev -w player
```

Open <http://localhost:5173/wii-test.html> in **Google Chrome**, press **Connect a Wii Remote** and choose the
Nintendo device. With the bar in mode 4, Chrome may list it once per slot: choose the first, which is slot 1, where
the first remote synced to the bar sits (on 2026-12-11 the remote was in slot 1). Plug in the Nunchuk. The page sets the camera to sensitivity 1, which worked best with this bar; its
sensitivity buttons try the others. Sit 1.5-3 m back.

What to try, and tell Claude what you see:
1. Every button on the remote, and C, Z and the stick on the Nunchuk.
2. Point at the DolphinBar: two spots in the camera box, and the yellow dot following where you point.
3. Pull the Nunchuk out and plug it back in.
4. Leave the remote untouched until it switches itself off, then press a button: does it come back by itself?
5. Press **Copy the last 300 reports** while pressing a few buttons and pointing, and paste the result to Claude
   (button presses and light positions only; nothing personal).

## 4. Only if the page shows "No data reports from the remote"

Over Bluetooth only (over the bar, Linux uses its plain HID driver). Linux's own Wii Remote driver (`hid-wiimote`) may be holding the remote. Stop it loading, then reconnect the remote:

```sh
echo "blacklist hid_wiimote" | sudo tee /etc/modprobe.d/blacklist-wiimote.conf
sudo modprobe -r hid_wiimote
```

To undo: `sudo rm /etc/modprobe.d/blacklist-wiimote.conf`, then `sudo modprobe hid_wiimote`.

## 5. Play on the television (WR1)

The test page is no longer needed. With the bar in mode 4 and the remote synced to it, as in step 2:

1. Open the game in **Google Chrome** on the PC, full screen on the television (F11), and sign in as usual.
2. **Settings**, then tick **Wii Remote mode**. Everything gets a quarter bigger and the highlight a thick blue ring.
3. Press **Connect a Wii Remote** and choose the Nintendo device (the first, slot 1). Chrome remembers it: after
   this, the game finds the remote by itself each time it opens, with no button to press.
4. The line under the switch says what the remote is doing: waiting for it, connecting, connected (with or without
   the Nunchuk), asleep, or batteries low.

Then try, and tell Claude what you see (the sheet is [docs/validation/wr1-wii-tv.md](../../docs/validation/wr1-wii-tv.md)):
1. **Every screen by the remote**: the stick or the + pad moves the highlight, A presses, B goes back. The keys
   card (**Home** on the battlefield, or **?**) lists every button.
2. **A game**: Z chooses the next astronaut you can buy, A places it on the highlighted pad, C starts the wave,
   1 upgrades, 2 sends home, + changes the speed, − pauses. An activity's answers by the stick and A.
3. **Pull the Nunchuk out and plug it back in**: the line in Settings changes, and the stick works again.
4. **Leave the remote until it switches itself off** (how long that takes through the bar is not known; if it is
   still on after 10 minutes, switch it off with its power button), then press a button. The game tries to wake
   it every second; say whether it came back by itself or needed 1 and 2 (or the red button).
5. **Sound with the remote only**: open the game, use only the remote (no mouse or keyboard), and say whether the
   sound effects play. Chrome may hold sound back until a mouse click or key press on the page.
6. **The sizes**: is the text readable from the sofa, and does anything not fit on the screen?

### Pointing (WR2)

With the remote pointed at the screen, a yellow ring follows it. Settings asks where the sensor bar is (above or
below the screen): set it first. Then try, and tell Claude what you see (the sheet is
[docs/validation/wr2-wii-pointing.md](../../docs/validation/wr2-wii-pointing.md)):
1. **Point at buttons**: the highlight jumps to what the ring is on; A presses it. On the battlefield, point at a
   shop card, then a pad, and press A for each.
2. **Hold still**: does the ring stay still when you hold the remote still? Is it too slow or too fast to follow
   your hand? Can you reach all four corners of the screen without the ring vanishing?
3. **Comet Burst**: choose it, point along the path, and the dashed ring follows; A drops it.
4. **Scrolling**: on Settings at the television's size, hold the ring at the bottom edge and the page scrolls. Or
   hold **Z** and push the Nunchuk's stick down or up: the further you push, the faster it goes. The highlight stays
   on screen.

**Recordings for the smoothing** (optional since the WR2 gate: the owner checked the stillness by eye; useful if
the ring ever shakes). On <http://localhost:5173/wii-test.html>
(the dev server), press Connect, then for each, press **Copy the last 300 reports** and paste the result to Claude:
1. The remote resting on a table or cushion, pointed at the screen, untouched for 5 seconds.
2. The remote held in your hand, pointed at the middle of the screen, as still as you can for 5 seconds.

To go back to the mouse and keyboard, untick **Wii Remote mode**: the remote then does nothing and the sizes return
to normal.
