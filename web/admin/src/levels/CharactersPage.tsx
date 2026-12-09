// Characters (UX2, ADR-0063, UD3): the aliens, bosses and astronauts made for the tower defence game, as the tabs of one
// page. Each tab is the page it was before (AM, AB4, AS3), unchanged.
import type { AdminApi } from "../api";
import { CHARACTER_TABS, hrefOf, type CharacterTab } from "../routes";
import { TabbedPage } from "../ui/TabbedPage";
import { AliensPage } from "./aliens/AliensPage";
import { AstronautsPage } from "./astronauts/AstronautsPage";
import { BossesPage } from "./bosses/BossesPage";

const LABEL: Record<CharacterTab, string> = { aliens: "Aliens", bosses: "Bosses", astronauts: "Astronauts" };

export function CharactersPage({ api, tab }: { readonly api: AdminApi; readonly tab: CharacterTab }) {
  return (
    <TabbedPage
      title="Characters"
      intro="Make your own aliens, bosses and astronauts for the tower defence game. A made one reaches children once it is published."
      tabsLabel="Kinds of character"
      tabs={CHARACTER_TABS.map((t) => ({ key: t, label: LABEL[t], href: hrefOf({ page: "characters", tab: t }) }))}
      current={tab}
    >
      {tab === "aliens" && <AliensPage api={api} />}
      {tab === "bosses" && <BossesPage api={api} />}
      {tab === "astronauts" && <AstronautsPage api={api} />}
    </TabbedPage>
  );
}
