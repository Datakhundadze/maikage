// DTF sketch jobs (2026-12-05).
//
// Keti sends one Corel PDF page with several walk-in / Messenger orders drawn
// on garment mock-ups, with typed notes (sizes × qty, colour, "only front",
// "A3 on the back"…). Here:
//   1. the page is read by AI (edge function dtf-sketch) → order cards,
//   2. print sizes come from the shop's size table (printWidthCm),
//   3. if the PDF has a separate PRINT layer (Corel layer → PDF optional
//      content group) the prints are cut from it at 300 DPI, per side and size
//      group, and go to the DTF queue linked to the card (dtf_items.job_id).
// The press operator sees each card with its sketch, garment, colour, sizes
// and print sizes on the DTF page. Schema: migrations/20261205130000_dtf_jobs.sql

import { supabase } from "@/integrations/supabase/client";
import { DTF_BUCKET, SHEET_WIDTH_CM, signedUrls, thumbPath, trimTransparent, type DtfItem } from "./dtf";
import type { PdfDoc } from "./pdfSplit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export type Product = "tshirt" | "hoodie" | "sweatshirt" | "longsleeve" | "polo" | "kit" | "cap" | "bag" | "other";
export type Placement = "full" | "chest" | "neck" | "number" | "other";
export type Side = "front" | "back" | "sleeve" | "other";

export const PRODUCT_LABEL: Record<Product, string> = {
  tshirt: "მაისური", hoodie: "ჰუდი", sweatshirt: "სვიტერი", longsleeve: "გრძელსახელოიანი",
  polo: "პოლო", kit: "სპორტული ფორმა", cap: "კეპი", bag: "ჩანთა", other: "სხვა",
};
export const SIDE_LABEL: Record<Side, string> = { front: "წინ", back: "ზურგზე", sleeve: "სახელოზე", other: "სხვა" };
export const PLACEMENT_LABEL: Record<Placement, string> = {
  full: "სრული", chest: "გულთან", neck: "კისერთან", number: "ნომერი", other: "სხვა",
};

export interface SizeQty { size: string; qty: number }
export interface SideGroup { key: string; label: string; qty: number; width_cm: number }
export interface JobSide {
  side: Side;
  placement: Placement;
  width_fraction: number | null;
  note: string | null;
  groups: SideGroup[];
}
export interface DtfJob {
  id: string;
  created_at: string;
  source_name: string | null;
  page: number | null;
  sketch_path: string | null;
  product: Product | null;
  color: string | null;
  quality: string | null;
  sizes: SizeQty[];
  total_qty: number | null;
  sides: JobSide[];
  client: string | null;
  notes: string | null;
  status: "open" | "done" | "archived";
}

// ─── size table (David, 2026-12-05) ────────────────────────────────────────
// front / back standard: XS–M 25 · L 27 · XL+ 28 · kids 20
// chest / neck logo:     XS–M 7.5 · L+ 8 · kids 6
// hoodie FRONT: never over A4 width (≈21 cm) — the pocket.
// A print that is clearly small on the sketch → proportional to the garment.

export function normSize(s: string): string {
  const t = s.trim().toUpperCase().replace(/\s+/g, "");
  if (/^(KID|KIDS|ბავშ)/i.test(s.trim())) return "KIDS";
  const m = t.match(/^(\d)XL$/);
  if (m) return `${m[1]}XL`;
  const x = t.match(/^(X{2,5})L$/);
  if (x) return `${x[1].length}XL`;
  return t;
}

type Bucket = "kids" | "s" | "l" | "xl";
function bucketOf(size: string): Bucket {
  const s = normSize(size);
  if (s === "KIDS" || /^\d{1,2}$/.test(s) || /^\d+-\d+$/.test(s)) return "kids";
  if (s === "XS" || s === "S" || s === "M" || s === "XXS") return "s";
  if (s === "L") return "l";
  return "xl";
}
const BUCKET_LABEL: Record<Bucket, string> = { kids: "ბავშვის", s: "XS–M", l: "L", xl: "XL+" };
const FULL_CM: Record<Bucket, number> = { kids: 20, s: 25, l: 27, xl: 28 };
const LOGO_CM: Record<Bucket, number> = { kids: 6, s: 7.5, l: 8, xl: 8 };
/** approx. garment body width (shoulder seam to shoulder seam), cm */
const BODY_CM: Record<Bucket, number> = { kids: 40, s: 51, l: 55, xl: 59 };
const HOODIE_FRONT_MAX_CM = 21;
const CAP_CM = 9;
/** below this share of the body width a "full" print is treated as deliberately small */
const SMALL_FRACTION = 0.38;

const r05 = (v: number) => Math.round(v * 2) / 2;

/**
 * The size table's number is the print's LONGER side (owner 2026-12-11: a tall
 * print came out 27 × 57 cm — „a tall Dr Doom is about 28 high × 12 wide").
 * Returns the width for a `w × h` px print whose longer side is `sizeCm`.
 */
export function widthForLongSide(sizeCm: number, wPx: number, hPx: number): number {
  if (!(wPx > 0) || !(hPx > 0) || hPx <= wPx) return sizeCm;
  return Math.round(((sizeCm * wPx) / hPx) * 100) / 100;
}

/**
 * Whether a side's size is the print's longer side: a standard full print
 * (front / back, from the size table). Small deliberate prints and logos keep
 * the number as their measured width.
 */
export function sizeIsLongSide(side: { placement: Placement; width_fraction?: number | null }): boolean {
  if (side.placement !== "full") return false;
  const f = side.width_fraction;
  return !(f && f > 0 && f < SMALL_FRACTION);
}

