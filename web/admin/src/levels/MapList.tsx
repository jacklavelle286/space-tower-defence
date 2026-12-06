// The maps (Gate M, LD22; ADR-0043): each map with whether it is on Home. Levels made on the Moon before maps are not
// listed (owner 2026-12-05: "get rid of that"): while any is left, one notice turns them all into maps (maps.ts). The
// built-in Moonbeam Colony is shown first while it is on Home (owner 2026-12-06 asked why it was missing): it ships in
// game-data/, not in the admin's levels, so Make an editable copy turns it into an ordinary map (owner 2026-12-06:
// "remove all prior references to the moon ... completely editable standalone maps"), and once taken off Home it is
// no longer listed. The page never says "the Moon". Any map on Home can be taken off it (R71; owner 2026-12-06:
// "I want all games to be handled through the admin portal") and put back (R56); games already started on it go on.
import { useRef, useState } from "react";
import { describeError, type AdminApi, type LevelSummary, type PlanetSummary } from "../api";
import { ConfirmDialog, useFocusReturn } from "../ConfirmDialog";
import { hrefOf } from "../routes";
import { freeId, makeOwnMap, MAP_ID, mapIdFor, MOON, onTheMoon, planetOf, stillOnTheMoon } from "./maps";
import { Loading, Spinner } from "@scd/shared/spinner";

/** The repository's first map (game-data/campaign/luna-1-c*.json): released with the game, not saved here. */
const MOONBEAM_NAME = "Moonbeam Colony";

type Props = {
  readonly api: Pick<AdminApi, "createPlanet" | "createLevel" | "moveLevel" | "getLevel" | "saveLevel" | "hidePlanet" | "releasePlanet">;
  readonly items: readonly LevelSummary[];
  readonly planets: readonly PlanetSummary[];
  readonly levelIds: ReadonlySet<string>;
  readonly planetIds: ReadonlySet<string>;
  readonly busy: boolean;
  readonly onBusy: (busy: boolean) => void;
  readonly onDelete: (levelId: string, trigger: HTMLButtonElement) => void;
  /** The older levels were turned into maps (owner 2026-12-05): reload the list, with what to say (null: see the error). */
  readonly onConverted: (message: string | null) => void;
  /** A map was taken off Home or put back: reload the maps. */
  readonly onHomeChanged: () => void;
  /** Make an editable map from the built-in Moonbeam Colony (owner 2026-12-06: "completely editable standalone maps"). */
  readonly onEditBuiltIn: () => void;
  /** True while the editable copy of the built-in map is being made. */
  readonly copying?: boolean;
};

/** Where a map is for children: on Home, a preview for testers, or not yet. */
export function homeText(planet: PlanetSummary | undefined): string {
  if (planet?.status === "RELEASED") return "On Home";
  if (planet?.status === "HIDDEN") return "Taken off Home";
  if (planet?.latestVersion !== undefined) return "Testers only";
  return "Not yet";
}

