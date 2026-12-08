import { describe, expect, it } from "vitest";
import { hrefOf, NAV, navKeyOf, parseRoute, type Route } from "./routes";

describe("hash routes", () => {
  it.each<[string, Route]>([
    ["", { page: "activities" }],
    ["#", { page: "activities" }],
    ["#activities", { page: "activities" }],
    ["#activities/ph-0102", { page: "activity", id: "ph-0102" }],
    ["#speech", { page: "speech", id: null }],
    ["#speech/phoneme-sh", { page: "speech", id: "phoneme-sh" }],
    ["#bank", { page: "bank" }],
    ["#new-activity", { page: "new" }],
    ["#pictures", { page: "pictures", tab: "upload" }],
    ["#pictures/draw", { page: "pictures", tab: "draw" }],
    ["#pictures/library", { page: "pictures", tab: "library" }],
    ["#pictures/nonsense", { page: "pictures", tab: "upload" }],
    ["#levels", { page: "levels" }],
    ["#levels/zigzag", { page: "level", id: "zigzag" }],
    ["#versions", { page: "versions" }],
    ["#planets", { page: "levels" }], // LD22: planets became maps
    ["#nonsense", { page: "activities" }],
  ])("%s", (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  it("ignores IDs that are not key IDs instead of passing them to the API", () => {
    expect(parseRoute("#activities/..%2Fadmin")).toEqual({ page: "activities" });
    expect(parseRoute("#activities/PH-0102")).toEqual({ page: "activities" });
    expect(parseRoute(`#speech/${"a".repeat(41)}`)).toEqual({ page: "speech", id: null });
  });

  it("round-trips every route through its link", () => {
    const routes: Route[] = [
      { page: "activities" },
      { page: "activity", id: "ma-0101" },
      { page: "speech", id: null },
      { page: "speech", id: "phoneme-sh" },
      { page: "bank" },
      { page: "new" },
      { page: "pictures", tab: "upload" },
      { page: "pictures", tab: "draw" },
      { page: "pictures", tab: "library" },
      { page: "levels" },
      { page: "level", id: "zigzag" },
      { page: "versions" },
      { page: "games" },
    ];
    for (const route of routes) expect(parseRoute(hrefOf(route))).toEqual(route);
  });

  it("lights the list an edited activity or map belongs to, and every sidebar link opens its own page", () => {
    expect(navKeyOf({ page: "activity", id: "ph-0102" })).toBe("activities");
    expect(navKeyOf({ page: "level", id: "zigzag" })).toBe("levels");
    expect(navKeyOf({ page: "new" })).toBe("new");
    const items = NAV.flatMap((g) => g.items);
    for (const item of items) expect(navKeyOf(parseRoute(item.href))).toBe(item.key);
    // Every page of the admin is in the sidebar, once.
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    expect(items).toHaveLength(13); // MG2 added Games
  });
});
