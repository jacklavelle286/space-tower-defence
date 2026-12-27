// Alien Match (scope-more-games.md §4, D8; MG4): a grid of cards face down, two per question (the question and its
// answer). Turn over two: a question with its own answer is a pair, which answers that question (sent to R79 and judged
// again by the server); any other two stay up until the next card is turned. Tries are counted, never limited. When
// every pair is found the play finishes. By keys: the arrow keys move between cards, Enter or Space turns one over.
import { useClip, type ClipPlayer, type ClipRef } from "@scd/shared/audio";
import { Spinner } from "@scd/shared/spinner";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { COPY } from "../../copy/en-GB";
import { activityAssetUrl } from "../../run/activityAssets";
import { sounds } from "../../sound/board";
import type { PlayAnswers } from "../playSession";
import type { PlayItem, PlayScore, PlayView } from "../types";
import { done, isUp, newBoard, pairAnswer, pairs, turn, type Board, type MatchCard } from "./board";
import "./alien-match.css";

const COLUMNS = 4;

type Phase =
  | { kind: "playing" }
  | { kind: "finishing"; leaving: boolean }
  | { kind: "finish-failed"; leaving: boolean }
  | { kind: "finished"; score: PlayScore };

export interface AlienMatchProps {
  play: PlayView;
  deckTitle: string;
  /** The game's card back (an approved `card` picture), or null for the built-in one. */
  cardBack: string | null;
  answers: Pick<PlayAnswers, "add" | "send">;
  clips: ClipPlayer;
  onHome(): void;
  onPlayAgain(): void;
  /** Another browser took the lease: the screen says so and stops. */
  onStale(): void;
}

/** A question card's picture, when its question has one (a NUMBER_SELECT stimulus: "How many dots?"). */
function stimulusOf(item: PlayItem): { url: string; alt: string } | null {
  const payload = item.activityPayload as { stimulus?: { assetId?: unknown; alt?: unknown } } | undefined;
  const stimulus = payload?.stimulus;
  if (typeof stimulus?.assetId !== "string") return null;
  const url = activityAssetUrl(stimulus.assetId);
  return url === null ? null : { url, alt: typeof stimulus.alt === "string" ? stimulus.alt : "" };
}

function cardText(item: PlayItem, card: MatchCard): string {
  return card.side === "question" ? (item.prompt?.text ?? "") : (item.pair ?? "");
}