export function printWidthCm(
  product: Product | null, side: Side, placement: Placement, bucket: Bucket,
  widthFraction: number | null, note: string | null,
): number {
  if (product === "cap") return CAP_CM;
  const frac = widthFraction && widthFraction > 0 && widthFraction <= 1 ? widthFraction : null;
  let w: number;
  if (placement === "chest" || placement === "neck") {
    w = LOGO_CM[bucket];
  } else if (placement === "full") {
    if (note && /A3|ა3/i.test(note)) w = SHEET_WIDTH_CM;
    else if (frac !== null && frac < SMALL_FRACTION) w = r05(frac * BODY_CM[bucket]);
    else w = FULL_CM[bucket];
  } else {
    w = frac !== null ? r05(frac * BODY_CM[bucket]) : FULL_CM[bucket];
  }
  if (product === "hoodie" && side === "front") w = Math.min(w, HOODIE_FRONT_MAX_CM);
  return Math.max(3, Math.min(SHEET_WIDTH_CM, w));
}

/** Size groups of a side: sizes that get the same print width are merged. */
export function sideGroups(
  product: Product | null, side: Side, placement: Placement, widthFraction: number | null,
  note: string | null, sizes: SizeQty[], totalQty: number | null,
): SideGroup[] {
  const list = sizes.filter((s) => s.qty > 0);
  if (!list.length) {
    return [{ key: "all", label: "ყველა ზომა", qty: Math.max(1, totalQty || 1), width_cm: printWidthCm(product, side, placement, "l", widthFraction, note) }];
  }
  const byWidth = new Map<number, { sizes: string[]; qty: number; bucket: Bucket }>();
  for (const s of list) {
    const b = bucketOf(s.size);
    const w = printWidthCm(product, side, placement, b, widthFraction, note);
    const g = byWidth.get(w) ?? { sizes: [], qty: 0, bucket: b };
    g.sizes.push(normSize(s.size));
    g.qty += s.qty;
    byWidth.set(w, g);
  }
  return [...byWidth.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([w, g]) => ({ key: g.sizes.join("+"), label: g.sizes.join(", ") || BUCKET_LABEL[g.bucket], qty: g.qty, width_cm: w }));
}

export function parseSizes(text: string): SizeQty[] {
  // "L-12, XL-4" · "M 6, S 3" · "2XL-1"
  const out: SizeQty[] = [];
  for (const part of text.split(/[,;\n]+/)) {
    const m = part.trim().match(/^([A-Za-zა-ჰ0-9]+?)\s*[-–:x×\s]\s*(\d+)/);
    if (m) out.push({ size: normSize(m[1]), qty: parseInt(m[2], 10) });
  }
  return out;
}
export const sizesText = (s: SizeQty[]) => s.map((x) => `${x.size}-${x.qty}`).join(", ");

// ─── AI card reading ───────────────────────────────────────────────────────

export type Box = [number, number, number, number]; // ymin, xmin, ymax, xmax · 0–1000
export interface AiSide { side?: string; placement?: string; print_box?: number[]; raw_box?: unknown; width_fraction?: number; note?: string; sizes?: { size?: string; qty?: number }[] }
export interface AiCard {
  box?: number[]; product?: string; color?: string; quality?: string | null;
  sizes?: { size?: string; qty?: number }[]; total_qty?: number | null;
  sides?: AiSide[]; client?: string | null; notes?: string | null;
}

export async function readSketch(page: HTMLCanvasElement, mode: "page" | "card" = "page"): Promise<AiCard[]> {
  const s = Math.min(1, (mode === "card" ? 1800 : 2400) / Math.max(page.width, page.height));
  const c = document.createElement("canvas");
  c.width = Math.round(page.width * s);
  c.height = Math.round(page.height * s);
  const x = c.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(page, 0, 0, c.width, c.height);
  const image = c.toDataURL("image/jpeg", 0.88);
  const { data, error } = await supabase.functions.invoke("dtf-sketch", { body: { image, mode } });
  if (error) {
    let msg = error.message;
    try { msg = (await (error as { context?: Response }).context?.json())?.error ?? msg; } catch { /* keep */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return Array.isArray(data?.cards) ? data.cards : [];
}

/** Render one box of the page on white, long side ≈ px (for the card zoom pass). */
export async function renderBoxWhite(doc: PdfDoc, pageNo: number, b: Box, px = 1800): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const bw = ((b[3] - b[1]) / 1000) * base.width, bh = ((b[2] - b[0]) / 1000) * base.height;
  const scale = px / Math.max(bw, bh, 1);
  const viewport = page.getViewport({ scale, offsetX: -((b[1] / 1000) * base.width) * scale, offsetY: -((b[0] / 1000) * base.height) * scale });
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(bw * scale));
  c.height = Math.max(1, Math.ceil(bh * scale));
  await page.render({ canvasContext: c.getContext("2d")!, viewport, background: "#ffffff" }).promise;
  page.cleanup?.();
  return c;
}

/**
 * Card zoom pass: read ONE card again from an enlarged crop (small sketches are
 * misread on the whole page). Boxes come back relative to the crop → mapped to
 * the page. On any failure the page-pass card is kept.
 */
