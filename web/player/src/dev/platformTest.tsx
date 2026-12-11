// DEVELOPMENT ONLY (PG0, scope-platform-game.md §8): Colony Run's feel check. Served by `npm run dev -w player` at
// /platform-test.html; that page is not a build input, so this never reaches dist/. A grey-box level and placeholder
// astronauts (coloured boxes) that run and jump by the keyboard and by Wii Remotes, with sliders for the movement's
// numbers, so the owner can tune them on the television and copy them to Claude. Player 2 joins by pressing any of
// their controls. The movement itself is the game's (src/games/colony-run/), not this page's.
import { AUTO, Game, GameObjects, Scale, Scene } from "phaser";
import { type CSSProperties, StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ALIEN_H, ALIEN_W, type Alien, alienAt, isHere, stepAlien, touch, whoosh } from "../games/colony-run/aliens";
import { DEFAULT_FEEL, type Feel, FEEL_RANGES, parseFeel, TILE } from "../games/colony-run/feel";
import { bump, type Hero, heroAt, HERO_H, HERO_W, JumpTiming, type Moves, NO_MOVES, stepHero } from "../games/colony-run/hero";
import { anyMove, eitherMoves, keyMoves, KEYS, type PlayerNumber, remoteMoves } from "../games/colony-run/input";
import { type Level, oneWayAt, parseLevel, solidAt } from "../games/colony-run/level";
import { NINTENDO_VENDOR_ID } from "../wii/protocol";
import { type RemoteState, WiiRemote } from "../wii/remote";
import { type HidDevice, webHid } from "../wii/webhid";

/** The grey box: steps 1, 2 and 3 high, craters 2, 3 and 4 wide (the last with a platform in it), platforms to jump up
 *  through, a wall 4 high reached from a platform, a low ceiling, and three aliens. */
const GREY_BOX = [
  "................................................................................................",
  "................................................................................................",
  "................................................................................................",
  "................................................................................................",
  "................................................................................................",
  "................................................................................................",
  "............................................----................................................",
  "..........................................................a.....................................",
  "....................................................##..------..................................",
  "................####...................----.........##................######....................",
  "..............######................................##.........--...............................",
  "..S.........########........a.......................##..........................a...........E...",
  "######################..##########...#########################....##############################",
  "######################..##########...#########################....##############################",
];

const STEP = 1 / 120;
/** How many tiles tall the view is, whatever the window's size. */
const VIEW_ROWS = 11;
const FEEL_KEY = "scd-platform-feel";
const COLOURS: Record<PlayerNumber, number> = { 1: 0xff9e3d, 2: 0x3dd6c6 };

interface Player {
  readonly hero: Hero;
  readonly timing: JumpTiming;
  readonly body: GameObjects.Rectangle;
  readonly visor: GameObjects.Rectangle;
}

interface Stats {
  fps: number;
  players: number;
  jumps: number;
  stomps: number;
  bumps: number;
  falls: number;
}

interface SceneDeps {
  readonly feel: () => Feel;
  readonly moves: (player: PlayerNumber) => Moves;
  readonly onStats: (stats: Stats) => void;
}

class FeelScene extends Scene {
  private readonly level: Level = parseLevel(GREY_BOX);
  private readonly players = new Map<PlayerNumber, Player>();
  private readonly aliens: { alien: Alien; body: GameObjects.Rectangle }[] = [];
  private clock = 0;
  private carry = 0;
  private lastStats = 0;
  private readonly stats: Stats = { fps: 0, players: 1, jumps: 0, stomps: 0, bumps: 0, falls: 0 };

  constructor(private readonly deps: SceneDeps) {
    super("feel");
  }

