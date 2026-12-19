// „პრესის სია" (2026-12-07): everything the press operator needs for the prints
// of one or more sent sheets — which garment, colour, size and side each print
// goes on — grouped per order / sketch card, with a numbered sheet map so the
// operator can match the prints on the film to the garments.
//
// Read-only: dtf_sheets.layout → dtf_items → dtf_jobs (sketch cards) / orders
// (site orders: product, colour, size, client, mock-ups).

import { paidSizeLabel } from "@/lib/printTier";
import { supabase } from "@/integrations/supabase/client";
import { signedUrls, thumbPath, type DtfItem, type DtfPlacement, type DtfSheet } from "./dtf";
import { PLACEMENT_LABEL, PRODUCT_LABEL, SIDE_LABEL, type DtfJob, type Placement, type Product, type Side } from "./sketch";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

interface OrderRow {
  id: string;
  product: string | null;
  sub_product: string | null;
  color: string | null;
  size: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  comment: string | null;
  front_mockup_url: string | null;
  back_mockup_url: string | null;
  design_state: unknown;
}

export interface PressPrint {
  /** number shown on the sheet map */
  no: number;
  item: DtfItem;
  thumb: string | null;
  side: string;
  placement: string | null;
  /** size group / sizes this print is for */
  sizes: string | null;
  /** copies placed on the sheets of this list */
  copies: number;
  sheetNames: string[];
}

export interface PressGroup {
  key: string;
  kind: "job" | "order" | "other";
  title: string;
  color: string | null;
  sizes: string | null;
  qty: number | null;
  client: string | null;
  notes: string | null;
  /** sketch crop or mock-ups (front / back) */
  images: { url: string; caption?: string }[];
  prints: PressPrint[];
}

export interface PressSheet {
  sheet: DtfSheet;
  /** placement → print number */
  marks: { p: DtfPlacement; no: number; thumb: string | null }[];
}

export interface PressList {
  groups: PressGroup[];
  sheets: PressSheet[];
  totalPrints: number;
}

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"];

