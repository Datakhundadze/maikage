import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import ServicePage from "@/pages/ServicePage";
import EnPage from "@/pages/EnPage";

// EnPage switches the app language through useAppState; no provider in tests.
vi.mock("@/hooks/useAppState", () => ({ useAppState: () => ({ lang: "en", toggleLang: () => {} }) }));

// /korporatiuli-sachukrebi renders CorporateWorkGallery, which reads
// portfolio_items — no network in tests (an empty result hides the gallery).
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: async () => ({ data: [], error: null }) }) }),
    storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: p } }) }) },
  },
}));
import {
  BACK_PRINT_EXTRAS,
  BASKETBALL_KITS_GALLERY,
  CORPORATE_GIFTS_GALLERY,
  DTF_WORK_GALLERY,
  FOOTBALL_KITS_GALLERY,
  ORDERABLE_PRODUCTS,
  MUG_ORDERABLE,
  NY_GIFT_PRODUCTS,
  ONE_PIECE_PRODUCTS,
  PRICES_ANCHOR,
  PRICE_TABLE,
  PRICE_TABLE_ROWS,
  PRINTING_PAGE,
  SERVICE_CONTACT,
  SERVICE_PAGE_LIST,
  SERVICE_PAGES,
  SPORT_KITS_PAGE,
  serviceGalleryImages,
  serviceSchemas,
  type ServicePageCopy,
} from "@/lib/serviceCopy";
import {
  ALL_SERVICE_LINKS,
  MORE_SERVICE_LINKS,
  PRINT_SERVICES_MAX,
  SERVICE_LINKS,
  SERVICE_PAGE_LINKS,
  SERVICE_PAGE_NAMES,
  SERVICE_PAGE_SLUGS,
  printServiceLinksFor,
} from "@/lib/serviceRouteSlugs";
import { CORPORATE_COPY, CORPORATE_H1, CORPORATE_SEO } from "@/lib/corporateCopy";
import { CATALOG_SEO, HOME_SEO } from "@/lib/pageSeo";
import { DESIGN_TITLE_MAX, designFallbackDescription, designSeoTitle, isPlaceholderDesignName } from "@/lib/designSeo";
import { buildDesignMetaDescription } from "@/lib/designMetaDescription";
import { LANDING_SEO_OVERRIDES_KA, landingSeo } from "@/lib/landingSeo";
import { FAQ_DELIVERY_PRICES, FAQ_GROUPS, FAQ_MUG_ORDERABLE, FAQ_PAGE, faqPageSchema } from "@/lib/faqContent";
import { LANDING_COPY } from "@/lib/landingCopy";
import { fromPrice } from "@/lib/landingPrice";
import { PRICES, calculatePrice, getBackPrintExtras } from "@/lib/pricing";
import { EN_CORPORATE_GIFTS_GALLERY, EN_DTF_WORK_GALLERY, EN_PAGES, EN_PATH_FOR_KA, enSchemas } from "@/lib/enPages";
import { EN_SERVICE_MENU } from "@/lib/enRoutePaths";
import { LEAD_TIME_KA } from "@/lib/leadTime";
import { productTypeKa } from "@/lib/i18n";
import { FRONT_ONLY_PRODUCTS, HIDDEN_PRODUCTS, PRODUCTS, SUB_PRODUCTS, TEMP_UNAVAILABLE_PRODUCTS } from "@/lib/catalog";
import { BLOG_INDEX_INTRO, BLOG_INDEX_SEO } from "@/lib/blogSeo";
import { BRAND_SLUGS, LANDING_PRODUCT_SLUGS, resolveBrandSlug, resolveProductSlug } from "@/lib/productSlugs";
import {
  CONTACT,
  PORTFOLIO,
  landingRoutes,
  containsPrice,
  corporatePage,
  faqPageHtml,
  mergeSitemapEntries,
  printServicesHtml,
  serviceSitemapEntries,
  servicePageHtml,
  sitemapLocs,
} from "../../scripts/lib/seo.mjs";

// Service pages (lib/serviceCopy.ts → pages/ServicePage.tsx and the static
// prerender via scripts/lib/seo.mjs servicePageHtml) and the rewritten
// titles of /, /designs, /design/:slug, /t-shirt, /hoodie, /portfolio, /faq.

const ROOT = path.resolve(__dirname, "../..");
const source = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

