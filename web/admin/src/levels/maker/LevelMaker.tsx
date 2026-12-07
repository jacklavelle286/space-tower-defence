// Maps → New map → Make it all for me (Gate M, LD18; owner 2026-11-18; maps, LD22): the choices for makeWholeLevel and its
// progress. Everything has a default, so the one button is enough; the number makes the same level again.
// In the editor (`again`; owner 2026-11-19: "a single button which does everything") the same button remakes the open
// level: a new map with new waves and challenges made for it, since waves and challenges made for the old map no longer
// fit (the route's length sets the waves' difficulty; challenges place astronauts on its pads).
// AB5 (owner 2026-12-05): the one button uses what the owner has made: each boss wave gets one of their published bosses
// made for it and the map one of their approved backgrounds, picked by the number, unless chosen under "Bosses and
// backdrop" (cast.ts). Remaking starts from the open level's bosses and backdrop.
// AS4: and the owner's published astronauts, each in place of the built-in one it plays like (cast.ts astronautsFor).
import { MARGIN_PRESETS, MAX_CHALLENGES, type MarginPreset } from "@scd/game-core";
import { campaignCard, currentRuleset } from "../levelFile";
import {
  ASTRONAUT_SLOTS,
  astronautsFor,
  AUTO,
  AUTO_CHOICE,
  backdropFor,
  BOSS_WAVES,
  bossesFor,
  BUILT_IN,
  builtInBosses,
  madeAstronauts,
  madeAstronautsFor,
  madeBossesFor,
  NO_CAST,
  type AstronautSlot,
  type BossWave,
  type Cast,
  type CastChoice,
} from "./cast";
import { useEffect, useId, useRef, useState } from "react";
import type { LevelFile } from "../../api";
import type { CurveWorker } from "../curves/measure";
import type { ChallengeWorker } from "./challenges";
import { makeWholeLevel, type WholeLevelRun } from "./wholeLevel";
import { Loading } from "@scd/shared/spinner";

type Props = {
  readonly levelId: string;
  readonly name: string;
  /** The name and ID are fine and nothing else is busy. */
  readonly ready: boolean;
  /** Make the 50-wave adventure (ADR-0043: every map has its own; false only for an older Moon level's challenges). */
  readonly ownsCampaign?: boolean;
  readonly onMade: (level: LevelFile, notes: readonly string[]) => Promise<void> | void;
  readonly firstSeed?: number;
  /** Remake the level open in the editor instead of making a new one. */
  readonly again?: boolean;
  /** How many challenges to make at first (the open level's count when remaking). */
  readonly firstChallenges?: number;
  readonly workers?: { readonly curve?: () => CurveWorker; readonly challenge?: () => ChallengeWorker };
  /** The owner's published bosses and approved backgrounds (cast.ts loadCast). */
  readonly cast?: Cast;
  /** The starting choice (Make it all again: the open level's, choiceFromLevel). */
  readonly firstChoice?: CastChoice;
};

const SEED_MAX = 999_999;

