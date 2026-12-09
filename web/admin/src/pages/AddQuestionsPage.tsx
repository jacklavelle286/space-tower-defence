// Add questions (UX2, ADR-0063, UD4): the two ways to add a question on one page, as tabs. Write one is the form that
// was New activity; Draft with AI is the page that was AI drafts (YG3), with its one-at-a-time and many-at-once parts.
import type { AdminApi } from "../api";
import { NewActivityPage } from "../editor/NewActivity";
import { ADD_TABS, hrefOf, type AddTab } from "../routes";
import { TabbedPage } from "../ui/TabbedPage";
import { DraftPage } from "./DraftPage";

const LABEL: Record<AddTab, string> = { write: "Write one", ai: "Draft with AI" };

export function AddQuestionsPage({ api, tab }: { readonly api: AdminApi; readonly tab: AddTab }) {
  return (
    <TabbedPage
      title="Add questions"
      intro="Write a question yourself, or have the AI draft some for a school year and a topic. A new question is a draft until it is checked and published."
      tabsLabel="Ways to add questions"
      tabs={ADD_TABS.map((t) => ({ key: t, label: LABEL[t], href: hrefOf({ page: "add", tab: t }) }))}
      current={tab}
    >
      {tab === "write" ? <NewActivityPage api={api} /> : <DraftPage api={api} />}
    </TabbedPage>
  );
}