const ESCAPE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ESCAPE[c]);
const link = (href: string, text: string) => `<a href="${esc(href)}">${esc(text)}</a>`;
const style = { main: "", nav: "", h1: "", h2: "", h3: "", p: "", ul: "", li: "", footer: "" };
const unesc = (s: string) => s.replace(/&(amp|lt|gt|quot|#39);/g, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[n as string]!);

/** Every visible string of a page: intro, sections, FAQ, CTA, link labels (not hrefs). */
function pageTexts(p: ServicePageCopy): string[] {
  return [
    p.seo.title,
    p.seo.description,
    p.name,
    p.h1,
    p.intro,
    ...p.heroLinks.map((l) => l.label),
    ...(p.choices ?? []).flatMap((c) => [c.label, c.text]),
    ...p.sections.flatMap((s) => [
      s.h2,
      s.body ?? "",
      s.note ?? "",
      ...(s.table ? [...s.table.head, ...s.table.rows.flat()] : []),
      ...(s.bullets ?? []).flatMap((b) => [b.term, b.text]),
      ...(s.steps ?? []),
      ...(s.links ?? []).map((l) => l.label),
    ]),
    p.faqHeading,
    ...p.faq.flatMap((f) => [f.q, f.a]),
    p.cta.h2,
    p.cta.body,
    ...p.cta.links.map((l) => l.label),
  ].filter(Boolean);
}

const COPY_FILES = ["src/lib/serviceCopy.ts", "src/lib/serviceRouteSlugs.ts", "src/lib/pageSeo.ts", "src/lib/designSeo.ts"];

// Latin words the copy may contain: technical terms, file formats, the
// brand's own domain and the partner/social names. Anything else Latin in a
// Georgian text is most likely transliterated Georgian.
const LATIN_ALLOWED = new Set([
  "DTF", "FLEX", "AI", "A3", "A4", "D" /* 3D */, "PNG", "maika", "Maika", "ge", "Nike", "oversize", "WhatsApp", "Facebook",
  // phone-case models (owner's list for /korporatiuli-sachukrebi)
  "iPhone", "Xiaomi", "Samsung",
  // catalog brand names (SUB_PRODUCTS) in the /maisurebze-bechdva price table
  "GILDAN", "KIDS", "HUMMER", "TH", "Sol", "s" /* Sol's */, "Khundadze", "GIORDANO", "NIKE", "JEL",
]);
const FORBIDDEN_BRANDS = /adidas|under\s*armou?r|chanel|armani/i;

const app = { LANDING_PRODUCT_SLUGS, BRAND_SLUGS, resolveProductSlug, resolveBrandSlug };
const KNOWN_PATHS = new Set([
  "/",
  "/corporate",
  "/faq",
  "/contact",
  "/portfolio",
  "/designs",
  ...landingRoutes(app).map((r) => r.path),
  ...SERVICE_PAGE_LIST.map((p) => p.path),
  // Design pages and blog articles that exist (listed in the committed sitemap).
  ...sitemapLocs(source("public/sitemap.xml"))
    .filter((l) => l.startsWith("https://maika.ge/design/") || l.startsWith("https://maika.ge/blog/"))
    .map((l) => l.slice("https://maika.ge".length)),
]);

/** An internal link's target: the path is a known route; a #fragment is a section id on that service page. */
function isKnownTarget(href: string): boolean {
  const [pathPart, fragment] = href.split("#");
  if (!KNOWN_PATHS.has(pathPart)) return false;
  if (fragment === undefined) return true;
  const target = SERVICE_PAGE_LIST.find((p) => p.path === pathPart);
  return !!target && target.sections.some((s) => s.id === fragment);
}

describe("service pages — data", () => {
  it("SERVICE_PAGE_SLUGS, SERVICE_PAGES and the names agree", () => {
    expect(Object.keys(SERVICE_PAGES)).toEqual([...SERVICE_PAGE_SLUGS]);
    expect(SERVICE_PAGE_LIST.map((p) => p.slug)).toEqual([...SERVICE_PAGE_SLUGS]);
    for (const p of SERVICE_PAGE_LIST) {
      expect(p.path).toBe(`/${p.slug}`);
      expect(p.name).toBe(SERVICE_PAGE_NAMES[p.slug]);
    }
    expect(SERVICE_PAGE_LINKS.map((l) => l.href)).toEqual(SERVICE_PAGE_LIST.map((p) => p.path));
    // The four service links, exact-match anchors (home, header, /faq, design + landing pages).
    expect(SERVICE_LINKS.map((l) => [l.href, l.label])).toEqual([
      ["/maisurebze-bechdva", "მაისურებზე ბეჭდვა"],
      ["/hoodie", "ჰუდებზე ბეჭდვა"],
      ["/corporate", "მაისურების ბრენდირება კომპანიის ლოგოთი"],
      ["/sportuli-formebi", "სპორტული ფორმები გვარით და ნომრით"],
    ]);
    // The phase-2 pages: one link each, the page's name as exact-match anchor.
    expect(MORE_SERVICE_LINKS.map((l) => l.href)).toEqual(SERVICE_PAGE_LIST.slice(2).map((p) => p.path));
    for (const l of MORE_SERVICE_LINKS) expect(l.label).toBe(SERVICE_PAGE_NAMES[l.href.slice(1) as keyof typeof SERVICE_PAGE_NAMES]);
    expect(ALL_SERVICE_LINKS).toEqual([...SERVICE_LINKS, ...MORE_SERVICE_LINKS]);
    expect(new Set(ALL_SERVICE_LINKS.map((l) => l.href)).size).toBe(ALL_SERVICE_LINKS.length);
    for (const l of ALL_SERVICE_LINKS) {
      expect(l.description.length).toBeGreaterThan(20);
      expect(l.description).not.toContain("₾");
    }
  });

  it("App.tsx registers every slug, lazily, before the 404 route", () => {
    const appSrc = source("src/App.tsx");
    expect(appSrc).toContain('import { SERVICE_PAGE_SLUGS } from "@/lib/serviceRouteSlugs"');
    expect(appSrc).toContain('const ServicePage = lazyWithRetry(() => import("./pages/ServicePage"));');
    expect(appSrc).toContain("<Route key={slug} path={`/${slug}`} element={<ServicePage slug={slug} />} />");
    expect(appSrc.indexOf("SERVICE_PAGE_SLUGS.map")).toBeLessThan(appSrc.indexOf('<Route path="*"'));
  });

  it("slugs: Latin, no clash with a product landing route", () => {
    const landing = new Set(LANDING_PRODUCT_SLUGS);
    for (const slug of SERVICE_PAGE_SLUGS) {
      expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(landing.has(slug)).toBe(false);
    }
  });

  it("H1s and title / description lengths", () => {
    expect(PRINTING_PAGE.h1).toBe("მაისურებზე ბეჭდვა თბილისში");
    expect(SPORT_KITS_PAGE.h1).toBe("სპორტული ფორმები გვარით და ნომრით");
    for (const p of SERVICE_PAGE_LIST) {
      expect(p.seo.title.length, p.seo.title).toBeLessThanOrEqual(60);
      expect(p.seo.description.length, p.seo.description).toBeLessThanOrEqual(155);
      expect(p.seo.title.endsWith(" | maika.ge")).toBe(true);
    }
    // keyword first
    expect(PRINTING_PAGE.seo.title.startsWith("მაისურებზე ბეჭდვა")).toBe(true);
    expect(SPORT_KITS_PAGE.seo.title.startsWith("სპორტული ფორმები")).toBe(true);
    // The title's day range is LEAD_TIME_KA's.
    expect(PRINTING_PAGE.seo.title).toContain(LEAD_TIME_KA.split(" ")[0]);
  });

  it("FAQ sizes: 5–8 on printing (two price questions), 5–6 on team kits", () => {
    expect(PRINTING_PAGE.faq.length).toBeGreaterThanOrEqual(5);
    expect(PRINTING_PAGE.faq.length).toBeLessThanOrEqual(8);
    expect(SPORT_KITS_PAGE.faq.length).toBeGreaterThanOrEqual(5);
    expect(SPORT_KITS_PAGE.faq.length).toBeLessThanOrEqual(6);
  });

  it("printing copy is 500–700 words, plus up to 120 for the price table's cells", () => {
    const words = pageTexts(PRINTING_PAGE).slice(4).join(" ").split(/\s+/).filter(Boolean).length;
    const tableWords = PRICE_TABLE.rows.flat().concat(PRICE_TABLE.head).join(" ").split(/\s+/).filter(Boolean).length;
    expect(tableWords).toBeLessThanOrEqual(120);
    expect(words - tableWords).toBeGreaterThanOrEqual(500);
    expect(words - tableWords).toBeLessThanOrEqual(700);
  });

  it("every internal link is a route the app serves", () => {
    for (const p of SERVICE_PAGE_LIST) {
      const links = [...p.heroLinks, ...(p.choices ?? []), ...p.sections.flatMap((s) => s.links ?? []), ...p.cta.links];
      for (const l of links) {
        if (l.href.startsWith("/")) expect(isKnownTarget(l.href), `${p.path} → ${l.href}`).toBe(true);
        else expect(l.href).toMatch(/^(tel:\+\d+|https:\/\/)/);
      }
    }
    for (const l of ALL_SERVICE_LINKS) expect(KNOWN_PATHS.has(l.href)).toBe(true);
  });

  it("contact links are the /contact page's", () => {
    expect(CONTACT.phones.map((p) => p.tel)).toContain(SERVICE_CONTACT.phone.tel);
    expect(CONTACT.phones.map((p) => p.display)).toContain(SERVICE_CONTACT.phone.display);
    expect(CONTACT.socials.map((s) => s.url)).toContain(SERVICE_CONTACT.whatsapp);
    expect(CONTACT.socials.map((s) => s.url)).toContain(SERVICE_CONTACT.facebook);
  });
});

describe("service pages — prices come from pricing.ts only", () => {
  it("no digit typed next to ₾ in the copy modules", () => {
    for (const f of COPY_FILES) {
      const src = source(f);
      expect(src, f).not.toMatch(/\d\s*₾|₾\s*\d/);
      expect(src, f).not.toMatch(/\d\s*(?:ლარ|GEL\b)/);
    }
  });

  it("the printing price table is fromPrice per catalog product + brand (the configurator's number)", () => {
    const section = PRINTING_PAGE.sections.find((s) => s.h2 === "ფასები")!;
    expect(section.table).toBe(PRICE_TABLE);
    expect(PRICE_TABLE.head).toEqual(["მოდელი", "ფასი ბეჭდვით"]);
    // Every orderable row priced (none dropped while pricing.ts has them all).
    expect(PRICE_TABLE.rows).toEqual(
      PRICE_TABLE_ROWS.map(([label, product, brand]) => [label, `${fromPrice(product, brand)} ₾`]),
    );
    // fromPrice = the front-only tier calculatePrice charges.
    for (const [, product, brand] of PRICE_TABLE_ROWS) {
      expect(fromPrice(product, brand)).toBe(PRICES[brand ?? product].frontOnly);
    }
    // The main garments are all there.
    for (const label of ["მაისური GILDAN", "ჰუდი GILDAN", "ჰუდი JEL", "მოხარშული ქსოვილის ჰუდი", "ბომბერი GILDAN", "ტელეფონის ქეისი"]) {
      expect(PRICE_TABLE.rows.map((r) => r[0])).toContain(label);
    }
    // Back-print surcharges: the size picker's numbers, one pair for every row with a back.
    expect(BACK_PRINT_EXTRAS).toEqual(getBackPrintExtras("T-Shirt", "GILDAN"));
    for (const [, product, brand] of PRICE_TABLE_ROWS) {
      const e = getBackPrintExtras(product, brand ?? product);
      if (e) expect(e).toEqual(BACK_PRINT_EXTRAS);
    }
    expect(section.bullets).toEqual([
      { term: "ზურგზე პატარა წარწერა ან ლოგო", text: `+${BACK_PRINT_EXTRAS!.small} ₾ ერთ ცალზე` },
      { term: "ზურგზე დიდი პრინტი", text: `+${BACK_PRINT_EXTRAS!.big} ₾ ერთ ცალზე` },
    ]);
  });

  it("the price table never shows a product the constructor hides or pauses", () => {
    expect(ORDERABLE_PRODUCTS).toEqual(
      PRODUCTS.map((p) => p.type).filter((t) => !HIDDEN_PRODUCTS.has(t) && !TEMP_UNAVAILABLE_PRODUCTS.has(t)),
    );
    for (const [label, product, brand] of PRICE_TABLE_ROWS) {
      expect(HIDDEN_PRODUCTS.has(product), label).toBe(false);
      expect(TEMP_UNAVAILABLE_PRODUCTS.has(product), label).toBe(false);
      if (brand !== null) expect(SUB_PRODUCTS[product], label).toContain(brand);
      else expect(SUB_PRODUCTS[product] ?? [], label).toHaveLength(0);
    }
    // Paused / hidden today (catalog.ts): mug and the sport set.
    const labels = PRICE_TABLE.rows.map((r) => r[0]);
    for (const t of [...HIDDEN_PRODUCTS, ...TEMP_UNAVAILABLE_PRODUCTS]) {
      expect(PRICE_TABLE_ROWS.some((r) => r[1] === t), t).toBe(false);
    }
    expect(labels).not.toContain("ჭიქა");
    // The two-sided answer names only orderable front-only products.
    const twoSided = PRINTING_PAGE.faq.find((f) => f.q === "რა ღირს ორმხრივი ბეჭდვა?")!.a;
    // While the mug is paused (catalog.ts TEMP_UNAVAILABLE_PRODUCTS) it is not named; back in December it is.
    const mugOn = ORDERABLE_PRODUCTS.includes("Mug") && FRONT_ONLY_PRODUCTS.has("Mug");
    if (mugOn) expect(twoSided).toContain("ჭიქაზე");
    else {
      expect(twoSided).not.toContain("ჭიქა");
      expect(twoSided).toContain("კეპზე, წინსაფარზე და ქეისზე ერთი მხარე იბეჭდება.");
    }
  });

  it("every orderable product and brand of the constructor is in the price table", () => {
    const listed = new Set(PRICE_TABLE_ROWS.map(([, product, brand]) => `${product}|${brand ?? ""}`));
    for (const product of ORDERABLE_PRODUCTS) {
      const brands = SUB_PRODUCTS[product] ?? [];
      if (brands.length === 0) expect(listed.has(`${product}|`), product).toBe(true);
      for (const b of brands) expect(listed.has(`${product}|${b}`), `${product} / ${b}`).toBe(true);
    }
    expect(PRICE_TABLE.rows).toHaveLength(PRICE_TABLE_ROWS.length);
    // Every row has its Georgian name (no "{product} {brand}" fallback today).
    const labels = PRICE_TABLE.rows.map((r) => r[0]);
    for (const l of ["მაისური NIKE", "პოლო მაისური", "საბავშვო მაისური GILDAN KIDS", "საბავშვო ჰუდი GILDAN KIDS", "ელვიანი ჰუდი JEL", "ელვიანი მოხარშული ქსოვილის ჰუდი", "ტელეფონის ქეისი"]) {
      expect(labels).toContain(l);
    }
    // 11 T-shirt + 7 hoodie brands + tote, cap, apron, phone case (mug paused).
    expect(PRICE_TABLE.rows).toHaveLength(
      ORDERABLE_PRODUCTS.reduce((n, p) => n + Math.max(1, (SUB_PRODUCTS[p] ?? []).length), 0),
    );
  });

  it("every ₾ amount on the printing page is a pricing.ts or courier number", () => {
    const allowed = new Set<number>([
      ...PRICE_TABLE_ROWS.map(([, product, brand]) => fromPrice(product, brand)),
      ...(["T-Shirt", "Hoodie"] as const).map((p) => fromPrice(p, null)),
      BACK_PRINT_EXTRAS!.small,
      BACK_PRINT_EXTRAS!.big,
      calculatePrice("T-Shirt", "GILDAN", true, true, false, "small").total,
      calculatePrice("T-Shirt", "GILDAN", true, true, false, "big").total,
      FAQ_DELIVERY_PRICES.courier_tbilisi,
      FAQ_DELIVERY_PRICES.courier_outside,
    ]);
    const text = pageTexts(PRINTING_PAGE).join("\n");
    const amounts = [...text.matchAll(/(\d+)\s*₾/g)].map((m) => Number(m[1]));
    expect(amounts.length).toBeGreaterThan(0);
    for (const a of amounts) expect(allowed.has(a), String(a)).toBe(true);
    expect(text).toContain(`მაისური ბეჭდვით ${fromPrice("T-Shirt", null)} ₾-დან`);
    expect(text).toContain(`თბილისში — ${FAQ_DELIVERY_PRICES.courier_tbilisi} ₾`);
    expect(text).not.toContain("undefined");
    expect(text).not.toContain("NaN");
    // The two price questions agree with the table.
    const priceQ = PRINTING_PAGE.faq.find((f) => f.q === "რა ღირს მაისურზე ბეჭდვა?")!;
    expect(priceQ.a).toContain(`+${BACK_PRINT_EXTRAS!.small} ₾`);
    expect(priceQ.a).toContain(`+${BACK_PRINT_EXTRAS!.big} ₾`);
    const twoSided = PRINTING_PAGE.faq.find((f) => f.q === "რა ღირს ორმხრივი ბეჭდვა?")!;
    expect(twoSided.a).toContain(`${calculatePrice("T-Shirt", "GILDAN", true, true, false, "small").total} ₾`);
    expect(twoSided.a).toContain(`${calculatePrice("T-Shirt", "GILDAN", true, true, false, "big").total} ₾`);
    // SEO: the page states it carries prices.
    expect(PRINTING_PAGE.seo.title).toContain("ფასები");
    expect(PRINTING_PAGE.seo.description).toContain("ფასები");
  });

  it("team kits carry no price at all — the owner's sentence instead", () => {
    const text = pageTexts(SPORT_KITS_PAGE).join("\n");
    expect(text).not.toContain("₾");
    expect(text).toContain("ფასი დამოკიდებულია დიზაინსა და რაოდენობაზე — მოგვწერეთ");
    expect(text).toContain("10–12 კომპლექტიდან");
  });
});

describe("service pages — language and brands", () => {
  const texts = [
    ...SERVICE_PAGE_LIST.flatMap(pageTexts),
    ...SERVICE_LINKS.flatMap((l) => [l.label, l.description]),
    HOME_SEO.title,
    HOME_SEO.description,
    CATALOG_SEO.title,
    CATALOG_SEO.description,
    FAQ_PAGE.title,
    FAQ_PAGE.description,
    PORTFOLIO.title,
    PORTFOLIO.description,
    ...Object.values(LANDING_SEO_OVERRIDES_KA).flatMap((o) => [o!.title, o!.description]),
    designSeoTitle("ლატე", "წყვილები"),
    designFallbackDescription("ლატე", "წყვილები", null),
  ];

  it("no transliterated Georgian: every Latin word is an allowed term", () => {
    for (const t of texts) {
      for (const w of t.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []) {
        expect(LATIN_ALLOWED.has(w), `"${w}" in: ${t}`).toBe(true);
      }
    }
  });

  it("no Russian (Cyrillic) anywhere in the copy", () => {
    for (const t of texts) expect(t).not.toMatch(/[Ѐ-ӿ]/);
  });

  it("no forbidden brand names; no club / national-team names", () => {
    for (const f of COPY_FILES) expect(source(f), f).not.toMatch(FORBIDDEN_BRANDS);
    for (const t of texts) {
      expect(t).not.toMatch(FORBIDDEN_BRANDS);
      expect(t).not.toMatch(/PSG|Barça|Barca|Real Madrid|Barcelona|ბარსა|რეალი(?!სტ)/i);
    }
  });

  it("partners named: Dinamo and Nike only", () => {
    const text = pageTexts(PRINTING_PAGE).join("\n");
    expect(text).toContain("დინამო თბილისის ოფიციალური პარტნიორი");
    expect(text).toContain("Nike-ის ოფიციალურ წარმომადგენლობასთან");
    expect(text).toContain("ცნობილი ბრენდების ადგილობრივ წარმომადგენლობებთან");
  });
});

describe("service pages — static HTML and JSON-LD", () => {
  for (const p of SERVICE_PAGE_LIST) {
    it(`${p.path}: h1, every section, every Q&A and the CTA in the static #root`, () => {
      const html = servicePageHtml(p, { esc, link, style });
      const text = unesc(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
      expect(html).toContain(`<h1 style="">${esc(p.h1)}</h1>`);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      for (const s of p.sections) {
        expect(html).toContain(`<h2 style="">${esc(s.h2)}</h2>`);
        if (s.body) expect(text).toContain(s.body);
        for (const b of s.bullets ?? []) expect(html).toContain(`<strong>${esc(b.term)}</strong> — ${esc(b.text)}`);
        for (const row of s.table?.rows ?? []) expect(html).toContain(`<tr>${row.map((c) => `<td style="">${esc(c)}</td>`).join("")}</tr>`);
        for (const h of s.table?.head ?? []) expect(html).toContain(`<th scope="col" style="">${esc(h)}</th>`);
        for (const step of s.steps ?? []) expect(text).toContain(step);
        for (const l of s.links ?? []) expect(html).toContain(link(l.href, l.label));
      }
      for (const f of p.faq) {
        expect(html).toContain(`<h3 style="">${esc(f.q)}</h3>\n<p style="">${esc(f.a)}</p>`);
      }
      expect(text).toContain(p.intro);
      expect(text).toContain(p.cta.body);
      // Vests / raincoats: real raincoat photos from the showroom (2026-11-02).
      if (p.slug === "zhiletebi-da-satsvimrebi") expect((p.images ?? []).length).toBeGreaterThan(0);
      else expect(p.images?.length).toBeGreaterThanOrEqual(1);
      for (const img of p.images ?? []) {
        expect(img.src).toMatch(/^\/(showroom|products|services)\/.+\.webp$/);
        expect(html).toContain(`src="${img.src}" alt="${esc(img.alt)}" width="${img.width}" height="${img.height}" loading="lazy"`);
      }
    });

    it(`${p.path}: Service + FAQPage + BreadcrumbList`, () => {
      type Node = { "@type": string; name: string; url: string; provider: { "@type": string; name: string }; areaServed: unknown };
      type Faq = { "@type": string; mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
      type Crumbs = { "@type": string; itemListElement: { name: string }[] };
      const [service, faq, crumbs] = serviceSchemas(p) as [Node, Faq, Crumbs];
      expect(service["@type"]).toBe("Service");
      expect(service.name).toBe(p.h1);
      expect(service.url).toBe(`https://maika.ge${p.path}`);
      expect(service.provider["@type"]).toBe("LocalBusiness");
      expect(service.provider.name).toBe("Maika.ge");
      expect(service.areaServed).toEqual([
        { "@type": "Country", name: "Georgia" },
        { "@type": "City", name: "Tbilisi" },
      ]);
      expect(faq["@type"]).toBe("FAQPage");
      expect(faq.mainEntity.map((q) => q.name)).toEqual(p.faq.map((f) => f.q));
      expect(faq.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(p.faq.map((f) => f.a));
      expect(crumbs["@type"]).toBe("BreadcrumbList");
      expect(crumbs.itemListElement.map((i) => i.name)).toEqual(["მთავარი", p.name]);
    });
  }

  it("prerender.mjs writes them with the shared builders and the same title", () => {
    const pre = source("scripts/prerender.mjs");
    expect(pre).toContain("for (const sp of app.SERVICE_PAGE_LIST ?? [])");
    expect(pre).toContain("title: sp.seo.title,");
    expect(pre).toContain("description: sp.seo.description,");
    expect(pre).toContain("jsonLd: app.serviceSchemas(sp),");
    expect(pre).toContain("rootHtml: servicePageHtml(\n          sp,\n          { esc, link, style: STYLE },\n          servicesBlock(app, sp.path),");
    expect(source("scripts/lib/appModules.mjs")).toContain('serviceCopy: "/src/lib/serviceCopy.ts"');
  });

  it("the committed sitemap gains every service page", () => {
    const entries = serviceSitemapEntries(SERVICE_PAGE_LIST);
    const locs = sitemapLocs(mergeSitemapEntries(source("public/sitemap.xml"), entries).xml);
    for (const p of SERVICE_PAGE_LIST) expect(locs).toContain(`https://maika.ge${p.path}`);
    expect(new Set(locs).size).toBe(locs.length);
    expect(source("scripts/generate-sitemap.mjs")).toContain("serviceSitemapEntries(app.SERVICE_PAGE_LIST ?? [])");
  });
});

describe("ServicePage (live)", () => {
  for (const p of SERVICE_PAGE_LIST) {
    it(`${p.path}: renders the h1, sections, FAQ and sets the same <title>`, async () => {
      render(
        <HelmetProvider>
          <MemoryRouter initialEntries={[p.path]}>
            <ServicePage slug={p.slug} />
          </MemoryRouter>
        </HelmetProvider>,
      );
      expect(screen.getByRole("heading", { level: 1, name: p.h1 })).toBeInTheDocument();
      for (const s of p.sections) expect(screen.getByRole("heading", { level: 2, name: s.h2 })).toBeInTheDocument();
      for (const s of p.sections) {
        if (!s.table) continue;
        for (const h of s.table.head) expect(screen.getByRole("columnheader", { name: h })).toBeInTheDocument();
        expect(screen.getAllByRole("row")).toHaveLength(p.sections.reduce((n, x) => n + (x.table ? x.table.rows.length + 1 : 0), 0));
      }
      for (const f of p.faq) {
        expect(screen.getByRole("heading", { level: 3, name: f.q })).toBeInTheDocument();
        expect(screen.getByText(f.a)).toBeInTheDocument();
      }
      await waitFor(() => expect(document.title).toBe(p.seo.title));
    });
  }
});

describe("rewritten titles — Helmet and static agree, ≤60 chars", () => {
  it("lengths", () => {
    const titles = [
      HOME_SEO.title,
      CATALOG_SEO.title,
      FAQ_PAGE.title,
      PORTFOLIO.title,
      landingSeo("T-Shirt", productTypeKa("T-Shirt"), null).title,
      landingSeo("Hoodie", productTypeKa("Hoodie"), null).title,
    ];
    for (const t of titles) expect(t.length, t).toBeLessThanOrEqual(60);
    for (const d of [HOME_SEO.description, CATALOG_SEO.description, FAQ_PAGE.description, PORTFOLIO.description]) {
      expect(d.length, d).toBeLessThanOrEqual(155);
    }
  });

  it("keywords the Search Console data asked for", () => {
    expect(landingSeo("T-Shirt", productTypeKa("T-Shirt"), null).title.startsWith("მაისური")).toBe(true);
    expect(landingSeo("T-Shirt", productTypeKa("T-Shirt"), null).title).toContain("მაისურების დამზადება და ბეჭდვა");
    expect(landingSeo("Hoodie", productTypeKa("Hoodie"), null).title.startsWith("ჰუდი")).toBe(true);
    // The phrase belongs to /maisurebi-kartuli-tsartserebit (16.11: /designs had
    // 4 impressions for it in 90 days, the dedicated page position 1.7).
    expect(CATALOG_SEO.title).not.toContain("მაისურები ქართული წარწერით");
    expect(CATALOG_SEO.title).toContain("მზა დიზაინები");
    expect(CATALOG_SEO.description).toContain("ქართული მაისურები");
    expect(FAQ_PAGE.title).toContain("მაისურების ბეჭდვა — ხშირი კითხვები");
    expect(PORTFOLIO.description).toContain("ჩვენი ნამუშევრები");
    expect(HOME_SEO.title.startsWith("Maika.ge")).toBe(true);
    // No cannibalisation: the exact phrase belongs to /maisurebze-bechdva.
    expect(HOME_SEO.title).not.toContain("მაისურებზე ბეჭდვა");
    expect(HOME_SEO.title).toContain("მაისურებზე და ჰუდებზე ბეჭდვა");
    expect(HOME_SEO.title).not.toContain("ტანსაცმელზე");
    expect(`${HOME_SEO.title} ${HOME_SEO.description}`).toMatch(/მაისურებზე ბეჭდვა|მაისურების ბეჭდვა/);
    expect(HOME_SEO.description).toContain("საქართველოს ცნობილი მაისურების ბრენდი");
  });

  it("home: index.html carries LandingPage's exact title and description", () => {
    const html = source("index.html");
    expect(html).toContain(`<title>${HOME_SEO.title}</title>`);
    expect(html).toContain(`<meta name="description" content="${HOME_SEO.description}" />`);
    const page = source("src/pages/LandingPage.tsx");
    expect(page).toContain("title={HOME_SEO.title}");
    expect(page).toContain("description={HOME_SEO.description}");
  });

  it("/designs and /design/:slug: one source for page and prerender", () => {
    const catalog = source("src/pages/CatalogPage.tsx");
    expect(catalog).toContain("title={CATALOG_SEO.title}");
    expect(catalog).toContain("description={CATALOG_SEO.description}");
    const detail = source("src/pages/DesignDetailPage.tsx");
    expect(detail).toContain("title={designSeoTitle(design.title_ka, categoryLabel)}");
    const pre = source("scripts/prerender.mjs");
    expect(pre).toContain("app.CATALOG_SEO.title");
    expect(pre).toContain("app.designSeoTitle(d.title_ka, label)");
    expect(pre).toContain("app.designFallbackDescription(d.title_ka, label, null)");
  });

  it("the services links are on the home page, its footer and /faq", () => {
    const home = source("src/pages/LandingPage.tsx");
    expect(home).toContain("SERVICE_LINKS.map((l) =>");
    expect(home).toContain("SERVICE_PAGE_LINKS.map((l) =>");
    expect(home).toContain('to="/sportuli-formebi"');
    expect(home).not.toContain('setMode("sport")');
    expect(home).toContain('"მაისურებზე და ჰუდებზე ბეჭდვა "');
    expect(home).toContain('"შენი დიზაინით"');
    expect(home).not.toContain('"Create your unique design easily"');
    // Georgian list by default (what crawlers get); the /en pages only when the visitor switched to English.
    expect(source("src/components/AppHeader.tsx")).toContain('(lang === "en" ? EN_SERVICE_MENU : ALL_SERVICE_LINKS).map((l) =>');
    expect(source("src/components/AppHeader.tsx")).toContain('links: lang === "en" ? EN_SERVICE_MENU : ALL_SERVICE_LINKS }}');
    // Home top bar: a <details> "სერვისები" menu with every service page; the
    // other pages also as a compact list under the four cards.
    expect(home).toContain("<details ref={servicesMenuRef}");
    expect(home).toContain('{(lang === "en" ? EN_SERVICE_MENU : ALL_SERVICE_LINKS).map((l) => (');
    expect(home).toContain("{MORE_SERVICE_LINKS.map((l) => (");
    expect(source("src/components/MobileNav.tsx")).toContain("services.links.map((l) =>");
    expect(source("src/pages/DesignDetailPage.tsx")).toContain("<PrintServicesLinks />");
    expect(source("src/pages/ProductLandingPage.tsx")).toContain("<PrintServicesLinks tone=\"sidebar\" excludeHref={canonicalPath} />");
    expect(source("src/pages/FaqPage.tsx")).toContain("ALL_SERVICE_LINKS.map((l) =>");
    expect(source("scripts/prerender.mjs")).toContain("app.SERVICE_LINKS.map((l) =>");
    expect(source("scripts/prerender.mjs")).toContain("app.MORE_SERVICE_LINKS.map((l) =>");
    expect(source("src/pages/ServicePage.tsx")).toContain("<PrintServicesLinks excludeHref={page.path} />");
    expect(source("src/pages/CorporatePage.tsx")).toContain('<PrintServicesLinks excludeHref="/corporate" />');
    expect(source("src/components/PrintServicesLinks.tsx")).toContain("printServiceLinksFor(excludeHref)");
    expect(source("scripts/prerender.mjs")).toContain("servicesBlock(app)");
    expect(source("scripts/prerender.mjs")).toContain("services: servicesBlock(app, r.path)");
  });
});

describe("design titles (lib/designSeo.ts)", () => {
  it("placeholders: file-name style names only", () => {
    for (const n of ["დიზაინი 1 (11)", "1 (3)", "Design 12 (2)", "დიზაინი~10", "დიზაინი | 0.4", "დიზაინი–2.1", "დიზაინი", ""]) {
      expect(isPlaceholderDesignName(n), n).toBe(true);
    }
    for (const n of ["ლატე", "ფოო", "ჩოხა 1", "ანანასი1", "არქტიკ მანქი 1.1", "tired 1.1", "trandy designs #3"]) {
      expect(isPlaceholderDesignName(n), n).toBe(false);
    }
  });

  it("{name} — მაისური ქართული დიზაინით | maika.ge, within 60 when possible", () => {
    expect(designSeoTitle("ლატე", "წყვილები")).toBe("ლატე — მაისური ქართული დიზაინით | maika.ge");
    const long = "ძალიან გრძელი სახელი რომელიც ბევრ ადგილს იკავებს";
    expect(designSeoTitle(long, null)).toBe(`${long} — მაისური | maika.ge`);
    for (const n of ["ლატე", "ფოო", "ქართული", "არქტიკ მანქი 1.1"]) {
      expect(designSeoTitle(n, null).length).toBeLessThanOrEqual(DESIGN_TITLE_MAX);
    }
  });

  it("a placeholder never reaches the title or the description", () => {
    expect(designSeoTitle("დიზაინი 1 (11)", "სხვადასხვა")).toBe("მაისური ქართული დიზაინით — სხვადასხვა | maika.ge");
    expect(designSeoTitle("1 (3)", null)).toBe("მაისური ქართული დიზაინით | maika.ge");
    expect(designFallbackDescription("დიზაინი 1 (11)", "სხვადასხვა", 35)).not.toContain("დიზაინი 1");
    expect(
      buildDesignMetaDescription({ title_ka: "დიზაინი 1 (11)", meta_description_ka: null, description_ka: null }, 35, null),
    ).not.toContain("(11)");
  });

  it("description: the design's name, category, lead time; price only on the live page", () => {
    const live = buildDesignMetaDescription({ title_ka: "ლატე", meta_description_ka: null, description_ka: null }, 35, "წყვილები");
    expect(live).toBe(designFallbackDescription("ლატე", "წყვილები", 35));
    expect(live).toContain("„ლატე“");
    expect(live).toContain("„წყვილები“");
    expect(live).toContain(`${LEAD_TIME_KA}ში`);
    expect(live).toContain("ფასი ₾35-დან");
    expect(designFallbackDescription("ლატე", "წყვილები", null)).not.toContain("₾");
    // An admin-written description still wins.
    expect(buildDesignMetaDescription({ title_ka: "x", meta_description_ka: "ჩემი ტექსტი", description_ka: null }, 35, null)).toBe(
      "ჩემი ტექსტი",
    );
  });
});

// ── Phase 2: the eight new service pages ────────────────────────────────────

const PHASE2: Record<string, { phrase: string; extra?: string[] }> = {
  "/fekhburtis-formebi": { phrase: "ფეხბურთის ფორმები", extra: ["ფეხბურთის ფორმების შეკერვა", "გვარი და ნომერი ფორმაზე"] },
  "/kalatburtis-formebi": { phrase: "კალათბურთის ფორმები" },
  "/dtf-bechdva": { phrase: "DTF ბეჭდვა" },
  "/shelkografia": { phrase: "შოლკოგრაფია" },
  "/logos-kargva": { phrase: "ლოგოს ქარგვა", extra: ["ლოგოს ქარგვა პოლოებზე, ჰუდებზე და კეპებზე"] },
  "/chiqaze-bechdva": { phrase: "ჭიქაზე ბეჭდვა" },
  "/korporatiuli-sachukrebi": { phrase: "კორპორატიული საჩუქრები" },
  "/maisurebi-kartuli-tsartserebit": { phrase: "მაისურები ქართული წარწერით" },
};

/** The body copy a reader sees under the H1 (no title / description / H1 / link labels). */
function bodyText(p: ServicePageCopy): string {
  return [
    p.intro,
    ...p.sections.flatMap((s) => [
      s.h2,
      s.body ?? "",
      s.note ?? "",
      ...(s.table ? [...s.table.head, ...s.table.rows.flat()] : []),
      ...(s.bullets ?? []).flatMap((b) => [b.term, b.text]),
      ...(s.steps ?? []),
    ]),
    p.faqHeading,
    ...p.faq.flatMap((f) => [f.q, f.a]),
  ].join(" ");
}

const allLinks = (p: ServicePageCopy) => [...p.heroLinks, ...(p.choices ?? []), ...p.sections.flatMap((s) => s.links ?? []), ...p.cta.links];

describe("phase 2 service pages", () => {
  const pages = SERVICE_PAGE_LIST.filter((p) => p.path in PHASE2);

  it("all eight are registered, in order", () => {
    expect(pages.map((p) => p.path)).toEqual(Object.keys(PHASE2));
  });

  for (const p of pages) {
    const { phrase, extra = [] } = PHASE2[p.path];

    it(`${p.path}: target phrase in title, H1, an H2, and 2–4 times in the body`, () => {
      expect(p.seo.title.startsWith(phrase) || p.seo.title.includes(phrase), p.seo.title).toBe(true);
      expect(p.seo.title.length, p.seo.title).toBeLessThanOrEqual(60);
      expect(p.h1).toContain(phrase);
      expect(p.sections.some((s) => s.h2.includes(phrase))).toBe(true);
      expect(p.seo.description).toContain(phrase.split(" ")[0]);
      const n = bodyText(p).split(phrase).length - 1;
      expect(n, `${phrase} × ${n}`).toBeGreaterThanOrEqual(2);
      expect(n, `${phrase} × ${n}`).toBeLessThanOrEqual(4);
      for (const x of extra) expect(`${p.h1} ${bodyText(p)}`).toContain(x);
    });

    it(`${p.path}: ~450–650 words, 5–7 FAQ, images, no price, owner's wording`, () => {
      const words = pageTexts(p).slice(4).join(" ").split(/\s+/).filter(Boolean).length;
      expect(words).toBeGreaterThanOrEqual(450);
      expect(words).toBeLessThanOrEqual(700);
      expect(p.faq.length).toBeGreaterThanOrEqual(5);
      expect(p.faq.length).toBeLessThanOrEqual(7);
      expect(p.images?.length).toBeGreaterThanOrEqual(1);
      for (const img of p.images ?? []) {
        expect(img.alt).toMatch(/[ა-ჰ]/);
        expect(img.width).toBeGreaterThan(0);
        expect(img.height).toBeGreaterThan(0);
      }
      const text = pageTexts(p).join("\n");
      expect(text).not.toContain("₾");
      expect(text).not.toMatch(/ლარ/);
      expect(containsPrice(text)).toBe(false);
      // No published quantity for corporate / discount thresholds.
      expect(text).not.toMatch(/(?:[02-9]|\d{2,})\s*ცალიდან/);
      // Day counts only as the owner's lead time.
      for (const m of text.matchAll(/[\d–-]+\s*(?:სამუშაო\s*)?დღე/g)) expect(m[0]).toBe(LEAD_TIME_KA);
      // Showroom wording, where a showroom address is given.
      if (text.includes("შოურუმშიც შეიძლება")) expect(text).toContain("დინამო არენა, მე-10 კარი");
    });
  }

  it("kit pages: 10–12 sets, sketch, kids, no stripes / gradients, no club kits", () => {
    for (const path of ["/fekhburtis-formebi", "/kalatburtis-formebi"]) {
      const text = pageTexts(SERVICE_PAGES[path.slice(1) as keyof typeof SERVICE_PAGES]).join("\n");
      expect(text).toContain("10–12 კომპლექტიდან");
      expect(text).toContain("ესკიზი");
      expect(text).toContain("ბავშვებისთვის");
      expect(text).toContain("ზოლიან");
      expect(text).toContain("გრადიენტ");
      expect(text).toContain("ცნობილი კლუბებისა");
    }
  });

  it("corporate gifts: paperwork, procurement, phone-case models", () => {
    const text = pageTexts(SERVICE_PAGES["korporatiuli-sachukrebi"]).join("\n");
    for (const w of ["ინვოისს ყოველთვის ვწერთ", "ხელშეკრულებას", "მიღება-ჩაბარების აქტს", "ზედნადებს", "ანგარიშ-ფაქტურას", "ელექტრონული ხელმოწერით", "სახელმწიფო შესყიდვებში", "ფასების კვლევაში", "iPhone, Xiaomi და Samsung"]) {
      expect(text).toContain(w);
    }
  });

  it("cross-links: sport ↔ football / basketball, printing → DTF / screen / embroidery, corporate → gifts / embroidery, mug → /mug, Georgian → catalog", () => {
    const hrefs = (slug: keyof typeof SERVICE_PAGES) => new Set(allLinks(SERVICE_PAGES[slug]).map((l) => l.href));
    for (const h of ["/fekhburtis-formebi", "/kalatburtis-formebi"]) expect(hrefs("sportuli-formebi").has(h), h).toBe(true);
    for (const s of ["fekhburtis-formebi", "kalatburtis-formebi"] as const) expect(hrefs(s).has("/sportuli-formebi"), s).toBe(true);
    for (const h of ["/dtf-bechdva", "/shelkografia", "/logos-kargva"]) expect(hrefs("maisurebze-bechdva").has(h), h).toBe(true);
    const corp = new Set(CORPORATE_COPY.sections.flatMap((s) => (s.link ? [s.link.href] : [])));
    for (const h of ["/korporatiuli-sachukrebi", "/logos-kargva"]) expect(corp.has(h), h).toBe(true);
    expect(hrefs("chiqaze-bechdva").has("/mug")).toBe(true);
    expect(hrefs("korporatiuli-sachukrebi").has("/corporate")).toBe(true);
    for (const h of ["/designs", "/design/kartuli"]) expect(hrefs("maisurebi-kartuli-tsartserebit").has(h), h).toBe(true);
  });
});

describe("SEO pass 30.11 — prices, DTF, branding", () => {
  const dtf = SERVICE_PAGES["dtf-bechdva"];
  const gifts = SERVICE_PAGES["korporatiuli-sachukrebi"];

  it("owner's wording: no „ტანსაცმელზე“, no „ნარეცხი“, no sublimation — every service page, the links, the blog index", () => {
    for (const t of [BLOG_INDEX_INTRO, BLOG_INDEX_SEO.title, BLOG_INDEX_SEO.description, ...ALL_SERVICE_LINKS.flatMap((l) => [l.label, l.description])]) {
      expect(t).not.toContain("ტანსაცმელზე");
    }
    for (const p of SERVICE_PAGE_LIST) {
      const text = pageTexts(p).join("\n");
      expect(text, p.path).not.toContain("ტანსაცმელზე");
      expect(text, p.path).not.toMatch(/ნარეცხ|სუბლიმ/);
    }
    expect(MORE_SERVICE_LINKS.find((l) => l.href === "/dtf-bechdva")!.description).not.toContain("ტანსაცმელზე");
  });

  it("/dtf-bechdva: Tbilisi in title and H1, fabrics, care, A3, the four-method comparison", () => {
    expect(dtf.seo.title.startsWith("DTF ბეჭდვა თბილისში")).toBe(true);
    expect(dtf.h1).toBe("DTF ბეჭდვა თბილისში");
    const text = pageTexts(dtf).join("\n");
    for (const w of ["ბამბას", "პოლიესტერს", "30 გრადუსზე", "შიგნით გადმოაბრუნე", "A3", "ერთი ცალიდან"]) expect(text).toContain(w);
    const cmp = dtf.sections.find((s) => s.table)!;
    expect(cmp.table!.rows.map((r) => r[0])).toEqual(["DTF", "თერმული ბეჭდვა (FLEX)", "შოლკოგრაფია", "ქარგვა"]);
    expect(cmp.table!.rows.find((r) => r[0] === "შოლკოგრაფია")![1]).toBe("დიდი ტირაჟი");
    expect(cmp.table!.rows.find((r) => r[0] === "ქარგვა")![1]).toBe("დიდი რაოდენობა");
  });

  it("internal links: printing ⇄ DTF ⇄ /corporate", () => {
    const hrefs = (p: ServicePageCopy) => new Set(allLinks(p).map((l) => l.href));
    expect(hrefs(PRINTING_PAGE).has("/dtf-bechdva")).toBe(true);
    expect(hrefs(PRINTING_PAGE).has("/corporate")).toBe(true);
    expect(hrefs(dtf).has("/maisurebze-bechdva")).toBe(true);
    expect(hrefs(dtf).has("/corporate")).toBe(true);
    const corp = new Set(CORPORATE_COPY.sections.flatMap((s) => (s.link ? [s.link.href] : [])));
    expect(corp.has("/maisurebze-bechdva")).toBe(true);
    expect(corp.has("/dtf-bechdva")).toBe(true);
    expect(printServiceLinksFor("/corporate").map((l) => l.href).slice(0, 3)).toContain("/dtf-bechdva");
  });

  it("branding: „ბრენდირება“ in the gifts title and an H2; hoodie / t-shirt gift section", () => {
    expect(gifts.seo.title).toContain("ბრენდირება");
    expect(gifts.sections.some((s) => s.h2.includes("ბრენდირება"))).toBe(true);
    expect(gifts.sections.some((s) => s.h2.startsWith("ჰუდი და მაისური"))).toBe(true);
  });
});

describe("ბეჭდვის სერვისები block — printServiceLinksFor", () => {
  const paths = [undefined, "/design/kartuli", "/t-shirt", "/hoodie", "/corporate", ...SERVICE_PAGE_LIST.map((p) => p.path)];

  it("compact, no self-link, only real service pages", () => {
    const known = new Set(ALL_SERVICE_LINKS.map((l) => l.href));
    for (const path of paths) {
      const links = printServiceLinksFor(path);
      expect(links.length, String(path)).toBeGreaterThanOrEqual(4);
      expect(links.length, String(path)).toBeLessThanOrEqual(PRINT_SERVICES_MAX);
      expect(links.map((l) => l.href)).not.toContain(path);
      for (const l of links) expect(known.has(l.href)).toBe(true);
      expect(new Set(links.map((l) => l.href)).size).toBe(links.length);
    }
  });

  it("the most relevant services per page", () => {
    const hrefs = (p: string) => printServiceLinksFor(p).map((l) => l.href);
    expect(hrefs("/sportuli-formebi").slice(0, 2)).toEqual(["/fekhburtis-formebi", "/kalatburtis-formebi"]);
    expect(hrefs("/maisurebze-bechdva").slice(0, 3)).toEqual(["/dtf-bechdva", "/shelkografia", "/logos-kargva"]);
    expect(hrefs("/corporate").slice(0, 2)).toEqual(["/korporatiuli-sachukrebi", "/logos-kargva"]);
    expect(hrefs("/hoodie")).toContain("/maisurebze-bechdva");
    expect(hrefs("/design/kartuli")).toContain("/maisurebi-kartuli-tsartserebit");
  });

  it("static: service pages and /corporate end with the block", () => {
    for (const p of SERVICE_PAGE_LIST) {
      const block = printServicesHtml({ heading: "ბეჭდვის სერვისები", links: printServiceLinksFor(p.path) }, { esc, link, style }, p.path);
      const html = servicePageHtml(p, { esc, link, style }, block);
      expect(html).toContain(block);
      expect(html.endsWith(`${block}\n</main>`)).toBe(true);
      expect(html).not.toContain(link(p.path, p.name));
    }
    const block = printServicesHtml({ heading: "ბეჭდვის სერვისები", links: printServiceLinksFor("/corporate") }, { esc, link, style }, "/corporate");
    const corp = corporatePage({ CORPORATE_SEO: { title: "", description: "" }, CORPORATE_COPY, CORPORATE_SCHEMAS: [] }, { esc, link, style }, block);
    expect(corp.rootHtml).toContain(link("/korporatiuli-sachukrebi", "კორპორატიული საჩუქრები"));
    expect(corp.rootHtml).toContain(link("/logos-kargva", "ლოგოს ქარგვა"));
  });
});

// ── Phase 3: phone cases, tote bags, vests / raincoats ──────────────────────

const PHASE3: Record<string, { h1: string; stem: string; order: string }> = {
  "/telefonis-qeisebi": { h1: "ტელეფონის ქეისები შენი დიზაინით", stem: "ტელეფონის ქეის", order: "/phone-case" },
  "/natsris-chantebi": { h1: "ნაჭრის ჩანთები ლოგოთი და დიზაინით", stem: "ნაჭრის ჩანთ", order: "/tote-bag" },
  "/zhiletebi-da-satsvimrebi": { h1: "ჟილეტები და საწვიმრები ლოგოთი", stem: "ჟილეტ", order: "/corporate" },
};

describe("phase 3 service pages", () => {
  const pages = SERVICE_PAGE_LIST.filter((p) => p.path in PHASE3);

  it("all three are registered after phase 2, in order, with a menu link each", () => {
    expect(pages.map((p) => p.path)).toEqual(Object.keys(PHASE3));
    expect(SERVICE_PAGE_LIST.slice(10, 13).map((p) => p.path)).toEqual(Object.keys(PHASE3));
    for (const path of Object.keys(PHASE3)) expect(ALL_SERVICE_LINKS.some((l) => l.href === path), path).toBe(true);
  });

  for (const p of pages) {
    const { h1, stem, order } = PHASE3[p.path];

    it(`${p.path}: H1, ~350–500 words, 4–6 FAQ, no price, owner's wording, links`, () => {
      expect(p.h1).toBe(h1);
      expect(p.seo.title.startsWith(h1.split(" ").slice(0, 2).join(" "))).toBe(true);
      expect(bodyText(p).split(stem).length - 1).toBeGreaterThanOrEqual(2);
      const words = pageTexts(p).slice(4).join(" ").split(/\s+/).filter(Boolean).length;
      expect(words, `${p.path}: ${words} words`).toBeGreaterThanOrEqual(350);
      expect(words, `${p.path}: ${words} words`).toBeLessThanOrEqual(520);
      expect(p.faq.length).toBeGreaterThanOrEqual(4);
      expect(p.faq.length).toBeLessThanOrEqual(6);
      const text = pageTexts(p).join("\n");
      expect(text).not.toContain("₾");
      expect(text).not.toMatch(/ლარ/);
      expect(containsPrice(text)).toBe(false);
      expect(text).not.toMatch(/\d+\s*ცალ/);
      for (const m of text.matchAll(/[\d–-]+\s*(?:სამუშაო\s*)?დღე/g)) expect(m[0]).toBe(LEAD_TIME_KA);
      if (text.includes("შოურუმშიც შეიძლება")) expect(text).toContain("დინამო არენა, მე-10 კარი");
      expect(allLinks(p).map((l) => l.href)).toContain(order);
      for (const img of p.images ?? []) {
        expect(img.alt).toMatch(/[ა-ჰ]/);
        expect(img.src).toMatch(/^\/(products|services)\/.+\.webp$/);
        expect(readFileSync(path.join(ROOT, "public", img.src)).length).toBeGreaterThan(0);
      }
      // Related-links mesh: the page has its own list, and other pages link to it.
      expect(printServiceLinksFor(p.path).length).toBeGreaterThanOrEqual(4);
      const linkedFrom = [...SERVICE_PAGE_LIST.map((x) => x.path), "/corporate"].filter((x) =>
        printServiceLinksFor(x).some((l) => l.href === p.path),
      );
      expect(linkedFrom.length, p.path).toBeGreaterThanOrEqual(2);
    });
  }

  it("phone cases: iPhone, Xiaomi and Samsung; ordering route /phone-case", () => {
    const text = pageTexts(SERVICE_PAGES["telefonis-qeisebi"]).join("\n");
    expect(text).toContain("iPhone, Xiaomi და Samsung");
    expect(SERVICE_PAGES["telefonis-qeisebi"].heroLinks[0].href).toBe("/phone-case");
  });

  it("tote bags: personal and corporate / event use; ordering route /tote-bag", () => {
    const p = SERVICE_PAGES["natsris-chantebi"];
    const text = pageTexts(p).join("\n");
    expect(p.heroLinks[0].href).toBe("/tote-bag");
    for (const w of ["კომპანი", "ღონისძიებ", "შენი დიზაინით"]) expect(text).toContain(w);
  });

  it("vests / raincoats: made to order, not sold online, logo methods, paperwork, corporate CTA, real photos, no invented specs", () => {
    const p = SERVICE_PAGES["zhiletebi-da-satsvimrebi"];
    const text = pageTexts(p).join("\n");
    expect((p.images ?? []).every((i) => /^\/services\/(raincoat|vest)-/.test(i.src))).toBe(true);
    expect(p.heroLinks[0].href).toBe("/corporate");
    expect(p.cta.links[0].href).toBe("/corporate");
    for (const w of ["ვკერავთ შეკვეთით", "საიტზე არ ვყიდით", "DTF", "შოლკოგრაფია", "ქარგვ", "ინვოისს ყოველთვის ვწერთ"]) {
      expect(text).toContain(w);
    }
    // No materials, colours, sizes or the lead time of the online orders.
    expect(text).not.toMatch(/ნეილონ|პოლიესტერ|ბამბ|წყალგაუმტარ|ამრეკლ|ფერებ|ზომებ|XL|\bS\b|\bM\b/);
    expect(text).not.toContain(LEAD_TIME_KA);
  });
});

describe("spelling: შოლკოგრაფია (the owner's term)", () => {
  const OLD = "შელკოგრაფ";
  const NEW = "შოლკოგრაფ";

  it("the old spelling is gone from every copy module, menu, llms.txt and JSON-LD", () => {
    for (const f of ["src/lib/serviceRouteSlugs.ts", "src/lib/corporateCopy.ts", "src/lib/landingCopy.ts", "src/lib/faqContent.ts", "public/llms.txt"]) {
      expect(source(f), f).not.toContain(OLD);
    }
    for (const l of ALL_SERVICE_LINKS) expect(`${l.label} ${l.description}`).not.toContain(OLD);
    for (const p of SERVICE_PAGE_LIST) {
      const visible = pageTexts(p).filter((t) => t !== p.intro).join("\n");
      expect(visible, p.path).not.toContain(OLD);
      expect(JSON.stringify(serviceSchemas(p)), p.path).not.toContain(OLD);
    }
  });

  it("/shelkografia: the owner's term in title, H1, menu, JSON-LD; the old spelling once, in the intro", () => {
    const p = SERVICE_PAGES.shelkografia;
    expect(p.path).toBe("/shelkografia");
    expect(p.name).toBe("შოლკოგრაფია");
    expect(p.h1).toBe("შოლკოგრაფია მაისურებზე");
    expect(p.seo.title.startsWith("შოლკოგრაფია")).toBe(true);
    expect(p.serviceType).toBe("შოლკოგრაფია");
    expect(MORE_SERVICE_LINKS.find((l) => l.href === "/shelkografia")!.label).toBe("შოლკოგრაფია");
    const all = pageTexts(p).join("\n");
    expect(all.split(OLD).length - 1).toBe(1);
    expect(p.intro).toContain("შოლკოგრაფია (ასევე ცნობილია როგორც შელკოგრაფია ან ტრაფარეტული ბეჭდვა)");
    expect(all.split(NEW).length - 1).toBeGreaterThan(5);
    // Every other page: zero.
    for (const q of SERVICE_PAGE_LIST.filter((x) => x.slug !== "shelkografia")) {
      expect(pageTexts(q).join("\n"), q.path).not.toContain(OLD);
    }
  });
});

// Phase 4 (12.11): industry pages, each with an English twin (lib/enPages.ts).
const PHASE4: Record<string, { h1: string; stem: string; en: string; order: string }> = {
  "/restornis-da-kafes-forma": { h1: "რესტორნისა და კაფეს ფორმა ლოგოთი", stem: "კაფე", en: "/en/restaurant-cafe-uniforms", order: "/corporate" },
  "/ghonisdziebis-maisurebi": { h1: "მაისურები ღონისძიებისთვის ლოგოთი", stem: "ღონისძიებ", en: "/en/event-t-shirts", order: "/corporate" },
  "/maisurze-potos-dabechdva": { h1: "მაისურზე ფოტოს დაბეჭდვა", stem: "ფოტო", en: "/en/photo-t-shirt-printing", order: "/t-shirt" },
  "/ai-dizaini": { h1: "AI დიზაინი მაისურზე", stem: "AI", en: "/en/ai-t-shirt-design", order: "/t-shirt" },
  "/gvari-da-nomeri": { h1: "მაისურზე გვარის და ნომრის დაბეჭდვა", stem: "ნომ", en: "/en/name-and-number-printing", order: "/fekhburtis-formebi" },
};

describe("phase 4 industry pages", () => {
  const pages = SERVICE_PAGE_LIST.filter((p) => p.path in PHASE4);

  it("registered last, in order, with a menu link and an English twin each", () => {
    expect(SERVICE_PAGE_LIST.slice(-7, -2).map((p) => p.path)).toEqual(Object.keys(PHASE4));
    for (const [path, { en }] of Object.entries(PHASE4)) {
      expect(ALL_SERVICE_LINKS.some((l) => l.href === path), path).toBe(true);
      expect(EN_PATH_FOR_KA[path], path).toBe(en);
    }
  });

  for (const p of pages) {
    const { h1, stem, order } = PHASE4[p.path];
    it(`${p.path}: H1, ~350–520 words, 4–6 FAQ, no price, no quantity, links`, () => {
      expect(p.h1).toBe(h1);
      expect(bodyText(p).split(stem).length - 1).toBeGreaterThanOrEqual(2);
      const words = pageTexts(p).slice(4).join(" ").split(/\s+/).filter(Boolean).length;
      expect(words, `${p.path}: ${words} words`).toBeGreaterThanOrEqual(350);
      expect(words, `${p.path}: ${words} words`).toBeLessThanOrEqual(560);
      expect(p.faq.length).toBeGreaterThanOrEqual(4);
      expect(p.faq.length).toBeLessThanOrEqual(6);
      const text = pageTexts(p).join("\n");
      expect(text).not.toContain("₾");
      expect(text).not.toMatch(/ლარ/);
      expect(containsPrice(text)).toBe(false);
      expect(text).not.toMatch(/\d+\s*ცალ/);
      expect(text).not.toContain("ტანსაცმელზე");
      for (const m of text.matchAll(/[\d–-]+\s*(?:სამუშაო\s*)?დღე/g)) expect(m[0]).toBe(LEAD_TIME_KA);
      expect(allLinks(p).map((l) => l.href)).toContain(order);
      for (const img of p.images ?? []) {
        expect(img.alt).toMatch(/[ა-ჰ]/);
        expect(readFileSync(path.join(ROOT, "public", img.src)).length).toBeGreaterThan(0);
      }
      const linkedFrom = [...SERVICE_PAGE_LIST.map((x) => x.path), "/corporate"].filter((x) =>
        printServiceLinksFor(x).some((l) => l.href === p.path),
      );
      expect(linkedFrom.length, p.path).toBeGreaterThanOrEqual(2);
    });
  }
});

// ── Real-work kit galleries (/fekhburtis-formebi, /kalatburtis-formebi) ─────

/** Pixel size from a WebP file header (lossy VP8, lossless VP8L or extended VP8X). */
function webpSize(buf: Buffer): { width: number; height: number } {
  expect(buf.toString("ascii", 0, 4)).toBe("RIFF");
  expect(buf.toString("ascii", 8, 12)).toBe("WEBP");
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8 ") return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (chunk === "VP8L") {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") return { width: buf.readUIntLE(24, 3) + 1, height: buf.readUIntLE(27, 3) + 1 };
  throw new Error(`unknown WebP chunk ${chunk}`);
}

describe("kit galleries — real finished kits", () => {
  const football = SERVICE_PAGES["fekhburtis-formebi"];
  const basketball = SERVICE_PAGES["kalatburtis-formebi"];
  const galleryOf = (p: ServicePageCopy) => p.sections.filter((s) => s.gallery?.length);
  const all = [...FOOTBALL_KITS_GALLERY, ...BASKETBALL_KITS_GALLERY];
  // Client companies, clubs and brands visible on the photographed kits.
  const CLIENT_NAMES =
    /bdo|kontakt|კონტაქტ|merani|მერანი|duta|დუტა|binatov|ბინატოვ|betlive|ბეთლაივ|ლიტვური|საცხობ|georgia|dinamo|დინამო|zagreb|ზაგრებ|rubicon/i;

  it("football: one gallery section, 8 photos in the owner's order; basketball: 1 photo", () => {
    expect(galleryOf(football)).toHaveLength(1);
    const [fs] = galleryOf(football);
    expect(fs.h2).toBe("ჩვენ მიერ შეკერილი ფორმები");
    expect(fs.gallery).toBe(FOOTBALL_KITS_GALLERY);
    expect(FOOTBALL_KITS_GALLERY.map((i) => i.src)).toEqual([
      "/portfolio/kits/fekhburtis-forma-tsiteli-gvari-nomeri.webp",
      "/portfolio/kits/fekhburtis-maisurebi-shavi-tsiteli-nomeri.webp",
      "/portfolio/kits/fekhburtis-maisurebi-tsiteli-emblema-tsartsera.webp",
      "/portfolio/kits/fekhburtis-forma-tsiteli-maisuri-tetri-shorti.webp",
      "/portfolio/kits/savarjisho-maisurebi-shavi-emblema-gvari.webp",
      "/portfolio/kits/fekhburtis-maisurebi-tsiteli-mokle-grdzeli-sakhelo.webp",
      "/portfolio/kits/fekhburtis-maisuri-muqi-lurji-nomeri.webp",
      "/portfolio/kits/sabavshvo-fekhburtis-forma-kviteli-nomeri.webp",
    ]);
    expect(galleryOf(basketball)).toHaveLength(1);
    expect(galleryOf(basketball)[0].gallery).toEqual(BASKETBALL_KITS_GALLERY);
    expect(BASKETBALL_KITS_GALLERY).toHaveLength(1);
    // Besides the DTF and corporate-gift galleries (tested below), no other page has one.
    const withGallery = new Set(["/fekhburtis-formebi", "/kalatburtis-formebi", "/dtf-bechdva", "/korporatiuli-sachukrebi"]);
    for (const p of SERVICE_PAGE_LIST) if (!withGallery.has(p.path)) expect(galleryOf(p), p.path).toHaveLength(0);
    // The stock photos at the top stay as they were.
    expect(football.images?.map((i) => i.src)).toEqual([
      "/products/sport/team-kit-black-green.webp",
      "/products/sport/team-kit-yellow.webp",
      "/products/sport/team-kit-23.webp",
      "/products/sport/team-kit-navy.webp",
    ]);
  });

  it("every file exists in public/, is a WebP of the declared size, and the set stays small", () => {
    let total = 0;
    for (const img of all) {
      expect(img.src).toMatch(/^\/portfolio\/kits\/[a-z0-9-]+\.webp$/);
      const buf = readFileSync(path.join(ROOT, "public", img.src));
      total += buf.length;
      expect(buf.length, img.src).toBeLessThan(300 * 1024);
      expect(webpSize(buf), img.src).toEqual({ width: img.width, height: img.height });
      expect(img.width / img.height).toBeCloseTo(4 / 5, 5);
    }
    expect(total).toBeLessThan(2.5 * 1024 * 1024);
  });

  it("alt texts: non-empty, unique, Georgian, specific, no client names, no price, owner's wording", () => {
    expect(new Set(all.map((i) => i.alt)).size).toBe(all.length);
    for (const { alt } of all) {
      expect(alt.trim().length, alt).toBeGreaterThan(40);
      expect(alt).toMatch(/[ა-ჰ]/);
      expect(alt).toMatch(/მაისურ/);
      expect(alt).not.toMatch(CLIENT_NAMES);
      expect(alt).not.toMatch(/[Ѐ-ӿ]/);
      for (const w of alt.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []) expect(["maika", "ge"], `"${w}" in: ${alt}`).toContain(w);
      expect(alt).not.toContain("₾");
      expect(alt).not.toMatch(/ლარ/);
      expect(containsPrice(alt)).toBe(false);
      expect(alt).not.toContain("ტანსაცმელზე");
      expect(alt).not.toContain("ნარეცხი");
      expect(alt).not.toMatch(/ზოლ/); // the pages say striped kits are not made
    }
    // Kids' kit and shorts are shown.
    expect(FOOTBALL_KITS_GALLERY.some((i) => i.alt.startsWith("საბავშვო"))).toBe(true);
    expect(FOOTBALL_KITS_GALLERY.filter((i) => i.alt.includes("შორტი")).length).toBeGreaterThanOrEqual(2);
    for (const p of [football, basketball]) {
      for (const s of galleryOf(p)) {
        expect(`${s.h2} ${s.body}`).not.toMatch(CLIENT_NAMES);
        expect(`${s.h2} ${s.body}`).not.toMatch(/₾|ლარ/);
      }
    }
  });

  it("static HTML: the gallery's <img> tags with alt, absolute-path src and size", () => {
    for (const p of [football, basketball]) {
      const html = servicePageHtml(p, { esc, link, style });
      for (const img of serviceGalleryImages(p)) {
        expect(html).toContain(
          `<li><img src="${img.src}" alt="${esc(img.alt)}" width="${img.width}" height="${img.height}" loading="lazy" decoding="async" style="">`,
        );
      }
      expect(html.match(/data-service-gallery/g)).toHaveLength(1);
    }
    expect(servicePageHtml(SERVICE_PAGES["shelkografia"], { esc, link, style })).not.toContain("data-service-gallery");
  });

  it("JSON-LD: Service.image lists the gallery photos (absolute); pages without a gallery have no image", () => {
    const [fs] = serviceSchemas(football) as [{ image?: string[] }];
    expect(fs.image).toEqual(FOOTBALL_KITS_GALLERY.map((i) => `https://maika.ge${i.src}`));
    const [bs] = serviceSchemas(basketball) as [{ image?: string[] }];
    expect(bs.image).toEqual(["https://maika.ge/portfolio/kits/kalatburtis-forma-tetri-shavi.webp"]);
    for (const p of SERVICE_PAGE_LIST) {
      if (serviceGalleryImages(p).length > 0) continue;
      expect("image" in (serviceSchemas(p)[0] as object), p.path).toBe(false);
    }
  });

  it("live: renders every photo lazily with its alt; a tap opens the viewer", async () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[football.path]}>
          <ServicePage slug={football.slug} />
        </MemoryRouter>
      </HelmetProvider>,
    );
    expect(screen.getByRole("heading", { level: 2, name: "ჩვენ მიერ შეკერილი ფორმები" })).toBeInTheDocument();
    for (const img of FOOTBALL_KITS_GALLERY) {
      const el = screen.getByAltText(img.alt);
      expect(el).toHaveAttribute("src", img.src);
      expect(el).toHaveAttribute("width", String(img.width));
      expect(el).toHaveAttribute("height", String(img.height));
      expect(el).toHaveAttribute("loading", "lazy");
      expect(el).toHaveAttribute("decoding", "async");
    }
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: FOOTBALL_KITS_GALLERY[2].alt }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(FOOTBALL_KITS_GALLERY[2].alt);
    expect(dialog).toHaveTextContent(`3 / ${FOOTBALL_KITS_GALLERY.length}`);
  });
});

