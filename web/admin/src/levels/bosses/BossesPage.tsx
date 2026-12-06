// Aliens → Bosses (Stage AB, AB4; ADR-0057): make a boss from the effects the five bosses use (C7).
//
// 1. Make a boss: a name, an ID and the boss wave it is for (10 to 50). It starts with two phases.
// 2. Shape it: health, speed, leak and bounty; 2 to 4 phases, each from a lower health, with its speed, armour, and
//    what happens as it begins (its own bubbles, a bubble gift to nearby aliens, aliens released); aliens released on
//    defeat. Each phase is said in words. Check plays the boss trial here (game-core, in a Web Worker): the competent
//    test player meets it in its boss wave with every class and with each class removed.
// 3. Draw it: phase 1 with the Boss picture kind, each later phase redrawn from the phase before with a change note,
//    so every phase change reads from the boss's shape (C7). Each drawing becomes a walk (the shared animator), saved as
//    six approved Boss pictures.
// 4. Publish (three hand ticks, R70): the publisher plays the trial again and refuses a boss that is too strong, with
//    the result; otherwise it writes a new ruleset and asset manifest. Waves can use the boss from AB5.
import { LIMITS, libraryPictureUrl } from "@scd/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, describeError, type AdminApi, type BossFields, type BossList, type BossPhase, type BossRelease, type BossTicks, type BossTrial, type BossTrialVariant, type MadeBoss } from "../../api";
import { ConfirmDialog } from "../../ConfirmDialog";
import { jobFailureMessage, pollDelay, tidyText } from "../../pictures/messages";
import { blobToBase64 } from "../../pictures/normalise";
import { TextFreeTick } from "../../pictures/TextFreeTick";
import { hrefOf } from "../../routes";
import { currentRulesetRaw } from "../levelFile";
import { refusalText } from "../publish/PublishTab";
import { NumberPick, Tick, WalkPreview, withRetry, type MadeWalk } from "../aliens/AliensPage";
import { browserWalkTools, makeWalk, partsText, WalkError, type WalkTools } from "../aliens/walk";
import { B, BOSS_ID, bossProblems, cleanFields, describePhase, marginWords, newBossFields, nextPhase, rulesetBoss } from "./bossForm";
import { browserTrialWorker, type TrialReply, type TrialWorker } from "./trialRun";
import "../levels.css";
import { Loading, Spinner } from "@scd/shared/spinner";

const PUBLISH_POLL_MS = 4000;
const NO_TICKS: BossTicks = { friendly: false, phasesLookRight: false, statsFitTheName: false };
const TICK_LABEL: Record<keyof BossTicks, string> = {
  friendly: "Big and silly, never scary, for ages 5 to 7",
  phasesLookRight: "Each phase's walk looks right, and each change of phase is easy to see",
  statsFitTheName: "The numbers suit how it looks and the wave it is for",
};
const WAVE_LABEL = (wave: number): string => `Wave ${wave} (like ${["King Wobble", "Captain Clank", "Queen Bubbla", "the Mothership", "the Great Glorp"][wave / 10 - 1] ?? "a boss"})`;

const slugOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/gu, "").slice(0, 24);
const className = (id: string | null): string => (id === null ? "every astronaut" : `no ${id.charAt(0).toUpperCase()}${id.slice(1)}`);

/** True while the publisher is trying the boss ("Publishing: …"). */
export function publishingNow(boss: MadeBoss): boolean {
  const state = boss.publish?.state;
  return boss.status !== "PUBLISHED" && (state === "QUEUED" || state === "RUNNING");
}

export function statusText(boss: MadeBoss): string {
  const state = boss.publish?.state;
  if (boss.status === "PUBLISHED") return `In the game (rules ${boss.rulesetVersion ?? ""})`;
  if (state === "QUEUED" || state === "RUNNING") return "Publishing: the test player is trying it…";
  if (state === "REFUSED") {
    const code = boss.publish?.details?.code ?? boss.publish?.code ?? "UNKNOWN";
    return `Not published: ${bossRefusalText(code, boss.publish?.details?.message ?? "")}`;
  }
  return boss.art.every((walk) => walk.length === B.frames) ? "Draft, ready to publish" : "Draft: needs a walk for every phase";
}

