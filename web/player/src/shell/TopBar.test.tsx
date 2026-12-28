// @vitest-environment jsdom
// The top bar (UX5, UD6): Home, My progress and Settings as big picture buttons with their names, the screen it is on
// marked, and the child's avatar and name.
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it } from "vitest";
import { TopBar } from "./TopBar";

afterEach(cleanup);

function Where() {
  return <p data-where>{useLocation().pathname}</p>;
}

function at(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <TopBar me={{ avatarId: "avatar-01", nickname: "Star" }} />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
}

const where = () => document.querySelector("[data-where]")?.textContent;

describe("TopBar (UX5)", () => {
  it("has Home, My progress and Settings in a Main navigation, and the child's name", () => {
    at("/progress");
    const nav = screen.getByRole("navigation", { name: "Main" });
    const names = [...nav.querySelectorAll("button")].map((b) => b.textContent);
    expect(names).toEqual(["Home", "My progress", "Settings"]);
    expect(screen.getByRole("button", { name: "My progress" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("button", { name: "Home" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByText("Star")).toBeTruthy();
  });

  it("each button goes to its screen", () => {
    at("/home");
    act(() => screen.getByRole("button", { name: "Settings" }).click());
    expect(where()).toBe("/settings");
    act(() => screen.getByRole("button", { name: "My progress" }).click());
    expect(where()).toBe("/progress");
    act(() => screen.getByRole("button", { name: "Home" }).click());
    expect(where()).toBe("/home");
  });
});
