import { describe, it, expect } from "vitest";
import { flowLayout, fitProportional } from "@/lib/dtf/workboardLayout";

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