export async function refineCard(doc: PdfDoc, pageNo: number, card: AiCard): Promise<AiCard> {
  const box = validBox(card.box);
  if (!box) return card;
  const pad = 15; // ‰ — a bit of context around the card
  const b: Box = [Math.max(0, box[0] - pad), Math.max(0, box[1] - pad), Math.min(1000, box[2] + pad), Math.min(1000, box[3] + pad)];
  try {
    const crop = await renderBoxWhite(doc, pageNo, b);
    const k = Math.min(1, 1800 / Math.max(crop.width, crop.height)); // same scaling as readSketch
    const sent = { w: Math.round(crop.width * k), h: Math.round(crop.height * k) };
    const [r] = await readSketch(crop, "card");
    if (!r) return card;
    const toPage = (v: unknown): number[] | undefined => {
      const bb = validBox(v, { w: sent.w, h: sent.h });
      if (!bb) {
        if (v != null) console.warn("[dtf] card zoom: unreadable print box", v);
        return undefined;
      }
      const h = b[2] - b[0], w = b[3] - b[1];
      return [b[0] + (bb[0] / 1000) * h, b[1] + (bb[1] / 1000) * w, b[0] + (bb[2] / 1000) * h, b[1] + (bb[3] / 1000) * w];
    };
    return { ...r, box: card.box, sides: (r.sides ?? []).map((sd) => ({ ...sd, raw_box: sd.print_box, print_box: toPage(sd.print_box) })) };
  } catch (e) {
    console.warn("[dtf] card zoom failed", e);
    return card;
  }
}

/**
 * AI box → [ymin, xmin, ymax, xmax] in ‰. Accepts the asked format, an object
 * {ymin, xmin, ymax, xmax} / {y0, x0, y1, x1}, numeric strings, and pixel
 * coordinates of the sent image (some answers come back in px) when `px` is given.
 */
export function validBox(b: unknown, px?: { w: number; h: number }): Box | null {
  let a: unknown = b;
  if (a && typeof a === "object" && !Array.isArray(a)) {
    const o = a as Record<string, unknown>;
    a = [o.ymin ?? o.y0 ?? o.top, o.xmin ?? o.x0 ?? o.left, o.ymax ?? o.y1 ?? o.bottom, o.xmax ?? o.x1 ?? o.right];
  }
  if (!Array.isArray(a) || a.length !== 4) return null;
  let v = a.map((x) => (typeof x === "string" ? parseFloat(x) : x));
  if (!v.every((x) => typeof x === "number" && isFinite(x))) return null;
  if (px && v.some((x) => (x as number) > 1000)) {
    v = [((v[0] as number) / px.h) * 1000, ((v[1] as number) / px.w) * 1000, ((v[2] as number) / px.h) * 1000, ((v[3] as number) / px.w) * 1000];
  } else if (v.every((x) => (x as number) >= 0 && (x as number) <= 1) && v.some((x) => (x as number) > 0)) {
    v = v.map((x) => (x as number) * 1000); // 0–1 fractions
  }
  const [y0, x0, y1, x1] = (v as number[]).map((x) => Math.max(0, Math.min(1000, x)));
  return y1 - y0 > 1 && x1 - x0 > 1 ? [y0, x0, y1, x1] : null;
}

const PRODUCTS = Object.keys(PRODUCT_LABEL) as Product[];
const SIDES: Side[] = ["front", "back", "sleeve", "other"];
const PLACEMENTS: Placement[] = ["full", "chest", "neck", "number", "other"];

/** Normalised card for review (before saving). */
export interface DraftCard {
  include: boolean;
  box: Box | null;
  product: Product;
  color: string;
  quality: string;
  sizes: SizeQty[];
  total_qty: number | null;
  client: string;
  notes: string;
  sides: (JobSide & { print_box: Box | null; sizes?: SizeQty[] })[];
  /** the AI's own answer for this card's prints (kept in dtf_jobs.ai for diagnosis) */
  raw_sides?: unknown;
}

export function draftFromAi(c: AiCard): DraftCard {
  const product = (PRODUCTS.includes(c.product as Product) ? c.product : "other") as Product;
  const sizes = (c.sizes ?? [])
    .filter((s) => s && typeof s.size === "string" && Number(s.qty) > 0)
    .map((s) => ({ size: normSize(String(s.size)), qty: Math.round(Number(s.qty)) }));
  const total = typeof c.total_qty === "number" && c.total_qty > 0 ? Math.round(c.total_qty) : sizes.reduce((a, s) => a + s.qty, 0) || null;
  const d: DraftCard = {
    include: true, box: validBox(c.box), product, color: c.color ?? "", quality: c.quality ?? "",
    sizes, total_qty: total, client: c.client ?? "", notes: c.notes ?? "", sides: [], raw_sides: c.sides,
  };
  d.sides = (c.sides ?? []).map((s) => {
    const side = (SIDES.includes(s.side as Side) ? s.side : "other") as Side;
    const placement = (PLACEMENTS.includes(s.placement as Placement) ? s.placement : "other") as Placement;
    const wf = typeof s.width_fraction === "number" && s.width_fraction > 0 && s.width_fraction <= 1 ? s.width_fraction : null;
    const note = s.note ?? null;
    // a print on only some sizes (e.g. back only on the two-sided ones)
    const own = (s.sizes ?? [])
      .filter((x) => x && typeof x.size === "string" && Number(x.qty) > 0)
      .map((x) => ({ size: normSize(String(x.size)), qty: Math.round(Number(x.qty)) }));
    const sz = own.length ? own : sizes;
    const tot = own.length ? own.reduce((a, x) => a + x.qty, 0) : total;
    return { side, placement, width_fraction: wf, note, print_box: validBox(s.print_box), sizes: own.length ? own : undefined, groups: sideGroups(product, side, placement, wf, note, sz, tot) };
  });
  return d;
}

