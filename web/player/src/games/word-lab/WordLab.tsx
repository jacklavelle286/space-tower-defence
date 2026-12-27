// Word Lab (scope-more-games.md §4, D6; MG6): the deck's questions one at a time. A spelling question (ARRANGE LETTERS)
// is played by catching letter aliens: they float in the lab, each with a letter (or a sound such as "sh") drawn on it;
// catching them in order fills the word's spaces, and when the spaces are full the word is checked (sent to R79 and
// judged again by the server, as the panel's answer would be). A miss lets the letters go to try again; after the
// last try the word is shown. Any other question of the deck (a typed word, a grammar question) is shown in the
// learning panel. By keys: Tab to the aliens, the arrow keys move between them, Enter or Space catches one; a letter
// key catches that letter; Backspace lets the last one go.
import { useClip, type ClipPlayer } from "@scd/shared/audio";
import type { CheckResult, PanelAttempt, PanelStatus } from "@scd/shared/learning";
import { Spinner } from "@scd/shared/spinner";
import { LIMITS } from "@scd/shared";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { COPY } from "../../copy/en-GB";
import { sounds } from "../../sound/board";
import { ItemPanel, itemClip } from "../ItemPanel";
import { judged, panelOfItem } from "../panelItem";
import type { PlayAnswers } from "../playSession";
import type { PlayItem, PlayScore, PlayView } from "../types";
import { answerOf, catchTile, floating, full, isSpelling, letGo, NOTHING_CAUGHT, tileForKey, type Catch, type LetterTile } from "./spell";
import type { ArrangeActivity } from "@scd/shared/learning";
import "./word-lab.css";

const TRIES = LIMITS.games.attemptsPerItem;

interface Tried {
  attempts: PanelAttempt[];
  status: PanelStatus;
}

type Phase =
  | { kind: "word" }
  | { kind: "finishing"; leaving: boolean }
  | { kind: "finish-failed"; leaving: boolean }
  | { kind: "finished"; score: PlayScore };

export interface WordLabProps {
  play: PlayView;
  deckTitle: string;
  /** The deck's mode (spell, punctuate or fix): what the questions are called. Spelling questions are caught in the lab
   * whatever the mode; every other question is shown in the learning panel. */
  mode?: string;
  /** The game's approved alien pictures (the letters are drawn on them), or none for the built-in alien. */
  aliens: readonly string[];
  answers: Pick<PlayAnswers, "add" | "send">;
  clips: ClipPlayer;
  onHome(): void;
  onPlayAgain(): void;
  /** Another browser took the lease: the screen says so and stops. */
  onStale(): void;
}

/** The questions to ask, in the play's order: shown (in the lab or the panel) and not already resolved. */
function wordsOf(play: PlayView): string[] {
  return play.items.filter((item) => item.status === "UNRESOLVED" && panelOfItem(item) !== null).map((item) => item.itemId);
}

