// @vitest-environment jsdom
// The shell (Phase 35): the guard runs on the stored token BEFORE any admin request, navigation is links, and the
// server's refusals (403 FORBIDDEN, gateway 401) win over what the claims said. fetch is faked: /config.json and
// /api/admin/* answer from the tables below, and every request is recorded.
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { BANK } from "./testing/bank";
import { CONFIG, operatorToken, playerToken } from "./testing/tokens";

const TOKEN_KEY = "scd-admin-token";

const SUMMARY = {
  activityId: "ph-0102",
  title: "Which letters make /sh/?",
  subject: "phonics",
  topicId: "phonics-gpc-consonant-digraphs",
  rewardCategory: "NORMAL",
  interactionType: "MULTIPLE_CHOICE",
  authoringMode: "FIXED",
  state: "PUBLISHED",
  publishedVersion: "v-0001",
  minAge: 5,
  maxAge: 6,
  updatedAt: "2026-11-15T10:00:00Z",
};

const VIEW = {
  header: { ...SUMMARY, fromDraftRevision: 0 },
  draft: {
    definition: {
      activityId: "ph-0102",
      title: SUMMARY.title,
      subject: "phonics",
      topicId: SUMMARY.topicId,
      minAge: 5,
      maxAge: 6,
      interactionType: "MULTIPLE_CHOICE",
      authoringMode: "FIXED",
      rewardCategory: "NORMAL",
      audioRequirement: "REQUIRED",
      prompt: { text: "Listen. Which letters make this sound?" },
      activityPayload: { optionStyle: "GRAPHEME", options: [{ id: "a", text: "s" }, { id: "b", text: "sh" }] },
      answerSpecification: { accepted: ["b"] },
    },
    draftRevision: 0,
    updatedAt: SUMMARY.updatedAt,
  },
  versions: [],
};

let calls: string[] = [];
let apiStatus = 200;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  calls = [];
  apiStatus = 200;
  window.history.replaceState(null, "", "/");
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string) => {
      if (input === "/config.json") return Promise.resolve(json(CONFIG));
      calls.push(input);
      if (apiStatus === 403) return Promise.resolve(json({ error: { code: "FORBIDDEN", message: "x" } }, 403));
      if (apiStatus === 401) return Promise.resolve(json({ message: "Unauthorized" }, 401));
      if (input.startsWith("/api/admin/activities?")) return Promise.resolve(json({ items: [SUMMARY], nextCursor: null }));
      if (input === "/api/admin/activities/ph-0102") return Promise.resolve(json(VIEW));
      if (input.startsWith("/api/admin/speech-definitions?")) return Promise.resolve(json({ items: [], nextCursor: null }));
      if (input === "/api/admin/bank-status") return Promise.resolve(json(BANK));
      return Promise.resolve(json({ error: { code: "NOT_FOUND" } }, 404));
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

function signedInAs(token: string, hash = "") {
  window.sessionStorage.setItem(TOKEN_KEY, token);
  if (hash !== "") window.history.replaceState(null, "", `/${hash}`);
  render(<App />);
}

const goTo = (hash: string) =>
  act(() => {
    window.history.replaceState(null, "", `/${hash}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });

describe("route guard", () => {
  it("shows a player account 'not authorised' and sends no admin request", async () => {
    signedInAs(playerToken());
    expect(await screen.findByRole("heading", { name: "Not authorised" })).toBeTruthy();
    expect(screen.getByText(/Player accounts sign in to the game/u)).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(calls).toEqual([]);
  });

  it("shows an operator outside the admin group 'not authorised' and sends no admin request", async () => {
    signedInAs(operatorToken(["viewers"]));
    expect(await screen.findByText("This account can't use the content admin.")).toBeTruthy();
    expect(screen.getByText(/not in the admin group/u)).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it("switches to 'not authorised' when the server answers 403 FORBIDDEN", async () => {
    apiStatus = 403;
    signedInAs(operatorToken());
    expect(await screen.findByRole("heading", { name: "Not authorised" })).toBeTruthy();
    expect(screen.getByText(/The server refused this account/u)).toBeTruthy();
  });

  it("asks for a new sign-in when the gateway answers 401", async () => {
    apiStatus = 401;
    signedInAs(operatorToken());
    expect(await screen.findByText("Your sign-in has expired. Sign in again.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeTruthy();
    expect(window.sessionStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe("staying signed in (ADR-0042)", () => {
  it("renews from a trusted browser's refresh token on opening, with no sign-in", async () => {
    window.localStorage.setItem("scd-admin-refresh", "r1");
    const fallback = vi.mocked(fetch).getMockImplementation();
    vi.mocked(fetch).mockImplementation(((input: string, init?: RequestInit) =>
      input === `https://${CONFIG.authDomain}/oauth2/token`
        ? Promise.resolve(json({ access_token: operatorToken(), refresh_token: "r2" }))
        : fallback?.(input, init)) as typeof fetch);
    window.history.replaceState(null, "", "/#activities");
    render(<App />);
    expect(await screen.findByRole("table")).toBeTruthy();
    expect(window.localStorage.getItem("scd-admin-refresh")).toBe("r2");
  });

  it("offers Trust this browser on the sign-in page, ticked again for a browser that was trusted", async () => {
    window.localStorage.setItem("scd-admin-trusted", "1");
    render(<App />);
    const box = (await screen.findByLabelText(/Trust this browser for 30 days/u)) as HTMLInputElement;
    expect(box.checked).toBe(true);
  });
});

