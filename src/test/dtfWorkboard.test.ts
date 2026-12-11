import { describe, it, expect } from "vitest";
import { flowLayout, fitProportional, frameCount, framePitch } from "@/lib/dtf/workboardLayout";
import { sizeIsLongSide, widthForLongSide } from "@/lib/dtf/sketch";

describe("flowLayout", () => {
  it("rows inside 28 cm, no overlap", () => {
    const p = flowLayout([{ id: "a", w: 20, h: 10 }, { id: "b", w: 10, h: 5 }, { id: "c", w: 5, h: 5 }], {}, 28);
    expect(p.a).toEqual({ x: 0, y: 0 });
    expect(p.b).toEqual({ x: 0, y: 11 }); // 20 + 1 + 10 > 28 → next row
    expect(p.c).toEqual({ x: 11, y: 11 });
  });
  it("keeps saved positions and puts new files below them", () => {
    const p = flowLayout([{ id: "a", w: 10, h: 10 }, { id: "n", w: 5, h: 5 }], { a: { x: 3, y: 4 } }, 28);
    expect(p.a).toEqual({ x: 3, y: 4 });
    expect(p.n.y).toBeGreaterThanOrEqual(15);
  });
  it("drops saved positions of files no longer in the queue", () => {
    const p = flowLayout([{ id: "a", w: 1, h: 1 }], { gone: { x: 1, y: 1 } }, 28);
    expect(Object.keys(p)).toEqual(["a"]);
  });
});

describe("fitProportional", () => {
  it("keeps the ratio", () => {
    expect(fitProportional(20, 10, 25)).toEqual({ w: 25, h: 12.5 });
  });
});

describe("film frames (28 cm × 1 m side by side)", () => {
  it("when a metre is full the next file goes to the next frame", () => {
    const boxes = [{ id: "a", w: 27, h: 60 }, { id: "b", w: 27, h: 30 }, { id: "c", w: 27, h: 30 }];
    const p = flowLayout(boxes, {}, 28);
    expect(p.a).toEqual({ x: 0, y: 0 });
    expect(p.b).toEqual({ x: 0, y: 61 });
    expect(p.c).toEqual({ x: framePitch(28), y: 0 }); // 61 + 1 + 30 + 30 > 100
    expect(frameCount(boxes, p, 28)).toBe(2);
  });
  it("an old one-column position below the metre is laid out again", () => {
    const p = flowLayout([{ id: "a", w: 10, h: 10 }], { a: { x: 0, y: 150 } }, 28);
    expect(p.a).toEqual({ x: 0, y: 0 });
  });
  it("a file moved to the second frame stays there and counts it", () => {
    const boxes = [{ id: "a", w: 10, h: 10 }];
    const p = flowLayout(boxes, { a: { x: framePitch(28) + 2, y: 5 } }, 28);
    expect(frameCount(boxes, p, 28)).toBe(2);
  });
});

describe("sketch print size = the longer side", () => {
  it("a tall print: the table number goes to the height", () => {
    expect(widthForLongSide(27, 809, 1702)).toBeCloseTo(12.83, 1); // was 27 × 56.8
  });
  it("a wide print keeps the table number as width", () => {
    expect(widthForLongSide(27, 2000, 1000)).toBe(27);
  });
});

describe("which sketch sizes are the longer side", () => {
  it("standard full print — yes; deliberately small print or chest logo — no (it is the width)", () => {
    expect(sizeIsLongSide({ placement: "full", width_fraction: 0.45 })).toBe(true);
    expect(sizeIsLongSide({ placement: "full", width_fraction: null })).toBe(true);
    expect(sizeIsLongSide({ placement: "full", width_fraction: 0.08 })).toBe(false); // narrow zip strip
    expect(sizeIsLongSide({ placement: "chest", width_fraction: 0.22 })).toBe(false);
  });
});
