// DTF queue + sheet layout ("მინი ქორელი", 2026-12-02).
//
// dtf_items  = print files waiting for the DTF printer (site order sides from
//              the print package, or files uploaded by staff — e.g. photos from
//              Messenger / Instagram / WhatsApp).
// dtf_sheets = one 28 cm-wide sheet (≤ 100 cm) laid out here; "ready" sheets
//              are rendered by the shop-PC agent (TIFF for MainTop now, PRN for
//              PrintExp later). Schema: supabase/migrations/20261202170000_dtf_editor.sql
//
// Files live in the PRIVATE bucket "dtf" (admin-only RLS). The tables are not
// in the generated Database types yet → (supabase as any), like other
// schema-ahead-of-types admin code.

import { supabase } from "@/integrations/supabase/client";
import { readPngDpi } from "@/lib/printPackage/pngDpi";
import { renderSidePrint, unitSides, type PackageOrderRow, type PackageUnit, type PhotoChoice } from "@/lib/printPackage/buildPrintPackage";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const DTF_BUCKET = "dtf";
export const SHEET_WIDTH_CM = 28;
export const SHEET_MAX_LENGTH_CM = 100;
export const DEFAULT_GAP_MM = 5;
/** Below this effective resolution the editor warns that the print may look soft. */
export const MIN_GOOD_DPI = 150;

export type DtfSource = "order" | "upload" | "social";
export type DtfRotation = 0 | 90 | 180 | 270;

export interface DtfItem {
  id: string;
  created_at: string;
  source: DtfSource;
  order_id: string | null;
  side: "front" | "back" | null;
  label: string | null;
  file_path: string;
  width_px: number | null;
  height_px: number | null;
  width_cm: number;
  height_cm: number;
  rotation: DtfRotation;
  qty: number;
  status: "queued" | "placed" | "printed" | "archived";
  sheet_id: string | null;
  notes: string | null;
  /** Sketch job this print belongs to (dtf_jobs, 2026-12-05) and which side / size group. */
  job_id?: string | null;
  job_part?: string | null;
  /** „სამუშაო დაფა" position, cm from the film's top-left (shared between computers, 2026-12-11) */
  board_x?: number | null;
  board_y?: number | null;
}

export interface DtfPlacement {
  item_id: string;
  copy: number;
  file_path: string;
  /** Position of the placed (possibly rotated) box on the sheet, cm from top-left. */
  x_cm: number;
  y_cm: number;
  /** Size of the placed box on the sheet (after rotation). */
  w_cm: number;
  h_cm: number;
  /** Rotation applied to the source image, clockwise degrees (0/90/180/270 from
   *  „ჩალაგება"; any angle after free rotation in the sheet editor). */
  rotation: number;
  /** Set by the sheet editor (2026-12-04): image size BEFORE rotation. When present,
   *  x/y/w/h is the rotated image's bounding box and the printing-PC agent renders
   *  image (img_w × img_h) → rotate(rotation) → bounding box. Absent = legacy 90° steps. */
  img_w_cm?: number;
  img_h_cm?: number;
}

