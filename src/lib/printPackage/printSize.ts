// Physical print size for the admin "საბეჭდი პაკეტი".
//
// The shop's rule (David, 2026-11-04): a design that fills the whole placement
// zone on the site is printed ~A3, 28 cm wide, height proportional; one that
// looks ~A4 gets ~25 cm; a chest logo is ~8–9 cm. The site's zone is the same
// "full print" frame on every garment (T-shirt 0.35 of the canvas, hoodie
// 0.28), so the size is read from the design's extent RELATIVE TO THE ZONE.
//
// The curve is piecewise-linear through those anchors, not one straight line:
// the shop prints mid-size designs larger than a linear 28·f would (an
// A4-looking design at ~0.7 of the zone is 25 cm, not 19.6). A design that
// fills the zone prints at A3: 28 cm wide, or — when it is portrait — up to
// 40 cm tall. Width is capped at 28 cm and height at 40 cm (max print is A3).
//
// Kids garments: 85 % of that. Cap: fixed ~7.5 cm (physicalSizeForItem).
// Mug and phone case have no rule — null, the file keeps its rendered pixels.

export const MAX_WIDTH_CM = 28;
export const MAX_HEIGHT_CM = 40;
export const PRINT_DPI = 300;

/** Products where the zone → centimetre rule applies. */
const GARMENT_PRODUCTS = new Set(["T-Shirt", "Hoodie", "Tote Bag", "Apron", "Sport"]);

/** Cap: the shop prints ~7–8 cm wide whatever the site placement (David 2026-11-04). */
export const CAP_PRINT_CM = 7.5;

/**
 * PAID SIZE = A4 (owner 2026-12-11): the site sells the A4 print (A3 is not
 * orderable there), yet a design filling the zone came out A3 (28 cm). The
 * print is now capped at what was paid, by the design's proportion:
 *   square-ish (long/short ≤ SQUARE_RATIO) → up to 25 × 25 cm;
 *   portrait → within 21 × 29.7 cm (A4);
 *   landscape → within 28 × 21 cm (A4 turned, 29.7 limited by the 28 cm film).
 * Smaller designs (chest logos, small text) are untouched — only the maximum moves.
 */
export const A4_SQUARE_CM = 25;
export const A4_SHORT_CM = 21;
export const A4_LONG_CM = 29.7;
export const SQUARE_RATIO = 1.2;

export function paidA4Box(widthCm: number, heightCm: number): { maxW: number; maxH: number } {
  const long = Math.max(widthCm, heightCm), short = Math.min(widthCm, heightCm);
  if (short > 0 && long / short <= SQUARE_RATIO) return { maxW: A4_SQUARE_CM, maxH: A4_SQUARE_CM };
  return heightCm > widthCm
    ? { maxW: A4_SHORT_CM, maxH: A4_LONG_CM }
    : { maxW: Math.min(A4_LONG_CM, MAX_WIDTH_CM), maxH: A4_SHORT_CM };
}

function capToPaidA4(size: PhysicalSize): PhysicalSize {
  const w = (size.widthPx / PRINT_DPI) * 2.54;
  const h = (size.heightPx / PRINT_DPI) * 2.54;
  const { maxW, maxH } = paidA4Box(w, h);
  const k = Math.min(1, maxW / w, maxH / h);
  return k < 1 ? toSize(w * k, h * k) : size;
}

/** Kids garments print "slightly smaller" (David 2026-11-04): 85 % of the adult size. */
export const KIDS_SCALE = 0.85;

export function isKidsGarment(subProduct: string | null | undefined): boolean {
  return !!subProduct && /kids/i.test(subProduct);
}

export function hasPhysicalSizeRule(product: string | null | undefined): boolean {
  return !!product && (GARMENT_PRODUCTS.has(product) || product === "Cap");
}

