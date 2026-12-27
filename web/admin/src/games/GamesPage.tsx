// The Game → Games page (Stage MG, MG2; scope-more-games.md §3.1, §3.6, §3.7; ADR-0061): the game registry.
//
// Per game: on or off (on Home), its decks (topics by school year, each with the bank's count of questions a play can
// draw for each year), its options inside the limits, its pictures by kind from the approved ones, the types it can
// draw (from code, never data), and a preview. **Make it for me** fills a game from what is published and approved
// (R80's `madeForMe`: decks from topics with at least 12 such questions for a year, every approved picture of its
// kinds, default options). The page edits a working copy; Save draft (R81) keeps it, Publish (R82) turns the saved
// draft into the next registry version, which Home reads.
//
// UX3: each game is a card: its name and a status chip (On, Off, or Not in the draft), what it draws, its decks and
// their topics in one line, then Preview and Edit (the options, decks and pictures), each folded away until opened.
// Not built: a "Testers only" chip, as a game is on or off for everyone (the registry has no testers setting).
import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  describeError,
  type AdminApi,
  type GameAssetKind,
  type GameDeck,
  type GameEntry,
  type GameId,
  type GamePicture,
  type GameRuleView,
  type GamesView,
  type GameTopic,
  type WordLabMode,
} from "../api";
import { ConfirmDialog } from "../ConfirmDialog";
import {
  DECK_ID,
  DECK_TOPICS_MAX,
  deckIdFrom,
  deckTypes,
  entryProblems,
  GAME_IDS,
  GAME_NAMES,
  GAME_PHASE,
  KIND_WORDS,
  MODE_WORDS,
  NEW_KINDS,
  newEntry,
  OPTION_WORDS,
  playSize,
  questionsFor,
  refusalWords,
  sameGames,
  TYPE_WORDS,
  yearShort,
} from "./gamesForm";
import { Loading } from "@scd/shared/spinner";
import "./games.css";
import { PageHeader } from "../ui/PageHeader";
import { WhyButton } from "../ui/WhyButton";
import { toast } from "../ui/toast";
import { useUnsavedGuard } from "../ui/unsaved";
import { NumberInput } from "../ui/NumberInput";

type GamesApi = Pick<AdminApi, "getGames" | "saveGames" | "publishGames">;