export interface DtfSheet {
  id: string;
  created_at: string;
  name: string | null;
  width_cm: number;
  length_cm: number;
  gap_mm: number;
  layout: DtfPlacement[];
  status: "draft" | "ready" | "processing" | "done" | "error";
  output_format: "tiff" | "prn";
  output_name: string | null;
  error: string | null;
  sent_at: string | null;
  processed_at: string | null;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Effective DPI of an item at its current print size. */
export function itemDpi(it: Pick<DtfItem, "width_px" | "width_cm">): number | null {
  if (!it.width_px || !(it.width_cm > 0)) return null;
  return Math.round(it.width_px / (it.width_cm / 2.54));
}

/** Size of an item's box on the sheet once its rotation is applied. */
export function rotatedSize(it: Pick<DtfItem, "width_cm" | "height_cm" | "rotation">) {
  const turned = it.rotation === 90 || it.rotation === 270;
  return turned ? { w: it.height_cm, h: it.width_cm } : { w: it.width_cm, h: it.height_cm };
}

// ─── queue ──────────────────────────────────────────────────────────────────

export async function listQueue(): Promise<DtfItem[]> {
  const { data, error } = await db
    .from("dtf_items")
    .select("*")
    .eq("status", "queued")
    .order("created_at", { ascending: true })
    .limit(300);
  if (error) throw error;
  return (data ?? []).map(normalizeItem);
}

export async function listSheets(limit = 20): Promise<DtfSheet[]> {
  const { data, error } = await db
    .from("dtf_sheets")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as DtfSheet[];
}

function normalizeItem(r: Record<string, unknown>): DtfItem {
  return {
    ...(r as unknown as DtfItem),
    width_cm: Number(r.width_cm),
    height_cm: Number(r.height_cm),
    rotation: Number(r.rotation) as DtfRotation,
    qty: Number(r.qty),
    board_x: r.board_x == null ? null : Number(r.board_x),
    board_y: r.board_y == null ? null : Number(r.board_y),
  };
}

export async function updateItem(id: string, patch: Partial<Pick<DtfItem, "width_cm" | "height_cm" | "rotation" | "qty" | "label" | "status" | "notes" | "board_x" | "board_y">>) {
  const clean = { ...patch };
  if (clean.width_cm != null) clean.width_cm = round2(clean.width_cm);
  if (clean.height_cm != null) clean.height_cm = round2(clean.height_cm);
  const { error } = await db.from("dtf_items").update(clean).eq("id", id);
  if (error) throw error;
}

/**
 * „სამუშაო დაფა" copy / paste (owner 2026-12-11): a new queue item with the same
 * file, size and turn, 1 copy (e.g. the same design for S/M at 25 cm and XL at
 * 28 cm). It keeps its order / sketch link, so it shows under the same sketch and
 * in the press list. A copy of a site-order print is stored as source "upload":
 * there is one "order" row per order + side (dtf_items_order_side_uniq), which
 * „DTF რიგში" updates in place. Removing a copy only archives it (the shared
 * file stays), as for any queue item.
 */
export async function duplicateItem(it: DtfItem, at?: { x: number; y: number }): Promise<DtfItem> {
  const { data, error } = await db
    .from("dtf_items")
    .insert({
      source: it.source === "order" ? "upload" : it.source,
      order_id: it.order_id,
      side: it.side,
      label: it.label,
      file_path: it.file_path,
      width_px: it.width_px,
      height_px: it.height_px,
      width_cm: round2(it.width_cm),
      height_cm: round2(it.height_cm),
      rotation: it.rotation,
      qty: 1,
      status: "queued",
      notes: it.notes,
      job_id: it.job_id ?? null,
      job_part: it.job_part ?? null,
      board_x: at ? round2(at.x) : null,
      board_y: at ? round2(at.y) : null,
    })
    .select("*")
    .single();
  if (error) throw error;
  return normalizeItem(data);
}

/**
 * Live updates (owner 2026-12-11: upload on one computer, correct on another):
 * any change to the queue, sketch cards or sheets calls `onChange` (debounced),
 * for this computer's own writes too. Returns the unsubscribe function.
 */
export function subscribeDtfChanges(onChange: () => void, debounceMs = 700): () => void {
  let t: ReturnType<typeof setTimeout> | null = null;
  const fire = () => {
    if (t) clearTimeout(t);
    t = setTimeout(onChange, debounceMs);
  };
  const ch = supabase.channel(`dtf-sync-${Math.random().toString(36).slice(2)}`);
  for (const table of ["dtf_items", "dtf_jobs", "dtf_sheets"]) {
    ch.on("postgres_changes" as never, { event: "*", schema: "public", table } as never, fire);
  }
  ch.subscribe();
  return () => {
    if (t) clearTimeout(t);
    supabase.removeChannel(ch);
  };
}

export async function signedUrls(paths: string[], seconds = 3600): Promise<Record<string, string>> {
  const uniq = [...new Set(paths)].filter(Boolean);
  if (!uniq.length) return {};
  const { data, error } = await supabase.storage.from(DTF_BUCKET).createSignedUrls(uniq, seconds);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

async function pngSize(png: Uint8Array): Promise<{ w: number; h: number }> {
  // IHDR: width/height are the first two u32 after the 8-byte signature + 8-byte chunk header
  const dv = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20) };
}

