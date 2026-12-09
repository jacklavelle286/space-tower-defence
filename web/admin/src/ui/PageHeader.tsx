// The header every admin page starts with (UX1, ADR-0063): an optional way back, the page's name as its one <h1>, one
// or two sentences on what the page is for, and the page's main action on the right. The same shape on every page, so
// the operator always knows where they are and what the page does.
//
// Inside a tabbed page (UX2: Add questions, Characters) the tab's own header is a section header: its name is an
// <h2> under the page's <h1>, and it has no way back (the page above it has the sidebar link).
import { createContext, useContext, type ReactNode } from "react";

/** True inside a tab of a tabbed page (TabbedPage). */
export const InTab = createContext(false);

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
  const inTab = useContext(InTab);
  const Heading = inTab ? "h2" : "h1";
  return (
    <header className={inTab ? "page-header tab-header" : "page-header"}>
      {back !== undefined && !inTab && (
        <p className="page-back">
          <a href={back.href}>← {back.label}</a>
        </p>
      )}
      <div className="page-header-row">
        <div className="page-header-text">
          <Heading id={headingId}>{title}</Heading>
          {intro !== undefined && intro !== null && <div className="page-intro">{intro}</div>}
        </div>
        {actions !== undefined && actions !== null && <div className="page-actions">{actions}</div>}
      </div>
    </header>
  );
}
