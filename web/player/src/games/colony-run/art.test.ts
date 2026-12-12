// Colony Run's art table matches docs/art/asset-catalogue.json (path, frames, anchor, display size), and every frame
// it loads is in web/player/public/, as the battlefield's table is checked (game/assets.test.ts).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { frameUrl } from "@scd/shared/map";
import { ASTRONAUTS, levelArt } from "./art";

const REPO = join(import.meta.dirname, "..", "..", "..", "..", "..");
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
const all = [...new Map(ASTRONAUTS.flatMap((id) => levelArt(id)).map((a) => [a.id, a])).values()];

describe("Colony Run's art", () => {
  it.each(all.map((a) => [a.id, a] as const))("%s matches its catalogue entry and every frame exists", (id, asset) => {
    const entry = byId.get(id);
    expect(entry, `catalogue has no ${id}`).toBeDefined();
    expect({
      path: `/${entry?.appPath?.replace(/^web\/player\/public\//, "")}`,
      frames: entry?.frames,
      anchor: entry?.anchor,
      displaySize: entry?.displaySize,
    }).toEqual({ path: asset.path, frames: asset.frames, anchor: [...asset.anchor], displaySize: [...asset.displaySize] });
    for (let n = 1; n <= asset.frames; n += 1) expect(existsSync(join(PUBLIC, frameUrl(asset, n))), frameUrl(asset, n)).toBe(true);
  });
});