function fitToSheet(wCm: number, hCm: number): { w: number; h: number } {
  let w = wCm, h = hCm;
  if (w > SHEET_WIDTH_CM) { h *= SHEET_WIDTH_CM / w; w = SHEET_WIDTH_CM; }
  if (h > SHEET_MAX_LENGTH_CM) { w *= SHEET_MAX_LENGTH_CM / h; h = SHEET_MAX_LENGTH_CM; }
  return { w: round2(w), h: round2(h) };
}

async function uploadPng(path: string, png: Uint8Array) {
  const { error } = await supabase.storage
    .from(DTF_BUCKET)
    .upload(path, new Blob([png as unknown as BlobPart], { type: "image/png" }), { contentType: "image/png", upsert: true });
  if (error) throw error;
}

// ─── thumbnails (2026-12-02): the queue / layout preview loads these instead of
// the full 300-DPI print PNG (tens of MB). Stored next to the file as
// <name>_thumb.png; items without one fall back to the full file.

export const THUMB_SIDE = 320;

export function thumbPath(path: string): string {
  return path.replace(/\.png$/i, "") + "_thumb.png";
}

async function thumbFromBlob(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  try {
    const s = Math.min(1, THUMB_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * s));
    c.height = Math.max(1, Math.round(bmp.height * s));
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("thumb failed"))), "image/png"));
  } finally {
    bmp.close();
  }
}

/** Best effort: a missing thumbnail only makes the preview slower. */
async function uploadThumb(path: string, png: Blob) {
  try {
    const t = await thumbFromBlob(png);
    await supabase.storage.from(DTF_BUCKET).upload(thumbPath(path), t, { contentType: "image/png", upsert: true });
  } catch (e) {
    console.warn("[dtf] thumbnail failed", e);
  }
}

/**
 * Send an order (cart) to the DTF queue: renders every print side with the
 * SAME code and photo-background choices as the „საბეჭდი პაკეტი" (real size,
 * 300 DPI), uploads the PNGs and creates / refreshes one queue row per side.
 */
export async function addPackageToDtf(
  units: PackageUnit[],
  choices: Record<string, PhotoChoice>,
  onProgress?: (msg: string) => void,
): Promise<{ added: number; updated: number; skipped: string[] }> {
  let added = 0, updated = 0;
  const skipped: string[] = [];
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const row = u.row;
    for (const side of unitSides(row)) {
      onProgress?.(`DTF: ნივთი ${i + 1}, ${side === "front" ? "წინა" : "უკანა"} მხარე…`);
      const p = await renderSidePrint(row, side, choices);
      if (!p) { skipped.push(`${i + 1}/${side}`); continue; }
      const dpi = readPngDpi(p.png) ?? 300;
      const raw = p.size
        ? { w: p.size.widthCm, h: p.size.heightCm }
        : { w: (p.widthPx / dpi) * 2.54, h: (p.heightPx / dpi) * 2.54 };
      const sz = fitToSheet(raw.w, raw.h);
      const path = `orders/${row.id}/${side}-${Date.now()}.png`;
      await uploadPng(path, p.png);
      await uploadThumb(path, new Blob([p.png as unknown as BlobPart], { type: "image/png" }));
      const label = [`${row.first_name ?? ""} ${row.last_name ?? ""}`.trim(), row.product, row.color, row.size]
        .filter(Boolean)
        .join(" · ");
      const fields = {
        label,
        file_path: path,
        width_px: p.widthPx,
        height_px: p.heightPx,
        width_cm: sz.w,
        height_cm: sz.h,
        qty: Math.max(1, u.count),
        status: "queued",
        sheet_id: null,
        notes: p.notes.length ? p.notes.join("; ") : null,
      };
      const { data: existing, error: selErr } = await db
        .from("dtf_items")
        .select("id")
        .eq("source", "order")
        .eq("order_id", row.id)
        .eq("side", side)
        .maybeSingle();
      if (selErr) throw selErr;
      if (existing?.id) {
        const { error } = await db.from("dtf_items").update({ ...fields, rotation: 0 }).eq("id", existing.id);
        if (error) throw error;
        updated++;
      } else {
        const { error } = await db.from("dtf_items").insert({ ...fields, source: "order", order_id: row.id, side });
        if (error) throw error;
        added++;
      }
    }
  }
  return { added, updated, skipped };
}

