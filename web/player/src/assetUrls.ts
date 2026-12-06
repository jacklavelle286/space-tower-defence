// The build's table of content-hashed art (Phase 64, ../assetHashes.ts). main.tsx registers it before the first
// render; every assetUrl call is made while drawing, never at import, so nothing reads the table before this. Empty in
// development, so every picture loads from its plain path.
import { setAssetUrls } from "@scd/shared/assets";
import urls from "virtual:scd-asset-urls";

export function registerAssetUrls(): void {
  setAssetUrls(urls);
}
