// The spinner (owner ask, 2026-12-06), for the player, the admin and the learning panel. It is decoration: hidden from
// screen readers and with no text of its own, so the words beside it (a button's label, "Loading…") stay what is read
// and what tests find, and it never adds a second role="status" to a page that has one.
import type { ReactNode } from "react";
import "./spinner.css";

export interface SpinnerProps {
  /** "large" for a whole screen that is loading; the default is the size of the text beside it. */
  readonly size?: "text" | "large";
  /** True for a spinner in front of a button's label: a small gap after it. */
  readonly gap?: boolean;
}

export function Spinner({ size = "text", gap = false }: SpinnerProps) {
  const classes = ["spinner", size === "large" ? "spinner-large" : null, gap ? "spinner-gap" : null].filter((c) => c !== null).join(" ");
  return <span className={classes} aria-hidden="true" data-testid="spinner" />;
}

/** A spinner with the words that say what is loading, on one line ("Loading…"). The words are the text read. */
export function Loading({ children, size = "text" }: { readonly children: ReactNode; readonly size?: "text" | "large" }) {
  return (
    <span className={size === "large" ? "spinner-block" : "spinner-line"}>
      <Spinner size={size} />
      <span>{children}</span>
    </span>
  );
}
