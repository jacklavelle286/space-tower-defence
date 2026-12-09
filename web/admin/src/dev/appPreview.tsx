// DEVELOPMENT ONLY: the whole signed-in admin with no sign-in and no server (Phase 68), so every page can be tried by
// keyboard and scanned by axe (web/player/e2e/local/admin.spec.ts). Served by `npm run dev -w admin` at
// /app-preview.html#<page>, with the same addresses as the app; not a build input, so never published. The fake API
// (src/testing/fakeApi.ts) holds the shared editor drafts, its example speech, two pictures and the repository's maps.
import { StrictMode, useMemo } from "react";
import { createRoot } from "react-dom/client";
import drafts from "../../../../contracts/fixtures/activities/editor-drafts.json";
import { AdminShell } from "../AdminShell";
import type { Definition } from "../api";
import "../global.css";
import { useRoute } from "../useRoute";
import { FakeAdminApi } from "../testing/fakeApi";

const DRAFTS = (drafts as { drafts: { kind: string; definition: Definition }[] }).drafts;

function Preview() {
  const fake = useMemo(() => {
    const api = new FakeAdminApi();
    for (const draft of DRAFTS) api.seed(draft.definition, 1);
    api.seedPicture("rocket", "APPROVED");
    api.seedPicture("moon", "DRAFT");
    return api;
  }, []);
  const route = useRoute();
  return <AdminShell route={route} api={fake.api} username="operator" onSignOut={() => undefined} />;
}

const root = document.getElementById("root");
if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <Preview />
    </StrictMode>,
  );
}