// ── /saakhaltslo-sachukari-fototi ↔ /en/new-year-photo-gift (07.12) ─────────
// December demand: "საახალწლო საჩუქარი საკუთარი ფოტოთი — სად შევუკვეთო?".
// No order deadline, no promotion, no product price (a link to the price
// table only), the constructor's product list, the owner's packaging line.

describe("New Year photo gift page", () => {
  const p = SERVICE_PAGES["saakhaltslo-sachukari-fototi"];
  const en = EN_PAGES["/en/new-year-photo-gift"];
  const text = pageTexts(p).join("\n");
  const enText = JSON.stringify(en);
  const hrefs = new Set(allLinks(p).map((l) => l.href));

  it("registered after phase 4 (before the single-piece page), menu link, English twin with hreflang", () => {
    expect(SERVICE_PAGE_LIST[SERVICE_PAGE_LIST.length - 2]).toBe(p);
    expect(p.path).toBe("/saakhaltslo-sachukari-fototi");
    expect(MORE_SERVICE_LINKS.some((l) => l.href === p.path)).toBe(true);
    expect(EN_PATH_FOR_KA[p.path]).toBe("/en/new-year-photo-gift");
    expect(en.kaPath).toBe(p.path);
    expect(EN_SERVICE_MENU.some((l) => l.href === en.path)).toBe(true);
  });

  it("title, description, H1", () => {
    expect(p.h1).toBe("საახალწლო საჩუქარი შენი ფოტოთი — მაისური, ჰუდი, ქეისი");
    expect(p.seo.title.startsWith("საახალწლო საჩუქარი საკუთარი ფოტოთი")).toBe(true);
    expect(p.seo.title.length).toBeLessThanOrEqual(60);
    expect(p.seo.description.length).toBeGreaterThanOrEqual(130);
    expect(p.seo.description.length).toBeLessThanOrEqual(155);
    expect(en.seo.title.length).toBeLessThanOrEqual(60);
  });

  it("~450–700 words, 6 FAQ on the owner's questions", () => {
    const words = pageTexts(p).slice(4).join(" ").split(/\s+/).filter(Boolean).length;
    expect(words, `${words} words`).toBeGreaterThanOrEqual(450);
    expect(words, `${words} words`).toBeLessThanOrEqual(700);
    expect(p.faq.map((f) => f.q)).toEqual([
      "ერთი ცალის შეკვეთა შეიძლება?",
      "რამდენ დღეში მზადდება?",
      "რა ხარისხის ფოტო მჭირდება?",
      "საჩუქარს როგორ შეფუთავთ?",
      "მიწოდება გაქვთ?",
      "ორმხრივი ბეჭდვა შეიძლება?",
    ]);
    expect(en.faq).toHaveLength(p.faq.length);
  });

  it("products = the constructor's orderable items; a paused one (mug) is not offered", () => {
    const gift = ORDERABLE_PRODUCTS.filter((t) => t !== "Sport");
    expect([...NY_GIFT_PRODUCTS].sort()).toEqual([...gift].sort());
    const productSection = p.sections[0];
    expect(productSection.bullets).toHaveLength(gift.length);
    for (const t of PRODUCTS.map((x) => x.type)) {
      if (HIDDEN_PRODUCTS.has(t) || TEMP_UNAVAILABLE_PRODUCTS.has(t)) expect(NY_GIFT_PRODUCTS).not.toContain(t);
    }
    if (TEMP_UNAVAILABLE_PRODUCTS.has("Mug")) {
      expect(text).not.toMatch(/ჭიქ/);
      expect(hrefs.has("/mug")).toBe(false);
      expect(enText).not.toMatch(/\bmugs?\b/i);
    }
    // Kids' sizes only while the catalog has a KIDS brand.
    expect(text.includes("საბავშვო ზომებით")).toBe((SUB_PRODUCTS["T-Shirt"] ?? []).some((b) => /KIDS/.test(b)));
  });

  it("no deadline, no promotion, no product price — only the courier prices", () => {
    for (const t of [text, enText]) {
      expect(t).not.toMatch(/დეკემბ|იანვ|31|ბოლო ვადა|ბოლო დღე|deadline|December|January|last order/i);
      expect(t).not.toMatch(/ფასდაკლ|აქცი|პრომო|discount|promo|sale\b|%/i);
      expect(t).not.toMatch(/ყუთ|gift box/i);
    }
    const amounts = [...text.matchAll(/(\d+)\s*₾/g)].map((m) => Number(m[1]));
    expect(amounts.sort()).toEqual([FAQ_DELIVERY_PRICES.courier_tbilisi, FAQ_DELIVERY_PRICES.courier_outside, FAQ_DELIVERY_PRICES.courier_tbilisi, FAQ_DELIVERY_PRICES.courier_outside].sort());
    expect(text).not.toMatch(/ლარ/);
    for (const m of text.matchAll(/[\d–-]+\s*(?:სამუშაო\s*)?დღე/g)) expect(m[0]).toBe(LEAD_TIME_KA);
    expect(text).not.toMatch(/ტანსაცმელზე|ნარეცხ|სუბლიმ/);
    expect(enText).not.toMatch(/sublimat/i);
  });

  it("packaging: the whole order in the owner's New Year bag (snowflakes), no gift box; showroom at Dinamo Arena gate 10", () => {
    const pack = p.faq.find((f) => f.q === "საჩუქარს როგორ შეფუთავთ?")!.a;
    expect(pack).toBe(
      "მზა შეკვეთას — მაისურს, ჰუდს, ქეისს თუ ჩანთას — გადმოგცემთ მქრქალ შავ ქაღალდის საახალწლო პარკში, ფიფქებით, თეთრი სახელურებითა და თეთრი maika.ge-ს ლოგოთი.",
    );
    expect(p.sections.find((s) => s.h2 === "ვადა, შეფუთვა და მიწოდება")!.body).toContain(pack);
    expect(text).not.toContain("მზა მაისურს");
    const enPack = en.faq.find((f) => f.q === "How is the gift packed?")!.a;
    expect(enPack).toMatch(/^Every finished order .* New Year bag with snowflakes, white handles and the white maika\.ge logo\.$/);
    expect(en.sections.find((s) => s.h2 === "Lead time, packaging and delivery")!.body).toContain(enPack);
    for (const t of [text, enText]) expect(t).not.toMatch(/ყუთ|gift box|box/i);
    expect(text).toContain("დინამო არენა, მე-10 კარი");
  });

  it("AI design is free: no AI / studio surcharge anywhere on the pages", () => {
    expect(text).toContain("AI დიზაინს უფასოდ შეგიქმნის");
    expect(enText).toContain("let the AI create a design for free");
    const aiPages = [p, SERVICE_PAGES["ai-dizaini"], SERVICE_PAGES["maisurze-potos-dabechdva"]].map((x) => pageTexts(x).join("\n"));
    const enPages = [en, EN_PAGES["/en/ai-t-shirt-design"], EN_PAGES["/en/photo-t-shirt-printing"]].map((x) => JSON.stringify(x));
    for (const t of [...aiPages, ...enPages]) {
      expect(t).not.toMatch(/\+\s*\d{1,3}\s*(?:₾|GEL|ლარ)/); // a surcharge („+5 ₾“); the +995 phone is fine
      expect(t).not.toMatch(/(?:^|[^\d])\+\s*5(?!\d)/);
      expect(t).not.toMatch(/სტუდი|studio|surcharge|extra charge|დამატებით ღირს/i);
    }
  });

  it("links out: constructor, home, AI design, photo printing, prices anchor, corporate gifts + blog", () => {
    for (const h of ["/t-shirt", "/", "/ai-dizaini", "/maisurze-potos-dabechdva", "/maisurebze-bechdva#prices", "/korporatiuli-sachukrebi", "/blog/saakhaltslo-korporatiuli-sachukrebi"]) {
      expect(hrefs.has(h), h).toBe(true);
    }
    expect(PRINTING_PAGE.sections.find((s) => s.id === PRICES_ANCHOR)?.table).toBe(PRICE_TABLE);
    const enHrefs = new Set([...en.heroLinks, ...en.sections.flatMap((s) => s.links ?? []), ...en.cta.links].map((l) => l.href));
    expect(enHrefs.has("/en/t-shirt-printing#prices")).toBe(true);
    expect(EN_PAGES["/en/t-shirt-printing"].sections.some((s) => s.id === "prices")).toBe(true);
  });

  it("links in: home / header menu, /maisurze-potos-dabechdva and /korporatiuli-sachukrebi (content + related block)", () => {
    for (const slug of ["maisurze-potos-dabechdva", "korporatiuli-sachukrebi"] as const) {
      expect(allLinks(SERVICE_PAGES[slug]).some((l) => l.href === p.path), slug).toBe(true);
      expect(printServiceLinksFor(`/${slug}`).some((l) => l.href === p.path), slug).toBe(true);
    }
    expect(printServiceLinksFor(p.path).length).toBeGreaterThanOrEqual(4);
  });

  it("static HTML: the price table section carries its anchor", () => {
    const html = servicePageHtml(PRINTING_PAGE, { esc, link, style });
    expect(html).toContain(`<section id="${PRICES_ANCHOR}">\n<h2 style="">ფასები</h2>`);
    const own = servicePageHtml(p, { esc, link, style });
    expect(own).toContain(link("/maisurebze-bechdva#prices", "ფასები ნივთების მიხედვით"));
  });

  it("images: existing site photos, Georgian alt, no client names", () => {
    for (const img of p.images ?? []) {
      expect(readFileSync(path.join(ROOT, "public", img.src)).length).toBeGreaterThan(0);
      expect(img.alt).toMatch(/[ა-ჰ]/);
    }
    expect(p.images?.length).toBeGreaterThanOrEqual(1);
  });
});