/** Recompute the size groups after the sizes / product / placement were edited. */
export function regroup(d: DraftCard): DraftCard {
  return { ...d, sides: d.sides.map((s) => ({ ...s, groups: s.sizes?.length
    ? sideGroups(d.product, s.side, s.placement, s.width_fraction, s.note, s.sizes, s.sizes.reduce((a, x) => a + x.qty, 0))
    : sideGroups(d.product, s.side, s.placement, s.width_fraction, s.note, d.sizes, d.total_qty) })) };
}

// ─── PDF layers (Corel layer → optional content group) ─────────────────────

export interface PdfLayer { id: string; name: string }

export async function listLayers(doc: PdfDoc): Promise<PdfLayer[]> {
  // pdf.js 4.10: OptionalContentConfig is NOT iterable → getGroups() (id → group)
  const occ = await doc.getOptionalContentConfig();
  const groups = (occ.getGroups?.() ?? {}) as Record<string, { name?: string }>;
  return Object.entries(groups).map(([id, g]) => ({ id: String(id), name: String(g?.name ?? id) }));
}

/** All layers named like a print layer („პრინტი", „პრინტი2", „print"…), comma-joined ids. */
export function guessPrintLayer(layers: PdfLayer[]): string | null {
  const ids = layers.filter((x) => /print|პრინტ|ბეჭდ/i.test(x.name)).map((x) => x.id);
  return ids.length ? ids.join(",") : null;
}

