// The battlefield's asset table matches docs/art/asset-catalogue.json (path, frames, anchor, display size) and
// every frame it loads exists under web/player/public/. Until the asset manifest exists (Phase 64), this test is
// what keeps the hand-written table honest.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DECORATIONS, frameUrl, ROUTE_ART } from "@scd/shared/map";
import { bindManifest, parseManifest } from "@scd/shared/manifest";
import { AFTER_M1_ART, alienArt, allFrames, ART, astronautArt, bossArt, bossBubbleArt, bubbleLayersArt, cardArt, hasAlienArt, hasAstronautArt, hasBossArt, madeAlienArt, madeAstronautAnimations, madeBossWalks, POWER_ART, powerFrames } from "./assets";

const REPO = join(import.meta.dirname, "..", "..", "..", "..");
const PUBLIC = join(REPO, "web", "player", "public");

interface CatalogueEntry {
  id: string;
  appPath: string | null;
  frames: number;
  anchor: [number, number];
  displaySize: [number, number];
}

const catalogue = JSON.parse(readFileSync(join(REPO, "docs", "art", "asset-catalogue.json"), "utf8")) as { assets: CatalogueEntry[] };
const byId = new Map(catalogue.assets.map((a) => [a.id, a]));

describe("battlefield art", () => {
  it.each([...Object.values(ART), ...Object.values(AFTER_M1_ART)].map((a) => [a.id, a]))("%s matches its catalogue entry", (id, asset) => {
    const entry = byId.get(id);
    expect(entry, `catalogue has no ${id}`).toBeDefined();
    expect({
      path: `/${entry?.appPath?.replace(/^web\/player\/public\//, "")}`,
      frames: entry?.frames,
      anchor: entry?.anchor,
      displaySize: entry?.displaySize,
    }).toEqual({ path: asset.path, frames: asset.frames, anchor: [...asset.anchor], displaySize: [...asset.displaySize] });
  });

  it.each(Object.values(DECORATIONS).map((a) => [a.id, a]))("decoration %s matches its catalogue entry and its file exists (LD1)", (id, asset) => {
    const entry = byId.get(id);
    expect(entry, `catalogue has no ${id}`).toBeDefined();
    expect({
      path: `/${entry?.appPath?.replace(/^web\/player\/public\//, "")}`,
      frames: entry?.frames,
      anchor: entry?.anchor,
      displaySize: entry?.displaySize,
    }).toEqual({ path: asset.path, frames: asset.frames, anchor: [...asset.anchor], displaySize: [...asset.displaySize] });
    expect(existsSync(join(PUBLIC, frameUrl(asset, 1)))).toBe(true);
  });

  it.each(Object.values(ROUTE_ART).map((a) => [a.id, a]))("route piece %s matches its catalogue entry and its file exists (LD11)", (id, asset) => {
    const entry = byId.get(id);
    expect(entry, `catalogue has no ${id}`).toBeDefined();
    expect({
      path: `/${entry?.appPath?.replace(/^web\/player\/public\//, "")}`,
      frames: entry?.frames,
      anchor: entry?.anchor,
      displaySize: entry?.displaySize,
    }).toEqual({ path: asset.path, frames: asset.frames, anchor: [...asset.anchor], displaySize: [...asset.displaySize] });
    expect(existsSync(join(PUBLIC, frameUrl(asset, 1)))).toBe(true);
  });

  it("every catalogued decoration is offered to maps", () => {
    const catalogued = catalogue.assets.filter((a) => a.id.startsWith("deco-")).map((a) => a.id).sort();
    expect(Object.keys(DECORATIONS).sort()).toEqual(catalogued);
  });

  it("every alien in every ruleset in game-data/ has its own art (Phase 26)", () => {
    const rulesets = readdirSync(join(REPO, "game-data", "ruleset")).map(
      (f) => JSON.parse(readFileSync(join(REPO, "game-data", "ruleset", f), "utf8")) as { aliens: Record<string, unknown> },
    );
    const types = new Set(rulesets.flatMap((r) => Object.keys(r.aliens)));
    expect(types.size).toBe(10);
    for (const type of types) expect(hasAlienArt(type), type).toBe(true);
    expect(alienArt("craft").defeat?.id).toBe("alien-craft-release");
    // A made alien (AM1) walks with its manifest asset, shaped like the Moon Blob's walk and falling back to its files.
    const made = alienArt("zorp").move;
    expect(made).toEqual({ ...ART.blobWalk, id: "alien-zorp-walk" });
  });

  it("every boss in every ruleset has art for each of its phases (Phase 27)", () => {
    const rulesets = readdirSync(join(REPO, "game-data", "ruleset")).map(
      (f) => JSON.parse(readFileSync(join(REPO, "game-data", "ruleset", f), "utf8")) as { bosses?: Record<string, { phases: unknown[] }> },
    );
    const bosses = rulesets.flatMap((r) => Object.entries(r.bosses ?? {}));
    expect([...new Set(bosses.map(([id]) => id))].sort()).toEqual(["boss1", "boss2", "boss3", "boss4", "boss5"]); // r3 and r4 share them
    for (const [id, boss] of bosses) {
      const art = bossArt(id);
      expect(art?.phases, id).toHaveLength(boss.phases.length);
      expect([art?.phases[0]?.enter, art?.phases[0]?.burst], `${id} arrives in its first phase`).toEqual([null, null]);
      // C7: every phase change is readable from shape and motion.
      expect(art?.phases.slice(1).every((p) => p.enter !== null || p.burst !== null), `${id}: every later phase has a cue`).toBe(true);
    }
    expect(bossArt("boss4")?.defeat?.id).toBe("boss-mothership-release");
    expect(bossArt("blob")).toBeNull();
  });

  it("a boss's bubble is full from 5 layers, thin from 4 to 1, gone at 0", () => {
    expect([0, 1, 4, 5, 8, 10].map((n) => bossBubbleArt(n)?.id ?? null)).toEqual([
      null,
      "boss-bubbla-bubble-thin",
      "boss-bubbla-bubble-thin",
      "boss-bubbla-bubble-full",
      "boss-bubbla-bubble-full",
      "boss-bubbla-bubble-full",
    ]);
  });

  it("a Bubble Guard's overlay shows the layers it has left", () => {
    expect([0, 1, 2, 3, 4].map((n) => bubbleLayersArt(n)?.id ?? null)).toEqual([
      null,
      "alien-guard-layers-1",
      "alien-guard-layers-2",
      "alien-guard-layers-3",
      "alien-guard-layers-4",
    ]);
  });

  it("every frame it loads is a file in public/", () => {
    const missing = allFrames().filter(([, url]) => !existsSync(join(PUBLIC, url)));
    expect(missing).toEqual([]);
    expect(allFrames().length).toBeGreaterThan(60);
  });

  it.each(Object.values(POWER_ART).map((a) => [a.id, a]))("power effect %s matches its catalogue entry (Phase 28)", (id, asset) => {
    const entry = byId.get(id);
    expect(entry, `catalogue has no ${id}`).toBeDefined();
    expect({
      path: `/${entry?.appPath?.replace(/^web\/player\/public\//, "")}`,
      frames: entry?.frames,
      anchor: entry?.anchor,
      displaySize: entry?.displaySize,
    }).toEqual({ path: asset.path, frames: asset.frames, anchor: [...asset.anchor], displaySize: [...asset.displaySize] });
  });

  it("the power effects' frames are files in public/, and are not in the frames every game preloads", () => {
    expect(powerFrames().filter(([, url]) => !existsSync(join(PUBLIC, url)))).toEqual([]);
    expect(powerFrames()).toHaveLength(22);
    const always = new Set(allFrames().map(([key]) => key));
    expect(powerFrames().filter(([key]) => always.has(key))).toEqual([]);
  });
});