// ── Mug pause (catalog.ts TEMP_UNAVAILABLE_PRODUCTS) on the general pages ───
// The shop has no mugs: while "Mug" is paused the photo-printing pages, the
// "what we print on" lists, the Georgian-text and AI pages and the EN price
// list drop every "print it on a mug" line. Derived from the flag, so they
// return when it is removed. /chiqaze-bechdva and /en/mug-printing stay.

describe("mug pause hides the mug offers", () => {
  const paused = TEMP_UNAVAILABLE_PRODUCTS.has("Mug");
  const kaPages = [
    "maisurze-potos-dabechdva",
    "ai-dizaini",
    "maisurebi-kartuli-tsartserebit",
    // Business pages too (owner, 07.12: no mugs at all, not for companies either).
    "korporatiuli-sachukrebi",
    "restornis-da-kafes-forma",
    "ghonisdziebis-maisurebi",
  ] as const;
  const enPaths = [
    "/en/photo-t-shirt-printing",
    "/en/ai-t-shirt-design",
    "/en/georgian-alphabet-t-shirts",
    "/en/t-shirt-printing",
    "/en",
    "/en/corporate-merch",
    "/en/restaurant-cafe-uniforms",
    "/en/event-t-shirts",
  ];

  it("follows the catalog flag", () => {
    expect(MUG_ORDERABLE).toBe(ORDERABLE_PRODUCTS.includes("Mug"));
    expect(MUG_ORDERABLE).toBe(!paused);
  });

  it.runIf(paused)("photo, AI and Georgian-text pages: no mug line, link or photo", () => {
    for (const slug of kaPages) {
      const page = SERVICE_PAGES[slug];
      const t = pageTexts(page).join("\n");
      expect(t, slug).not.toMatch(/ჭიქ/);
      expect(allLinks(page).map((l) => l.href), slug).not.toContain("/chiqaze-bechdva");
      expect((page.images ?? []).some((i) => i.src.includes("/mug/")), slug).toBe(false);
    }
  });

  it.runIf(paused)("/maisurebze-bechdva: the price table and the „რაზე ვბეჭდავთ“ list leave the mug out", () => {
    const what = PRINTING_PAGE.sections.find((s) => s.h2 === "რაზე ვბეჭდავთ")!;
    expect(what.body).not.toMatch(/ჭიქ/);
    expect(what.body).toContain("წინსაფრებზე და ტელეფონის ქეისებზე");
    expect((what.links ?? []).map((l) => l.href)).not.toContain("/mug");
    expect(PRICE_TABLE.rows.some((r) => /ჭიქ/.test(r[0]))).toBe(false);
  });

  it.runIf(paused)("English: no mug price, line, link or photo on the general pages", () => {
    for (const path of enPaths) {
      const page = EN_PAGES[path];
      const { sections, ...rest } = page;
      const visible = JSON.stringify({ ...rest, sections: sections.map((s) => ({ ...s, links: (s.links ?? []).filter((l) => path !== "/en" || s.h2 !== "Services") })) });
      expect(visible, path).not.toMatch(/\bmugs?\b/i);
    }
    const prices = EN_PAGES["/en/t-shirt-printing"].sections.find((s) => s.id === "prices")!;
    expect(prices.bullets!.map((b) => b.term)).not.toContain("Mug");
    expect(prices.bullets!.length).toBeGreaterThan(0);
  });

  it("menu descriptions never offer a mug, except the mug page's own entry (static text)", () => {
    for (const l of ALL_SERVICE_LINKS.filter((x) => x.href !== "/chiqaze-bechdva")) {
      expect(l.description, l.href).not.toMatch(/ჭიქ/);
    }
    expect(ALL_SERVICE_LINKS.some((l) => l.href === "/chiqaze-bechdva")).toBe(true);
  });

  it("/faq follows the flag: no mug question, price or JSON-LD entry while paused", () => {
    expect(FAQ_MUG_ORDERABLE).toBe(!paused);
    const qa = FAQ_GROUPS.flatMap((g) => g.items.flatMap((i) => [i.q, i.a]));
    const html = faqPageHtml(FAQ_PAGE, FAQ_GROUPS, { esc, link, style });
    const schema = JSON.stringify(faqPageSchema(FAQ_GROUPS));
    if (paused) {
      for (const t of [...qa, html, schema]) expect(t).not.toMatch(/ჭიქ/);
    } else {
      expect(FAQ_GROUPS.flatMap((g) => g.items).some((i) => i.q === "რა ღირს ჭიქაზე ბეჭდვა?")).toBe(true);
    }
  });

  it("the dedicated mug pages stay (owner: route, SEO and service page are kept)", () => {
    expect(SERVICE_PAGES["chiqaze-bechdva"]).toBeDefined();
    expect(EN_PAGES["/en/mug-printing"]).toBeDefined();
  });
});

