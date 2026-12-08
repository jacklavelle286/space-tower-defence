// Rocket Countdown's rules on the browser (scope-more-games.md §4, D4; MG5): the countdown the play pinned at its start
// (R77 `countdownSeconds`, chosen by the child's school year), the time left on a clock, and how high the fuel (right
// answers) takes the rocket. Heights are places a child knows, not numbers [ASSUMPTION until the MG5 gate]: the rocket
// always launches (no fail state), so no fuel still takes it just off the launch pad.
import { LIMITS } from "@scd/shared";
import type { PlayView } from "../types";

/** Where the rocket gets to, lowest first, and the fuel (right answers) it needs to get there. */
export const LANDMARKS = [
  { place: "pad", fuel: 0 },
  { place: "clouds", fuel: 1 },
  { place: "space", fuel: 4 },
  { place: "moon", fuel: 8 },
  { place: "mars", fuel: 12 },
  { place: "jupiter", fuel: 18 },
  { place: "stars", fuel: 25 },
] as const;

export type Place = (typeof LANDMARKS)[number]["place"];

/** How far up the landmarks the fuel goes (0 = just off the pad). */
export function landmarkIndex(fuel: number): number {
  let index = 0;
  LANDMARKS.forEach((landmark, i) => {
    if (fuel >= landmark.fuel) index = i;
  });
  return index;
}

export function placeOf(fuel: number): Place {
  return LANDMARKS[landmarkIndex(fuel)]!.place;
}

/** The share of the sky the rocket climbs, 0 to 1, for the flight's end. */
export function heightShare(fuel: number): number {
  return landmarkIndex(fuel) / (LANDMARKS.length - 1);
}

/** The play's countdown: what R77 pinned, else (a play from before MG5's server) the older children's default. */
export function countdownOf(play: Pick<PlayView, "countdownSeconds">): number {
  return play.countdownSeconds ?? LIMITS.games.countdownSeconds.default;
}

/** Whole seconds left, never below 0, on a clock in milliseconds. */
export function secondsLeft(startedAt: number, seconds: number, now: number): number {
  return Math.max(0, Math.ceil(seconds - (now - startedAt) / 1000));
}

/** "1:05". */
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