export function LevelMaker({ levelId, name, ready, ownsCampaign = true, onMade, firstSeed, workers, again = false, firstChallenges = 3, cast = NO_CAST, firstChoice = AUTO_CHOICE }: Props) {
  const id = useId();
  const [seed, setSeed] = useState(() => firstSeed ?? 1 + Math.floor(Math.random() * SEED_MAX));
  const [challenges, setChallenges] = useState(Math.min(MAX_CHALLENGES, firstChallenges));
  const [presetId, setPresetId] = useState(MARGIN_PRESETS[0]?.id ?? "campaign");
  const [tune, setTune] = useState(true);
  const [choice, setChoice] = useState<CastChoice>(firstChoice);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const run = useRef<WholeLevelRun | null>(null);
  useEffect(() => () => run.current?.cancel(), []);
  const busy = progress !== null;
  const preset = MARGIN_PRESETS.find((p) => p.id === presetId) ?? (MARGIN_PRESETS[0] as MarginPreset);

  const make = async (): Promise<void> => {
    setMessage(null);
    setProgress("Starting…");
    const ruleset = currentRuleset();
    const bosses = bossesFor(ruleset, cast, choice, seed);
    const backdrop = backdropFor(cast, choice, seed);
    const astronauts = astronautsFor(ruleset, campaignCard(levelId).classes, choice, seed);
    const current = makeWholeLevel({ levelId, name, seed, ownsCampaign, challenges, preset, tune, bosses, backdrop, classes: astronauts.classes }, setProgress, workers);
    run.current = current;
    try {
      const made = await current.done;
      if (!again) setProgress("Saving the new map…");
      const named = cast.backgrounds.find((b) => b.id === backdrop)?.name;
      const notes = [...made.notes, ...(ownsCampaign ? astronauts.notes : [])];
      await onMade(made.level, named === undefined ? notes : [...notes, `Backdrop: ${named}.`]);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      const none = again ? "the map is as it was" : "no map was made";
      setMessage(text === "cancelled" ? `Stopped: ${none}.` : `The map could not be made: ${text}`);
    } finally {
      run.current = null;
      setProgress(null);
    }
  };

  return (
    <fieldset className="level-maker">
      <legend>{again ? "Make it all again" : "Make it all for me"}</legend>
      {again ? (
        <p className="hint">
          A new map with its 50 waves and challenges made for it, all from one number, in place of this one&apos;s. The name stays, and so do its
          bosses, astronauts and backdrop unless you change them below. It is not saved until you save; Ctrl+Z puts back what you had.
        </p>
      ) : (
        <p className="hint">
          A map, its 50 waves and its challenges, all from one number: the same number makes the same map. Everything is a sensible default; change
          anything afterwards in the editor.
        </p>
      )}
      <label htmlFor={`${id}-challenges`}>Challenges</label>
      <select id={`${id}-challenges`} value={challenges} disabled={busy} onChange={(e) => setChallenges(Number(e.target.value))}>
        {Array.from({ length: MAX_CHALLENGES + 1 }, (_, n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-preset`}>Difficulty</label>
      <select id={`${id}-preset`} value={presetId} disabled={busy} onChange={(e) => setPresetId(e.target.value)}>
        {MARGIN_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
      <label className="check">
        <input type="checkbox" checked={tune} disabled={busy} onChange={(e) => setTune(e.target.checked)} /> Tune the waves with the test player (about half a
        minute)
      </label>
      <CastPicker
        cast={cast}
        choice={choice}
        disabled={busy}
        onChange={setChoice}
        astronauts={ownsCampaign}
        hint="Any boss can go on any boss wave. Left as they are, each boss wave gets one of your bosses made for it (or its usual boss), each astronaut one of yours that plays like it, and the map one of your backgrounds, picked by the level number."
      />
      <label htmlFor={`${id}-seed`}>Level number</label>
      <input
        id={`${id}-seed`}
        type="number"
        min={1}
        max={SEED_MAX}
        value={seed}
        disabled={busy}
        onChange={(e) => setSeed(Math.max(1, Math.min(SEED_MAX, Math.round(Number(e.target.value)) || 1)))}
      />
      <p className="row">
        <button type="button" className="primary" disabled={!ready || busy} onClick={() => void make()}>
          {again ? "Make it all again" : "Make the map"}
        </button>
        {busy && (
          <button type="button" onClick={() => run.current?.cancel()}>
            Stop
          </button>
        )}
      </p>
      {!ready && !busy && !again && <p className="muted">Give the map a name (and a free ID) first.</p>}
      {progress !== null && (
        <p role="status">
          <Loading>{progress}</Loading>
        </p>
      )}
      {message !== null && <p role="alert">{message}</p>}
    </fieldset>
  );
}

/** Bosses and backdrop (AB5): every boss wave offers every boss, built-in and published made ones (owner 2026-12-07;
 *  until then only the wave's own built-in boss and made bosses tried in that wave). "One of mine, picked for me"
 *  still picks only among bosses made for that wave. The Test tab's boss trial says if a boss is too strong where it
 *  is put. */
export function CastPicker({
  cast,
  choice,
  disabled,
  onChange,
  hint,
  backdrop = true,
  astronauts = false,
}: {
  readonly cast: Cast;
  readonly choice: CastChoice;
  readonly disabled: boolean;
  readonly onChange: (c: CastChoice) => void;
  readonly hint: string;
  readonly backdrop?: boolean;
  /** Offer the astronaut slots (Make it all for me and again, AS4). */
  readonly astronauts?: boolean;
}) {
  const ruleset = currentRuleset();
  const builtIn = builtInBosses(ruleset);
  const madeLive = cast.madeBosses.filter((b) => Object.hasOwn(ruleset.bosses, b.bossId));
  const anyBoss = builtIn.length > 0 || madeLive.length > 0;
  const anyBackdrop = backdrop && cast.backgrounds.length > 0;
  const mineAstronauts = astronauts ? madeAstronauts(ruleset) : [];
  if (!anyBoss && !anyBackdrop && mineAstronauts.length === 0) return null;
  const setAstronaut = (slot: AstronautSlot, value: string) => onChange({ ...choice, astronauts: { ...choice.astronauts, [slot]: value } });
  const setBoss = (wave: BossWave, value: string) => onChange({ ...choice, bosses: { ...choice.bosses, [wave]: value } });
  return (
    <details className="cast-picker">
      <summary>{backdrop ? (mineAstronauts.length > 0 ? "Bosses, astronauts and backdrop" : "Bosses and backdrop") : "Bosses"}</summary>
      <p className="hint">{hint}</p>
      {anyBoss &&
        BOSS_WAVES.map((wave, i) => {
          const mine = madeBossesFor(ruleset, cast, wave);
          const usualId = builtIn[Math.min(i, builtIn.length - 1)] ?? "";
          const fallback = ruleset.bosses[usualId]?.name ?? "the built-in boss";
          const value = choice.bosses[wave] ?? AUTO;
          return (
            <label key={wave}>
              Wave {wave}{" "}
              <select value={mine.length === 0 && value === AUTO ? BUILT_IN : value} disabled={disabled} onChange={(e) => setBoss(wave, e.target.value)}>
                {mine.length > 0 && <option value={AUTO}>One of mine, picked for me</option>}
                <option value={BUILT_IN}>{fallback} (usual for wave {wave})</option>
                <optgroup label="Built-in bosses">
                  {builtIn
                    .filter((id) => id !== usualId)
                    .map((id) => (
                      <option key={id} value={id}>
                        {ruleset.bosses[id]?.name ?? id}
                      </option>
                    ))}
                </optgroup>
                {madeLive.length > 0 && (
                  <optgroup label="Yours">
                    {madeLive.map((b) => (
                      <option key={b.bossId} value={b.bossId}>
                        {b.name} (yours{b.wave === wave ? "" : `, made for wave ${b.wave}`})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
          );
        })}
      {mineAstronauts.length > 0 &&
        ASTRONAUT_SLOTS.map((slot) => {
          const twins = madeAstronautsFor(ruleset, slot);
          const value = choice.astronauts?.[slot] ?? AUTO;
          const builtInName = ruleset.classes[slot]?.name ?? slot;
          return (
            <label key={slot}>
              In place of {builtInName}{" "}
              <select value={twins.length === 0 && value === AUTO ? BUILT_IN : value} disabled={disabled} onChange={(e) => setAstronaut(slot, e.target.value)}>
                {twins.length > 0 && <option value={AUTO}>One of mine like {builtInName}, picked for me</option>}
                <option value={BUILT_IN}>{builtInName}</option>
                {mineAstronauts.map((id) => (
                  <option key={id} value={id}>
                    {ruleset.classes[id]?.name ?? id} (yours)
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      {anyBackdrop && (
        <label>
          Backdrop{" "}
          <select value={choice.backdrop} disabled={disabled} onChange={(e) => onChange({ ...choice, backdrop: e.target.value })}>
            <option value={AUTO}>One of mine, picked for me</option>
            <option value={BUILT_IN}>Moonbeam ground</option>
            {cast.backgrounds.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </details>
  );
}
