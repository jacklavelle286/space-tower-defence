import { describe, expect, it } from "vitest";
import { withoutPlanCodes } from "./plainText";

describe("withoutPlanCodes (UX7)", () => {
  it("takes out a bracketed plan code and keeps the rest", () => {
    expect(withoutPlanCodes("year 1 check format (S12)")).toBe("year 1 check format");
    expect(withoutPlanCodes("a parent (C6.3), or a boss (C7)")).toBe("a parent, or a boss");
    expect(withoutPlanCodes("NC14.En.Y1.WR-3")).toBe("NC14.En.Y1.WR-3");
    expect(withoutPlanCodes("Sums (to 10)")).toBe("Sums (to 10)");
  });
});
