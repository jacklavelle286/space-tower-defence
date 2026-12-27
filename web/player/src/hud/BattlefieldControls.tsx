// Everything the child uses on the battlefield (Phase 31, M2-09; D4, D5): the shop, the keyboard pads, the panel for
// a selected pad, the powers tray, the Send home and Keys dialogs, and the keyboard map (battlefieldKeys.ts) on
// document. The HUD bar (battlefield/Hud.tsx) stays separate. Both the real run screen and the local slice use this.
//
// React re-renders only on the bridge's throttled events (hud, selectionChanged: at most 10 a second, spine S10); the
// key handler reads the latest values through refs, so it never re-subscribes per event.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { canStartWave, type GameBridge, type HudState } from "../game/GameBridge";
import { PadPanel } from "../battlefield/PadPanel";
import { REMOTE_BUTTON_EVENT } from "../wii/controls";
import { remoteMode } from "../wii/remoteMode";
import { useRemoteDropped } from "../wii/RemoteSign";
import type { RemoteService } from "../wii/service";
import { keyAction, type KeyAction, REMOTE_BATTLE_MAP, remoteAction, type RemoteBattleButton } from "./battlefieldKeys";
import { KeysDialog, SendHomeDialog } from "./Dialogs";
import { FOCUS_FIRST_PAD, PadButtons } from "./PadButtons";
import { aimChoices } from "./padNav";
import { firePower, PowersTray, trayPowers } from "./PowersTray";
import { Shop } from "./Shop";

interface SendHome {
  readonly padId: string;
  readonly name: string;
  readonly refund: number;
}

function isBattleButton(button: string): button is RemoteBattleButton {
  return Object.hasOwn(REMOTE_BATTLE_MAP, button);
}

/** A dialog or the learning panel is open: battlefield shortcuts stand down (D5.1). */
function modalOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}

