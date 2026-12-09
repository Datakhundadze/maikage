// Tight crop for the admin „პრინტ ფაილი" download (owner 2026-12-09).
//
// The stored print files (orders.transparent_image_url / back_…) are the whole
// placement zone — e.g. a 4000×4000 PNG with the artwork in a 1100×1380 patch
// and the rest transparent. The DTF operator had to trim that by hand. The
// download now cuts the PNG to the artwork's own edges, at full resolution
// (no scaling), the same rule the print package already uses (alpha > 8).

/** Pixels at or below this alpha count as empty (anti-alias dust). */
export const ALPHA_THRESHOLD = 8;

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Tight bounding box of pixels with alpha > threshold in RGBA data; null if none. */
export function alphaBBoxFromData(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  threshold = ALPHA_THRESHOLD,
): BBox | null {
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (data[row + x * 4 + 3] > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = url;
  });
}

/**
 * Crops a PNG blob to its artwork. Returns the original blob unchanged when it
 * is already tight, fully transparent, or cannot be decoded.
 */
export async function trimTransparentPng(blob: Blob): Promise<Blob> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return blob;
    ctx.drawImage(img, 0, 0);
    const bbox = alphaBBoxFromData(ctx.getImageData(0, 0, w, h).data, w, h);
    if (!bbox || (bbox.w === w && bbox.h === h)) return blob;
    const out = document.createElement("canvas");
    out.width = bbox.w;
    out.height = bbox.h;
    out.getContext("2d")!.drawImage(c, bbox.x, bbox.y, bbox.w, bbox.h, 0, 0, bbox.w, bbox.h);
    const cropped = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/png"));
    return cropped ?? blob;
  } catch {
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
