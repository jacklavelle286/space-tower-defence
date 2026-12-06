// A class's card picture in the shop and the pad panel (D4). The six classes' cards are files of the build; a made
// astronaut's (Stage AS, AS2; ADR-0059) come from the run's asset manifest, made from its level-1 drawing. A card that
// fails to load is reported and shown as Nova's, as the scene falls back for a missing frame (Phase 64).
import { assetUrl } from "@scd/shared/assets";
import { useContext, useState } from "react";
import { ArtContext } from "../battlefield/bridgeContext";
import { cardArt, frameUrl } from "../game/assets";

export function ClassCard({ classId, locked }: { classId: string; locked: boolean }) {
  const art = useContext(ArtContext);
  const repo = cardArt(classId, locked);
  const own = frameUrl(art.asset(repo), 1);
  const [failed, setFailed] = useState<string | null>(null);
  const src = failed === own ? frameUrl(repo, 1) : own;
  return (
    <img
      src={assetUrl(src)}
      alt=""
      onError={() => {
        if (failed === own) return;
        console.error(`art missing: ${repo.id} (${own})`);
        setFailed(own);
      }}
    />
  );
}
