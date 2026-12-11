// DEVELOPMENT ONLY (WR0, scope-wii-remote.md §7): the Wii Remote hardware check. Served by `npm run dev -w player` at
// /wii-test.html; that page is not a build input, so this never reaches dist/. It connects to a remote through WebHID
// and shows its buttons, the Nunchuk, the camera's light spots and the battery, the set-up steps as they happen, and
// a button that copies the last 300 raw reports for docs/validation/wr0-wii-hardware.md (they hold button presses
// and light positions only). The PC's one-off set-up is in tools/wii/README.md.
import { type CSSProperties, StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { BUTTON_NAMES, NINTENDO_VENDOR_ID, type IrSpot } from "../wii/protocol";
import { WiiRemote, type RemoteState } from "../wii/remote";
import { webHid, type HidDevice } from "../wii/webhid";

const CAMERA_W = 1024;
const CAMERA_H = 768;
const SCALE = 0.4;

const panel: CSSProperties = { background: "#20234a", borderRadius: 12, padding: 16, margin: "12px 0" };
const hex4 = (n: number) => `0x${n.toString(16).padStart(4, "0")}`;

function describeError(error: unknown): string {
  const text = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  if (/open/i.test(text)) {
    return `${text} Chrome could not open the remote. Has the permission rule been installed (tools/wii/README.md, step 1), and the remote reconnected since?`;
  }
  return text;
}

function WiiTest() {
  const hid = webHid();
  const [device, setDevice] = useState<HidDevice | null>(null);
  const [state, setState] = useState<RemoteState | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [now, setNow] = useState(() => performance.now());
  const remote = useRef<WiiRemote | null>(null);
  const latest = useRef<RemoteState | null>(null);
  const starting = useRef(false);

  const say = useCallback((line: string) => setLog((l) => [...l.slice(-30), `${new Date().toLocaleTimeString("en-GB")}  ${line}`]), []);

  const start = useCallback(async (d: HidDevice) => {
    if (starting.current) return;
    starting.current = true;
    setError(null);
    try {
      await remote.current?.stop();
      const r = new WiiRemote(d, { onState: (s) => (latest.current = s), onLog: say });
      remote.current = r;
      setDevice(d);
      say(`opening ${d.productName || "a device"} (${hex4(d.vendorId)}:${hex4(d.productId)})`);
      await r.start();
    } catch (e) {
      setError(describeError(e));
      say(`failed: ${describeError(e)}`);
    } finally {
      starting.current = false;
    }
  }, [say]);

  // Show the newest state once a frame (reports arrive about 100 times a second).
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      setState(latest.current);
      setNow(performance.now());
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // A remote allowed before opens by itself, and again when it reconnects after sleeping.
  useEffect(() => {
    if (hid === null) return;
    const onConnect = (e: { device: HidDevice }) => {
      if (e.device.vendorId === NINTENDO_VENDOR_ID) void start(e.device);
    };
    const onDisconnect = (e: { device: HidDevice }) => {
      if (e.device === remote.current?.device) {
        say("disconnected");
        latest.current = null;
      }
    };
    hid.addEventListener("connect", onConnect);
    hid.addEventListener("disconnect", onDisconnect);
    void hid.getDevices().then((devices) => {
      const known = devices.find((d) => d.vendorId === NINTENDO_VENDOR_ID);
      if (known !== undefined && remote.current === null) void start(known);
    });
    return () => {
      hid.removeEventListener("connect", onConnect);
      hid.removeEventListener("disconnect", onDisconnect);
    };
  }, [hid, start, say]);

  const connect = async () => {
    if (hid === null) return;
    try {
      const [chosen] = await hid.requestDevice({ filters: [{ vendorId: NINTENDO_VENDOR_ID }] });
      if (chosen !== undefined) await start(chosen);
    } catch (e) {
      setError(describeError(e));
    }
  };

  const copy = async () => {
    const reports = remote.current?.recording() ?? [];
    const text = JSON.stringify({ device: device && `${hex4(device.vendorId)}:${hex4(device.productId)}`, reports }, null, 1);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(`Copied ${reports.length} reports.`);
    } catch {
      setCopied("The browser refused the clipboard; nothing copied.");
    }
  };

  if (hid === null) {
    return (
      <main style={{ maxWidth: 900, margin: "0 auto", padding: 24 }}>
        <h1>Wii Remote test</h1>
        <p>This browser has no WebHID. Open this page in Google Chrome or Microsoft Edge.</p>
      </main>
    );
  }

  const stale = state?.lastDataAt == null ? null : now - state.lastDataAt;
  const quiet = device !== null && state !== null && (state.lastDataAt === null || (stale ?? 0) > 2000);

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: 24 }}>
      <h1 style={{ marginTop: 0 }}>Wii Remote test (development)</h1>
      <p>
        Pair the remote with the PC first (tools/wii/README.md). Then press Connect and choose the Nintendo remote. Next
        time this page opens it connects by itself.
      </p>
      <button type="button" onClick={() => void connect()} style={{ fontSize: 20, padding: "10px 20px" }}>
        Connect a Wii Remote
      </button>
      {error !== null && <p role="alert" style={{ ...panel, background: "#5a1f2a" }}>{error}</p>}

      <section style={panel} aria-label="Connection">
        <h2 style={{ marginTop: 0 }}>Connection</h2>
        {device === null ? (
          <p>No remote yet.</p>
        ) : (
          <>
            <p>
              {device.productName || "Unnamed device"} · {hex4(device.vendorId)}:{hex4(device.productId)} ·{" "}
              {state === null ? "disconnected" : `${state.reportsPerSecond} reports a second`}
            </p>
            {state !== null && (
              <p>
                Battery: {state.battery === null ? "not reported yet" : `${state.battery} (raw; roughly ${Math.min(100, Math.round((state.battery / 200) * 100))}%)`}
                {state.batteryLow ? " · LOW" : ""} · Camera {state.irOn ? "on" : "off"} · Extension: {state.extension}
              </p>
            )}
            {quiet && (
              <p role="status" style={{ color: "#ffd166" }}>
                No data reports from the remote. If Linux's own Wii driver is holding it, see tools/wii/README.md, step 4.
              </p>
            )}
          </>
        )}
      </section>

      <section style={panel} aria-label="Buttons">
        <h2 style={{ marginTop: 0 }}>Remote buttons</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {BUTTON_NAMES.map((name) => (
            <Lamp key={name} label={name.toUpperCase()} on={state?.buttons[name] === true} />
          ))}
        </div>
      </section>

      <section style={panel} aria-label="Nunchuk">
        <h2 style={{ marginTop: 0 }}>Nunchuk</h2>
        {state?.nunchuk == null ? (
          <p>{state?.extension === "Nunchuk" ? "Waiting for the Nunchuk's first report." : "No Nunchuk plugged in."}</p>
        ) : (
          <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
            <Stick x={state.nunchuk.x} y={state.nunchuk.y} />
            <div>
              <p>
                Stick: x {state.nunchuk.rawX}, y {state.nunchuk.rawY} (raw; about 128 at rest)
              </p>
              <div style={{ display: "flex", gap: 8 }}>
                <Lamp label="C" on={state.nunchuk.c} />
                <Lamp label="Z" on={state.nunchuk.z} />
              </div>
            </div>
          </div>
        )}
      </section>

      <section style={panel} aria-label="Camera">
        <h2 style={{ marginTop: 0 }}>Camera and pointing</h2>
        <p>
          Point the remote at the sensor bar. The camera should see two spots. Its picture moves the opposite way to the
          remote; the second box turns that round into where on the screen the remote points (no smoothing yet).
        </p>
        <p>
          <button type="button" onClick={() => void remote.current?.setUpCamera()} disabled={device === null}>
            Set up the camera again
          </button>{" "}
          (if the camera shows nothing: watch "What happened" below for "camera: done" or "camera: failed")
        </p>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <Camera spots={state?.spots ?? []} />
          <Pointer spots={state?.spots ?? []} />
        </div>
      </section>

      <section style={panel} aria-label="Set-up log">
        <h2 style={{ marginTop: 0 }}>What happened</h2>
        <pre style={{ whiteSpace: "pre-wrap", margin: 0, fontSize: 14 }}>{log.join("\n") || "Nothing yet."}</pre>
        <p>
          <button type="button" onClick={() => void copy()} disabled={device === null}>
            Copy the last 300 reports
          </button>{" "}
          {copied}
        </p>
      </section>
    </main>
  );
}

