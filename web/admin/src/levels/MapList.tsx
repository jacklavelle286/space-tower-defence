// The maps (Gate M, LD22; ADR-0043): each map with whether it is on Home. Levels made on the Moon before maps are not
// listed (owner 2026-12-05: "get rid of that"): while any is left, one notice turns them all into maps (maps.ts). The
// built-in Moonbeam Colony is shown first, read-only (owner 2026-12-06 asked why it was missing): it ships in
// game-data/, not in the admin's levels, so it is copied, never edited here.
import { useRef, useState } from "react";
import { describeError, type AdminApi, type LevelSummary, type PlanetSummary } from "../api";
import { ConfirmDialog, useFocusReturn } from "../ConfirmDialog";
import { hrefOf } from "../routes";
import { freeId, makeOwnMap, MAP_ID, mapIdFor, MOON, onTheMoon, planetOf, stillOnTheMoon } from "./maps";

/** The repository's first map (game-data/campaign/luna-1-c*.json): released with the game, not saved here. */
const MOONBEAM_NAME = "Moonbeam Colony";

type Props = {
  readonly api: Pick<AdminApi, "createPlanet" | "createLevel" | "moveLevel" | "getLevel" | "saveLevel">;
  readonly items: readonly LevelSummary[];
  readonly planets: readonly PlanetSummary[];
  readonly levelIds: ReadonlySet<string>;
  readonly planetIds: ReadonlySet<string>;
  readonly busy: boolean;
  readonly onBusy: (busy: boolean) => void;
  readonly onDelete: (levelId: string, trigger: HTMLButtonElement) => void;
  /** The older levels were turned into maps (owner 2026-12-05): reload the list, with what to say (null: see the error). */
  readonly onConverted: (message: string | null) => void;
};

/** Where a map is for children: on Home, a preview for testers, or not yet. */
export function homeText(planet: PlanetSummary | undefined): string {
  if (planet?.status === "RELEASED") return "On Home";
  if (planet?.latestVersion !== undefined) return "Testers only";
  return "Not yet";
}

export function MapList({ api, items, planets, levelIds, planetIds, busy, onBusy, onDelete, onConverted }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useFocusReturn(confirming, trigger);
  const maps = items.filter((i) => !onTheMoon(i));
  const older = items.filter((i) => stillOnTheMoon(i, planetIds));
  const planetFor = (item: LevelSummary): PlanetSummary | undefined => planets.find((p) => p.planetId === planetOf(item));

  /** Owner 2026-12-05: every level from before maps becomes a map, in one go. A draft moves onto a map of its own
   *  (its ID kept when it can be a map ID); a published one is copied into mapIdFor(id) and stays on the Moon. */
  const convertAll = async (): Promise<void> => {
    onBusy(true);
    setError(null);
    const taken = new Set([...levelIds, ...planetIds]);
    const failed: string[] = [];
    for (const [i, item] of older.entries()) {
      setProgress(`Turning ${item.name} into a map (${i + 1} of ${older.length})…`);
      try {
        const moves = item.status === "DRAFT" && MAP_ID.test(item.levelId) && !planetIds.has(item.levelId);
        const id = moves ? item.levelId : item.status === "DRAFT" ? freeId(item.name, taken) : mapIdFor(item.levelId);
        await makeOwnMap(api, item, id);
        taken.add(id);
      } catch (e) {
        failed.push(`${item.name}: ${describeError(e)}`);
      }
    }
    setProgress(null);
    setConfirming(false);
    onBusy(false);
    if (failed.length > 0) setError(`Not turned into maps: ${failed.join("; ")}`);
    onConverted(failed.length === 0 ? `${older.length} older level${older.length === 1 ? " is" : "s are"} maps now. Get each ready and publish it to put it on Home.` : null);
  };

  return (
    <>
      <section className="map-list" aria-labelledby="maps-heading">
        <h3 id="maps-heading">Maps</h3>
        <p className="muted">The Moon is the game&apos;s first map. Every map is its own adventure on Home, open to every child from the start.</p>
        {older.length > 0 && (
          <p className="notice">
            {older.length} level{older.length === 1 ? "" : "s"} from before maps still belong{older.length === 1 ? "s" : ""} to the Moon.{" "}
            <button
              type="button"
              disabled={busy}
              onClick={(e) => {
                trigger.current = e.currentTarget;
                setError(null);
                setConfirming(true);
              }}
            >
              Turn them into maps…
            </button>
          </p>
        )}
        {error !== null && <p role="alert">{error}</p>}
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">For children</th>
              <th scope="col">Updated</th>
              <th scope="col">Drawings this month</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                {MOONBEAM_NAME} <span className="muted">{MOON}, built in</span>
              </td>
              <td>On Home</td>
              <td colSpan={3} className="muted">
                Part of the game itself, so it is not changed here. To make your own version, use New map with &ldquo;Copy Moonbeam map and campaign&rdquo;.
              </td>
            </tr>
            {maps.map((item) => (
              <tr key={item.levelId}>
                <td>
                  <a href={hrefOf({ page: "level", id: item.levelId })}>{item.name}</a> <span className="muted">{item.levelId}</span>
                </td>
                <td>{homeText(planetFor(item))}</td>
                <td>{item.updatedAt.slice(0, 16).replace("T", " ")}</td>
                <td>{item.drawingsThisMonth ?? 0}</td>
                <td className="row">
                  {item.status === "DRAFT" && (
                    <button type="button" disabled={busy} onClick={(e) => onDelete(item.levelId, e.currentTarget)}>
                      Delete
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {maps.length === 0 && <p>No maps of your own yet.</p>}
      </section>

      {confirming && (
        <ConfirmDialog labelledBy="own-maps-heading" onCancel={() => !busy && setConfirming(false)}>
          {(cancelRef) => (
            <>
              <h3 id="own-maps-heading">Turn {older.length} older level{older.length === 1 ? "" : "s"} into maps?</h3>
              <p>
                Each becomes its own map in this list. Unfinished ones move; published ones are copied (the original stays where saved games can still use it,
                hidden from this page). A map without 50 waves of its own gets the Moon&apos;s; Make it all again on its Map tab makes new ones.
              </p>
              <ul>
                {older.map((item) => (
                  <li key={item.levelId}>{item.name}</li>
                ))}
              </ul>
              {progress !== null && <p role="status">{progress}</p>}
              <div className="actions">
                <button type="button" ref={cancelRef} disabled={busy} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
                <button type="button" className="primary" disabled={busy} onClick={() => void convertAll()}>
                  Turn them into maps
                </button>
              </div>
            </>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}
