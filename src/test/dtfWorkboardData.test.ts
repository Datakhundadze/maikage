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
  return { supabase: { from: () => builder(), storage: { from: () => ({}) } } };
});

import { duplicateItem, DTF_PRODUCTS, type DtfItem } from "@/lib/dtf/dtf";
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
