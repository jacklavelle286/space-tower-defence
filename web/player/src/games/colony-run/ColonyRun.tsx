// Colony Run (PG2, scope-platform-game.md §3; ADR-0065): one player runs and jumps an astronaut across a level of World 1,
// the Moon. The start screen picks the astronaut (any of the six, PD5) and the level; a play is one level. Walking
// into a closed gate opens the question panel over the level (the play's next question); the gate opens after it,
// whatever the answer (PD10). A star crystal asks a bonus question. Every right answer is a star, and the stars are
// the play's score (the server's count of right answers). The level ends at the colony's airlock.
//
// Controls (§3.4, as the feel check): the keyboard's ← → and Space (or ↑), Esc or P to pause; a Wii Remote held
// sideways (the + pad runs, 2 jumps, + pauses), or with a Nunchuk (the stick runs, A jumps). While the level runs the
// game reads the remote's buttons itself; at a question the remote works the panel as everywhere else, with the
// sideways hold's + pad turned to match and 2 pressing.
//
// PG4 (scope §3.3, PD6): two astronauts. The start screen (shown before the play starts, by GameScreen) asks how many,
// player 2's astronaut and school year; the play is then started with a guest (R77 `guest`), whose questions are the
// guest's year's. Gates take turns (world.gateTurn), and a crystal is asked of whoever reached it; the panel says whose
// question it is and answers only that player's remote (RemoteService.setDriver). The guest's answers are judged here
// and never sent. Player 2 plays on a second remote (opened while two play) or the keyboard's W A S D; leaves from the
// pause, and comes back by pressing on their controller (or from the pause).
import type { ClipPlayer } from "@scd/shared/audio";
import type { CheckResult, PanelAttempt, PanelStatus } from "@scd/shared/learning";
import { Spinner } from "@scd/shared/spinner";
import { assetUrl } from "@scd/shared/assets";
import { escapeOrTrap, LIMITS, ReturnFocus } from "@scd/shared";
import { frameUrl } from "@scd/shared/map";
import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COPY } from "../../copy/en-GB";
import { sounds } from "../../sound/board";
import type { SoundId } from "../../sound/recipes";
import type { RemoteCommand } from "../../wii/controls";
import type { RemoteState } from "../../wii/remote";
import { useRemoteDropped } from "../../wii/RemoteSign";
import type { CommandMap, RemoteService } from "../../wii/service";
import { ItemPanel } from "../ItemPanel";
import { judged, panelOfItem } from "../panelItem";
import type { PlayAnswers } from "../playSession";
import type { PlayScore, PlayView } from "../types";
import { ASTRONAUTS, astronautArt, type AstronautId, type Place, PLACES } from "./art";
import { type Moves, NO_MOVES } from "./hero";
import { anyMove, eitherMoves, KEYS, keyMoves, remoteMoves } from "./input";
import { beaten, type Boss, shieldUp } from "./boss";
import { LEVELS } from "./levels";
import { type BlasterKind, isPower, POWER_COLOURS, type PowerKind, type ProtectionKind } from "./powers";
import type { StageDeps, StageView } from "./scene";
import { HEARTS, type PlayerIndex, World, type WorldEvent } from "./world";
import "./colony-run.css";

const TRIES = LIMITS.games.attemptsPerItem;
const CHOICE_KEY = "scd-colony-run";
const PAUSE_KEYS = ["Escape", "KeyP"];

/** The remote as this screen uses it (wii/service.ts RemoteService). */
export interface GameRemote {
  readonly enabled: boolean;
  onState(listener: (state: RemoteState) => void): () => void;
  setCommandMap(map: CommandMap | null): void;
  /** Buzzes player 1's remote (or player 2's) for `ms` (PG2A, PG4). */
  rumble(ms: number, player?: 1 | 2): void;
  /** PG4: look for a second remote for player 2 (true) or let it go (false). */
  wantSecond(on: boolean): void;
  onSecondState(listener: (state: RemoteState) => void): () => void;
  /** Where player 2's remote points on the page, or null. */
  readonly secondPoint: { x: number; y: number } | null;
  /** Which remote works the page (player 2's question gives it player 2's). */
  setDriver(player: 1 | 2): void;
  /** WR3: its status, to pause the level when it goes to sleep or out of reach. */
  readonly status?: RemoteService["status"];
  subscribe?: RemoteService["subscribe"];
}

/** The journeys' hook (development server only; scope §9). `seen` gives what the level did since last asked. */
interface ColonyRunTest {
  skipAhead(): void;
  heroX(): number;
  heroVx(): number;
  /** The fastest since last asked (tiles a second). */
  topSpeed(): number;
  hearts(): number;
  besideAlien(): "left" | "right" | null;
  /** Still flashing after a bump (nothing hurts it). */
  flashing(): boolean;
  seen(): string[];
  /** PG2B: stands the astronaut near the next crystal (its index), and where a crystal is on the page. */
  nearCrystal(): number | null;
  crystalOnScreen(index: number): { x: number; y: number } | null;
  /** Stands the astronaut in a cell (for screenshots of a piece). */
  placeAt(col: number, row: number): void;
  /** PG4: how many astronauts play, and player 2's place. */
  players(): number;
  hero2X(): number | null;
  /** PG4A: stands player 1 under the next full supply pod (its index); the power-up a player holds; gives one; the
   *  alien held up by player 1's tractor beam; where an alien is on the page. */
  underPod(): number | null;
  power(who?: PlayerIndex): PowerKind | null;
  give(power: string | null, who?: PlayerIndex): void;
  lifting(): number | null;
  alienOnScreen(index: number): { x: number; y: number } | null;
  /** The nearest alien player 1's tractor beam could lift now, or null. */
  alienToLift(): number | null;
  /** PG4B: player 1's size (its box's width, tiles) and which way its gravity pulls; stands it before the first
   *  tunnel (its column); the secret rooms found. */
  heroBox(): { w: number; gravity: number };
  /** PG4C: the protection a player holds. */
  guard(who?: PlayerIndex): ProtectionKind | null;
  /** PG3: the boss's shield and jumps left (null: no boss), whether beaten; stands player 1 by the shield crystal
   *  showing (false: none showing); drops player 1 onto the boss's head. */
  boss(): { shield: number; hits: number; beaten: boolean } | null;
  toShield(): boolean;
  overBoss(): void;
  nearTunnel(): number | null;
  secrets(): number;
}