describe("a made alien (Gate M, AM1)", () => {
  const m1 = JSON.parse(readFileSync(join(REPO, "game-data", "asset-manifest", "m1.json"), "utf8")) as { assets: Record<string, unknown> };
  const frames = Array.from({ length: 6 }, (_, i) => `/pictures/v1/lib-${String(i + 1).repeat(32)}.png`);

  it("walks with its manifest entry, and with the Moon Blob's files if a frame fails", () => {
    const manifest = parseManifest({ ...m1, version: "m2", assets: { ...m1.assets, "alien-zorp-walk": { frames, anchor: [0.5, 1], size: [128, 128] } } });
    const art = bindManifest(manifest);
    const walk = art.asset(madeAlienArt("zorp"));
    expect(walk.frames).toBe(6);
    expect(frameUrl(walk, 1)).toBe(frames[0]);
    expect(art.frames([madeAlienArt("zorp")])).toContainEqual(["alien-zorp-walk-06", frames[5]]);
    expect(art.fallback("alien-zorp-walk-01")).toBe(frameUrl(ART.blobWalk, 1));
  });

  it("is a Moon Blob under a manifest without it (a run pinned before the alien was published)", () => {
    const walk = bindManifest(parseManifest(m1)).asset(madeAlienArt("zorp"));
    expect(walk.id).toBe("alien-zorp-walk");
    expect(frameUrl(walk, 3)).toBe(frameUrl(ART.blobWalk, 3));
  });
});

