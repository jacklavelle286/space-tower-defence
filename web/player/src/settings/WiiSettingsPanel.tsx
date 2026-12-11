// Wii Remote mode in Settings (WR1; ADR-0064, WD3, WD8): one switch, open to the child, that also turns on TV sizing,
// a Connect button for Chrome's device chooser, a line saying what the remote is doing, and (WR2) where the sensor bar
// is, so the pointer knows where the screen is.
import { useState, useSyncExternalStore } from "react";
import { COPY } from "../copy/en-GB";
import type { RemoteService, RemoteStatus } from "../wii/service";
import { remoteMode } from "../wii/remoteMode";

export function WiiSettingsPanel({ service = remoteMode }: { service?: RemoteService }) {
  const status = useSyncExternalStore(service.subscribe, () => service.status);
  const bar = useSyncExternalStore(service.subscribe, () => service.bar);
  const [failed, setFailed] = useState(false);
  const copy = COPY.wii;
  const supported = status.kind !== "unsupported";

  async function connect() {
    setFailed(false);
    try {
      await service.connect();
    } catch {
      setFailed(true);
    }
  }

  return (
    <section className="panel" aria-labelledby="wii-heading">
      <h2 id="wii-heading">{copy.heading}</h2>
      {supported ? (
        <>
          <p className="settings-sound">
            <label>
              <input type="checkbox" checked={service.enabled} onChange={(e) => void service.setEnabled(e.target.checked)} /> {copy.switch}
            </label>
          </p>
          <p className="reason">{copy.hint}</p>
          {service.enabled ? (
            <>
              <p role="status">{statusLine(status)}</p>
              <p>
                <button type="button" className="btn btn-small" onClick={() => void connect()}>
                  {copy.connect}
                </button>
              </p>
              {failed ? <p className="reason">{copy.connectFailed}</p> : null}
              <fieldset className="settings-bar">
                <legend>{copy.barQuestion}</legend>
                {(["below", "above"] as const).map((place) => (
                  <label key={place}>
                    <input type="radio" name="wii-bar" checked={bar === place} onChange={() => service.setBar(place)} />{" "}
                    {place === "below" ? copy.barBelow : copy.barAbove}
                  </label>
                ))}
              </fieldset>
            </>
          ) : null}
        </>
      ) : (
        <p className="reason">{copy.unsupported}</p>
      )}
    </section>
  );
}

function statusLine(status: RemoteStatus): string {
  const s = COPY.wii.status;
  switch (status.kind) {
    case "connected": {
      const line = status.nunchuk ? s.connectedNunchuk : s.connected;
      return status.batteryLow ? `${line} ${s.batteryLow}` : line;
    }
    case "connecting":
      return s.connecting;
    case "asleep":
      return s.asleep;
    default:
      return s.waiting;
  }
}
