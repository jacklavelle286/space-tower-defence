// The new-alien card (Phase 66; owner ask, 2026-11-17): the first time an alien type comes onto the route in a run,
// the battle waits (GameBridge `announcing`) and this card shows its picture, its name and what it does, in a line or
// two a 5-year-old follows (C6.1's traits, COPY.newAlien). "Got it!" (Enter or Space: it has the focus) goes on.
// Bosses too. Reading it aloud needs an approved speech clip that is not tied to an activity slot: a follow-up
// [PROPOSAL; docs/validation/phase-66-new-alien-card.md].
import { escapeOrTrap, ReturnFocus } from "@scd/shared";
import type { AlienStats } from "@scd/game-core";
import type { ArtBinding } from "@scd/shared/manifest";
import { frameUrl } from "@scd/shared/map";
import { COPY } from "../copy/en-GB";
import type { GameBridge } from "../game/GameBridge";
import { alienArt, bossArt } from "../game/assets";
import { alienTraits, TRAIT_ICON, type Trait } from "../game/traits";
import { useHud } from "./useBridge";
import { assetUrl } from "@scd/shared/assets";

/** What the alien does, in short lines: its traits, or its speed when it has none. */
export function alienLines(alien: AlienStats): string[] {
  const t = COPY.newAlien;
  if (alien.boss !== null) return [t.bossLine];
  const lines: string[] = [];
  if (alien.flying) lines.push(t.flying);
  if (alien.armour > 0) lines.push(t.armour);
  if (alien.bubbles > 0) lines.push(t.bubbles);
  if (alien.healer !== null) lines.push(t.healer);
  if (alien.children.length > 0) lines.push(t.children);
  if (alien.cluster) lines.push(t.cluster);
  if (lines.length === 0) lines.push(alien.speed >= 1.5 ? t.fast : alien.speed <= 0.8 ? t.slow : t.plain);
  return lines;
}

/** The line each trait's icon goes beside (Phase 65d, D10.5): a splitter and a carrier share "little ones come out". */
function traitLine(trait: Trait): string {
  const t = COPY.newAlien;
  return { flying: t.flying, armour: t.armour, bubbles: t.bubbles, healer: t.healer, splitter: t.children, carrier: t.children }[trait];
}

/** The card's picture size, px: 160, but at most 1.5 times the file's own pixels (drawn at 2x its battlefield size),
 *  so a small alien (a Bubble Swarm's bubble, 32 px on the battlefield) is not blown up blurred (Phase 65d). */
export function pictureSize(displayWidth: number): number {
  return Math.min(160, Math.round(displayWidth * 2 * 1.5));
}

/** The first frame of the alien's own movement (or a boss's first phase), as the run's art draws it, and its size. */
function pictureOf(art: ArtBinding, type: string, alien: AlienStats): { url: string; size: number } {
  const boss = bossArt(type, alien);
  const asset = art.asset(boss?.phases[0]?.move ?? alienArt(type).move);
  return { url: assetUrl(frameUrl(asset, 1)), size: pictureSize(asset.displaySize[0]) };
}

/** Shows the card while the bridge is announcing a type (mounted by Battlefield, so every battle screen has it). */
export function NewAlienAnnouncements({ bridge, art }: { bridge: GameBridge; art: ArtBinding }) {
  const hud = useHud(bridge);
  return hud.announcing === null || hud.runStatus !== "IN_PROGRESS" ? null : <NewAlienCard bridge={bridge} art={art} type={hud.announcing} />;
}

export function NewAlienCard({ bridge, art, type }: { bridge: GameBridge; art: ArtBinding; type: string }) {
  const alien = bridge.config.aliens[type];
  if (alien === undefined) return null;
  const boss = alien.boss !== null;
  const picture = pictureOf(art, type, alien);
  const icons = new Map(alienTraits(alien, bridge.config.aliens).map((trait) => [traitLine(trait), trait] as const));
  return (
    <div className="bf-overlay">
      <div className="bf-card bf-new-alien" role="dialog" aria-modal="true" aria-labelledby="new-alien-name" onKeyDown={escapeOrTrap(() => bridge.dismissAnnouncement())}>
        <ReturnFocus />
        <p className="bf-new-alien-kicker">{boss ? COPY.newAlien.boss : COPY.newAlien.heading}</p>
        <img src={picture.url} alt="" width={picture.size} height={picture.size} />
        <h2 id="new-alien-name">{alien.name}</h2>
        {alienLines(alien).map((line) => {
          // The trait's icon beside its line, as it shows above the alien on the battlefield (Phase 65d).
          const trait = icons.get(line);
          return (
            <p key={line} className={trait === undefined ? undefined : "bf-new-alien-trait"}>
              {trait !== undefined && <img className="bf-trait-icon" src={assetUrl(TRAIT_ICON[trait].path)} alt="" width={32} height={32} />}
              {line}
            </p>
          );
        })}
        <button type="button" className="bf-big" onClick={() => bridge.dismissAnnouncement()} autoFocus>
          {COPY.newAlien.continue}
        </button>
      </div>
    </div>
  );
}
