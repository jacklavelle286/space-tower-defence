// Home's row of games (Stage MG, MG3): under the maps, one card per game that is on and has a deck for the child's
// school year (the live registry, /game-data/games/), each with Play and the child's best (R2 `games`). Play opens
// the game's only deck, or asks which deck when there are several.
import { escapeOrTrap, ReturnFocus, type Progress, type ApiResult } from "@scd/shared";
import { useEffect, useState, useSyncExternalStore } from "react";
import { COPY } from "../copy/en-GB";
import { remoteMode } from "../wii/remoteMode";
import { homeGames, type GamesRegistry, type HomeGame } from "./registry";

export interface GameRowProps {
  schoolYear: number | null | undefined;
  loadGames: () => Promise<GamesRegistry | null>;
  getProgress: () => Promise<ApiResult<Progress>>;
  onPlay(gameId: string, deckId: string): void;
  disabled: boolean;
  /** Wii Remote mode's switch (default: this computer's), for the television's games (PD1). */
  remote?: { readonly enabled: boolean; subscribe(listener: () => void): () => void };
}

export function GameRow({ schoolYear, loadGames, getProgress, onPlay, disabled, remote = remoteMode }: GameRowProps) {
  const remoteOn = useSyncExternalStore(remote.subscribe, () => remote.enabled);
  const [registry, setRegistry] = useState<GamesRegistry | null>(null);
  const [bests, setBests] = useState<ReadonlyMap<string, number>>(new Map());
  const [choosing, setChoosing] = useState<HomeGame | null>(null);

  useEffect(() => {
    let live = true;
    // No registry yet, or one that cannot be read: no row (Home's maps still work). The bests (R2) are read only
    // when there is a game to show them on.
    loadGames().then(
      async (r) => {
        if (!live) return;
        setRegistry(r);
        if (homeGames(r, schoolYear, remoteOn).length === 0) return;
        const result = await getProgress();
        if (live && result.kind === "ok") setBests(new Map((result.body.games ?? []).map((g) => [g.gameId, g.bestScore])));
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [loadGames, getProgress, schoolYear, remoteOn]);

  const games = homeGames(registry, schoolYear, remoteOn);
  if (games.length === 0) return null;

  function press(game: HomeGame) {
    const only = game.decks.length === 1 ? game.decks[0] : undefined;
    if (only !== undefined) onPlay(game.gameId, only.deckId);
    else setChoosing(game);
  }

  return (
    <section className="panel game-row" aria-labelledby="games-heading">
      <h2 id="games-heading">{COPY.playGames.heading}</h2>
      <ul className="game-cards">
        {games.map((game) => {
          const name = COPY.playGames.names[game.gameId] ?? game.gameId;
          const best = bests.get(game.gameId);
          return (
            <li key={game.gameId} className={`game-card game-card-${game.gameId}`} aria-labelledby={`game-${game.gameId}`}>
              <h3 id={`game-${game.gameId}`}>{name}</h3>
              <p className="game-blurb">{COPY.playGames.blurbs[game.gameId] ?? ""}</p>
              <p className="game-best">{best !== undefined ? COPY.playGames.best(best, game.gameId) : COPY.playGames.notPlayed}</p>
              <button type="button" className="btn btn-big btn-go" aria-label={COPY.playGames.playGame(name)} disabled={disabled} onClick={() => press(game)}>
                {COPY.playGames.play}
              </button>
            </li>
          );
        })}
      </ul>
      {choosing !== null ? (
        <div className="dialog-backdrop">
          <div className="panel dialog deck-dialog" role="dialog" aria-modal="true" aria-labelledby="choose-deck" onKeyDown={escapeOrTrap(() => setChoosing(null))}>
            <ReturnFocus />
            <h2 id="choose-deck">{COPY.playGames.chooseDeck(COPY.playGames.names[choosing.gameId] ?? choosing.gameId)}</h2>
            <ul className="deck-choices">
              {choosing.decks.map((deck, i) => (
                <li key={deck.deckId}>
                  <button type="button" className="btn btn-big" autoFocus={i === 0} onClick={() => onPlay(choosing.gameId, deck.deckId)}>
                    {deck.title}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-small" onClick={() => setChoosing(null)}>
              {COPY.playGames.back}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