  create(): void {
    const g = this.add.graphics();
    for (let row = 0; row < this.level.height; row += 1) {
      for (let col = 0; col < this.level.width; col += 1) {
        if (solidAt(this.level, col, row)) {
          g.fillStyle(0x4a4f7a).fillRect(col * TILE, row * TILE, TILE, TILE);
          if (!solidAt(this.level, col, row - 1)) g.fillStyle(0x8f95c8).fillRect(col * TILE, row * TILE, TILE, 8);
        } else if (oneWayAt(this.level, col, row)) {
          g.fillStyle(0xb7bce6).fillRect(col * TILE, row * TILE, TILE, 14);
        }
      }
    }
    const end = this.level.end;
    if (end !== null) {
      g.fillStyle(0xd8dbf5).fillRect(end.col * TILE + 28, end.row * TILE - TILE, 8, TILE * 2);
      g.fillStyle(0x6be08a).fillTriangle(end.col * TILE + 36, end.row * TILE - TILE, end.col * TILE + 80, end.row * TILE - TILE + 20, end.col * TILE + 36, end.row * TILE - TILE + 40);
    }
    for (const cell of this.level.aliens) {
      const alien = alienAt(cell);
      const body = this.add.rectangle(0, 0, ALIEN_W * TILE, ALIEN_H * TILE, 0xb04fd6).setOrigin(0, 0);
      this.aliens.push({ alien, body });
    }
    this.join(1);
    this.cameras.main.setBounds(0, 0, this.level.width * TILE, this.level.height * TILE);
  }

  private join(n: PlayerNumber): void {
    const other = this.players.get(n === 1 ? 2 : 1);
    // Player 2 drops in a tile behind player 1 (or ahead, if there is a wall behind), so the two are not drawn on top
    // of each other.
    let hero = heroAt(this.level.start.col, this.level.start.row);
    if (other !== undefined) {
      const { x, y } = other.hero;
      const open = (dx: number) => {
        const col = Math.floor(x + dx);
        return !solidAt(this.level, col, Math.floor(y)) && !solidAt(this.level, Math.floor(x + dx + HERO_W), Math.floor(y));
      };
      const dx = open(-1) ? -1 : open(1) ? 1 : 0;
      hero = { ...other.hero, x: x + dx, y: Math.max(0, y - 1), vx: 0, vy: 0, onGround: false, bumpedUntil: 0, safe: { ...other.hero.safe } };
    }
    const body = this.add.rectangle(0, 0, HERO_W * TILE, HERO_H * TILE, COLOURS[n]).setOrigin(0, 0);
    const visor = this.add.rectangle(0, 0, HERO_W * TILE * 0.45, HERO_H * TILE * 0.25, 0x1d2150).setOrigin(0, 0);
    this.players.set(n, { hero, timing: new JumpTiming(), body, visor });
    this.stats.players = this.players.size;
  }

  override update(_time: number, delta: number): void {
    if (!this.players.has(2) && anyMove(this.deps.moves(2))) this.join(2);
    const feel = this.deps.feel();
    this.carry += Math.min(delta, 100) / 1000;
    while (this.carry >= STEP) {
      this.carry -= STEP;
      this.clock += STEP * 1000;
      for (const { alien } of this.aliens) stepAlien(alien, STEP, this.clock, this.level);
      for (const [n, p] of this.players) {
        const feetBefore = p.hero.y + HERO_H;
        const e = stepHero(p.hero, this.deps.moves(n), STEP, this.clock, this.level, feel, p.timing);
        if (e.jumped) this.stats.jumps += 1;
        if (e.fellBack) this.stats.falls += 1;
        for (const { alien } of this.aliens) {
          const hit = touch(p.hero, feetBefore, alien, this.clock);
          if (hit === "stomp") {
            whoosh(alien, this.clock);
            // A bounce off the alien: higher if jump is held.
            p.hero.vy = -Math.sqrt(2 * feel.gravity * (this.deps.moves(n).jump ? 2.2 : 1.2));
            this.stats.stomps += 1;
          } else if (hit === "bump") {
            bump(p.hero, alien.x + ALIEN_W / 2, this.clock);
            this.stats.bumps += 1;
          }
        }
      }
    }
    this.draw();
    if (this.clock - this.lastStats > 500) {
      this.lastStats = this.clock;
      this.stats.fps = Math.round(this.game.loop.actualFps);
      this.deps.onStats({ ...this.stats });
    }
  }

