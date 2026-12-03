// BLANK GARMENT SIDE (add-only, owner 2026-12-03): „თუ პრინტი არის უკან მხოლოდ,
// მოქაფში მინდა ჩანდეს რო წინა მხარე იყოს ცარიელი". An order stores a mockup
// only for the sides that carry a print, so admin / the job sheet showed a lone
// back and front/back got mixed up at the press. This renders the garment's
// OTHER side without any print — same base photo and same luminance tint as the
// live preview (ProductPreview.colorizeImage), so it matches the order mockup.
// Display only: never uploaded, never stored on the order.

import { catalog, COLORS, type ProductColor, type ProductType, type ProductView } from "@/lib/catalog";

export type OrderSide = "front" | "back";

/** Which side has no mockup when exactly one does; null otherwise. Pure. */
export function missingMockupSide(front: string | null | undefined, back: string | null | undefined): OrderSide | null {
  if (front && !back) return "back";
  if (back && !front) return "front";
  return null;
}

/** The hex a non-exact base photo is tinted to (Black is softened like the preview). Pure. */
export function tintHexFor(color: string): string {
  if (color === "Black") return "#1a1a1a";
  return COLORS.find((c) => c.name === color)?.hex ?? "#FFFFFF";
}

const cache = new Map<string, Promise<string | null>>();

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image load failed: ${url}`));
    img.src = url;
  });
}

async function render(product: string, subProduct: string, color: string, view: ProductView): Promise<string | null> {
  const found = catalog.findImageForColor(product as ProductType, subProduct || product, color as ProductColor, view);
  const url = found?.entry.imageUrl;
  if (!url) return null;
  const img = await loadImage(url);
  if (found.isExact) return url;
  const canvas = document.createElement("canvas");
  const max = 1200;
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  canvas.width = Math.round(img.naturalWidth * s);
  canvas.height = Math.round(img.naturalHeight * s);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const h = tintHexFor(color).replace("#", "");
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const t = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    d[i] = Math.round(r * t);
    d[i + 1] = Math.round(g * t);
    d[i + 2] = Math.round(b * t);
  }
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL("image/png");
}

/**
 * The garment's given side with no print, as an image URL (a data URL when
 * tinted), or null when the product has no photo of that side (mug, cap…) or
 * anything fails. Cached per product/colour/side.
 */
export function blankGarmentUrl(product: string | null | undefined, subProduct: string | null | undefined, color: string | null | undefined, view: OrderSide): Promise<string | null> {
  if (!product || !color) return Promise.resolve(null);
  const key = `${product}|${subProduct ?? ""}|${color}|${view}`;
  let p = cache.get(key);
  if (!p) {
    p = render(product, subProduct ?? "", color, view).catch((e) => {
      console.warn("[blankGarment]", e instanceof Error ? e.message : e);
      return null;
    });
    cache.set(key, p);
  }
  return p;
}
