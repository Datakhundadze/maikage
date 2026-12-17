// Print-size surcharge on the customer's constructor (owner, 2026-12-17).
//
// The base price covers an A4 print. A design the customer enlarges past A4 is
// charged on top, per side:
//   fits the paid A4 box (printSize.paidA4Box: square ≤ 25 × 25 cm, portrait
//   ≤ 21 × 29.7, landscape ≤ 28 × 21)                      → no surcharge
//   larger, longer side ≤ 85 % of the print zone              → "plus", +10 ₾
//   larger than that (up to the whole zone = A3)              → "a3",   +15 ₾
// Centimetres come from the same zone curve the print package uses, so what is
// charged is what gets printed. A newly placed photo starts at 70 % of the zone
// (= 25 cm, A4) — see DEFAULT_PRINT_FILL — so nothing is charged until the
// customer enlarges it.
//
// calculatePrice() is NOT touched: the surcharge is added next to it
// (withSizeExtras) and travels in the same `total`.

import type { BackPrintSize, PriceBreakdown } from "@/lib/pricing";
import { paidA4Box, physicalSizeFromZoneFraction } from "@/lib/printPackage/printSize";

export type SizeTier = "plus" | "a3";

/** Zone fraction a first photo lands at: 0.7 of the zone = 25 cm = the paid A4. */
export const DEFAULT_PRINT_FILL = 0.7;
/** Longer side up to this fraction of the zone = "plus"; above = "a3". */
export const PLUS_MAX_FILL = 0.85;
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
  const fw = Math.min(1, x1 - x0), fh = Math.min(1, y1 - y0);
  return fw > 0 && fh > 0 ? { fw, fh } : null;
}

/** Does the design, at the size the zone curve prints it, fit the paid A4? */
export function fitsPaidA4(ext: Extent): boolean {
  const size = physicalSizeFromZoneFraction(ext.fw, ext.fh);
  if (!size) return true;
  const { maxW, maxH } = paidA4Box(size.widthCm, size.heightCm);
  return size.widthCm <= maxW + 0.01 && size.heightCm <= maxH + 0.01;
}

/**
 * Surcharge tier of one side, or null (A4, nothing extra).
 * Hoodie FRONT is never charged: the pocket keeps it at A4 and it prints at A4.
 */
export function sizeTier(product: string, side: "front" | "back", ext: Extent | null): SizeTier | null {
  if (!ext || !TIERED_PRODUCTS.has(product)) return null;
  if (product === "Hoodie" && side === "front") return null;
  if (fitsPaidA4(ext)) return null;
  return Math.max(ext.fw, ext.fh) <= PLUS_MAX_FILL + EPS ? "plus" : "a3";
}

/** Back print size by what is on the back: lettering / small logo vs a big print. */
export function autoBackSize(ext: Extent | null): BackPrintSize {
  if (!ext) return "small";
  const long = Math.max(ext.fw, ext.fh), short = Math.min(ext.fw, ext.fh);
  return long <= BACK_SMALL_MAX_FILL + EPS || short <= BACK_STRIP_MAX_FILL + EPS ? "small" : "big";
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
