// Aliens → Astronauts (Stage AS, AS3; ADR-0059): make an astronaut entirely in the portal.
//
// 1. Make one: a name (its first letter is its shop key), an ID, a role, and one of the six to start from: a copy of
//    its shape (what it does), its three levels, when it joins and how many may stand on the map.
// 2. Shape it: each level's cost and stats, inside the bounds read from the live game's six. Each level is said in
//    words, with its value for its price against the best of the six at that level: no level may be better value.
//    The test players buy it where their plan has its twin (the one of the six it plays like), so a level's balance
//    checks include it (AS2); it uses its twin's sounds.
// 3. Draw it: level 1 with the Astronaut picture kind, levels 2 and 3 redrawn from the level before with a change note.
//    Each drawing becomes the idle loop and the action (the shared animator, AS1), saved as 8 approved Astronaut
//    pictures; level 1's drawing also makes the shop card and the locked card.
// 4. Publish (three hand ticks, R76): the publisher checks the bounds again and writes a new ruleset and asset
//    manifest. Levels offer it from AS4.
import { LIMITS, libraryPictureUrl } from "@scd/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ApiError,
  describeError,
  type AdminApi,
  type AstronautAttack,
  type AstronautFields,
  type AstronautList,
  type AstronautTicks,
  type GameAstronaut,
  type MadeAstronaut,
  type MakerBounds,
} from "../../api";
import { ConfirmDialog } from "../../ConfirmDialog";
import { jobFailureMessage, pollDelay, tidyText } from "../../pictures/messages";
import { blobToBase64 } from "../../pictures/normalise";
import { TextFreeTick } from "../../pictures/TextFreeTick";
import { hrefOf } from "../../routes";
import { refusalText } from "../publish/PublishTab";
import { NumberPick, Tick, WalkPreview, withRetry } from "../aliens/AliensPage";
import { browserWalkTools, WalkError, type WalkTools } from "../aliens/walk";
import { makeCards, makeLevelArt, motionText, type Cards, type LevelArt } from "./art";
import {
  A,
  ASTRONAUT_ID,
  ATTACK_WORDS,
  ATTACKS,
  astronautProblems,
  cleanFields,
  copyOf,
  describeLevel,
  levelsDrawn,
  problemText,
  SHAPE_STATS,
  STAT_LABEL,
  stepOf,
  twinName,
  twinOfFields,
  valueWords,
  withStat,
} from "./astronautForm";
import "../levels.css";
import { Loading, Spinner } from "@scd/shared/spinner";

const PUBLISH_POLL_MS = 4000;
const FRAMES = A.idleFrames + A.actionFrames;
const NO_TICKS: AstronautTicks = { friendly: false, levelsLookRight: false, statsFitTheLook: false };
const TICK_LABEL: Record<keyof AstronautTicks, string> = {
  friendly: "Friendly and cheerful, for ages 5 to 7: a gadget, never a weapon",
  levelsLookRight: "Each level looks like the same astronaut, a little grander, and its card looks right",
  statsFitTheLook: "What it does suits how it looks and its name",
};

const slugOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/gu, "").slice(0, 24);

/** True while the publisher is working on the astronaut ("Publishing…"). */
export function publishingNow(a: MadeAstronaut): boolean {
  const state = a.publish?.state;
  return a.status !== "PUBLISHED" && (state === "QUEUED" || state === "RUNNING");
}

export function statusText(a: MadeAstronaut): string {
  const state = a.publish?.state;
  if (a.status === "PUBLISHED") return `In the game (rules ${a.rulesetVersion ?? ""})`;
  if (state === "QUEUED" || state === "RUNNING") return "Publishing…";
  if (state === "REFUSED") {
    const code = a.publish?.details?.code ?? a.publish?.code ?? "UNKNOWN";
    return `Not published: ${astronautRefusalText(code, a.publish?.details?.message ?? "")}`;
  }
  return levelsDrawn(a.art) === A.levels && a.cards.length === 2 ? "Draft, ready to publish" : "Draft: needs a drawing for every level";
}

function astronautRefusalText(code: string, message: string): string {
  switch (code) {
    case "INVALID_ASTRONAUT":
      return "its fields or drawings are not finished, or a level is outside the bounds of the live game's six.";
    case "PICTURES":
      return "a frame or card is not an approved Astronaut picture.";
    case "ASTRONAUT_EXISTS":
      return "the game already has an astronaut with this ID.";
    case "LIVE_MOVED":
      return "the live game changed meanwhile. Publish again.";
    default:
      return refusalText({ code, message });
  }
}

