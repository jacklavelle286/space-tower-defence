// The admin's pages and their addresses. Hash routes (`#home`, `#activities`, `#activities/ph-0102`,
// `#add-questions/ai`, `#speech/phoneme-sh`, `#bank`, `#pictures/draw`, `#levels/zigzag`, `#characters/bosses`,
// `#versions`, `#games`): the site is static files behind CloudFront, so a hash needs no server rewrite, and each page
// has a link that can go into review notes. Back and Forward work because the app follows `hashchange`.
//
// UX2 (ADR-0063): Home is the first page; Write a question and Draft with AI became the tabs of Add questions, and
// Aliens, Bosses and Astronauts the tabs of Characters. Every older address still opens its page and tab
// (`#new-activity`, `#draft-questions`, `#aliens`, `#bosses`, `#astronauts`, `#planets`), and the address bar is then
// rewritten to the new one (canonicalHash).
//
// UX3: All questions keeps its filters in the address (`#activities?subject=maths&q=add`), so Back from a question
// returns to the same view. Only that page keeps a query; the list page reads and writes it (activityList.ts).

export type Route =
  | { readonly page: "home" }
  | { readonly page: "activities" }
  | { readonly page: "activity"; readonly id: string }
  | { readonly page: "add"; readonly tab: AddTab }
  | { readonly page: "publish" }
  | { readonly page: "speech"; readonly id: string | null }
  | { readonly page: "bank" }
  | { readonly page: "pictures"; readonly tab: PictureTab; readonly drafts?: true }
  | { readonly page: "levels" }
  | { readonly page: "level"; readonly id: string }
  | { readonly page: "versions" }
  | { readonly page: "characters"; readonly tab: CharacterTab }
  | { readonly page: "games" };

/** The Pictures page's tabs (Phases 42a and 42b). The library can open showing drafts only (Home's link, UX2). */
export const PICTURE_TABS = ["upload", "draw", "library"] as const;
export type PictureTab = (typeof PICTURE_TABS)[number];

/** Add questions' tabs (UX2): write one by hand, or draft some with AI. */
export const ADD_TABS = ["write", "ai"] as const;
export type AddTab = (typeof ADD_TABS)[number];

/** Characters' tabs (UX2). */
export const CHARACTER_TABS = ["aliens", "bosses", "astronauts"] as const;
export type CharacterTab = (typeof CHARACTER_TABS)[number];

/** Key IDs (spine S9.5). Anything else in the address is ignored rather than passed to the API. */
const ID = /^[a-z0-9-]{1,40}$/u;

/** The address without its query, and the query (after "?"), or "" when there is none. */
export function splitQuery(hash: string): [string, string] {
  const at = hash.indexOf("?");
  return at === -1 ? [hash, ""] : [hash.slice(0, at), hash.slice(at + 1)];
}

