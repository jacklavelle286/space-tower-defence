// Art URLs (Phase 64): code and manifests name the plain path of a picture ("/assets/common/nova-l1-idle-01.png");
// `assetUrl` gives the URL to load. The player's build registers its table of content-hashed copies at start-up
// (web/player/assetHashes.ts, src/assetUrls.ts), so a picture is cached for good and a redrawn one gets a new name.
// With no table (development, tests, the admin) and for a path the table does not list (a library picture under
// /pictures/, a file added after the build), the path is the URL.

let table: Readonly<Record<string, string>> = {};

/** The build's table, plain path -> hashed path. Called once, before anything is drawn. */
export function setAssetUrls(urls: Readonly<Record<string, string>>): void {
  table = { ...urls };
}

/** The URL to load for a plain asset path. */
export function assetUrl(path: string): string {
  return Object.hasOwn(table, path) ? (table[path] as string) : path;
}
