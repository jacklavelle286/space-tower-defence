// The astronaut motions (Stage AS, AS1): from Nova's level-1 frame 01 they make the moves of her hand-drawn idle and
// attack frames (the arm about her shoulder, the head inside the helmet, the glow), a drawing with no part names still
// breathes, every frame fits the canvas, and the cards are her head and shoulders and its flat locked shape.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTION, animateAstronaut, astronautCard, astronautFit, astronautParts, DRAWING_HELMET, helmetOf, IDLE, lockedCard, LOCKED, neutraliseAstronaut } from "./astronaut";

const ASTRONAUTS = join(import.meta.dirname, "..", "..", "..", "..", "art", "svg", "astronauts");
const nova = (motion: "idle" | "attack", n: number): string => readFileSync(join(ASTRONAUTS, `nova-l1-${motion}-0${n}.svg`), "utf8");
const transformOf = (svg: string, id: string): string | null => new RegExp(`<g\\b[^>]*\\bid="${id}"[^>]*\\btransform="([^"]*)"`, "u").exec(svg)?.[1] ?? new RegExp(`<g\\b[^>]*\\btransform="([^"]*)"[^>]*\\bid="${id}"`, "u").exec(svg)?.[1] ?? null;
const numbers = (text: string | null): number[] => (text ?? "").match(/-?[\d.]+/gu)?.map(Number) ?? [];
const glow = (svg: string): { r: number; opacity: number } => {
  const tag = /<circle\b[^>]*\bid="lens-glow"[^>]*>/u.exec(svg)?.[0] ?? "";
  return { r: Number(/\br="([\d.]+)"/u.exec(tag)?.[1]), opacity: Number(/\bopacity="([\d.]+)"/u.exec(tag)?.[1]) };
};
const squash = (svg: string, id: string): number[] => numbers(transformOf(svg, id)).slice(2, 4);

describe("astronaut motions", () => {
  it("from Nova's frame 01 make the moves of her hand-drawn idle and attack", () => {
    for (const [motion, poses] of [["idle", IDLE], ["attack", ACTION]] as const) {
      const frames = animateAstronaut(nova("idle", 1), poses);
      expect(frames).toHaveLength(4);
      frames.forEach((made, i) => {
        const hand = nova(motion, i + 1);
        const handSquash = transformOf(hand, "body") === null ? [1, 1] : squash(hand, "body");
        expect(squash(made, "anim-pose")).toEqual(handSquash);
        expect(numbers(transformOf(made, "arm-front"))).toEqual(numbers(transformOf(hand, "arm-front")));
        expect(numbers(transformOf(made, "head"))).toEqual(numbers(transformOf(hand, "head")));
        expect(glow(made)).toEqual(glow(hand));
      });
    }
  });

  it("takes a frame's own pose off first, and keeps the gadget's own turn", () => {
    const neutral = neutraliseAstronaut(nova("attack", 2));
    expect(transformOf(neutral, "arm-front")).toBeNull();
    expect(transformOf(neutral, "head")).toBeNull();
    expect(transformOf(neutral, "gadget")).toBe("rotate(-20 192 176)");
    expect(astronautParts(neutral)).toEqual(["arm-front", "head", "lens-glow"]);
  });

  it("a drawing with no part names still breathes and squashes as a whole about its feet", () => {
    const plain = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><circle cx="128" cy="150" r="90"/></svg>';
    expect(astronautParts(plain)).toEqual([]);
    const frames = animateAstronaut(plain, ACTION);
    expect(frames.every((f) => f.includes('<g id="anim-pose" transform="translate(128 250) scale('))).toBe(true);
    expect(frames[0]).toContain('<circle cx="128" cy="150" r="90"/>');
  });

  it("shrinks a drawing whose stretch would leave the canvas, and leaves Nova as drawn", () => {
    expect(astronautFit([[44, 70, 230], [250, 70, 230]])).toBe(1);
    expect(astronautFit([[2, 4, 252], [250, 4, 252]])).toBeLessThan(1);
    expect(animateAstronaut(nova("idle", 1), IDLE, [128, 250], 0.9)[1]).toContain("scale(0.914 0.875)");
  });

  it("the card is the head and shoulders, the helmet the cards' size; the locked card is one flat rimmed shape", () => {
    const card = astronautCard(nova("idle", 1));
    expect(transformOf(card, "card-crop")).toBe("translate(128 100) scale(1.64) translate(-126 -94)");
    const moved = '<svg viewBox="0 0 256 256"><g id="helmet"><circle id="glass" cx="140" cy="80" r="41"/></g></svg>';
    expect(transformOf(astronautCard(moved), "card-crop")).toBe("translate(128 100) scale(2) translate(-140 -80)");
    const shifted = '<svg viewBox="0 0 256 256"><g transform="translate(0 9)"><circle id="glass" cx="140" cy="80" r="41"/></g></svg>';
    expect(helmetOf(shifted)).toEqual(DRAWING_HELMET); // a group moves it: where the kind asks for it
    const locked = lockedCard(card);
    expect(locked).toContain(`flood-color="${LOCKED.fill}"`);
    expect(locked).toContain(`flood-color="${LOCKED.rim}"`);
    expect(locked).toContain(`radius="${LOCKED.rimPx}"`);
    expect(locked).toContain('<g id="locked" filter="url(#scd-locked)"><g id="card-crop"');
  });
});
