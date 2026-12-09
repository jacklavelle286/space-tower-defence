import { lazy, Suspense, type ReactNode } from "react";
import type { AdminApi } from "./api";
import { ActivityListPage } from "./pages/ActivityListPage";
import { ActivityPage } from "./pages/ActivityPage";
import { NewActivityPage } from "./editor/NewActivity";
import { DraftPage } from "./pages/DraftPage";
import { PublishDrafts } from "./pages/PublishDrafts";
import { BankStatusPage } from "./pages/BankStatusPage";
import { PicturesPage } from "./pages/PicturesPage";
import { SpeechPage } from "./pages/SpeechPage";
import type { Route } from "./routes";
import { Sidebar } from "./Sidebar";
import { Loading } from "@scd/shared/spinner";
import { Toasts } from "./ui/toast";
import { LeaveGuard } from "./ui/unsaved";

// The level designer (Gate M) loads on demand: game-core, the design rules and the map art stay out of the rest of the
// admin's first load (LD0 measured game-core and the test players at +17 KiB gzip).
const LevelListPage = lazy(() => import("./levels/LevelListPage").then((m) => ({ default: m.LevelListPage })));
const LevelEditor = lazy(() => import("./levels/LevelEditor").then((m) => ({ default: m.LevelEditor })));
const VersionsPage = lazy(() => import("./levels/publish/VersionsPage").then((m) => ({ default: m.VersionsPage })));
const AliensPage = lazy(() => import("./levels/aliens/AliensPage").then((m) => ({ default: m.AliensPage })));
const BossesPage = lazy(() => import("./levels/bosses/BossesPage").then((m) => ({ default: m.BossesPage })));
const AstronautsPage = lazy(() => import("./levels/astronauts/AstronautsPage").then((m) => ({ default: m.AstronautsPage })));
const GamesPage = lazy(() => import("./games/GamesPage").then((m) => ({ default: m.GamesPage })));

/**
 * The signed-in admin: the sidebar and the page the address names. App.tsx renders it once sign-in and the guard have
 * passed; the development shell (dev/appPreview.tsx, Phase 68) renders it on the fake API, so every page can be scanned
 * and used by keyboard with no account.
 *
 * Layout (owner's choice, 2026-11-16, "Mission control"): the header is the night-blue sidebar (a top bar on narrow
 * screens); the offline banner and the page sit beside it.
 */
export function AdminShell({
  route,
  api,
  username,
  onSignOut,
  banner = null,
}: {
  route: Route;
  api: AdminApi;
  username: string;
  onSignOut: () => void;
  banner?: ReactNode;
}) {
  return (
    <LeaveGuard>
    <div className="shell">
      <Sidebar route={route} username={username} onSignOut={onSignOut} />
      <div className="content">
        {banner}
        <main className="page">
          {route.page === "activities" && <ActivityListPage api={api} />}
          {route.page === "activity" && <ActivityPage key={route.id} api={api} activityId={route.id} />}
          {route.page === "new" && <NewActivityPage api={api} />}
          {route.page === "drafts" && <DraftPage api={api} />}
          {route.page === "publish" && <PublishDrafts api={api} />}
          {route.page === "speech" && <SpeechPage key={route.id ?? ""} api={api} initial={route.id} />}
          {route.page === "pictures" && <PicturesPage api={api} tab={route.tab} />}
          {route.page === "bank" && <BankStatusPage api={api} />}
          {(route.page === "levels" || route.page === "level" || route.page === "versions" || route.page === "aliens" || route.page === "bosses" || route.page === "astronauts" || route.page === "games") && (
            <Suspense
              fallback={
                <p>
                  <Loading size="large">Loading…</Loading>
                </p>
              }
            >
              {route.page === "levels" && <LevelListPage api={api} />}
              {route.page === "level" && <LevelEditor key={route.id} api={api} levelId={route.id} />}
              {route.page === "versions" && <VersionsPage api={api} />}
              {route.page === "aliens" && <AliensPage api={api} />}
              {route.page === "bosses" && <BossesPage api={api} />}
              {route.page === "astronauts" && <AstronautsPage api={api} />}
              {route.page === "games" && <GamesPage api={api} />}
            </Suspense>
          )}
        </main>
      </div>
      <Toasts />
    </div>
    </LeaveGuard>
  );
}
