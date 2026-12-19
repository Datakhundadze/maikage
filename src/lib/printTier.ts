// Print-size surcharge on the customer's constructor.
//
// Owner, 2026-12-19 (replaces the 2026-12-17 „past A4" threshold, which charged
// as soon as a photo was enlarged even a little): the dashed frame the customer
// sees (the whole print zone) is in the base price. Only a design LARGER than
// that frame is charged, per side:
//   fits inside the frame (longer side ≤ the zone)            → no surcharge
//   up to 15 % larger than the frame                          → "plus", +10 ₾
//   more than that                                            → "a3",   +15 ₾
// No extra frame is drawn (owner: „არ გამოაჩინო არაფერი დამატებითი ჩარჩო").
// An unpaid side still prints capped at A4 in the print package; a paid side
// prints up to A3. A newly placed photo starts at 70 % of the zone (A4).
//
// calculatePrice() is NOT touched: the surcharge is added next to it
// (withSizeExtras) and travels in the same `total`.

import type { BackPrintSize, PriceBreakdown } from "@/lib/pricing";
import { paidA4Box, physicalSizeFromZoneFraction } from "@/lib/printPackage/printSize";

export type SizeTier = "plus" | "a3";

/** Zone fraction a first photo lands at: 0.7 of the zone = 25 cm = the paid A4. */
export const DEFAULT_PRINT_FILL = 0.7;
/** Longer side up to this multiple of the frame (zone) = "plus"; above = "a3". */
export const PLUS_MAX_FILL = 1.15;
/** ₾ per side. */
export const SIZE_EXTRA: Record<SizeTier, number> = { plus: 10, a3: 15 };

/** Back print "small" (lettering / small logo): longer side up to this… */
export const BACK_SMALL_MAX_FILL = 0.45;
/** …or a one-line strip no taller (or wider) than this, whatever its length. */
export const BACK_STRIP_MAX_FILL = 0.2;

/** Products with the zone → centimetre rule (printSize GARMENT_PRODUCTS). */
const TIERED_PRODUCTS = new Set(["T-Shirt", "Hoodie", "Tote Bag", "Apron", "Sport"]);

/** Can this product's print be enlarged past A4 for a surcharge at all? */
export const hasSizeTiers = (product: string) => TIERED_PRODUCTS.has(product);

const EPS = 0.005;

export interface LayerBox {
  x: number;
  y: number;
  scale: number;
  scaleY?: number;
  rotation?: number;
}

export interface Extent {
  /** design width / height as fractions of the zone, each capped at 1 */
  fw: number;
  fh: number;
  /** the same, NOT capped: above 1 = larger than the dashed frame */
  rw?: number;
  rh?: number;
}

/** Size of the union of the layers' window boxes (rotation honoured), in zone fractions. */
export function designExtent(boxes: LayerBox[]): Extent | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) {
    const w = b.scale, h = b.scaleY ?? b.scale;
    if (!(w > 0) || !(h > 0)) continue;
    const r = ((b.rotation ?? 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    const bw = w * c + h * s, bh = w * s + h * c;
    x0 = Math.min(x0, b.x - bw / 2); x1 = Math.max(x1, b.x + bw / 2);
    y0 = Math.min(y0, b.y - bh / 2); y1 = Math.max(y1, b.y + bh / 2);
  }
  if (!Number.isFinite(x0)) return null;
  // A layer dragged past the zone's edge is still drawn (and printed) whole, so
  // the size is the union's own, not its part inside the zone; 1 = the maximum
  // print (A3), as in the print package.
  const rw = x1 - x0, rh = y1 - y0;
  const fw = Math.min(1, rw), fh = Math.min(1, rh);
  return fw > 0 && fh > 0 ? { fw, fh, rw, rh } : null;
}

/** Does the design, at the size the zone curve prints it, fit the paid A4? */
export function fitsPaidA4(ext: Extent): boolean {
  const size = physicalSizeFromZoneFraction(ext.fw, ext.fh);
  if (!size) return true;
  const { maxW, maxH } = paidA4Box(size.widthCm, size.heightCm);
  return size.widthCm <= maxW + 0.01 && size.heightCm <= maxH + 0.01;
}

/**
 * Surcharge tier of one side, or null (inside the frame, nothing extra).
 * Hoodie FRONT is never charged: the pocket keeps it at A4 and it prints at A4.
 */
export function sizeTier(product: string, side: "front" | "back", ext: Extent | null): SizeTier | null {
  if (!ext || !TIERED_PRODUCTS.has(product)) return null;
  if (product === "Hoodie" && side === "front") return null;
  const long = Math.max(ext.rw ?? ext.fw, ext.rh ?? ext.fh);
  if (long <= 1 + EPS) return null;
  return long <= PLUS_MAX_FILL + EPS ? "plus" : "a3";
}

/** Back print size by what is on the back: lettering / small logo vs a big print. */
export function autoBackSize(ext: Extent | null): BackPrintSize {
  if (!ext) return "small";
  const long = Math.max(ext.fw, ext.fh), short = Math.min(ext.fw, ext.fh);
  return long <= BACK_SMALL_MAX_FILL + EPS || short <= BACK_STRIP_MAX_FILL + EPS ? "small" : "big";
}

/** What the customer paid for on one side of a site order, for the print /
 *  press staff: "A4" unless the side carries a size surcharge. */
export function paidSizeLabel(designState: unknown, side: "front" | "back"): string {
  const sd = designState && typeof designState === "object" ? (designState as Record<string, { sizeTier?: string } | null>)[side] : null;
  return sd?.sizeTier === "a3" ? "A3 (+15₾)" : sd?.sizeTier === "plus" ? "A4-ზე დიდი (+10₾)" : "A4";
}

export type PricedBreakdown = PriceBreakdown & {
  /** ₾ added for prints larger than A4 (front + back). Absent when 0. */
  sizeExtra?: number;
  frontTier?: SizeTier;
  backTier?: SizeTier;
};

/** calculatePrice()'s breakdown plus the size surcharge; identical object shape when there is none. */
export function withSizeExtras(b: PriceBreakdown, front: SizeTier | null, back: SizeTier | null): PricedBreakdown {
  const f = b.hasFront && front ? front : null;
  const k = b.hasBack && back ? back : null;
  const extra = (f ? SIZE_EXTRA[f] : 0) + (k ? SIZE_EXTRA[k] : 0);
  if (!extra) return b;
  return { ...b, total: b.total + extra, sizeExtra: extra, ...(f ? { frontTier: f } : {}), ...(k ? { backTier: k } : {}) };
}