describe("a made boss (Stage AB, AB3)", () => {
  const m1 = JSON.parse(readFileSync(join(REPO, "game-data", "asset-manifest", "m1.json"), "utf8")) as { assets: Record<string, unknown> };
  const frames = (p: number) => Array.from({ length: 6 }, (_, i) => `/pictures/v1/lib-${String(p).repeat(16)}${String(i + 1).repeat(16)}.png`);
  const zorgon = { boss: { phases: [{}, {}, {}] } };

  it("is known by its stats, has a walk per phase and no cues of its own; the five keep their own art", () => {
    expect(bossArt("zorgon")).toBeNull(); // no stats: an ordinary made alien
    expect(bossArt("zorgon", { boss: null })).toBeNull();
    const art = bossArt("zorgon", zorgon);
    expect(art?.phases.map((p) => p.move.id)).toEqual(["boss-zorgon-p1-walk", "boss-zorgon-p2-walk", "boss-zorgon-p3-walk"]);
    expect(art?.phases.every((p) => p.enter === null && p.burst === null)).toBe(true);
    expect(art?.phases[0]?.move).toEqual({ ...ART.wobbleWalk, id: "boss-zorgon-p1-walk" });
    expect(bossArt("zorgon", zorgon)).toBe(art); // one object per boss, as the scene asks every frame
    expect(bossArt("boss2", zorgon)?.phases[0]?.move).toBe(ART.clankFull);
    expect(hasBossArt("boss2")).toBe(true);
    expect(hasBossArt("zorgon")).toBe(false);
  });

  it("the scene loads the made bosses' walks only", () => {
    const aliens = { blob: { boss: null }, zorp: { boss: null }, boss1: { boss: { phases: [{}, {}] } }, zorgon };
    expect(madeBossWalks(aliens).map((a) => a.id)).toEqual(["boss-zorgon-p1-walk", "boss-zorgon-p2-walk", "boss-zorgon-p3-walk"]);
  });

  it("walks with each phase's manifest entry, and with Wobble's files if a frame fails or the entry is missing", () => {
    const entry = (p: number) => ({ frames: frames(p), anchor: [0.5, 1], size: [256, 256] });
    const manifest = parseManifest({ ...m1, version: "m2", assets: { ...m1.assets, "boss-zorgon-p1-walk": entry(1), "boss-zorgon-p2-walk": entry(2) } });
    const art = bindManifest(manifest);
    const [p1, p2, p3] = bossArt("zorgon", zorgon)!.phases.map((p) => art.asset(p.move));
    expect(frameUrl(p1!, 1)).toBe(frames(1)[0]);
    expect(frameUrl(p2!, 6)).toBe(frames(2)[5]);
    expect(p2!.displaySize).toEqual([256, 256]);
    expect(art.fallback("boss-zorgon-p2-walk-01")).toBe(frameUrl(ART.wobbleWalk, 1));
    expect(frameUrl(p3!, 2)).toBe(frameUrl(ART.wobbleWalk, 2)); // published before its third drawing: Wobble walks
  });
});

