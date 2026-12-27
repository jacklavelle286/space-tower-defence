// @vitest-environment jsdom
// WR3: the remote's sign, and a game paused when the remote drops out.
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { COPY } from "../copy/en-GB";
import { RemoteSign, signOf, useRemoteDropped } from "./RemoteSign";
import type { RemoteService, RemoteStatus } from "./service";

function fakeService(status: RemoteStatus, enabled = true) {
  const listeners = new Set<() => void>();
  const s = {
    status,
    enabled,
    seen: status.kind === "connected",
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    to(next: RemoteStatus) {
      s.status = next;
      if (next.kind === "connected") s.seen = true;
      for (const l of listeners) l();
    },
  };
  return s;
}

describe("the remote's sign (WR3)", () => {
  it("says what to do when the remote sleeps, goes away after it was connected, or runs low", () => {
    expect(signOf({ kind: "connected", batteryLow: false, nunchuk: true }, true)).toBeNull();
    expect(signOf({ kind: "connected", batteryLow: true, nunchuk: true }, true)).toBe(COPY.wii.sign.battery);
    expect(signOf({ kind: "asleep" }, true)).toBe(COPY.wii.sign.asleep);
    expect(signOf({ kind: "waiting" }, true)).toBe(COPY.wii.sign.gone);
    expect(signOf({ kind: "waiting" }, false)).toBeNull(); // never connected on this page: no sign
    expect(signOf({ kind: "off" }, true)).toBeNull();
  });

  it("shows, and hides again, as the status changes; never with the switch off", () => {
    const service = fakeService({ kind: "connected", batteryLow: false, nunchuk: true });
    render(<RemoteSign service={service as unknown as RemoteService} />);
    expect(screen.getByRole("status", { hidden: true }).hidden).toBe(true);
    act(() => service.to({ kind: "asleep" }));
    expect(screen.getByRole("status").textContent).toBe(COPY.wii.sign.asleep);
    act(() => service.to({ kind: "connected", batteryLow: false, nunchuk: true }));
    expect(screen.getByRole("status", { hidden: true }).hidden).toBe(true);

    const off = fakeService({ kind: "asleep" }, false);
    render(<RemoteSign service={off as unknown as RemoteService} />);
    expect(screen.getAllByRole("status", { hidden: true }).every((el) => el.hidden)).toBe(true);
  });

  it("a game is told when a connected remote sleeps or goes away, not when it was never there", () => {
    const service = fakeService({ kind: "waiting" });
    const dropped = vi.fn();
    function Game() {
      useRemoteDropped(service, dropped);
      return null;
    }
    render(<Game />);
    act(() => service.to({ kind: "waiting" }));
    expect(dropped).not.toHaveBeenCalled();
    act(() => service.to({ kind: "connected", batteryLow: false, nunchuk: false }));
    act(() => service.to({ kind: "asleep" }));
    expect(dropped).toHaveBeenCalledOnce();
    act(() => service.to({ kind: "connected", batteryLow: false, nunchuk: false }));
    act(() => service.to({ kind: "waiting" }));
    expect(dropped).toHaveBeenCalledTimes(2);
  });
});