export function MapList({ api, items, planets, levelIds, planetIds, busy, onBusy, onDelete, onConverted, onHomeChanged, onEditBuiltIn, copying = false }: Props) {
  const [confirming, setConfirming] = useState(false);
  // The request in flight from this list: "hide:<planet>", "back:<planet>" or "convert".
  const [doing, setDoing] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  useFocusReturn(confirming, trigger);
  const [hiding, setHiding] = useState<{ planetId: string; name: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hideTrigger = useRef<HTMLButtonElement | null>(null);
  useFocusReturn(hiding !== null, hideTrigger);
  const onHome = planets.filter((p) => p.status === "RELEASED").length;
  const moonbeam = planets.find((p) => p.planetId === MOON);

  /** Take a map off Home (R71), after the dialog. */
  const hide = async (target: { planetId: string; name: string }): Promise<void> => {
    onBusy(true);
    setDoing(`hide:${target.planetId}`);
    setError(null);
    setNotice(null);
    try {
      await api.hidePlanet(target.planetId);
      setNotice(`${target.name} is off Home. Games already started on it can still be finished.`);
      onHomeChanged();
    } catch (e) {
      setError(`${target.name} is still on Home: ${describeError(e)}`);
    } finally {
      setHiding(null);
      onBusy(false);
      setDoing(null);
    }
  };

  /** Put a map that was taken off Home back on it (R56: the same checks as its first release). */
  const putBack = async (planetId: string, name: string): Promise<void> => {
    onBusy(true);
    setDoing(`back:${planetId}`);
    setError(null);
    setNotice(null);
    try {
      await api.releasePlanet(planetId);
      setNotice(`${name} is back on Home.`);
      onHomeChanged();
    } catch (e) {
      setError(`${name} is not back on Home: ${describeError(e)}`);
    } finally {
      onBusy(false);
      setDoing(null);
    }
  };

  /** Take off Home… or Put back on Home, for a map's planet. */
  const homeButton = (planet: PlanetSummary | undefined, planetId: string, name: string) => {
    if (planet?.status === "RELEASED" && onHome > 1)
      return (
        <button
          type="button"
          disabled={busy}
          onClick={(e) => {
            hideTrigger.current = e.currentTarget;
            setError(null);
            setHiding({ planetId, name });
          }}>
          Take off Home…
        </button>
      );
    if (planet?.status === "HIDDEN")
      return (
        <button type="button" disabled={busy} onClick={() => void putBack(planetId, name)}>
          {doing === `back:${planetId}` && <Spinner gap />}
          Put back on Home
        </button>
      );
    return null;
  };
  const maps = items.filter((i) => !onTheMoon(i));
  const older = items.filter((i) => stillOnTheMoon(i, planetIds));
  const planetFor = (item: LevelSummary): PlanetSummary | undefined => planets.find((p) => p.planetId === planetOf(item));

  /** Owner 2026-12-05: every level from before maps becomes a map, in one go. A draft moves onto a map of its own
   *  (its ID kept when it can be a map ID); a published one is copied into mapIdFor(id) and stays on the Moon. */
  const convertAll = async (): Promise<void> => {
    onBusy(true);
    setDoing("convert");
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
    setDoing(null);
    if (failed.length > 0) setError(`Not turned into maps: ${failed.join("; ")}`);
    onConverted(failed.length === 0 ? `${older.length} older level${older.length === 1 ? " is" : "s are"} maps now. Get each ready and publish it to put it on Home.` : null);
  };

  return (
    <>
      <section className="map-list" aria-labelledby="maps-heading">
        <h3 id="maps-heading">Maps</h3>
        <p className="muted">Every map is its own adventure on Home, open to every child from the start.</p>
        {older.length > 0 && (
          <p className="notice">
            {older.length} older level{older.length === 1 ? " is" : "s are"} not {older.length === 1 ? "a map" : "maps"} yet.{" "}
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
        {notice !== null && <p role="status">{notice}</p>}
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
            {moonbeam?.status !== "HIDDEN" && (
              <tr>
                <td>
                  {MOONBEAM_NAME} <span className="muted">built in</span>
                </td>
                <td>On Home</td>
                <td colSpan={2} className="muted">
                  Built into the game, so it cannot be changed here. Make an editable copy, publish it and put it on Home, then take this one off Home.
                </td>
                <td className="row">
                  <button type="button" disabled={busy} onClick={onEditBuiltIn}>
                    {copying && <Spinner gap />}
                    Make an editable copy
                  </button>
                  {homeButton(moonbeam, MOON, MOONBEAM_NAME)}
                </td>
              </tr>
            )}
            {maps.map((item) => (
              <tr key={item.levelId}>
                <td>
                  <a href={hrefOf({ page: "level", id: item.levelId })}>{item.name}</a> <span className="muted">{item.levelId}</span>
                </td>
                <td>{homeText(planetFor(item))}</td>
                <td>{item.updatedAt.slice(0, 16).replace("T", " ")}</td>
                <td>{item.drawingsThisMonth ?? 0}</td>
                <td className="row">
                  {homeButton(planetFor(item), planetOf(item), item.name)}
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

      {hiding !== null && (
        <ConfirmDialog labelledBy="hide-map-heading" onCancel={() => !busy && setHiding(null)}>
          {(cancelRef) => (
            <>
              <h3 id="hide-map-heading">Take {hiding.name} off Home?</h3>
              <p>
                Children can no longer start a new game on it. Games already started on it stay in Saved games and can still be finished. You can put it
                back on Home from this list.
              </p>
              <div className="actions">
                <button type="button" ref={cancelRef} disabled={busy} onClick={() => setHiding(null)}>
                  Cancel
                </button>
                <button type="button" className="primary" disabled={busy} onClick={() => void hide(hiding)}>
                  {doing === `hide:${hiding.planetId}` && <Spinner gap />}
                  Take it off Home
                </button>
              </div>
            </>
          )}
        </ConfirmDialog>
      )}

      {confirming && (
        <ConfirmDialog labelledBy="own-maps-heading" onCancel={() => !busy && setConfirming(false)}>
          {(cancelRef) => (
            <>
              <h3 id="own-maps-heading">Turn {older.length} older level{older.length === 1 ? "" : "s"} into maps?</h3>
              <p>
                Each becomes its own map in this list. Unfinished ones move; published ones are copied (the original stays where saved games can still use it,
                hidden from this page). A map without 50 waves of its own gets the starter 50; Make it all again on its Map tab makes new ones.
              </p>
              <ul>
                {older.map((item) => (
                  <li key={item.levelId}>{item.name}</li>
                ))}
              </ul>
              {progress !== null && (
                <p role="status">
                  <Loading>{progress}</Loading>
                </p>
              )}
              <div className="actions">
                <button type="button" ref={cancelRef} disabled={busy} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
                <button type="button" className="primary" disabled={busy} onClick={() => void convertAll()}>
                  {doing === "convert" && <Spinner gap />}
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