export function BattlefieldControls({
  bridge,
  hud,
  active,
  remote = remoteMode,
}: {
  bridge: GameBridge;
  hud: HudState;
  /** The board is in play (not behind the learning panel or an end screen). */
  active: boolean;
  /** WR3: the Wii Remote; the wave pauses when it goes to sleep or out of reach. */
  remote?: Pick<RemoteService, "subscribe" | "status">;
}) {
  const [sendHome, setSendHome] = useState<SendHome | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const latest = useRef({ hud, active });

  const pauseForDialog = () => {
    if (bridge.battle?.status === "IN_WAVE") bridge.pause(); // C2.1: an open dialog pauses the wave
  };
  // WR3: a remote that sleeps or goes out of reach pauses the wave, as a dialog does (the sign says what to do).
  useRemoteDropped(remote, () => {
    if (bridge.battle?.status === "IN_WAVE" && !bridge.paused) bridge.pause();
  });
  const openSendHome = () => {
    const selection = bridge.selection();
    if (selection?.tower == null || selection.sellRefund === null) return;
    pauseForDialog();
    setSendHome({ padId: selection.padId, name: selection.tower.name, refund: selection.sellRefund });
  };
  const openKeys = () => {
    pauseForDialog();
    setKeysOpen(true);
  };
  const actions = useRef({ openSendHome, openKeys });
  // The key handler below is registered once; these refs give it the latest values after every render.
  useLayoutEffect(() => {
    latest.current = { hud, active };
    actions.current = { openSendHome, openKeys };
  });

  useEffect(() => {
    const initials: Record<string, string> = {};
    for (const id of bridge.config.waveSet.classes) {
      const name = bridge.config.classes[id]?.name;
      if (name !== undefined) initials[name.charAt(0).toLowerCase()] = id;
    }
    const battleNow = () => {
      const { hud: now, active: playing } = latest.current;
      return !playing ? "OTHER" : now.battle === "IN_WAVE" ? "IN_WAVE" : now.battle === "PREP" ? "PREP" : "OTHER";
    };
    const onKey = (e: KeyboardEvent) => {
      const focus = document.activeElement as HTMLElement | null;
      const action = keyAction(e, {
        focusTag: focus?.tagName ?? null,
        focusEditable: focus?.isContentEditable === true,
        modalOpen: modalOpen(),
        initials,
        aiming: latest.current.hud.aiming !== null,
        battle: battleNow(),
      });
      if (action === null) return;
      e.preventDefault();
      run(action);
    };
    // The Wii Remote's own buttons (WR1): the same actions, by the same rules (battlefieldKeys.ts).
    const onRemote = (e: Event) => {
      const button = (e as CustomEvent<string>).detail;
      if (!isBattleButton(button)) return;
      const action = remoteAction(button, { modalOpen: modalOpen(), aiming: latest.current.hud.aiming !== null, battle: battleNow() });
      if (action !== null) run(action);
    };
    const run = (action: KeyAction) => {
      const now = latest.current.hud;
      const selection = bridge.selection();
      switch (action.kind) {
        case "arm": {
          const card = now.shop.find((c) => c.classId === action.classId);
          if (card === undefined || card.state !== "ok") return;
          const choose = bridge.armed !== action.classId;
          bridge.arm(choose ? action.classId : null);
          if (choose) window.dispatchEvent(new Event(FOCUS_FIRST_PAD));
          return;
        }
        case "escape":
          if (bridge.aim !== null) bridge.cancelAim();
          else if (bridge.armed !== null) bridge.arm(null);
          else if (bridge.selectedPad !== null) bridge.selectPad(null);
          return;
        case "upgrade":
          if (selection?.tower != null && selection.upgradeCost !== null) bridge.upgrade(selection.padId);
          return;
        case "sendHome":
          actions.current.openSendHome();
          return;
        case "cycleAim": {
          if (selection?.tower == null) return;
          const choices = aimChoices(bridge.config, selection.tower.classId, selection.tower.level);
          if (choices.length < 2) return;
          const next = choices[(choices.indexOf(selection.tower.targeting) + 1) % choices.length];
          if (next !== undefined) bridge.setTargeting(selection.padId, next);
          return;
        }
        case "power": {
          const power = trayPowers(bridge).find((p) => p.key === action.key);
          if (power !== undefined) firePower(bridge, power);
          return;
        }
        case "moveAim":
          bridge.moveAim(action.steps);
          return;
        case "dropAim":
          bridge.dropAim();
          return;
        case "pause":
          if (now.paused) bridge.resume();
          else bridge.pause();
          return;
        case "speed":
          bridge.setSpeed(now.speed === 2 ? 1 : 2);
          return;
        case "ready":
          if (canStartWave(now)) bridge.startWave();
          return;
        case "keys":
          actions.current.openKeys();
          return;
        case "nextTower": {
          const ready = now.shop.filter((c) => c.state === "ok");
          if (ready.length === 0) return;
          const at = ready.findIndex((c) => c.classId === bridge.armed);
          const next = ready[(at + 1) % ready.length];
          if (next === undefined) return;
          bridge.arm(next.classId);
          window.dispatchEvent(new Event(FOCUS_FIRST_PAD));
          return;
        }
      }
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener(REMOTE_BUTTON_EVENT, onRemote);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener(REMOTE_BUTTON_EVENT, onRemote);
    };
  }, [bridge]);

  return (
    <>
      {active && <Shop bridge={bridge} hud={hud} onKeys={openKeys} />}
      {active && <PadButtons bridge={bridge} hud={hud} />}
      {active && <PadPanel bridge={bridge} credits={hud.credits} onSendHome={openSendHome} />}
      {active && <PowersTray bridge={bridge} hud={hud} />}

      {sendHome !== null && (
        <SendHomeDialog
          name={sendHome.name}
          refund={sendHome.refund}
          onKeep={() => setSendHome(null)}
          onSend={() => {
            bridge.sell(sendHome.padId);
            bridge.selectPad(null);
            setSendHome(null);
          }}
        />
      )}
      {keysOpen && <KeysDialog onClose={() => setKeysOpen(false)} />}
    </>
  );
}
