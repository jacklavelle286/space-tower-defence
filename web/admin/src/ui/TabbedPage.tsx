// A page made of tabs (UX2, ADR-0063): the page's header, a row of tab links, then the open tab. The tabs are links
// (each tab has its own address, so Back, a bookmark and a note in a review all work) marked `aria-current="page"`,
// as the Pictures tabs were. The open tab's own header becomes a section header (InTab).
import type { ReactNode } from "react";
import { InTab, PageHeader } from "./PageHeader";

export interface TabLink {
  readonly key: string;
  readonly label: string;
  readonly href: string;
}

export function TabLinks({ label, tabs, current }: { readonly label: string; readonly tabs: readonly TabLink[]; readonly current: string }) {
  return (
    <nav aria-label={label} className="tabs">
      <ul>
        {tabs.map((t) => (
          <li key={t.key}>
            <a href={t.href} aria-current={t.key === current ? "page" : undefined}>
              {t.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function TabbedPage({
  title,
  intro,
  tabsLabel,
  tabs,
  current,
  children,
}: {
  readonly title: string;
  readonly intro: ReactNode;
  readonly tabsLabel: string;
  readonly tabs: readonly TabLink[];
  readonly current: string;
  readonly children: ReactNode;
}) {
  return (
    <>
      <PageHeader title={title} intro={intro} />
      <TabLinks label={tabsLabel} tabs={tabs} current={current} />
      <InTab.Provider value={true}>{children}</InTab.Provider>
    </>
  );
}
