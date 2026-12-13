// The games' shell (Stage MG, MG3): /game/:gameId/:deckId starts a play of that deck (R77), holds the account's lease
// while it is open (renewed on input as on a run, released when the screen is left) and shows the game: Mission
// Flashcards (MG3), Alien Match (MG4), Rocket Countdown (MG5), Word Lab (MG6: spell it) and Colony Run (PG2). A game this player does not
// know says it is coming.
//
// Colony Run (PG4) shows its start screen before the play starts, as two players' plays carry the guest's school year
// (R77 `guest`); Play again goes back to that screen.
import { escapeOrTrap, ReturnFocus } from "@scd/shared";
import type { ClipPlayer } from "@scd/shared/audio";
import { Loading } from "@scd/shared/spinner";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { PlayerApi } from "../api/playerApi";
import { COPY } from "../copy/en-GB";
import type { PlayLease } from "../run/lease";
import type { SyncQueue } from "../sync/queue";
import { AlienMatch } from "./alien-match/AlienMatch";
import { Flashcards } from "./flashcards/Flashcards";
import { PlayAnswers, startPlay, type StartOutcome } from "./playSession";
import { RocketCountdown } from "./rocket-countdown/RocketCountdown";
import { WordLab } from "./word-lab/WordLab";
import { type Choice, ColonyRun, ColonyRunStart, type GameRemote, guestOf, loadChoice, saveChoice } from "./colony-run/ColonyRun";
import { remoteMode } from "../wii/remoteMode";
import { findDeck, gamePicture, gamePictures, type GamesRegistry } from "./registry";
import type { PlayView } from "./types";

export interface GameServices {
  api: Pick<PlayerApi, "startPlay" | "postPlayAnswers">;
  queue: Pick<SyncQueue, "control">;
  lease: PlayLease;
  clips: ClipPlayer;
  loadGames: () => Promise<GamesRegistry | null>;
  onHome(): void;
  onSignIn(): void;
  /** The Wii Remote, for Colony Run (default: this computer's). */
  remote?: GameRemote;
}

/** The games this player can play (MG3: Mission Flashcards; MG4: Alien Match; MG5: Rocket Countdown; MG6: Word Lab;
 *  PG2: Colony Run). */
export const PLAYABLE: readonly string[] = ["flashcards", "alien-match", "rocket-countdown", "word-lab", "colony-run"];

type State =
  | { kind: "choosing" }
  | { kind: "starting" }
  | { kind: "takeover"; playId: string; deviceLabel: string }
  | { kind: "problem"; text: string; retry: boolean }
  | { kind: "stale" }
  | { kind: "playing"; play: PlayView; answers: PlayAnswers; deckTitle: string; deckMode: string | undefined; cardBack: string | null; rocket: string | null; aliens: string[] };

function problemText(outcome: StartOutcome): string {
  switch (outcome.kind) {
    case "elsewhere":
      return COPY.run.elsewhere(outcome.deviceLabel || "another computer", Math.max(1, Math.ceil(outcome.retryAfterSeconds / 60)));
    case "unavailable":
      return outcome.reason === "BANK_NOT_READY" ? COPY.home.bankNotReady : outcome.reason === "AGE_OUT_OF_RANGE" ? COPY.home.ageOutOfRange : COPY.playGames.noDeck;
    case "upgrade":
      return COPY.run.upgrade;
    default:
      return COPY.playGames.failed;
  }
}

