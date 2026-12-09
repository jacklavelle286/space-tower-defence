// A button that says why it cannot be pressed (UX1, ADR-0063). When `why` is a reason, the button is disabled and the
// reason is shown under it in plain words and linked to it for screen readers (aria-describedby). A button that is only
// busy for a moment (saving, loading) needs no reason: its own label says what it is doing.
import { useId, type ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Why the button cannot be pressed now, or null when it can. */
  readonly why: string | null | undefined;
};

export function WhyButton({ why, disabled, children, ...rest }: Props) {
  const id = useId();
  const blocked = why !== null && why !== undefined && why !== "";
  const describedBy = [rest["aria-describedby"], blocked ? id : undefined].filter((s) => s !== undefined).join(" ");
  return (
    <span className="why-wrap">
      <button {...rest} disabled={disabled === true || blocked} aria-describedby={describedBy === "" ? undefined : describedBy}>
        {children}
      </button>
      {blocked && (
        <small id={id} className="why">
          {why}
        </small>
      )}
    </span>
  );
}
