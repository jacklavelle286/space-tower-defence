// Content-hashed art URLs (Phase 64, M6-01a; D10.1: "Hashed asset files are never deleted, so pinned runs keep
// working"). Every file under public/assets/ is also written to the build as `<name>-<8 hex>.<ext>`, the first 8 hex
// digits of its SHA-256, and the app gets a table from each plain path to its hashed one (the virtual module
// "virtual:scd-asset-urls", read by src/assetUrls.ts). The release uploads the hashed copies with an immutable cache
// header (scripts/release_manifest.py puts them in "hashed": they match Vite's `assets/<name>-<8>.<ext>` and are not
// files from public/), so a browser keeps them for a year, and a redrawn picture gets a new name instead of a stale
// copy. The plain files stay as they were (no-cache): pages already open, and anything that names a plain path
// directly (the CSS, the admin, game data from before this phase), still find them.
//
// Code and manifests keep naming plain paths ("/assets/common/nova-l1-idle-01.png"); `assetUrl` (@scd/shared/assets)
// turns one into the hashed URL. In development and tests the table is empty, so every path is itself.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, posix, relative, sep } from "node:path";
import type { Plugin } from "vite";

export const VIRTUAL_ID = "virtual:scd-asset-urls";
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
/** The kinds of art that are hashed: pictures. (Sounds come with Phase 66.) */
const HASHED_EXTENSIONS = new Set([".png", ".webp", ".svg"]);

export interface HashedAsset {
  /** The plain URL path, "/assets/common/nova-l1-idle-01.png". */
  readonly path: string;
  /** The hashed file's place in the build, "assets/common/nova-l1-idle-01-1a2b3c4d.png". */
  readonly fileName: string;
  readonly source: Uint8Array;
}

function* filesUnder(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* filesUnder(full);
    else if (entry.isFile()) yield full;
  }
}

/** Every picture under `publicDir`/assets with its hashed name, in path order. */
export function hashAssets(publicDir: string): HashedAsset[] {
  const root = join(publicDir, "assets");
  const out: HashedAsset[] = [];
  for (const file of filesUnder(root)) {
    const rel = relative(publicDir, file).split(sep).join(posix.sep);
    const dot = rel.lastIndexOf(".");
    const ext = dot > rel.lastIndexOf("/") ? rel.slice(dot) : "";
    if (!HASHED_EXTENSIONS.has(ext.toLowerCase())) continue;
    const source = readFileSync(file);
    const hash = createHash("sha256").update(source).digest("hex").slice(0, 8);
    out.push({ path: `/${rel}`, fileName: `${rel.slice(0, dot)}-${hash}${ext}`, source });
  }
  return out;
}

/** The table the app reads: plain path -> hashed URL path. */
export function urlTable(assets: readonly HashedAsset[]): Record<string, string> {
  return Object.fromEntries(assets.map((a) => [a.path, `/${a.fileName}`]));
}

/** The Vite plugin: in a build, the hashed copies and their table; when serving (development), an empty table. */
export function assetHashes(publicDir: string): Plugin {
  let building = false;
  let assets: HashedAsset[] = [];
  return {
    name: "scd-asset-hashes",
    configResolved(config) {
      building = config.command === "build";
      assets = building ? hashAssets(publicDir) : [];
    },
    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      return `export default ${JSON.stringify(urlTable(assets))};`;
    },
    generateBundle() {
      for (const asset of assets) this.emitFile({ type: "asset", fileName: asset.fileName, source: asset.source });
    },
  };
}