export function GameScreen({ gameId, deckId, services }: { gameId: string; deckId: string; services: GameServices }) {
  const { api, queue, lease, clips, loadGames, onHome, onSignIn, remote = remoteMode } = services;
  const colony = gameId === "colony-run";
  const [state, setState] = useState<State>({ kind: colony ? "choosing" : "starting" });
  // Colony Run's choice (PG4): made on its start screen before the play starts, and kept for a retry or takeover.
  const [choice, setChoice] = useState<Choice>(loadChoice);
  const chosen = useRef<Choice>(choice);
  const [startedWith, setStartedWith] = useState<Choice>(choice);
  const [startTitle, setStartTitle] = useState(deckId);
  // G R77: a playId whose start got no definite answer is sent again on Try again.
  const retryId = useRef<string | undefined>(undefined);

  /** Start (or replay) the play; the screen shows "starting" until the answer. */
  const start = useCallback(
    async (options: { playId?: string; takeover?: boolean } = {}) => {
      const guest = colony ? guestOf(chosen.current) : undefined;
      let title = deckId;
      let mode: string | undefined;
      let cardBack: string | null = null;
      let rocket: string | null = null;
      let aliens: string[] = [];
      const games = async () => {
        const registry = await loadGames();
        const deck = findDeck(registry, gameId, deckId);
        title = deck?.title ?? deckId;
        mode = deck?.mode;
        cardBack = gamePicture(registry, gameId, "card");
        rocket = gamePicture(registry, gameId, "rocket");
        aliens = gamePictures(registry, gameId, "alien");
        return registry;
      };
      const playId = options.playId ?? retryId.current;
      const outcome = await startPlay({ api, queue, lease, loadGames: games }, { gameId, deckId }, { ...options, ...(playId !== undefined ? { playId } : {}), ...(guest !== undefined ? { guest } : {}) });
      retryId.current = outcome.kind === "failed" ? outcome.retryPlayId : undefined;
      if (outcome.kind === "ok") {
        setState({ kind: "playing", play: outcome.play, deckTitle: title, deckMode: mode, cardBack, rocket, aliens, answers: new PlayAnswers({ playId: outcome.play.playId, api, queue, lease }) });
      } else if (outcome.kind === "takeover-confirm") setState({ kind: "takeover", playId: outcome.playId, deviceLabel: outcome.deviceLabel });
      else if (outcome.kind === "auth-required") onSignIn();
      else setState({ kind: "problem", text: problemText(outcome), retry: outcome.kind === "failed" || outcome.kind === "elsewhere" });
    },
    [api, queue, lease, loadGames, gameId, deckId, onSignIn, colony],
  );

  // One start per screen (it is keyed by game and deck): a change of a service's identity later must never start
  // another play mid-game (MG4 found the shell passing a new sign-in function on each render).
  const begun = useRef(false);
  useEffect(() => {
    if (begun.current) return;
    begun.current = true;
    if (PLAYABLE.includes(gameId) && !colony) void start();
  }, [start, gameId, colony]);

  // Colony Run's start screen names the deck.
  useEffect(() => {
    if (!colony) return;
    let live = true;
    void loadGames()
      .then((registry) => live && setStartTitle(findDeck(registry, gameId, deckId)?.title ?? deckId))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [colony, loadGames, gameId, deckId]);

  /** Try again, Play here, Play again: back to "starting", then start. */
  function again(options: { playId?: string; takeover?: boolean } = {}) {
    setState({ kind: "starting" });
    void start(options);
  }

  // The lease: renewed while the child does something (spine S3.4), released when the screen is left; a renew that
  // finds another browser holding it stops the game.
  useEffect(() => {
    const input = () => lease.noteInput();
    document.addEventListener("keydown", input);
    document.addEventListener("pointerdown", input);
    const off = lease.onStale(() => setState({ kind: "stale" }));
    return () => {
      document.removeEventListener("keydown", input);
      document.removeEventListener("pointerdown", input);
      off();
      void lease.release();
    };
  }, [lease]);

  if (!PLAYABLE.includes(gameId)) {
    return (
      <Message text={COPY.playGames.comingLater}>
        <button type="button" className="btn btn-big btn-go" autoFocus onClick={onHome}>
          {COPY.playGames.home}
        </button>
      </Message>
    );
  }

  switch (state.kind) {
    case "choosing":
      return (
        <ColonyRunStart
          deckTitle={startTitle}
          choice={choice}
          onChoose={setChoice}
          onStart={() => {
            saveChoice(choice);
            chosen.current = choice;
            setStartedWith(choice);
            again();
          }}
          onHome={onHome}
        />
      );
    case "starting":
      return (
        <main className="screen screen-message">
          <p>
            <Loading>{COPY.playGames.loading}</Loading>
          </p>
        </main>
      );
    case "playing":
      if (gameId === "colony-run") {
        return (
          <ColonyRun
            key={state.play.playId}
            play={state.play}
            choice={startedWith}
            deckTitle={state.deckTitle}
            answers={state.answers}
            clips={clips}
            remote={remote}
            onInput={() => lease.noteInput()}
            onHome={onHome}
            onPlayAgain={() => {
              setChoice(loadChoice());
              setState({ kind: "choosing" });
            }}
            onStale={() => setState({ kind: "stale" })}
          />
        );
      }
      if (gameId === "word-lab") {
        return (
          <WordLab
            key={state.play.playId}
            play={state.play}
            deckTitle={state.deckTitle}
            {...(state.deckMode !== undefined ? { mode: state.deckMode } : {})}
            aliens={state.aliens}
            answers={state.answers}
            clips={clips}
            onHome={onHome}
            onPlayAgain={() => again()}
            onStale={() => setState({ kind: "stale" })}
          />
        );
      }
      if (gameId === "rocket-countdown") {
        return (
          <RocketCountdown
            key={state.play.playId}
            play={state.play}
            deckTitle={state.deckTitle}
            rocket={state.rocket}
            answers={state.answers}
            clips={clips}
            onHome={onHome}
            onPlayAgain={() => again()}
            onStale={() => setState({ kind: "stale" })}
          />
        );
      }
      if (gameId === "alien-match") {
        return (
          <AlienMatch
            key={state.play.playId}
            play={state.play}
            deckTitle={state.deckTitle}
            cardBack={state.cardBack}
            answers={state.answers}
            clips={clips}
            onHome={onHome}
            onPlayAgain={() => again()}
            onStale={() => setState({ kind: "stale" })}
          />
        );
      }
      return (
        <Flashcards
          key={state.play.playId}
          play={state.play}
          deckTitle={state.deckTitle}
          answers={state.answers}
          clips={clips}
          onHome={onHome}
          onPlayAgain={() => again()}
          onStale={() => setState({ kind: "stale" })}
        />
      );
    case "stale":
      return (
        <Message text={COPY.run.stale}>
          <button type="button" className="btn btn-big btn-go" autoFocus onClick={onHome}>
            {COPY.playGames.home}
          </button>
        </Message>
      );
    case "problem":
      return (
        <Message text={state.text}>
          {state.retry ? (
            <button type="button" className="btn btn-big btn-go" autoFocus onClick={() => again()}>
              {COPY.playGames.tryAgain}
            </button>
          ) : null}
          <button type="button" className="btn btn-big" autoFocus={!state.retry} onClick={onHome}>
            {COPY.playGames.home}
          </button>
        </Message>
      );
    case "takeover":
      return (
        <main className="screen screen-message">
          <div className="dialog-backdrop">
            <div className="panel dialog" role="alertdialog" aria-modal="true" aria-labelledby="game-takeover" onKeyDown={escapeOrTrap(onHome)}>
              <ReturnFocus />
              <p id="game-takeover">{COPY.run.takeover(state.deviceLabel || "another computer")}</p>
              <p className="reason">{COPY.run.takeoverGrownUp}</p>
              <div className="dialog-buttons">
                {/* Focus starts on the safe choice (D5.4). */}
                <button type="button" className="btn btn-big" autoFocus onClick={onHome}>
                  {COPY.run.notNow}
                </button>
                <button type="button" className="btn btn-small" onClick={() => again({ playId: state.playId, takeover: true })}>
                  {COPY.run.playHere}
                </button>
              </div>
            </div>
          </div>
        </main>
      );
  }
}

function Message({ text, children }: { text: string; children: ReactNode }) {
  return (
    <main className="screen screen-message">
      <p role="status">{text}</p>
      <div className="dialog-buttons">{children}</div>
    </main>
  );
}
