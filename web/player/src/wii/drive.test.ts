// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REMOTE_BUTTON_EVENT } from "./controls";
import { runCommand, showPointer } from "./drive";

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

describe("pointing (WR2)", () => {
  // The element under the cursor, as the page would say: the last shown element whose box holds the point and the
  // mouse does not go through.
  beforeEach(() => {
    document.elementFromPoint = (x: number, y: number) => {
      const hits = [...document.querySelectorAll<HTMLElement>("[data-box]")].filter((el) => {
        const r = el.getBoundingClientRect();
        return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && el.style.pointerEvents !== "none";
      });
      return hits[hits.length - 1] ?? document.body;
    };
  });
  afterEach(() => showPointer(null));
  const cursor = () => document.getElementById("wii-cursor");

  it("draws the cursor where the remote points, and hides it when it points away", () => {
    document.body.innerHTML = `<button id="go" data-box="0 0">Go</button>`;
    showPointer({ x: 300, y: 200 });
    expect(cursor()?.dataset.hidden).toBeUndefined();
    expect(cursor()?.style.transform).toBe("translate(300px, 200px)");
    expect(cursor()?.getAttribute("aria-hidden")).toBe("true");
    showPointer(null);
    expect(cursor()?.dataset.hidden).toBe("");
  });

  it("the highlight goes to what the cursor is on, so A presses it", () => {
    document.body.innerHTML = `<button id="one" data-box="0 0">One</button><button id="two" data-box="200 0">Two</button>`;
    const clicked = vi.fn();
    document.getElementById("two")?.addEventListener("click", clicked);
    showPointer({ x: 250, y: 20 });
    expect(focusedId()).toBe("two");
    button("a");
    expect(clicked).toHaveBeenCalledOnce();
    showPointer({ x: 400, y: 300 }); // off every control: the highlight stays
    expect(focusedId()).toBe("two");
  });

  it("the stick can move the highlight from a control the cursor rests on; moving onto another takes it back", () => {
    document.body.innerHTML = `<button id="one" data-box="0 0">One</button><button id="two" data-box="200 0">Two</button>`;
    showPointer({ x: 50, y: 20 });
    expect(focusedId()).toBe("one");
    move("right");
    expect(focusedId()).toBe("two");
    showPointer({ x: 52, y: 21 }); // the cursor shakes a little on One
    expect(focusedId()).toBe("two");
    showPointer({ x: 250, y: 20 });
    showPointer({ x: 50, y: 20 });
    expect(focusedId()).toBe("one");
  });

  it("finds a control the mouse goes through (a pad over the board) by its box", () => {
    document.body.innerHTML = `
      <canvas id="board" data-box="0 0"></canvas>
      <button id="pad" data-box="10 10" style="pointer-events: none">Pad</button>`;
    showPointer({ x: 30, y: 25 });
    expect(focusedId()).toBe("pad");
  });

  it("never highlights what is behind an open dialog", () => {
    document.body.innerHTML = `
      <button id="behind" data-box="0 0">Behind</button>
      <div role="dialog" aria-modal="true"><button id="inside" data-box="0 200">Inside</button></div>`;
    (document.getElementById("inside") as HTMLButtonElement).focus();
    showPointer({ x: 50, y: 20 });
    expect(focusedId()).toBe("inside");
  });

  it("held at the top or bottom of the window, scrolls the page, faster nearer the edge", () => {
    document.body.innerHTML = `<button id="go" data-box="0 0">Go</button>`;
    const scrolled = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const h = window.innerHeight;
    showPointer({ x: 500, y: h / 2 });
    expect(scrolled).not.toHaveBeenCalled();
    showPointer({ x: 500, y: h - 1 });
    showPointer({ x: 500, y: h - h * 0.05 });
    showPointer({ x: 500, y: 1 });
    showPointer({ x: 500, y: h + 50 }); // past the edge (pointing at the bar): no scroll
    const by = scrolled.mock.calls.map((c) => c[1]);
    expect(by).toHaveLength(3);
    expect(by[0]).toBeGreaterThan(by[1] as number);
    expect(by[1]).toBeGreaterThan(0);
    expect(by[2]).toBeLessThan(0);
  });

  it("over the board, moves as a mouse would, but not while the cursor holds still", () => {
    document.body.innerHTML = `<canvas id="board" data-box="0 0"></canvas>`;
    const moves = vi.fn();
    document.getElementById("board")?.addEventListener("mousemove", (e) => moves(e.clientX, e.clientY));
    showPointer({ x: 20, y: 20 });
    showPointer({ x: 21, y: 20 });
    showPointer({ x: 40, y: 30 });
    expect(moves.mock.calls).toEqual([
      [20, 20],
      [40, 30],
    ]);
  });
});

