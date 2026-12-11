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

The rule applies when the remote connects, so connect it (step 2) after installing, or disconnect and reconnect it.

To check: with the remote connected, `ls -l /dev/hidraw*` shows a `+` at the end of one line's permissions
(`crw-------+`), and `getfacl` on that file names you. To undo: `sudo rm /etc/udev/rules.d/60-wii-remote.rules`.

## 2. Connect the remote to the PC's Bluetooth

What worked on 2026-12-11 (WR0, [results](../../docs/validation/wr0-wii-hardware.md)). Not with the DolphinBar's own
sync button: a remote connects to one thing at a time.

**Once, a Bluetooth setting.** Linux's Bluetooth refuses a controller that has not completed a full pairing
("bonded"), and the Wii Remote does not complete one reliably. The log said
`hidp_add_connection() Rejected connection from !bonded device`. This lets it connect:

```sh
sudo sed -i 's/^#ClassicBondedOnly=true/ClassicBondedOnly=false/' /etc/bluetooth/input.conf
sudo systemctl restart bluetooth
```

The trade-off: the check was added in 2023 for CVE-2023-45866, where someone in Bluetooth range pretends to be a
keyboard and types into the PC. With it off, that is possible again while the PC's Bluetooth is on. To undo:
`sudo sed -i 's/^ClassicBondedOnly=false/#ClassicBondedOnly=true/' /etc/bluetooth/input.conf`, then restart bluetooth.

**Each time** (one command at a time; pasting several at once garbles them):

```sh
bluetoothctl
  scan on
  # Press the red SYNC button inside the battery cover; the lights blink for about 20 seconds.
  connect <address>      # the remote's address, shown by scan as "Nintendo RVL-CNT-01"
  scan off
  quit
```

Light 1 stays on when it has connected (Linux's own Wii driver turns it on). If a PIN box appears from Mint's
Bluetooth icon, cancel it: the PIN is not something you can type. `pair` is not needed, and pairing then pressing
a button to reconnect asked for that PIN.

## 3. Run the test page

```sh
cd web && npm run dev -w player
```

Open <http://localhost:5173/wii-test.html> in **Google Chrome**, press **Connect a Wii Remote** and choose the Nintendo
remote. Plug in the Nunchuk, plug the DolphinBar into a USB port and sit it centred above or below the screen.

**The DolphinBar's lights** were off until it was put in **mode 1** (MODE button until light 1) and its own sync
button was pressed once; then the camera saw two spots. The remote stays connected to the PC, so the bar's mouse
feature does not move the cursor. (A phone camera did not show the bar's infrared on this occasion.)

What to try, and tell Claude what you see:
1. Every button on the remote, and C, Z and the stick on the Nunchuk.
2. Point at the DolphinBar: two spots in the camera box, and the yellow dot following where you point.
3. Pull the Nunchuk out and plug it back in.
4. Leave the remote untouched until it switches itself off, then press a button: does it come back by itself?
5. Press **Copy the last 300 reports** while pressing a few buttons and pointing, and paste the result to Claude
   (button presses and light positions only; nothing personal).
6. Optional: the DolphinBar's pass-through. Press its MODE button until light 4 is on, sync the remote to the bar
   (the bar's sync button, then the remote's red button), and press Connect again: does Chrome offer a Nintendo
   device over USB? Afterwards, pair the remote with the PC again (step 2).

## 4. Only if the page shows "No data reports from the remote"

Linux's own Wii Remote driver (`hid-wiimote`) may be holding the remote. Stop it loading, then reconnect the remote:

```sh
echo "blacklist hid_wiimote" | sudo tee /etc/modprobe.d/blacklist-wiimote.conf
sudo modprobe -r hid_wiimote
```

To undo: `sudo rm /etc/modprobe.d/blacklist-wiimote.conf`, then `sudo modprobe hid_wiimote`.
