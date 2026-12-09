// Home, "What needs you" (UX2, ADR-0063, UD2): the admin's first page. One card per job that can be waiting on the
// operator, each with its count and a link straight to the page where it is done, then what children have now. Every
// number comes from a read the admin API already has (home/needs.ts); each card loads on its own, so one slow or
// failed read leaves the others showing.
import { useEffect, useState, type ReactNode } from "react";
import { describeError, type AdminApi } from "../api";
import { hrefOf, type CharacterTab } from "../routes";
import { Loading } from "@scd/shared/spinner";
import { PageHeader } from "../ui/PageHeader";
import {
  count,
  gamesChangesWaiting,
  gamesOn,
  lastLiveChange,
  mapsNotPublished,
  mapsOnHome,
  notPublished,
  picturesWaiting,
  speechWaiting,
  unpublishedDrafts,
  yearsNotReady,
} from "./needs";

type Loaded<T> = { readonly state: "loading" } | { readonly state: "ok"; readonly value: T } | { readonly state: "error"; readonly text: string };

/** Runs `load` on the API, and again when `round` changes, as one card's state. `load` is a module-level function, so
 * it never changes between renders; until the answer for this round arrives, the card is loading. */
function useLoaded<T>(api: AdminApi, load: (api: AdminApi) => Promise<T>, round: number): Loaded<T> {
  const [answer, setAnswer] = useState<{ readonly round: number; readonly loaded: Loaded<T> } | null>(null);
  useEffect(() => {
    let live = true;
    load(api).then(
      (value) => live && setAnswer({ round, loaded: { state: "ok", value } }),
      (error: unknown) => live && setAnswer({ round, loaded: { state: "error", text: describeError(error) } }),
    );
    return () => {
      live = false;
    };
  }, [api, load, round]);
  return answer !== null && answer.round === round ? answer.loaded : { state: "loading" };
}

const readCharacters = async (api: AdminApi) => {
  const [aliens, bosses, astronauts] = await Promise.all([api.listAliens(), api.listBosses(), api.listAstronauts()]);
  return { aliens: notPublished(aliens.aliens), bosses: notPublished(bosses.bosses), astronauts: notPublished(astronauts.astronauts) };
};
const READ = {
  questions: (api: AdminApi) => api.listActivities(),
  pictures: (api: AdminApi) => api.listPictures(),
  speech: (api: AdminApi) => api.listSpeech(),
  bank: (api: AdminApi) => api.bankStatus(),
  maps: (api: AdminApi) => api.listLevels(),
  games: (api: AdminApi) => api.getGames(),
  planets: (api: AdminApi) => api.listPlanets(),
  gameData: (api: AdminApi) => api.getGameData(),
};

function Card<T>({
  title,
  loaded,
  waiting,
  children,
}: {
  readonly title: string;
  readonly loaded: Loaded<T>;
  /** Whether the card has something for the operator to do (it is then marked). */
  readonly waiting: (value: T) => boolean;
  readonly children: (value: T) => ReactNode;
}) {
  const marked = loaded.state === "ok" && waiting(loaded.value);
  return (
    <li className={marked ? "home-card waiting" : "home-card"}>
      <h3>{title}</h3>
      {loaded.state === "loading" && <Loading>Loading…</Loading>}
      {loaded.state === "error" && <p className="error">This did not load. {loaded.text}</p>}
      {loaded.state === "ok" && children(loaded.value)}
    </li>
  );
}

const CHARACTER_WORDS: Record<CharacterTab, [string, string]> = { aliens: ["alien", "aliens"], bosses: ["boss", "bosses"], astronauts: ["astronaut", "astronauts"] };

