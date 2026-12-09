// The sidebar (Phase 35's "Mission control" layout; regrouped 2026-12-07 and in UX2 at the owner's ask): the logo, Home,
// every page's link grouped by job (routes.ts NAV), and the account. The page being shown is marked for screen readers
// (aria-current) and by sight; an activity or map being edited marks the list it belongs to.
import { NAV, navKeyOf, type Route } from "./routes";

export function Sidebar({ route, username, onSignOut }: { route: Route; username: string; onSignOut: () => void }) {
  const current = navKeyOf(route);
  return (
    <header className="top">
      <strong className="logo">
        Colony Admin
        <small>Space Colony Defence</small>
      </strong>
      <nav aria-label="Admin pages">
        {NAV.map((group) => {
          const id = group.heading === null ? undefined : `nav-${group.heading.toLowerCase().replaceAll(" ", "-")}`;
          return (
            <div key={group.heading ?? "top"} className="nav-group">
              {group.heading !== null && (
                <h2 className="nav-heading" id={id}>
                  {group.heading}
                </h2>
              )}
              <ul aria-labelledby={id}>
                {group.items.map((item) => (
                  <li key={item.key}>
                    <a href={item.href} aria-current={item.key === current ? "page" : undefined}>
                      {item.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <span className="who">
        {username}
        <button type="button" onClick={onSignOut}>
          Sign out
        </button>
      </span>
    </header>
  );
}
