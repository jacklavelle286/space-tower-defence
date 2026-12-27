// WR3 (scope §4): a small sign, on every screen while Wii Remote mode is on, when the remote has gone to sleep or out
// of reach (after it was connected on this page), or when its batteries are nearly empty. It says what to do; it never
// takes the highlight. The battlefield pauses itself on the same change (BattlefieldControls).
import { useEffect, useRef, useSyncExternalStore } from "react";
import { COPY } from "../copy/en-GB";
import { remoteMode } from "./remoteMode";
import type { RemoteService, RemoteStatus } from "./service";

/** What the sign says for a status, or null for none. `seen`: a remote was connected on this page. */
export function signOf(status: RemoteStatus, seen: boolean): string | null {
  if (status.kind === "connected") return status.batteryLow ? COPY.wii.sign.battery : null;
  if (status.kind === "asleep") return COPY.wii.sign.asleep;
  if (status.kind === "waiting" && seen) return COPY.wii.sign.gone;
  return null;
}

export function RemoteSign({ service = remoteMode }: { service?: RemoteService }) {
  const status = useSyncExternalStore(service.subscribe, () => service.status);
  const words = service.enabled ? signOf(status, service.seen) : null;
  return (
    <p className="wii-sign" role="status" hidden={words === null}>
      {words}
    </p>
  );
}

/** Calls `onDrop` when a connected remote goes to sleep or out of reach (WR3: a game pauses then, scope §9). */
export function useRemoteDropped(service: Pick<RemoteService, "subscribe" | "status"> | undefined, onDrop: () => void): void {
  const latest = useRef(onDrop);
  useEffect(() => {
    latest.current = onDrop;
  });
  useEffect(() => {
    if (service === undefined) return;
    let was = service.status.kind;
    return service.subscribe(() => {
      const now = service.status.kind;
      if (was === "connected" && (now === "asleep" || now === "waiting")) latest.current();
      was = now;
    });
  }, [service]);
}