describe("Z and the stick scroll (WR2)", () => {
  // jsdom does not scroll: scrolling the page moves every box up by the amount, as the browser would.
  beforeEach(() => {
    vi.spyOn(window, "scrollBy").mockImplementation(((_x: number, y: number) => {
      for (const el of document.querySelectorAll<HTMLElement>("[data-box]")) {
        const [left = 0, top = 0] = (el.dataset.box ?? "0 0").split(" ").map(Number);
        el.dataset.box = `${left} ${top - y}`;
      }
    }) as typeof window.scrollBy);
  });
  const scroll = (pixels: number) => runCommand({ kind: "scroll", pixels });

  it("scrolls the page by the whole pixels, and keeps a highlight that is still in sight", () => {
    document.body.innerHTML = `<button id="one" data-box="0 100">One</button><button id="two" data-box="0 900">Two</button>`;
    document.getElementById("one")?.focus();
    scroll(14.6);
    scroll(0.3);
    expect(window.scrollBy).toHaveBeenCalledTimes(1);
    expect(window.scrollBy).toHaveBeenCalledWith(0, 15);
    expect(focusedId()).toBe("one");
  });

  it("a highlight scrolled out of sight goes to the first control in sight (down) or the last (up)", () => {
    document.body.innerHTML = `
      <button id="top" data-box="0 10">Top</button><button id="mid" data-box="0 500">Mid</button>
      <button id="low" data-box="0 700">Low</button><button id="far" data-box="0 1400">Far</button>`;
    document.getElementById("top")?.focus();
    scroll(100); // top goes to -90: out of sight
    expect(focusedId()).toBe("mid");
    scroll(600); // mid to -200, low to 0, far to 700
    expect(focusedId()).toBe("low");
    scroll(-800); // low to 800: below the window (768 high)
    expect(focusedId()).toBe("mid");
  });

  it("a list that scrolls by itself scrolls instead of the page", () => {
    document.body.innerHTML = `<div id="list" style="overflow-y: auto"><button id="in" data-box="0 0">In</button></div>`;
    const list = document.getElementById("list") as HTMLElement;
    Object.defineProperty(list, "scrollHeight", { value: 900 });
    Object.defineProperty(list, "clientHeight", { value: 300 });
    list.scrollBy = vi.fn() as unknown as typeof list.scrollBy;
    document.getElementById("in")?.focus();
    scroll(20);
    expect(list.scrollBy).toHaveBeenCalledWith(0, 20);
    expect(window.scrollBy).not.toHaveBeenCalled();
  });

  it("with a dialog open, the page behind it does not scroll", () => {
    document.body.innerHTML = `<div aria-modal="true"><button id="ok" data-box="0 0">OK</button></div>`;
    document.getElementById("ok")?.focus();
    scroll(20);
    expect(window.scrollBy).not.toHaveBeenCalled();
  });
});

describe("the mini games' grids and rows (WR3)", () => {
  /** A row of three cards, one tab stop, whose arrows stop at the ends (as Alien Match's grid). */
  function grid(edge: string) {
    document.body.innerHTML = `
      <div data-remote-edge="${edge}">
        <button id="c0" data-box="0 0" tabindex="0">0</button><button id="c1" data-box="120 0" tabindex="-1">1</button>
        <button id="c2" data-box="240 0" tabindex="-1">2</button>
      </div>
      <button id="after" data-box="400 0">After</button><button id="below" data-box="0 100">Below</button>`;
    const cards = [0, 1, 2].map((n) => document.getElementById(`c${n}`) as HTMLButtonElement);
    for (const [n, card] of cards.entries()) {
      card.addEventListener("keydown", (e) => {
        if (!e.key.startsWith("Arrow")) return;
        e.preventDefault();
        const next = e.key === "ArrowRight" || e.key === "ArrowDown" ? Math.min(2, n + 1) : Math.max(0, n - 1);
        cards[next]?.focus();
      });
    }
    cards[0]?.focus();
  }

  it("inside, the grid's own arrows move; at its end, the stick goes on to the next control", async () => {
    vi.useFakeTimers();
    grid("");
    move("right");
    move("right");
    vi.runAllTimers();
    expect(focusedId()).toBe("c2");
    move("right"); // the grid's arrow moves nothing at its end
    vi.runAllTimers();
    expect(focusedId()).toBe("after");
    vi.useRealTimers();
  });

  it("a one-line row takes left and right only: up and down leave it", () => {
    grid("row");
    move("down");
    expect(focusedId()).toBe("below");
  });

  it("the stick stops on a keypad key kept out of the Tab order (data-remote-stop)", () => {
    document.body.innerHTML = `
      <button id="box" data-box="0 0">Box</button>
      <button id="k1" data-box="0 100" tabindex="-1" data-remote-stop="">1</button>
      <button id="skip" data-box="0 200" tabindex="-1">Not a stop</button>`;
    (document.getElementById("box") as HTMLButtonElement).focus();
    move("down");
    expect(focusedId()).toBe("k1");
    move("down");
    expect(focusedId()).toBe("k1");
  });
});
