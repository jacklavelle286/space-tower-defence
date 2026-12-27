import { describe, expect, it } from "vitest";
import { canonicalHash, hrefOf, NAV, navKeyOf, parseRoute, type Route } from "./routes";

describe("hash routes", () => {
  it.each<[string, Route]>([
    ["", { page: "home" }],
    ["#", { page: "home" }],
    ["#home", { page: "home" }],
    ["#activities", { page: "activities" }],
    ["#activities/ph-0102", { page: "activity", id: "ph-0102" }],
    ["#add-questions", { page: "add", tab: "write" }],
    ["#add-questions/ai", { page: "add", tab: "ai" }],
    ["#add-questions/nonsense", { page: "add", tab: "write" }],
    ["#speech", { page: "speech", id: null }],
    ["#speech/phoneme-sh", { page: "speech", id: "phoneme-sh" }],
    ["#bank", { page: "bank" }],
    ["#pictures", { page: "pictures", tab: "upload" }],
    ["#pictures/draw", { page: "pictures", tab: "draw" }],
    ["#pictures/library", { page: "pictures", tab: "library" }],
    ["#pictures/library/drafts", { page: "pictures", tab: "library", drafts: true }],
    ["#pictures/draw/drafts", { page: "pictures", tab: "draw" }],
    ["#pictures/nonsense", { page: "pictures", tab: "upload" }],
    ["#levels", { page: "levels" }],
    ["#levels/zigzag", { page: "level", id: "zigzag" }],
    ["#characters", { page: "characters", tab: "aliens" }],
    ["#characters/bosses", { page: "characters", tab: "bosses" }],
    ["#characters/astronauts", { page: "characters", tab: "astronauts" }],
    ["#versions", { page: "versions" }],
    ["#games", { page: "games" }],
    ["#nonsense", { page: "home" }],
  ])("%s", (hash, route) => {
    expect(parseRoute(hash)).toEqual(route);
  });

  // UX2: every address the admin had before still opens its page, now a tab of a merged page, and the address bar is
  // rewritten to the new one.
  it.each<[string, Route, string]>([
    ["#new-activity", { page: "add", tab: "write" }, "#add-questions"],
    ["#draft-questions", { page: "add", tab: "ai" }, "#add-questions/ai"],
    ["#aliens", { page: "characters", tab: "aliens" }, "#characters"],
    ["#bosses", { page: "characters", tab: "bosses" }, "#characters/bosses"],
    ["#astronauts", { page: "characters", tab: "astronauts" }, "#characters/astronauts"],
    ["#planets", { page: "levels" }, "#levels"], // LD22: planets became maps
    ["", { page: "home" }, "#home"],
  ])("the old address '%s' opens its new page", (hash, route, address) => {
    expect(parseRoute(hash)).toEqual(route);
    expect(canonicalHash(hash)).toBe(address);
  });

  it("leaves a page's own address as it is", () => {
    for (const hash of ["#home", "#activities/ph-0102", "#characters/bosses", "#pictures/library/drafts", "#levels/zigzag"]) {
      expect(canonicalHash(hash)).toBeNull();
    }
  });

  it("ignores IDs that are not key IDs instead of passing them to the API", () => {
    expect(parseRoute("#activities/..%2Fadmin")).toEqual({ page: "activities" });
    expect(parseRoute("#activities/PH-0102")).toEqual({ page: "activities" });
    expect(parseRoute(`#speech/${"a".repeat(41)}`)).toEqual({ page: "speech", id: null });
  });

  it("round-trips every route through its link", () => {
    const routes: Route[] = [
      { page: "home" },
      { page: "activities" },
      { page: "activity", id: "ma-0101" },
      { page: "add", tab: "write" },
      { page: "add", tab: "ai" },
      { page: "publish" },
      { page: "speech", id: null },
      { page: "speech", id: "phoneme-sh" },
      { page: "bank" },
      { page: "pictures", tab: "upload" },
      { page: "pictures", tab: "draw" },
      { page: "pictures", tab: "library" },
      { page: "pictures", tab: "library", drafts: true },
      { page: "levels" },
      { page: "level", id: "zigzag" },
      { page: "characters", tab: "aliens" },
      { page: "characters", tab: "bosses" },
      { page: "characters", tab: "astronauts" },
      { page: "versions" },
      { page: "games" },
    ];
    for (const route of routes) expect(parseRoute(hrefOf(route))).toEqual(route);
  });

  it("lights the list an edited activity or map belongs to, and every sidebar link opens its own page", () => {
    expect(navKeyOf({ page: "activity", id: "ph-0102" })).toBe("activities");
    expect(navKeyOf({ page: "level", id: "zigzag" })).toBe("levels");
    expect(navKeyOf({ page: "add", tab: "ai" })).toBe("add");
    expect(navKeyOf({ page: "characters", tab: "astronauts" })).toBe("characters");
    const items = NAV.flatMap((g) => g.items);
    for (const item of items) expect(navKeyOf(parseRoute(item.href))).toBe(item.key);
    // Every page of the admin is in the sidebar, once: Home and ten links in four groups (13 before UX2).
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
    expect(items).toHaveLength(11);
    expect(NAV.filter((g) => g.heading !== null).map((g) => g.heading)).toEqual(["Questions", "Pictures and sound", "Tower defence", "Mini games"]);
  });
});

describe("All questions' filters in the address (UX3)", () => {
  it("keeps the query on All questions, and only there", () => {
    expect(parseRoute("#activities?subject=maths")).toEqual({ page: "activities" });
    expect(canonicalHash("#activities?subject=maths&search=add")).toBeNull();
    expect(canonicalHash("#bank?x=1")).toBe("#bank");
    expect(parseRoute("#activities/ph-0102?x=1")).toEqual({ page: "activity", id: "ph-0102" });
  });
});