function errorText(error: unknown): string {
  if (error instanceof ApiError && error.code === "PUBLISH_REFUSED") {
    const code = error.info["code"];
    const message = error.info["message"];
    return astronautRefusalText(typeof code === "string" ? code : "UNKNOWN", typeof message === "string" ? message : "");
  }
  return describeError(error);
}

type Api = Pick<
  AdminApi,
  "listAstronauts" | "createAstronaut" | "updateAstronaut" | "deleteAstronaut" | "publishAstronaut" | "startPictureJob" | "getPictureJob" | "createPicture" | "getPicture"
>;

type Props = {
  readonly api: Api;
  readonly walkTools?: WalkTools;
  readonly delay?: (elapsedMs: number) => number;
  readonly newJobId?: () => string;
  readonly preview?: (png: Blob) => string;
};

const randomJobId = (): string => crypto.randomUUID();
const blobUrl = (png: Blob): string => URL.createObjectURL(png);

export function AstronautsPage({ api, walkTools = browserWalkTools, delay = pollDelay, newJobId = randomJobId, preview = blobUrl }: Props) {
  const [list, setList] = useState<AstronautList | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [from, setFrom] = useState("nova");
  const [idTyped, setIdTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.listAstronauts().then(setList, (error: unknown) => setMessage(describeError(error)));
  }, [api]);
  useEffect(load, [load]);

  const publishing = list?.astronauts.some((a) => a.publish?.state === "QUEUED" || a.publish?.state === "RUNNING") ?? false;
  useEffect(() => {
    if (!publishing) return;
    const timer = window.setInterval(load, PUBLISH_POLL_MS);
    return () => window.clearInterval(timer);
  }, [publishing, load]);

  const astronautId = idTyped ?? slugOf(name);
  const taken = list !== null && (list.game.some((c) => c.classId === astronautId) || list.astronauts.some((a) => a.astronautId === astronautId));
  const models = list?.game.filter((c) => c.builtIn) ?? [];
  const model = models.find((c) => c.classId === from) ?? models[0];
  const start = model === undefined ? null : copyOf(model, name.trim(), role.trim());
  const nameProblems = start === null || list === null ? [] : astronautProblems(start, list.bounds).filter((p) => p.field === "name" || p.field === "role");
  const ok = start !== null && name.trim() !== "" && role.trim() !== "" && nameProblems.length === 0 && ASTRONAUT_ID.test(astronautId) && !taken;
  const current = list?.astronauts.find((a) => a.astronautId === editing) ?? null;

  async function create() {
    if (start === null) return;
    setBusy(true);
    setMessage(null);
    try {
      const { astronaut } = await api.createAstronaut({ ...start, astronautId });
      setMessage(`${astronaut.name} made. Shape its levels, then draw it.`);
      setEditing(astronaut.astronautId);
      setName("");
      setRole("");
      setIdTyped(null);
      load();
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="aliens-page" aria-labelledby="astronauts-heading">
      <p>
        <a href={hrefOf({ page: "aliens" })}>Aliens</a> · <a href={hrefOf({ page: "bosses" })}>Bosses</a>
      </p>
      <h2 id="astronauts-heading">Astronauts</h2>
      <p className="muted">
        A made astronaut does one of the five things the six do, with three levels. Its numbers stay inside the six&apos;s, and no level may be better value for
        its price than the best of the six at that level. The test players buy it in place of the one of the six it plays like.
      </p>
      {message !== null && (
        <p role="status" className="notice">
          {message}
        </p>
      )}
      {list === null ? (
        <p>
          <Loading>Loading…</Loading>
        </p>
      ) : (
        <>
          <table className="versions-table">
            <caption>In the game now (rules {list.rulesetVersion})</caption>
            <thead>
              <tr>
                <th scope="col">Astronaut</th>
                <th scope="col">What it does</th>
                <th scope="col">Joins after wave</th>
              </tr>
            </thead>
            <tbody>
              {list.game.map((c) => (
                <tr key={c.classId}>
                  <th scope="row">
                    {c.name} <span className="muted">({c.classId}{c.made ? ", made here" : ""})</span>
                  </th>
                  <td>{ATTACK_WORDS[c.attack]}</td>
                  <td>{c.unlockAfterWave}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>Made here</h3>
          <p className="muted">A published astronaut is in no level until a level offers it (the next stage, AS4, adds that to the Waves tab).</p>
          {list.astronauts.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            <ul className="made-aliens">
              {list.astronauts.map((a) => (
                <li key={a.astronautId}>
                  {a.cards[0] !== undefined && <img src={libraryPictureUrl(a.cards[0]) ?? ""} alt="" width={40} height={40} />} <strong>{a.name}</strong>{" "}
                  <span className="muted">({a.astronautId}, {a.role})</span> {publishingNow(a) && <Spinner gap />}
                  {statusText(a)}{" "}
                  {a.astronautId !== editing && (
                    <button type="button" onClick={() => setEditing(a.astronautId)}>
                      {a.status === "PUBLISHED" ? "Look" : "Open"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {current !== null && (
            <AstronautEditor
              key={`${current.astronautId}:${current.updatedAt ?? ""}:${current.publish?.state ?? ""}`}
              api={api}
              astronaut={current}
              bounds={list.bounds}
              models={models}
              walkTools={walkTools}
              delay={delay}
              newJobId={newJobId}
              preview={preview}
              onChanged={(text) => {
                if (text !== null) setMessage(text);
                load();
              }}
              onDeleted={() => {
                setEditing(null);
                setMessage("Draft deleted.");
                load();
              }}
              onClose={() => setEditing(null)}
            />
          )}

          <form
            className="level-new"
            aria-labelledby="astronaut-new-heading"
            onSubmit={(event) => {
              event.preventDefault();
              if (ok && !busy) void create();
            }}
          >
            <h3 id="astronaut-new-heading">Make an astronaut</h3>
            <p className="row">
              <label>
                Name <input value={name} maxLength={A.nameMaxLength} onChange={(e) => setName(e.target.value)} required />
              </label>
              <label>
                ID{" "}
                <input
                  value={astronautId}
                  maxLength={24}
                  onChange={(e) => setIdTyped(e.target.value)}
                  aria-invalid={astronautId !== "" && (!ASTRONAUT_ID.test(astronautId) || taken)}
                />
              </label>
              <label>
                Role <input value={role} maxLength={A.roleMaxLength} onChange={(e) => setRole(e.target.value)} placeholder="Bubble Engineer" required />
              </label>
              <label>
                Start as a copy of{" "}
                <select value={model?.classId ?? ""} onChange={(e) => setFrom(e.target.value)}>
                  {models.map((c) => (
                    <option key={c.classId} value={c.classId}>
                      {c.name}: {ATTACK_WORDS[c.attack].toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
            </p>
            {taken && <p className="error">The game already has an astronaut with this ID.</p>}
            {start !== null &&
              nameProblems.map((p) => (
                <p key={p.field} className="error">
                  {problemText(p, start, list.bounds)}
                </p>
              ))}
            <button type="submit" disabled={!ok || busy}>
              {busy && <Spinner gap />}
              Make astronaut
            </button>
          </form>
        </>
      )}
    </section>
  );
}

type Made = { readonly jobId: string; readonly level: number; readonly art: LevelArt; readonly cards: Cards | null; readonly idle: readonly string[]; readonly action: readonly string[]; readonly cardUrls: readonly string[] };

function LevelEditor({ fields, n, bounds, onChange }: { readonly fields: AstronautFields; readonly n: number; readonly bounds: MakerBounds; readonly onChange: (f: AstronautFields) => void }) {
  const shape = bounds.shapes[fields.attack];
  const level = fields.levels[n];
  if (shape === undefined || level === undefined) return null;
  const cost = bounds.cost[n] ?? [0, 0];
  return (
    <fieldset className="boss-phase">
      <legend>Level {n + 1}</legend>
      <p className="row">
        <NumberPick label={STAT_LABEL["cost"]!} value={level["cost"] ?? 0} min={cost[0]} max={cost[1]} step={stepOf(fields.attack, "cost")} onChange={(v) => onChange(withStat(fields, n, "cost", v))} />
        {SHAPE_STATS[fields.attack].map((stat) => {
          const range = shape.stats[stat] ?? [0, 0];
          const top = stat === "repairOnWaveClear" ? Math.min(range[1], shape.repair[n] ?? 0) : range[1];
          return (
            <NumberPick key={stat} label={STAT_LABEL[stat] ?? stat} value={level[stat] ?? 0} min={range[0]} max={top} step={stepOf(fields.attack, stat)} onChange={(v) => onChange(withStat(fields, n, stat, v))} />
          );
        })}
      </p>
      <p>{describeLevel(fields, n)}</p>
      <p className="muted">{valueWords(fields, bounds, n)}</p>
    </fieldset>
  );
}

function AstronautEditor({
  api,
  astronaut,
  bounds,
  models,
  walkTools,
  delay,
  newJobId,
  preview,
  onChanged,
  onDeleted,
  onClose,
}: {
  readonly api: Api;
  readonly astronaut: MadeAstronaut;
  readonly bounds: MakerBounds;
  readonly models: readonly GameAstronaut[];
  readonly walkTools: WalkTools;
  readonly delay: (elapsedMs: number) => number;
  readonly newJobId: () => string;
  readonly preview: (png: Blob) => string;
  readonly onChanged: (message: string | null) => void;
  readonly onDeleted: () => void;
  readonly onClose: () => void;
}) {
  const fixed = astronaut.status === "PUBLISHED" || astronaut.publish?.state === "QUEUED" || astronaut.publish?.state === "RUNNING";
  const saved: AstronautFields = {
    name: astronaut.name,
    role: astronaut.role,
    attack: astronaut.attack,
    unlockAfterWave: astronaut.unlockAfterWave,
    deployCap: astronaut.deployCap,
    levels: astronaut.levels,
  };
  const [fields, setFields] = useState<AstronautFields>(saved);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The request in flight, for the spinner on its button ("delete" runs after its dialog has closed).
  const [doing, setDoing] = useState<"save" | "art" | "publish" | "delete" | null>(null);
  const [starting, setStarting] = useState<number | null>(null); // the level whose drawing job is being started
  const [deleting, setDeleting] = useState(false);
  const [ticks, setTicks] = useState<AstronautTicks>(NO_TICKS);
  // Drawing: one level at a time.
  const [drawing, setDrawing] = useState<number | null>(null);
  const [words, setWords] = useState<string[]>(() => Array.from({ length: A.levels }, () => ""));
  const [jobId, setJobId] = useState<string | null>(null);
  const [step, setStep] = useState("");
  const [made, setMade] = useState<Made | null>(null);
  const [checks, setChecks] = useState({ textFree: false, friendly: false, edges: false });
  const jobs = useRef<Map<number, string>>(new Map()); // this visit's drawing job per level (a redraw starts from it)
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const shape = bounds.shapes[fields.attack];
  const problems = astronautProblems(fields, bounds);
  const changed = JSON.stringify(cleanFields(fields)) !== JSON.stringify(cleanFields(saved));
  const twin = twinName(twinOfFields(fields));
  const art = Array.from({ length: A.levels }, (_, n) => astronaut.art[n] ?? []);

  async function run(name: "save" | "art" | "publish", action: () => Promise<string | null>) {
    setBusy(true);
    setDoing(name);
    setError(null);
    try {
      onChanged(await action());
    } catch (e) {
      if (alive.current) setError(e instanceof WalkError ? e.message : errorText(e));
    } finally {
      if (alive.current) {
        setBusy(false);
        setDoing(null);
      }
    }
  }

  function setAttack(attack: AstronautAttack) {
    const model = models.find((c) => c.attack === attack);
    if (model !== undefined) setFields({ ...copyOf(model, fields.name, fields.role) });
  }

  // Follow a drawing until it is ready, then make the level's frames (and, for level 1, the cards) from it.
  useEffect(() => {
    if (jobId === null || drawing === null) return;
    let stop = false;
    const started = Date.now();
    const level = drawing;
    const finish = (text: string | null) => {
      if (text !== null) setError(text);
      setJobId(null);
    };
    void (async () => {
      for (;;) {
        await new Promise((resolve) => window.setTimeout(resolve, delay(Date.now() - started)));
        if (stop) return;
        try {
          const job = await api.getPictureJob(jobId);
          if (stop) return;
          if (job.state === "FAILED") return finish(jobFailureMessage(job.error));
          if (job.state !== "READY") {
            setStep(job.state === "QUEUED" ? "Waiting to start" : job.phase === "drawing" ? "Drawing…" : "Thinking…");
            continue;
          }
          setStep("Making the frames…");
          const levelArt = await makeLevelArt(job.svg, walkTools);
          const cards = level === 0 ? await makeCards(job.svg, walkTools) : null;
          if (stop) return;
          jobs.current.set(level, jobId);
          setMade({
            jobId,
            level,
            art: levelArt,
            cards,
            idle: levelArt.idle.map(preview),
            action: levelArt.action.map(preview),
            cardUrls: cards === null ? [] : [preview(cards.card), preview(cards.locked)],
          });
          return finish(null);
        } catch (e) {
          if (!stop) finish(e instanceof WalkError ? e.message : errorText(e));
          return;
        }
      }
    })();
    return () => {
      stop = true;
    };
  }, [jobId, drawing, api, delay, walkTools, preview]);

  /** The drawing job level `n` was drawn from: this visit's, or the one its saved first frame came from. */
  async function jobOf(n: number): Promise<string | null> {
    const known = jobs.current.get(n);
    if (known !== undefined) return known;
    const first = astronaut.art[n]?.[0];
    if (first === undefined) return null;
    const detail = await api.getPicture(first);
    return detail.picture.jobId ?? null;
  }

  async function draw(n: number) {
    setError(null);
    setMade(null);
    setChecks({ textFree: false, friendly: false, edges: false });
    const id = newJobId();
    setStarting(n);
    try {
      const text = tidyText(words[n] ?? "");
      if (n === 0) {
        await api.startPictureJob({ jobId: id, description: text, kind: "astronaut" });
      } else {
        const previous = await jobOf(n - 1);
        if (previous === null) throw new WalkError(`Draw level ${n} first: level ${n + 1} is redrawn from it.`);
        await api.startPictureJob({ jobId: id, description: `${fields.name.trim()}, level ${n + 1}`, kind: "astronaut", previousJobId: previous, change: text });
      }
      setStep("Waiting to start");
      setDrawing(n);
      setJobId(id);
    } catch (e) {
      setError(e instanceof WalkError ? e.message : errorText(e));
    } finally {
      if (alive.current) setStarting(null);
    }
  }

  async function useArt(m: Made): Promise<string> {
    const ids: string[] = [];
    const frames = [...m.art.idle, ...m.art.action];
    const who = fields.name.trim();
    for (const [i, frame] of frames.entries()) {
      const motion = i < A.idleFrames ? `idle ${i + 1}` : `action ${i - A.idleFrames + 1}`;
      const name = `${who} level ${m.level + 1} ${motion}`.slice(0, LIMITS.picture.nameMaxLength);
      const pngBase64 = await blobToBase64(frame);
      const body =
        i === 0
          ? { name, source: "GENERATED" as const, jobId: m.jobId, pngBase64, approve: true, textFree: true }
          : { name, source: "UPLOAD" as const, kind: "astronaut" as const, pngBase64, approve: true, textFree: true };
      ids.push((await withRetry(() => api.createPicture(body))).picture.id);
    }
    let cards = astronaut.cards;
    if (m.cards !== null) {
      cards = [];
      for (const [label, png] of [["card", m.cards.card], ["locked card", m.cards.locked]] as const) {
        const name = `${who} ${label}`.slice(0, LIMITS.picture.nameMaxLength);
        const body = { name, source: "UPLOAD" as const, kind: "astronaut" as const, pngBase64: await blobToBase64(png), approve: true, textFree: true };
        cards.push((await withRetry(() => api.createPicture(body))).picture.id);
      }
    }
    await api.updateAstronaut(astronaut.astronautId, { ...cleanFields(saved), art: art.map((f, n) => (n === m.level ? ids : f)), cards });
    setMade(null);
    return m.cards === null ? `Level ${m.level + 1}'s look is saved.` : "Level 1's look and the shop cards are saved.";
  }

  const allChecks = checks.textFree && checks.friendly && checks.edges;
  const allTicks = ticks.friendly && ticks.levelsLookRight && ticks.statsFitTheLook;
  const drawn = levelsDrawn(astronaut.art) === A.levels && astronaut.cards.length === 2;
  const refused = astronaut.publish?.state === "REFUSED" ? (astronaut.publish.details?.details?.problems ?? []) : [];

  return (
    <section className="alien-editor" aria-labelledby={`astronaut-${astronaut.astronautId}`}>
      <h3 id={`astronaut-${astronaut.astronautId}`}>
        {astronaut.name} <span className="muted">({astronaut.astronautId})</span>
      </h3>
      <p role="status">
        {publishingNow(astronaut) && <Spinner gap />}
        {statusText(astronaut)}
      </p>
      {error !== null && <p className="error">{error}</p>}
      {refused.map((p) => (
        <p key={`${p.field}:${p.rule}`} className="error">
          {problemText({ field: p.field, rule: p.rule }, saved, bounds)}
        </p>
      ))}

      <fieldset disabled={fixed || busy}>
        <legend>The astronaut</legend>
        <p className="row">
          <label>
            Name <input value={fields.name} maxLength={A.nameMaxLength} onChange={(e) => setFields({ ...fields, name: e.target.value })} />
          </label>
          <label>
            Role <input value={fields.role} maxLength={A.roleMaxLength} onChange={(e) => setFields({ ...fields, role: e.target.value })} />
          </label>
          <label>
            What it does{" "}
            <select value={fields.attack} onChange={(e) => setAttack(e.target.value as AstronautAttack)}>
              {ATTACKS.filter((k) => bounds.shapes[k] !== undefined).map((k) => (
                <option key={k} value={k}>
                  {ATTACK_WORDS[k]}
                </option>
              ))}
            </select>
          </label>
        </p>
        {shape !== undefined && (
          <p className="row">
            <NumberPick label="Joins after wave" value={fields.unlockAfterWave} min={shape.unlock[0]} max={shape.unlock[1]} onChange={(v) => setFields({ ...fields, unlockAfterWave: v })} />
            {fields.deployCap !== null && (
              <NumberPick label="At most on the map" value={fields.deployCap} min={1} max={shape.deployCap.max} onChange={(v) => setFields({ ...fields, deployCap: v })} />
            )}
            {shape.deployCap.none && (
              <label>
                <input type="checkbox" checked={fields.deployCap === null} onChange={(e) => setFields({ ...fields, deployCap: e.target.checked ? null : Math.max(1, shape.deployCap.max) })} /> No limit on the map
              </label>
            )}
          </p>
        )}
        {fields.levels.map((_, n) => (
          <LevelEditor key={n} fields={fields} n={n} bounds={bounds} onChange={setFields} />
        ))}
        <p className="muted">
          It plays like {twin} for the test players, and uses {twin}&apos;s sounds.
        </p>
        {problems.map((p) => (
          <p key={`${p.field}:${p.rule}`} className="error">
            {problemText(p, fields, bounds)}
          </p>
        ))}
        {!fixed && (
          <p className="row">
            <button
              type="button"
              disabled={!changed || problems.length > 0}
              onClick={() => void run("save", async () => (await api.updateAstronaut(astronaut.astronautId, { ...cleanFields(fields), art, cards: astronaut.cards }), "Saved."))}
            >
              {doing === "save" && <Spinner gap />}
              Save
            </button>
          </p>
        )}
      </fieldset>

      <h4>Looks</h4>
      {art.map((frames, n) => {
        const urls = frames.map((id) => libraryPictureUrl(id) ?? "");
        const cardUrls = n === 0 ? astronaut.cards.map((id) => libraryPictureUrl(id) ?? "") : [];
        return (
          <div key={n} className="boss-walk">
            <h5>Level {n + 1}</h5>
            {urls.length === FRAMES ? (
              <div className="row">
                <WalkPreview urls={urls.slice(0, A.idleFrames)} label={`${astronaut.name}, level ${n + 1}, waiting`} />
                <WalkPreview urls={urls.slice(A.idleFrames)} label={`${astronaut.name}, level ${n + 1}, in action`} />
                {cardUrls.map((url, i) => (
                  <img key={url} src={url} alt={i === 0 ? `${astronaut.name}'s card` : `${astronaut.name}'s locked card`} width={96} height={96} />
                ))}
              </div>
            ) : (
              <p className="muted">Not drawn yet.</p>
            )}
            {!fixed && (
              <div className="alien-draw">
                <label>
                  {n === 0 ? "Describe the astronaut to draw" : `What changes from level ${n}`}{" "}
                  <textarea
                    value={words[n] ?? ""}
                    rows={2}
                    maxLength={LIMITS.picture.descriptionMaxLength}
                    onChange={(e) => setWords(words.map((w, j) => (j === n ? e.target.value : w)))}
                    placeholder={n === 0 ? "a cheerful astronaut in a green suit holding a bubble wand" : "a shinier helmet and a bigger wand with a glowing tip"}
                  />
                </label>
                <button
                  type="button"
                  disabled={jobId !== null || busy || changed || tidyText(words[n] ?? "").length < (n === 0 ? LIMITS.picture.descriptionMinLength : 1)}
                  onClick={() => void draw(n)}
                >
                  {starting === n && <Spinner gap />}
                  {urls.length > 0 ? "Draw it again" : n === 0 ? "Draw it" : `Redraw from level ${n}`}
                </button>
                {changed && <span className="muted"> Save first.</span>}
                {jobId !== null && drawing === n && (
                  <p role="status">
                    <Spinner gap />
                    {step}
                  </p>
                )}
                {made !== null && made.level === n && (
                  <div className="alien-made">
                    <div className="row">
                      <WalkPreview urls={made.idle} label="Waiting" />
                      <WalkPreview urls={made.action} label="In action" />
                      {made.cardUrls.map((url, i) => (
                        <img key={i} src={url} alt={i === 0 ? "The new card" : "The new locked card"} width={96} height={96} />
                      ))}
                    </div>
                    <p className="muted">
                      {motionText(made.art.parts)}
                      {made.art.fit < 1 ? ` Shrunk to ${Math.round(made.art.fit * 100)}% so every frame fits.` : ""}
                    </p>
                    <TextFreeTick checked={checks.textFree} onChange={(v) => setChecks({ ...checks, textFree: v })} />
                    <Tick checked={checks.friendly} onChange={(v) => setChecks({ ...checks, friendly: v })} label="Friendly and cheerful: a gadget, never a gun or a sword" />
                    <Tick checked={checks.edges} onChange={(v) => setChecks({ ...checks, edges: v })} label="Nothing is cut off at the edges in any frame" />
                    <button type="button" className="primary" disabled={!allChecks || busy} onClick={() => void run("art", () => useArt(made))}>
                      {doing === "art" && <Spinner gap />}
                      Use this look for level {n + 1}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {astronaut.status === "DRAFT" && !fixed && drawn && (
        <fieldset disabled={busy}>
          <legend>Publish</legend>
          <p className="muted">The publisher checks the bounds again, then adds it to the game&apos;s rules. Levels offer it from AS4.</p>
          {(Object.keys(TICK_LABEL) as (keyof AstronautTicks)[]).map((k) => (
            <Tick key={k} checked={ticks[k]} onChange={(v) => setTicks({ ...ticks, [k]: v })} label={TICK_LABEL[k]} />
          ))}
          <button
            type="button"
            className="primary"
            disabled={!allTicks || changed || problems.length > 0}
            onClick={() => void run("publish", async () => (await api.publishAstronaut(astronaut.astronautId, ticks), "Publishing. This takes a few seconds."))}
          >
            {doing === "publish" && <Spinner gap />}
            Publish
          </button>
          {changed && <span className="muted"> Save first.</span>}
        </fieldset>
      )}

      <p className="row">
        {astronaut.status === "DRAFT" && !fixed && (
          <button type="button" disabled={busy} onClick={() => setDeleting(true)}>
            {doing === "delete" && <Spinner gap />}
            Delete draft
          </button>
        )}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </p>
      {deleting && (
        <ConfirmDialog labelledBy="astronaut-delete" onCancel={() => setDeleting(false)}>
          {(cancelRef) => (
            <>
              <h3 id="astronaut-delete">Delete {astronaut.name}?</h3>
              <p>The draft goes; its pictures stay in the library.</p>
              <div className="dialog-buttons">
                <button type="button" ref={cancelRef} onClick={() => setDeleting(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    setDeleting(false);
                    setDoing("delete");
                    void api.deleteAstronaut(astronaut.astronautId).then(
                      () => {
                        if (alive.current) setDoing(null);
                        onDeleted();
                      },
                      (e: unknown) => {
                        if (!alive.current) return;
                        setDoing(null);
                        setError(errorText(e));
                      },
                    );
                  }}
                >
                  Delete
                </button>
              </div>
            </>
          )}
        </ConfirmDialog>
      )}
    </section>
  );
}
