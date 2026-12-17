import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import {
  buildCustomerEmail,
  customerEmailAddress,
  orderNumber,
  type ConfirmRow,
} from "../../supabase/functions/notify-new-orders/customerEmail";

const row = (over: Partial<ConfirmRow> = {}): ConfirmRow => ({
  id: "806ee718-aaaa-bbbb-cccc-000000000001",
  cart_id: null,
  first_name: "ნინო",
  email: "nino@example.com",
  product: "Hoodie",
  sub_product: "Premium Washed",
  color: "ყავისფერი",
  size: "M",
  total_price: 96,
  delivery_type: "pickup",
  delivery_address: null,
  ...over,
});

describe("customer order confirmation e-mail", () => {
  it("uses the same short number as the confirmation page", () => {
    expect(orderNumber([row()])).toBe("806EE718");
    expect(orderNumber([row({ cart_id: "abcdef12-0000" })])).toBe("ABCDEF12");
  });

  it("only mails a plausible address", () => {
    expect(customerEmailAddress([row()])).toBe("nino@example.com");
    expect(customerEmailAddress([row({ email: "" })])).toBeNull();
    expect(customerEmailAddress([row({ email: "not an email" })])).toBeNull();
    expect(customerEmailAddress([row({ email: null })])).toBeNull();
  });

  it("lists every item, sums the total and escapes input", () => {
    const { subject, html } = buildCustomerEmail([
      row({ cart_id: "c1", total_price: 50 }),
      row({ cart_id: "c1", product: "T-Shirt", sub_product: "GILDAN", color: "<b>შავი</b>", total_price: 35 }),
    ]);
    expect(subject).toBe("შეკვეთა მიღებულია — maika.ge #C1");
    expect(html).toContain("85 ₾");
    expect(html).toContain("T-Shirt · GILDAN");
    expect(html).toContain("&lt;b&gt;შავი&lt;/b&gt;");
    expect(html).toContain("1–3 სამუშაო დღე");
    expect(html).not.toContain("ფლისი");
  });

  it("courier orders mention the address and the courier call", () => {
    const { html } = buildCustomerEmail([row({ delivery_type: "courier_tbilisi", delivery_address: "ვაჟა-ფშაველას 10" })]);
    expect(html).toContain("კურიერი — თბილისი — ვაჟა-ფშაველას 10");
    expect(html).toContain("კურიერი დაგიკავშირდებათ");
  });

  it("writes a preview when asked", () => {
    const out = process.env.PREVIEW_OUT;
    if (!out) return;
    const { subject, html } = buildCustomerEmail([row(), row({ product: "T-Shirt", sub_product: "GILDAN", color: "შავი", size: "L", total_price: 35 })]);
    writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>${subject}</title><p style="font:13px Arial;color:#888">თემა: ${subject}</p>${html}`);
  });
});