export function WordLab({ play, deckTitle, mode = "spell", aliens, answers, clips, onHome, onPlayAgain, onStale }: WordLabProps) {
  const items = useMemo(() => new Map(play.items.map((item) => [item.itemId, item])), [play.items]);
  const [words] = useState<string[]>(() => wordsOf(play));
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState<Record<string, Tried>>({});
  const [phase, setPhase] = useState<Phase>(() => (words.length === 0 ? { kind: "finishing", leaving: false } : { kind: "word" }));

  const itemId = words[index];
  const item = itemId === undefined ? undefined : items.get(itemId);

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

  // A play with nothing left to ask (every question already answered, or none can be shown) finishes at once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (words.length === 0) queueMicrotask(() => void close(false)); // the phase starts as "finishing"
  });

  async function check(given: string): Promise<CheckResult> {
    if (item === undefined) return { kind: "not-saved" };
    const correct = judged(item, given);
    const before = tried[item.itemId]?.attempts ?? item.attempts.map((a) => ({ answer: a.answer, correct: a.correct }));
    const attempts = [...before, { answer: given, correct }];
    answers.add(item.itemId, attempts.length, given);
    void answers.send().then((outcome) => outcome.kind === "stale" && onStale());
    sounds.play(correct ? "sfx-correct" : "sfx-not-quite");
    const status: PanelStatus = correct ? "SUCCEEDED" : attempts.length >= TRIES ? "FAILED" : "UNRESOLVED";
    setTried((t) => ({ ...t, [item.itemId]: { attempts, status } }));
    return { kind: "recorded" };
  }

  function next() {
    if (index + 1 >= words.length) finish(false);
    else setIndex(index + 1);
  }

  const activity = item === undefined ? null : panelOfItem(item);
  const state = item === undefined ? undefined : tried[item.itemId];
  const attempts = state?.attempts ?? item?.attempts.map((a) => ({ answer: a.answer, correct: a.correct })) ?? [];
  return (
    <main className="screen word-lab">
      <header className="word-lab-top">
        <h1>{COPY.playGames.names["word-lab"]}</h1>
        <p className="word-lab-deck">{deckTitle}</p>
        {phase.kind === "word" ? <p className="word-lab-count">{COPY.wordLab.wordOf(index + 1, words.length, mode)}</p> : null}
      </header>

      {phase.kind === "word" && item !== undefined && isSpelling(activity) ? (
        <SpellWord
          key={item.itemId}
          item={item}
          activity={activity}
          aliens={aliens}
          attempts={attempts}
          status={state?.status ?? "UNRESOLVED"}
          playId={play.playId}
          clips={clips}
          onCheck={check}
          onContinue={next}
          onLeave={() => finish(true)}
        />
      ) : null}

      {phase.kind === "word" && item !== undefined && !isSpelling(activity) ? (
        <ItemPanel
          key={item.itemId}
          item={item}
          attempts={attempts}
          status={state?.status ?? "UNRESOLVED"}
          playId={play.playId}
          clips={clips}
          onCheck={check}
          onContinue={next}
          onLeave={() => finish(true)}
        />
      ) : null}

      {phase.kind === "finishing" ? (
        <p className="word-lab-saving" role="status">
          <Spinner gap />
          {COPY.wordLab.saving}
        </p>
      ) : null}

      {phase.kind === "finish-failed" ? (
        <section className="panel word-lab-end">
          <p role="alert">{COPY.wordLab.saveFailed}</p>
          <div className="dialog-buttons">
            <button type="button" className="btn btn-big btn-go" autoFocus onClick={() => finish(phase.leaving)}>
              {COPY.playGames.tryAgain}
            </button>
            <button type="button" className="btn btn-small" onClick={onHome}>
              {COPY.wordLab.homeAnyway}
            </button>
          </div>
        </section>
      ) : null}

      {phase.kind === "finished" ? <FinishScreen score={phase.score} mode={mode} onHome={onHome} onPlayAgain={onPlayAgain} /> : null}
    </main>
  );
}

interface SpellWordProps {
  item: PlayItem;
  activity: ArrangeActivity;
  aliens: readonly string[];
  attempts: readonly PanelAttempt[];
  status: PanelStatus;
  playId: string;
  clips: ClipPlayer;
  onCheck(answer: string): Promise<CheckResult>;
  onContinue(): void;
  onLeave(): void;
}

