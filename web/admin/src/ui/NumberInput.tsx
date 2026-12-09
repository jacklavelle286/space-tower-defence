// A number box that lets the operator type (UX1, owner 2026-12-09: "all the number pickers when deleted go to 0 and i
// have to delete that zero before typing"). The old boxes turned every keystroke into a number, so an emptied box
// became 0 (or its lowest value) at once. This one keeps what is typed as text while the box has the focus: a number
// inside min..max (a whole number when the step is whole) is passed on as it is typed, so previews follow along;
// anything else (empty, "-", too big) waits. Leaving the box puts back the nearest allowed number, or the last good
// one when nothing usable was typed. Coming into the box selects what is in it, so typing replaces it. When the value
// changes from elsewhere while text is held (a group made a boss has its count set to 1), the box shows the new value.
import { useRef, useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "min" | "max" | "step"> & {
  readonly value: number;
  readonly onValue: (value: number) => void;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
};

/** The number in `raw`, or null when it is not one this box takes (empty, part typed, or a fraction for a whole step). */
export function parseNumber(raw: string, whole: boolean): number | null {
  const text = raw.trim();
  if (text === "" || text === "-" || text === ".") return null;
  const n = Number(text);
  if (!Number.isFinite(n) || (whole && !Number.isInteger(n))) return null;
  return n;
}

/** Where the box settles when it is left: the typed number brought inside min..max, or `fallback` for nothing usable. */
export function settle(raw: string, fallback: number, min: number, max: number, whole: boolean): number {
  const n = parseNumber(raw, false);
  if (n === null) return fallback;
  const rounded = whole ? Math.round(n) : n;
  return Math.min(max, Math.max(min, rounded));
}

export function NumberInput({ value, onValue, min, max, step = 1, onFocus, onBlur, onMouseUp, ...rest }: Props) {
  // What is typed, and the value it belongs to: when `value` moves on without it, the typed text is dropped.
  const [edit, setEdit] = useState<{ readonly text: string; readonly of: number } | null>(null);
  const shown = (v: number): string => (Number.isFinite(v) ? String(v) : "");
  const text = edit !== null && Object.is(edit.of, value) ? edit.text : null;
  const justFocused = useRef(false);
  const whole = Number.isInteger(step);
  return (
    <input
      {...rest}
      type="number"
      inputMode={whole && min >= 0 ? "numeric" : "decimal"}
      min={min}
      max={max}
      step={step}
      value={text ?? shown(value)}
      onFocus={(event) => {
        setEdit({ text: shown(value), of: value });
        event.currentTarget.select();
        justFocused.current = true;
        onFocus?.(event);
      }}
      onMouseUp={(event) => {
        // A click that gave the focus would otherwise put the caret in and undo the select.
        if (justFocused.current) event.preventDefault();
        justFocused.current = false;
        onMouseUp?.(event);
      }}
      onChange={(event) => {
        const raw = event.target.value;
        justFocused.current = false;
        const n = parseNumber(raw, whole);
        const passOn = n !== null && n >= min && n <= max && n !== value;
        setEdit({ text: raw, of: passOn ? n : value });
        if (passOn) onValue(n);
      }}
      onBlur={(event) => {
        const settled = settle(text ?? shown(value), value, min, max, whole);
        setEdit(null);
        justFocused.current = false;
        if (settled !== value) onValue(settled);
        onBlur?.(event);
      }}
    />
  );
}