function Lamp({ label, on }: { label: string; on: boolean }) {
  return (
    <span
      style={{
        minWidth: 64,
        textAlign: "center",
        padding: "8px 12px",
        borderRadius: 8,
        fontWeight: 700,
        background: on ? "#ffd166" : "#30345f",
        color: on ? "#141633" : "#c9cbe8",
      }}
    >
      {label}
    </span>
  );
}

function Stick({ x, y }: { x: number; y: number }) {
  const size = 160;
  return (
    <svg width={size} height={size} role="img" aria-label="Nunchuk stick position" style={{ background: "#141633", borderRadius: 8 }}>
      <line x1={size / 2} y1={0} x2={size / 2} y2={size} stroke="#30345f" />
      <line x1={0} y1={size / 2} x2={size} y2={size / 2} stroke="#30345f" />
      <circle cx={size / 2 + (x * size) / 2.4} cy={size / 2 - (y * size) / 2.4} r={12} fill="#ffd166" />
    </svg>
  );
}

function midpoint(spots: readonly IrSpot[]): IrSpot | null {
  const [a, b] = spots;
  if (a === undefined) return null;
  if (b === undefined) return a;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function Camera({ spots }: { spots: readonly IrSpot[] }) {
  const mid = midpoint(spots);
  return (
    <figure style={{ margin: 0 }}>
      <svg width={CAMERA_W * SCALE} height={CAMERA_H * SCALE} role="img" aria-label={`Camera sees ${spots.length} spots`} style={{ background: "#000", borderRadius: 8 }}>
        {spots.map((s, i) => (
          <g key={i}>
            <circle cx={s.x * SCALE} cy={s.y * SCALE} r={8} fill="#fff" />
            <text x={s.x * SCALE + 12} y={s.y * SCALE + 5} fill="#9aa0d0" fontSize={14}>
              {i + 1}
            </text>
          </g>
        ))}
        {mid !== null && <circle cx={mid.x * SCALE} cy={mid.y * SCALE} r={4} fill="#ef476f" />}
      </svg>
      <figcaption>The camera's view: {spots.length} spot{spots.length === 1 ? "" : "s"}</figcaption>
    </figure>
  );
}

function Pointer({ spots }: { spots: readonly IrSpot[] }) {
  const mid = midpoint(spots);
  const w = CAMERA_W * SCALE;
  const h = CAMERA_H * SCALE;
  return (
    <figure style={{ margin: 0 }}>
      <svg width={w} height={h} role="img" aria-label="Where the remote points" style={{ background: "#0b3d5c", borderRadius: 8 }}>
        {mid !== null && <circle cx={w - mid.x * SCALE} cy={h - mid.y * SCALE} r={14} fill="#ffd166" stroke="#141633" strokeWidth={3} />}
      </svg>
      <figcaption>Where it points {mid === null ? "(not at the bar)" : ""}</figcaption>
    </figure>
  );
}

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <WiiTest />
    </StrictMode>,
  );
}