/** Render a page; `onlyLayers` = show only these layers (transparent background). */
export async function renderPageAt(
  doc: PdfDoc, pageNo: number, dpi: number, opts: { white?: boolean; onlyLayers?: string[] } = {},
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const maxArea = 60_000_000;
  const d = Math.min(dpi, Math.sqrt(maxArea / ((base.width / 72) * (base.height / 72))));
  const viewport = page.getViewport({ scale: d / 72 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const params: any = { canvasContext: ctx, viewport, background: opts.white ? "#ffffff" : "rgba(0,0,0,0)" };
  if (opts.onlyLayers) {
    const occ = await doc.getOptionalContentConfig();
    for (const id of Object.keys(occ.getGroups?.() ?? {})) occ.setVisibility(id, opts.onlyLayers.includes(id), false);
    params.optionalContentConfigPromise = Promise.resolve(occ);
  }
  await page.render(params).promise;
  page.cleanup?.();
  return canvas;
}

/**
 * Render ONE print region of the page at print resolution. Prints sit small on
 * the sketch (1–3 cm), so a whole-page render (even 300 DPI) would leave ~150 px
 * for a 28 cm print; here only the box is rendered, scaled so its width ≈ the
 * widest print (28 cm @ 300 DPI). Embedded photos keep their own resolution,
 * vector art stays sharp. Returns the trimmed print or null when the layer is
 * empty there.
 */
// ─── vector / text prints (2026-12-16) ─────────────────────────────────────
// Logos drawn in Corel and typed text are not images, and they sit on the
// garment drawing. The mock-ups are flat-coloured, so: render the print area
// from the PDF at print resolution (vector stays sharp at any size) and key
// the garment colour out (soft edge, colour un-mixed).

export interface KeyedPrint { canvas: HTMLCanvasElement; /** inked area on the page, ‰ */ ink: Box }

export async function renderPrintKeyed(
  doc: PdfDoc, pageNo: number, b: Box, targetPx = Math.round((SHEET_WIDTH_CM / 2.54) * 300),
): Promise<KeyedPrint | null> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const render = async (y0: number, x0: number, y1: number, x1: number, px: number, maxArea: number) => {
    const bw = ((x1 - x0) / 1000) * base.width, bh = ((y1 - y0) / 1000) * base.height;
    if (bw <= 0 || bh <= 0) return null;
    let scale = px / Math.max(bw, bh);
    if (bw * bh * scale * scale > maxArea) scale = Math.sqrt(maxArea / (bw * bh));
    scale = Math.min(scale, 16000 / Math.max(bw, bh));
    const viewport = page.getViewport({ scale, offsetX: -((x0 / 1000) * base.width) * scale, offsetY: -((y0 / 1000) * base.height) * scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(bw * scale));
    canvas.height = Math.max(1, Math.ceil(bh * scale));
    await page.render({ canvasContext: canvas.getContext("2d", { willReadFrequently: true })!, viewport, background: "#ffffff" }).promise;
    return canvas;
  };
  const TOL = 40; // max channel distance still counted as the same flat colour
  const far = (d: Uint8ClampedArray, i: number, g: number[]) => Math.max(Math.abs(d[i] - g[0]), Math.abs(d[i + 1] - g[1]), Math.abs(d[i + 2] - g[2]));

  // pass 1 (small): what is garment / page and what is print?
  //  • every flat-colour region that touches the border of the (padded) box is
  //    background: the garment fill, the page, outlines, a collar…
  //  • what is left but still touches the border (edge lines) goes too;
  //  • the garment colour G = the background region that borders the print most;
  //    G-coloured islands inside the print (the holes of letters) are background.
  // AI boxes are approximate: look 25 % of the box (min 10 ‰) further on every side
  const mY = Math.max(10, (b[2] - b[0]) * 0.25), mX = Math.max(10, (b[3] - b[1]) * 0.25);
  const y0 = Math.max(0, b[0] - mY - 4), x0 = Math.max(0, b[1] - mX - 4), y1 = Math.min(1000, b[2] + mY + 4), x1 = Math.min(1000, b[3] + mX + 4);
  const probe = await render(y0, x0, y1, x1, 1500, 3_000_000);
  if (!probe) { page.cleanup?.(); return null; }
  const pw = probe.width, ph = probe.height, N = pw * ph;
  const pd = probe.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, pw, ph).data;
  const lab = new Int32Array(N); // 0 = print (so far), r > 0 = background region r, -1 = dropped
  const regs: number[][] = [[0, 0, 0]];
  const stack: number[] = [];
  const seed = (p0: number) => {
    if (lab[p0]) return;
    const c = [pd[p0 * 4], pd[p0 * 4 + 1], pd[p0 * 4 + 2]];
    const r = regs.push(c) - 1;
    lab[p0] = r; stack.push(p0);
    while (stack.length) {
      const p = stack.pop()!, x = p % pw;
      for (const q of [p - pw, p + pw, x > 0 ? p - 1 : -1, x < pw - 1 ? p + 1 : -1]) {
        if (q < 0 || q >= N || lab[q] || far(pd, q * 4, c) > TOL) continue;
        lab[q] = r; stack.push(q);
      }
    }
  };
  for (let x = 0; x < pw; x++) { seed(x); seed((ph - 1) * pw + x); }
  for (let y = 0; y < ph; y++) { seed(y * pw); seed(y * pw + pw - 1); }
  // (2) what is left = connected pieces (8-neighbours). A piece of the print sits ON the
  // garment: its neighbours are (almost) only one background region. Edge lines of the
  // garment / outlines lie BETWEEN two regions → dropped. Pieces outside the AI box → dropped.
  const comp = new Int32Array(N);
  const comps: { adj: Map<number, number>; x0: number; y0: number; x1: number; y1: number }[] = [];
  for (let p0 = 0; p0 < N; p0++) {
    if (lab[p0] !== 0 || comp[p0]) continue;
    const c = { adj: new Map<number, number>(), x0: pw, y0: ph, x1: -1, y1: -1 };
    const id = comps.push(c);
    comp[p0] = id; stack.push(p0);
    while (stack.length) {
      const p = stack.pop()!, x = p % pw, y = (p / pw) | 0;
      if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if ((!dx && !dy) || xx < 0 || yy < 0 || xx >= pw || yy >= ph) continue;
        const q = yy * pw + xx;
        if (lab[q] > 0) { if (!dx || !dy) c.adj.set(lab[q], (c.adj.get(lab[q]) ?? 0) + 1); }
        else if (lab[q] === 0 && !comp[q]) { comp[q] = id; stack.push(q); }
      }
    }
  }
  const fx = (x1 - x0) / pw, fy = (y1 - y0) / ph;
  const bx0 = (b[1] - mX - x0) / fx, bx1 = (b[3] + mX - x0) / fx, by0 = (b[0] - mY - y0) / fy, by1 = (b[2] + mY - y0) / fy;
  const pure = comps.map((c) => {
    let tot = 0, best = 0, bestR = 0;
    for (const [r, v] of c.adj) { tot += v; if (v > best) { best = v; bestR = r; } }
    const inBox = c.x1 >= bx0 && c.x0 <= bx1 && c.y1 >= by0 && c.y0 <= by1;
    return { r: bestR, n: best, ok: tot > 0 && best / tot >= 0.75 && inBox };
  });
  // (3) garment colour = the region most of the print pieces sit on
  const adj = new Float64Array(regs.length);
  for (const c of pure) if (c.ok) adj[c.r] += c.n;
  let gi = 0;
  for (let r = 1; r < regs.length; r++) if (adj[r] > adj[gi]) gi = r;
  if (!gi) { page.cleanup?.(); return null; }
  const g = regs[gi];
  for (let p = 0; p < N; p++) {
    const id = comp[p];
    if (id && !(pure[id - 1].ok && far(regs[pure[id - 1].r] as unknown as Uint8ClampedArray, 0, g) <= TOL)) lab[p] = -1;
  }
  let minX = pw, minY = ph, maxX = -1, maxY = -1, n = 0;
  for (let p = 0; p < N; p++) {
    if (lab[p] !== 0) continue;
    if (far(pd, p * 4, g) <= TOL) { lab[p] = gi; continue; }
    const x = p % pw, y = (p / pw) | 0;
    n++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  if (n < 12 || maxX < 0) { page.cleanup?.(); return null; }
  const ink: Box = [Math.max(0, y0 + (minY - 1) * fy), Math.max(0, x0 + (minX - 1) * fx), Math.min(1000, y0 + (maxY + 2) * fy), Math.min(1000, x0 + (maxX + 2) * fx)];

  // pass 2 (print resolution): keep only the print (probe mask, grown 3 px), key G out softly
  const out = await render(ink[0], ink[1], ink[2], ink[3], targetPx, 40_000_000);
  page.cleanup?.();
  if (!out) return null;
  const keep = new Uint8Array(N);
  for (let p = 0; p < N; p++) if (lab[p] === 0) {
    const x = p % pw, y = (p / pw) | 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < pw && yy < ph) keep[yy * pw + xx] = 1;
    }
  }
  const ctx = out.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data, ow = out.width, oh = out.height;
  const kx = ((ink[3] - ink[1]) / ow) / fx, ky = ((ink[2] - ink[0]) / oh) / fy;
  const ox = (ink[1] - x0) / fx, oy = (ink[0] - y0) / fy;
  const SOFT = 96;
  for (let y = 0; y < oh; y++) {
    const py = Math.min(ph - 1, Math.max(0, Math.floor(oy + (y + 0.5) * ky)));
    for (let x = 0; x < ow; x++) {
      const i = (y * ow + x) * 4;
      const px = Math.min(pw - 1, Math.max(0, Math.floor(ox + (x + 0.5) * kx)));
      if (!keep[py * pw + px]) { d[i + 3] = 0; continue; }
      const dist = far(d, i, g);
      if (dist <= 6) { d[i + 3] = 0; continue; }
      if (dist >= SOFT) continue;
      const al = dist / SOFT; // antialiased edge: un-mix the garment colour
      d[i] = Math.max(0, Math.min(255, (d[i] - (1 - al) * g[0]) / al));
      d[i + 1] = Math.max(0, Math.min(255, (d[i + 1] - (1 - al) * g[1]) / al));
      d[i + 2] = Math.max(0, Math.min(255, (d[i + 2] - (1 - al) * g[2]) / al));
      d[i + 3] = Math.round(al * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return { canvas: trimTransparent(out), ink };
}

/** Share of `ink` covered by the union box of the images that printFromImages would use. */
export function imageCoverage(images: PageImage[], b: Box, ink: Box): number {
  const pad = 8;
  const hit = images.filter((im) => {
    const cy = (im.box[0] + im.box[2]) / 2, cx = (im.box[1] + im.box[3]) / 2;
    return cy >= b[0] - pad && cy <= b[2] + pad && cx >= b[1] - pad && cx <= b[3] + pad;
  });
  if (!hit.length) return 0;
  const y0 = Math.max(ink[0], Math.min(...hit.map((h) => h.box[0]))), x0 = Math.max(ink[1], Math.min(...hit.map((h) => h.box[1])));
  const y1 = Math.min(ink[2], Math.max(...hit.map((h) => h.box[2]))), x1 = Math.min(ink[3], Math.max(...hit.map((h) => h.box[3])));
  const a = Math.max(0, y1 - y0) * Math.max(0, x1 - x0), t = (ink[2] - ink[0]) * (ink[3] - ink[1]);
  return t > 0 ? a / t : 0;
}

export async function renderPrintRegion(
  doc: PdfDoc, pageNo: number, b: Box, onlyLayers: string[], targetPx = Math.round((SHEET_WIDTH_CM / 2.54) * 300),
): Promise<HTMLCanvasElement | null> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const occ = await doc.getOptionalContentConfig();
  for (const id of Object.keys(occ.getGroups?.() ?? {})) occ.setVisibility(id, onlyLayers.includes(id), false);

  // render box (‰ of the page) with its longer side ≈ px
  const render = async (y0: number, x0: number, y1: number, x1: number, px: number, maxArea: number) => {
    const bw = ((x1 - x0) / 1000) * base.width, bh = ((y1 - y0) / 1000) * base.height; // points
    if (bw <= 0 || bh <= 0) return null;
    let scale = px / Math.max(bw, bh);
    if (bw * bh * scale * scale > maxArea) scale = Math.sqrt(maxArea / (bw * bh));
    scale = Math.min(scale, 16000 / Math.max(bw, bh));
    const viewport = page.getViewport({ scale, offsetX: -((x0 / 1000) * base.width) * scale, offsetY: -((y0 / 1000) * base.height) * scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(bw * scale));
    canvas.height = Math.max(1, Math.ceil(bh * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    await page.render({ canvasContext: ctx, viewport, background: "rgba(0,0,0,0)", optionalContentConfigPromise: Promise.resolve(occ) }).promise;
    return canvas;
  };

  // pass 1: the AI box (+ margin) small → where the ink really is
  const pad = 6; // ‰
  const y0 = Math.max(0, b[0] - pad), x0 = Math.max(0, b[1] - pad);
  const y1 = Math.min(1000, b[2] + pad), x1 = Math.min(1000, b[3] + pad);
  const probe = await render(y0, x0, y1, x1, 1000, 4_000_000);
  if (!probe || inkShare(probe) < 0.002) { page.cleanup?.(); return null; }
  const d = probe.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, probe.width, probe.height).data;
  let minX = probe.width, minY = probe.height, maxX = -1, maxY = -1;
  for (let y = 0; y < probe.height; y++) for (let x = 0; x < probe.width; x++) {
    if (d[(y * probe.width + x) * 4 + 3] > 8) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
  }
  // pass 2: only the inked part, its longer side = the widest print at 300 DPI
  const fx = (x1 - x0) / probe.width, fy = (y1 - y0) / probe.height;
  const t0 = y0 + (minY - 1) * fy, l0 = x0 + (minX - 1) * fx, t1 = y0 + (maxY + 2) * fy, l1 = x0 + (maxX + 2) * fx;
  const out = await render(Math.max(0, t0), Math.max(0, l0), Math.min(1000, t1), Math.min(1000, l1), targetPx, 40_000_000);
  page.cleanup?.();
  return out ? trimTransparent(out) : null;
}

// ─── embedded images (2026-12-05) ──────────────────────────────────────────
// Most prints are photos / PNGs placed in Corel. pdf.js already decodes them
// (with their soft mask → transparency), so they can be taken straight out of
// the PDF at their own resolution — no print layer needed, no garment behind.

// pdf.js 4.10 OPS / ImageKind (stable numbers)
const OP_SAVE = 10, OP_RESTORE = 11, OP_TRANSFORM = 12, OP_FORM_BEGIN = 74, OP_FORM_END = 75;
const OP_IMAGE = 85, OP_INLINE_IMAGE = 86, OP_IMAGE_REPEAT = 88;

export interface PageImage {
  /** position on the page, ‰ [ymin, xmin, ymax, xmax] */
  box: Box;
  w: number;
  h: number;
  /** image → canvas, upright as it appears on the page */
  canvas: HTMLCanvasElement;
  /** page height / width. Boxes are ‰ of the page's width and of its height
   *  separately, so on a non-square page one y‰ is this many x‰ long. */
  pageHW?: number;
}

type M6 = [number, number, number, number, number, number];
const mul = (m: M6, n: M6): M6 => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function imageToCanvas(img: any): HTMLCanvasElement | null {
  if (!img) return null;
  const w = img.width, h = img.height;
  if (!w || !h) return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  if (img.bitmap) {
    ctx.drawImage(img.bitmap, 0, 0);
    return c;
  }
  const src: Uint8ClampedArray | undefined = img.data;
  if (!src) return null;
  const out = ctx.createImageData(w, h);
  const d = out.data;
  if (img.kind === 3) d.set(src.subarray(0, d.length));
  else if (img.kind === 2) {
    for (let i = 0, j = 0; j < d.length; i += 3, j += 4) { d[j] = src[i]; d[j + 1] = src[i + 1]; d[j + 2] = src[i + 2]; d[j + 3] = 255; }
  } else if (img.kind === 1) {
    const row = (w + 7) >> 3;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = (src[y * row + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0;
      const j = (y * w + x) * 4; d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255;
    }
  } else return null;
  ctx.putImageData(out, 0, 0);
  return c;
}

/** Every raster image painted on the page, with its place and pixels. */
export async function pageImages(doc: PdfDoc, pageNo: number): Promise<PageImage[]> {
  const page = await doc.getPage(pageNo);
  const vp = page.getViewport({ scale: 1 });
  const ops = await page.getOperatorList();
  const out: PageImage[] = [];
  let ctm: M6 = [1, 0, 0, 1, 0, 0];
  const stack: M6[] = [];
  const getObj = (id: string) =>
    new Promise((res) => {
      const store = id.startsWith("g_") ? page.commonObjs : page.objs;
      try { store.get(id, res); } catch { res(null); }
      setTimeout(() => res(null), 8000);
    });
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i], args = ops.argsArray[i];
    if (fn === OP_SAVE) stack.push(ctm);
    else if (fn === OP_RESTORE) ctm = stack.pop() ?? ctm;
    else if (fn === OP_TRANSFORM) ctm = mul(ctm, args as M6);
    else if (fn === OP_FORM_BEGIN) { stack.push(ctm); if (Array.isArray(args?.[0]) && args[0].length === 6) ctm = mul(ctm, args[0] as M6); }
    else if (fn === OP_FORM_END) ctm = stack.pop() ?? ctm;
    else if (fn === OP_IMAGE || fn === OP_IMAGE_REPEAT || fn === OP_INLINE_IMAGE) {
      const raw = fn === OP_INLINE_IMAGE ? args?.[0] : await getObj(String(args?.[0]));
      const c = imageToCanvas(raw);
      if (!c) continue;
      // unit square → page points → viewport (top-left origin)
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => {
        const x = ctm[0] * u + ctm[2] * v + ctm[4], y = ctm[1] * u + ctm[3] * v + ctm[5];
        return vp.convertToViewportPoint(x, y) as [number, number];
      });
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const box: Box = [
        (Math.min(...ys) / vp.height) * 1000, (Math.min(...xs) / vp.width) * 1000,
        (Math.max(...ys) / vp.height) * 1000, (Math.max(...xs) / vp.width) * 1000,
      ];
      // orientation: image row 0 is at v=1. Map (u,v) corners to the screen and
      // redraw upright (handles flips and 90° turns, the usual Corel cases).
      const [p00, p10, p01] = pts; // (0,0) (1,0) (0,1)
      const ux = p10[0] - p00[0], uy = p10[1] - p00[1]; // image x direction on screen
      const vx = p00[0] - p01[0], vy = p00[1] - p01[1]; // image y (downwards) direction on screen
      let up = c;
      const axis = Math.abs(ux) + Math.abs(uy) > 0 && Math.abs(vx) + Math.abs(vy) > 0;
      if (axis && !(ux > 0 && Math.abs(uy) < 1e-6 && vy > 0 && Math.abs(vx) < 1e-6)) {
        const sideways = Math.abs(ux) < Math.abs(uy);
        const t = document.createElement("canvas");
        t.width = sideways ? c.height : c.width;
        t.height = sideways ? c.width : c.height;
        const x = t.getContext("2d")!;
        // matrix taking image pixel (i, j) to output pixels
        const a = Math.sign(ux) || 0, b = Math.sign(uy) || 0, cc = Math.sign(vx) || 0, d = Math.sign(vy) || 0;
        x.setTransform(a, b, cc, d, a < 0 || cc < 0 ? t.width : 0, b < 0 || d < 0 ? t.height : 0);
        x.drawImage(c, 0, 0);
        up = t;
      }
      out.push({ box, w: up.width, h: up.height, canvas: up, pageHW: vp.height / vp.width });
    }
  }
  page.cleanup?.();
  return out;
}

/**
 * The print inside an AI print box, taken from the embedded images: every image
 * whose middle lies in the (slightly widened) box is drawn into one canvas at
 * the resolution of the sharpest of them. Null when no image is there (vector
 * art → print layer or manual upload).
 */
export function printFromImages(images: PageImage[], b: Box): HTMLCanvasElement | null {
  const pad = 8;
  const hit = images.filter((im) => {
    const cy = (im.box[0] + im.box[2]) / 2, cx = (im.box[1] + im.box[3]) / 2;
    const inside = cy >= b[0] - pad && cy <= b[2] + pad && cx >= b[1] - pad && cx <= b[3] + pad;
    const area = (im.box[2] - im.box[0]) * (im.box[3] - im.box[1]);
    // or: at least 40 % of the image lies in the box (AI boxes are approximate)
    const ov = Math.max(0, Math.min(im.box[2], b[2]) - Math.max(im.box[0], b[0])) * Math.max(0, Math.min(im.box[3], b[3]) - Math.max(im.box[1], b[1]));
    return (inside || (area > 0 && ov / area >= 0.4)) && area > 0.5 && area < 250_000; // ignore page-size backgrounds
  });
  if (!hit.length) return null;
  const y0 = Math.min(...hit.map((h) => h.box[0])), x0 = Math.min(...hit.map((h) => h.box[1]));
  const y1 = Math.max(...hit.map((h) => h.box[2])), x1 = Math.max(...hit.map((h) => h.box[3]));
  let k = Math.max(...hit.map((h) => h.w / Math.max(1e-6, h.box[3] - h.box[1]))); // px per ‰
  const maxArea = 40_000_000;
  if ((x1 - x0) * (y1 - y0) * k * k > maxArea) k = Math.sqrt(maxArea / ((x1 - x0) * (y1 - y0)));
  // FIX 2026-12-19: k is pixels per x‰. A y‰ is pageHW times as long, so the
  // vertical scale must carry it — with one scale for both, every print from a
  // non-square page came out squashed (a square photo on an A4 page → 1.41 : 1).
  const hw = hit[0].pageHW && hit[0].pageHW > 0 ? hit[0].pageHW : 1;
  let ky = k * hw;
  if ((x1 - x0) * (y1 - y0) * k * ky > maxArea) { const f = Math.sqrt(maxArea / ((x1 - x0) * (y1 - y0) * k * ky)); k *= f; ky *= f; }
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round((x1 - x0) * k));
  c.height = Math.max(1, Math.round((y1 - y0) * ky));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  for (const h of hit) {
    ctx.drawImage(h.canvas, (h.box[1] - x0) * k, (h.box[0] - y0) * ky, (h.box[3] - h.box[1]) * k, (h.box[2] - h.box[0]) * ky);
  }
  return trimTransparent(c);
}