function bossRefusalText(code: string, message: string): string {
  switch (code) {
    case "TOO_STRONG":
      return "it is too strong: the test player could not beat it with room to spare (the result is below).";
    case "INVALID_BOSS":
      return "its fields or walks are not finished.";
    case "PICTURES":
      return "a walk frame is not an approved Boss picture.";
    case "BOSS_EXISTS":
      return "the game already has an alien or boss with this ID.";
    case "NO_TRIAL":
      return "no live map has a campaign boss wave to try it on.";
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
    return bossRefusalText(typeof code === "string" ? code : "UNKNOWN", typeof message === "string" ? message : "");
  }
  return describeError(error);
}

/** The trial's runs in words. */
export function TrialResult({ variants, wave, done }: { readonly variants: readonly BossTrialVariant[]; readonly wave: number; readonly done: boolean }) {
  const ok = variants.every((v) => v.ok);
  return (
    <div className="boss-trial" aria-live="polite">
      <p>
        The test player (no right answers, no meteor powers) meets it in wave {wave}. Room is how much tougher the wave could be before something gets
        past the astronauts it built before the wave; the five bosses have at least +10% with every astronaut and −10% with one missing.
      </p>
      <ul>
        {variants.map((v) => (
          <li key={v.without ?? "all"} className={v.ok ? "ok" : "error"}>
            With {className(v.without)}: {marginWords(v.margin, v.needed)}. {v.ok ? "✓" : "✗"}
          </li>
        ))}
      </ul>
      {done && <p className={ok ? "ok" : "error"}>{ok ? "Fair: it can be published." : "Too strong: make it weaker (less health, armour or speed, or fewer releases) and check again."}</p>}
    </div>
  );
}

type Api = Pick<
  AdminApi,
  "listBosses" | "createBoss" | "updateBoss" | "deleteBoss" | "publishBoss" | "startPictureJob" | "getPictureJob" | "createPicture" | "getPicture" | "getGameData"
>;

type Props = {
  readonly api: Api;
  readonly walkTools?: WalkTools;
  readonly delay?: (elapsedMs: number) => number;
  readonly newJobId?: () => string;
  readonly preview?: (png: Blob) => string;
  /** Where Check runs the trial (tests run it on the main thread). */
  readonly trialWorker?: () => TrialWorker;
};

const randomJobId = (): string => crypto.randomUUID();
const blobUrl = (png: Blob): string => URL.createObjectURL(png);