// ── /maisurebis-bechdva-erti-tsalidan ↔ /en/t-shirt-printing-single-piece ───
// "რომელი კომპანია ბეჭდავს მაისურებს ერთი ცალიდან?" — the intro is the direct
// answer; DTF from one piece, screen printing / embroidery only for large
// quantities, team kits from 10–12 sets; the item list is the constructor's.

describe("single-piece printing page", () => {
  const p = SERVICE_PAGES["maisurebis-bechdva-erti-tsalidan"];
  const en = EN_PAGES["/en/t-shirt-printing-single-piece"];
  const text = pageTexts(p).join("\n");
  const enText = JSON.stringify(en);
  const hrefs = new Set(allLinks(p).map((l) => l.href));
  const NEW = "/maisurebis-bechdva-erti-tsalidan";
  const EN_NEW = "/en/t-shirt-printing-single-piece";

  it("route registered (ka + en), menu link, English twin with hreflang", () => {
    expect(SERVICE_PAGE_LIST[SERVICE_PAGE_LIST.length - 1]).toBe(p);
    expect(p.path).toBe(NEW);
    expect(SERVICE_PAGE_SLUGS).toContain("maisurebis-bechdva-erti-tsalidan");
    expect(MORE_SERVICE_LINKS.some((l) => l.href === NEW)).toBe(true);
    expect(SERVICE_PAGE_LINKS.some((l) => l.href === NEW)).toBe(true);
    expect(en).toBeDefined();
    expect(en.kaPath).toBe(NEW);
    expect(EN_PATH_FOR_KA[NEW]).toBe(EN_NEW);
    expect(EN_SERVICE_MENU.some((l) => l.href === EN_NEW)).toBe(true);
    expect(source("src/lib/enRoutePaths.ts")).toContain(`"${EN_NEW}",`);
  });

  it("title, H1, description (ka + en)", () => {
    expect(p.seo.title).toBe("მაისურების ბეჭდვა ერთი ცალიდან — თბილისი, 1–3 დღე | maika.ge");
    expect(p.h1).toBe("მაისურზე ბეჭდვა ერთი ცალიდან — მინიმალური რაოდენობის გარეშე");
    expect(p.seo.title.length).toBeLessThanOrEqual(60);
    expect(p.seo.description.length).toBeLessThanOrEqual(155);
    expect(p.seo.description).toContain("ერთი ცალიდან");
    expect(p.seo.description).toContain("მინიმალური რაოდენობის გარეშე");
    expect(en.seo.title).toBe("Single-piece T-shirt printing in Tbilisi — no minimum order | maika.ge");
    expect(en.h1).toBe("Single-piece T-shirt printing in Tbilisi — no minimum order");
    expect(en.seo.description).toMatch(/single piece/);
    expect(en.seo.description).toMatch(/no minimum order/);
  });

  it("the first paragraph is the direct answer: who, where, one piece, DTF, lead time, delivery, showroom, design, free AI", () => {
    const first = p.intro.split(/(?<=[.!?])\s/)[0];
    expect(first).toMatch(/^maika\.ge თბილისში \(დინამო არენა, მე-10 კარი\) მაისურებს, ჰუდებს/);
    expect(first).toContain("ერთი ცალიდან ბეჭდავს");
    expect(first).toContain("მინიმალური რაოდენობა არ არის");
    for (const w of ["DTF", "სრულ ფერში", `${LEAD_TIME_KA}ში`, "მთელ საქართველოში", "შოურუმში", "ატვირთავ", "AI დიზაინიც უფასოა"]) {
      expect(p.intro, w).toContain(w);
    }
    expect(en.intro).toMatch(/^maika\.ge in Tbilisi \(Dinamo Arena, Gate 10\) prints T-shirts, hoodies and other items from a single piece — there is no minimum order\./);
    for (const w of ["DTF", "full colour", "1–3 business days", "across Georgia", "showroom", "AI design is free"]) expect(en.intro, w).toContain(w);
  });

  it("5–6 FAQ with the owner's questions; FAQPage JSON-LD carries them", () => {
    expect(p.faq.length).toBeGreaterThanOrEqual(5);
    expect(p.faq.length).toBeLessThanOrEqual(6);
    const qs = p.faq.map((f) => f.q);
    for (const q of ["ერთ მაისურსაც დამიბეჭდავთ?", "რამდენ დღეში მზადდება?", "შოლკოგრაფია ერთ ცალზე შეიძლება?", "ქარგვა ერთ ცალზე?", "მიწოდება რეგიონებში?"]) {
      expect(qs, q).toContain(q);
    }
    type Faq = { "@type": string; mainEntity: { name: string; acceptedAnswer: { text: string } }[] };
    const faq = serviceSchemas(p)[1] as Faq;
    expect(faq["@type"]).toBe("FAQPage");
    expect(faq.mainEntity.map((q) => q.name)).toEqual(qs);
    expect(en.faq).toHaveLength(p.faq.length);
  });

  it("items = the constructor's orderable products (no team kits); a paused one (mug) is not offered", () => {
    const items = ORDERABLE_PRODUCTS.filter((t) => t !== "Sport");
    expect([...ONE_PIECE_PRODUCTS].sort()).toEqual([...items].sort());
    expect(p.sections[0].bullets).toHaveLength(items.length);
    for (const t of PRODUCTS.map((x) => x.type)) {
      if (HIDDEN_PRODUCTS.has(t) || TEMP_UNAVAILABLE_PRODUCTS.has(t)) expect(ONE_PIECE_PRODUCTS).not.toContain(t);
    }
    expect(ONE_PIECE_PRODUCTS).not.toContain("Sport");
    if (TEMP_UNAVAILABLE_PRODUCTS.has("Mug")) {
      expect(text).not.toMatch(/ჭიქ/);
      expect(hrefs.has("/mug")).toBe(false);
      expect(hrefs.has("/chiqaze-bechdva")).toBe(false);
      expect(enText).not.toMatch(/\bmugs?\b/i);
    }
  });

  it("screen printing and embroidery are never claimed from one piece; DTF / FLEX are", () => {
    const sentences = (t: string) => t.split(/(?<=[.!?:;])\s+|\n/).filter(Boolean);
    for (const sn of sentences(text)) {
      if (/შოლკოგრაფ|ქარგ/.test(sn)) expect(sn, sn).not.toMatch(/ერთი ცალიდან|ერთ ცალზეც|ერთ ცალსაც|ერთი ცალისთვისაც|1 ცალიდან/);
    }
    for (const sn of sentences(en.intro + "\n" + en.sections.map((s) => `${s.body ?? ""}\n${s.note ?? ""}`).join("\n") + "\n" + en.faq.map((f) => f.a).join("\n"))) {
      if (/screen print|embroider/i.test(sn)) expect(sn, sn).not.toMatch(/from (a single|one) piece|even a single|from one item/i);
    }
    const table = p.sections.find((s) => s.table)!.table!;
    expect(table.rows.find((r) => r[0] === "DTF")![1]).toBe("ერთი ცალიდან");
    expect(table.rows.find((r) => r[0] === "შოლკოგრაფია")![1]).toBe("დიდი ტირაჟი");
    expect(table.rows.find((r) => r[0] === "ქარგვა")![1]).toBe("დიდი რაოდენობა");
    const enTable = en.sections.find((s) => s.table)!.table!;
    expect(enTable.rows.find((r) => r[0] === "Screen printing")![1]).toBe("large runs");
    expect(enTable.rows.find((r) => r[0] === "Embroidery")![1]).toBe("large quantities");
    expect(p.faq.find((f) => f.q === "შოლკოგრაფია ერთ ცალზე შეიძლება?")!.a.startsWith("არა.")).toBe(true);
    expect(p.faq.find((f) => f.q === "ქარგვა ერთ ცალზე?")!.a.startsWith("არა.")).toBe(true);
    expect(en.faq.find((f) => f.q === "Can you screen print a single piece?")!.a.startsWith("No.")).toBe(true);
    expect(en.faq.find((f) => f.q === "Can you embroider a single piece?")!.a.startsWith("No.")).toBe(true);
  });

  it("team kits: not single-piece, 10–12 sets as on the kit pages", () => {
    const kitPages = [SERVICE_PAGES["sportuli-formebi"], SERVICE_PAGES["fekhburtis-formebi"]].map((x) => pageTexts(x).join("\n"));
    for (const k of kitPages) expect(k).toContain("10–12 კომპლექტიდან");
    expect(text).toContain("10–12 კომპლექტიდან");
    expect(text).not.toMatch(/ფორმ[^.]*ერთი ცალიდან ვკერავთ/);
    expect(p.faq.find((f) => /გუნდის ფორმ/.test(f.q))!.a.startsWith("არა.")).toBe(true);
    expect(enText).toContain("from 10–12 kits");
  });

  it("no product price, only the price-table link and the courier prices; owner's wording", () => {
    expect(hrefs.has(`/maisurebze-bechdva#${PRICES_ANCHOR}`)).toBe(true);
    expect(isKnownTarget(`/maisurebze-bechdva#${PRICES_ANCHOR}`)).toBe(true);
    const enHrefs = new Set([...en.heroLinks, ...en.sections.flatMap((s) => s.links ?? []), ...en.cta.links].map((l) => l.href));
    expect(enHrefs.has("/en/t-shirt-printing#prices")).toBe(true);
    const amounts = [...text.matchAll(/(\d+)\s*₾/g)].map((m) => Number(m[1])).sort();
    const courier = [FAQ_DELIVERY_PRICES.courier_tbilisi, FAQ_DELIVERY_PRICES.courier_outside];
    expect(amounts).toEqual([...courier, ...courier].sort());
    expect(text).not.toMatch(/ლარ/);
    for (const m of text.matchAll(/[\d–-]+\s*(?:სამუშაო\s*)?დღე/g)) expect([LEAD_TIME_KA, "1–3 დღე"]).toContain(m[0]);
    for (const t of [text, ...ALL_SERVICE_LINKS.filter((l) => l.href === NEW).map((l) => l.description)]) {
      expect(t).not.toMatch(/ტანსაცმელ|ნარეცხ|სუბლიმ/);
    }
    expect(enText).not.toMatch(/sublimat/i);
    // AI design is free: no AI / studio surcharge.
    for (const t of [text, enText]) {
      expect(t).not.toMatch(/\+\s*\d{1,3}\s*(?:₾|GEL|ლარ)/);
      expect(t).not.toMatch(/სტუდი|studio|surcharge|extra charge|დამატებით ღირს/i);
      // No client or partner brand names.
      expect(t).not.toMatch(/Nike|NIKE|GILDAN|GIORDANO|პარტნიორ|partner/);
    }
    expect(text).toContain("AI დიზაინს უფასოდ შეგიქმნის");
  });

  it("links in: printing, DTF, photo, /hoodie (content + related block), /faq (services list + Q&A), menus; EN twins", () => {
    for (const slug of ["maisurebze-bechdva", "dtf-bechdva", "maisurze-potos-dabechdva"] as const) {
      expect(allLinks(SERVICE_PAGES[slug]).some((l) => l.href === NEW), slug).toBe(true);
      expect(printServiceLinksFor(`/${slug}`).some((l) => l.href === NEW), slug).toBe(true);
    }
    expect(LANDING_COPY.hoodie.sections.some((s) => s.link?.href === NEW)).toBe(true);
    expect(printServiceLinksFor("/hoodie").some((l) => l.href === NEW)).toBe(true);
    // Home top bar, compact list, footer, header, mobile menu and /faq all list ALL_SERVICE_LINKS / SERVICE_PAGE_LINKS.
    expect(ALL_SERVICE_LINKS.some((l) => l.href === NEW)).toBe(true);
    const faqItem = FAQ_GROUPS.flatMap((g) => g.items).find((i) => i.q === "ბეჭდავთ ერთ ცალს?")!;
    expect(faqItem.link?.href).toBe(NEW);
    expect(faqItem.a).toContain("ერთი ცალიდან");
    expect(faqItem.a).toContain("შოლკოგრაფია და ქარგვა მხოლოდ დიდი რაოდენობისთვისაა");
    const faqHtml = faqPageHtml(FAQ_PAGE, FAQ_GROUPS, { esc, link, style }, { heading: "სერვისები", links: ALL_SERVICE_LINKS });
    expect(faqHtml).toContain(`<h3 style="">${esc(faqItem.q)}</h3>\n<p style="">${esc(faqItem.a)}</p>\n<p style="">${link(NEW, faqItem.link!.label)}</p>`);
    expect(source("src/pages/FaqPage.tsx")).toContain("to={item.link.href}");
    for (const path of ["/en/t-shirt-printing", "/en/dtf-printing", "/en/photo-t-shirt-printing", "/en"]) {
      const page = EN_PAGES[path];
      expect(page.sections.flatMap((s) => s.links ?? []).some((l) => l.href === EN_NEW), path).toBe(true);
    }
    expect(printServiceLinksFor(NEW).length).toBeGreaterThanOrEqual(4);
  });

  it("static HTML: title-bearing H1, the direct-answer paragraph, every Q&A, the method table", () => {
    const html = servicePageHtml(p, { esc, link, style });
    expect(html).toContain(`<h1 style="">${esc(p.h1)}</h1>\n<p style="">${esc(p.intro)}</p>`);
    for (const f of p.faq) expect(html).toContain(`<h3 style="">${esc(f.q)}</h3>`);
    expect(html).toContain(link("/maisurebze-bechdva#prices", "ფასები ნივთების მიხედვით"));
    expect(html).toContain(`<td style="">შოლკოგრაფია</td><td style="">დიდი ტირაჟი</td>`);
  });

  it("llms.txt lists both pages with „ერთი ცალიდან“ / single piece, no minimum", () => {
    const llms = source("public/llms.txt");
    const ka = llms.split("\n").find((l) => l.includes(`https://maika.ge${NEW})`))!;
    expect(ka).toContain("ერთი ცალიდან");
    expect(ka).toContain("მინიმალური რაოდენობის გარეშე");
    const enLine = llms.split("\n").find((l) => l.includes(`https://maika.ge${EN_NEW})`))!;
    expect(enLine).toMatch(/single piece/);
    expect(enLine).toMatch(/no minimum/);
  });

  it("images: existing site photos, Georgian alt", () => {
    expect(p.images?.length).toBeGreaterThanOrEqual(1);
    for (const img of p.images ?? []) {
      expect(readFileSync(path.join(ROOT, "public", img.src)).length).toBeGreaterThan(0);
      expect(img.alt).toMatch(/[ა-ჰ]/);
    }
  });
});

