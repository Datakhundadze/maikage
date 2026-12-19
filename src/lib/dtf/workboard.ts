// Data for the „სამუშაო დაფა" right half (2026-12-11): the real sketch of every
// site order in the queue (front / back mockups, garment, model, colour, size)
// and the sketch page of Keti's PDF cards.

import { supabase } from "@/integrations/supabase/client";
import { DTF_PRODUCTS, signedUrls, type DtfItem } from "@/lib/dtf/dtf";
import type { DtfJob } from "@/lib/dtf/sketch";
import { paidSizeLabel } from "@/lib/printTier";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const PRODUCT_KA: Record<string, string> = {
  "T-Shirt": "მაისური",
  Hoodie: "ჰუდი",
  "Tote Bag": "ჩანთა",
  Apron: "წინსაფარი",
  Sport: "სპორტული ფორმა",
  Cap: "კეპი",
};

export interface DtfOrderUnit {
  product: string;
  model: string | null;
  color: string | null;
  size: string | null;
  count: number;
  front: string | null;
  back: string | null;
  printSides: string | null;
  /** paid print size per printed side, e.g. "წინ A4 · ზურგზე A3 (+15₾)" (2026-12-19) */
  paidSize: string | null;
  /** order rows behind this unit (to tell whether its print is in the queue) */
  orderIds: string[];
  /** printed with DTF (mug / phone case are not) */
  dtf: boolean;
}

export interface DtfOrderInfo {
  id: string;
  cart_id: string | null;
  name: string;
  units: DtfOrderUnit[];
}

interface Row {
  id: string;
  cart_id: string | null;
  first_name: string | null;
  last_name: string | null;
  product: string;
  sub_product: string | null;
  color: string | null;
  size: string | null;
  front_mockup_url: string | null;
  back_mockup_url: string | null;
  transparent_image_url: string | null;
  back_transparent_image_url: string | null;
  design_state: unknown;
}

/** order_id → its order (the whole cart), for every queue item that came from a site order. */
export async function ordersForDtfItems(items: DtfItem[]): Promise<Record<string, DtfOrderInfo>> {
  // any item linked to an order — a pasted copy of an order print is source "upload"
  const ids = Array.from(new Set(items.filter((i) => i.order_id).map((i) => i.order_id as string)));
  if (!ids.length) return {};
  const cols = "id, cart_id, first_name, last_name, product, sub_product, color, size, front_mockup_url, back_mockup_url, transparent_image_url, back_transparent_image_url, design_state";
  const { data, error } = await db.from("orders").select(cols).in("id", ids);
  if (error) throw error;
  const own = (data ?? []) as Row[];
  const carts = Array.from(new Set(own.map((r) => r.cart_id).filter((c): c is string => !!c)));
  let all = own;
  if (carts.length) {
    const { data: cartRows, error: cErr } = await db.from("orders").select(cols).in("cart_id", carts);
    if (cErr) throw cErr;
    const seen = new Set(own.map((r) => r.id));
    all = [...own, ...((cartRows ?? []) as Row[]).filter((r) => !seen.has(r.id))];
  }
  const groups = new Map<string, Row[]>();
  for (const r of all) {
    const k = r.cart_id ?? r.id;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const out: Record<string, DtfOrderInfo> = {};
  for (const r of own) {
    const k = r.cart_id ?? r.id;
    const rows = groups.get(k) ?? [r];
    const units = new Map<string, DtfOrderUnit>();
    for (const x of rows) {
      const paidSize = [
        x.transparent_image_url ? `წინ ${paidSizeLabel(x.design_state, "front")}` : null,
        x.back_transparent_image_url ? `ზურგზე ${paidSizeLabel(x.design_state, "back")}` : null,
      ].filter(Boolean).join(" · ") || null;
      const key = [x.product, x.sub_product, x.color, x.size, x.front_mockup_url, x.back_mockup_url, paidSize].join("|");
      const u = units.get(key);
      if (u) { u.count++; u.orderIds.push(x.id); continue; }
      units.set(key, {
        product: PRODUCT_KA[x.product] ?? x.product,
        model: x.sub_product,
        color: x.color,
        size: x.size,
        count: 1,
        front: x.front_mockup_url,
        back: x.back_mockup_url,
        printSides: [x.transparent_image_url ? "წინ" : null, x.back_transparent_image_url ? "ზურგზე" : null].filter(Boolean).join(" + ") || null,
        paidSize,
        orderIds: [x.id],
        dtf: DTF_PRODUCTS.includes(x.product),
      });
    }
    out[r.id] = {
      id: r.id,
      cart_id: r.cart_id,
      name: `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim() || "შეკვეთა",
      units: Array.from(units.values()),
    };
  }
  return out;
}

/** sketch_path → signed URL for Keti's sketch cards. */
export async function sketchUrlsForJobs(jobs: DtfJob[]): Promise<Record<string, string>> {
  const paths = jobs.map((j) => j.sketch_path).filter((p): p is string => !!p);
  if (!paths.length) return {};
  return signedUrls(paths).catch(() => ({}));
}