export async function loadPressList(sheets: DtfSheet[]): Promise<PressList> {
  const ordered = [...sheets].sort((a, b) => (a.sent_at ?? a.created_at).localeCompare(b.sent_at ?? b.created_at));
  const itemIds = [...new Set(ordered.flatMap((s) => (s.layout ?? []).map((p) => p.item_id)))];
  const items: DtfItem[] = [];
  for (let i = 0; i < itemIds.length; i += 200) {
    const { data, error } = await db.from("dtf_items").select("*").in("id", itemIds.slice(i, i + 200));
    if (error) throw error;
    items.push(...((data ?? []) as DtfItem[]).map((r) => ({ ...r, width_cm: Number(r.width_cm), height_cm: Number(r.height_cm), qty: Number(r.qty) })));
  }
  const byId = new Map(items.map((it) => [it.id, it]));

  const jobIds = [...new Set(items.map((i) => i.job_id).filter((v): v is string => !!v))];
  const orderIds = [...new Set(items.map((i) => i.order_id).filter((v): v is string => !!v))];
  const [jobs, orders] = await Promise.all([
    jobIds.length ? db.from("dtf_jobs").select("*").in("id", jobIds).then((r: { data: DtfJob[] | null; error: unknown }) => { if (r.error) throw r.error; return r.data ?? []; }) : Promise.resolve([] as DtfJob[]),
    orderIds.length
      ? db.from("orders").select("id,product,sub_product,color,size,first_name,last_name,phone,comment,front_mockup_url,back_mockup_url,design_state").in("id", orderIds)
        .then((r: { data: OrderRow[] | null; error: unknown }) => { if (r.error) throw r.error; return r.data ?? []; })
      : Promise.resolve([] as OrderRow[]),
  ]);
  const jobById = new Map((jobs as DtfJob[]).map((j) => [j.id, j]));
  const orderById = new Map((orders as OrderRow[]).map((o) => [o.id, o]));

  const urls = await signedUrls([
    ...items.map((i) => thumbPath(i.file_path)),
    ...(jobs as DtfJob[]).map((j) => j.sketch_path).filter((p): p is string => !!p),
  ]).catch(() => ({} as Record<string, string>));

  // numbers: in sheet order, one number per item (its copies share it)
  const noOf = new Map<string, number>();
  const copies = new Map<string, number>();
  const sheetNamesOf = new Map<string, Set<string>>();
  const pressSheets: PressSheet[] = ordered.map((s, si) => {
    const name = s.name || `ფურცელი ${si + 1}`;
    const marks = (s.layout ?? []).map((p) => {
      if (!noOf.has(p.item_id)) noOf.set(p.item_id, noOf.size + 1);
      copies.set(p.item_id, (copies.get(p.item_id) ?? 0) + 1);
      if (!sheetNamesOf.has(p.item_id)) sheetNamesOf.set(p.item_id, new Set());
      sheetNamesOf.get(p.item_id)!.add(name);
      const it = byId.get(p.item_id);
      return { p, no: noOf.get(p.item_id)!, thumb: it ? urls[thumbPath(it.file_path)] ?? null : null };
    });
    return { sheet: s, marks };
  });

  const groups = new Map<string, PressGroup>();
  for (const id of noOf.keys()) {
    const it = byId.get(id);
    if (!it) continue;
    const job = it.job_id ? jobById.get(it.job_id) : undefined;
    const order = it.order_id ? orderById.get(it.order_id) : undefined;
    let key: string, g: PressGroup | undefined;
    let side = it.side === "back" ? "ზურგზე" : it.side === "front" ? "წინ" : "—";
    let placement: string | null = null, sizes: string | null = null;

    if (job) {
      key = `job:${job.id}`;
      g = groups.get(key);
      if (!g) {
        const sz = [...(job.sizes ?? [])].sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size));
        g = {
          key, kind: "job",
          title: [job.product ? PRODUCT_LABEL[job.product as Product] ?? job.product : "ნივთი", job.quality].filter(Boolean).join(" · "),
          color: job.color, sizes: sz.length ? sz.map((s) => `${s.size} × ${s.qty}`).join(", ") : null,
          qty: job.total_qty, client: job.client, notes: job.notes,
          images: job.sketch_path && urls[job.sketch_path] ? [{ url: urls[job.sketch_path] }] : [],
          prints: [],
        };
        groups.set(key, g);
      }
      const [siRaw, gk] = (it.job_part ?? "").split(":");
      const js = job.sides?.[Number(siRaw)];
      if (js) {
        side = SIDE_LABEL[js.side as Side] ?? js.side;
        placement = [PLACEMENT_LABEL[js.placement as Placement] ?? js.placement, js.note].filter(Boolean).join(" · ");
        const grp = js.groups?.find((x) => x.key === gk);
        if (grp) sizes = `${grp.label} × ${grp.qty}`;
      }
    } else if (order) {
      key = `order:${order.id}`;
      g = groups.get(key);
      if (!g) {
        const imgs: { url: string; caption?: string }[] = [];
        if (order.front_mockup_url) imgs.push({ url: order.front_mockup_url, caption: "წინ" });
        if (order.back_mockup_url) imgs.push({ url: order.back_mockup_url, caption: "ზურგი" });
        g = {
          key, kind: "order",
          title: [order.product, order.sub_product].filter(Boolean).join(" · ") || "საიტის შეკვეთა",
          color: order.color, sizes: order.size, qty: it.qty,
          client: [`${order.first_name ?? ""} ${order.last_name ?? ""}`.trim(), order.phone].filter(Boolean).join(" · ") || null,
          notes: order.comment, images: imgs, prints: [],
        };
        groups.set(key, g);
      }
      sizes = order.size ? `${order.size} × ${it.qty}` : `× ${it.qty}`;
      // paid print size of this side (A4 unless the customer paid the surcharge)
      if (it.side === "front" || it.side === "back") placement = `გადახდილი: ${paidSizeLabel(order.design_state, it.side)}`;
    } else {
      key = `item:${it.id}`;
      g = { key, kind: "other", title: it.label || "ფაილი", color: null, sizes: null, qty: it.qty, client: null, notes: it.notes, images: [], prints: [] };
      groups.set(key, g);
      sizes = `× ${it.qty}`;
    }
    g.prints.push({
      no: noOf.get(id)!, item: it, thumb: urls[thumbPath(it.file_path)] ?? null, side, placement, sizes,
      copies: copies.get(id) ?? 0, sheetNames: [...(sheetNamesOf.get(id) ?? [])],
    });
  }
  const list = [...groups.values()];
  for (const g of list) g.prints.sort((a, b) => a.no - b.no);
  list.sort((a, b) => a.prints[0].no - b.prints[0].no);
  return { groups: list, sheets: pressSheets, totalPrints: [...copies.values()].reduce((a, b) => a + b, 0) };
}

/** Local calendar day of a sheet (when it was sent to print). */
export function sheetDay(s: DtfSheet): string {
  const d = new Date(s.sent_at ?? s.created_at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
