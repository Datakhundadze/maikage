import { describe, it, expect } from "vitest";
import { keepPlainPhotos, fixOpeningDay } from "../../supabase/functions/meta-webhook/autoReply";

describe("keepPlainPhotos (2026-12-11)", () => {
  const plan = (path: string, extract: boolean) => ({
    kind: "photo",
    path,
    block: { photo: 1, side: "back", size: "large", ...(extract ? { extract: true, editPrompt: "bigger" } : {}) },
  });
  it("a photo already placed as is loses extract", () => {
    const out = keepPlainPhotos([plan("ig/a.jpg", true)] as never, new Set(["ig/a.jpg"])) as never as { block: unknown }[];
    expect(out[0].block).toEqual({ photo: 1, side: "back", size: "large" });
  });
  it("a new garment photo keeps extract", () => {
    const out = keepPlainPhotos([plan("ig/b.jpg", true)] as never, new Set(["ig/a.jpg"])) as never as { block: unknown }[];
    expect((out[0].block as { extract?: boolean }).extract).toBe(true);
  });
  it("non-photo plans pass through", () => {
    const g = { kind: "generate", block: { text: "x" } };
    expect(keepPlainPhotos([g] as never, new Set(["x"]))[0]).toBe(g);
  });
});

describe("fixOpeningDay (2026-12-11)", () => {
  // off_hours schedule: bot active 19:00–11:00 (shop 11:00–19:00 Mon–Fri, 11–18 Sat).
  const schedule = "off_hours";
  it("Thursday 21:23 Tbilisi: „ორშაბათს 11:00-დან“ → „ხვალ 11:00-დან“", () => {
    const now = new Date("2026-12-10T17:23:00Z");
    const out = fixOpeningDay("ოპერატორი სამუშაო საათებში (ორშაბათს 11:00-დან) მოგწერთ.", schedule, now);
    expect(out).toContain("ხვალ 11:00-დან");
    expect(out).not.toContain("ორშაბათს");
  });
  it("Friday 20:58: „ხვალ, შაბათს 11:00-დან“ → one „ხვალ 11:00-დან“, no „ხვალ, ხვალ“", () => {
    const out = fixOpeningDay("ოპერატორი ხვალ, შაბათს 11:00-დან გიპასუხებთ აქ.", schedule, new Date("2026-12-11T16:58:00Z"));
    expect(out).toBe("ოპერატორი ხვალ 11:00-დან გიპასუხებთ აქ.");
  });
  it("text without a day + time is unchanged", () => {
    const t = "ოპერატორი სამუშაო საათებში (ორშ-შაბ 11:00-დან) მოგწერთ.";
    expect(fixOpeningDay(t, schedule, new Date("2026-12-10T17:23:00Z"))).toBe(t);
  });
});