describe("shell", () => {
  it("opens on Home, What needs you, with each card linking to its page (UX2)", async () => {
    signedInAs(operatorToken());
    expect(await screen.findByRole("heading", { level: 1, name: "Home" })).toBeTruthy();
    expect(window.location.hash).toBe("#home"); // the empty address is rewritten to Home's
    expect(screen.getByRole("heading", { level: 2, name: "What needs you" })).toBeTruthy();
    const card = screen.getByRole("heading", { level: 3, name: "Questions to publish" }).closest("li");
    if (card === null) throw new Error("the card is a list item");
    // The one question in the fake list is published, so nothing is waiting.
    expect(await within(card).findByText("No draft questions are waiting.")).toBeTruthy();
    expect(within(card).getByRole("link", { name: "Review and publish" }).getAttribute("href")).toBe("#publish-drafts");
    expect(calls).toContain("/api/admin/activities?limit=200");
    expect(calls).toContain("/api/admin/bank-status");
    // A read that fails leaves its own card saying so, and the others showing.
    const maps = screen.getByRole("heading", { level: 3, name: "Maps" }).closest("li");
    if (maps === null) throw new Error("the card is a list item");
    expect(await within(maps).findByText(/This did not load/u)).toBeTruthy();
  });

  it("opens the activity list with state, type, subject and ages", async () => {
    signedInAs(operatorToken(), "#activities");
    const table = await screen.findByRole("table");
    const row = within(table).getByRole("row", { name: /ph-0102/u });
    for (const text of ["phonics", "Reception–Year 1", "multiple choice", "published", "fixed"]) {
      expect(within(row).getByText(text)).toBeTruthy();
    }
    expect(calls).toEqual(["/api/admin/activities?limit=200"]);
  });

  it("navigates with links and marks the current page", async () => {
    signedInAs(operatorToken());
    const nav = await screen.findByRole("navigation", { name: "Admin pages" });
    // Home, then ten links in four groups by job (UX2; 13 links in three groups before).
    expect(within(nav).getAllByRole("heading").map((h) => h.textContent)).toEqual(["Questions", "Pictures and sound", "Tower defence", "Mini games"]);
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => a.textContent)).toEqual([
      "Home",
      "All questions",
      "Add questions",
      "Review and publish",
      "Question bank",
      "Pictures",
      "Speech",
      "Maps",
      "Characters",
      "Versions",
      "Games",
    ]);
    expect(within(within(nav).getByRole("list", { name: "Tower defence" })).getAllByRole("link")).toHaveLength(3);
    expect(within(nav).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBe("page");

    await goTo("#bank");
    expect(screen.getByRole("heading", { name: "Question bank" })).toBeTruthy();
    expect(within(nav).getByRole("link", { name: "Question bank" }).getAttribute("aria-current")).toBe("page");
    expect(await screen.findByRole("article", { name: /Reception/u })).toBeTruthy();
    expect(calls).toContain("/api/admin/bank-status"); // R30 (Phase 42)

    await goTo("#speech");
    await waitFor(() => expect(calls).toContain("/api/admin/speech-definitions?limit=200"));
  });

  it("opens one activity from its link and goes back to the list", async () => {
    signedInAs(operatorToken(), "#activities");
    const link = await screen.findByRole("link", { name: "ph-0102" });
    expect(link.getAttribute("href")).toBe("#activities/ph-0102");
    await goTo("#activities/ph-0102");
    expect(await screen.findByDisplayValue("Listen. Which letters make this sound?")).toBeTruthy();
    expect(calls).toContain("/api/admin/activities/ph-0102");
    expect(screen.getByRole("link", { name: "← All questions" }).getAttribute("href")).toBe("#activities");
  });

  it("opens Add questions from the list or the sidebar, and an old Write a question link still lands there (UX2)", async () => {
    signedInAs(operatorToken(), "#activities");
    const nav = await screen.findByRole("navigation", { name: "Admin pages" });
    const link = await within(screen.getByRole("main")).findByRole("link", { name: "Write a question" });
    expect(link.getAttribute("href")).toBe("#add-questions");
    expect(within(nav).getByRole("link", { name: "Add questions" }).getAttribute("href")).toBe("#add-questions");
    await goTo("#new-activity");
    expect(screen.getByRole("heading", { level: 1, name: "Add questions" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Write a question" })).toBeTruthy();
    expect(window.location.hash).toBe("#add-questions");
    const tabs = screen.getByRole("navigation", { name: "Ways to add questions" });
    expect(within(tabs).getByRole("link", { name: "Write one" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "Add questions" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "All questions" }).getAttribute("aria-current")).toBeNull();
    await goTo("#draft-questions");
    expect(screen.getByRole("heading", { level: 2, name: "Draft questions with AI" })).toBeTruthy();
    expect(window.location.hash).toBe("#add-questions/ai");
    const aiTabs = screen.getByRole("navigation", { name: "Ways to add questions" }); // each tab is its own page
    expect(within(aiTabs).getByRole("link", { name: "Draft with AI" }).getAttribute("aria-current")).toBe("page");
  });

  it("marks the list an edited activity belongs to, and Characters for an old Bosses link (UX2)", async () => {
    signedInAs(operatorToken());
    const nav = await screen.findByRole("navigation", { name: "Admin pages" });
    await goTo("#activities/ph-0102");
    expect(within(nav).getByRole("link", { name: "All questions" }).getAttribute("aria-current")).toBe("page");
    await goTo("#bosses");
    await waitFor(() => expect(within(nav).getByRole("link", { name: "Characters" }).getAttribute("aria-current")).toBe("page"));
    expect(window.location.hash).toBe("#characters/bosses");
    const tabs = await screen.findByRole("navigation", { name: "Kinds of character" });
    expect(within(tabs).getByRole("link", { name: "Bosses" }).getAttribute("aria-current")).toBe("page");
    expect(within(tabs).getByRole("link", { name: "Aliens" }).getAttribute("aria-current")).toBeNull();
  });
});
