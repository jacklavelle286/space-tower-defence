// The admin's pages and their addresses. Hash routes (`#activities`, `#activities/ph-0102`, `#new-activity`,
// `#speech/phoneme-sh`, `#bank`, `#pictures/draw`, `#levels/zigzag`, `#versions`, `#games`): the site is static files behind CloudFront, so a hash needs no server rewrite, and
// each page has a link that can go into review notes. Back and Forward work because the app follows `hashchange`.

export type Route =
  | { readonly page: "activities" }
  | { readonly page: "activity"; readonly id: string }
  | { readonly page: "new" }
  | { readonly page: "drafts" }
  | { readonly page: "publish" }
  | { readonly page: "speech"; readonly id: string | null }
  | { readonly page: "bank" }
  | { readonly page: "pictures"; readonly tab: PictureTab }
  | { readonly page: "levels" }
  | { readonly page: "level"; readonly id: string }
  | { readonly page: "versions" }
  | { readonly page: "aliens" }
  | { readonly page: "bosses" }
  | { readonly page: "astronauts" }
  | { readonly page: "games" };

/** The Pictures page's tabs (Phases 42a and 42b). */
export const PICTURE_TABS = ["upload", "draw", "library"] as const;
export type PictureTab = (typeof PICTURE_TABS)[number];

/** Key IDs (spine S9.5). Anything else in the address is ignored rather than passed to the API. */
const ID = /^[a-z0-9-]{1,40}$/u;

export function parseRoute(hash: string): Route {
  const [page = "", id] = hash.replace(/^#/u, "").split("/");
  const goodId = id !== undefined && ID.test(id) ? id : null;
  switch (page) {
    case "speech":
      return { page: "speech", id: goodId };
    case "bank":
      return { page: "bank" };
    case "pictures":
      return { page: "pictures", tab: PICTURE_TABS.find((t) => t === id) ?? "upload" };
    case "new-activity":
      return { page: "new" };
    case "draft-questions":
      return { page: "drafts" }; // YG3: AI drafting
    case "publish-drafts":
      return { page: "publish" }; // YG3: review and publish drafts in one go
    case "levels":
      return goodId === null ? { page: "levels" } : { page: "level", id: goodId };
    case "versions":
      return { page: "versions" };
    case "planets":
      return { page: "levels" }; // LD22 (ADR-0043): planets became maps; an old link opens Maps
    case "aliens":
      return { page: "aliens" };
    case "bosses":
      return { page: "bosses" }; // AB4: under the Aliens tab
    case "astronauts":
      return { page: "astronauts" }; // AS3: under the Aliens tab
    case "games":
      return { page: "games" }; // MG2: the game registry
    case "activities":
      return goodId === null ? { page: "activities" } : { page: "activity", id: goodId };
    default:
      return { page: "activities" }; // the home page: the activity list (D §D8.1 A2)
  }
}

export function hrefOf(route: Route): string {
  switch (route.page) {
    case "activities":
      return "#activities";
    case "activity":
      return `#activities/${route.id}`;
    case "speech":
      return route.id === null ? "#speech" : `#speech/${route.id}`;
    case "bank":
      return "#bank";
    case "new":
      return "#new-activity";
    case "drafts":
      return "#draft-questions";
    case "publish":
      return "#publish-drafts";
    case "pictures":
      return route.tab === "upload" ? "#pictures" : `#pictures/${route.tab}`;
    case "levels":
      return "#levels";
    case "level":
      return `#levels/${route.id}`;
    case "versions":
      return "#versions";
    case "aliens":
      return "#aliens";
    case "bosses":
      return "#bosses";
    case "astronauts":
      return "#astronauts";
    case "games":
      return "#games";
  }
}

/**
 * The sidebar (owner, 2026-12-07: "sort out the navigation on the side bar, as it's not very intuitive"). Every page
 * has its own link, grouped by the job: the questions children answer, the sound and pictures they use, and the game.
 * Before, six links reached fourteen pages: New activity, AI drafts and Publish drafts were buttons on Activities,
 * Bosses and Astronauts small links on Aliens (whose link they lit up), and Versions a link inside a level's Publish tab.
 */
export type NavKey =
  | "activities"
  | "new"
  | "drafts"
  | "publish"
  | "bank"
  | "speech"
  | "pictures"
  | "levels"
  | "versions"
  | "aliens"
  | "bosses"
  | "astronauts"
  | "games";

export interface NavItem {
  readonly key: NavKey;
  readonly label: string;
  readonly href: string;
}

export interface NavGroup {
  readonly heading: string;
  readonly items: readonly NavItem[];
}

export const NAV: readonly NavGroup[] = [
  {
    heading: "Questions",
    items: [
      { key: "activities", label: "All questions", href: hrefOf({ page: "activities" }) },
      { key: "new", label: "Write a question", href: hrefOf({ page: "new" }) },
      { key: "drafts", label: "Draft with AI", href: hrefOf({ page: "drafts" }) }, // YG3
      { key: "publish", label: "Review and publish", href: hrefOf({ page: "publish" }) }, // YG3
      { key: "bank", label: "Question bank", href: hrefOf({ page: "bank" }) },
    ],
  },
  {
    heading: "Sound and pictures",
    items: [
      { key: "speech", label: "Speech", href: hrefOf({ page: "speech", id: null }) },
      { key: "pictures", label: "Pictures", href: hrefOf({ page: "pictures", tab: "upload" }) },
    ],
  },
  {
    heading: "The game",
    items: [
      { key: "levels", label: "Maps", href: hrefOf({ page: "levels" }) }, // LD22: maps instead of planets
      { key: "versions", label: "Versions", href: hrefOf({ page: "versions" }) },
      { key: "aliens", label: "Aliens", href: hrefOf({ page: "aliens" }) },
      { key: "bosses", label: "Bosses", href: hrefOf({ page: "bosses" }) }, // AB4
      { key: "astronauts", label: "Astronauts", href: hrefOf({ page: "astronauts" }) }, // AS3
      { key: "games", label: "Games", href: hrefOf({ page: "games" }) }, // MG2: the game registry
    ],
  },
];

/** The sidebar link a route lights up: its own, or for an activity or a map being edited, the list it came from. */
export function navKeyOf(route: Route): NavKey {
  if (route.page === "activity") return "activities";
  if (route.page === "level") return "levels";
  return route.page;
}
