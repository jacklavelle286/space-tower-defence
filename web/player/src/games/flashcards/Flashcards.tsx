// Mission Flashcards (scope-more-games.md §4, D5; MG3): the deck's cards one at a time in the shared learning panel,
// no timer. A right answer takes the card out of the deck. A wrong one says the card will come back, and sends it to
// the back of the deck (it comes back in this deck, up to its last try). When the deck is empty the play finishes
// (R79 `finish`): the server moves each card between the three boxes, and the finish screen shows where they went.
import { useClip, type ClipPlayer, type ClipRef } from "@scd/shared/audio";
import { LearningPanel, type CheckResult } from "@scd/shared/learning";
import { Spinner } from "@scd/shared/spinner";
import { useEffect, useMemo, useRef, useState } from "react";
import { COPY } from "../../copy/en-GB";
import { sounds } from "../../sound/board";
import { judged, panelOfItem } from "../panelItem";
import type { PlayAnswers } from "../playSession";
import type { CardView, PlayItem, PlayScore, PlayView } from "../types";
import { BOX_DAYS, dueAt, nextBox, rightFirstTime } from "./boxes";
import { answer, cleared, current, finished, newDeck, next, type Card, type Deck } from "./deck";
import "./flashcards.css";

type Phase =
  | { kind: "card" }
  | { kind: "missed" }
  | { kind: "finishing"; leaving: boolean }
  | { kind: "finish-failed"; leaving: boolean }
  | { kind: "finished"; score: PlayScore; cards: CardView[] };

export interface FlashcardsProps {
  play: PlayView;
  deckTitle: string;
  answers: Pick<PlayAnswers, "add" | "send">;
  clips: ClipPlayer;
  onHome(): void;
  onPlayAgain(): void;
  /** Another browser took the lease: the screen says so and stops. */
  onStale(): void;
}

/** Where the cards went: the server's answer, or (a finish the server had already taken) the box rule on what was played. */
export function cardsAfter(play: PlayView, deck: Deck, fromServer: CardView[] | undefined, now: Date): CardView[] {
  if (fromServer !== undefined) return fromServer;
  const byActivity = new Map<string, { box: number | undefined; up: boolean }>();
  for (const item of play.items) {
    const card = deck.cards[item.itemId];
    if (card === undefined || card.attempts.length === 0) continue;
    const status = card.status === "UNRESOLVED" ? "FAILED" : card.status; // the finish fails a tried, unresolved card
    if (status === "VOIDED") continue;
    const seen = byActivity.get(item.activityId);
    byActivity.set(item.activityId, { box: item.box, up: (seen?.up ?? true) && rightFirstTime(status, card.attempts) });
  }
  return [...byActivity].map(([activityId, { box, up }]) => {
    const moved = nextBox(box, up);
    return { activityId, box: moved, dueAt: dueAt(moved, now) };
  });
}

