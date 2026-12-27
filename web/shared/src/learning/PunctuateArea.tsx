// The answer area of PUNCTUATE (MG7): a sentence with a gap after each word that does not already end in a mark, and
// the marks to choose from. No drags:
// - mouse or touch: tap a gap to choose it (the first gap is chosen to start with), then tap a mark to put it there;
//   tapping the mark the gap already holds, or Take it out, empties the gap;
// - keyboard, gaps (one tab stop): Left/Right, Home and End move between gaps; typing . , ? or ! puts that mark in the
//   gap (when the question offers it); Backspace or Delete takes it out; Enter or Space goes to the marks;
// - keyboard, marks: Tab or Enter from a gap; Enter puts the mark in the chosen gap and returns to the gap.
// The raw answer has one entry per word: the mark's name in the gap after it, or null (canonical.ts builds "3=comma").
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { PunctuateFields } from "./activity";
import { hasGap, MARK_TEXT, type MarkName, type RawAnswer } from "./canonical";
import { PANEL_COPY as COPY } from "./copy";

export interface PunctuateAreaProps {
  readonly step: PunctuateFields;
  readonly labelledBy: string;
  readonly value: RawAnswer;
  readonly disabled: boolean;
  onChange(value: RawAnswer): void;
}

/** The mark a typed key stands for, or null. */
function markOfKey(key: string): MarkName | null {
  const found = (Object.entries(MARK_TEXT) as [MarkName, string][]).find(([, text]) => text === key);
  return found === undefined ? null : found[0];
}

export function PunctuateArea({ step, labelledBy, value, disabled, onChange }: PunctuateAreaProps) {
  const marks: (string | null)[] = step.words.map((_, i) => (Array.isArray(value) ? (((value as (string | null)[])[i] ?? null) as string | null) : null));
  const gaps = step.words.flatMap((word, i) => (hasGap(word) ? [i] : []));
  const [chosen, setChosen] = useState<number>(gaps[0] ?? 0);
  const [said, setSaid] = useState("");
  const gapButtons = useRef(new Map<number, HTMLButtonElement>());
  const markButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const pendingFocus = useRef<{ readonly gap: number } | null>(null);
  const current = gaps.includes(chosen) ? chosen : (gaps[0] ?? 0);

  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    gapButtons.current.get(target.gap)?.focus();
  });

  const wordOf = (index: number) => step.words[index] ?? "";
  const nameOf = (mark: string | null) => (mark === null ? null : (COPY.markNames[mark as MarkName] ?? mark));

  /** Put `mark` in the gap after word `index` (null empties it). `toggle`: the mark the gap holds empties it. */
  function put(index: number, mark: MarkName | null, toggle = true) {
    if (disabled || !gaps.includes(index)) return;
    const next = [...marks];
    const empties = mark === null || (toggle && next[index] === mark);
    next[index] = empties ? null : mark;
    onChange(next);
    setSaid(empties ? COPY.markRemoved(wordOf(index)) : COPY.markPlaced(nameOf(mark) ?? "", wordOf(index)));
  }

  function choose(index: number, focus: boolean) {
    setChosen(index);
    if (focus) pendingFocus.current = { gap: index };
  }

  function onGapKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (disabled) return;
    const key = event.key;
    const at = gaps.indexOf(index);
    if (key === "ArrowLeft" || key === "ArrowUp" || key === "ArrowRight" || key === "ArrowDown" || key === "Home" || key === "End") {
      event.preventDefault();
      const target = key === "Home" ? 0 : key === "End" ? gaps.length - 1 : at + (key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1);
      const gap = gaps[target];
      if (gap !== undefined) choose(gap, true);
    } else if (key === "Enter" || key === " ") {
      event.preventDefault();
      setChosen(index);
      markButtons.current[0]?.focus();
    } else if (key === "Backspace" || key === "Delete") {
      event.preventDefault();
      if (marks[index] !== null) put(index, null);
    } else {
      const mark = event.ctrlKey || event.metaKey || event.altKey ? null : markOfKey(key);
      if (mark === null) return;
      event.preventDefault();
      if (step.marks.includes(mark)) put(index, mark, false);
      else setSaid(COPY.markNotHere(nameOf(mark) ?? ""));
    }
  }

  function onMarkClick(mark: MarkName | null, fromKeys: boolean) {
    put(current, mark);
    if (fromKeys) gapButtons.current.get(current)?.focus();
  }

  return (
    <div className="lp-punctuate" role="group" aria-labelledby={labelledBy}>
      <p className="lp-reading lp-sentence" data-remote-edge="row" role="group" aria-label={COPY.sentenceLabel}>
        {step.words.map((word, index) => {
          const mark = marks[index] ?? null;
          return (
            <span key={index} className="lp-word-run">
              <span className="lp-word">{word}</span>
              {hasGap(word) ? (
                <button
                  type="button"
                  className={["lp-gap", mark !== null ? "is-filled" : "", index === current ? "is-chosen" : ""].filter(Boolean).join(" ")}
                  tabIndex={index === current && !disabled ? 0 : -1}
                  aria-label={COPY.gap(word, nameOf(mark))}
                  aria-pressed={index === current}
                  aria-disabled={disabled ? true : undefined}
                  ref={(el) => {
                    if (el) gapButtons.current.set(index, el);
                    else gapButtons.current.delete(index);
                  }}
                  onClick={() => {
                    if (!disabled) choose(index, false);
                  }}
                  onKeyDown={(e) => onGapKey(e, index)}
                >
                  <span aria-hidden="true">{mark !== null ? (MARK_TEXT[mark as MarkName] ?? "") : ""}</span>
                </button>
              ) : null}
            </span>
          );
        })}
      </p>
      <div className="lp-marks" role="group" aria-label={COPY.marksLabel}>
        {step.marks.map((mark, i) => (
          <button
            key={mark}
            type="button"
            className="lp-mark"
            aria-label={COPY.putMark(COPY.markNames[mark])}
            aria-disabled={disabled ? true : undefined}
            ref={(el) => {
              markButtons.current[i] = el;
            }}
            onClick={(e) => onMarkClick(mark, e.detail === 0)}
          >
            <span className="lp-reading" aria-hidden="true">
              {MARK_TEXT[mark]}
            </span>
          </button>
        ))}
        <button
          type="button"
          className="lp-mark lp-mark-out"
          aria-disabled={disabled ? true : undefined}
          ref={(el) => {
            markButtons.current[step.marks.length] = el;
          }}
          onClick={(e) => onMarkClick(null, e.detail === 0)}
        >
          {COPY.takeOut}
        </button>
      </div>
      <span className="lp-sr" aria-live="polite">
        {said}
      </span>
    </div>
  );
}
