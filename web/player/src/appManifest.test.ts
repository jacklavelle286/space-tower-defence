// The web app manifest (Phase 66b, D10.10): "Add to Home screen" on a phone or tablet gets the game's name and the
// drawn app icons. Checked here: the file parses, each icon it names exists at the size it states, and the page
// links the manifest.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PUBLIC = new URL("../public/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("site.webmanifest", PUBLIC), "utf8")) as {
  name: string;
  short_name: string;
  start_url: string;
  display: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

/** A PNG's width and height, from its IHDR chunk (bytes 16 to 23). */
function pngSize(bytes: Buffer): string {
  expect(bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

describe("the web app manifest", () => {
  it("names the game and opens it at the start", () => {
    expect(manifest.name).toBe("Space Colony Defence");
    expect(manifest.short_name.length).toBeLessThanOrEqual(12); // fits under a home-screen icon
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
  });

  it("names the drawn app icons, each at the size it says, with a 192 and a 512 and a maskable one", () => {
    for (const icon of manifest.icons) {
      expect(icon.src).toMatch(/^\/assets\/ui\/app-icon-\d+\.png$/);
      expect(pngSize(readFileSync(new URL(`.${icon.src}`, PUBLIC))), icon.src).toBe(icon.sizes);
    }
    expect(manifest.icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("is linked from the page", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    expect(html).toContain('<link rel="manifest" href="/site.webmanifest" />');
  });
});