export function GamesPage({ api }: { api: GamesApi }) {
  const [view, setView] = useState<GamesView | null>(null);
  const [games, setGames] = useState<GameEntry[]>([]);
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  function load() {
    api.getGames().then(
      (loaded) => {
        setView(loaded);
        setGames(loaded.draft?.games ?? []);
        setRevision(loaded.draft?.revision ?? 0);
        setDirty(false);
        setFailed(null);
      },
      (error: unknown) => setFailed(describeError(error)),
    );
  }
  useEffect(load, [api]);
  useUnsavedGuard(dirty);

  const topics = useMemo(() => new Map((view?.topics ?? []).map((t) => [t.topicId, t])), [view]);
  if (view === null) {
    return failed !== null ? (
      <p role="alert" className="error">
        {failed}
      </p>
    ) : (
      <p>
        <Loading size="large">Loading the games…</Loading>
      </p>
    );
  }

  const rules = new Map(view.rules.map((r) => [r.gameId, r]));
  const problems = games.flatMap((entry) => {
    const rule = rules.get(entry.gameId);
    return rule === undefined ? [] : entryProblems(entry, rule, topics);
  });
  if (games.length === 0) problems.push("Add at least one game to the draft.");
  const draftIsLive = view.live !== null && sameGames(view.live.games, games);

  function change(gameId: GameId, entry: GameEntry | null) {
    setGames((current) => {
      const others = current.filter((g) => g.gameId !== gameId);
      const next = entry === null ? others : [...others, entry];
      return GAME_IDS.flatMap((id) => next.filter((g) => g.gameId === id)); // the registry keeps the games in order
    });
    setDirty(true);
    setMessage(null);
  }

  async function save() {
    setBusy(true);
    setMessage(null);
    try {
      const { draft } = await api.saveGames(games, revision);
      setRevision(draft.revision);
      setView({ ...view!, draft });
      setDirty(false);
      toast(`Draft saved (revision ${draft.revision}).`);
    } catch (error) {
      setMessage(describeError(error));
    } finally {
      setBusy(false);
    }
  }

  async function publish() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await api.publishGames(revision);
      toast(
        result.unchanged === true
          ? `Nothing to publish: the live games are already this draft (${result.gamesVersion}).`
          : `Published as ${result.gamesVersion}. Home shows the games that are on.`,
      );
      setView({ ...view!, live: { gamesVersion: result.gamesVersion, games } });
    } catch (error) {
      setMessage(refusalWords(error) ?? describeError(error));
      if (error instanceof ApiError && error.code === "PUBLISH_REFUSED" && error.info["code"] === "DRAFT_CONFLICT") load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="games-page">
      <PageHeader
        title="Games"
        intro="The mini games beside the tower defence. Turn a game on, give it decks and pictures, save the draft, then publish. A child sees a game on Home once it is on and published. A play started before a publish keeps the games it started with."
      />
      <p>
        {view.live === null
          ? "Nothing is published yet: no game is on Home."
          : `Live: ${view.live.gamesVersion}, with ${
              view.live.games.filter((g) => g.enabled).map((g) => GAME_NAMES[g.gameId]).join(", ") || "no game on"
            }.`}
      </p>
      {GAME_IDS.map((gameId) => {
        const rule = rules.get(gameId);
        if (rule === undefined) return null;
        return (
          <GameSection
            key={gameId}
            rule={rule}
            entry={games.find((g) => g.gameId === gameId) ?? null}
            made={view.madeForMe[gameId]}
            view={view}
            topics={topics}
            onChange={(entry) => change(gameId, entry)}
          />
        );
      })}
      <section className="games-save" aria-labelledby="games-save-heading">
        <h2 id="games-save-heading">Save and publish</h2>
        {problems.length > 0 && (
          <ul className="error" aria-label="Problems to fix before saving">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        <p className="muted">
          {view.draft === null
            ? "No draft saved yet."
            : `Draft revision ${revision}${dirty ? ", with changes not saved yet" : ""}.${
                view.draft.published !== undefined
                  ? ` Last published as ${view.draft.published.gamesVersion} from revision ${view.draft.published.revision}.`
                  : ""
              }`}
        </p>
        <div className="row">
          <WhyButton type="button" onClick={save} disabled={busy} why={!dirty ? "No changes to save." : problems.length > 0 ? "Fix the problems above first." : null}>
            Save draft
          </WhyButton>
          <WhyButton type="button" className="primary" onClick={publish} disabled={busy} why={dirty ? "Save the draft first." : revision === 0 ? "Save a draft first." : problems.length > 0 ? "Fix the problems above first." : draftIsLive ? "The live games are this draft already." : null}>
            {busy ? "Working…" : "Publish"}
          </WhyButton>
        </div>
        {message !== null && <p role="status">{message}</p>}
      </section>
    </div>
  );
}

function GameSection({
  rule,
  entry,
  made,
  view,
  topics,
  onChange,
}: {
  rule: GameRuleView;
  entry: GameEntry | null;
  made: GameEntry | null;
  view: GamesView;
  topics: ReadonlyMap<string, GameTopic>;
  onChange: (entry: GameEntry | null) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const name = GAME_NAMES[rule.gameId];
  const headingId = `game-${rule.gameId}`;
  const { wanted, minimum } = playSize(rule, entry ?? { options: {} });
  const drawsWords =
    rule.modeTypes !== undefined
      ? Object.entries(rule.modeTypes)
          .map(([mode, types]) => `${MODE_WORDS[mode] ?? mode}: ${types.map((t) => TYPE_WORDS[t] ?? t).join(", ") || "nothing yet"}`)
          .join("; ")
      : rule.types.map((t) => TYPE_WORDS[t] ?? t).join(", ");

  function makeForMe() {
    setConfirming(false);
    if (made !== null) onChange({ ...made, enabled: entry?.enabled ?? false });
  }

  return (
    <section className="game" aria-labelledby={headingId}>
      <h2>
        <span id={headingId}>{name}</span>{" "}
        <span className={`state game-chip game-chip-${entry === null ? "out" : entry.enabled ? "on" : "off"}`}>
          {entry === null ? "Not in the draft" : entry.enabled ? "On" : "Off"}
        </span>
      </h2>
      <p className="muted">
        Draws {drawsWords}
        {rule.countTypes !== undefined ? ", only questions whose answer fits on a card (a short word or a number), never two with the same answer" : ""}. A
        play asks for {wanted} questions and starts with at least {minimum}.
        {GAME_PHASE[rule.gameId] !== undefined ? ` The game itself arrives in ${GAME_PHASE[rule.gameId]}.` : ""}
      </p>
      <div className="row">
        <button type="button" onClick={() => (entry !== null && entry.decks.length > 0 ? setConfirming(true) : makeForMe())} disabled={made === null}>
          Make it for me
        </button>
        {entry === null ? (
          <button type="button" onClick={() => onChange(newEntry(rule))}>
            Add by hand
          </button>
        ) : (
          <button type="button" onClick={() => onChange(null)}>
            Take out of the draft
          </button>
        )}
      </div>
      {made === null && (
        <p className="muted">
          Make it for me needs a topic with at least {view.minItemsPerDeck} published questions this game can draw, for one
          school year. None has that yet.
        </p>
      )}
      {confirming && (
        <ConfirmDialog labelledBy={`${headingId}-confirm`} onCancel={() => setConfirming(false)}>
          {(cancelRef) => (
            <>
              <h3 id={`${headingId}-confirm`}>Replace {name}’s decks, options and pictures?</h3>
              <p>Make it for me fills them again from the bank and the library. Changes you have not saved are lost.</p>
              <div className="dialog-buttons">
                <button type="button" ref={cancelRef} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
                <button type="button" className="primary" onClick={makeForMe}>
                  Replace
                </button>
              </div>
            </>
          )}
        </ConfirmDialog>
      )}
      {entry === null ? (
        <p>Not in the draft.</p>
      ) : (
        <>
          <label className="game-on">
            <input type="checkbox" checked={entry.enabled} onChange={(e) => onChange({ ...entry, enabled: e.target.checked })} /> On Home
            (children can play it)
          </label>
          <p className="game-decks-line">
            {entry.decks.length === 0
              ? "No decks yet."
              : entry.decks.map((d) => `${d.title} (${d.topics.map((t) => topics.get(t)?.title ?? t).join(", ")})`).join("; ")}
          </p>
          <Preview rule={rule} entry={entry} topics={topics} wanted={wanted} />
          <details className="game-edit">
            <summary>Edit</summary>
            <Options rule={rule} entry={entry} onChange={onChange} />
            <Decks rule={rule} entry={entry} view={view} topics={topics} minimum={minimum} onChange={onChange} />
            <Pictures rule={rule} entry={entry} view={view} onChange={onChange} />
          </details>
        </>
      )}
    </section>
  );
}

function Options({ rule, entry, onChange }: { rule: GameRuleView; entry: GameEntry; onChange: (entry: GameEntry) => void }) {
  const names = Object.keys(rule.options);
  if (names.length === 0) return null;
  return (
    <fieldset className="game-options">
      <legend>Options</legend>
      {names.map((option) => {
        const limits = rule.options[option]!;
        const key = option as keyof GameEntry["options"];
        return (
          <label key={option}>
            {OPTION_WORDS[option] ?? option} ({limits.min} to {limits.max})
            <NumberInput
              min={limits.min}
              max={limits.max}
              value={entry.options[key] ?? limits.default}
              onValue={(n) => onChange({ ...entry, options: { ...entry.options, [key]: n } })}
            />
          </label>
        );
      })}
    </fieldset>
  );
}

function Decks({
  rule,
  entry,
  view,
  topics,
  minimum,
  onChange,
}: {
  rule: GameRuleView;
  entry: GameEntry;
  view: GamesView;
  topics: ReadonlyMap<string, GameTopic>;
  minimum: number;
  onChange: (entry: GameEntry) => void;
}) {
  const id = `decks-${rule.gameId}`;
  return (
    <div className="game-decks">
      <table aria-labelledby={id}>
        <caption id={id}>Decks</caption>
        <thead>
          <tr>
            <th scope="col">Deck</th>
            {rule.modeTypes !== undefined && <th scope="col">Mode</th>}
            <th scope="col">Topics</th>
            <th scope="col">Questions a play can draw, by year</th>
            <th scope="col">
              <span className="visually-hidden">Remove</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entry.decks.length === 0 && (
            <tr>
              <td colSpan={rule.modeTypes !== undefined ? 5 : 4}>No decks yet.</td>
            </tr>
          )}
          {entry.decks.map((deck, index) => (
            <tr key={deck.deckId}>
              <th scope="row">{deck.title}</th>
              {rule.modeTypes !== undefined && <td>{MODE_WORDS[deck.mode ?? "spell"]}</td>}
              <td>{deck.topics.map((t) => topics.get(t)?.title ?? t).join(", ")}</td>
              <td>
                {deck.schoolYears.map((year) => {
                  const have = questionsFor(topics, deck.topics, deckTypes(rule, deck), year);
                  return (
                    <span key={year} className={have < minimum ? "thin" : undefined}>
                      {yearShort(year)} {have}
                      {have < minimum ? " (too few)" : ""}{" "}
                    </span>
                  );
                })}
              </td>
              <td>
                <button
                  type="button"
                  aria-label={`Remove ${deck.title}`}
                  onClick={() => onChange({ ...entry, decks: entry.decks.filter((_, i) => i !== index) })}
                >
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <NewDeck rule={rule} entry={entry} view={view} topics={topics} onAdd={(deck) => onChange({ ...entry, decks: [...entry.decks, deck] })} />
    </div>
  );
}

function NewDeck({
  rule,
  entry,
  view,
  topics,
  onAdd,
}: {
  rule: GameRuleView;
  entry: GameEntry;
  view: GamesView;
  topics: ReadonlyMap<string, GameTopic>;
  onAdd: (deck: GameDeck) => void;
}) {
  const [title, setTitle] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [mode, setMode] = useState<WordLabMode>("spell");
  const prefix = `new-deck-${rule.gameId}`;
  const deckId = deckIdFrom(title);
  const types = deckTypes(rule, { mode });
  const bySubject = new Map<string, GameTopic[]>();
  for (const topic of topics.values()) bySubject.set(topic.subject, [...(bySubject.get(topic.subject) ?? []), topic]);
  const problem =
    title.trim() === "" || !DECK_ID.test(deckId)
      ? "Give the deck a title."
      : entry.decks.some((d) => d.deckId === deckId)
        ? "This game already has a deck with that name."
        : chosen.length === 0
          ? "Pick at least one topic."
          : chosen.length > DECK_TOPICS_MAX
            ? `At most ${DECK_TOPICS_MAX} topics.`
            : years.length === 0
              ? "Pick at least one school year."
              : null;

  function add() {
    if (problem !== null) return;
    onAdd({
      deckId,
      title: title.trim().slice(0, 60),
      schoolYears: [...years].sort((a, b) => a - b),
      topics: chosen,
      ...(rule.modeTypes !== undefined ? { mode } : {}),
    });
    setTitle("");
    setChosen([]);
    setYears([]);
  }

  return (
    <details className="new-deck">
      <summary>Add a deck</summary>
      <label htmlFor={`${prefix}-title`}>Title</label>
      <input id={`${prefix}-title`} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
      {rule.modeTypes !== undefined && (
        <>
          <label htmlFor={`${prefix}-mode`}>Mode</label>
          <select id={`${prefix}-mode`} value={mode} onChange={(e) => setMode(e.target.value as WordLabMode)}>
            {Object.keys(rule.modeTypes).map((m) => (
              <option key={m} value={m}>
                {MODE_WORDS[m] ?? m}
              </option>
            ))}
          </select>
        </>
      )}
      <label htmlFor={`${prefix}-topics`}>Topics (up to {DECK_TOPICS_MAX}; the numbers are questions this game can draw, by year)</label>
      <select
        id={`${prefix}-topics`}
        multiple
        size={8}
        value={chosen}
        onChange={(e) => setChosen([...e.target.selectedOptions].map((o) => o.value))}
      >
        {[...bySubject].map(([subject, list]) => (
          <optgroup key={subject} label={subject}>
            {list.map((topic) => {
              const counts = view.schoolYears
                .map((_, year) => [year, questionsFor(topics, [topic.topicId], types, year)] as const)
                .filter(([, n]) => n > 0)
                .map(([year, n]) => `${yearShort(year)} ${n}`)
                .join(", ");
              return (
                <option key={topic.topicId} value={topic.topicId}>
                  {topic.title}
                  {counts !== "" ? ` (${counts})` : " (none yet)"}
                </option>
              );
            })}
          </optgroup>
        ))}
      </select>
      <fieldset>
        <legend>School years</legend>
        {view.schoolYears.map((yearName, year) => (
          <label key={yearName}>
            <input
              type="checkbox"
              checked={years.includes(year)}
              onChange={(e) => setYears(e.target.checked ? [...years, year] : years.filter((y) => y !== year))}
            />{" "}
            {yearName} ({questionsFor(topics, chosen, types, year)})
          </label>
        ))}
      </fieldset>
      {problem !== null && <p className="muted">{problem}</p>}
      <button type="button" onClick={add} disabled={problem !== null}>
        Add deck
      </button>
    </details>
  );
}

function Pictures({ rule, entry, view, onChange }: { rule: GameRuleView; entry: GameEntry; view: GamesView; onChange: (entry: GameEntry) => void }) {
  return (
    <div className="game-pictures">
      {rule.assetKinds.map((kind: GameAssetKind) => {
        const offered: GamePicture[] = view.pictures[kind] ?? [];
        const picked = entry.assets[kind] ?? [];
        const full = picked.length >= view.assetsPerKindMax;
        return (
          <fieldset key={kind}>
            <legend>
              {KIND_WORDS[kind]} ({picked.length} picked, up to {view.assetsPerKindMax})
            </legend>
            {offered.length === 0 && (
              <p className="muted">
                No approved {KIND_WORDS[kind].toLowerCase()} yet
                {NEW_KINDS[kind] !== undefined ? `: the ${kind} picture kind arrives in ${NEW_KINDS[kind]}.` : ": draw or upload one on the Pictures page."}
              </p>
            )}
            <ul className="picture-picks">
              {offered.map((picture) => {
                const on = picked.includes(picture.id);
                return (
                  <li key={picture.id}>
                    <label>
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={!on && full}
                        onChange={(e) =>
                          onChange({
                            ...entry,
                            assets: { ...entry.assets, [kind]: e.target.checked ? [...picked, picture.id] : picked.filter((p) => p !== picture.id) },
                          })
                        }
                      />
                      <img src={picture.url} alt="" width={64} height={64} loading="lazy" /> {picture.name ?? picture.id}
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
}

/** The preview on fake data: until a game's screen exists (MG3-MG7) it is a placeholder card per question. */
function Preview({ rule, entry, topics, wanted }: { rule: GameRuleView; entry: GameEntry; topics: ReadonlyMap<string, GameTopic>; wanted: number }) {
  const deck = entry.decks[0];
  return (
    <details className="game-preview">
      <summary>Preview</summary>
      {deck === undefined ? (
        <p className="muted">Add a deck to preview a play.</p>
      ) : (
        <>
          <p className="muted">
            {GAME_PHASE[rule.gameId] !== undefined ? `${GAME_NAMES[rule.gameId]} arrives in ${GAME_PHASE[rule.gameId]}; until then this` : "This"}{" "}
            shows what one play of “{deck.title}” holds, on made-up questions: {wanted} cards, taken in turn from its topics.
          </p>
          <ol className="preview-cards">
            {Array.from({ length: Math.min(wanted, 6) }, (_, i) => {
              const topicId = deck.topics[i % deck.topics.length]!;
              return (
                <li key={i}>
                  Question {i + 1}: from {topics.get(topicId)?.title ?? topicId}
                </li>
              );
            })}
          </ol>
          {wanted > 6 && <p className="muted">… and {wanted - 6} more.</p>}
        </>
      )}
    </details>
  );
}
