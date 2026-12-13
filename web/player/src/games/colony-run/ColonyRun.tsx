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
import type { ClipPlayer } from "@scd/shared/audio";
import type { CheckResult, PanelAttempt, PanelStatus } from "@scd/shared/learning";
import { Spinner } from "@scd/shared/spinner";
import { assetUrl } from "@scd/shared/assets";
import { escapeOrTrap, LIMITS, ReturnFocus } from "@scd/shared";
import { frameUrl } from "@scd/shared/map";
import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { COPY } from "../../copy/en-GB";
import { sounds } from "../../sound/board";
import type { RemoteCommand } from "../../wii/controls";
import type { RemoteState } from "../../wii/remote";
import type { CommandMap } from "../../wii/service";
import { ItemPanel } from "../ItemPanel";
import { judged, panelOfItem } from "../panelItem";
import type { PlayAnswers } from "../playSession";
import type { PlayScore, PlayView } from "../types";
import { ASTRONAUTS, astronautArt, type AstronautId } from "./art";
import { type Moves, NO_MOVES } from "./hero";
import { eitherMoves, KEYS, keyMoves, remoteMoves } from "./input";
import { LEVELS } from "./levels";
import type { StageDeps, StageView } from "./scene";
import { HEARTS, World, type WorldEvent } from "./world";
import "./colony-run.css";

const TRIES = LIMITS.games.attemptsPerItem;
const CHOICE_KEY = "scd-colony-run";
const PAUSE_KEYS = ["Escape", "KeyP"];

/** The remote as this screen uses it (wii/service.ts RemoteService). */
export interface GameRemote {
  readonly enabled: boolean;
  onState(listener: (state: RemoteState) => void): () => void;
  setCommandMap(map: CommandMap | null): void;
  /** Buzzes the remote for `ms` (PG2A). */
  rumble(ms: number): void;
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
}

/** How long the remote buzzes, ms (PG2A) [ASSUMPTION: to tune on the TV]. */
const RUMBLE = { hit: 220, outOfHearts: 550, stomp: 70, gate: 160, broke: 120 } as const;