function toSize(w: number, h: number): PhysicalSize {
  return {
    widthCm: Math.max(0.5, round05(w)),
    heightCm: Math.max(0.5, round05(h)),
    widthPx: Math.round((w / 2.54) * PRINT_DPI),
    heightPx: Math.round((h / 2.54) * PRINT_DPI),
  };
}

/**
 * Size for an order item: product-aware wrapper around the zone rule.
 * Cap → the longer side is CAP_PRINT_CM. Kids garment → adult size × KIDS_SCALE.
 */
export function physicalSizeForItem(
  product: string | null | undefined,
  subProduct: string | null | undefined,
  fw: number,
  fh: number,
  /** ADD-ONLY 2026-12-17: the side's paid size surcharge (design_state
   *  sizeTier). When present the customer paid for a print larger than A4, so
   *  the A4 cap is not applied. Absent → exactly the previous behaviour. */
  paidTier?: "plus" | "a3" | null,
): PhysicalSize | null {
  if (!(fw > 0) || !(fh > 0) || !Number.isFinite(fw) || !Number.isFinite(fh)) return null;
  if (product === "Cap") {
    const k = CAP_PRINT_CM / Math.max(fw, fh);
    return toSize(fw * k, fh * k);
  }
  if (!product || !GARMENT_PRODUCTS.has(product)) return null;
  const zone = physicalSizeFromZoneFraction(fw, fh);
  const adult = zone && !paidTier ? capToPaidA4(zone) : zone;
  if (!adult || !isKidsGarment(subProduct)) return adult;
  const wCm = (adult.widthPx / PRINT_DPI) * 2.54 * KIDS_SCALE;
  const hCm = (adult.heightPx / PRINT_DPI) * 2.54 * KIDS_SCALE;
  return toSize(wCm, hCm);
}

/** [fraction of the zone, centimetres] for the design's WIDTH (landscape / square). */
const WIDTH_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.3, 8.5],
  [0.7, 25],
  [1, MAX_WIDTH_CM],
];
/** Same for a PORTRAIT design's height: a full-zone portrait print uses the
 *  whole A3 height (40 cm), not a 28 cm square. */
const HEIGHT_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.3, 8.5],
  [0.7, 25],
  [1, MAX_HEIGHT_CM],
];

function curve(anchors: ReadonlyArray<readonly [number, number]>, f: number): number {
  const last = anchors[anchors.length - 1];
  if (f >= last[0]) return last[1];
  for (let i = 1; i < anchors.length; i++) {
    const [f1, c1] = anchors[i];
    if (f <= f1) {
      const [f0, c0] = anchors[i - 1];
      return c0 + ((f - f0) / (f1 - f0)) * (c1 - c0);
    }
  }
  return last[1];
}

const round05 = (v: number) => Math.round(v * 2) / 2;

export interface PhysicalSize {
  widthCm: number;
  heightCm: number;
  /** Pixel size of the PNG at PRINT_DPI. */
  widthPx: number;
  heightPx: number;
}

/**
 * @param fw design width as a fraction of the zone width
 * @param fh design height as a fraction of the zone height (zones are square)
 */
export function physicalSizeFromZoneFraction(fw: number, fh: number): PhysicalSize | null {
  if (!(fw > 0) || !(fh > 0) || !Number.isFinite(fw) || !Number.isFinite(fh)) return null;
  // The longer side drives the size; portrait designs follow the A3 height curve.
  const portrait = fh > fw;
  const f = portrait ? fh : fw;
  const cmPerZone = curve(portrait ? HEIGHT_ANCHORS : WIDTH_ANCHORS, f) / f;
  let w = fw * cmPerZone;
  let h = fh * cmPerZone;
  if (w > MAX_WIDTH_CM) { h *= MAX_WIDTH_CM / w; w = MAX_WIDTH_CM; }
  if (h > MAX_HEIGHT_CM) { w *= MAX_HEIGHT_CM / h; h = MAX_HEIGHT_CM; }
  return toSize(w, h);
}
