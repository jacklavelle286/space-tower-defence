// Home's row of games (Stage MG, MG3): under the maps, one card per game that is on and has a deck for the child's
// school year (the live registry, /game-data/games/), each with Play and the child's best (R2 `games`). Play opens
// the game's only deck, or asks which deck when there are several.
import { escapeOrTrap, ReturnFocus, type Progress, type ApiResult } from "@scd/shared";
import { useEffect, useState, useSyncExternalStore } from "react";
import { assetUrl } from "@scd/shared/assets";
import { COPY } from "../copy/en-GB";
import { SUBJECT_ICONS } from "../progress/subjectIcons";
import { remoteMode } from "../wii/remoteMode";
import { homeGames, type GamesRegistry, type HomeGame } from "./registry";

/** UX6 (scope-ui-navigation §5.2): each game's tile picture. Flashcards and Word Lab are drawn for it; the others
 *  reuse their game's art. */
export const GAME_PICTURES: Readonly<Record<string, string>> = {
  flashcards: "/assets/ui/tile-flashcards.svg",
  "alien-match": "/assets/common/alien-blob-walk-01.png",
  "rocket-countdown": "/assets/activity/obj-rocket.png",
  "word-lab": "/assets/ui/tile-word-lab.svg",
  "colony-run": "/assets/platform/nova-l1-run-01.png",
};

const SUBJECT_ORDER = ["maths", "phonics", "spelling", "grammar"] as const;

/** UX6: a deck's subject, from its first topic's id (`maths-…`, `spelling-…`); null when it names none we know. */
export function deckSubject(deck: { readonly topics: readonly string[] }): string | null {
  const head = deck.topics[0]?.split("-")[0] ?? "";
  return (SUBJECT_ORDER as readonly string[]).includes(head) ? head : null;
}

/** UX6: the decks under their subjects, in Maths, Phonics, Spelling, Grammar order, then any without one. */
export function decksBySubject<D extends { readonly topics: readonly string[] }>(decks: readonly D[]): { subject: string | null; decks: D[] }[] {
  const groups: { subject: string | null; decks: D[] }[] = [];
  for (const subject of [...SUBJECT_ORDER, null]) {
    const mine = decks.filter((d) => deckSubject(d) === subject);
    if (mine.length > 0) groups.push({ subject, decks: mine });
  }
  return groups;
}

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
          const picture = GAME_PICTURES[game.gameId];
          return (
            <li key={game.gameId} className={`game-card game-card-${game.gameId}`} aria-labelledby={`game-${game.gameId}`}>
              {picture !== undefined ? (
                // UX6: the picture plays too (the same press as Play; hidden from screen readers, which have Play).
                <button type="button" className="game-picture" tabIndex={-1} aria-hidden="true" disabled={disabled} onClick={() => press(game)}>
                  <img src={assetUrl(picture)} alt="" width={96} height={96} />
                </button>
              ) : null}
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
            <div className="deck-groups">
            {decksBySubject(choosing.decks).map((group, g) => {
              const icon = group.subject !== null ? SUBJECT_ICONS[group.subject as keyof typeof SUBJECT_ICONS] : null;
              const headingId = `deck-subject-${group.subject ?? "other"}`;
              return (
                <section key={group.subject ?? "other"} className="deck-subject" aria-labelledby={headingId}>
                  <h3 id={headingId}>
                    {icon != null ? <img src={assetUrl(icon)} alt="" width={32} height={32} /> : null}
                    {group.subject !== null ? (COPY.progress.subjects[group.subject] ?? group.subject) : COPY.playGames.otherDecks}
                  </h3>
                  <ul className="deck-choices">
                    {group.decks.map((deck, i) => (
                      <li key={deck.deckId}>
                        <button type="button" className="btn btn-big" autoFocus={g === 0 && i === 0} onClick={() => onPlay(choosing.gameId, deck.deckId)}>
                          {deck.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            </div>
            <button type="button" className="btn btn-small" onClick={() => setChoosing(null)}>
              {COPY.playGames.back}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