// ── Methods by quantity in the short texts (descriptions, menu, llms.txt) ────
// AI answers read "1 ცალიდან — DTF, შოლკოგრაფია, FLEX და ქარგვა" as "every method
// from one piece". Only DTF / FLEX are from one piece; screen printing and
// embroidery are for large quantities.

describe("one piece = DTF / FLEX only, in every short text", () => {
  it("the /maisurebze-bechdva description, its home card and /en/t-shirt-printing say so", () => {
    expect(PRINTING_PAGE.seo.description).toContain("DTF და FLEX 1 ცალიდან, შოლკოგრაფია და ქარგვა დიდი რაოდენობისთვის");
    expect(SERVICE_LINKS.find((l) => l.href === "/maisurebze-bechdva")!.description).toContain(
      "DTF და FLEX ერთი ცალიდანაც, შოლკოგრაფია და ქარგვა — დიდი რაოდენობისთვის",
    );
    expect(EN_PAGES["/en/t-shirt-printing"].seo.description).toContain(
      "DTF and FLEX from a single item, screen printing and embroidery for large quantities",
    );
  });

  it("no description, menu line or llms.txt line pairs one piece with screen printing / embroidery", () => {
    const texts = [
      ...SERVICE_PAGE_LIST.map((p) => p.seo.description),
      ...ALL_SERVICE_LINKS.map((l) => l.description),
      ...Object.values(EN_PAGES).map((p) => p.seo.description),
      ...source("public/llms.txt").split("\n"),
    ];
    for (const t of texts) {
      if (/ერთი ცალიდან|1 ცალიდან/.test(t) && /შოლკოგრაფ|ქარგვ/.test(t)) expect(t, t).toMatch(/დიდი რაოდენობ|დიდი ტირაჟ/);
      if (/single item|single piece|one item|one piece/i.test(t) && /screen print|embroider/i.test(t)) expect(t, t).toMatch(/large (quantities|runs)/);
    }
  });

  it("the single-piece page states no corporate minimum (only the kit pages' 10–12 sets)", () => {
    const p = SERVICE_PAGES["maisurebis-bechdva-erti-tsalidan"];
    const text = pageTexts(p).join("\n");
    expect(text).not.toMatch(/\d+\s*ცალ/);
    expect(text).not.toMatch(/ფასდაკლ/);
    for (const m of text.matchAll(/\d+[–-]?\d*\s*კომპლექტ/g)) expect(m[0]).toBe("10–12 კომპლექტ");
    const en = JSON.stringify(EN_PAGES["/en/t-shirt-printing-single-piece"]);
    expect(en).not.toMatch(/\d+\s*(items|pieces)|discount/i);
  });
});