  private draw(): void {
    let sumX = 0;
    let sumY = 0;
    for (const p of this.players.values()) {
      const { hero } = p;
      const flash = this.clock < hero.bumpedUntil && Math.floor(this.clock / 90) % 2 === 0;
      p.body.setPosition(hero.x * TILE, hero.y * TILE).setAlpha(flash ? 0.35 : 1);
      const visorX = hero.facing > 0 ? hero.x + HERO_W * 0.5 : hero.x + HERO_W * 0.05;
      p.visor.setPosition(visorX * TILE, (hero.y + HERO_H * 0.15) * TILE).setAlpha(flash ? 0.35 : 1);
      sumX += hero.x + HERO_W / 2;
      sumY += hero.y + HERO_H / 2;
    }
    for (const { alien, body } of this.aliens) body.setPosition(alien.x * TILE, alien.y * TILE).setVisible(isHere(alien, this.clock));
    // The camera follows the point between the players, eased so it does not jolt.
    const cam = this.cameras.main;
    cam.setZoom(this.scale.height / (VIEW_ROWS * TILE));
    const n = this.players.size;
    const tx = (sumX / n) * TILE;
    const ty = (sumY / n) * TILE - TILE;
    const mid = cam.midPoint;
    cam.centerOn(mid.x + (tx - mid.x) * 0.12, mid.y + (ty - mid.y) * 0.12);
  }
}

// ---- The page ----

interface Connected {
  readonly device: HidDevice;
  readonly remote: WiiRemote;
  readonly latest: RemoteState | null;
}

const panel: CSSProperties = {
  position: "fixed",
  top: 12,
  right: 12,
  width: 360,
  maxHeight: "calc(100vh - 24px)",
  overflowY: "auto",
  background: "rgba(20, 22, 51, 0.92)",
  borderRadius: 12,
  padding: 16,
  fontSize: 15,
};

const LABELS: Record<keyof Feel, string> = {
  runSpeed: "Running speed (tiles a second)",
  runAccel: "Getting up to speed",
  airControl: "Steering in the air",
  jumpHeight: "Jump height (tiles)",
  gravity: "Gravity",
  fallMultiplier: "Falling faster than rising",
  maxFall: "Fastest fall",
  tapCut: "A tap's hop (lower is smaller)",
  coyoteMs: "Grace after an edge (ms)",
  bufferMs: "Early jump press (ms)",
};

function loadFeel(): Feel {
  try {
    return parseFeel(JSON.parse(localStorage.getItem(FEEL_KEY) ?? "null"));
  } catch {
    return DEFAULT_FEEL;
  }
}

