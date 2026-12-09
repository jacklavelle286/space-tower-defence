// The header every admin page starts with (UX1, ADR-0063): an optional way back, the page's name as its one <h1>, one
// or two sentences on what the page is for, and the page's main action on the right. The same shape on every page, so
// the operator always knows where they are and what the page does.
import type { ReactNode } from "react";

export function PageHeader({
  title,
  intro,
  back,
  actions,
  headingId,
}: {
  /** The page's name, as the sidebar says it. */
  title: ReactNode;
  /** What the page is for, in plain words. */
  intro?: ReactNode;
  /** A link back to the list this page belongs to. */
  back?: { readonly href: string; readonly label: string };
  /** The page's main action (one primary button or link, maybe one more). */
  actions?: ReactNode;
  /** The <h1>'s id, for a section labelled by it. */
  headingId?: string;
}) {
  return (
    <header className="page-header">
      {back !== undefined && (
        <p className="page-back">
          <a href={back.href}>← {back.label}</a>
        </p>
      )}
      <div className="page-header-row">
        <div className="page-header-text">
          <h1 id={headingId}>{title}</h1>
          {intro !== undefined && intro !== null && <div className="page-intro">{intro}</div>}
        </div>
        {actions !== undefined && actions !== null && <div className="page-actions">{actions}</div>}
      </div>
    </header>
  );
}
