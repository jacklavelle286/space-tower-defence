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

## 2. Pair the remote with the PC's Bluetooth (once)

Not with the DolphinBar's own sync button: a remote connects to one thing at a time.

```sh
bluetoothctl
  power on
  scan on
  # Open the battery cover and press the red SYNC button; the lights blink.
  # Wait for "Nintendo RVL-CNT-01" and its address (six pairs of letters and numbers), then:
  pair <address>
  trust <address>
  connect <address>
  scan off
  quit
```

Mint's Bluetooth window can do the same. Once trusted, pressing a button on the remote may be enough to reconnect it
later [UNVERIFIED: the test records whether it is, or whether the red button is needed each time].

## 3. Run the test page

```sh
cd web && npm run dev -w player
```

Open <http://localhost:5173/wii-test.html> in **Google Chrome**, press **Connect a Wii Remote** and choose the Nintendo
remote. Plug in the Nunchuk, plug the DolphinBar into a USB port and sit it centred above or below the screen.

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