export function AlienMatch({ play, deckTitle, cardBack, answers, clips, onHome, onPlayAgain, onStale }: AlienMatchProps) {
  const items = useMemo(() => new Map(play.items.map((item) => [item.itemId, item])), [play.items]);
  const [board, setBoard] = useState<Board>(() => newBoard(play.items, play.playId));
  const [phase, setPhase] = useState<Phase>(() => (done(board) ? { kind: "finishing", leaving: false } : { kind: "playing" }));
  const [said, setSaid] = useState<string>(COPY.alienMatch.intro);
  const [focus, setFocus] = useState(0);
  const [heard, setHeard] = useState<string | null>(null); // the question card whose sound the button plays
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const total = pairs(board);

  const heardItem = heard === null ? undefined : items.get(heard);
  const clip = useMemo<ClipRef | null>(
    () => (heardItem?.clips["prompt"] ? { runId: play.playId, slotId: heardItem.itemId, variant: "prompt", clipKey: heardItem.clips["prompt"], play: true } : null),
    [heardItem, play.playId],
  );
  const audio = useClip(clips, clip);
  useEffect(() => () => clips.stop(), [clips]);

  /** Send the finish (R79 `finish`), then show the summary, or go home. */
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

  // A board with nothing left to find at the start (every pair already made, or none can be shown) finishes at once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (done(board)) queueMicrotask(() => void close(false)); // the phase starts as "finishing"
  });

  function press(card: MatchCard) {
    const result = turn(board, card.cardId);
    if (result.event === "none") return;
    const item = items.get(card.itemId);
    setBoard(result.board);
    if (card.side === "question" && item?.clips["prompt"]) {
      setHeard(card.itemId);
      clips.press({ runId: play.playId, slotId: card.itemId, variant: "prompt", clipKey: item.clips["prompt"], play: true });
    }
    if (result.event === "first") setSaid(COPY.alienMatch.turnAnother);
    if (result.event === "miss") setSaid(COPY.alienMatch.notAPair);
    if (result.event === "pair" && item !== undefined) {
      // The pair made is the question answered right (D8); a wrong turn-over is never sent.
      answers.add(item.itemId, item.attempts.length + 1, pairAnswer(item));
      void answers.send().then((outcome) => outcome.kind === "stale" && onStale());
      sounds.play("sfx-correct");
      setSaid(COPY.alienMatch.pair(result.board.matched.length, total));
      if (done(result.board)) finish(false);
    }
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = board.cards.length;
    const to: Record<string, number> = {
      ArrowRight: Math.min(count - 1, index + 1),
      ArrowLeft: Math.max(0, index - 1),
      ArrowDown: index + COLUMNS < count ? index + COLUMNS : index,
      ArrowUp: index - COLUMNS >= 0 ? index - COLUMNS : index,
      Home: 0,
      End: count - 1,
    };
    const target = to[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setFocus(target);
    buttons.current[target]?.focus();
  }

  return (
    <main className="screen alien-match">
      <header className="alien-match-top">
        <h1>{COPY.playGames.names["alien-match"]}</h1>
        <p className="alien-match-deck">{deckTitle}</p>
        {phase.kind === "playing" ? (
          <p className="alien-match-count">
            {COPY.alienMatch.found(board.matched.length, total)} · {COPY.alienMatch.tries(board.tries)}
          </p>
        ) : null}
      </header>

      {phase.kind === "playing" ? (
        <>
          <p className="alien-match-said" role="status" aria-live="polite">
            {said}
          </p>
          <div className="alien-match-grid" data-remote-edge="" role="group" aria-label={COPY.alienMatch.grid} style={{ gridTemplateColumns: `repeat(${COLUMNS}, 1fr)` }}>
            {board.cards.map((card, index) => {
              const item = items.get(card.itemId);
              if (item === undefined) return null;
              const up = isUp(board, card);
              const matched = board.matched.includes(card.itemId);
              const text = cardText(item, card);
              const label = !up
                ? COPY.alienMatch.faceDown(index + 1)
                : matched
                  ? COPY.alienMatch.matched(index + 1, text)
                  : card.side === "question"
                    ? COPY.alienMatch.question(index + 1, text)
                    : COPY.alienMatch.answer(index + 1, text);
              const picture = up && card.side === "question" ? stimulusOf(item) : null;
              return (
                <button
                  key={card.cardId}
                  ref={(el) => {
                    buttons.current[index] = el;
                  }}
                  type="button"
                  className={`alien-match-card ${up ? "is-up" : "is-down"} ${matched ? "is-matched" : ""} side-${card.side}`}
                  tabIndex={index === focus ? 0 : -1}
                  aria-label={label}
                  aria-disabled={up}
                  onFocus={() => setFocus(index)}
                  onKeyDown={(event) => move(event, index)}
                  onClick={() => press(card)}
                >
                  {up ? (
                    <span className="alien-match-face" aria-hidden="true">
                      {picture !== null ? <img src={picture.url} alt="" /> : null}
                      <span className={card.side === "answer" ? "alien-match-answer" : "alien-match-question"}>{text}</span>
                    </span>
                  ) : (
                    <span className="alien-match-back" aria-hidden="true">
                      {cardBack !== null ? <img src={cardBack} alt="" /> : null}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="dialog-buttons">
            {audio !== null ? (
              <button type="button" className="btn btn-small" onClick={audio.press}>
                {COPY.alienMatch.hear}
              </button>
            ) : null}
            <button type="button" className="btn btn-small" onClick={() => finish(true)}>
              {COPY.alienMatch.saveAndExit}
            </button>
          </div>
        </>
      ) : null}

      {phase.kind === "finishing" ? (
        <p className="alien-match-saving" role="status">
          <Spinner gap />
          {COPY.alienMatch.saving}
        </p>
      ) : null}

      {phase.kind === "finish-failed" ? (
        <section className="panel alien-match-end">
          <p role="alert">{COPY.alienMatch.saveFailed}</p>
          <div className="dialog-buttons">
            <button type="button" className="btn btn-big btn-go" autoFocus onClick={() => finish(phase.leaving)}>
              {COPY.playGames.tryAgain}
            </button>
            <button type="button" className="btn btn-small" onClick={onHome}>
              {COPY.alienMatch.homeAnyway}
            </button>
          </div>
        </section>
      ) : null}

      {phase.kind === "finished" ? <FinishScreen found={phase.score.succeeded} tries={board.tries} onHome={onHome} onPlayAgain={onPlayAgain} /> : null}
    </main>
  );
}

function FinishScreen({ found, tries, onHome, onPlayAgain }: { found: number; tries: number; onHome(): void; onPlayAgain(): void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="panel alien-match-end" aria-labelledby="alien-match-finished">
      <h2 id="alien-match-finished" ref={heading} tabIndex={-1}>
        {COPY.alienMatch.finished}
      </h2>
      <p>{COPY.alienMatch.summary(found, tries)}</p>
      <div className="dialog-buttons">
        <button type="button" className="btn btn-big btn-go" onClick={onPlayAgain}>
          {COPY.alienMatch.playAgain}
        </button>
        <button type="button" className="btn btn-big" onClick={onHome}>
          {COPY.playGames.home}
        </button>
      </div>
    </section>
  );
}
