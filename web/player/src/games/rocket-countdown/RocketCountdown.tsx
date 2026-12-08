// Rocket Countdown (scope-more-games.md §4, D4; MG5): a fast-facts sprint. The child presses Start; the countdown the
// play pinned (longer for Reception to Year 2) runs while the questions come one at a time in the shared learning
// panel. A right answer adds fuel and the next question comes at once; a wrong one is tried again, and after the last
// try the panel shows the answer. When the countdown ends (or the questions run out) the rocket always launches, higher
// with more fuel (no fail state), and the play finishes (R79 `finish`). Every answer is sent and counts (D8).
import { useClip, type ClipPlayer, type ClipRef } from "@scd/shared/audio";
import { LearningPanel, type CheckResult, type PanelStatus } from "@scd/shared/learning";
import { Spinner } from "@scd/shared/spinner";
import { LIMITS } from "@scd/shared";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { COPY } from "../../copy/en-GB";
import { sounds } from "../../sound/board";
import { judged, panelOfItem } from "../panelItem";
import type { PlayAnswers } from "../playSession";
import type { PlayItem, PlayView } from "../types";
import { clockText, countdownOf, heightShare, secondsLeft } from "./flight";
import "./rocket-countdown.css";

const TRIES = LIMITS.games.attemptsPerItem;
const TICK_MS = 250;
const SAID_AT: readonly number[] = [30, 10]; // the seconds left the status line says aloud

interface Tried {
  attempts: { answer: string; correct: boolean }[];
  status: PanelStatus;
}

type Phase =
  | { kind: "ready" }
  | { kind: "counting" }
  | { kind: "leaving" }
  | { kind: "leave-failed" }
  | { kind: "launched"; saved: "saving" | "saved" | "failed" };

export interface RocketCountdownProps {
  play: PlayView;
  deckTitle: string;
  /** The game's rocket (an approved `rocket` picture), or null for the built-in one. */
  rocket: string | null;
  answers: Pick<PlayAnswers, "add" | "send">;
  clips: ClipPlayer;
  onHome(): void;
  onPlayAgain(): void;
  /** Another browser took the lease: the screen says so and stops. */
  onStale(): void;
  /** The clock, in milliseconds (tests pass their own). */
  now?: () => number;
}

/** The questions still to ask, in the play's order: shown in the panel, and not already resolved (a reloaded play). */
function questionsOf(play: PlayView): string[] {
  return play.items.filter((item) => item.status === "UNRESOLVED" && panelOfItem(item) !== null).map((item) => item.itemId);
}