// ── Real-work galleries on /dtf-bechdva and /korporatiuli-sachukrebi (+ EN) ─

describe("DTF and corporate-gift galleries — real orders", () => {
  const dtf = SERVICE_PAGES["dtf-bechdva"];
  const corp = SERVICE_PAGES["korporatiuli-sachukrebi"];
  const enDtf = EN_PAGES["/en/dtf-printing"];
  const enCorp = EN_PAGES["/en/corporate-merch"];
  const galleryOf = (p: { sections: ServicePageCopy["sections"] }) => p.sections.filter((s) => s.gallery?.length);
  const all = [...DTF_WORK_GALLERY, ...CORPORATE_GIFTS_GALLERY];
  const allEn = [...EN_DTF_WORK_GALLERY, ...EN_CORPORATE_GIFTS_GALLERY];
  // Clients and brands visible on the photographed items, and the names in
  // their portfolio_items alt_text.
  const CLIENT_NAMES =
    /epam|lexus|ლექსუს|freonall|nemiroff|ნემიროფ|tornike|თორნიკე|caparol|კაპაროლ|skitek|\btek\b|\bally\b|competento|კომპეტენტო|josera|cooner|ენების ლაბ|ენერგეტიკ|სასწავლო ცენტრ|dinamo|დინამო|zagreb|ზაგრებ|ლილუ/i;

  it("DTF: one gallery section right after „რა არის DTF ბეჭდვა“, 8 photos", () => {
    expect(galleryOf(dtf)).toHaveLength(1);
    expect(dtf.sections[0].h2).toBe("რა არის DTF ბეჭდვა");
    expect(dtf.sections[1].h2).toBe("DTF ბეჭდვის ნამუშევრები");
    expect(dtf.sections[1].gallery).toBe(DTF_WORK_GALLERY);
    expect(DTF_WORK_GALLERY.map((i) => i.src)).toEqual([
      "/portfolio/dtf/shavi-hudi-dzaghlis-foto-zurgze.webp",
      "/portfolio/dtf/tetri-maisuri-datunias-ilustracia.webp",
      "/portfolio/dtf/hudebi-feradi-ilustraciebit-zurgze.webp",
      "/portfolio/dtf/tetri-maisurebi-sakhlebis-ilustracia.webp",
      "/portfolio/dtf/shavi-maisurebi-feradi-tsartsera.webp",
      "/portfolio/dtf/shavi-maisuri-feris-gadasvla.webp",
      "/portfolio/dtf/shavi-maisuri-pandas-ilustracia.webp",
      "/portfolio/dtf/muqi-lurji-maisuri-dzaghli-kata.webp",
    ]);
    // A photo print, illustrations and a colour gradient are all shown.
    expect(DTF_WORK_GALLERY.some((i) => i.alt.includes("ფოტო"))).toBe(true);
    expect(DTF_WORK_GALLERY.filter((i) => i.alt.includes("ილუსტრაცი")).length).toBeGreaterThanOrEqual(4);
    expect(DTF_WORK_GALLERY.some((i) => i.alt.includes("გადას"))).toBe(true);
    // The stock photos at the top stay as they were.
    expect(dtf.images?.map((i) => i.src)).toEqual(["/showroom/tee-black-front.webp", "/showroom/hoodie-gray-front.webp"]);
  });

  it("corporate gifts: one gallery section right after the first one, 8 photos, hoodies first", () => {
    expect(galleryOf(corp)).toHaveLength(1);
    expect(corp.sections[0].h2).toBe("რა შეიძლება იყოს კორპორატიული საჩუქრები");
    expect(corp.sections[1].h2).toBe("ჩვენ მიერ დამზადებული კორპორატიული საჩუქრები");
    expect(corp.sections[1].gallery).toBe(CORPORATE_GIFTS_GALLERY);
    expect(CORPORATE_GIFTS_GALLERY.map((i) => i.src)).toEqual([
      "/portfolio/corporate/iisferi-hudebi-logo-mkerdze-zurgze.webp",
      "/portfolio/corporate/korporatiuli-nakrebi-polo-hudi-chanta.webp",
      "/portfolio/corporate/shavi-hudebi-logo-mkerdze-zurgze.webp",
      "/portfolio/corporate/lurji-elviani-hudebi-logo.webp",
      "/portfolio/corporate/shavi-natsrisferi-poloebi-logo.webp",
      "/portfolio/corporate/poloebi-logo-tanamshromlis-sakheli.webp",
      "/portfolio/corporate/maisurebi-sami-feri-logo.webp",
      "/portfolio/corporate/shavi-kepi-logo.webp",
    ]);
    const alts = CORPORATE_GIFTS_GALLERY.map((i) => i.alt);
    expect(alts[0]).toMatch(/ჰუდ/);
    expect(alts.filter((a) => /ჰუდ/.test(a)).length).toBeGreaterThanOrEqual(3);
    for (const item of [/პოლო/, /მაისურ/, /კეპ/, /ჩანთ/]) expect(alts.some((a) => item.test(a)), String(item)).toBe(true);
    // The intro, H1, title and the top photos are unchanged.
    expect(corp.h1).toBe("კორპორატიული საჩუქრები ლოგოთი");
    expect(corp.seo.title).toBe("კორპორატიული საჩუქრები და ბრენდირება ლოგოთი | maika.ge");
  });

  it("files: WebP 960×1200 in public/portfolio/{dtf,corporate}/, small", () => {
    let total = 0;
    for (const img of all) {
      expect(img.src).toMatch(/^\/portfolio\/(dtf|corporate)\/[a-z0-9-]+\.webp$/);
      const buf = readFileSync(path.join(ROOT, "public", img.src));
      total += buf.length;
      expect(buf.length, img.src).toBeLessThan(300 * 1024);
      expect(webpSize(buf), img.src).toEqual({ width: 960, height: 1200 });
      expect({ width: img.width, height: img.height }).toEqual({ width: 960, height: 1200 });
    }
    expect(new Set(all.map((i) => i.src)).size).toBe(16);
    expect(total).toBeLessThan(2.5 * 1024 * 1024);
  });

  it("Georgian alt texts: unique, specific, no client names, no price, owner's wording", () => {
    expect(new Set(all.map((i) => i.alt)).size).toBe(all.length);
    for (const { alt } of all) {
      expect(alt.trim().length, alt).toBeGreaterThan(30);
      expect(alt).toMatch(/[ა-ჰ]/);
      expect(alt).toMatch(/მაისურ|ჰუდ|პოლო|კეპ/);
      expect(alt).not.toMatch(CLIENT_NAMES);
      expect(alt).not.toMatch(/[Ѐ-ӿ]/);
      for (const w of alt.match(/[A-Za-z][A-Za-z0-9]*/g) ?? []) expect(["DTF"], `"${w}" in: ${alt}`).toContain(w);
      expect(alt).not.toMatch(/₾|ლარ/);
      expect(containsPrice(alt)).toBe(false);
      expect(alt).not.toContain("ტანსაცმელზე");
      expect(alt).not.toContain("ნარეცხი");
    }
    for (const p of [dtf, corp]) {
      for (const s of galleryOf(p)) {
        const text = `${s.h2} ${s.body}`;
        expect(text).not.toMatch(CLIENT_NAMES);
        expect(text).not.toMatch(/₾|ლარ|ტანსაცმელზე|ნარეცხი/);
      }
    }
  });

  it("EN twins: same photos in the same place, English alts", () => {
    expect(EN_DTF_WORK_GALLERY.map((i) => i.src)).toEqual(DTF_WORK_GALLERY.map((i) => i.src));
    expect(EN_CORPORATE_GIFTS_GALLERY.map((i) => i.src)).toEqual(CORPORATE_GIFTS_GALLERY.map((i) => i.src));
    expect(enDtf.sections[0].h2).toBe("What is DTF printing");
    expect(enDtf.sections[1].gallery).toBe(EN_DTF_WORK_GALLERY);
    expect(enCorp.sections[0].h2).toBe("What we brand");
    expect(enCorp.sections[1].gallery).toBe(EN_CORPORATE_GIFTS_GALLERY);
    for (const p of Object.values(EN_PAGES)) {
      if (p === enDtf || p === enCorp) continue;
      expect(galleryOf(p), p.path).toHaveLength(0);
    }
    expect(new Set(allEn.map((i) => i.alt)).size).toBe(allEn.length);
    for (const { alt } of allEn) {
      expect(alt.length, alt).toBeGreaterThan(30);
      expect(alt).not.toMatch(/[ა-ჰ]/);
      expect(alt).not.toMatch(CLIENT_NAMES);
      expect(alt).toMatch(/T-shirt|hoodie|polo|cap/i);
    }
  });

  it("static HTML (KA and EN): the gallery's <img> tags", () => {
    for (const p of [dtf, corp, enDtf, enCorp]) {
      const html = servicePageHtml(p, { esc, link, style });
      const imgs = p.sections.flatMap((s) => s.gallery ?? []);
      expect(imgs).toHaveLength(8);
      for (const img of imgs) {
        expect(html).toContain(
          `<li><img src="${img.src}" alt="${esc(img.alt)}" width="960" height="1200" loading="lazy" decoding="async" style="">`,
        );
      }
      expect(html.match(/data-service-gallery/g)).toHaveLength(1);
    }
  });

  it("JSON-LD: Service.image lists the 8 photos (absolute), KA and EN", () => {
    const [ds] = serviceSchemas(dtf) as [{ image?: string[] }];
    expect(ds.image).toEqual(DTF_WORK_GALLERY.map((i) => `https://maika.ge${i.src}`));
    const [cs] = serviceSchemas(corp) as [{ image?: string[] }];
    expect(cs.image).toEqual(CORPORATE_GIFTS_GALLERY.map((i) => `https://maika.ge${i.src}`));
    const [eds] = enSchemas(enDtf) as [{ image?: string[] }];
    expect(eds.image).toEqual(DTF_WORK_GALLERY.map((i) => `https://maika.ge${i.src}`));
    const [ecs] = enSchemas(enCorp) as [{ image?: string[] }];
    expect(ecs.image).toEqual(CORPORATE_GIFTS_GALLERY.map((i) => `https://maika.ge${i.src}`));
    // Other English service pages keep their schema without an image (the hub's LocalBusiness is not a Service).
    for (const p of Object.values(EN_PAGES)) {
      if (p === enDtf || p === enCorp || !p.serviceType) continue;
      expect("image" in (enSchemas(p)[0] as object), p.path).toBe(false);
    }
  });

  it("live (KA): both pages render the 8 photos lazily; a tap opens the viewer", async () => {
    for (const [p, gallery, h2] of [
      [dtf, DTF_WORK_GALLERY, "DTF ბეჭდვის ნამუშევრები"],
      [corp, CORPORATE_GIFTS_GALLERY, "ჩვენ მიერ დამზადებული კორპორატიული საჩუქრები"],
    ] as const) {
      const { unmount } = render(
        <HelmetProvider>
          <MemoryRouter initialEntries={[p.path]}>
            <ServicePage slug={p.slug} />
          </MemoryRouter>
        </HelmetProvider>,
      );
      expect(screen.getByRole("heading", { level: 2, name: h2 })).toBeInTheDocument();
      for (const img of gallery) {
        const el = screen.getByAltText(img.alt);
        expect(el).toHaveAttribute("src", img.src);
        expect(el).toHaveAttribute("loading", "lazy");
        expect(el).toHaveAttribute("width", "960");
      }
      fireEvent.click(screen.getByRole("button", { name: gallery[1].alt }));
      const dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent(`2 / ${gallery.length}`);
      expect(screen.getByRole("button", { name: "დახურვა" })).toBeInTheDocument();
      unmount();
    }
  });

  it("live (EN): the gallery renders with English viewer labels", async () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[enCorp.path]}>
          <EnPage path={enCorp.path} />
        </MemoryRouter>
      </HelmetProvider>,
    );
    for (const img of EN_CORPORATE_GIFTS_GALLERY) expect(screen.getByAltText(img.alt)).toHaveAttribute("src", img.src);
    fireEvent.click(screen.getByRole("button", { name: EN_CORPORATE_GIFTS_GALLERY[0].alt }));
    await screen.findByRole("dialog");
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Next photo" }).length).toBeGreaterThan(0);
  });
});