describe("a made astronaut (Stage AS, AS2)", () => {
  const m1 = JSON.parse(readFileSync(join(REPO, "game-data", "asset-manifest", "m1.json"), "utf8")) as { assets: Record<string, unknown> };
  const frames = (tag: string, n: number) => Array.from({ length: n }, (_, i) => `/pictures/v1/lib-${tag.repeat(16)}${String(i + 1).repeat(16)}.png`);

  it("has an idle and an action per level, shaped like Nova's; the six keep their own art", () => {
    expect(hasAstronautArt("nova")).toBe(true);
    expect(hasAstronautArt("gizmo")).toBe(false);
    const l2 = astronautArt("gizmo", 2);
    expect(l2.idle).toEqual({ ...ART.novaIdle2, id: "astronaut-gizmo-l2-idle" });
    expect(l2.attack).toEqual({ ...ART.novaAttack2, id: "astronaut-gizmo-l2-action" });
    expect(astronautArt("gizmo", 2)).toBe(l2); // one object per level, as the scene asks every frame
    expect(astronautArt("juno", 1).idle).toBe(ART.junoIdle1);
    expect(() => astronautArt("gizmo", 4)).toThrow();
    expect(() => astronautArt("nova", 4)).toThrow();
  });

  it("the scene loads and registers the made astronauts' levels only", () => {
    const { looped, oneShot } = madeAstronautAnimations(["nova", "gizmo", "sol"]);
    expect(looped.map((a) => a.id)).toEqual(["astronaut-gizmo-l1-idle", "astronaut-gizmo-l2-idle", "astronaut-gizmo-l3-idle"]);
    expect(oneShot.map((a) => a.id)).toEqual(["astronaut-gizmo-l1-action", "astronaut-gizmo-l2-action", "astronaut-gizmo-l3-action"]);
    expect(looped[0]).toBe(astronautArt("gizmo", 1).idle); // the same objects the scene plays
  });

  it("draws with its manifest entries, and with Nova's files when a frame fails or an entry is missing", () => {
    const entry = (tag: string, n = 4) => ({ frames: frames(tag, n), anchor: [0.5, 1], size: [128, 128] });
    const manifest = parseManifest({
      ...m1,
      version: "m2",
      assets: { ...m1.assets, "astronaut-gizmo-l1-idle": entry("a"), "astronaut-gizmo-l1-action": entry("b"), "astronaut-gizmo-card": entry("c", 1) },
    });
    const art = bindManifest(manifest);
    expect(frameUrl(art.asset(astronautArt("gizmo", 1).idle), 4)).toBe(frames("a", 4)[3]);
    expect(frameUrl(art.asset(astronautArt("gizmo", 1).attack), 1)).toBe(frames("b", 4)[0]);
    expect(art.fallback("astronaut-gizmo-l1-idle-01")).toBe(frameUrl(ART.novaIdle1, 1));
    expect(frameUrl(art.asset(astronautArt("gizmo", 3).idle), 2)).toBe(frameUrl(ART.novaIdle3, 2)); // no entry: Nova
    expect(frameUrl(art.asset(cardArt("gizmo", false)), 1)).toBe(frames("c", 1)[0]);
    expect(frameUrl(art.asset(cardArt("gizmo", true)), 1)).toBe("/assets/ui/nova-card-locked.png"); // no entry: Nova's
    expect(frameUrl(art.asset(cardArt("pip", true)), 1)).toBe("/assets/ui/pip-card-locked.png");
  });

  it("every built-in class's cards are files in public/", () => {
    for (const id of ["nova", "pip", "juno", "orion", "mira", "sol"]) {
      for (const locked of [false, true]) expect(existsSync(join(PUBLIC, frameUrl(cardArt(id, locked), 1)))).toBe(true);
    }
  });
});
