// Pure layout helpers for the „სამუშაო დაფა" (2026-12-11).

export interface BoardPos { x: number; y: number }
export interface BoardBox { id: string; w: number; h: number }

const GAP_CM = 1;

/**
 * Positions for the board: a saved position is kept; every other file is placed
 * in rows (shelves) inside `widthCm`, below the lowest saved file, so new files
 * never land on top of moved ones. Saved positions of files no longer in the
 * queue are dropped.
 */
export function flowLayout(boxes: BoardBox[], saved: Record<string, BoardPos>, widthCm: number): Record<string, BoardPos> {
  const out: Record<string, BoardPos> = {};
  let floor = 0;
  for (const b of boxes) {
    const p = saved[b.id];
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
      out[b.id] = { x: p.x, y: p.y };
      floor = Math.max(floor, p.y + b.h + GAP_CM);
    }
  }
  let x = 0, y = floor, rowH = 0;
  for (const b of boxes) {
    if (out[b.id]) continue;
    if (x > 0 && x + b.w > widthCm) {
      x = 0;
      y += rowH + GAP_CM;
      rowH = 0;
    }
    out[b.id] = { x, y };
    x += b.w + GAP_CM;
    rowH = Math.max(rowH, b.h);
  }
  return out;
}

/** New width keeping the proportion of w × h. */
export function fitProportional(w: number, h: number, newW: number): { w: number; h: number } {
  if (!(w > 0) || !(h > 0) || !(newW > 0)) return { w, h };
  return { w: newW, h: (h * newW) / w };
}
