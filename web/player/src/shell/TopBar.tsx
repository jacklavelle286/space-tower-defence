// The top bar (UX5, scope-ui-navigation §5.2, decision UD6): on every screen but play, three big picture buttons,
// Home (a house), My progress (a star) and Settings (a cog), each with its name under the picture, and the child's
// avatar and name. The screen it is on is marked (aria-current). A game's own screens keep their pause and exit, and
// have no top bar. The buttons are buttons (they change the screen, as Home's did), so the remote and the keyboard
// reach them as before.
import type { Me } from "@scd/shared";
import { useLocation, useNavigate } from "react-router";
import { assetUrl } from "@scd/shared/assets";
import { COPY } from "../copy/en-GB";

const PLACES = [
  { path: "/home", icon: "icon-home", label: COPY.topBar.home },
  { path: "/progress", icon: "icon-progress", label: COPY.topBar.progress },
  { path: "/settings", icon: "icon-settings", label: COPY.topBar.settings },
] as const;

export function TopBar({ me }: { readonly me: Pick<Me, "avatarId" | "nickname"> }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (
    <header className="top-bar">
      <nav aria-label={COPY.topBar.label}>
        <ul className="top-bar-places">
          {PLACES.map((p) => (
            <li key={p.path}>
              <button
                type="button"
                className="top-bar-button"
                aria-current={pathname === p.path ? "page" : undefined}
                onClick={() => {
                  if (pathname !== p.path) navigate(p.path);
                }}
              >
                <img src={assetUrl(`/assets/ui/${p.icon}.svg`)} alt="" width={48} height={48} />
                <span>{p.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <p className="top-bar-me">
        <img className="top-bar-avatar" src={assetUrl(`/assets/ui/${me.avatarId}.png`)} alt="" width={48} height={48} />
        <span>{me.nickname}</span>
      </p>
    </header>
  );
}
