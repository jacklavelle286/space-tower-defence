import { afterEach, describe, expect, it } from "vitest";
import { assetUrl, setAssetUrls } from "./index";

afterEach(() => setAssetUrls({}));

describe("assetUrl (Phase 64)", () => {
  it("is the path itself until a build registers its table, and for anything the table does not list", () => {
    expect(assetUrl("/assets/common/nova-l1-idle-01.png")).toBe("/assets/common/nova-l1-idle-01.png");
    setAssetUrls({ "/assets/common/nova-l1-idle-01.png": "/assets/common/nova-l1-idle-01-1a2b3c4d.png" });
    expect(assetUrl("/assets/common/nova-l1-idle-01.png")).toBe("/assets/common/nova-l1-idle-01-1a2b3c4d.png");
    expect(assetUrl("/pictures/v1/lib-0123456789abcdef0123456789abcdef.png")).toBe("/pictures/v1/lib-0123456789abcdef0123456789abcdef.png");
    expect(assetUrl("toString")).toBe("toString"); // never a property of the object itself
  });
});