export function RocketCountdown({ play, deckTitle, rocket, answers, clips, onHome, onPlayAgain, onStale, now = Date.now }: RocketCountdownProps) {
  const items = useMemo(() => new Map(play.items.map((item) => [item.itemId, item])), [play.items]);
  const seconds = countdownOf(play);
  const [queue, setQueue] = useState<string[]>(() => questionsOf(play));
  const [tried, setTried] = useState<Record<string, Tried>>({});
  const [fuel, setFuel] = useState(() => play.items.filter((item) => item.status === "SUCCEEDED").length);
  const [phase, setPhase] = useState<Phase>({ kind: "ready" });
  const [left, setLeft] = useState(seconds);
  const [said, setSaid] = useState("");
  const startedAt = useRef(0);
  const ended = useRef(false);

  const current = queue[0];
  const item = current === undefined ? undefined : items.get(current);

  /** The countdown is over, or the questions ran out: the rocket launches and the play finishes. */
  function launch() {
    if (ended.current) return;
    ended.current = true;
    sounds.play("sfx-wave-start");
    setPhase({ kind: "launched", saved: "saving" });
    void save();
  }

  async function save() {
    const outcome = await answers.send(true);
    if (outcome.kind === "stale") return onStale();
    const ok = outcome.kind === "ok" && outcome.reply !== null;
    if (ok) sounds.play("sfx-reward");
    setPhase({ kind: "launched", saved: ok ? "saved" : "failed" });
  }

  function retry() {
    setPhase({ kind: "launched", saved: "saving" });
    void save();
  }

  /** Save and exit: the play finishes where it is (no launch), then Home. */
  async function leave() {
    ended.current = true;
    setPhase({ kind: "leaving" });
    const outcome = await answers.send(true);
    if (outcome.kind === "stale") return onStale();
    if (outcome.kind !== "ok" || outcome.reply === null) return setPhase({ kind: "leave-failed" });
    onHome();
  }

  function begin() {
    if (queue.length === 0) return launch(); // nothing left to ask: lift-off at once
    startedAt.current = now();
    setPhase({ kind: "counting" });
  }

  // The countdown: a tick a quarter of a second, on the clock (so a slow tick never adds time).
  useEffect(() => {
    if (phase.kind !== "counting") return;
    const timer = setInterval(() => {
      const remaining = secondsLeft(startedAt.current, seconds, now());
      setLeft(remaining);
      if (SAID_AT.includes(remaining)) setSaid(COPY.rocket.secondsLeft(remaining));
      if (remaining === 0) launch();
    }, TICK_MS);
    return () => clearInterval(timer);
  });

  async function check(given: string): Promise<CheckResult> {
    if (item === undefined || phase.kind !== "counting") return { kind: "not-saved" };
    const correct = judged(item, given);
    const before = tried[item.itemId]?.attempts ?? item.attempts.map((a) => ({ answer: a.answer, correct: a.correct }));
    const attempts = [...before, { answer: given, correct }];
    answers.add(item.itemId, attempts.length, given);
    void answers.send().then((outcome) => outcome.kind === "stale" && onStale());
    if (correct) {
      // Fuel, and the next question at once: a sprint has no Continue after a right answer.
      sounds.play("sfx-correct");
      setFuel((f) => f + 1);
      setSaid(COPY.rocket.addedFuel(fuel + 1));
      next();
      return { kind: "recorded" };
    }
    sounds.play("sfx-not-quite");
    setTried((t) => ({ ...t, [item.itemId]: { attempts, status: attempts.length >= TRIES ? "FAILED" : "UNRESOLVED" } }));
    return { kind: "recorded" }; // the panel says try again, or (the last try) shows the answer and Continue
  }

  function next() {
    const rest = queue.slice(1);
    setQueue(rest);
    if (rest.length === 0) launch();
  }

  const share = phase.kind === "launched" ? heightShare(fuel) : 0;
  return (
    <main className={`screen rocket-countdown rocket-countdown-${phase.kind}`}>
      <header className="rocket-countdown-top">
        <h1>{COPY.playGames.names["rocket-countdown"]}</h1>
        <p className="rocket-countdown-deck">{deckTitle}</p>
        {phase.kind === "counting" ? (
          <p className="rocket-countdown-clock">
            <span className="rocket-countdown-time">{COPY.rocket.timeLeft(clockText(left))}</span>
            <span className="rocket-countdown-fuel">{COPY.rocket.fuel(fuel)}</span>
          </p>
        ) : null}
        <p className="visually-hidden" role="status" aria-live="polite">
          {phase.kind === "counting" ? said : ""}
        </p>
      </header>

      <div className="rocket-countdown-stage">
        <Sky rocket={rocket} fuel={fuel} share={share} flying={phase.kind === "launched"} />

        {phase.kind === "ready" ? (
          <section className="panel rocket-countdown-ready" aria-labelledby="rocket-countdown-intro">
            <p id="rocket-countdown-intro">{COPY.rocket.intro}</p>
            <p className="rocket-countdown-time">{COPY.rocket.timeLeft(clockText(seconds))}</p>
            <button type="button" className="btn btn-big btn-go" autoFocus onClick={begin}>
              {COPY.rocket.start}
            </button>
          </section>
        ) : null}

        {phase.kind === "counting" && item !== undefined ? (
          <QuestionPanel
            key={item.itemId}
            item={item}
            tried={tried[item.itemId]}
            playId={play.playId}
            clips={clips}
            onCheck={check}
            onContinue={next}
            onLeave={() => void leave()}
          />
        ) : null}

        {phase.kind === "leaving" ? (
          <p className="rocket-countdown-saving" role="status">
            <Spinner gap />
            {COPY.rocket.saving}
          </p>
        ) : null}

        {phase.kind === "leave-failed" ? (
          <section className="panel rocket-countdown-end">
            <p role="alert">{COPY.rocket.saveFailed}</p>
            <div className="dialog-buttons">
              <button type="button" className="btn btn-big btn-go" autoFocus onClick={() => void leave()}>
                {COPY.playGames.tryAgain}
              </button>
              <button type="button" className="btn btn-small" onClick={onHome}>
                {COPY.rocket.homeAnyway}
              </button>
            </div>
          </section>
        ) : null}

        {phase.kind === "launched" ? (
          <LiftOff fuel={fuel} saved={phase.saved} onRetry={retry} onHome={onHome} onPlayAgain={onPlayAgain} />
        ) : null}
      </div>
    </main>
  );
}

/** The sky with the rocket on its pad (and its fuel gauge), or flying up to its height after the launch. */
function Sky({ rocket, fuel, share, flying }: { rocket: string | null; fuel: number; share: number; flying: boolean }) {
  const style = { "--rocket-height": String(share) } as CSSProperties;
  return (
    <div className={`rocket-countdown-sky ${flying ? "is-flying" : ""}`} style={style} aria-hidden="true">
      <span className="rocket-countdown-cloud" />
      <span className="rocket-countdown-moon" />
      <span className="rocket-countdown-mars" />
      <span className="rocket-countdown-jupiter" />
      <div className="rocket-countdown-rocket">
        {rocket !== null ? <img src={rocket} alt="" /> : <BuiltInRocket />}
        {flying ? <span className="rocket-countdown-flame" /> : null}
      </div>
      <span className="rocket-countdown-pad" />
      {!flying ? (
        <span className="rocket-countdown-gauge" title={COPY.rocket.gauge(fuel)}>
          <span className="rocket-countdown-gauge-level" style={{ height: `${Math.min(100, fuel * 4)}%` }} />
        </span>
      ) : null}
    </div>
  );
}

