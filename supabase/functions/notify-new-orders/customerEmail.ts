// Pure builder for the customer's order-confirmation e-mail (no imports, so
// vitest can test it). Used by notify-new-orders/index.ts.
// ── Customer confirmation (owner 2026-12-17: „ბევრი რეკავს, დასტური არ მომსვლიაო") ──
// After the shop e-mail for a checkout succeeds, the customer gets a short
// confirmation at the e-mail they typed at checkout. It rides on the same
// claim (staff_notified_at), so it is sent at most once per checkout and
// never for an old backlog. A failed customer send is only logged — it never
// releases the claim (that would mail the shop twice).

export interface ConfirmRow {
  id: string;
  cart_id: string | null;
  first_name: string | null;
  email: string | null;
  product: string | null;
  sub_product: string | null;
  color: string | null;
  size: string | null;
  total_price: number | null;
  delivery_type: string | null;
  delivery_address: string | null;
}

function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;");
}

const DELIVERY_KA: Record<string, string> = {
  pickup: "ადგილზე გატანა",
  courier_tbilisi: "კურიერი — თბილისი",
  courier_region: "კურიერი — რეგიონი",
  courier_express: "ექსპრეს კურიერი",
};

const SHOP_PHONE = "599 05 08 07";
const SHOP_ADDRESS = "ა. წერეთლის #2, დინამოს სტადიონი, მე-10 კარი";
const SHOP_HOURS = "ორშ–პარ 11:00–19:00, შაბ 11:00–18:00";
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

export function customerEmailAddress(rows: ConfirmRow[]): string | null {
  const e = String(rows[0]?.email ?? "").trim();
  return EMAIL_RE.test(e) ? e : null;
}

/** Same short number the confirmation page shows (#ABCD1234). */
export function orderNumber(rows: ConfirmRow[]): string {
  const head = rows[0];
  return String(head.cart_id ?? head.id).slice(0, 8).toUpperCase();
}

export function buildCustomerEmail(rows: ConfirmRow[]): { subject: string; html: string } {
  const head = rows[0];
  const no = orderNumber(rows);
  const first = (head.first_name ?? "").trim();
  const total = rows.reduce((s, r) => s + (Number(r.total_price) || 0), 0);
  const items = rows
    .map((r) =>
      `<li>${esc(r.product)}${r.sub_product && r.sub_product !== r.product ? ` · ${esc(r.sub_product)}` : ""}${r.color ? ` · ${esc(r.color)}` : ""}${r.size ? ` · ${esc(r.size)}` : ""}</li>`)
    .join("");
  const pickup = head.delivery_type === "pickup";
  const delivery = pickup
    ? `ადგილზე გატანა — ${esc(SHOP_ADDRESS)} (${esc(SHOP_HOURS)})`
    : esc(DELIVERY_KA[head.delivery_type ?? ""] ?? "კურიერი") + (head.delivery_address ? ` — ${esc(head.delivery_address)}` : "");
  const html = `
<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:560px;">
<h2 style="margin:0 0 12px;">შეკვეთა მიღებულია ✅</h2>
<p>${first ? `${esc(first)}, გ` : "გ"}მადლობთ! თქვენი შეკვეთა და გადახდა მიღებულია.</p>
<p><b>შეკვეთის ნომერი:</b> #${esc(no)}<br><b>თანხა:</b> ${total} ₾</p>
<p><b>ნივთები:</b></p><ul style="margin-top:0;">${items}</ul>
<p><b>მიწოდება:</b> ${delivery}</p>
<p><b>დამზადების ვადა:</b> 1–3 სამუშაო დღე. ${pickup ? "როცა მზად იქნება, დაგიკავშირდებით." : "გაგზავნამდე კურიერი დაგიკავშირდებათ."}</p>
<p>კითხვა თუ გაქვთ, დაგვირეკეთ: ${esc(SHOP_PHONE)} ან მოგვწერეთ Facebook-ზე / Instagram-ზე. შეკვეთის ნომერი თან იქონიეთ.</p>
<p style="color:#666;font-size:13px;">maika.ge · ${esc(SHOP_HOURS)}</p>
</div>`.trim();
  return { subject: `შეკვეთა მიღებულია — maika.ge #${no}`, html };
}