/** One spelling word in the lab: its cue and sound, its spaces, and the letter aliens floating to catch. */
function SpellWord({ item, activity, aliens, attempts, status, playId, clips, onCheck, onContinue, onLeave }: SpellWordProps) {
  const { tiles, slots } = activity;
  const [state, setState] = useState<Catch>(NOTHING_CAUGHT);
  const [checking, setChecking] = useState(false);
  const [focus, setFocus] = useState(0);
  const [said, setSaid] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const moveFocus = useRef(false); // after a catch by button, the focus goes to the alien now in its place
  const ended = status !== "UNRESOLVED";
  const left = floating(tiles, state);

  const prompt = useMemo(() => itemClip(item, playId, "prompt"), [item, playId]);
  const audio = useClip(clips, prompt);
  useEffect(() => () => clips.stop(), [clips]);

  // A new word: the focus on its question, and its sound played once (a spelling word is heard, not read).
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    heading.current?.focus();
    if (prompt !== null) clips.press(prompt);
  });

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    const at = Math.min(focus, left.length - 1);
    if (at >= 0) buttons.current[at]?.focus();
  });

  async function take(tile: LetterTile, byButton: boolean) {
    if (ended || checking) return;
    const caught = catchTile(state, tile.id, slots);
    if (caught === state) return;
    sounds.play("sfx-pop-stars");
    setState(caught);
    setSaid(COPY.wordLab.soFar(caught.caught.map((id) => tiles.find((t) => t.id === id)?.text ?? ""), slots - caught.caught.length));
    if (byButton) moveFocus.current = true;
    if (!full(caught, slots)) return;
    // The spaces are full: the word is checked.
    const given = answerOf(tiles, caught);
    setChecking(true);
    await onCheck(given);
    setChecking(false);
    const triesLeft = TRIES - attempts.length - 1;
    if (!judged(item, given) && triesLeft > 0) {
      // A miss with tries left: the letters float free again, and the child tries again from the first alien.
      setState(NOTHING_CAUGHT);
      setFocus(0);
      setSaid(COPY.wordLab.tryAgain(triesLeft));
      moveFocus.current = true;
    }
  }

  const lastWrong = attempts.at(-1)?.correct === false;

  function release() {
    if (ended || checking || state.caught.length === 0) return;
    const after = letGo(state);
    setState(after);
    setSaid(COPY.wordLab.soFar(after.caught.map((id) => tiles.find((t) => t.id === id)?.text ?? ""), slots - after.caught.length));
  }

  // Letter keys catch, Backspace lets go, anywhere on the screen while the word is open.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "INPUT" || target?.tagName === "TEXTAREA") return;
      if (event.key === "Backspace") {
        event.preventDefault();
        release();
        return;
      }
      const tile = tileForKey(tiles, state, event.key);
      if (tile !== null) {
        event.preventDefault();
        void take(tile, false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  function move(event: KeyboardEvent<HTMLButtonElement>, at: number) {
    const count = left.length;
    const to: Record<string, number> = {
      ArrowRight: Math.min(count - 1, at + 1),
      ArrowDown: Math.min(count - 1, at + 1),
      ArrowLeft: Math.max(0, at - 1),
      ArrowUp: Math.max(0, at - 1),
      Home: 0,
      End: count - 1,
    };
    const target = to[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setFocus(target);
    buttons.current[target]?.focus();
  }

  const word = state.caught.map((id) => tiles.find((t) => t.id === id)?.text ?? "");
  const shown = status === "FAILED" ? null : word;
  const cue = activity.cue;
  return (
    <section className="panel word-lab-word" aria-labelledby={`word-lab-q-${item.itemId}`}>
      <h2 id={`word-lab-q-${item.itemId}`} ref={heading} tabIndex={-1}>
        {activity.prompt}
      </h2>
      <div className="word-lab-cue">
        {cue?.imageUrl !== undefined ? <img src={cue.imageUrl} alt={cue.alt ?? ""} /> : null}
        {cue?.text !== undefined ? <p>{cue.text}</p> : null}
        {audio !== null ? (
          <button type="button" className="btn btn-small" onClick={audio.press}>
            {COPY.wordLab.hear}
          </button>
        ) : null}
      </div>

      <p className="word-lab-spaces" aria-hidden="true">
        {Array.from({ length: slots }, (_, i) => (
          <span key={i} className={`word-lab-space ${shown?.[i] !== undefined ? "is-filled" : ""}`}>
            {status === "FAILED" ? "" : (shown?.[i] ?? "")}
          </span>
        ))}
      </p>
      <p className="visually-hidden" role="status" aria-live="polite">
        {said}
      </p>

      {!ended ? (
        <>
          <div className="word-lab-field" data-remote-edge="" role="group" aria-label={COPY.wordLab.field}>
            {left.map((tile, at) => (
              <button
                key={tile.id}
                ref={(el) => {
                  buttons.current[at] = el;
                }}
                type="button"
                className="word-lab-alien"
                style={{ "--float": String(tiles.indexOf(tile)) } as CSSProperties}
                tabIndex={at === Math.min(focus, left.length - 1) ? 0 : -1}
                aria-label={COPY.wordLab.alien(tile.text)}
                aria-disabled={checking}
                onFocus={() => setFocus(at)}
                onKeyDown={(event) => move(event, at)}
                onClick={() => void take(tile, true)}
              >
                <span className="word-lab-alien-body" aria-hidden="true">
                  {aliens.length > 0 ? <img src={aliens[tiles.indexOf(tile) % aliens.length]} alt="" /> : <BuiltInAlien />}
                  <span className="word-lab-letter">{tile.text}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="word-lab-keys">{COPY.wordLab.keys}</p>
          <div className="dialog-buttons">
            <button type="button" className="btn btn-small" onClick={release} disabled={state.caught.length === 0 || checking}>
              {COPY.wordLab.letGo}
            </button>
            <button type="button" className="btn btn-small" onClick={onLeave}>
              {COPY.wordLab.saveAndExit}
            </button>
          </div>
          {lastWrong ? (
            <p className="word-lab-note" aria-hidden="true">
              {COPY.wordLab.tryAgain(TRIES - attempts.length)}
            </p>
          ) : null}
        </>
      ) : (
        <WordEnd status={status} answer={activity.accepted[0] ?? ""} onContinue={onContinue} />
      )}
    </section>
  );
}

function WordEnd({ status, answer, onContinue }: { status: PanelStatus; answer: string; onContinue(): void }) {
  return (
    <div className="word-lab-result">
      <p role="status">{status === "SUCCEEDED" ? COPY.wordLab.spelled(answer) : COPY.wordLab.theWordWas(answer)}</p>
      <button type="button" className="btn btn-big btn-go" autoFocus onClick={onContinue}>
        {COPY.wordLab.nextWord}
      </button>
    </div>
  );
}

function FinishScreen({ score, mode, onHome, onPlayAgain }: { score: PlayScore; mode: string; onHome(): void; onPlayAgain(): void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel word-lab-end" aria-labelledby="word-lab-finished">
      <h2 id="word-lab-finished" ref={heading} tabIndex={-1}>
        {COPY.wordLab.finished}
      </h2>
      <p>{COPY.wordLab.right(score.succeeded, mode)}</p>
      <div className="dialog-buttons">
        <button type="button" className="btn btn-big btn-go" onClick={onPlayAgain}>
          {COPY.wordLab.playAgain}
        </button>
        <button type="button" className="btn btn-big" onClick={onHome}>
          {COPY.playGames.home}
        </button>
      </div>
    </section>
  );
}

/** The built-in letter alien, until the game has approved alien pictures: a round friendly alien, its belly left clear
 * for the letter. */
function BuiltInAlien() {
  return (
    <svg viewBox="0 0 120 120" className="word-lab-built-in" focusable="false">
      <g stroke="#2A1E3D" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M44 22 L38 8 M76 22 L82 8" fill="none" />
        <circle cx="38" cy="8" r="5" fill="#FFD23F" />
        <circle cx="82" cy="8" r="5" fill="#FFD23F" />
        <ellipse cx="60" cy="66" rx="46" ry="44" fill="#7ED957" />
        <circle cx="44" cy="44" r="9" fill="#FFFFFF" strokeWidth="4" />
        <circle cx="76" cy="44" r="9" fill="#FFFFFF" strokeWidth="4" />
        <circle cx="46" cy="45" r="3.5" fill="#2A1E3D" stroke="none" />
        <circle cx="78" cy="45" r="3.5" fill="#2A1E3D" stroke="none" />
        <ellipse cx="60" cy="82" rx="26" ry="20" fill="#FFF4D6" strokeWidth="4" />
      </g>
    </svg>
  );
}
