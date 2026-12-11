// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REMOTE_BUTTON_EVENT } from "./controls";
import { runCommand } from "./drive";

// jsdom does no layout: each element's box comes from its data-box="left top" (100 x 40), and only elements with one
// count as shown.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (this: HTMLElement) {
    return (this.dataset.box === undefined ? [] : [{}]) as unknown as DOMRectList;
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const [left = 0, top = 0] = (this.dataset.box ?? "0 0").split(" ").map(Number);
    return { left, top, width: 100, height: 40, right: left + 100, bottom: top + 40, x: left, y: top, toJSON: () => ({}) } as DOMRect;
  });
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

const move = (direction: "up" | "down" | "left" | "right") => runCommand({ kind: "move", direction });
const button = (b: "a" | "b" | "z") => runCommand({ kind: "button", button: b });
const focusedId = () => document.activeElement?.id;

describe("runCommand (WR1)", () => {
  it("the first move highlights the first control; then moves go by direction", () => {
    document.body.innerHTML = `
      <button id="one" data-box="0 0">One</button><button id="two" data-box="120 0">Two</button>
      <button id="below" data-box="0 100">Below</button><button id="hidden">Not shown</button>`;
    move("right");
    expect(focusedId()).toBe("one");
    move("right");
    expect(focusedId()).toBe("two");
    move("down");
    expect(focusedId()).toBe("below");
    move("down");
    expect(focusedId()).toBe("below"); // nothing further down
  });

  it("A presses the highlighted button; B sends Esc to what has the focus", () => {
    document.body.innerHTML = `<button id="go" data-box="0 0">Go</button>`;
    const clicked = vi.fn();
    const escaped = vi.fn();
    const go = document.getElementById("go") as HTMLButtonElement;
    go.addEventListener("click", clicked);
    document.addEventListener("keydown", (e) => e.key === "Escape" && escaped());
    go.focus();
    button("a");
    button("b");
    expect(clicked).toHaveBeenCalledOnce();
    expect(escaped).toHaveBeenCalledOnce();
  });

  it("A with nothing highlighted shows the highlight instead of pressing", () => {
    document.body.innerHTML = `<button id="go" data-box="0 0">Go</button>`;
    const clicked = vi.fn();
    document.getElementById("go")?.addEventListener("click", clicked);
    button("a");
    expect(focusedId()).toBe("go");
    expect(clicked).not.toHaveBeenCalled();
  });

  it("a screen's own arrow keys win: the remote moves only when no handler took the key", () => {
    document.body.innerHTML = `<button id="pad1" data-box="0 0">1</button><button id="pad2" data-box="500 500">2</button><button id="near" data-box="120 0">near</button>`;
    const pad1 = document.getElementById("pad1") as HTMLButtonElement;
    pad1.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight") return;
      e.preventDefault();
      document.getElementById("pad2")?.focus();
    });
    pad1.focus();
    move("right");
    expect(focusedId()).toBe("pad2");
  });

  it("A sends Enter first: a handler that takes it (dropping the Comet Burst) stops the click", () => {
    document.body.innerHTML = `<button id="pad" data-box="0 0">Pad</button>`;
    const clicked = vi.fn();
    const pad = document.getElementById("pad") as HTMLButtonElement;
    pad.addEventListener("click", clicked);
    document.addEventListener("keydown", (e) => e.key === "Enter" && e.preventDefault(), { once: true });
    pad.focus();
    button("a");
    expect(clicked).not.toHaveBeenCalled();
  });

  it("the highlight stays inside an open dialog", () => {
    document.body.innerHTML = `
      <button id="behind" data-box="0 0">Behind</button>
      <div aria-modal="true"><button id="keep" data-box="0 100">Keep</button><button id="send" data-box="120 100">Send</button></div>`;
    (document.getElementById("behind") as HTMLButtonElement).focus();
    move("up");
    expect(focusedId()).toBe("keep");
    move("up");
    expect(focusedId()).toBe("keep");
    move("right");
    expect(focusedId()).toBe("send");
  });

  it("on an answer choice (role radio, whose arrows go round the choices) the remote moves by position", () => {
    document.body.innerHTML = `
      <button id="play" data-box="0 0">Play</button>
      <div role="radiogroup"><button id="c1" role="radio" data-box="0 100">ch</button><button id="c2" role="radio" tabindex="-1" data-box="120 100">sh</button></div>
      <button id="check" data-box="0 200">Check</button>`;
    const group = document.querySelector('[role="radiogroup"]') as HTMLElement;
    group.addEventListener("keydown", (e) => e.preventDefault()); // takes every arrow, as the radio pattern does
    (document.getElementById("c1") as HTMLButtonElement).focus();
    move("down");
    expect(focusedId()).toBe("check");
    move("up");
    move("right");
    expect(focusedId()).toBe("c2"); // a choice out of the Tab order is still reached
    move("up");
    expect(focusedId()).toBe("play");
  });

  it("a button out of the Tab order (tabindex -1) is left out, as Tab leaves it out", () => {
    document.body.innerHTML = `<button id="one" data-box="0 0">One</button><button id="cell" tabindex="-1" data-box="120 0">Cell</button>`;
    (document.getElementById("one") as HTMLButtonElement).focus();
    move("right");
    expect(focusedId()).toBe("one");
  });

  it("A ticks a checkbox and chooses a radio button", () => {
    document.body.innerHTML = `<input id="box" type="checkbox" data-box="0 0" /><input id="r1" name="r" type="radio" data-box="0 100" />`;
    (document.getElementById("box") as HTMLInputElement).focus();
    button("a");
    expect((document.getElementById("box") as HTMLInputElement).checked).toBe(true);
    move("down");
    button("a");
    expect((document.getElementById("r1") as HTMLInputElement).checked).toBe(true);
  });

  it("left and right move a slider", () => {
    document.body.innerHTML = `<input id="vol" type="range" min="0" max="100" step="10" value="50" data-box="0 0" />`;
    const vol = document.getElementById("vol") as HTMLInputElement;
    const changed = vi.fn();
    vol.addEventListener("input", changed);
    vol.focus();
    move("right");
    expect(vol.value).toBe("60");
    move("left");
    move("left");
    expect(vol.value).toBe("40");
    expect(changed).toHaveBeenCalledTimes(3);
  });

  it("the other buttons go to the screen as an event", () => {
    const heard = vi.fn();
    window.addEventListener(REMOTE_BUTTON_EVENT, (e) => heard((e as CustomEvent<string>).detail), { once: true });
    button("z");
    expect(heard).toHaveBeenCalledWith("z");
  });
});