/** How long the remote buzzes, ms (PG2A) [ASSUMPTION: to tune on the TV]. */
const RUMBLE = { hit: 220, outOfHearts: 550, stomp: 70, gate: 160, broke: 120, powerUp: 90, powerLost: 260, shattered: 120, rocket: 180, shockwave: 140, bossHit: 200, bossBeaten: 600, charge: 300, geyser: 150 } as const;

/** PG4A: the sound each blaster makes when fired (the board's own sounds). */
const FIRED_SOUND: Readonly<Record<BlasterKind, SoundId>> = {
  plasma: "sfx-nova",
  frost: "sfx-frost-pulse",
  bubble: "sfx-pip",
  orbit: "sfx-sol",
  comet: "sfx-comet-burst",
  tractor: "sfx-orion",
};

export interface ColonyRunProps {
  play: PlayView;
  /** What the start screen chose (PG4: it comes before the play starts). */
  choice: Choice;
  deckTitle: string;
  answers: Pick<PlayAnswers, "add" | "send">;
  clips: ClipPlayer;
  remote: GameRemote;
  onHome(): void;
  onPlayAgain(): void;
  onStale(): void;
  /** A remote button was pressed (the lease counts it as the child doing something, as a key). */
  onInput?(): void;
  /** Draws the level (default: Phaser, scene.ts); the unit tests give a stand-in. */
  stage?: (parent: HTMLElement, deps: StageDeps) => () => void;
}

/** The start screen's choice, remembered on this computer. PG4: how many play, player 2's astronaut (never player 1's)
 *  and school year (a guest's: no name or other detail). */
export interface Choice {
  astronaut: AstronautId;
  level: number;
  players: 1 | 2;
  astronaut2: AstronautId;
  guestYear: number;
}

const YEARS = COPY.colonyRun.schoolYears.length;

export function loadChoice(): Choice {
  const fallback: Choice = { astronaut: "nova", level: 0, players: 1, astronaut2: "pip", guestYear: 0 };
  try {
    const saved = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? "null") as Partial<Choice> | null;
    const astronaut = ASTRONAUTS.find((a) => a === saved?.astronaut) ?? "nova";
    const level = typeof saved?.level === "number" && saved.level >= 0 && saved.level < LEVELS.length ? saved.level : 0;
    const players = saved?.players === 2 ? 2 : 1;
    const second = ASTRONAUTS.find((a) => a === saved?.astronaut2 && a !== astronaut) ?? ASTRONAUTS.find((a) => a !== astronaut) ?? "pip";
    const guestYear = typeof saved?.guestYear === "number" && saved.guestYear >= 0 && saved.guestYear < YEARS ? saved.guestYear : 0;
    return { astronaut, level, players, astronaut2: second, guestYear };
  } catch {
    return fallback;
  }
}

/** The guest for R77 when two play (PG4). */
export function guestOf(choice: Choice): { schoolYear: number } | undefined {
  return choice.players === 2 ? { schoolYear: choice.guestYear } : undefined;
}

export function saveChoice(choice: Choice): void {
  try {
    localStorage.setItem(CHOICE_KEY, JSON.stringify(choice));
  } catch {
    // private window: the choice lasts for this page
  }
}

interface Tried {
  attempts: PanelAttempt[];
  status: PanelStatus;
}

type Phase =
  | { kind: "playing" }
  | { kind: "question"; at: "gate" | "crystal" | "shield"; index: number; itemId: string; player: PlayerIndex }
  | { kind: "paused" }
  | { kind: "finishing"; leaving: boolean }
  | { kind: "finish-failed"; leaving: boolean }
  | { kind: "finished"; score: PlayScore };

/** The sideways hold at a question: the + pad turned a quarter (its up points left), 2 presses and 1 goes back. */
const SIDEWAYS: CommandMap = (command: RemoteCommand) => {
  if (command.kind === "move") {
    const turned = { up: "left", down: "right", left: "down", right: "up" } as const;
    return { kind: "move", direction: turned[command.direction] };
  }
  if (command.kind === "button" && command.button === "two") return { kind: "button", button: "a" };
  if (command.kind === "button" && command.button === "one") return { kind: "button", button: "b" };
  return command;
};

/** Draws the level with Phaser, loaded only when a level starts (so the games' shell does not carry it). */
function phaserStage(parent: HTMLElement, deps: StageDeps): () => void {
  let stop: (() => void) | null = null;
  let stopped = false;
  void import("./scene").then(({ startStage }) => {
    if (!stopped) stop = startStage(parent, deps);
  });
  return () => {
    stopped = true;
    stop?.();
  };
}

function reducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ColonyRun({ play, choice, deckTitle: _deckTitle, answers, clips, remote, onHome, onPlayAgain, onStale, onInput, stage = phaserStage }: ColonyRunProps) {
  const [phase, setPhase] = useState<Phase>({ kind: "playing" });
  const [tried, setTried] = useState<Record<string, Tried>>({});
  const [said, setSaid] = useState("");
  const guestItems = useMemo(() => play.guest?.items ?? [], [play.guest]);
  const items = useMemo(() => new Map([...play.items, ...guestItems].map((item) => [item.itemId, item])), [play.items, guestItems]);
  const guestIds = useMemo(() => new Set(guestItems.map((item) => item.itemId)), [guestItems]);
  // Each player's questions still to ask, in the play's order: shown in the panel and not already resolved.
  const unasked = (list: PlayView["items"]) => list.filter((item) => item.status === "UNRESOLVED" && panelOfItem(item) !== null).map((item) => item.itemId);
  const questions = useRef<[string[], string[]]>([unasked(play.items), unasked(guestItems)]);
  // The level being played: a World changes as it steps (the scene steps it), and a redraw shows what it says now.
  const info = LEVELS[choice.level] ?? LEVELS[0]!;
  const [world] = useState(() => {
    const w = new World(info.level, undefined, info.pods, info.boss ?? undefined);
    if (choice.players === 2) w.join();
    return w;
  });
  const [, redraw] = useState(0);
  const phaseRef = useRef(phase);
  const keys = useRef(new Set<string>());
  /** What the level did, for the journeys' hook (development server only). */
  const seen = useRef<string[]>([]);
  /** PG3: the shield's bounce explained once a play; PG6: a charge's shake, too. */
  const toldShield = useRef(false);
  const toldCharge = useRef(false);
  const lines = COPY.colonyRun.bosses[info.boss ?? "bubbla"];
  const pads = useRef<[RemoteState | null, RemoteState | null]>([null, null]);
  const host = useRef<HTMLDivElement>(null);
  /** The stage's view, for the journeys' hook. */
  const view = useRef<StageView | null>(null);
  const starsOf = (guest: boolean) => Object.entries(tried).filter(([id, t]) => guestIds.has(id) === guest && t.status === "SUCCEEDED").length;
  const stars = starsOf(false);
  const names = [COPY.colonyRun.astronauts[choice.astronaut] ?? choice.astronaut, COPY.colonyRun.astronauts[choice.astronaut2] ?? choice.astronaut2] as const;
  /** Player 2 can play this level: chosen at the start, so the play has the guest's questions. */
  const guestHere = choice.players === 2;

  const levelName = levelTitle(choice.level);

  async function close(leaving: boolean) {
    const outcome = await answers.send(true);
    if (outcome.kind === "stale") return onStale();
    if (outcome.kind !== "ok" || outcome.reply === null) return setPhase({ kind: "finish-failed", leaving });
    if (leaving) return onHome();
    sounds.play("sfx-reward");
    setPhase({ kind: "finished", score: outcome.reply.play.score });
  }

  function finish(leaving: boolean) {
    setPhase({ kind: "finishing", leaving });
    void close(leaving);
  }

  const buzz = (ms: number, who: PlayerIndex) => remote.rumble(ms, who === 0 ? 1 : 2);
  // WR3: a remote that sleeps or goes out of reach pauses the level (the sign says what to do).
  useRemoteDropped(remote.subscribe === undefined || remote.status === undefined ? undefined : (remote as Pick<RemoteService, "subscribe" | "status">), () => {
    if (phaseRef.current.kind === "playing") setPhase({ kind: "paused" });
  });

  // What the level does: sounds, words for a screen reader, and a question at a gate or crystal.
  function handle(events: readonly WorldEvent[]) {
    if (import.meta.env.DEV) seen.current.push(...events.map((e) => (e.player === 1 ? `${e.kind}:2` : e.kind)));
    for (const e of events) {
      const who: PlayerIndex = e.player ?? 0;
      const hearts = world.players[who]?.hearts ?? 0;
      const two = world.twoPlayers;
      const named = (text: string) => (two ? `${names[who]}: ${text}` : text);
      if (e.kind === "stomp" || e.kind === "spinHit") {
        sounds.play(e.gone ? "sfx-bubble-pop" : "sfx-hit-clonk");
        if (e.kind === "stomp") buzz(RUMBLE.stomp, who);
      } else if (e.kind === "bump") {
        sounds.play("sfx-hit-clonk");
        buzz(RUMBLE.hit, who);
        if (hearts > 0) setSaid(named(COPY.colonyRun.ouch(hearts)));
      } else if (e.kind === "outOfHearts") {
        sounds.play("sfx-leak");
        buzz(RUMBLE.outOfHearts, who);
        setSaid(named(COPY.colonyRun.outOfHearts));
      } else if (e.kind === "spun") sounds.play("sfx-frost-pulse");
      else if (e.kind === "doubleJumped") sounds.play("sfx-click");
      else if (e.kind === "pounded") sounds.play("sfx-comet-burst");
      else if (e.kind === "bounced") sounds.play("sfx-mira");
      else if (e.kind === "broke") {
        sounds.play("sfx-juno");
        buzz(RUMBLE.broke, who);
      } else if (e.kind === "combo") {
        sounds.play("sfx-badge");
        setSaid(named(COPY.colonyRun.combo(e.healed, hearts)));
      } else if (e.kind === "bubble") {
        sounds.play(e.healed ? "sfx-upgrade" : "sfx-bubble-pop");
        if (e.healed) setSaid(named(COPY.colonyRun.bubble(hearts)));
      } else if (e.kind === "grab") sounds.play("sfx-orion");
      // PG4A: power-ups.
      else if (e.kind === "pod") sounds.play("sfx-pop-stars");
      else if (e.kind === "powerUp") {
        sounds.play("sfx-upgrade");
        buzz(RUMBLE.powerUp, who);
        const name = COPY.colonyRun.powers[e.power] ?? e.power;
        setSaid(named(e.power === "tractor" ? COPY.colonyRun.powerUpTractor : (COPY.colonyRun.powerUpMover[e.power] ?? COPY.colonyRun.powerUp(name))));
      } else if (e.kind === "powerLost") {
        sounds.play("sfx-leak");
        buzz(RUMBLE.powerLost, who);
        setSaid(named(COPY.colonyRun.powerLost(COPY.colonyRun.powers[e.power] ?? e.power)));
      } else if (e.kind === "fired") sounds.play(FIRED_SOUND[e.power as BlasterKind] ?? "sfx-click");
      // PG4B: the moving power-ups.
      else if (e.kind === "rocket") {
        sounds.play("sfx-comet-burst");
        buzz(RUMBLE.rocket, who);
      } else if (e.kind === "dashed") sounds.play("sfx-nova");
      else if (e.kind === "flipped" || e.kind === "righted") sounds.play("sfx-mira");
      else if (e.kind === "shockwave") {
        sounds.play("sfx-juno");
        buzz(RUMBLE.shockwave, who);
      } else if (e.kind === "rammed") sounds.play(e.gone ? "sfx-bubble-pop" : "sfx-hit-clonk");
      else if (e.kind === "wornOff") setSaid(named(COPY.colonyRun.megaOver));
      // PG4C: the protections.
      else if (e.kind === "guardUp") {
        sounds.play("sfx-upgrade");
        buzz(RUMBLE.powerUp, who);
        setSaid(named(COPY.colonyRun.powerUpMover[e.guard] ?? COPY.colonyRun.powers[e.guard] ?? e.guard));
      } else if (e.kind === "guardGone") {
        sounds.play(e.guard === "helmet" ? "sfx-bubble-pop" : "sfx-leak");
        if (e.guard === "helmet") buzz(RUMBLE.powerLost, who);
        setSaid(named(COPY.colonyRun.guardGone[e.guard] ?? ""));
      } else if (e.kind === "buddyZap") sounds.play(e.gone ? "sfx-bubble-pop" : "sfx-hit-clonk");
      // PG3: the boss.
      else if (e.kind === "bossShield") {
        sounds.play("sfx-hit-clonk");
        if (!toldShield.current) setSaid(lines.shield);
        toldShield.current = true;
      } else if (e.kind === "bossBounce") sounds.play("sfx-click");
      else if (e.kind === "bossHit") {
        sounds.play("sfx-comet-burst");
        buzz(RUMBLE.bossHit, who);
        setSaid(named(lines.hit(e.left)));
      } else if (e.kind === "bossBeaten") {
        sounds.play("sfx-wave-clear");
        buzz(RUMBLE.bossBeaten, who);
        setSaid(lines.beaten);
      } else if (e.kind === "bossWarn") {
        sounds.play("sfx-boss-arrive");
        if (!toldCharge.current && lines.warn !== "") setSaid(lines.warn);
        toldCharge.current = true;
      } else if (e.kind === "bossCharge") {
        sounds.play("sfx-comet-burst");
        buzz(RUMBLE.charge, 0);
        if (world.twoPlayers) buzz(RUMBLE.charge, 1);
      } else if (e.kind === "icicleFell") sounds.play("sfx-frost-pulse");
      else if (e.kind === "icicleSmashed") sounds.play("sfx-juno");
      else if (e.kind === "geyser") {
        sounds.play("sfx-leak");
        buzz(RUMBLE.geyser, who);
      } else if (e.kind === "secret") {
        sounds.play("sfx-badge");
        setSaid(named(COPY.colonyRun.secret));
      }
      else if (e.kind === "lifted") sounds.play("sfx-mira");
      else if (e.kind === "zapped") sounds.play(e.gone || e.power === "bubble" ? "sfx-bubble-pop" : e.power === "frost" ? "sfx-frost-pulse" : "sfx-hit-clonk");
      else if (e.kind === "shattered") {
        sounds.play("sfx-juno");
        buzz(RUMBLE.shattered, who);
      }
      else if (e.kind === "beacon") {
        sounds.play("sfx-place");
        setSaid(COPY.colonyRun.beacon);
      } else if (e.kind === "fellBack") setSaid(named(COPY.colonyRun.backAtBeacon));
      else if (e.kind === "carried") setSaid(COPY.colonyRun.carried(names[who]));
      else if (e.kind === "gate" || e.kind === "crystal" || e.kind === "shield") {
        const itemId = questions.current[who].shift();
        if (itemId === undefined) {
          // No question left for it (a play holds enough for every gate and crystal; a guest's year may have fewer): it
          // opens by itself (a shield crystal weakens the shield).
          if (e.kind === "gate") world.openGate(e.index);
          else if (e.kind === "crystal") world.takeCrystal(e.index);
          else weakened(world.weakenShield());
          continue;
        }
        setPhase({ kind: "question", at: e.kind, index: e.index, itemId, player: who });
      } else if (e.kind === "end") {
        sounds.play("sfx-wave-clear");
        finish(false);
      }
    }
    redraw((n) => n + 1);
  }

  /** PG3: the shield weaker (a shield crystal's question over), said. */
  function weakened(e: WorldEvent | null) {
    if (e?.kind !== "shieldWeaker") return;
    sounds.play(info.boss === "clank" ? "sfx-boss-phase" : e.left === 0 ? "sfx-bubble-pop" : "sfx-pop-stars");
    setSaid(lines.weaker(e.left));
  }

  /** PG4: player 2 joins (back) part-way, beside player 1, or leaves; only where the play has the guest's questions. */
  function joinTwo() {
    if (!guestHere || !world.join()) return;
    sounds.play("sfx-place");
    setSaid(COPY.colonyRun.joined(names[1]));
    redraw((n) => n + 1);
  }

  function leaveTwo() {
    if (!world.leave()) return;
    setSaid(COPY.colonyRun.left(names[1]));
    setPhase({ kind: "playing" });
  }

  // The scene and the remote call through these, so they always reach this render's handlers.
  const latest = useRef({ handle, onInput, joinTwo });
  useEffect(() => {
    phaseRef.current = phase;
    latest.current = { handle, onInput, joinTwo };
  });
  const onEvents = useCallback((events: readonly WorldEvent[]) => latest.current.handle(events), []);

  const moves = useCallback((who: PlayerIndex): Moves => {
    const pad = pads.current[who];
    const fromRemote = pad === null ? NO_MOVES : remoteMoves(pad);
    return eitherMoves(keyMoves(keys.current, who === 0 ? 1 : 2), fromRemote);
  }, []);
  const pointOf = useCallback((who: PlayerIndex) => (who === 1 ? remote.secondPoint : null), [remote]);

  // The level's drawing, while there is a level (it stays under a question or the pause, stopped).
  const playing = phase.kind === "playing" || phase.kind === "question" || phase.kind === "paused";
  const astronauts = useMemo(() => [choice.astronaut, choice.astronaut2] as const, [choice.astronaut, choice.astronaut2]);
  useEffect(() => {
    const parent = host.current;
    if (!playing || parent === null) return;
    return stage(parent, {
      world,
      astronauts,
      moves,
      pointOf,
      running: () => phaseRef.current.kind === "playing",
      onEvents,
      reducedMotion: reducedMotion(),
      place: info.place,
      expose: (v) => {
        view.current = v;
      },
    });
  }, [playing, world, astronauts, stage, moves, pointOf, onEvents, info.place]);

  // The keyboard while the level runs: held keys move (player 2's too), Esc or P pauses. A question's panel keeps its
  // own keys. Player 2 who has left comes back with a press of their keys.
  useEffect(() => {
    const held = keys.current;
    if (phase.kind !== "playing") {
      held.clear();
      return;
    }
    const ours = new Set([...Object.values(KEYS[1]).flat(), ...(guestHere ? Object.values(KEYS[2]).flat() : [])]);
    const down = (e: KeyboardEvent) => {
      if (PAUSE_KEYS.includes(e.code)) {
        e.preventDefault();
        setPhase({ kind: "paused" });
        return;
      }
      if (!ours.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      held.add(e.code);
      if (!world.twoPlayers && anyMove(keyMoves(held, 2))) latest.current.joinTwo();
    };
    const up = (e: KeyboardEvent) => held.delete(e.code);
    const blur = () => held.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    host.current?.focus();
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, [phase.kind, guestHere, world]);

  // The remotes: their buttons read directly while the level runs (and + pauses); at a question or the pause the one
  // whose turn it is works the page, turned for the sideways hold. Player 2's is looked for only while two can play.
  useEffect(() => {
    if (!remote.enabled) return;
    const watch = (who: PlayerIndex) => {
      let plusWas = false;
      let anyWas = false;
      return (state: RemoteState) => {
        pads.current[who] = state;
        const b = state.buttons;
        const any = b.up || b.down || b.left || b.right || b.a || b.two || b.one || b.plus || (state.nunchuk !== null && Math.abs(state.nunchuk.x) > 0.35);
        if (any && !anyWas) {
          latest.current.onInput?.();
          if (who === 1 && phaseRef.current.kind === "playing" && !world.twoPlayers) latest.current.joinTwo();
        }
        anyWas = any;
        if (b.plus && !plusWas && phaseRef.current.kind === "playing") setPhase({ kind: "paused" });
        plusWas = b.plus;
      };
    };
    const off = remote.onState(watch(0));
    remote.wantSecond(guestHere);
    const off2 = guestHere ? remote.onSecondState(watch(1)) : () => undefined;
    return () => {
      off();
      off2();
      remote.wantSecond(false);
      pads.current = [null, null];
    };
  }, [remote, guestHere, world]);

  // Whose controller works the page: player 2's at their own question, else player 1's.
  const driver: PlayerIndex = phase.kind === "question" ? phase.player : 0;
  useEffect(() => {
    if (!remote.enabled) return;
    remote.setDriver(driver === 1 ? 2 : 1);
    const sideways = pads.current[driver]?.extension !== "Nunchuk";
    remote.setCommandMap(phase.kind === "playing" ? () => null : sideways ? SIDEWAYS : null);
  }, [remote, phase.kind, driver]);
  useEffect(
    () => () => {
      remote.setCommandMap(null);
      remote.setDriver(1);
    },
    [remote],
  );

  // The journeys' hook (development server only; never in the build): to the next gate, then the end (scope §9).
  useEffect(() => {
    if (!import.meta.env.DEV || phase.kind !== "playing") return;
    const hooks = window as unknown as { colonyRunTest?: ColonyRunTest };
    const log = seen.current;
    hooks.colonyRunTest = {
      skipAhead: () => world.skipAhead(),
      heroX: () => world.hero.x,
      heroVx: () => world.hero.vx,
      topSpeed: () => {
        const top = world.topSpeed;
        world.topSpeed = 0;
        return top;
      },
      hearts: () => world.hearts,
      besideAlien: () => world.besideAlien(),
      flashing: () => world.clock < world.hero.bumpedUntil,
      seen: () => log.splice(0),
      nearCrystal: () => world.nearCrystal(),
      placeAt: (col, row) => world.placeAt(col, row),
      crystalOnScreen: (index) => {
        const at = world.crystalAt(index);
        return at === null || view.current === null ? null : view.current.toScreen(at.x, at.y);
      },
      players: () => world.players.length,
      hero2X: () => world.players[1]?.hero.x ?? null,
      underPod: () => world.underPod(),
      power: (who = 0) => world.players[who]?.power ?? null,
      give: (power, who = 0) => world.give(power !== null && isPower(power) ? power : null, who),
      lifting: () => world.players[0]?.lifting ?? null,
      alienOnScreen: (index) => {
        const a = world.aliens[index];
        return a === undefined || view.current === null ? null : view.current.toScreen(a.x + 0.4, a.y + 0.4);
      },
      heroBox: () => ({ w: world.hero.w, gravity: world.hero.gravity }),
      guard: (who = 0) => world.players[who]?.guard ?? null,
      boss: () => (world.boss === null ? null : { shield: world.boss.shield, hits: world.boss.hits, beaten: beaten(world.boss) }),
      toShield: () => world.toShield(),
      overBoss: () => world.overBoss(),
      nearTunnel: () => world.nearTunnel(),
      secrets: () => world.secretsFound.filter(Boolean).length,
      alienToLift: () => {
        const hero = world.hero;
        const near = world.aliens
          .map((a, i) => ({ i, d: Math.abs(a.x - hero.x) + Math.abs(a.y - hero.y) }))
          .filter(({ i }) => world.canLift(i))
          .sort((a, b) => a.d - b.d);
        return near[0]?.i ?? null;
      },
    };
    return () => {
      delete hooks.colonyRunTest;
    };
  }, [phase.kind, world]);

  async function check(given: string): Promise<CheckResult> {
    if (phase.kind !== "question") return { kind: "not-saved" };
    const item = items.get(phase.itemId);
    if (item === undefined) return { kind: "not-saved" };
    const correct = judged(item, given);
    const before = tried[item.itemId]?.attempts ?? item.attempts.map((a) => ({ answer: a.answer, correct: a.correct }));
    const attempts = [...before, { answer: given, correct }];
    // The guest's answers are judged here only, never sent (PD6; R79 refuses them).
    if (!guestIds.has(item.itemId)) {
      answers.add(item.itemId, attempts.length, given);
      void answers.send().then((outcome) => outcome.kind === "stale" && onStale());
    }
    sounds.play(correct ? "sfx-correct" : "sfx-not-quite");
    const status: PanelStatus = correct ? "SUCCEEDED" : attempts.length >= TRIES ? "FAILED" : "UNRESOLVED";
    // A right answer gives a heart back to whoever answered (PG2A), said when the level goes on; at a crystal, a
    // power-up drops too (PG4A).
    if (correct && world.heal(phase.player)) sounds.play("sfx-upgrade");
    if (correct && phase.at === "crystal") world.dropPower(phase.player);
    setTried((t) => ({ ...t, [item.itemId]: { attempts, status } }));
    return { kind: "recorded" };
  }

  /** The question is over: the gate opens (whatever the answer), or the crystal pops; a right answer is a star. */
  function onward() {
    if (phase.kind !== "question") return;
    const right = tried[phase.itemId]?.status === "SUCCEEDED";
    const hearts = COPY.colonyRun.hearts(world.players[phase.player]?.hearts ?? 0);
    if (phase.at === "shield") {
      weakened(world.weakenShield());
      if (right) setSaid(`${COPY.colonyRun.starEarned} ${lines.weaker(world.boss?.shield ?? 0)}`);
    } else if (phase.at === "gate") {
      world.openGate(phase.index);
      sounds.play("sfx-wave-start");
      buzz(RUMBLE.gate, phase.player);
      setSaid(right ? `${COPY.colonyRun.gateOpens} ${COPY.colonyRun.starEarned} ${hearts}` : COPY.colonyRun.gateOpens);
    } else {
      world.takeCrystal(phase.index);
      sounds.play("sfx-pop-stars");
      if (right) setSaid(`${COPY.colonyRun.starEarned} ${hearts} ${COPY.colonyRun.powerDrop}`);
    }
    setPhase({ kind: "playing" });
  }

  const question = phase.kind === "question" ? items.get(phase.itemId) : undefined;
  const state = question === undefined ? undefined : tried[question.itemId];
  const two = world.twoPlayers;
  return (
    <main className={`screen colony-run ${playing ? "colony-run-playing" : ""}`}>
      <header className="colony-run-top">
        <h1>{COPY.playGames.names["colony-run"]}</h1>
        <p className="colony-run-level">{levelName}</p>
        {two ? (
          world.players.map((p, who) => (
            <p key={who} className={`colony-run-player colony-run-player-${who + 1}`}>
              <span className="colony-run-player-tag" aria-hidden="true">
                {who + 1}
              </span>
              <span className="visually-hidden">
                {COPY.colonyRun.hud(names[who === 0 ? 0 : 1], COPY.colonyRun.stars(starsOf(who === 1)), COPY.colonyRun.hearts(p.hearts), holdingWords(p.power, p.guard))}
              </span>
              <span aria-hidden="true">
                {names[who === 0 ? 0 : 1]} <span className="colony-run-stars">★ {starsOf(who === 1)}</span> <HeartRow n={p.hearts} /> <PowerTag power={p.power} />
              </span>
            </p>
          ))
        ) : (
          <>
            <p className="colony-run-stars">
              <span aria-hidden="true">★ </span>
              {COPY.colonyRun.stars(stars)}
            </p>
            <Hearts n={world.hearts} />
            <PowerHeld power={world.players[0]?.power ?? null} guard={world.players[0]?.guard ?? null} />
          </>
        )}
        {phase.kind === "question" ? (
          <p className="colony-run-asks">
            {two ? `${COPY.colonyRun.whose(names[phase.player])}: ` : ""}
            {phase.at === "gate" ? COPY.colonyRun.gate : phase.at === "shield" ? COPY.colonyRun.shieldQuestion : COPY.colonyRun.crystal}
          </p>
        ) : playing ? (
          <p className="colony-run-gates">{world.boss === null ? COPY.colonyRun.gatesLeft(world.gatesLeft) : bossHud(world.boss)}</p>
        ) : null}
        {phase.kind === "playing" ? (
          <button type="button" className="btn btn-small colony-run-pause" tabIndex={-1} onClick={() => setPhase({ kind: "paused" })}>
            {COPY.colonyRun.pause}
          </button>
        ) : null}
      </header>

      {playing ? <div ref={host} className="colony-run-stage" tabIndex={-1} role="application" aria-label={COPY.colonyRun.stage(levelName)} /> : null}
      <p className="visually-hidden" role="status" aria-live="polite">
        {said}
      </p>

      {phase.kind === "question" && question !== undefined ? (
        <div className={two ? `colony-run-turn colony-run-turn-${phase.player + 1}` : undefined}>
          <ItemPanel
            key={question.itemId}
            item={question}
            attempts={state?.attempts ?? question.attempts.map((a) => ({ answer: a.answer, correct: a.correct }))}
            status={state?.status ?? "UNRESOLVED"}
            playId={play.playId}
            clips={clips}
            onCheck={check}
            onContinue={onward}
            onLeave={() => finish(true)}
          />
        </div>
      ) : null}

      {phase.kind === "paused" ? (
        <div className="dialog-backdrop">
          <div className="panel dialog" role="dialog" aria-modal="true" aria-labelledby="colony-run-paused" onKeyDown={escapeOrTrap(() => setPhase({ kind: "playing" }))}>
            <ReturnFocus />
            <h2 id="colony-run-paused">{COPY.colonyRun.paused}</h2>
            <div className="dialog-buttons">
              <button type="button" className="btn btn-big btn-go" autoFocus onClick={() => setPhase({ kind: "playing" })}>
                {COPY.colonyRun.carryOn}
              </button>
              {guestHere && two ? (
                <button type="button" className="btn btn-small" onClick={leaveTwo}>
                  {COPY.colonyRun.p2Leaves}
                </button>
              ) : null}
              {guestHere && !two ? (
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    joinTwo();
                    setPhase({ kind: "playing" });
                  }}
                >
                  {COPY.colonyRun.p2Joins}
                </button>
              ) : null}
              <button type="button" className="btn btn-small" onClick={() => finish(true)}>
                {COPY.colonyRun.saveAndExit}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {phase.kind === "finishing" ? (
        <p className="colony-run-saving" role="status">
          <Spinner gap />
          {COPY.colonyRun.saving}
        </p>
      ) : null}

      {phase.kind === "finish-failed" ? (
        <section className="panel colony-run-end">
          <p role="alert">{COPY.colonyRun.saveFailed}</p>
          <div className="dialog-buttons">
            <button type="button" className="btn btn-big btn-go" autoFocus onClick={() => finish(phase.leaving)}>
              {COPY.playGames.tryAgain}
            </button>
            <button type="button" className="btn btn-small" onClick={onHome}>
              {COPY.colonyRun.homeAnyway}
            </button>
          </div>
        </section>
      ) : null}

      {phase.kind === "finished" ? (
        <FinishScreen
          score={phase.score}
          astronaut={choice.astronaut}
          guest={guestHere ? { name: names[1], right: starsOf(true) } : null}
          hasNext={choice.level + 1 < LEVELS.length}
          onNext={() => {
            saveChoice({ ...choice, level: choice.level + 1 });
            onPlayAgain();
          }}
          onPlayAgain={onPlayAgain}
          onHome={onHome}
        />
      ) : null}
    </main>
  );
}

interface StartScreenProps {
  deckTitle: string;
  choice: Choice;
  onChoose(choice: Choice): void;
  onStart(): void;
  onHome(): void;
}

/** A row of choices (radios) moved through with the arrow keys, as the astronauts and levels are. */
function arrows(event: ReactKeyboardEvent<HTMLButtonElement>, at: number, count: number, pick: (n: number) => void): void {
  const to = event.key === "ArrowRight" || event.key === "ArrowDown" ? at + 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? at - 1 : null;
  if (to === null || to < 0 || to >= count) return;
  event.preventDefault();
  pick(to);
  const group = event.currentTarget.parentElement;
  (group?.querySelectorAll("button")[to] as HTMLButtonElement | undefined)?.focus();
}

/** The six astronauts to choose from; `taken` (the other player's) cannot be chosen. */
function AstronautChoice({ id, label, chosen, taken, onPick }: { id: string; label: string; chosen: AstronautId; taken: AstronautId | null; onPick(a: AstronautId): void }) {
  const open = ASTRONAUTS.filter((a) => a !== taken);
  return (
    <>
      <h2 id={id}>{label}</h2>
      <div className="colony-run-astronauts" role="radiogroup" aria-labelledby={id}>
        {open.map((a, at) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={chosen === a}
            tabIndex={chosen === a ? 0 : -1}
            className="colony-run-astronaut"
            onClick={() => onPick(a)}
            onKeyDown={(e) => arrows(e, at, open.length, (n) => onPick(open[n] ?? a))}
          >
            <img src={assetUrl(frameUrl(astronautArt(a).run, 1))} alt="" width={96} height={a === "sol" ? 144 : 96} />
            <span>{COPY.colonyRun.astronauts[a]}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** The start screen (shown before the play starts; PG4): how many play, each player's astronaut, player 2's school
 *  year, and the level; then Start. The focus starts on Start, with the last choice kept. */
export function ColonyRunStart({ deckTitle, choice, onChoose, onStart, onHome }: StartScreenProps) {
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => start.current?.focus(), []);
  const two = choice.players === 2;
  // PG6, PG7: the world chosen (the chosen level's), and its levels.
  const world = (LEVELS[choice.level] ?? LEVELS[0]!).place;
  const here = levelsOf(world);
  const pickOne = (a: AstronautId) => onChoose({ ...choice, astronaut: a, astronaut2: choice.astronaut2 === a ? (ASTRONAUTS.find((b) => b !== a) ?? "pip") : choice.astronaut2 });
  return (
    <main className="screen colony-run colony-run-start">
      <header className="colony-run-top">
        <h1>{COPY.playGames.names["colony-run"]}</h1>
        <p className="colony-run-level">{deckTitle}</p>
      </header>
      <section className="panel colony-run-choose">
        <h2 id="colony-run-players">{COPY.colonyRun.choosePlayers}</h2>
        <div className="colony-run-levels" role="radiogroup" aria-labelledby="colony-run-players">
          {([1, 2] as const).map((n, at) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={choice.players === n}
              tabIndex={choice.players === n ? 0 : -1}
              className="btn btn-big colony-run-level-choice"
              onClick={() => onChoose({ ...choice, players: n })}
              onKeyDown={(e) => arrows(e, at, 2, (k) => onChoose({ ...choice, players: k === 0 ? 1 : 2 }))}
            >
              {COPY.colonyRun.players(n)}
            </button>
          ))}
        </div>
        <AstronautChoice id="colony-run-astronaut" label={two ? COPY.colonyRun.chooseAstronautFor(1) : COPY.colonyRun.chooseAstronaut} chosen={choice.astronaut} taken={null} onPick={pickOne} />
        {two ? (
          <>
            <AstronautChoice
              id="colony-run-astronaut-2"
              label={COPY.colonyRun.chooseAstronautFor(2)}
              chosen={choice.astronaut2}
              taken={choice.astronaut}
              onPick={(a) => onChoose({ ...choice, astronaut2: a })}
            />
            <h2 id="colony-run-guest-year">{COPY.colonyRun.guestYear}</h2>
            <div className="colony-run-levels colony-run-years" role="radiogroup" aria-labelledby="colony-run-guest-year">
              {COPY.colonyRun.schoolYears.map((year, at) => (
                <button
                  key={year}
                  type="button"
                  role="radio"
                  aria-checked={choice.guestYear === at}
                  tabIndex={choice.guestYear === at ? 0 : -1}
                  className="btn btn-big colony-run-level-choice"
                  onClick={() => onChoose({ ...choice, guestYear: at })}
                  onKeyDown={(e) => arrows(e, at, COPY.colonyRun.schoolYears.length, (n) => onChoose({ ...choice, guestYear: n }))}
                >
                  {year}
                </button>
              ))}
            </div>
            <p className="colony-run-keys">{COPY.colonyRun.guestNote}</p>
          </>
        ) : null}
        <h2 id="colony-run-worlds">{COPY.colonyRun.chooseWorld}</h2>
        <div className="colony-run-levels" role="radiogroup" aria-labelledby="colony-run-worlds">
          {PLACES.map((place, at) => (
            <button
              key={place}
              type="button"
              role="radio"
              aria-checked={world === place}
              tabIndex={world === place ? 0 : -1}
              className="btn btn-big colony-run-level-choice"
              onClick={() => onChoose({ ...choice, level: firstOf(place) })}
              onKeyDown={(e) => arrows(e, at, PLACES.length, (n) => onChoose({ ...choice, level: firstOf(PLACES[n] ?? "moon") }))}
            >
              {COPY.colonyRun.worlds[place] ?? place}
            </button>
          ))}
        </div>
        <h2 id="colony-run-levels">{COPY.colonyRun.chooseLevel}</h2>
        <div className="colony-run-levels" role="radiogroup" aria-labelledby="colony-run-levels">
          {here.map((at, n) => (
            <button
              key={LEVELS[at]?.id ?? at}
              type="button"
              role="radio"
              aria-checked={choice.level === at}
              tabIndex={choice.level === at ? 0 : -1}
              className="btn btn-big colony-run-level-choice"
              onClick={() => onChoose({ ...choice, level: at })}
              onKeyDown={(e) => arrows(e, n, here.length, (m) => onChoose({ ...choice, level: here[m] ?? at }))}
            >
              {levelTitle(at)}
            </button>
          ))}
        </div>
        <p className="colony-run-keys">{COPY.colonyRun.keys}</p>
        {two ? <p className="colony-run-keys">{COPY.colonyRun.keys2}</p> : null}
        <div className="dialog-buttons">
          <button ref={start} type="button" className="btn btn-big btn-go" onClick={onStart}>
            {COPY.colonyRun.start}
          </button>
          <button type="button" className="btn btn-small" onClick={onHome}>
            {COPY.playGames.home}
          </button>
        </div>
      </section>
    </main>
  );
}

interface FinishProps {
  score: PlayScore;
  astronaut: AstronautId;
  /** PG4: player 2's name and right answers (counted here only). */
  guest: { name: string; right: number } | null;
  hasNext: boolean;
  onNext(): void;
  onPlayAgain(): void;
  onHome(): void;
}

function FinishScreen({ score, astronaut, guest, hasNext, onNext, onPlayAgain, onHome }: FinishProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel colony-run-end" aria-labelledby="colony-run-finished">
      <img src={assetUrl(frameUrl(astronautArt(astronaut).jump, 1))} alt="" width={128} height={astronaut === "sol" ? 192 : 128} />
      <h2 id="colony-run-finished" ref={heading} tabIndex={-1}>
        {COPY.colonyRun.finished}
      </h2>
      <p className="colony-run-earned">{COPY.colonyRun.earned(score.succeeded)}</p>
      {guest !== null ? <p className="colony-run-earned">{COPY.colonyRun.guestEarned(guest.name, guest.right)}</p> : null}
      <div className="dialog-buttons">
        {hasNext ? (
          <button type="button" className="btn btn-big btn-go" onClick={onNext}>
            {COPY.colonyRun.nextLevel}
          </button>
        ) : null}
        <button type="button" className={`btn btn-big ${hasNext ? "" : "btn-go"}`} onClick={onPlayAgain}>
          {COPY.colonyRun.playAgain}
        </button>
        <button type="button" className="btn btn-big" onClick={onHome}>
          {COPY.playGames.home}
        </button>
      </div>
    </section>
  );
}

/** The hearts (PG2A): full ones and empty ones, and the count in words for a screen reader. */
/** PG4A: the power-up held, as a chip in its colour (the bar, one player); read out as "Holding the …". */
function PowerHeld({ power, guard }: { power: PowerKind | null; guard: ProtectionKind | null }) {
  if (power === null && guard === null) return null;
  return (
    <p className="colony-run-power">
      <span className="visually-hidden">{holdingWords(power, guard)}</span>
      <PowerTag power={power} />
      <PowerTag power={guard} />
    </p>
  );
}

/** A level's name: "Level 2: …" (counted in its world), or for a boss's arena (PG3) "The boss: …". */
function levelTitle(at: number): string {
  const level = LEVELS[at] ?? LEVELS[0]!;
  const n = levelsOf(level.place).indexOf(at) + 1;
  return level.boss === null ? COPY.colonyRun.levelName(n, level.title) : COPY.colonyRun.bossLevelName(level.title);
}

/** PG6, PG7: a world's levels (their places in LEVELS), in order, and its first. */
function levelsOf(place: Place): number[] {
  return LEVELS.flatMap((l, at) => (l.place === place ? [at] : []));
}

function firstOf(place: Place): number {
  return levelsOf(place)[0] ?? 0;
}

/** PG3: the bar in the boss's arena: the questions to weaken the shield, then the jumps to win, then the airlock. */
function bossHud(boss: Boss): string {
  if (beaten(boss)) return COPY.colonyRun.bossBeatenHud;
  return shieldUp(boss) ? COPY.colonyRun.shieldLeft(boss.shield) : `${COPY.colonyRun.shieldLeft(0)} ${COPY.colonyRun.jumpsLeft(boss.hits)}`;
}

/** "Holding the …" for a power-up, a protection (PG4C), or both; "" for neither. */
function holdingWords(power: PowerKind | null, guard: ProtectionKind | null): string {
  const name = (k: PowerKind) => COPY.colonyRun.powers[k] ?? k;
  if (power !== null && guard !== null) return COPY.colonyRun.holdingBoth(name(power), name(guard));
  const one = power ?? guard;
  return one === null ? "" : COPY.colonyRun.holding(name(one));
}

/** The chip itself (the bar's text is read by the line it is in). */
function PowerTag({ power }: { power: PowerKind | null }) {
  if (power === null) return null;
  return (
    <span className="colony-run-power-tag" aria-hidden="true" style={{ backgroundColor: `#${POWER_COLOURS[power].toString(16).padStart(6, "0")}` }}>
      {COPY.colonyRun.powers[power] ?? power}
    </span>
  );
}

function Hearts({ n }: { n: number }) {
  return (
    <p className="colony-run-hearts">
      <HeartRow n={n} className="" />
      <span className="visually-hidden">{COPY.colonyRun.hearts(n)}</span>
    </p>
  );
}

/** The hearts as pictures only (the words are said beside them). */
function HeartRow({ n, className = "colony-run-heart-row" }: { n: number; className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      {Array.from({ length: HEARTS }, (_, i) => (
        <span key={i} className={i < n ? "colony-run-heart" : "colony-run-heart colony-run-heart-empty"}>
          ♥
        </span>
      ))}
    </span>
  );
}
