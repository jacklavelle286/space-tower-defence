// Rocket Countdown's rules (MG5): the countdown on a fixed clock, and how high the fuel takes the rocket (it always
// launches: no fuel is still just off the pad).
import { LIMITS } from "@scd/shared";
import { describe, expect, it } from "vitest";
import { clockText, countdownOf, heightShare, LANDMARKS, landmarkIndex, placeOf, secondsLeft } from "./flight";

describe("Rocket Countdown flight", () => {
  it("counts down whole seconds on the clock, never below zero", () => {
    const start = 1_000_000;
    expect(secondsLeft(start, 90, start)).toBe(90);
    expect(secondsLeft(start, 90, start + 400)).toBe(90); // 89.6 left shows as 90
    expect(secondsLeft(start, 90, start + 1000)).toBe(89);
    expect(secondsLeft(start, 90, start + 89_999)).toBe(1);
    expect(secondsLeft(start, 90, start + 90_000)).toBe(0);
    expect(secondsLeft(start, 90, start + 500_000)).toBe(0);
    expect([clockText(90), clockText(65), clockText(9), clockText(0)]).toEqual(["1:30", "1:05", "0:09", "0:00"]);
  });

  it("uses the countdown the play pinned, else the older children's default", () => {
    expect(countdownOf({ countdownSeconds: 90 })).toBe(90);
    expect(countdownOf({})).toBe(LIMITS.games.countdownSeconds.default);
  });

  it("flies higher with more fuel, and always leaves the pad", () => {
    expect(placeOf(0)).toBe("pad");
    expect([placeOf(1), placeOf(3), placeOf(4), placeOf(8), placeOf(12), placeOf(18), placeOf(25), placeOf(99)]).toEqual([
      "clouds",
      "clouds",
      "space",
      "moon",
      "mars",
      "jupiter",
      "stars",
      "stars",
    ]);
    const shares = [0, 1, 4, 8, 12, 18, 25].map(heightShare);
    expect(shares[0]).toBe(0);
    expect(shares.at(-1)).toBe(1);
    expect(shares.every((share, i) => i === 0 || share > shares[i - 1]!)).toBe(true);
    expect(landmarkIndex(LANDMARKS.at(-1)!.fuel)).toBe(LANDMARKS.length - 1);
  });
});