export function Flashcards({ play, deckTitle, answers, clips, onHome, onPlayAgain, onStale }: FlashcardsProps) {
  const items = useMemo(() => new Map(play.items.map((item) => [item.itemId, item])), [play.items]);
  const [deck, setDeck] = useState<Deck>(() => newDeck(play.items, (item) => panelOfItem(item) !== null));
  const [phase, setPhase] = useState<Phase>(() => (finished(deck) ? { kind: "finishing", leaving: false } : { kind: "card" }));
  // Each visit of a card is a new panel (a card that comes back opens fresh, its earlier tries greyed).
  const [visit, setVisit] = useState(0);

  const card = current(deck);
  const item = card === null ? undefined : items.get(card.itemId);

  function finish(leaving: boolean, played: Deck) {
    setPhase({ kind: "finishing", leaving });
    void close(leaving, played);
  }

  /** Send the finish (R79 `finish`), then show where the cards went, or go home. */
  async function close(leaving: boolean, played: Deck) {
    const outcome = await answers.send(true);
    if (outcome.kind === "stale") return onStale();
    if (outcome.kind !== "ok" || outcome.reply === null) return setPhase({ kind: "finish-failed", leaving });
    if (leaving) return onHome();
    sounds.play("sfx-reward");
    const finishedAt = outcome.reply.play.finishedAt;
    setPhase({
      kind: "finished",
      score: outcome.reply.play.score,
      cards: cardsAfter(play, played, outcome.reply.cards, finishedAt !== undefined ? new Date(finishedAt) : new Date()),
    });
  }

  // An empty deck at the start (every card already played, or none can be shown) finishes at once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (finished(deck)) void close(false, deck); // the phase starts as "finishing"
  });

  async function check(given: string): Promise<CheckResult> {
    if (card === null || item === undefined) return { kind: "not-saved" };
    const correct = judged(item, given);
    const result = answer(deck, given, correct);
    answers.add(card.itemId, result.card.attempts.length, given);
    void answers.send().then((outcome) => outcome.kind === "stale" && onStale());
    sounds.play(correct ? "sfx-correct" : "sfx-not-quite");
    setDeck(result.deck);
    // Missed with tries left: the card goes back into the deck, and the child is told so.
    if (result.card.status === "UNRESOLVED") setPhase({ kind: "missed" });
    return { kind: "recorded" };
  }

  function onward() {
    const moved = next(deck);
    setDeck(moved);
    setVisit((v) => v + 1);
    if (finished(moved)) finish(false, moved);
    else setPhase({ kind: "card" });
  }

  return (
    <main className="screen flashcards">
      <header className="flashcards-top">
        <h1>{COPY.playGames.names["flashcards"]}</h1>
        <p className="flashcards-deck">{deckTitle}</p>
        {phase.kind === "card" || phase.kind === "missed" ? (
          <p className="flashcards-count" aria-live="polite">
            {COPY.flashcards.cardOf(Math.min(cleared(deck) + 1, deck.size), deck.size)}
          </p>
        ) : null}
      </header>
      {deck.queue.length > 0 && phase.kind !== "finished" ? (
        <div className="flashcards-stack" aria-hidden="true">
          {deck.queue.slice(0, 3).map((id, i) => (
            <span key={id} className={`flashcards-back flashcards-back-${i}`} />
          ))}
        </div>
      ) : null}

      {phase.kind === "card" && card !== null && item !== undefined ? (
        <CardPanel key={`${card.itemId}#${visit}`} item={item} card={card} playId={play.playId} clips={clips} onCheck={check} onContinue={onward} onLeave={() => finish(true, deck)} />
      ) : null}

      {phase.kind === "missed" ? (
        <section className="panel flashcards-missed" aria-labelledby="flashcards-missed">
          <p id="flashcards-missed" role="status">
            {COPY.flashcards.missed}
          </p>
          <button type="button" className="btn btn-big btn-go" autoFocus onClick={onward}>
            {COPY.flashcards.nextCard}
          </button>
        </section>
      ) : null}

      {phase.kind === "finishing" ? (
        <p className="flashcards-saving" role="status">
          <Spinner gap />
          {COPY.flashcards.saving}
        </p>
      ) : null}

      {phase.kind === "finish-failed" ? (
        <section className="panel flashcards-end">
          <p role="alert">{COPY.flashcards.saveFailed}</p>
          <div className="dialog-buttons">
            <button type="button" className="btn btn-big btn-go" autoFocus onClick={() => finish(phase.leaving, deck)}>
              {COPY.playGames.tryAgain}
            </button>
            <button type="button" className="btn btn-small" onClick={onHome}>
              {COPY.flashcards.homeAnyway}
            </button>
          </div>
        </section>
      ) : null}

      {phase.kind === "finished" ? <FinishScreen score={phase.score} cards={phase.cards} onHome={onHome} onPlayAgain={onPlayAgain} /> : null}
    </main>
  );
}

function CardPanel({
  item,
  card,
  playId,
  clips,
  onCheck,
  onContinue,
  onLeave,
}: {
  item: PlayItem;
  card: Card;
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
  return (
    <LearningPanel
      activity={activity}
      attempts={card.attempts.map((a) => ({ answer: a.answer, correct: a.correct }))}
      status={card.status}
      audio={audio}
      readToMe={readToMe}
      onCheck={onCheck}
      onContinue={onContinue}
      onSaveAndExit={onLeave}
    />
  );
}

function FinishScreen({ score, cards, onHome, onPlayAgain }: { score: PlayScore; cards: CardView[]; onHome(): void; onPlayAgain(): void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel flashcards-end" aria-labelledby="flashcards-finished">
      <h2 id="flashcards-finished" ref={heading} tabIndex={-1}>
        {COPY.flashcards.finished}
      </h2>
      <p>{COPY.flashcards.right(score.succeeded)}</p>
      <h3>{COPY.flashcards.boxesHeading}</h3>
      <ol className="flashcards-boxes">
        {BOX_DAYS.map((days, i) => {
          const box = i + 1;
          const count = cards.filter((c) => c.box === box).length;
          return (
            <li key={box} className={`flashcards-box flashcards-box-${box}`}>
              <strong>{COPY.flashcards.box(box)}</strong>
              <span>{COPY.flashcards.cards(count)}</span>
              <span className="flashcards-when">{COPY.flashcards.boxWhen(days)}</span>
            </li>
          );
        })}
      </ol>
      <div className="dialog-buttons">
        <button type="button" className="btn btn-big btn-go" onClick={onPlayAgain}>
          {COPY.flashcards.playAgain}
        </button>
        <button type="button" className="btn btn-big" onClick={onHome}>
          {COPY.playGames.home}
        </button>
      </div>
    </section>
  );
}