function QuestionPanel({
  item,
  tried,
  playId,
  clips,
  onCheck,
  onContinue,
  onLeave,
}: {
  item: PlayItem;
  tried: Tried | undefined;
  playId: string;
  clips: ClipPlayer;
  onCheck(answer: string): Promise<CheckResult>;
  onContinue(): void;
  onLeave(): void;
}) {
  const activity = useMemo(() => panelOfItem(item), [item]);
  const prompt = useMemo<ClipRef | null>(
    () => (item.clips["prompt"] ? { runId: playId, slotId: item.itemId, variant: "prompt", clipKey: item.clips["prompt"], play: true } : null),
    [item, playId],
  );
  const instruction = useMemo<ClipRef | null>(
    () => (item.clips["instruction"] ? { runId: playId, slotId: item.itemId, variant: "instruction", clipKey: item.clips["instruction"], play: true } : null),
    [item, playId],
  );
  const audio = useClip(clips, prompt);
  const readToMe = useClip(clips, instruction);
  useEffect(() => () => clips.stop(), [clips]);
  if (activity === null) return null;
  const attempts = tried?.attempts ?? item.attempts.map((a) => ({ answer: a.answer, correct: a.correct }));
  return (
    <LearningPanel
      activity={activity}
      attempts={attempts}
      status={tried?.status ?? "UNRESOLVED"}
      audio={audio}
      readToMe={readToMe}
      onCheck={onCheck}
      onContinue={onContinue}
      onSaveAndExit={onLeave}
    />
  );
}

function LiftOff({
  fuel,
  saved,
  onRetry,
  onHome,
  onPlayAgain,
}: {
  fuel: number;
  saved: "saving" | "saved" | "failed";
  onRetry(): void;
  onHome(): void;
  onPlayAgain(): void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel rocket-countdown-end" aria-labelledby="rocket-countdown-lift-off">
      <h2 id="rocket-countdown-lift-off" ref={heading} tabIndex={-1}>
        {COPY.rocket.liftOff}
      </h2>
      <p>{COPY.rocket.flew(fuel)}</p>
      <p>{COPY.rocket.right(fuel)}</p>
      {saved === "saving" ? (
        <p className="rocket-countdown-saving" role="status">
          <Spinner gap />
          {COPY.rocket.saving}
        </p>
      ) : null}
      {saved === "failed" ? (
        <>
          <p role="alert">{COPY.rocket.saveFailed}</p>
          <div className="dialog-buttons">
            <button type="button" className="btn btn-big btn-go" onClick={onRetry}>
              {COPY.playGames.tryAgain}
            </button>
            <button type="button" className="btn btn-small" onClick={onHome}>
              {COPY.rocket.homeAnyway}
            </button>
          </div>
        </>
      ) : null}
      {saved === "saved" ? (
        <div className="dialog-buttons">
          <button type="button" className="btn btn-big btn-go" onClick={onPlayAgain}>
            {COPY.rocket.playAgain}
          </button>
          <button type="button" className="btn btn-big" onClick={onHome}>
            {COPY.playGames.home}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** The built-in rocket, drawn as art/svg/games/rocket-two-stage.svg (a simpler copy): until an approved one exists. */
function BuiltInRocket() {
  return (
    <svg viewBox="0 0 256 256" className="rocket-countdown-built-in" focusable="false">
      <g stroke="#2A1E3D" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round">
        <path d="M101 180 Q70 194 66 228 Q66 240 78 235 L101 220 Z" fill="#FF8A2A" />
        <path d="M155 180 Q186 194 190 228 Q190 240 178 235 L155 220 Z" fill="#FF8A2A" />
        <path d="M104 220 H124 L127 242 H101 Z" fill="#A7B0C8" />
        <path d="M132 220 H152 L155 242 H129 Z" fill="#A7B0C8" />
        <rect x="98" y="140" width="60" height="84" rx="8" fill="#F4F1EA" />
        <rect x="100" y="168" width="56" height="26" fill="#FF8A2A" strokeWidth="4" />
        <path d="M128 14 Q164 42 164 96 V140 H92 V96 Q92 42 128 14 Z" fill="#F4F1EA" />
        <path d="M108 32 Q128 16 148 32 Q156 42 160 54 Q128 68 96 54 Q100 42 108 32 Z" fill="#FF8A2A" strokeWidth="4" />
        <circle cx="128" cy="98" r="19" fill="#A7B0C8" strokeWidth="5" />
        <circle cx="128" cy="98" r="11" fill="#8ED8FF" strokeWidth="4" />
        <rect x="88" y="134" width="80" height="13" rx="6.5" fill="#A7B0C8" strokeWidth="5" />
      </g>
    </svg>
  );
}