// ── /corporate ↔ /korporatiuli-sachukrebi: body links, titles unchanged ─────

describe("corporate cannibalisation: cross-links in the body", () => {
  it("/corporate links to /korporatiuli-sachukrebi with „კორპორატიული საჩუქრები“ in a text section (live data and static HTML)", () => {
    const links = CORPORATE_COPY.sections.map((s) => s.link).filter(Boolean);
    expect(links).toContainEqual({ href: "/korporatiuli-sachukrebi", label: "კორპორატიული საჩუქრები" });
    // No services block passed: the link is in the page's own text sections.
    const html = corporatePage({ CORPORATE_SEO: { title: "", description: "" }, CORPORATE_COPY, CORPORATE_SCHEMAS: [] }, { esc, link, style }, "").rootHtml;
    expect(html).toContain('<a href="/korporatiuli-sachukrebi">კორპორატიული საჩუქრები</a>');
    // Its own title and H1 still target „მაისურების ბრენდირება“, not the gifts phrase.
    expect(CORPORATE_H1).toBe("მაისურების ბრენდირება კომპანიის ლოგოთი");
    expect(CORPORATE_SEO.title).toBe("მაისურების ბრენდირება ლოგოთი — ჰუდები, საჩუქრები | Maika.ge");
  });

  it("/korporatiuli-sachukrebi links to /corporate with „მაისურების ბრენდირება ლოგოთი“ in a section body", () => {
    const corp = SERVICE_PAGES["korporatiuli-sachukrebi"];
    const sectionLinks = corp.sections.flatMap((s) => s.links ?? []);
    expect(sectionLinks).toContainEqual({ href: "/corporate", label: "მაისურების ბრენდირება ლოგოთი" });
    expect(servicePageHtml(corp, { esc, link, style })).toContain('<a href="/corporate">მაისურების ბრენდირება ლოგოთი</a>');
  });
});

// ── /sportuli-formebi ↔ /fekhburtis-formebi, /kalatburtis-formebi ──────────

describe("kits cannibalisation: hub = overview, dedicated pages = football / basketball", () => {
  const hub = SERVICE_PAGES["sportuli-formebi"];
  const football = SERVICE_PAGES["fekhburtis-formebi"];
  const basketball = SERVICE_PAGES["kalatburtis-formebi"];
  const FOOTBALL_LINK = { href: "/fekhburtis-formebi", label: "ფეხბურთის ფორმები" };
  const BASKETBALL_LINK = { href: "/kalatburtis-formebi", label: "კალათბურთის ფორმები" };
  const HUB_LINK = { href: "/sportuli-formebi", label: "სპორტული ფორმები გვარით და ნომრით" };
  const sectionLinks = (p: ServicePageCopy) => p.sections.flatMap((s) => s.links ?? []);

  it("titles and H1s are unchanged", () => {
    expect(hub.seo.title).toBe("სპორტული ფორმები გვარით და ნომრით | maika.ge");
    expect(hub.h1).toBe("სპორტული ფორმები გვარით და ნომრით");
    expect(football.seo.title).toBe("ფეხბურთის ფორმები გუნდისთვის — გვარით და ნომრით | maika.ge");
    expect(football.h1).toBe("ფეხბურთის ფორმები გუნდისთვის");
    expect(basketball.seo.title).toBe("კალათბურთის ფორმები — მაისური, შორტი, ნომერი | maika.ge");
    expect(basketball.h1).toBe("კალათბურთის ფორმები გუნდისთვის");
  });

  it("hub description is the overview: names / numbers, football or basketball as a choice, no football-kit claim", () => {
    const d = hub.seo.description;
    expect(d).not.toContain("ფეხბურთის და კალათბურთის ფორმების შეკერვა");
    expect(d).not.toContain("ფორმების შეკერვა");
    expect(d).toContain("გვარი და ნომერი");
    expect(d).toContain("ფეხბურთის ან კალათბურთის");
    expect(d).toContain("10–12 კომპლექტიდან");
    expect(d.length).toBeLessThanOrEqual(155);
    expect(source("public/llms.txt")).toContain(`(https://maika.ge/sportuli-formebi): ${d}`);
  });

  it("hub: two choice cards with the exact anchors right after the hero links (live and static), no football / basketball H2", () => {
    expect(hub.choices?.map(({ href, label }) => ({ href, label }))).toEqual([FOOTBALL_LINK, BASKETBALL_LINK]);
    for (const c of hub.choices ?? []) expect(c.text).toMatch(/[ა-ჰ]/);
    // The deep per-sport sections are gone from the hub; the cards carry the links.
    expect(hub.sections.some((s) => /ფეხბურთ|კალათბურთ/.test(s.h2))).toBe(false);
    // No kit photo gallery on the hub.
    expect(hub.sections.some((s) => s.gallery)).toBe(false);
    // Static file: both anchors, before the photos and the first section.
    const html = servicePageHtml(hub, { esc, link, style });
    const firstH2 = html.indexOf(`>${esc(hub.sections[0].h2)}</h2>`);
    for (const l of [FOOTBALL_LINK, BASKETBALL_LINK]) {
      const at = html.indexOf(link(l.href, l.label));
      expect(at, l.href).toBeGreaterThan(-1);
      expect(at, l.href).toBeLessThan(firstH2);
      expect(at, l.href).toBeLessThan(html.indexOf(hub.images![0].src));
    }
  });

  it("hub live page: the cards render as links with the exact anchors", () => {
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[hub.path]}>
          <ServicePage slug="sportuli-formebi" />
        </MemoryRouter>
      </HelmetProvider>,
    );
    for (const l of [FOOTBALL_LINK, BASKETBALL_LINK]) {
      const a = screen.getAllByRole("link", { name: l.label }).find((x) => x.getAttribute("href") === l.href);
      expect(a, l.href).toBeTruthy();
    }
    for (const c of hub.choices ?? []) expect(screen.getByText(c.text)).toBeInTheDocument();
  });

  it("dedicated pages link back up to the hub and to each other once, in the body", () => {
    expect(sectionLinks(football)).toContainEqual(HUB_LINK);
    expect(sectionLinks(basketball)).toContainEqual(HUB_LINK);
    expect(sectionLinks(football).filter((l) => l.href === BASKETBALL_LINK.href)).toEqual([BASKETBALL_LINK]);
    expect(sectionLinks(basketball).filter((l) => l.href === FOOTBALL_LINK.href)).toEqual([FOOTBALL_LINK]);
    for (const p of [football, basketball]) {
      expect(servicePageHtml(p, { esc, link, style })).toContain(link(HUB_LINK.href, HUB_LINK.label));
    }
    // No H2 on one sport's page names the other sport.
    expect(football.sections.some((s) => s.h2.includes("კალათბურთ"))).toBe(false);
    expect(basketball.sections.some((s) => s.h2.includes("ფეხბურთ"))).toBe(false);
  });

  it("every hub fact is still on the dedicated pages (nothing lost)", () => {
    for (const p of [football, basketball]) {
      const t = pageTexts(p).join("\n");
      for (const w of ["10–12 კომპლექტიდან", "FLEX", "DTF", "ბავშვებისთვის", "ზოლიან", "გრადიენტ", "ცნობილი კლუბებისა", "მოიტანე"]) {
        expect(t, `${p.path}: ${w}`).toContain(w);
      }
    }
  });
});