export function cropBox(src: HTMLCanvasElement, b: Box, padPermille = 0): HTMLCanvasElement {
  const [y0, x0, y1, x1] = b;
  const px = (v: number, n: number) => Math.round((Math.max(0, Math.min(1000, v)) / 1000) * n);
  const sx = px(x0 - padPermille, src.width), sy = px(y0 - padPermille, src.height);
  const ex = px(x1 + padPermille, src.width), ey = px(y1 + padPermille, src.height);
  const c = document.createElement("canvas");
  c.width = Math.max(1, ex - sx);
  c.height = Math.max(1, ey - sy);
  c.getContext("2d")!.drawImage(src, sx, sy, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}

/** Share of non-transparent pixels (sampled) — is there anything on the print layer here? */
export function inkShare(c: HTMLCanvasElement): number {
  const s = Math.min(1, 200 / Math.max(c.width, c.height));
  const t = document.createElement("canvas");
  t.width = Math.max(1, Math.round(c.width * s));
  t.height = Math.max(1, Math.round(c.height * s));
  const x = t.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(c, 0, 0, t.width, t.height);
  const d = x.getImageData(0, 0, t.width, t.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n / (t.width * t.height);
}

// ─── storage / db ──────────────────────────────────────────────────────────

async function canvasPng(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("PNG ვერ შეიქმნა"))), "image/png"));
}