function FeelCheck() {
  const hid = webHid();
  const host = useRef<HTMLDivElement>(null);
  const [feel, setFeel] = useState<Feel>(loadFeel);
  const feelRef = useRef(feel);
  const keys = useRef(new Set<string>());
  const remotes = useRef<Connected[]>([]);
  const [remoteNames, setRemoteNames] = useState<string[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [shown, setShown] = useState(true);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    feelRef.current = feel;
    localStorage.setItem(FEEL_KEY, JSON.stringify(feel));
  }, [feel]);

  // The keyboard, for both players. A slider or button that has the focus keeps its own keys.
  useEffect(() => {
    const ours = new Set(Object.values(KEYS).flatMap((k) => [...k.left, ...k.right, ...k.jump]));
    const inPanel = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement;
    const down = (e: KeyboardEvent) => {
      if (inPanel(e) || !ours.has(e.code)) return;
      e.preventDefault();
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const moves = useCallback((player: PlayerNumber): Moves => {
    const remote = remotes.current[player - 1]?.latest;
    const fromRemote = remote == null ? NO_MOVES : remoteMoves(remote);
    return eitherMoves(keyMoves(keys.current, player), fromRemote);
  }, []);

  useEffect(() => {
    const parent = host.current;
    if (parent === null) return;
    const game = new Game({
      type: AUTO,
      parent,
      backgroundColor: "#141633",
      scale: { mode: Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      scene: [new FeelScene({ feel: () => feelRef.current, moves, onStats: setStats })],
      input: { keyboard: false },
    });
    return () => game.destroy(true);
  }, [moves]);

  /** Opens every allowed Nintendo device that answers (the DolphinBar's slots with a remote in them), up to two. */
  const opening = useRef(false);
  const openAll = useCallback(async () => {
    if (hid === null || opening.current) return;
    opening.current = true;
    try {
      const devices = (await hid.getDevices()).filter((d) => d.vendorId === NINTENDO_VENDOR_ID);
      for (const device of devices) {
        if (remotes.current.length >= 2) break;
        if (remotes.current.some((r) => r.device === device)) continue;
        const player = (remotes.current.length + 1) as PlayerNumber;
        const holder: { latest: RemoteState | null } = { latest: null };
        const remote = new WiiRemote(device, { onState: (s) => (holder.latest = s), player });
        try {
          await remote.start();
          if (remote.current.battery === null) throw new Error("no answer");
        } catch {
          await remote.stop().catch(() => undefined);
          continue;
        }
        remotes.current.push({
          device,
          remote,
          get latest() {
            return holder.latest;
          },
        });
      }
    } finally {
      opening.current = false;
    }
    setRemoteNames(remotes.current.map((r, i) => `Player ${i + 1}: remote${r.remote.current.extension === "Nunchuk" ? " and Nunchuk" : " held sideways"}`));
  }, [hid]);

  useEffect(() => {
    void openAll();
  }, [openAll]);

  const connect = async () => {
    if (hid === null) return;
    try {
      await hid.requestDevice({ filters: [{ vendorId: NINTENDO_VENDOR_ID }] });
      await openAll();
    } catch (e) {
      setNote(e instanceof Error ? e.message : String(e));
    }
  };

  const copy = async () => {
    const text = JSON.stringify({ feel, fps: stats?.fps ?? null, window: `${window.innerWidth}x${window.innerHeight}` }, null, 1);
    try {
      await navigator.clipboard.writeText(text);
      setNote("Copied. Paste it to Claude.");
    } catch {
      setNote("The browser refused the clipboard; nothing copied.");
    }
  };

  const set = (key: keyof Feel, value: number) => setFeel((f) => ({ ...f, [key]: value }));

  return (
    <>
      <div ref={host} style={{ position: "fixed", inset: 0 }} />
      {shown ? (
        <aside style={panel}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Colony Run feel check</h1>
          <p style={{ margin: "0 0 8px" }}>
            Player 1: ← → and Space. Player 2: A, D and W, or their remote. A remote on its own is held sideways (the
            + pad on the left): the + pad moves, 2 jumps. With a Nunchuk: the stick moves, A jumps.
          </p>
          <button type="button" onClick={() => void connect()} onPointerUp={(e) => e.currentTarget.blur()}>
            Connect Wii Remotes
          </button>{" "}
          <button type="button" onClick={() => setShown(false)} onPointerUp={(e) => e.currentTarget.blur()}>
            Hide this
          </button>
          <ul style={{ margin: "8px 0", paddingLeft: 20 }}>
            {remoteNames.length === 0 ? <li>No remote yet (the keyboard works).</li> : remoteNames.map((n) => <li key={n}>{n}</li>)}
          </ul>
          {stats !== null && (
            <p style={{ margin: "0 0 8px" }}>
              {stats.fps} frames a second · {stats.players} player{stats.players === 1 ? "" : "s"} · {stats.jumps} jumps ·{" "}
              {stats.stomps} aliens jumped on · {stats.bumps} bumps · {stats.falls} falls
            </p>
          )}
          {(Object.keys(FEEL_RANGES) as (keyof Feel)[]).map((key) => {
            const [min, max, step] = FEEL_RANGES[key];
            return (
              <label key={key} style={{ display: "block", margin: "6px 0" }}>
                {LABELS[key]}: <strong>{feel[key]}</strong>
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={feel[key]}
                  onChange={(e) => set(key, Number(e.currentTarget.value))}
                  onPointerUp={(e) => e.currentTarget.blur()}
                  style={{ width: "100%" }}
                />
              </label>
            );
          })}
          <button type="button" onClick={() => void copy()} onPointerUp={(e) => e.currentTarget.blur()}>
            Copy the numbers
          </button>{" "}
          <button type="button" onClick={() => setFeel(DEFAULT_FEEL)} onPointerUp={(e) => e.currentTarget.blur()}>
            Back to the start
          </button>
          {note !== null && <p role="status">{note}</p>}
        </aside>
      ) : (
        <button type="button" style={{ position: "fixed", top: 12, right: 12 }} onClick={() => setShown(true)} onPointerUp={(e) => e.currentTarget.blur()}>
          Show the numbers
        </button>
      )}
    </>
  );
}

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <FeelCheck />
    </StrictMode>,
  );
}