export function parseRoute(hash: string): Route {
  const [page = "", id, more] = splitQuery(hash)[0].replace(/^#/u, "").split("/");
  const goodId = id !== undefined && ID.test(id) ? id : null;
  switch (page) {
    case "home":
      return { page: "home" };
    case "speech":
      return { page: "speech", id: goodId };
    case "bank":
      return { page: "bank" };
    case "pictures": {
      const tab = PICTURE_TABS.find((t) => t === id) ?? "upload";
      return tab === "library" && more === "drafts" ? { page: "pictures", tab, drafts: true } : { page: "pictures", tab };
    }
    case "add-questions":
      return { page: "add", tab: ADD_TABS.find((t) => t === id) ?? "write" };
    case "new-activity":
      return { page: "add", tab: "write" }; // before UX2: its own page
    case "draft-questions":
      return { page: "add", tab: "ai" }; // YG3: AI drafting; a tab of Add questions since UX2
    case "publish-drafts":
      return { page: "publish" }; // YG3: review and publish drafts in one go
    case "levels":
      return goodId === null ? { page: "levels" } : { page: "level", id: goodId };
    case "versions":
      return { page: "versions" };
    case "planets":
      return { page: "levels" }; // LD22 (ADR-0043): planets became maps; an old link opens Maps
    case "characters":
      return { page: "characters", tab: CHARACTER_TABS.find((t) => t === id) ?? "aliens" };
    case "aliens":
    case "bosses": // AB4
    case "astronauts": // AS3
      return { page: "characters", tab: page }; // their own pages before UX2
    case "games":
      return { page: "games" }; // MG2: the game registry
    case "activities":
      return goodId === null ? { page: "activities" } : { page: "activity", id: goodId };
    default:
      return { page: "home" }; // UX2: "What needs you" (the question list before)
  }
}

/** The address to show for `hash` when it is an older or loose spelling of a page (`#aliens`, `#new-activity`, an
 * empty hash), or null when it is already the page's own. The app replaces the address with it, without a new history
 * entry, so a bookmark or a note with an old link still works and the bar then shows where the operator is. */
export function canonicalHash(hash: string): string | null {
  const [path, query] = splitQuery(hash);
  const route = parseRoute(path);
  const own = hrefOf(route) + (route.page === "activities" && query !== "" ? `?${query}` : "");
  const given = hash.startsWith("#") ? hash : `#${hash}`;
  return given === own ? null : own;
}

export function hrefOf(route: Route): string {
  switch (route.page) {
    case "home":
      return "#home";
    case "activities":
      return "#activities";
    case "activity":
      return `#activities/${route.id}`;
    case "speech":
      return route.id === null ? "#speech" : `#speech/${route.id}`;
    case "bank":
      return "#bank";
    case "add":
      return route.tab === "write" ? "#add-questions" : `#add-questions/${route.tab}`;
    case "publish":
      return "#publish-drafts";
    case "pictures":
      if (route.drafts === true) return "#pictures/library/drafts";
      return route.tab === "upload" ? "#pictures" : `#pictures/${route.tab}`;
    case "levels":
      return "#levels";
    case "level":
      return `#levels/${route.id}`;
    case "versions":
      return "#versions";
    case "characters":
      return route.tab === "aliens" ? "#characters" : `#characters/${route.tab}`;
    case "games":
      return "#games";
  }
}

/**
 * The sidebar. Regrouped twice at the owner's ask: 2026-12-07 ("sort out the navigation on the side bar, as it's not
 * very intuitive": every page got its own link), and UX2 (ADR-0063, 2026-12-09): 13 links became 10 under Home, by
 * merging the pages that do one job (Write a question and Draft with AI into Add questions; Aliens, Bosses and
 * Astronauts into Characters) and giving the mini games their own group.
 */
export type NavKey =
  | "home"
  | "activities"
  | "add"
  | "publish"
  | "bank"
  | "pictures"
  | "speech"
  | "levels"
  | "characters"
  | "versions"
  | "games";

export interface NavItem {
  readonly key: NavKey;
  readonly label: string;
  readonly href: string;
}

export interface NavGroup {
  /** null for the links above the groups (Home). */
  readonly heading: string | null;
  readonly items: readonly NavItem[];
}

export const NAV: readonly NavGroup[] = [
  { heading: null, items: [{ key: "home", label: "Home", href: hrefOf({ page: "home" }) }] },
  {
    heading: "Questions",
    items: [
      { key: "activities", label: "All questions", href: hrefOf({ page: "activities" }) },
      { key: "add", label: "Add questions", href: hrefOf({ page: "add", tab: "write" }) },
      { key: "publish", label: "Review and publish", href: hrefOf({ page: "publish" }) }, // YG3
      { key: "bank", label: "Question bank", href: hrefOf({ page: "bank" }) },
    ],
  },
  {
    heading: "Pictures and sound",
    items: [
      { key: "pictures", label: "Pictures", href: hrefOf({ page: "pictures", tab: "upload" }) },
      { key: "speech", label: "Speech", href: hrefOf({ page: "speech", id: null }) },
    ],
  },
  {
    heading: "Tower defence",
    items: [
      { key: "levels", label: "Maps", href: hrefOf({ page: "levels" }) }, // LD22: maps instead of planets
      { key: "characters", label: "Characters", href: hrefOf({ page: "characters", tab: "aliens" }) },
      { key: "versions", label: "Versions", href: hrefOf({ page: "versions" }) },
    ],
  },
  {
    heading: "Mini games",
    items: [{ key: "games", label: "Games", href: hrefOf({ page: "games" }) }], // MG2: the game registry
  },
];

/** The sidebar link a route lights up: its own, or for an activity or a map being edited, the list it came from. */
export function navKeyOf(route: Route): NavKey {
  if (route.page === "activity") return "activities";
  if (route.page === "level") return "levels";
  return route.page;
}
