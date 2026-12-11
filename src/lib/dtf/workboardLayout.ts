// Pure layout helpers for the „სამუშაო დაფა" (2026-12-11).
//
// The board is a row of film frames, each 28 cm × 1 m (owner 2026-12-11:
// „when a metre fills up, the next 28 cm × 1 m frame appears beside it"
// instead of one endless column). Frame k starts at x = k × FRAME_PITCH.

export interface BoardPos { x: number; y: number }
export interface BoardBox { id: string; w: number; h: number }

const GAP_CM = 1;
export const FRAME_LEN_CM = 100;
export const FRAME_GAP_CM = 6;

export const framePitch = (widthCm: number) => widthCm + FRAME_GAP_CM;

/** Frame a position belongs to (by the box's middle). */
export function frameOf(p: BoardPos, b: { w: number }, widthCm: number): number {
  return Math.max(0, Math.floor((p.x + b.w / 2) / framePitch(widthCm)));
}

/** A saved position still usable: inside a frame's length (a little slack) and not left of the board. */
function usable(p: BoardPos | undefined, b: BoardBox, lenCm: number): p is BoardPos {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x > -3 && p.y > -3 && p.y + b.h <= lenCm + 3;
}

/**
 * Positions for the board: a saved position is kept; every other file is put
 * in rows (shelves) inside a frame, below that frame's saved files; when a
 * frame's metre is full the next frame is used. Saved positions of files no
 * longer in the queue are dropped; a saved position outside every frame (an
 * old one-column board) is laid out again.
 */
export function flowLayout(
  boxes: BoardBox[],
  saved: Record<string, BoardPos>,
  widthCm: number,
  lenCm = FRAME_LEN_CM,
): Record<string, BoardPos> {
  const out: Record<string, BoardPos> = {};
  const floor: number[] = [];
  for (const b of boxes) {
    const p = saved[b.id];
    if (!usable(p, b, lenCm)) continue;
    out[b.id] = { x: p.x, y: p.y };
    const k = frameOf(p, b, widthCm);
    floor[k] = Math.max(floor[k] ?? 0, p.y + b.h + GAP_CM);
  }
  let k = 0;
  let x = 0, y = floor[0] ?? 0, rowH = 0;
  const nextFrame = () => {
    k += 1;
    x = 0;
    y = floor[k] ?? 0;
    rowH = 0;
  };
  for (const b of boxes) {
    if (out[b.id]) continue;
    if (x > 0 && x + b.w > widthCm) {
      x = 0;
      y += rowH + GAP_CM;
      rowH = 0;
    }
    // does not fit the rest of this metre → next frame (a file taller than a
    // metre still gets a frame of its own)
    let guard = 0;
    while (y > 0 && y + b.h > lenCm && guard++ < 200) nextFrame();
    out[b.id] = { x: k * framePitch(widthCm) + x, y };
    x += b.w + GAP_CM;
    rowH = Math.max(rowH, b.h);
  }
  return out;
}

/** How many frames the board shows: every frame that holds a file, at least one. */
export function frameCount(boxes: BoardBox[], pos: Record<string, BoardPos>, widthCm: number): number {
  let n = 1;
  for (const b of boxes) {
    const p = pos[b.id];
    if (p) n = Math.max(n, frameOf(p, b, widthCm) + 1);
  }
  return n;
}

/** New width keeping the proportion of w × h. */
export function fitProportional(w: number, h: number, newW: number): { w: number; h: number } {
  if (!(w > 0) || !(h > 0) || !(newW > 0)) return { w, h };
  return { w: newW, h: (h * newW) / w };
}
