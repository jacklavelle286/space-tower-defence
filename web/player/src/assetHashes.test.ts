// Phase 64: the content-hashed copies of the art (../assetHashes.ts), and that every frame a released asset manifest
// names is a real file (a missing picture would only show as a fallback in a battle).
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hashAssets, urlTable } from "../assetHashes";

const PUBLIC = join(import.meta.dirname, "..", "public");
const MANIFESTS = join(import.meta.dirname, "..", "..", "..", "game-data", "asset-manifest");
const CATALOGUE = join(import.meta.dirname, "..", "..", "..", "docs", "art", "asset-catalogue.json");
/** scripts/release_manifest.py's VITE_HASHED: a file matching it (and not copied from public/) is uploaded immutable. */
const RELEASE_HASHED = /^assets\/.+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$/u;

describe("content-hashed art (Phase 64)", () => {
  it("names each picture by its content, keeps its folder, and leaves other files alone", () => {
    const dir = mkdtempSync(join(tmpdir(), "scd-assets-"));
    mkdirSync(join(dir, "assets", "ui"), { recursive: true });
    writeFileSync(join(dir, "assets", "ui", "icon.svg"), "<svg/>");
    writeFileSync(join(dir, "assets", "ui", "same.svg"), "<svg/>");
    writeFileSync(join(dir, "assets", "ui", "notes.txt"), "not art");
    const assets = hashAssets(dir);
    expect(assets.map((a) => a.path)).toEqual(["/assets/ui/icon.svg", "/assets/ui/same.svg"]);
    expect(assets[0]?.fileName).toMatch(/^assets\/ui\/icon-[0-9a-f]{8}\.svg$/u);
    expect(assets[0]?.fileName.slice(-12)).toBe(assets[1]?.fileName.slice(-12)); // same bytes, same hash
    writeFileSync(join(dir, "assets", "ui", "icon.svg"), "<svg></svg>");
    expect(hashAssets(dir)[0]?.fileName).not.toBe(assets[0]?.fileName); // redrawn: a new name
    expect(urlTable(assets)["/assets/ui/icon.svg"]).toBe(`/${assets[0]?.fileName}`);
  });

  it("every picture in public/assets gets a name the release uploads as immutable", () => {
    const assets = hashAssets(PUBLIC);
    expect(assets.length).toBeGreaterThan(700);
    for (const a of assets) expect(a.fileName).toMatch(RELEASE_HASHED);
    expect(new Set(assets.map((a) => a.fileName)).size).toBe(assets.length);
  });

  it("every /assets/ frame of every released asset manifest exists", () => {
    const table = urlTable(hashAssets(PUBLIC));
    const missing: string[] = [];
    for (const name of readdirSync(MANIFESTS).filter((f) => f.endsWith(".json"))) {
      const manifest = JSON.parse(readFileSync(join(MANIFESTS, name), "utf8")) as { assets: Record<string, { frames: string[] }> };
      for (const [id, entry] of Object.entries(manifest.assets)) {
        for (const frame of entry.frames) if (frame.startsWith("/assets/") && !Object.hasOwn(table, frame)) missing.push(`${name} ${id} ${frame}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("the repository manifest names its art by asset catalogue ID (D10.1 naming)", () => {
    const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8")) as { assets: { id: string }[] };
    const ids = new Set(catalogue.assets.map((a) => a.id));
    const m1 = JSON.parse(readFileSync(join(MANIFESTS, "m1.json"), "utf8")) as { assets: Record<string, unknown> };
    expect(Object.keys(m1.assets).filter((id) => !ids.has(id))).toEqual([]);
  });
});