/**
 * Staff upload (Messenger / Instagram / WhatsApp photo, a corporate logo…).
 * PNG only (transparency = no white ink). Size comes from the PNG's DPI when it
 * has one, else 300 DPI; anything wider than 28 cm is scaled to fit.
 */
export async function uploadToDtf(file: File, source: DtfSource = "upload"): Promise<void> {
  if (file.type !== "image/png") throw new Error("მხოლოდ PNG (გამჭვირვალე ფონით)");
  const png = new Uint8Array(await file.arrayBuffer());
  const { w, h } = await pngSize(png);
  const dpi = readPngDpi(png) ?? 300;
  const sz = fitToSheet((w / dpi) * 2.54, (h / dpi) * 2.54);
  const safeName = file.name.replace(/[^\w.-]+/g, "_").slice(0, 60);
  const path = `uploads/${Date.now()}-${safeName}`;
  await uploadPng(path, png);
  const { error } = await db.from("dtf_items").insert({
    source,
    label: file.name.replace(/\.png$/i, ""),
    file_path: path,
    width_px: w,
    height_px: h,
    width_cm: sz.w,
    height_cm: sz.h,
    qty: 1,
  });
  if (error) throw error;
}

/** Crop fully transparent borders (alpha <= 8). Returns the same canvas when nothing to trim. */
export function trimTransparent(c: HTMLCanvasElement): HTMLCanvasElement {
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const { width: w, height: h } = c;
  const px = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (px[row + x * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0 || (minX === 0 && minY === 0 && maxX === w - 1 && maxY === h - 1)) return c;
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d")!.drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/**
 * Staff-prepared image (upload from a flash drive / phone / other PC, or a
 * Messenger / Instagram / WhatsApp photo) → DTF queue at the given print width.
 * `canvas` is the final artwork (background already handled, trimmed).
 */
export async function addImageToDtf(opts: {
  canvas: HTMLCanvasElement;
  source: DtfSource;
  label: string;
  widthCm: number;
  qty: number;
  notes?: string | null;
  jobId?: string | null;
  jobPart?: string | null;
}): Promise<void> {
  const { canvas } = opts;
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error("PNG ვერ შეიქმნა"))), "image/png"),
  );
  if (blob.size > 100 * 1024 * 1024) throw new Error("ფაილი 100 MB-ზე დიდია");
  const sz = fitToSheet(opts.widthCm, (opts.widthCm * canvas.height) / canvas.width);
  const safe = (opts.label || "file").replace(/[^\w.-]+/g, "_").slice(0, 40) || "file";
  const path = `${opts.source === "social" ? "social" : "uploads"}/${Date.now()}-${safe}.png`;
  const { error: upErr } = await supabase.storage
    .from(DTF_BUCKET)
    .upload(path, blob, { contentType: "image/png", upsert: true });
  if (upErr) throw upErr;
  await uploadThumb(path, blob);
  const { error } = await db.from("dtf_items").insert({
    source: opts.source,
    label: opts.label || null,
    file_path: path,
    width_px: canvas.width,
    height_px: canvas.height,
    width_cm: sz.w,
    height_cm: sz.h,
    qty: Math.max(1, Math.min(500, Math.round(opts.qty) || 1)),
    notes: opts.notes || null,
    ...(opts.jobId ? { job_id: opts.jobId, job_part: opts.jobPart ?? null } : {}),
  });
  if (error) throw error;
}

// ─── packing (MaxRects, best-short-side-fit) ───────────────────────────────

interface Rect { x: number; y: number; w: number; h: number }

