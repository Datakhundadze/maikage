// Size surcharge: A4 is in the base price; larger prints add +10 / +15 ₾ per side.
import { describe, expect, it } from "vitest";
import { calculatePrice, PRICES } from "@/lib/pricing";
import { DEFAULT_PRINT_FILL, SIZE_EXTRA, autoBackSize, designExtent, fitsPaidA4, sizeTier, withSizeExtras } from "@/lib/printTier";
import { physicalSizeForItem } from "@/lib/printPackage/printSize";

const box = (scale: number, scaleY = scale, x = 0.5, y = 0.5, rotation = 0) => ({ x, y, scale, scaleY, rotation });
const ext = (fw: number, fh: number) => ({ fw, fh });

describe("designExtent", () => {
  it("union of boxes; dragging past the zone edge does not shrink it", () => {
    expect(designExtent([])).toBeNull();
    const e = designExtent([box(0.4, 0.2, 0.3, 0.3), box(0.4, 0.2, 0.7, 0.7)])!;
    expect(e.fw).toBeCloseTo(0.8); expect(e.fh).toBeCloseTo(0.6);
    const c = designExtent([box(1, 1, 0.9, 0.5)])!;
    expect(c.fw).toBeCloseTo(1); expect(c.fh).toBeCloseTo(1);
    const d = designExtent([box(0.8, 0.8, 0.95, 0.95)])!;
    expect(d.fw).toBeCloseTo(0.8); expect(d.fh).toBeCloseTo(0.8);
  });
  it("rotation by 90° swaps the sides", () => {
    const e = designExtent([box(0.6, 0.2, 0.5, 0.5, 90)])!;
    expect(e.fw).toBeCloseTo(0.2); expect(e.fh).toBeCloseTo(0.6);
  });
});

describe("sizeTier (owner 2026-12-19: only a design larger than the dashed frame is charged)", () => {
  const raw = (rw: number, rh: number) => ({ fw: Math.min(1, rw), fh: Math.min(1, rh), rw, rh });
  it("anything inside the frame is free, the default placement included", () => {
    for (const aspect of [1, 0.5, 0.7, 1.25, 2]) {
      const e = aspect >= 1 ? ext(DEFAULT_PRINT_FILL, DEFAULT_PRINT_FILL / aspect) : ext(DEFAULT_PRINT_FILL * aspect, DEFAULT_PRINT_FILL);
      expect(sizeTier("T-Shirt", "front", e), `aspect ${aspect}`).toBeNull();
    }
    expect(sizeTier("T-Shirt", "front", ext(0.8, 0.8))).toBeNull();
    expect(sizeTier("T-Shirt", "front", ext(0.95, 0.95))).toBeNull();
    expect(sizeTier("T-Shirt", "front", raw(1, 1))).toBeNull();
    expect(sizeTier("T-Shirt", "front", raw(0.6, 1))).toBeNull();
  });
  it("a little larger than the frame → plus, much larger → a3", () => {
    expect(sizeTier("T-Shirt", "front", raw(1.05, 1.05))).toBe("plus");
    expect(sizeTier("T-Shirt", "front", raw(0.7, 1.15))).toBe("plus");
    expect(sizeTier("T-Shirt", "front", raw(1.3, 1.3))).toBe("a3");
  });
  it("from designExtent: a box enlarged past the frame", () => {
    expect(sizeTier("T-Shirt", "front", designExtent([box(1)]))).toBeNull();
    expect(sizeTier("T-Shirt", "front", designExtent([box(1.1)]))).toBe("plus");
    expect(sizeTier("T-Shirt", "front", designExtent([box(1.5)]))).toBe("a3");
  });
  it("hoodie front is never charged; hoodie back is", () => {
    expect(sizeTier("Hoodie", "front", raw(1.5, 1.5))).toBeNull();
    expect(sizeTier("Hoodie", "back", raw(1.5, 1.5))).toBe("a3");
  });
  it("mug / cap / phone case have no tiers", () => {
    for (const p of ["Mug", "Cap", "Phone Case"]) expect(sizeTier(p, "front", raw(1.5, 1.5))).toBeNull();
  });
  it("fitsPaidA4 still describes the print package's A4 cap", () => {
    expect(fitsPaidA4(ext(0.7, 0.7))).toBe(true);
    expect(fitsPaidA4(ext(1, 1))).toBe(false);
  });
});

describe("autoBackSize", () => {
  it("lettering strip and small logo → small; a big print → big", () => {
    expect(autoBackSize(null)).toBe("small");
    expect(autoBackSize(ext(0.4, 0.12))).toBe("small");
    expect(autoBackSize(ext(0.8, 0.2))).toBe("small");
    expect(autoBackSize(ext(0.45, 0.45))).toBe("small");
    expect(autoBackSize(ext(0.7, 0.7))).toBe("big");
    expect(autoBackSize(ext(0.6, 0.59))).toBe("big");
  });
});

describe("withSizeExtras", () => {
  const tier = PRICES["GILDAN"];
  it("no tier → the very same breakdown object", () => {
    const b = calculatePrice("T-Shirt", "GILDAN", true, false, false);
    expect(withSizeExtras(b, null, null)).toBe(b);
    expect(withSizeExtras(b, null, "a3")).toBe(b); // no back content → back tier ignored
  });
  it("front plus = base + 10; front a3 = base + 15", () => {
    const b = calculatePrice("T-Shirt", "GILDAN", true, false, false);
    expect(withSizeExtras(b, "plus", null).total).toBe(tier.frontOnly + SIZE_EXTRA.plus);
    expect(withSizeExtras(b, "a3", null).total).toBe(tier.frontOnly + SIZE_EXTRA.a3);
  });
  it("both sides enlarged add up on top of the back price", () => {
    const b = calculatePrice("T-Shirt", "GILDAN", true, true, false, "big");
    const p = withSizeExtras(b, "plus", "a3");
    expect(p.total).toBe(tier.backPhoto + 10 + 15);
    expect(p.sizeExtra).toBe(25);
    expect(p.basePrice).toBe(b.basePrice); expect(p.backExtra).toBe(b.backExtra);
  });
});

describe("print package honours the paid tier", () => {
  it("unpaid full-zone design is capped at A4; paid a3 prints 28 cm", () => {
    expect(physicalSizeForItem("T-Shirt", "GILDAN", 1, 1)!.widthCm).toBe(25);
    expect(physicalSizeForItem("T-Shirt", "GILDAN", 1, 1, "a3")!.widthCm).toBe(28);
    expect(physicalSizeForItem("T-Shirt", "GILDAN", 0.6, 1, "a3")!.heightCm).toBe(40);
    expect(physicalSizeForItem("T-Shirt", "GILDAN", 1, 1, null)!.widthCm).toBe(25);
  });
});