export async function saveJob(d: DraftCard, sketch: HTMLCanvasElement | null, sourceName: string, page: number): Promise<string> {
  let sketch_path: string | null = null;
  if (sketch) {
    sketch_path = `jobs/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.png`;
    const { error } = await supabase.storage.from(DTF_BUCKET).upload(sketch_path, await canvasPng(sketch), { contentType: "image/png", upsert: true });
    if (error) throw error;
  }
  const { data, error } = await db.from("dtf_jobs").insert({
    source_name: sourceName || null, page, sketch_path, product: d.product, color: d.color || null,
    quality: d.quality || null, sizes: d.sizes, total_qty: d.total_qty, client: d.client || null, notes: d.notes || null,
    sides: d.sides.map(({ side, placement, width_fraction, note, groups }) => ({ side, placement, width_fraction, note, groups })),
    ai: { box: d.box, sides: d.sides.map((s) => s.print_box), raw_sides: d.raw_sides ?? null },
  }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

export async function listJobs(): Promise<DtfJob[]> {
  const { data, error } = await db.from("dtf_jobs").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(100);
  if (error) throw error;
  return (data ?? []) as DtfJob[];
}

export async function jobItems(jobIds: string[]): Promise<DtfItem[]> {
  if (!jobIds.length) return [];
  const { data, error } = await db.from("dtf_items").select("*").in("job_id", jobIds).neq("status", "archived").order("created_at");
  if (error) throw error;
  return (data ?? []) as DtfItem[];
}

export async function updateJob(id: string, patch: Partial<Pick<DtfJob, "status" | "sides" | "sizes" | "notes" | "color" | "client">>) {
  const { error } = await db.from("dtf_jobs").update(patch).eq("id", id);
  if (error) throw error;
}

export async function jobUrls(jobs: DtfJob[], items: DtfItem[]): Promise<Record<string, string>> {
  const paths = [
    ...jobs.map((j) => j.sketch_path).filter((p): p is string => !!p),
    ...items.map((i) => thumbPath(i.file_path)),
  ];
  return signedUrls(paths).catch(() => ({}));
}

export function jobTitle(j: Pick<DtfJob, "product" | "color" | "quality">): string {
  return [j.product ? PRODUCT_LABEL[j.product] : null, j.color, j.quality].filter(Boolean).join(" · ");
}
