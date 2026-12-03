import { describe, it, expect } from "vitest";
import { missingMockupSide, tintHexFor } from "@/lib/blankGarment";
import { COLORS } from "@/lib/catalog";

describe("blank garment side (owner 2026-12-03)", () => {
  it("finds the side without a mockup only when exactly one side has one", () => {
    expect(missingMockupSide(null, "b.png")).toBe("front");
    expect(missingMockupSide("f.png", null)).toBe("back");
    expect(missingMockupSide("f.png", "b.png")).toBeNull();
    expect(missingMockupSide(null, null)).toBeNull();
  });
  it("tints like the live preview", () => {
    expect(tintHexFor("Black")).toBe("#1a1a1a");
    expect(tintHexFor("Dark Navy")).toBe(COLORS.find((c) => c.name === "Dark Navy")!.hex);
    expect(tintHexFor("Nope")).toBe("#FFFFFF");
  });
  it("Dark Navy is clearly blue, not black", () => {
    const hex = COLORS.find((c) => c.name === "Dark Navy")!.hex;
    const b = parseInt(hex.slice(5, 7), 16);
    const r = parseInt(hex.slice(1, 3), 16);
    expect(b).toBeGreaterThanOrEqual(0x50);
    expect(b - r).toBeGreaterThanOrEqual(0x30);
  });
});
