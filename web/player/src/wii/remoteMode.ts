// The page's one Wii Remote mode (WR1), made when the app starts, like the sound board (sound/board.ts). With the
// switch on, the remote's commands and its pointer (WR2) act on the page (drive.ts) and the page gets TV sizing (the `tv` class on <html>,
// global.css; WD3).
import { pointTo, runCommand } from "./drive";
import { RemoteService } from "./service";
import { webHid } from "./webhid";

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const remoteMode = new RemoteService({
  hid: webHid(),
  storage: safeStorage(),
  onCommand: (command) => runCommand(command),
  onPointer: (point) => pointTo(point),
});

/** TV sizing follows the switch. Call once when the page starts. */
export function startRemoteMode(root: HTMLElement = document.documentElement): void {
  const apply = () => root.classList.toggle("tv", remoteMode.enabled);
  apply();
  remoteMode.subscribe(apply);
  void remoteMode.resume();
}
