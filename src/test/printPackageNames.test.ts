import { describe, it, expect } from "vitest";
import { printFileName, sketchFileName } from "@/lib/printPackage/buildPrintPackage";

describe("print package file names", () => {
  it("single item: front.png + sketch.jpg", () => {
    expect(printFileName(0, 1, "front")).toBe("front.png");
    expect(sketchFileName(0, 1)).toBe("sketch.jpg");
  });
  it("several items: every item gets its own sketch next to its print files", () => {
    expect([0, 1, 2].map((i) => sketchFileName(i, 3))).toEqual(["item1-sketch.jpg", "item2-sketch.jpg", "item3-sketch.jpg"]);
    expect(printFileName(2, 3, "back")).toBe("item3-back.png");
  });
});