function when(at: string): string {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

export function HomePage({ api }: { readonly api: AdminApi }) {
  const [round, setRound] = useState(0);
  const questions = useLoaded(api, READ.questions, round);
  const pictures = useLoaded(api, READ.pictures, round);
  const speech = useLoaded(api, READ.speech, round);
  const bank = useLoaded(api, READ.bank, round);
  const characters = useLoaded(api, readCharacters, round);
  const maps = useLoaded(api, READ.maps, round);
  const games = useLoaded(api, READ.games, round);
  const planets = useLoaded(api, READ.planets, round);
  const gameData = useLoaded(api, READ.gameData, round);

  return (
    <>
      <PageHeader
        title="Home"
        intro="What is waiting for you, with a link to where it is done, and what children have now."
        actions={
          <button type="button" onClick={() => setRound((r) => r + 1)}>
            Refresh
          </button>
        }
      />
      <section aria-labelledby="needs-heading">
        <h2 id="needs-heading">What needs you</h2>
        <ul className="home-grid">
          <Card title="Questions to publish" loaded={questions} waiting={(v) => unpublishedDrafts(v.items).length > 0}>
            {(v) => {
              const n = unpublishedDrafts(v.items).length;
              return (
                <>
                  <p>{n === 0 ? "No draft questions are waiting." : <><strong>{count(n, "draft question")}</strong> not published yet.</>}</p>
                  <p>
                    <a href={hrefOf({ page: "publish" })}>Review and publish</a>
                  </p>
                </>
              );
            }}
          </Card>
          <Card title="Pictures to approve" loaded={pictures} waiting={(v) => picturesWaiting(v.pictures).length > 0}>
            {(v) => {
              const n = picturesWaiting(v.pictures).length;
              return (
                <>
                  <p>{n === 0 ? "No pictures are waiting." : <><strong>{count(n, "picture")}</strong> waiting for approval.</>}</p>
                  <p>
                    <a href={hrefOf({ page: "pictures", tab: "library", drafts: true })}>Pictures to approve</a>
                  </p>
                </>
              );
            }}
          </Card>
          <Card title="Speech to listen to" loaded={speech} waiting={(v) => speechWaiting(v.items).length > 0}>
            {(v) => {
              const n = speechWaiting(v.items).length;
              return (
                <>
                  <p>{n === 0 ? "No clips are waiting." : <><strong>{count(n, "clip")}</strong> to listen to and approve.</>}</p>
                  <p>
                    <a href={hrefOf({ page: "speech", id: null })}>Speech</a>
                  </p>
                </>
              );
            }}
          </Card>
          <Card title="Question bank" loaded={bank} waiting={(v) => yearsNotReady(v).length > 0}>
            {(v) => {
              const years = yearsNotReady(v);
              return (
                <>
                  {years.length === 0 ? (
                    <p>Every school year has enough questions.</p>
                  ) : (
                    <>
                      <p>{years.length === 1 ? "One school year needs more questions:" : `${years.length} school years need more questions:`}</p>
                      <ul>
                        {years.map((y) => (
                          <li key={y.year}>
                            {y.year}: {y.state}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  <p>
                    <a href={hrefOf({ page: "bank" })}>Question bank</a>
                  </p>
                </>
              );
            }}
          </Card>
          <Card title="Characters" loaded={characters} waiting={(v) => v.aliens.drafts + v.bosses.drafts + v.astronauts.drafts > 0}>
            {(v) => {
              const kinds = (["aliens", "bosses", "astronauts"] as const).filter((k) => v[k].drafts > 0);
              return kinds.length === 0 ? (
                <>
                  <p>Every character you made is in the game.</p>
                  <p>
                    <a href={hrefOf({ page: "characters", tab: "aliens" })}>Characters</a>
                  </p>
                </>
              ) : (
                <ul>
                  {kinds.map((k) => {
                    const [one, many] = CHARACTER_WORDS[k];
                    const { drafts, refused } = v[k];
                    return (
                      <li key={k}>
                        <a href={hrefOf({ page: "characters", tab: k })}>{count(drafts, one, many)}</a> not published yet
                        {refused > 0 ? ` (${refused} refused: see why)` : ""}.
                      </li>
                    );
                  })}
                </ul>
              );
            }}
          </Card>
          <Card title="Maps" loaded={maps} waiting={(v) => mapsNotPublished(v.items).length > 0}>
            {(v) => {
              const n = mapsNotPublished(v.items).length;
              return (
                <>
                  <p>{n === 0 ? "Every saved map is published." : <><strong>{count(n, "map")}</strong> saved but never published.</>}</p>
                  <p>
                    <a href={hrefOf({ page: "levels" })}>Maps</a>
                  </p>
                </>
              );
            }}
          </Card>
          <Card title="Mini games" loaded={games} waiting={gamesChangesWaiting}>
            {(v) => (
              <>
                <p>{gamesChangesWaiting(v) ? "You have saved changes that are not published yet." : "Nothing is waiting to be published."}</p>
                <p>
                  <a href={hrefOf({ page: "games" })}>Games</a>
                </p>
              </>
            )}
          </Card>
        </ul>
      </section>
      <section aria-labelledby="live-heading">
        <h2 id="live-heading">What children have now</h2>
        <ul className="home-grid">
          <Card title="Maps on children's Home" loaded={planets} waiting={() => false}>
            {(v) => {
              const names = mapsOnHome(v.planets);
              return <p>{names.length === 0 ? "No map is on children's Home." : names.join(", ")}</p>;
            }}
          </Card>
          <Card title="Tower defence game" loaded={gameData} waiting={() => false}>
            {(v) => {
              const last = lastLiveChange(v);
              return (
                <>
                  <p>{last === null ? "Nothing has been made live from the admin yet." : `Last change made live: ${when(last.at)} (${last.campaignVersion}).`}</p>
                  <p>
                    <a href={hrefOf({ page: "versions" })}>Versions</a>
                  </p>
                </>
              );
            }}
          </Card>
          <Card title="Mini games on" loaded={games} waiting={() => false}>
            {(v) => {
              const on = gamesOn(v);
              return <p>{v.live === null ? "No games are published yet." : on.length === 0 ? "Every game is turned off." : on.join(", ")}</p>;
            }}
          </Card>
        </ul>
      </section>
    </>
  );
}
