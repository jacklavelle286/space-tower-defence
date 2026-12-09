// DEVELOPMENT ONLY: the admin's sidebar with no sign-in and no server, to see the navigation in a real browser. Served by
// `npm run dev -w admin` at /sidebar-preview.html#<page>; not a build input, so never published. The page area only
// names the page the address opens.
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../global.css";
import { NAV, navKeyOf } from "../routes";
import { useRoute } from "../useRoute";
import { Sidebar } from "../Sidebar";

function Preview() {
  const route = useRoute();
  const label = NAV.flatMap((g) => g.items).find((i) => i.key === navKeyOf(route))?.label ?? route.page;
  return (
    <div className="shell">
      <Sidebar route={route} username="operator" onSignOut={() => undefined} />
      <div className="content">
        <main className="page">
          <h1>{label}</h1>
          <p className="muted">Page: {route.page}</p>
        </main>
      </div>
    </div>
  );
}

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <Preview />
    </StrictMode>,
  );
}
