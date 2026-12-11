// @vitest-environment jsdom
// WR1: Wii Remote mode in Settings: one switch (remembered on this computer), Connect, and a line saying what the
// remote is doing (WR2: and where the sensor bar is); in a browser without WebHID, a line saying it needs Chrome or Edge.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { RemoteService } from "../wii/service";
import type { Hid } from "../wii/webhid";
import { WiiSettingsPanel } from "./WiiSettingsPanel";

afterEach(cleanup);

const hid: Hid = {
  getDevices: async () => [],
  requestDevice: async () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
};

describe("WiiSettingsPanel (WR1)", () => {
  it("off by default; switching on shows the steps and Connect, and is remembered", async () => {
    const stored = new Map<string, string>();
    const service = new RemoteService({ hid, storage: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => void stored.set(k, v) }, every: () => () => {} });
    render(<WiiSettingsPanel service={service} />);
    const toggle = screen.getByRole("checkbox", { name: "Wii Remote mode" });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    expect(screen.queryByRole("button", { name: "Connect a Wii Remote" })).toBeNull();
    await act(async () => fireEvent.click(toggle));
    expect((toggle as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("status").textContent).toMatch(/DolphinBar in mode 4/u);
    expect(screen.getByRole("button", { name: "Connect a Wii Remote" })).toBeTruthy();
    expect(stored.get("scd-wii")).toBe('{"enabled":true,"bar":"below"}');
  });

  it("asks where the sensor bar is, below the screen unless chosen (WR2)", async () => {
    const stored = new Map<string, string>([["scd-wii", '{"enabled":true}']]);
    const service = new RemoteService({ hid, storage: { getItem: (k) => stored.get(k) ?? null, setItem: (k, v) => void stored.set(k, v) }, every: () => () => {} });
    render(<WiiSettingsPanel service={service} />);
    expect(screen.getByRole("group", { name: "Where is the sensor bar?" })).toBeTruthy();
    expect((screen.getByRole("radio", { name: "Below the screen" }) as HTMLInputElement).checked).toBe(true);
    await act(async () => fireEvent.click(screen.getByRole("radio", { name: "Above the screen" })));
    expect((screen.getByRole("radio", { name: "Above the screen" }) as HTMLInputElement).checked).toBe(true);
    expect(JSON.parse(stored.get("scd-wii") ?? "{}")).toEqual({ enabled: true, bar: "above" });
  });

  it("without WebHID: says it needs Chrome or Edge, and has no switch", () => {
    render(<WiiSettingsPanel service={new RemoteService({ hid: null })} />);
    expect(screen.getByText(/Google Chrome or Microsoft Edge/u)).toBeTruthy();
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});
