// PDF → DTF pieces (2026-12-05). One PDF with many orders (e.g. exported from
// Corel: walk-in / Messenger orders laid out on pages) → every separate design
// becomes its own image at its REAL size (PDF pages carry physical size).
//
// pdf.js is self-hosted in /public/vendor/pdfjs-4.10.38 (Apache-2.0) and loaded
// only when a PDF is opened — no npm dependency, nothing in the main bundle.

const PDFJS_BASE = "/vendor/pdfjs-4.10.38";
export const PDF_DPI = 300;
/** Browsers refuse bigger canvases; very long pages are rendered at a lower DPI. */
const MAX_SIDE_PX = 30000;
const MAX_AREA_PX = 60_000_000;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PdfJs = any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PdfDoc = any;

let pdfjsPromise: Promise<PdfJs> | null = null;
function loadPdfJs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* @vite-ignore */ `${PDFJS_BASE}/pdf.min.js`).then((m) => {
      m.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/pdf.worker.min.js`;
      return m;
    });
    pdfjsPromise.catch(() => (pdfjsPromise = null));
  }
  return pdfjsPromise;
}

export async function openPdf(file: File): Promise<PdfDoc> {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({
    data,
    cMapUrl: `${PDFJS_BASE}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${PDFJS_BASE}/standard_fonts/`,
  }).promise;
}

export interface RenderedPage {
  page: number;
  canvas: HTMLCanvasElement;
  dpi: number;
  /** page size, cm */
  wCm: number;
  hCm: number;
}

/** Render one page with a TRANSPARENT background at real size (300 DPI, lower for huge pages). */
export async function renderPage(doc: PdfDoc, pageNo: number): Promise<RenderedPage> {
  const page = await doc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 }); // 1 unit = 1/72 inch
  const wIn = base.width / 72, hIn = base.height / 72;
  let dpi = PDF_DPI;
  dpi = Math.min(dpi, MAX_SIDE_PX / Math.max(wIn, hIn), Math.sqrt(MAX_AREA_PX / (wIn * hIn)));
  const viewport = page.getViewport({ scale: dpi / 72 });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  await page.render({ canvasContext: ctx, viewport, background: "rgba(0,0,0,0)" }).promise;
  page.cleanup?.();
  return { page: pageNo, canvas, dpi, wCm: wIn * 2.54, hCm: hIn * 2.54 };
}

/** Share of the page that is covered (alpha > 8), sampled. */
export function coverage(canvas: HTMLCanvasElement): number {
  const s = Math.min(1, 400 / Math.max(canvas.width, canvas.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(canvas.width * s));
  c.height = Math.max(1, Math.round(canvas.height * s));
  const x = c.getContext("2d", { willReadFrequently: true })!;
  x.drawImage(canvas, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n / (c.width * c.height);
}

/**
 * Make near-white that touches the page border transparent (flood fill), for PDFs
 * exported with a white page background. White INSIDE a design (enclosed) stays.
 */
export function removeWhiteBackground(canvas: HTMLCanvasElement, tol = 245): HTMLCanvasElement {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const isBg = (i: number) => {
    const o = i * 4;
    return d[o + 3] <= 8 || (d[o] >= tol && d[o + 1] >= tol && d[o + 2] >= tol);
  };
  const push = (i: number) => {
    if (!seen[i] && isBg(i)) {
      seen[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    d[i * 4 + 3] = 0;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (y > 0) push(i - w);
    if (y < h - 1) push(i + w);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export interface Piece {
  page: number;
  index: number;
  canvas: HTMLCanvasElement;
  wCm: number;
  hCm: number;
  thumb: string;
}

function thumbOf(c: HTMLCanvasElement): string {
  const s = Math.min(1, 160 / Math.max(c.width, c.height));
  const t = document.createElement("canvas");
  t.width = Math.max(1, Math.round(c.width * s));
  t.height = Math.max(1, Math.round(c.height * s));
  t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
  return t.toDataURL("image/png");
}

/**
 * Split a rendered page into separate designs: everything closer than `gapMm`
 * belongs to one design (text lines, parts of a logo…). Works on a coarse
 * ~50 DPI grid, then cuts each design out at full resolution (neighbours that
 * fall inside its box are masked out). Pieces smaller than `minMm` are dropped.
 */
export function splitPage(rp: RenderedPage, gapMm = 6, minMm = 3): Piece[] {
  const { canvas, dpi, page } = rp;
  const W = canvas.width, H = canvas.height;
  const cell = Math.max(2, Math.round(dpi / 50)); // px per grid cell
  const gw = Math.ceil(W / cell), gh = Math.ceil(H / cell);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const data = ctx.getImageData(0, 0, W, H).data;

  // 1) occupied cells
  const occ = new Uint8Array(gw * gh);
  for (let y = 0; y < H; y++) {
    const gy = ((y / cell) | 0) * gw;
    const row = y * W * 4;
    for (let x = 0; x < W; x++) if (data[row + x * 4 + 3] > 8) occ[gy + ((x / cell) | 0)] = 1;
  }

  // 2) dilate by half the gap (separable box max) → touching = same design
  const r = Math.max(0, Math.round(((gapMm / 2) / 25.4) * (dpi / cell)));
  const tmp = new Uint8Array(gw * gh), dil = new Uint8Array(gw * gh);
  for (let y = 0; y < gh; y++) {
    let run = -1e9;
    for (let x = 0; x < gw; x++) { if (occ[y * gw + x]) run = x; if (x - run <= r) tmp[y * gw + x] = 1; }
    run = 1e9;
    for (let x = gw - 1; x >= 0; x--) { if (occ[y * gw + x]) run = x; if (run - x <= r) tmp[y * gw + x] = 1; }
  }
  for (let x = 0; x < gw; x++) {
    let run = -1e9;
    for (let y = 0; y < gh; y++) { if (tmp[y * gw + x]) run = y; if (y - run <= r) dil[y * gw + x] = 1; }
    run = 1e9;
    for (let y = gh - 1; y >= 0; y--) { if (tmp[y * gw + x]) run = y; if (run - y <= r) dil[y * gw + x] = 1; }
  }

  // 3) label connected regions of the dilated grid
  const lab = new Int32Array(gw * gh);
  let n = 0;
  const q: number[] = [];
  for (let i = 0; i < gw * gh; i++) {
    if (!dil[i] || lab[i]) continue;
    n++;
    lab[i] = n;
    q.push(i);
    while (q.length) {
      const j = q.pop()!;
      const x = j % gw, y = (j / gw) | 0;
      const nb = [x > 0 ? j - 1 : -1, x < gw - 1 ? j + 1 : -1, y > 0 ? j - gw : -1, y < gh - 1 ? j + gw : -1];
      for (const k of nb) if (k >= 0 && dil[k] && !lab[k]) { lab[k] = n; q.push(k); }
    }
  }

  // 4) tight boxes from the occupied cells of each region
  const box = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
  for (let i = 0; i < gw * gh; i++) {
    if (!occ[i]) continue;
    const L = lab[i], x = i % gw, y = (i / gw) | 0;
    const b = box.get(L);
    if (!b) box.set(L, { x0: x, y0: y, x1: x, y1: y });
    else { if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; }
  }

  // 5) cut out at full resolution, mask other designs, trim to pixels
  const pieces: Piece[] = [];
  const minPx = (minMm / 25.4) * dpi;
  const ordered = [...box.entries()].sort((a, b) => a[1].y0 - b[1].y0 || a[1].x0 - b[1].x0);
  for (const [L, b] of ordered) {
    const px0 = b.x0 * cell, py0 = b.y0 * cell;
    const px1 = Math.min(W, (b.x1 + 1) * cell), py1 = Math.min(H, (b.y1 + 1) * cell);
    const cw = px1 - px0, ch = py1 - py0;
    if (cw < minPx && ch < minPx) continue;
    const out = document.createElement("canvas");
    out.width = cw;
    out.height = ch;
    const octx = out.getContext("2d", { willReadFrequently: true })!;
    const id = octx.createImageData(cw, ch);
    const od = id.data;
    let minX = cw, minY = ch, maxX = -1, maxY = -1;
    for (let y = 0; y < ch; y++) {
      const sy = py0 + y, gy = ((sy / cell) | 0) * gw;
      for (let x = 0; x < cw; x++) {
        const sx = px0 + x;
        const si = (sy * W + sx) * 4;
        if (data[si + 3] <= 8 || lab[gy + ((sx / cell) | 0)] !== L) continue;
        const oi = (y * cw + x) * 4;
        od[oi] = data[si]; od[oi + 1] = data[si + 1]; od[oi + 2] = data[si + 2]; od[oi + 3] = data[si + 3];
        if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) continue;
    octx.putImageData(id, 0, 0);
    const tw = maxX - minX + 1, th = maxY - minY + 1;
    const fin = document.createElement("canvas");
    fin.width = tw;
    fin.height = th;
    fin.getContext("2d")!.drawImage(out, minX, minY, tw, th, 0, 0, tw, th);
    pieces.push({
      page,
      index: pieces.length + 1,
      canvas: fin,
      wCm: (tw / dpi) * 2.54,
      hCm: (th / dpi) * 2.54,
      thumb: thumbOf(fin),
    });
  }
  return pieces;
}

/** The whole page as one design (trimmed). */
export function wholePage(rp: RenderedPage): Piece | null {
  const pieces = splitPage(rp, 100000, 0); // one huge gap = everything together
  return pieces[0] ?? null;
}