export interface ColonyRunProps {
  play: PlayView;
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

interface Choice {
  astronaut: AstronautId;
  level: number;
}

function loadChoice(): Choice {
  try {
    const saved = JSON.parse(localStorage.getItem(CHOICE_KEY) ?? "null") as Partial<Choice> | null;
    const astronaut = ASTRONAUTS.find((a) => a === saved?.astronaut) ?? "nova";
    const level = typeof saved?.level === "number" && saved.level >= 0 && saved.level < LEVELS.length ? saved.level : 0;
    return { astronaut, level };
  } catch {
    return { astronaut: "nova", level: 0 };
  }
}

function saveChoice(choice: Choice): void {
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
  | { kind: "choose" }
  | { kind: "playing" }
  | { kind: "question"; at: "gate" | "crystal"; index: number; itemId: string }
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

export function ColonyRun({ play, deckTitle, answers, clips, remote, onHome, onPlayAgain, onStale, onInput, stage = phaserStage }: ColonyRunProps) {
  const [choice, setChoice] = useState<Choice>(loadChoice);
  const [phase, setPhase] = useState<Phase>({ kind: "choose" });
  const [tried, setTried] = useState<Record<string, Tried>>({});
  const [said, setSaid] = useState("");
  const items = useMemo(() => new Map(play.items.map((item) => [item.itemId, item])), [play.items]);
  // The questions still to ask, in the play's order: shown in the panel and not already resolved.
  const questions = useRef<string[]>(play.items.filter((item) => item.status === "UNRESOLVED" && panelOfItem(item) !== null).map((item) => item.itemId));
  // The level being played: a World changes as it steps (the scene steps it), and a redraw shows what it says now.
  const [world, setWorld] = useState<World | null>(null);
  const [, redraw] = useState(0);
  const phaseRef = useRef(phase);
  const keys = useRef(new Set<string>());
  /** What the level did, for the journeys' hook (development server only). */
  const seen = useRef<string[]>([]);
  const pad = useRef<RemoteState | null>(null);
  const host = useRef<HTMLDivElement>(null);
  /** The stage's view, for the journeys' hook. */
  const view = useRef<StageView | null>(null);
  const stars = Object.values(tried).filter((t) => t.status === "SUCCEEDED").length;

  const info = LEVELS[choice.level] ?? LEVELS[0]!;
  const levelName = COPY.colonyRun.levelName(choice.level + 1, info.title);

  function begin() {
    saveChoice(choice);
    setWorld(new World(info.level));
    setPhase({ kind: "playing" });
  }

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

  // What the level does: sounds, words for a screen reader, and a question at a gate or crystal.
  function handle(events: readonly WorldEvent[]) {
    if (world === null) return;
    if (import.meta.env.DEV) seen.current.push(...events.map((e) => e.kind));
    for (const e of events) {
      if (e.kind === "stomp" || e.kind === "spinHit") {
        sounds.play(e.gone ? "sfx-bubble-pop" : "sfx-hit-clonk");
        if (e.kind === "stomp") remote.rumble(RUMBLE.stomp);
      } else if (e.kind === "bump") {
        sounds.play("sfx-hit-clonk");
        remote.rumble(RUMBLE.hit);
        if (world.hearts > 0) setSaid(COPY.colonyRun.ouch(world.hearts));
      } else if (e.kind === "outOfHearts") {
        sounds.play("sfx-leak");
        remote.rumble(RUMBLE.outOfHearts);
        setSaid(COPY.colonyRun.outOfHearts);
      } else if (e.kind === "spun") sounds.play("sfx-frost-pulse");
      else if (e.kind === "doubleJumped") sounds.play("sfx-click");
      else if (e.kind === "pounded") sounds.play("sfx-comet-burst");
      else if (e.kind === "bounced") sounds.play("sfx-mira");
      else if (e.kind === "broke") {
        sounds.play("sfx-juno");
        remote.rumble(RUMBLE.broke);
      } else if (e.kind === "combo") {
        sounds.play("sfx-badge");
        setSaid(COPY.colonyRun.combo(e.healed, world.hearts));
      } else if (e.kind === "bubble") {
        sounds.play(e.healed ? "sfx-upgrade" : "sfx-bubble-pop");
        if (e.healed) setSaid(COPY.colonyRun.bubble(world.hearts));
      } else if (e.kind === "grab") sounds.play("sfx-orion");
      else if (e.kind === "beacon") {
        sounds.play("sfx-place");
        setSaid(COPY.colonyRun.beacon);
      } else if (e.kind === "fellBack") setSaid(COPY.colonyRun.backAtBeacon);
      else if (e.kind === "gate" || e.kind === "crystal") {
        const itemId = questions.current.shift();
        if (itemId === undefined) {
          // No question left for it (a play holds enough for every gate and crystal): it opens by itself.
          if (e.kind === "gate") world.openGate(e.index);
          else world.takeCrystal(e.index);
          continue;
        }
        setPhase({ kind: "question", at: e.kind, index: e.index, itemId });
      } else if (e.kind === "end") {
        sounds.play("sfx-wave-clear");
        finish(false);
      }
    }
    redraw((n) => n + 1);
  }

  // The scene and the remote call through these, so they always reach this render's handlers.
  const latest = useRef({ handle, onInput });
  useEffect(() => {
    phaseRef.current = phase;
    latest.current = { handle, onInput };
  });
  const onEvents = useCallback((events: readonly WorldEvent[]) => latest.current.handle(events), []);

  const moves = useCallback((): Moves => {
    const fromRemote = pad.current === null ? NO_MOVES : remoteMoves(pad.current);
    return eitherMoves(keyMoves(keys.current, 1), fromRemote);
  }, []);

  // The level's drawing, while there is a level (it stays under a question or the pause, stopped).
  const playing = phase.kind === "playing" || phase.kind === "question" || phase.kind === "paused";
  const astronaut = choice.astronaut;
  useEffect(() => {
    const parent = host.current;
    if (!playing || parent === null || world === null) return;
    return stage(parent, {
      world,
      astronaut,
      moves,
      running: () => phaseRef.current.kind === "playing",
      onEvents,
      reducedMotion: reducedMotion(),
      expose: (v) => {
        view.current = v;
      },
    });
  }, [playing, world, astronaut, stage, moves, onEvents]);

  // The keyboard while the level runs: held keys move, Esc or P pauses. A question's panel keeps its own keys.
  useEffect(() => {
    const held = keys.current;
    if (phase.kind !== "playing") {
      held.clear();
      return;
    }
    const ours = new Set(Object.values(KEYS[1]).flat());
    const down = (e: KeyboardEvent) => {
      if (PAUSE_KEYS.includes(e.code)) {
        e.preventDefault();
        setPhase({ kind: "paused" });
        return;
      }
      if (!ours.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      held.add(e.code);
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
  }, [phase.kind]);

  // The remote: its buttons read directly while the level runs (and + pauses); at a question or the pause it works the
  // page, turned for the sideways hold.
  useEffect(() => {
    if (!remote.enabled) return;
    let plusWas = false;
    let anyWas = false;
    const off = remote.onState((state) => {
      pad.current = state;
      const b = state.buttons;
      const any = b.up || b.down || b.left || b.right || b.a || b.two || b.one || b.plus || (state.nunchuk !== null && Math.abs(state.nunchuk.x) > 0.35);
      if (any && !anyWas) latest.current.onInput?.();
      anyWas = any;
      if (b.plus && !plusWas && phaseRef.current.kind === "playing") setPhase({ kind: "paused" });
      plusWas = b.plus;
    });
    return () => {
      off();
      pad.current = null;
    };
  }, [remote]);

  useEffect(() => {
    if (!remote.enabled) return;
    const sideways = pad.current?.extension !== "Nunchuk";
    remote.setCommandMap(phase.kind === "playing" ? () => null : sideways ? SIDEWAYS : null);
  }, [remote, phase.kind]);
  useEffect(() => () => remote.setCommandMap(null), [remote]);

  // The journeys' hook (development server only; never in the build): to the next gate, then the end (scope §9).
  useEffect(() => {
    if (!import.meta.env.DEV || phase.kind !== "playing" || world === null) return;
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
    answers.add(item.itemId, attempts.length, given);
    void answers.send().then((outcome) => outcome.kind === "stale" && onStale());
    sounds.play(correct ? "sfx-correct" : "sfx-not-quite");
    const status: PanelStatus = correct ? "SUCCEEDED" : attempts.length >= TRIES ? "FAILED" : "UNRESOLVED";
    // A right answer gives a heart back (PG2A), said when the level goes on.
    if (correct && world?.heal() === true) sounds.play("sfx-upgrade");
    setTried((t) => ({ ...t, [item.itemId]: { attempts, status } }));
    return { kind: "recorded" };
  }

  /** The question is over: the gate opens (whatever the answer), or the crystal pops; a right answer is a star. */
  function onward() {
    const w = world;
    if (phase.kind !== "question" || w === null) return;
    const right = tried[phase.itemId]?.status === "SUCCEEDED";
    if (phase.at === "gate") {
      w.openGate(phase.index);
      sounds.play("sfx-wave-start");
      remote.rumble(RUMBLE.gate);
      setSaid(right ? `${COPY.colonyRun.gateOpens} ${COPY.colonyRun.starEarned} ${COPY.colonyRun.hearts(w.hearts)}` : COPY.colonyRun.gateOpens);
    } else {
      w.takeCrystal(phase.index);
      sounds.play("sfx-pop-stars");
      if (right) setSaid(`${COPY.colonyRun.starEarned} ${COPY.colonyRun.hearts(w.hearts)}`);
    }
    setPhase({ kind: "playing" });
  }

  if (phase.kind === "choose") {
    return <StartScreen deckTitle={deckTitle} choice={choice} onChoose={setChoice} onStart={begin} onHome={onHome} />;
  }

  const w = world;
  const question = phase.kind === "question" ? items.get(phase.itemId) : undefined;
  const state = question === undefined ? undefined : tried[question.itemId];
  return (
    <main className={`screen colony-run ${playing ? "colony-run-playing" : ""}`}>
      <header className="colony-run-top">
        <h1>{COPY.playGames.names["colony-run"]}</h1>
        <p className="colony-run-level">{levelName}</p>
        <p className="colony-run-stars">
          <span aria-hidden="true">★ </span>
          {COPY.colonyRun.stars(stars)}
        </p>
        {w !== null ? <Hearts n={w.hearts} /> : null}
        {phase.kind === "question" ? (
          <p className="colony-run-asks">{phase.at === "gate" ? COPY.colonyRun.gate : COPY.colonyRun.crystal}</p>
        ) : w !== null && playing ? (
          <p className="colony-run-gates">{COPY.colonyRun.gatesLeft(w.gatesLeft)}</p>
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

/** Choose the astronaut and the level, then Start. The focus starts on Start, with the last choice kept. */
function StartScreen({ deckTitle, choice, onChoose, onStart, onHome }: StartScreenProps) {
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => start.current?.focus(), []);
  const arrows = (event: ReactKeyboardEvent<HTMLButtonElement>, at: number, count: number, pick: (n: number) => void) => {
    const to = event.key === "ArrowRight" || event.key === "ArrowDown" ? at + 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? at - 1 : null;
    if (to === null || to < 0 || to >= count) return;
    event.preventDefault();
    pick(to);
    const group = event.currentTarget.parentElement;
    (group?.querySelectorAll("button")[to] as HTMLButtonElement | undefined)?.focus();
  };
  return (
    <main className="screen colony-run colony-run-start">
      <header className="colony-run-top">
        <h1>{COPY.playGames.names["colony-run"]}</h1>
        <p className="colony-run-level">{deckTitle}</p>
      </header>
      <section className="panel colony-run-choose">
        <h2 id="colony-run-astronaut">{COPY.colonyRun.chooseAstronaut}</h2>
        <div className="colony-run-astronauts" role="radiogroup" aria-labelledby="colony-run-astronaut">
          {ASTRONAUTS.map((id, at) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={choice.astronaut === id}
                tabIndex={choice.astronaut === id ? 0 : -1}
                className="colony-run-astronaut"
                onClick={() => onChoose({ ...choice, astronaut: id })}
                onKeyDown={(e) => arrows(e, at, ASTRONAUTS.length, (n) => onChoose({ ...choice, astronaut: ASTRONAUTS[n] ?? id }))}
              >
                <img src={assetUrl(frameUrl(astronautArt(id).run, 1))} alt="" width={96} height={id === "sol" ? 144 : 96} />
                <span>{COPY.colonyRun.astronauts[id]}</span>
              </button>
          ))}
        </div>
        <h2 id="colony-run-levels">{COPY.colonyRun.chooseLevel}</h2>
        <div className="colony-run-levels" role="radiogroup" aria-labelledby="colony-run-levels">
          {LEVELS.map((level, at) => (
              <button
                key={level.id}
                type="button"
                role="radio"
                aria-checked={choice.level === at}
                tabIndex={choice.level === at ? 0 : -1}
                className="btn btn-big colony-run-level-choice"
                onClick={() => onChoose({ ...choice, level: at })}
                onKeyDown={(e) => arrows(e, at, LEVELS.length, (n) => onChoose({ ...choice, level: n }))}
              >
                {COPY.colonyRun.levelName(at + 1, level.title)}
              </button>
          ))}
        </div>
        <p className="colony-run-keys">{COPY.colonyRun.keys}</p>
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

function FinishScreen({ score, astronaut, hasNext, onNext, onPlayAgain, onHome }: { score: PlayScore; astronaut: AstronautId; hasNext: boolean; onNext(): void; onPlayAgain(): void; onHome(): void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel colony-run-end" aria-labelledby="colony-run-finished">
      <img src={assetUrl(frameUrl(astronautArt(astronaut).jump, 1))} alt="" width={128} height={astronaut === "sol" ? 192 : 128} />
      <h2 id="colony-run-finished" ref={heading} tabIndex={-1}>
        {COPY.colonyRun.finished}
      </h2>
      <p className="colony-run-earned">{COPY.colonyRun.earned(score.succeeded)}</p>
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
function Hearts({ n }: { n: number }) {
  return (
    <p className="colony-run-hearts">
      <span aria-hidden="true">
        {Array.from({ length: HEARTS }, (_, i) => (
          <span key={i} className={i < n ? "colony-run-heart" : "colony-run-heart colony-run-heart-empty"}>
            ♥
          </span>
        ))}
      </span>
      <span className="visually-hidden">{COPY.colonyRun.hearts(n)}</span>
    </p>
  );
}
