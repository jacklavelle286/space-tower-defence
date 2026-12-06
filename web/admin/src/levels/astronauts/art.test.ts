// A made astronaut's art (Stage AS, AS1): one drawing makes 4 idle and 4 action frames, shrunk when a pose would leave
// the canvas; level 1's drawing makes the card and the locked card.
import { describe, expect, it } from "vitest";
import { makeCards, makeLevelArt, motionText } from "./art";
import { WalkError, type WalkTools } from "../aliens/walk";

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g id="star"><g id="arm-front"><path d="M158 148 L188 174"/>' +
  '<circle id="lens-glow" cx="228" cy="176" r="12" opacity="0.6"/></g><g id="helmet"><circle id="glass" cx="126" cy="94" r="50"/>' +
  '<g id="head"><circle cx="126" cy="94" r="30"/></g></g></g></svg>';
const rendered: string[] = [];
const tools = (rows: readonly (readonly [number, number, number])[]): WalkTools => ({
  outline: async () => rows,
  render: async (svg) => {
    rendered.push(svg);
    return new Blob([svg]);
  },
});

describe("makeLevelArt", () => {
  it("makes 4 idle and 4 action frames and names the parts that move", async () => {
    rendered.length = 0;
    const art = await makeLevelArt(SVG, tools([[44, 70, 240], [250, 70, 240]]));
    expect(art.idle).toHaveLength(4);
    expect(art.action).toHaveLength(4);
    expect(art.fit).toBe(1);
    expect(art.parts).toEqual(["arm-front", "head", "lens-glow"]);
    expect(rendered).toHaveLength(8);
    expect(rendered[4]).toContain('<g transform="rotate(-10 158 148)" id="arm-front">'); // the action's first frame
    expect(motionText(art.parts)).toBe("The astronaut breathes and squashes; the front arm swings, the head glances, the gadget glows.");
  });

  it("shrinks a drawing that fills the canvas, and refuses an empty one", async () => {
    rendered.length = 0;
    const art = await makeLevelArt(SVG, tools([[1, 2, 254], [250, 2, 254]]));
    expect(art.fit).toBeLessThan(1);
    await expect(makeLevelArt(SVG, tools([]))).rejects.toBeInstanceOf(WalkError);
    expect(motionText([])).toMatch(/whole astronaut/u);
  });
});

describe("makeCards", () => {
  it("makes the head-and-shoulders card and its locked shape from the drawing", async () => {
    rendered.length = 0;
    await makeCards(SVG, tools([]));
    expect(rendered).toHaveLength(2);
    expect(rendered[0]).toContain('<g id="card-crop" transform="translate(128 100) scale(1.64) translate(-126 -94)">');
    expect(rendered[1]).toContain('filter="url(#scd-locked)"');
  });
});
