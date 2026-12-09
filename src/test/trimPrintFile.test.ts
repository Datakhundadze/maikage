import { describe, it, expect } from "vitest";
import { alphaBBoxFromData } from "@/lib/trimPrintFile";

function rgba(w: number, h: number, opaque: Array<[number, number, number?]>): Uint8ClampedArray {
  const d = new Uint8ClampedArray(w * h * 4);
  for (const [x, y, a = 255] of opaque) d[(y * w + x) * 4 + 3] = a;
  return d;
}

describe("alphaBBoxFromData", () => {
  it("finds the artwork inside a transparent zone", () => {
    const d = rgba(10, 8, [[3, 2], [6, 5], [4, 3]]);
    expect(alphaBBoxFromData(d, 10, 8)).toEqual({ x: 3, y: 2, w: 4, h: 4 });
  });
  it("ignores near-transparent dust (alpha ≤ 8)", () => {
    const d = rgba(10, 8, [[0, 0, 8], [9, 7, 5], [5, 5]]);
    expect(alphaBBoxFromData(d, 10, 8)).toEqual({ x: 5, y: 5, w: 1, h: 1 });
  });
  it("keeps faint but real pixels (alpha 9)", () => {
    const d = rgba(10, 8, [[1, 1, 9], [5, 5]]);
    expect(alphaBBoxFromData(d, 10, 8)).toEqual({ x: 1, y: 1, w: 5, h: 5 });
  });
  it("fully transparent → null", () => {
    expect(alphaBBoxFromData(rgba(4, 4, []), 4, 4)).toBeNull();
  });
  it("artwork touching every edge → whole image", () => {
    const d = rgba(4, 3, [[0, 0], [3, 2]]);
    expect(alphaBBoxFromData(d, 4, 3)).toEqual({ x: 0, y: 0, w: 4, h: 3 });
  });
});