export function BossesPage({ api, walkTools = browserWalkTools, delay = pollDelay, newJobId = randomJobId, preview = blobUrl, trialWorker = browserTrialWorker }: Props) {
  const [list, setList] = useState<BossList | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [wave, setWave] = useState(30);
  const [idTyped, setIdTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.listBosses().then(setList, (error: unknown) => setMessage(describeError(error)));
  }, [api]);
  useEffect(load, [load]);

  const publishing = list?.bosses.some((b) => b.publish?.state === "QUEUED" || b.publish?.state === "RUNNING") ?? false;
  useEffect(() => {
    if (!publishing) return;
    const timer = window.setInterval(load, PUBLISH_POLL_MS);
    return () => window.clearInterval(timer);
  }, [publishing, load]);

  const bossId = idTyped ?? slugOf(name);
  const taken =
    list !== null && (list.game.some((b) => b.bossId === bossId) || list.bosses.some((b) => b.bossId === bossId) || list.aliens.some((a) => a.alienId === bossId));
  const ok = name.trim() !== "" && name.trim().length <= B.nameMaxLength && BOSS_ID.test(bossId) && !taken;
  const current = list?.bosses.find((b) => b.bossId === editing) ?? null;

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      const { boss } = await api.createBoss({ ...newBossFields(name.trim()), wave, bossId });
      setMessage(`${boss.name} made. Shape its phases, then draw it.`);
      setEditing(boss.bossId);
      setName("");
      setIdTyped(null);
      load();
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="aliens-page" aria-labelledby="bosses-heading">
      <p>
        <a href={hrefOf({ page: "aliens" })}>Aliens</a>
      </p>
      <h2 id="bosses-heading">Bosses</h2>
      <p className="muted">
        A boss is a big alien that changes as it gets hurt: each phase can make it faster or armoured, give it bubbles, bubble its friends or let more aliens
        out. It never hurts the astronauts. Before it is published the test player must beat it in its boss wave, with any one astronaut missing too.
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
                <th scope="col">Boss</th>
                <th scope="col">Health</th>
                <th scope="col">Phases</th>
              </tr>
            </thead>
            <tbody>
              {list.game.map((b) => (
                <tr key={b.bossId}>
                  <th scope="row">
                    {b.name} <span className="muted">({b.bossId}{b.made ? ", made here" : ""})</span>
                  </th>
                  <td>{b.hp}</td>
                  <td>{b.phases}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>Made here</h3>
          <p className="muted">
            A published boss goes into a map&apos;s boss wave for the wave it was made for: Make it all for me (or again) picks it there on its own, and Make
            the waves for me and the Waves tab offer it. See it in the game on the map shows it walking.
          </p>
          {list.bosses.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            <ul className="made-aliens">
              {list.bosses.map((b) => (
                <li key={b.bossId}>
                  {b.art[0]?.[0] !== undefined && <img src={libraryPictureUrl(b.art[0][0]) ?? ""} alt="" width={40} height={40} />} <strong>{b.name}</strong>{" "}
                  <span className="muted">({b.bossId}, wave {b.wave})</span> {publishingNow(b) && <Spinner gap />}
                  {statusText(b)}{" "}
                  {b.bossId !== editing && (
                    <button type="button" onClick={() => setEditing(b.bossId)}>
                      {b.status === "PUBLISHED" ? "Look" : "Open"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {current !== null && (
            <BossEditor
              key={`${current.bossId}:${current.updatedAt ?? ""}:${current.publish?.state ?? ""}`}
              api={api}
              boss={current}
              aliens={list.aliens}
              walkTools={walkTools}
              delay={delay}
              newJobId={newJobId}
              preview={preview}
              trialWorker={trialWorker}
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
        </>
      )}

      <form
        className="level-new"
        aria-labelledby="boss-new-heading"
        onSubmit={(event) => {
          event.preventDefault();
          if (ok && !busy) void create();
        }}
      >
        <h3 id="boss-new-heading">Make a boss</h3>
        <p className="row">
          <label>
            Name <input value={name} maxLength={B.nameMaxLength} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>
            ID{" "}
            <input value={bossId} maxLength={24} onChange={(e) => setIdTyped(e.target.value)} aria-invalid={bossId !== "" && (!BOSS_ID.test(bossId) || taken)} />
          </label>
          <WavePick value={wave} onChange={setWave} />
        </p>
        {taken && <p className="error">The game already has an alien or boss with this ID.</p>}
        <button type="submit" disabled={!ok || busy}>
          {busy && <Spinner gap />}
          Make boss
        </button>
      </form>
    </section>
  );
}

function WavePick({ value, onChange }: { readonly value: number; readonly onChange: (wave: number) => void }) {
  return (
    <label>
      For{" "}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {B.waves.map((w) => (
          <option key={w} value={w}>
            {WAVE_LABEL(w)}
          </option>
        ))}
      </select>
    </label>
  );
}

function ReleasePick({
  list,
  aliens,
  onChange,
}: {
  readonly list: readonly BossRelease[];
  readonly aliens: BossList["aliens"];
  readonly onChange: (list: BossRelease[]) => void;
}) {
  const spare = aliens.find((a) => !list.some((r) => r.type === a.alienId));
  return (
    <span className="row">
      {list.map((r, i) => (
        <span key={i} className="row">
          <label>
            Releases{" "}
            <select value={r.type} onChange={(e) => onChange(list.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>
              {aliens.map((a) => (
                <option key={a.alienId} value={a.alienId}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <NumberPick label="How many" value={r.count} min={1} max={B.releaseTotalMax} onChange={(v) => onChange(list.map((x, j) => (j === i ? { ...x, count: v } : x)))} />
          <button type="button" onClick={() => onChange(list.filter((_, j) => j !== i))}>
            Remove
          </button>
        </span>
      ))}
      {list.length < B.releaseKindsMax && spare !== undefined && (
        <button type="button" onClick={() => onChange([...list, { type: spare.alienId, count: 1 }])}>
          {list.length === 0 ? "Release aliens" : "Add another kind"}
        </button>
      )}
    </span>
  );
}

function PhaseEditor({
  phase,
  i,
  aliens,
  onChange,
}: {
  readonly phase: BossPhase;
  readonly i: number;
  readonly aliens: BossList["aliens"];
  readonly onChange: (phase: BossPhase) => void;
}) {
  const on = phase.onEnter ?? {};
  const setOn = (change: Partial<NonNullable<BossPhase["onEnter"]>>) => onChange({ ...phase, onEnter: { ...on, ...change } });
  return (
    <fieldset className="boss-phase">
      <legend>Phase {i + 1}</legend>
      <p className="row">
        <label>
          Name <input value={phase.name} maxLength={B.phaseNameMaxLength} onChange={(e) => onChange({ ...phase, name: e.target.value })} />
        </label>
        {i === 0 ? (
          <span className="muted">Starts as it arrives (100% health)</span>
        ) : (
          <NumberPick label="Starts at health %" value={phase.fromPct} min={B.fromPct.min} max={B.fromPct.max} onChange={(v) => onChange({ ...phase, fromPct: v })} />
        )}
      </p>
      <p className="row">
        <NumberPick label="Speed ×" value={phase.speedFactor} min={B.speedFactor.min} max={B.speedFactor.max} step={B.speedFactorStep} onChange={(v) => onChange({ ...phase, speedFactor: v })} />
        <NumberPick label="Armour" value={phase.armour} min={B.armour.min} max={B.armour.max} onChange={(v) => onChange({ ...phase, armour: v })} />
        <NumberPick
          label="Bubbles"
          value={on.selfBubbles ?? 0}
          min={B.selfBubbles.min}
          max={B.selfBubbles.max}
          onChange={(v) => {
            const { selfBubbles: _drop, ...rest } = on;
            onChange({ ...phase, onEnter: v > 0 ? { ...rest, selfBubbles: v } : rest });
          }}
        />
      </p>
      {i > 0 && (
        <p className="row">
          <label>
            <input
              type="checkbox"
              checked={on.giveBubbles !== undefined}
              onChange={(e) => {
                const { giveBubbles: _drop, ...rest } = on;
                onChange({ ...phase, onEnter: e.target.checked ? { ...rest, giveBubbles: { layers: 1, radius: B.giveBubbles.radius.max } } : rest });
              }}
            />{" "}
            Gives a bubble to aliens near it
          </label>
          {on.giveBubbles !== undefined && (
            <NumberPick
              label="Reach (tiles)"
              value={on.giveBubbles.radius}
              min={B.giveBubbles.radius.min}
              max={B.giveBubbles.radius.max}
              step={B.giveBubbles.radiusStep}
              onChange={(v) => setOn({ giveBubbles: { layers: 1, radius: v } })}
            />
          )}
        </p>
      )}
      {i > 0 && <ReleasePick list={on.release ?? []} aliens={aliens} onChange={(release) => setOn({ release })} />}
    </fieldset>
  );
}

function BossEditor({
  api,
  boss,
  aliens,
  walkTools,
  delay,
  newJobId,
  preview,
  trialWorker,
  onChanged,
  onDeleted,
  onClose,
}: {
  readonly api: Api;
  readonly boss: MadeBoss;
  readonly aliens: BossList["aliens"];
  readonly walkTools: WalkTools;
  readonly delay: (elapsedMs: number) => number;
  readonly newJobId: () => string;
  readonly preview: (png: Blob) => string;
  readonly trialWorker: () => TrialWorker;
  readonly onChanged: (message: string | null) => void;
  readonly onDeleted: () => void;
  readonly onClose: () => void;
}) {
  const fixed = boss.status === "PUBLISHED" || boss.publish?.state === "QUEUED" || boss.publish?.state === "RUNNING";
  const saved: BossFields = { name: boss.name, wave: boss.wave, hp: boss.hp, speed: boss.speed, leak: boss.leak, bounty: boss.bounty, phases: boss.phases, onDefeatRelease: boss.onDefeatRelease };
  const [fields, setFields] = useState<BossFields>(saved);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The request in flight, for the spinner on its button ("delete" runs after its dialog has closed).
  const [doing, setDoing] = useState<"save" | "walk" | "publish" | "delete" | null>(null);
  const [starting, setStarting] = useState<number | null>(null); // the phase whose drawing job is being started
  const [deleting, setDeleting] = useState(false);
  const [ticks, setTicks] = useState<BossTicks>(NO_TICKS);
  const [trial, setTrial] = useState<{ variants: BossTrialVariant[]; wave: number; done: boolean } | null>(null);
  const worker = useRef<TrialWorker | null>(null);
  // Drawing: one phase at a time.
  const [drawing, setDrawing] = useState<number | null>(null);
  const [words, setWords] = useState<string[]>(() => boss.phases.map(() => ""));
  const [jobId, setJobId] = useState<string | null>(null);
  const [step, setStep] = useState("");
  const [made, setMade] = useState<(MadeWalk & { phase: number }) | null>(null);
  const [checks, setChecks] = useState({ textFree: false, friendly: false, edges: false });
  const jobs = useRef<Map<number, string>>(new Map()); // this visit's drawing job per phase (a redraw starts from it)
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      worker.current?.terminate();
    };
  }, []);

  const aliensIds = aliens.map((a) => a.alienId);
  const nameOf = (id: string) => aliens.find((a) => a.alienId === id)?.name ?? id;
  const problems = bossProblems(fields, aliensIds);
  const changed = JSON.stringify(cleanFields(fields)) !== JSON.stringify(cleanFields(saved));
  const artFor = (phases: number): string[][] => Array.from({ length: phases }, (_, i) => boss.art[i] ?? []);

  async function run(name: "save" | "walk" | "publish", action: () => Promise<string | null>) {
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

  const setPhase = (i: number, phase: BossPhase) => setFields({ ...fields, phases: fields.phases.map((p, j) => (j === i ? phase : p)) });

  async function check() {
    setError(null);
    setTrial({ variants: [], wave: fields.wave, done: false });
    worker.current?.terminate();
    try {
      const data = await api.getGameData();
      const w = trialWorker();
      worker.current = w;
      w.onmessage = (event: MessageEvent<TrialReply>) => {
        const reply = event.data;
        if (!alive.current) return;
        if (reply.type === "variant") setTrial((t) => (t === null ? t : { ...t, variants: [...t.variants, reply.variant] }));
        else if (reply.type === "done") {
          setTrial({ variants: reply.result.variants as BossTrialVariant[], wave: reply.result.wave, done: true });
          w.terminate();
        } else {
          setError(`The check could not run: ${reply.message}`);
          setTrial(null);
          w.terminate();
        }
      };
      // R46 sends the live ruleset (made aliens are in it); without it, the one the page already has.
      w.postMessage({ ruleset: data.ruleset ?? currentRulesetRaw(), planet: data.live, bossId: boss.bossId, boss: rulesetBoss(cleanFields(fields)), wave: fields.wave });
    } catch (e) {
      setError(errorText(e));
      setTrial(null);
    }
  }

  // Follow a drawing until it is ready, then make the walk from it.
  useEffect(() => {
    if (jobId === null || drawing === null) return;
    let stop = false;
    const started = Date.now();
    const phase = drawing;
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
          setStep("Making the walk…");
          const walk = await makeWalk(job.svg, walkTools);
          if (stop) return;
          jobs.current.set(phase, jobId);
          setMade({ jobId, walk, urls: walk.frames.map(preview), phase });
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

  /** The drawing job phase `i` was drawn from: this visit's, or the one its saved walk's first frame came from. */
  async function jobOf(i: number): Promise<string | null> {
    const known = jobs.current.get(i);
    if (known !== undefined) return known;
    const first = boss.art[i]?.[0];
    if (first === undefined) return null;
    const detail = await api.getPicture(first);
    return detail.picture.jobId ?? null;
  }

  async function draw(i: number) {
    setError(null);
    setMade(null);
    setChecks({ textFree: false, friendly: false, edges: false });
    const id = newJobId();
    setStarting(i);
    try {
      const text = tidyText(words[i] ?? "");
      if (i === 0) {
        await api.startPictureJob({ jobId: id, description: text, kind: "boss" });
      } else {
        const previous = await jobOf(i - 1);
        if (previous === null) throw new WalkError(`Draw phase ${i} first: phase ${i + 1} is redrawn from it.`);
        await api.startPictureJob({ jobId: id, description: `${fields.name.trim()}, ${fields.phases[i]?.name ?? ""}`, kind: "boss", previousJobId: previous, change: text });
      }
      setStep("Waiting to start");
      setDrawing(i);
      setJobId(id);
    } catch (e) {
      setError(e instanceof WalkError ? e.message : errorText(e));
    } finally {
      if (alive.current) setStarting(null);
    }
  }

  async function useWalk(walk: MadeWalk & { phase: number }): Promise<string> {
    const ids: string[] = [];
    for (const [n, frame] of walk.walk.frames.entries()) {
      const name = `${fields.name.trim()} phase ${walk.phase + 1} walk ${n + 1}`.slice(0, LIMITS.picture.nameMaxLength);
      const pngBase64 = await blobToBase64(frame);
      const body =
        n === 0
          ? { name, source: "GENERATED" as const, jobId: walk.jobId, pngBase64, approve: true, textFree: true }
          : { name, source: "UPLOAD" as const, kind: "boss" as const, pngBase64, approve: true, textFree: true };
      const savedPicture = await withRetry(() => api.createPicture(body));
      ids.push(savedPicture.picture.id);
    }
    const art = artFor(boss.phases.length).map((w, j) => (j === walk.phase ? ids : w));
    await api.updateBoss(boss.bossId, { ...cleanFields(saved), art });
    setMade(null);
    return `Phase ${walk.phase + 1}'s walk is saved.`;
  }

  const allChecks = checks.textFree && checks.friendly && checks.edges;
  const allTicks = ticks.friendly && ticks.phasesLookRight && ticks.statsFitTheName;
  const walksDone = boss.art.length === boss.phases.length && boss.art.every((w) => w.length === B.frames);
  const refusedTrial: BossTrial | undefined = boss.publish?.state === "REFUSED" ? boss.publish.details?.details?.trial : undefined;
  const publishedTrial = boss.publish?.trial;

  return (
    <section className="alien-editor" aria-labelledby={`boss-${boss.bossId}`}>
      <h3 id={`boss-${boss.bossId}`}>
        {boss.name} <span className="muted">({boss.bossId})</span>
      </h3>
      <p role="status">
        {publishingNow(boss) && <Spinner gap />}
        {statusText(boss)}
      </p>
      {error !== null && <p className="error">{error}</p>}
      {refusedTrial !== undefined && <TrialResult variants={refusedTrial.variants} wave={refusedTrial.wave} done />}
      {publishedTrial !== undefined && <TrialResult variants={publishedTrial.variants} wave={publishedTrial.wave} done />}

      <fieldset disabled={fixed || busy}>
        <legend>The boss</legend>
        <p className="row">
          <label>
            Name <input value={fields.name} maxLength={B.nameMaxLength} onChange={(e) => setFields({ ...fields, name: e.target.value })} />
          </label>
          <WavePick value={fields.wave} onChange={(wave) => setFields({ ...fields, wave })} />
        </p>
        <p className="row">
          <NumberPick label="Health" value={fields.hp} min={B.hp.min} max={B.hp.max} step={B.hpStep} onChange={(v) => setFields({ ...fields, hp: v })} />
          <NumberPick label="Speed" value={fields.speed} min={B.speed.min} max={B.speed.max} step={B.speedStep} onChange={(v) => setFields({ ...fields, speed: v })} />
          <NumberPick label="Leak (colony damage)" value={fields.leak} min={B.leak.min} max={B.leak.max} onChange={(v) => setFields({ ...fields, leak: v })} />
          <NumberPick label="Bounty (credits)" value={fields.bounty} min={B.bounty.min} max={B.bounty.max} onChange={(v) => setFields({ ...fields, bounty: v })} />
        </p>
        {fields.phases.map((phase, i) => (
          <PhaseEditor key={i} phase={phase} i={i} aliens={aliens} onChange={(p) => setPhase(i, p)} />
        ))}
        <p className="row">
          {fields.phases.length < B.phases.max && (
            <button type="button" onClick={() => setFields({ ...fields, phases: [...fields.phases, nextPhase(fields.phases[fields.phases.length - 1]!)] })}>
              Add a phase
            </button>
          )}
          {fields.phases.length > B.phases.min && (
            <button type="button" onClick={() => setFields({ ...fields, phases: fields.phases.slice(0, -1) })}>
              Remove the last phase
            </button>
          )}
        </p>
        <fieldset className="boss-phase">
          <legend>When it is beaten</legend>
          <ReleasePick list={fields.onDefeatRelease ?? []} aliens={aliens} onChange={(onDefeatRelease) => setFields({ ...fields, onDefeatRelease })} />
        </fieldset>
        <ul className="ability-words">
          {fields.phases.map((p, i) => (
            <li key={i}>{describePhase(p, i, nameOf)}</li>
          ))}
          {(fields.onDefeatRelease ?? []).length > 0 && <li>When beaten: releases {(fields.onDefeatRelease ?? []).map((r) => `${r.count} ${nameOf(r.type)}`).join(" and ")}.</li>}
        </ul>
        {problems.map((p) => (
          <p key={p} className="error">
            {p}
          </p>
        ))}
        {!fixed && (
          <p className="row">
            <button
              type="button"
              disabled={!changed || problems.length > 0}
              onClick={() => void run("save", async () => (await api.updateBoss(boss.bossId, { ...cleanFields(fields), art: artFor(fields.phases.length) }), "Saved."))}
            >
              {doing === "save" && <Spinner gap />}
              Save
            </button>
            <button type="button" disabled={problems.length > 0 || (trial !== null && !trial.done)} onClick={() => void check()}>
              {trial !== null && !trial.done && <Spinner gap />}
              Check it is fair
            </button>
          </p>
        )}
      </fieldset>
      {trial !== null && (trial.done ? <TrialResult variants={trial.variants} wave={trial.wave} done /> : <><p role="status"><Spinner gap />Checking… the test player is playing up to wave {trial.wave} ({trial.variants.length} runs done). This takes one to three minutes.</p><TrialResult variants={trial.variants} wave={trial.wave} done={false} /></>)}

      <h4>Walks</h4>
      {boss.phases.map((phase, i) => {
        const urls = (boss.art[i] ?? []).map((id) => libraryPictureUrl(id) ?? "");
        return (
          <div key={i} className="boss-walk">
            <h5>
              Phase {i + 1}: {phase.name}
            </h5>
            {urls.length > 0 ? <WalkPreview urls={urls} label={`${boss.name}, ${phase.name}, walking`} /> : <p className="muted">No walk yet.</p>}
            {!fixed && (
              <div className="alien-draw">
                <label>
                  {i === 0 ? "Describe the boss to draw" : `What changes from phase ${i}`}{" "}
                  <textarea
                    value={words[i] ?? ""}
                    rows={2}
                    maxLength={LIMITS.picture.descriptionMaxLength}
                    onChange={(e) => setWords(words.map((w, j) => (j === i ? e.target.value : w)))}
                    placeholder={i === 0 ? "a huge round purple alien with a crown and tiny feet" : "its crown falls off and it turns red and steams"}
                  />
                </label>
                <button
                  type="button"
                  disabled={jobId !== null || busy || changed || tidyText(words[i] ?? "").length < (i === 0 ? LIMITS.picture.descriptionMinLength : 1)}
                  onClick={() => void draw(i)}
                >
                  {starting === i && <Spinner gap />}
                  {urls.length > 0 ? "Draw it again" : i === 0 ? "Draw it" : `Redraw from phase ${i}`}
                </button>
                {changed && <span className="muted"> Save first.</span>}
                {jobId !== null && drawing === i && (
                  <p role="status">
                    <Spinner gap />
                    {step}
                  </p>
                )}
                {made !== null && made.phase === i && (
                  <div className="alien-made">
                    <WalkPreview urls={made.urls} label="The new walk" />
                    <p className="muted">
                      {partsText(made.walk.parts)}
                      {made.walk.fit < 1 ? ` Shrunk to ${Math.round(made.walk.fit * 100)}% so every frame fits.` : ""}
                    </p>
                    <TextFreeTick checked={checks.textFree} onChange={(v) => setChecks({ ...checks, textFree: v })} />
                    <Tick checked={checks.friendly} onChange={(v) => setChecks({ ...checks, friendly: v })} label="Big and silly, never scary: no teeth, claws, horns or angry eyebrows" />
                    <Tick checked={checks.edges} onChange={(v) => setChecks({ ...checks, edges: v })} label="Nothing is cut off at the edges in any frame" />
                    <button type="button" className="primary" disabled={!allChecks || busy} onClick={() => void run("walk", () => useWalk(made))}>
                      {doing === "walk" && <Spinner gap />}
                      Use this walk for phase {i + 1}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {boss.status === "DRAFT" && !fixed && walksDone && (
        <fieldset disabled={busy}>
          <legend>Publish</legend>
          <p className="muted">The publisher plays the same check first and refuses a boss that is too strong.</p>
          {(Object.keys(TICK_LABEL) as (keyof BossTicks)[]).map((k) => (
            <Tick key={k} checked={ticks[k]} onChange={(v) => setTicks({ ...ticks, [k]: v })} label={TICK_LABEL[k]} />
          ))}
          <button
            type="button"
            className="primary"
            disabled={!allTicks || changed}
            onClick={() => void run("publish", async () => (await api.publishBoss(boss.bossId, ticks), "Publishing. The test player tries it first; this takes a minute or two."))}
          >
            {doing === "publish" && <Spinner gap />}
            Publish
          </button>
          {changed && <span className="muted"> Save first.</span>}
        </fieldset>
      )}

      <p className="row">
        {boss.status === "DRAFT" && !fixed && (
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
        <ConfirmDialog labelledBy="boss-delete" onCancel={() => setDeleting(false)}>
          {(cancelRef) => (
            <>
              <h3 id="boss-delete">Delete {boss.name}?</h3>
              <p>The draft goes; its walk pictures stay in the library.</p>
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
                    void api.deleteBoss(boss.bossId).then(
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
