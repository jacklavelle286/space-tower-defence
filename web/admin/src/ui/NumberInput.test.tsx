// @vitest-environment jsdom
// The number box (UX1, owner 2026-12-09): clearing it does not put a 0 in that has to be deleted before typing.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { NumberInput, parseNumber, settle } from "./NumberInput";

afterEach(cleanup);

function Box({ start = 8, min = 1, max = 40, step = 1, seen }: { start?: number; min?: number; max?: number; step?: number; seen: number[] }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <NumberInput aria-label="Count" value={value} min={min} max={max} step={step} onValue={(n) => { seen.push(n); setValue(n); }} />
      <output>{value}</output>
      <button type="button" onClick={() => setValue(1)}>Make it one</button>
    </>
  );
}

const box = () => screen.getByRole<HTMLInputElement>("spinbutton", { name: "Count" });

describe("NumberInput", () => {
  it("can be emptied and typed into: the empty box stays empty and passes nothing on", () => {
    const seen: number[] = [];
    render(<Box seen={seen} />);
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: "" } });
    expect(box().value).toBe("");
    expect(seen).toEqual([]);
    fireEvent.change(box(), { target: { value: "1" } });
    fireEvent.change(box(), { target: { value: "15" } });
    expect(box().value).toBe("15");
    expect(seen).toEqual([1, 15]);
    fireEvent.blur(box());
    expect(box().value).toBe("15");
  });

  it("puts the last good number back when it is left empty", () => {
    const seen: number[] = [];
    render(<Box seen={seen} />);
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: "" } });
    fireEvent.blur(box());
    expect(box().value).toBe("8");
    expect(seen).toEqual([]);
  });

  it("holds a number past the bounds while typing, then brings it inside them when left", () => {
    const seen: number[] = [];
    render(<Box seen={seen} />);
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: "400" } });
    expect(box().value).toBe("400");
    expect(seen).toEqual([]);
    fireEvent.blur(box());
    expect(box().value).toBe("40");
    expect(seen).toEqual([40]);
  });

  it("rounds a fraction typed into a whole-number box when it is left", () => {
    const seen: number[] = [];
    render(<Box seen={seen} />);
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: "2.6" } });
    expect(seen).toEqual([]);
    fireEvent.blur(box());
    expect(box().value).toBe("3");
  });

  it("takes fractions when the step is a fraction", () => {
    const seen: number[] = [];
    render(<Box seen={seen} start={1} min={0.5} max={3} step={0.1} />);
    fireEvent.focus(box());
    fireEvent.change(box(), { target: { value: "1.5" } });
    expect(seen).toEqual([1.5]);
  });

  it("shows a value changed from elsewhere, not the text typed before it", () => {
    const seen: number[] = [];
    render(<Box seen={seen} />);
    fireEvent.change(box(), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Make it one" }));
    expect(box().value).toBe("1");
  });
});

describe("parseNumber and settle", () => {
  it("reads only whole, finished numbers for a whole step", () => {
    expect(parseNumber("", true)).toBeNull();
    expect(parseNumber("-", true)).toBeNull();
    expect(parseNumber("2.5", true)).toBeNull();
    expect(parseNumber("2.5", false)).toBe(2.5);
    expect(parseNumber(" 12 ", true)).toBe(12);
  });

  it("settles inside the bounds, or on the fallback for nothing usable", () => {
    expect(settle("", 8, 1, 40, true)).toBe(8);
    expect(settle("0", 8, 1, 40, true)).toBe(1);
    expect(settle("99", 8, 1, 40, true)).toBe(40);
    expect(settle("2.4", 8, 1, 40, true)).toBe(2);
    expect(settle("2.4", 8, 1, 40, false)).toBe(2.4);
  });
});