class MaxRects {
  free: Rect[];
  constructor(public W: number, public H: number) {
    this.free = [{ x: 0, y: 0, w: W, h: H }];
  }
  find(w: number, h: number): Rect | null {
    let best: Rect | null = null, bestShort = Infinity, bestLong = Infinity, bestY = Infinity;
    for (const f of this.free) {
      if (w <= f.w + 1e-9 && h <= f.h + 1e-9) {
        const short = Math.min(f.w - w, f.h - h), long = Math.max(f.w - w, f.h - h);
        // prefer the top of the sheet (less film), then the tightest fit
        if (f.y < bestY - 1e-9 || (Math.abs(f.y - bestY) < 1e-9 && (short < bestShort || (short === bestShort && long < bestLong)))) {
          best = { x: f.x, y: f.y, w, h }; bestShort = short; bestLong = long; bestY = f.y;
        }
      }
    }
    return best;
  }
  place(r: Rect) {
    const next: Rect[] = [];
    for (const f of this.free) {
      if (r.x >= f.x + f.w || r.x + r.w <= f.x || r.y >= f.y + f.h || r.y + r.h <= f.y) { next.push(f); continue; }
      if (r.x > f.x) next.push({ x: f.x, y: f.y, w: r.x - f.x, h: f.h });
      if (r.x + r.w < f.x + f.w) next.push({ x: r.x + r.w, y: f.y, w: f.x + f.w - (r.x + r.w), h: f.h });
      if (r.y > f.y) next.push({ x: f.x, y: f.y, w: f.w, h: r.y - f.y });
      if (r.y + r.h < f.y + f.h) next.push({ x: f.x, y: r.y + r.h, w: f.w, h: f.y + f.h - (r.y + r.h) });
    }
    // drop rectangles contained in others
    this.free = next.filter((a, i) => !next.some((b, j) => j !== i &&
      a.x >= b.x - 1e-9 && a.y >= b.y - 1e-9 && a.x + a.w <= b.x + b.w + 1e-9 && a.y + a.h <= b.y + b.h + 1e-9 &&
      (j < i || a.x !== b.x || a.y !== b.y || a.w !== b.w || a.h !== b.h)));
  }
}

export interface PackedSheet {
  placements: DtfPlacement[];
  /** Film actually used, cm (last row + nothing after it). */
  length_cm: number;
}

/**
 * Lay the queue out on 28 cm sheets, ≤ maxLen cm each. Every copy (qty) is its
 * own box. With autoRotate, a box may be turned 90° when that fits better;
 * the turn is added to the item's own rotation.
 */
export function packItems(
  items: DtfItem[],
  opts: { gapMm?: number; maxLengthCm?: number; autoRotate?: boolean } = {},
): { sheets: PackedSheet[]; tooBig: DtfItem[] } {
  const gap = (opts.gapMm ?? DEFAULT_GAP_MM) / 10;
  const maxLen = opts.maxLengthCm ?? SHEET_MAX_LENGTH_CM;
  const autoRotate = opts.autoRotate ?? true;
  type Box = { item: DtfItem; copy: number; w: number; h: number };
  const boxes: Box[] = [];
  const tooBig: DtfItem[] = [];
  for (const it of items) {
    const { w, h } = rotatedSize(it);
    const fitsAsIs = w <= SHEET_WIDTH_CM && h <= maxLen;
    const fitsTurned = autoRotate && h <= SHEET_WIDTH_CM && w <= maxLen;
    if (!fitsAsIs && !fitsTurned) { tooBig.push(it); continue; }
    for (let c = 0; c < it.qty; c++) boxes.push({ item: it, copy: c + 1, w, h });
  }
  // big first: by longer side, then area
  boxes.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);

  const sheets: PackedSheet[] = [];
  let pending = boxes;
  while (pending.length) {
    // the bin is gap-padded on the right/bottom so every box can carry its gap
    const bin = new MaxRects(SHEET_WIDTH_CM + gap, maxLen + gap);
    const placements: DtfPlacement[] = [];
    const left: Box[] = [];
    for (const b of pending) {
      const asIs = b.w <= SHEET_WIDTH_CM ? bin.find(b.w + gap, b.h + gap) : null;
      const turned = autoRotate && b.h <= SHEET_WIDTH_CM ? bin.find(b.h + gap, b.w + gap) : null;
      let pick: Rect | null = asIs, turn = false;
      if (turned && (!asIs || turned.y + turned.h < asIs.y + asIs.h - 1e-6)) { pick = turned; turn = true; }
      if (!pick) { left.push(b); continue; }
      bin.place(pick);
      const rot = (((b.item.rotation + (turn ? 90 : 0)) % 360) as DtfRotation);
      placements.push({
        item_id: b.item.id,
        copy: b.copy,
        file_path: b.item.file_path,
        x_cm: round2(pick.x),
        y_cm: round2(pick.y),
        w_cm: round2(turn ? b.h : b.w),
        h_cm: round2(turn ? b.w : b.h),
        rotation: rot,
      });
    }
    if (!placements.length) { left.forEach((b) => tooBig.push(b.item)); break; }
    const length = placements.reduce((m, p) => Math.max(m, p.y_cm + p.h_cm), 0);
    sheets.push({ placements, length_cm: round2(length) });
    pending = left;
  }
  return { sheets, tooBig: [...new Set(tooBig)] };
}

