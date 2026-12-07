// The combat sounds (Phase 66; D10.10): the 25 recipes, and when the board plays one.
import { describe, expect, it } from "vitest";
import { loadSettings, SoundBoard, type AudioLike } from "./board";
import { choiceClicks, SOL_SOUND_AFTER_MS } from "./cues";
import { classSound, lengthOf, RECIPES, SOUND_IDS } from "./recipes";

/** Records what would sound; time moves only when the test says. */
function fakeContext() {
  const started: string[] = [];
  const param = () => ({ setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined });
  const node = (type: string) => ({ type, frequency: param(), gain: param(), connect: () => undefined, start: () => started.push(type), stop: () => undefined, buffer: null });
  const ctx = {
    currentTime: 0,
    destination: {},
    sampleRate: 8000,
    state: "running",
    resume: async () => undefined,
    createOscillator: () => node("osc"),
    createGain: () => node("gain"),
    createBiquadFilter: () => node("filter"),
    createBufferSource: () => node("noise"),
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  };
  return { ctx: ctx as unknown as AudioLike & { currentTime: number }, started };
}

describe("recipes", () => {
  it("has the 25 sounds of D10.10, each under a second", () => {
    expect(SOUND_IDS).toHaveLength(25);
    for (const id of SOUND_IDS) {
      expect(RECIPES[id].length, id).toBeGreaterThan(0);
      expect(lengthOf(id), id).toBeLessThan(1);
      for (const v of RECIPES[id]) expect(v.gain, id).toBeLessThanOrEqual(0.4);
    }
  });

  it("each class's attack has its sound", () => {
    for (const c of ["nova", "pip", "juno", "orion", "mira", "sol"]) expect(classSound(c)).toBe(`sfx-${c}`);
    expect(classSound("boss1")).toBeNull();
  });
});

describe("SoundBoard", () => {
  it("is silent until a key or tap unlocks it, and when muted", () => {
    const { ctx, started } = fakeContext();
    const board = new SoundBoard(() => ctx, { volume: 0.5, muted: false });
    expect(board.play("sfx-place")).toBe(false);
    board.unlock();
    expect(board.play("sfx-place")).toBe(true);
    expect(started.length).toBeGreaterThan(0);
    board.set({ volume: 0.5, muted: true });
    ctx.currentTime = 5;
    expect(board.play("sfx-place")).toBe(false);
  });

  it("drops a sound played again within its own length (16 astronauts never make a din)", () => {
    const { ctx } = fakeContext();
    const board = new SoundBoard(() => ctx, { volume: 1, muted: false });
    board.unlock();
    expect(board.play("sfx-nova")).toBe(true);
    expect(board.play("sfx-nova")).toBe(false);
    expect(board.play("sfx-pip")).toBe(true); // another sound is not held back
    ctx.currentTime = lengthOf("sfx-nova");
    expect(board.play("sfx-nova")).toBe(true);
  });

  it("keeps its settings on this computer, and ignores a broken stored value", () => {
    expect(loadSettings({ getItem: () => JSON.stringify({ volume: 0.3, muted: true }) })).toEqual({ volume: 0.3, muted: true });
    expect(loadSettings({ getItem: () => "{nope" })).toEqual({ volume: 0.6, muted: false });
    expect(loadSettings({ getItem: () => JSON.stringify({ volume: 7 }) }).volume).toBe(0.6);
  });
});

// The player's own code (not its tests), to find where each sound is played.
const SOURCES = import.meta.glob(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("every sound plays somewhere (Phase 66b)", () => {
  it("each of the 25 is named where it plays; the shooters' through classSound", () => {
    // recipes.ts lists every id, so it is left out of the search.
    const code = Object.entries(SOURCES)
      .filter(([path]) => !path.endsWith("/recipes.ts"))
      .map(([, text]) => text)
      .join("\n");
    // Nova, Pip, Juno and Orion sound with each shot (classSound in BattleScene). Mira and Sol never shoot, so theirs
    // are played by name: Mira's on a shield pulse, Sol's once a wave (cues.ts).
    const byShot = new Set(["sfx-nova", "sfx-pip", "sfx-juno", "sfx-orion"]);
    expect(code).toContain("classSound(");
    expect(SOUND_IDS.filter((id) => !byShot.has(id) && !code.includes(`"${id}"`))).toEqual([]);
  });
});

describe("cues", () => {
  const none = { armed: null, pad: null };

  it("clicks when a shop card or a pad is newly chosen", () => {
    expect(choiceClicks(none, { armed: "nova", pad: null })).toBe(true);
    expect(choiceClicks(none, { armed: null, pad: "p01" })).toBe(true);
    expect(choiceClicks({ armed: "nova", pad: null }, { armed: "pip", pad: null })).toBe(true); // another card
    expect(choiceClicks({ armed: null, pad: "p01" }, { armed: null, pad: "p02" })).toBe(true); // another pad
    expect(choiceClicks({ armed: null, pad: "p01" }, { armed: "nova", pad: null })).toBe(true); // a card after a pad
  });

  it("is silent when a card or pad is put down, or a card is placed", () => {
    expect(choiceClicks({ armed: "nova", pad: null }, none)).toBe(false); // put down, or placed (the place sound plays)
    expect(choiceClicks({ armed: null, pad: "p01" }, none)).toBe(false);
    expect(choiceClicks({ armed: "nova", pad: null }, { armed: "nova", pad: null })).toBe(false); // no change
  });

  it("holds Sol's sound back past the wave-start chime", () => {
    expect(SOL_SOUND_AFTER_MS / 1000).toBeGreaterThan(lengthOf("sfx-wave-start"));
  });
});
