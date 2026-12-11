import { describe, it, expect, vi, beforeEach } from "vitest";

// minimal chainable Supabase mock: records inserts, answers selects from `rows`
const state: { inserted: Record<string, unknown>[]; rows: Record<string, unknown>[] } = { inserted: [], rows: [] };
vi.mock("@/integrations/supabase/client", () => {
  const builder = () => {
    let payload: Record<string, unknown> | null = null;
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.insert = (p: Record<string, unknown>) => { payload = p; state.inserted.push(p); return b; };
    b.in = (col: string, vals: string[]) => {
      const data = state.rows.filter((r) => vals.includes(r[col] as string));
      return Promise.resolve({ data, error: null });
    };
    b.single = () => Promise.resolve({ data: { id: "new-id", created_at: "x", sheet_id: null, ...payload }, error: null });
    return b;
  };
  const ch = {
    handlers: [] as (() => void)[],
    on(_e: unknown, _f: unknown, cb: () => void) { ch.handlers.push(cb); return ch; },
    subscribe() { return ch; },
  };
  (globalThis as Record<string, unknown>).__dtfChannel = ch;
  return { supabase: { from: () => builder(), storage: { from: () => ({}) }, channel: () => ch, removeChannel: vi.fn() } };
});

import { duplicateItem, DTF_PRODUCTS, subscribeDtfChanges, type DtfItem } from "@/lib/dtf/dtf";
import { ordersForDtfItems } from "@/lib/dtf/workboard";

const item = (p: Partial<DtfItem>): DtfItem => ({
  id: "i1", created_at: "x", source: "order", order_id: "o1", side: "front", label: "L", file_path: "orders/o1/front.png",
  width_px: 3000, height_px: 3000, width_cm: 25, height_cm: 25, rotation: 90, qty: 3, status: "queued", sheet_id: null,
  notes: null, job_id: null, job_part: null, ...p,
});

beforeEach(() => { state.inserted = []; state.rows = []; });

describe("duplicateItem (board copy / paste)", () => {
  it("same file, size and turn, 1 copy; an order print becomes source upload but keeps its order", async () => {
    const c = await duplicateItem(item({}));
    expect(state.inserted[0]).toMatchObject({
      source: "upload", order_id: "o1", side: "front", file_path: "orders/o1/front.png",
      width_cm: 25, height_cm: 25, rotation: 90, qty: 1, status: "queued",
    });
    expect(c.id).toBe("new-id");
    expect(c.qty).toBe(1);
  });
  it("keeps the source and sketch link of a non-order item", async () => {
    await duplicateItem(item({ source: "social", order_id: null, job_id: "j1", job_part: "front:0" }));
    expect(state.inserted[0]).toMatchObject({ source: "social", job_id: "j1", job_part: "front:0" });
  });
});

describe("board position is stored on the item", () => {
  it("a pasted copy is saved at its board position", async () => {
    await duplicateItem(item({}), { x: 3.456, y: 7 });
    expect(state.inserted[0]).toMatchObject({ board_x: 3.46, board_y: 7 });
  });
  it("without a position the copy is flowed in by the board", async () => {
    await duplicateItem(item({}));
    expect(state.inserted[0]).toMatchObject({ board_x: null, board_y: null });
  });
});

describe("subscribeDtfChanges", () => {
  it("listens to items, sketch cards and sheets; a burst of changes refreshes once", () => {
    vi.useFakeTimers();
    const ch = (globalThis as Record<string, unknown>).__dtfChannel as { handlers: (() => void)[] };
    ch.handlers.length = 0;
    const cb = vi.fn();
    const off = subscribeDtfChanges(cb, 500);
    expect(ch.handlers).toHaveLength(3);
    ch.handlers[0](); ch.handlers[1](); ch.handlers[0]();
    vi.advanceTimersByTime(499);
    expect(cb).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    vi.useRealTimers();
  });
});

describe("DTF products", () => {
  it("cap is printed with DTF; mug and case are not", () => {
    expect(DTF_PRODUCTS).toContain("Cap");
    expect(DTF_PRODUCTS).not.toContain("Mug");
  });
});

describe("ordersForDtfItems", () => {
  it("finds the order of a pasted copy and marks units that are not DTF", async () => {
    state.rows = [
      { id: "o1", cart_id: "c1", first_name: "ა", last_name: "ბ", product: "T-Shirt", sub_product: null, color: "White", size: "L",
        front_mockup_url: "f", back_mockup_url: null, transparent_image_url: "t", back_transparent_image_url: null },
      { id: "o2", cart_id: "c1", first_name: "ა", last_name: "ბ", product: "Cap", sub_product: null, color: "Black", size: null,
        front_mockup_url: "cf", back_mockup_url: null, transparent_image_url: "t2", back_transparent_image_url: null },
      { id: "o3", cart_id: "c1", first_name: "ა", last_name: "ბ", product: "Mug", sub_product: null, color: null, size: null,
        front_mockup_url: "mf", back_mockup_url: null, transparent_image_url: "t3", back_transparent_image_url: null },
    ];
    const out = await ordersForDtfItems([item({ source: "upload", order_id: "o1" })]);
    const units = out.o1.units;
    expect(units.map((u) => [u.orderIds[0], u.dtf])).toEqual([["o1", true], ["o2", true], ["o3", false]]);
  });
});