/** Save packed sheets as "ready" for the shop-PC agent and take their items off the queue. */
export async function sendSheetsToPrint(sheets: PackedSheet[], gapMm = DEFAULT_GAP_MM): Promise<string[]> {
  const ids: string[] = [];
  for (const s of sheets) {
    const stamp = new Date().toLocaleString("ka-GE", { dateStyle: "short", timeStyle: "short" });
    const { data, error } = await db
      .from("dtf_sheets")
      .insert({
        name: `ფურცელი ${stamp}`,
        width_cm: SHEET_WIDTH_CM,
        length_cm: Math.max(1, s.length_cm),
        gap_mm: gapMm,
        layout: s.placements,
        status: "ready",
        output_format: "tiff",
        sent_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (error) throw error;
    ids.push(data.id);
    const itemIds = [...new Set(s.placements.map((p) => p.item_id))];
    const { error: upErr } = await db.from("dtf_items").update({ status: "placed", sheet_id: data.id }).in("id", itemIds);
    if (upErr) throw upErr;
  }
  return ids;
}

/** Put a sheet's items back in the queue (e.g. it failed or needs changes). */
export async function returnSheetToQueue(sheetId: string): Promise<void> {
  const { error } = await db.from("dtf_items").update({ status: "queued", sheet_id: null }).eq("sheet_id", sheetId);
  if (error) throw error;
  const { error: e2 } = await db.from("dtf_sheets").update({ status: "draft" }).eq("id", sheetId);
  if (e2) throw e2;
}

// ── site orders not yet in the queue (owner 2026-12-11) ─────────────────────
//
// „საიტზე უკვე ბევრი შეკვეთაა, DTF-ში მარტო 2 ჩანს": a site order reached the
// queue only when someone opened its „საბეჭდი პაკეტი" and pressed „DTF რიგში".
// The DTF page now lists every ACCEPTED site order (paid, „მივიღე" pressed →
// in_production) whose prints are not in dtf_items yet, with one button that
// adds them through the same addPackageToDtf (same sizes as the package).

/**
 * Products printed with DTF. Cap too (owner 2026-12-11: the cap was in the
 * sketch but its file never reached the queue) — the package sizes it ~7.5 cm.
 * Mug and phone case are printed differently.
 */
export const DTF_PRODUCTS = ["T-Shirt", "Hoodie", "Tote Bag", "Apron", "Sport", "Cap"];
/** Orders before the „მივიღე" workflow (26.11) are history, not work. */
const SITE_ORDERS_SINCE = "2026-11-26T00:00:00Z";

export async function listSiteOrdersNotInDtf(): Promise<PackageOrderRow[]> {
  const { data: rows, error } = await db
    .from("orders")
    .select("id, cart_id, first_name, last_name, product, sub_product, color, size, prompt, comment, is_studio, created_at, delivery_type, phone, email, delivery_address, front_mockup_url, back_mockup_url, transparent_image_url, back_transparent_image_url, design_state")
    .eq("payment_status", "paid")
    .eq("status", "in_production")
    .in("product", DTF_PRODUCTS)
    .gte("created_at", SITE_ORDERS_SINCE)
    .order("created_at", { ascending: true })
    .limit(200);
  if (error) throw error;
  const list = ((rows ?? []) as PackageOrderRow[]).filter(
    (r) => r.design_state || r.transparent_image_url || r.back_transparent_image_url,
  );
  if (!list.length) return [];
  const { data: inQueue, error: qErr } = await db
    .from("dtf_items")
    .select("order_id")
    .eq("source", "order")
    .in("order_id", list.map((r) => r.id));
  if (qErr) throw qErr;
  const have = new Set(((inQueue ?? []) as { order_id: string | null }[]).map((r) => r.order_id));
  return list.filter((r) => !have.has(r.id));
}
