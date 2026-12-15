// Service landing pages — /maisurebze-bechdva (printing), /sportuli-formebi
// (team kits) and the phase-2 pages (football / basketball kits, DTF, screen
// printing, embroidery, mugs, corporate gifts, Georgian-text tees) and the
// phase-3 pages (phone cases, tote bags, vests / raincoats): title,
// description, every visible text, the FAQ and the JSON-LD.
//
// ONE SOURCE for the live page (pages/ServicePage.tsx) and the static
// prerender (scripts/prerender.mjs → dist/<slug>/index.html, which loads this
// module through scripts/lib/appModules.mjs). Never retype a string from here.
//
// Prices are NOT typed in this file: product prices come from pricing.ts
// through lib/landingPrice.ts fromPrice (the same "from" price the product
// landing hero shows), courier prices from faqContent.ts FAQ_DELIVERY_PRICES
// (a mirror of OrderDialog's, guarded by src/test/faqPrices.test.tsx), the
// lead time from LEAD_TIME_KA. src/test/servicePages.test.ts fails on any
// digit typed next to ₾ in this file. A price that cannot be computed drops
// its line — never a placeholder.
//
// Facts: owner-confirmed for this page (print methods, A3 maximum, printing
// on a brought item, team-kit minimum and limits). Partner brands: Dinamo and
// Nike only; everyone else stays generic.
import {
  FRONT_ONLY_PRODUCTS,
  HIDDEN_PRODUCTS,
  PRODUCTS,
  SUB_PRODUCTS,
  TEMP_UNAVAILABLE_PRODUCTS,
  type ProductType,
} from "@/lib/catalog";
import { fromPrice } from "@/lib/landingPrice";
import { calculatePrice, getBackPrintExtras } from "@/lib/pricing";
import { LEAD_TIME_KA } from "@/lib/leadTime";
import { FAQ_DELIVERY_PRICES, type FaqItem } from "@/lib/faqContent";
import { buildServiceSchemas, SERVICE_CONTACT } from "@/lib/serviceSchema";
import { SITE_URL } from "@/lib/seoSchemas";
import {
  SERVICE_LINKS,
  SERVICE_PAGE_NAMES,
  SERVICE_PAGE_SLUGS,
  SERVICES_HEADING,
  type ServicePageSlug,
} from "@/lib/serviceRouteSlugs";

export { SERVICE_CONTACT, SERVICE_LINKS, SERVICES_HEADING };

export interface ServiceLink {
  href: string;
  label: string;
}

/** A photo on the page: a file under public/, its Georgian alt text and its pixel size. */
export interface ServiceImage {
  src: string;
  alt: string;
  width: number;
  height: number;
}

/** A bold term, " — ", then the text (same shape as LandingCopyBullet). */
export interface ServiceBullet {
  term: string;
  text: string;
}

/** A small data table (<table>): column headings and rows of plain-text cells. */
export interface ServiceTable {
  head: string[];
  rows: string[][];
}

export interface ServiceSection {
  /** Anchor id on the <section> (live page and static file), e.g. "prices" → /maisurebze-bechdva#prices. */
  id?: string;
  h2: string;
  /** Paragraph before any list. */
  body?: string;
  /** Table after the paragraph, before any list. */
  table?: ServiceTable;
  /**
   * Photo gallery of real finished work after the paragraph (and table),
   * before any list: a grid of same-ratio tiles, lazy-loaded, explicit size.
   * Files under public/portfolio/; alt texts never name a client.
   */
  gallery?: ServiceImage[];
  bullets?: ServiceBullet[];
  /** Numbered steps (<ol>). */
  steps?: string[];
  /** Paragraph after the list(s). */
  note?: string;
  links?: ServiceLink[];
}

/** A choice card: the link (its label is the exact anchor text) and one line under it. */
export interface ServiceChoice extends ServiceLink {
  text: string;
}

export interface ServicePageCopy {
  slug: ServicePageSlug;
  path: string;
  seo: { title: string; description: string };
  /** Breadcrumb / link label for this page. */
  name: string;
  h1: string;
  intro: string;
  /** Call-to-action row right under the intro. */
  heroLinks: ServiceLink[];
  /**
   * Choice cards right after the hero links, before the photos — a hub page
   * pointing to its dedicated pages (/sportuli-formebi → football / basketball).
   */
  choices?: ServiceChoice[];
  /** Photos shown after the hero links (lazy-loaded, explicit size). */
  images?: ServiceImage[];
  sections: ServiceSection[];
  faqHeading: string;
  faq: FaqItem[];
  cta: { h2: string; body: string; links: ServiceLink[] };
  /** schema.org Service.serviceType */
  serviceType: string;
}

// ── Shared facts ────────────────────────────────────────────────────────────

/** Showroom line — the address /contact shows, in the wording the owner uses. */
const SHOWROOM_KA = "დინამო არენა, მე-10 კარი (ა. წერეთლის #2, თბილისი)";

/** "{amount} ₾" — LandingHero's price format. */
const lari = (amount: number): string => `${amount} ₾`;

/** fromPrice, or null when it cannot be computed (the line is then left out). */
function priceOf(product: ProductType): number | null {
  try {
    const p = fromPrice(product, null);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

const TSHIRT_FROM = priceOf("T-Shirt");
const HOODIE_FROM = priceOf("Hoodie");

// ── Price table (/maisurebze-bechdva → "ფასები") ────────────────────────────
//
// Every number is the configurator's own: fromPrice(product, brand) is a call
// into calculatePrice with nothing on the back and no Studio surcharge (the
// price card before anything is added), the back-print surcharges come from
// getBackPrintExtras (the size picker's numbers). Nothing is typed here.
//
// Which rows show: exactly what the constructor's picker offers
// (components/ProductConfigPanel.tsx) — catalog.ts PRODUCTS minus
// HIDDEN_PRODUCTS and TEMP_UNAVAILABLE_PRODUCTS, and for each product its
// SUB_PRODUCTS brands (a brandless product is one row). So a paused product
// (Mug until December) or a removed brand drops out, and a new brand appears,
// with no edit here. PRICE_TABLE_LABELS only names the rows and sets their
// order; a brand without a label gets "{product} {brand}" at the end.

/** [row label, catalog product, catalog brand or null for a brandless product]. */
export type PriceTableRow = readonly [label: string, product: ProductType, brand: string | null];

/** Georgian row names, keyed by brand (or by product when it has no brands), in display order. */
const PRICE_TABLE_LABELS: Readonly<Record<string, string>> = {
  "GILDAN": "მაისური GILDAN",
  "GILDAN KIDS": "საბავშვო მაისური GILDAN KIDS",
  "TH": "მაისური TH",
  "Polo": "პოლო მაისური",
  "Sol's": "მაისური Sol's",
  "Khundadze": "მაისური Khundadze",
  "GILDAN HUMMER": "პრემიუმ მაისური GILDAN HUMMER",
  "Oversize": "oversize მაისური",
  "JEL T-Shirt": "მოხარშული ქსოვილის მაისური",
  "GIORDANO": "მაისური GIORDANO",
  "NIKE": "მაისური NIKE",
  "GILDAN Hoodie": "ჰუდი GILDAN",
  "GILDAN KIDS Hoodie": "საბავშვო ჰუდი GILDAN KIDS",
  "JEL Standard Hoodie": "ჰუდი JEL",
  "Premium Washed Hoodie": "მოხარშული ქსოვილის ჰუდი",
  "JEL Standard Zipper": "ელვიანი ჰუდი JEL",
  "JEL Zipper": "ელვიანი მოხარშული ქსოვილის ჰუდი",
  "GILDAN Bomber": "ბომბერი GILDAN",
  "Tote Bag": "ნაჭრის ჩანთა",
  "Cap": "კეპი",
  "Apron": "წინსაფარი",
  "Mug": "ჭიქა",
  "Phone Case": "ტელეფონის ქეისი",
  "Sport Set": "სპორტული კომპლექტი",
};

/** Georgian product names: the fallback label and the front-only sentence. */
const PRODUCT_KA: Readonly<Record<ProductType, { name: string; on: string }>> = {
  "T-Shirt": { name: "მაისური", on: "მაისურზე" },
  "Hoodie": { name: "ჰუდი", on: "ჰუდზე" },
  "Tote Bag": { name: "ნაჭრის ჩანთა", on: "ნაჭრის ჩანთაზე" },
  "Cap": { name: "კეპი", on: "კეპზე" },
  "Apron": { name: "წინსაფარი", on: "წინსაფარზე" },
  "Phone Case": { name: "ტელეფონის ქეისი", on: "ქეისზე" },
  "Mug": { name: "ჭიქა", on: "ჭიქაზე" },
  "Sport": { name: "სპორტული კომპლექტი", on: "სპორტულ კომპლექტზე" },
};

/** Products the constructor's picker offers right now (ProductConfigPanel's own filter). */
export const ORDERABLE_PRODUCTS: readonly ProductType[] = PRODUCTS.map((p) => p.type).filter(
  (t) => !HIDDEN_PRODUCTS.has(t) && !TEMP_UNAVAILABLE_PRODUCTS.has(t),
);

/**
 * Mugs are on sale (the constructor offers them). While "Mug" is in
 * TEMP_UNAVAILABLE_PRODUCTS (the shop has no mugs) every customer-facing "print
 * it on a mug / order a mug" line on the general pages drops out, and comes back
 * on its own when the pause flag is removed. The dedicated /chiqaze-bechdva page
 * stays (catalog.ts: the mug route, its SEO and its service page are kept).
 */
export const MUG_ORDERABLE: boolean = ORDERABLE_PRODUCTS.includes("Mug");
/** The item when mugs are on sale, otherwise nothing (for lists of lines / links). */
const ifMug = <T>(item: T): T[] => (MUG_ORDERABLE ? [item] : []);

/** Every orderable product + brand as a table row: labelled ones in label order, then any new brand. */
export const PRICE_TABLE_ROWS: readonly PriceTableRow[] = (() => {
  const candidates: [ProductType, string | null][] = ORDERABLE_PRODUCTS.flatMap((product) => {
    const brands = SUB_PRODUCTS[product] ?? [];
    return brands.length > 0 ? brands.map((b): [ProductType, string | null] => [product, b]) : [[product, null]];
  });
  const order = Object.keys(PRICE_TABLE_LABELS);
  const rank = (key: string) => (order.includes(key) ? order.indexOf(key) : order.length);
  return candidates
    .map(([product, brand]): PriceTableRow => {
      const key = brand ?? product;
      return [PRICE_TABLE_LABELS[key] ?? `${PRODUCT_KA[product].name} ${key}`, product, brand];
    })
    .sort((a, b) => rank(a[2] ?? a[1]) - rank(b[2] ?? b[1]));
})();

/** fromPrice for a row, or null when it cannot be computed (the row is then left out). */
function rowPrice([, product, brand]: PriceTableRow): number | null {
  try {
    const p = fromPrice(product, brand);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

/** "{label}" / "{price} ₾" rows; an unpriceable row is left out, never a placeholder. */
export const PRICE_TABLE: ServiceTable = {
  head: ["მოდელი", "ფასი ბეჭდვით"],
  rows: PRICE_TABLE_ROWS.flatMap((row) => {
    const p = rowPrice(row);
    return p === null ? [] : [[row[0], lari(p)]];
  }),
};

/** "კეპზე, წინსაფარზე და ქეისზე" — the orderable products with one printable side. */
const FRONT_ONLY_ON_KA: string = (() => {
  const names = ORDERABLE_PRODUCTS.filter((t) => FRONT_ONLY_PRODUCTS.has(t)).map((t) => PRODUCT_KA[t].on);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} და ${names[names.length - 1]}` : (names[0] ?? "");
})();

/**
 * The back-print surcharges (small lettering / big print) — ONE pair when every
 * priced row that has a back charges the same, else null and the page states
 * no surcharge at all (it would then need per-row numbers).
 */
export const BACK_PRINT_EXTRAS: { small: number; big: number } | null = (() => {
  let pair: { small: number; big: number } | null = null;
  for (const row of PRICE_TABLE_ROWS) {
    if (rowPrice(row) === null) continue;
    const [, product, brand] = row;
    const extras = getBackPrintExtras(product, brand ?? product);
    if (!extras) continue;
    if (pair && (pair.small !== extras.small || pair.big !== extras.big)) return null;
    pair = extras;
  }
  return pair && pair.small > 0 && pair.big > 0 ? pair : null;
})();

/** GILDAN T-shirt printed on both sides — the checkout total for a small / big back. */
const TSHIRT_BOTH_SIDES: { small: number; big: number } | null = (() => {
  try {
    const small = calculatePrice("T-Shirt", "GILDAN", true, true, false, "small").total;
    const big = calculatePrice("T-Shirt", "GILDAN", true, true, false, "big").total;
    return small > 0 && big > 0 ? { small, big } : null;
  } catch {
    return null;
  }
})();

/** The price table's anchor on /maisurebze-bechdva (and on /en/t-shirt-printing). */
export const PRICES_ANCHOR = "prices";

const COURIER_SENTENCE = `კურიერით ვაწვდით მთელ საქართველოში: თბილისში — ${lari(FAQ_DELIVERY_PRICES.courier_tbilisi)}, რეგიონებში — ${lari(FAQ_DELIVERY_PRICES.courier_outside)}.`;

const DESIGNER_LINK: ServiceLink = { href: "/t-shirt", label: "შექმენი დიზაინი ონლაინ" };
const CORPORATE_LINK: ServiceLink = { href: "/corporate", label: "კორპორატიული შეკვეთა" };
const CONTACT_LINKS: ServiceLink[] = [
  { href: `tel:${SERVICE_CONTACT.phone.tel}`, label: `დაგვირეკე: ${SERVICE_CONTACT.phone.display}` },
  { href: SERVICE_CONTACT.whatsapp, label: "მოგვწერე WhatsApp-ზე" },
  { href: SERVICE_CONTACT.facebook, label: "მოგვწერე Facebook-ზე" },
];

// ── /maisurebze-bechdva ─────────────────────────────────────────────────────

const PRINTING_PRICE_LEAD =
  TSHIRT_FROM !== null
    ? `მაისური ბეჭდვით ${lari(TSHIRT_FROM)}-დან ღირს${HOODIE_FROM !== null ? `, ჰუდი — ${lari(HOODIE_FROM)}-დან` : ""}. `
    : "";

/** The back-print surcharges in one sentence (small lettering / big print), or nothing. */
const BACK_PRINT_SENTENCE = BACK_PRINT_EXTRAS
  ? `ზურგზე პატარა წარწერა ან ლოგო ერთ ცალზე +${lari(BACK_PRINT_EXTRAS.small)} ღირს, დიდი პრინტი — +${lari(BACK_PRINT_EXTRAS.big)}. `
  : "";

/** The two-sided price question — only when the surcharges are known. */
const BACK_PRINT_FAQ: FaqItem[] = BACK_PRINT_EXTRAS
  ? [
      {
        q: "რა ღირს ორმხრივი ბეჭდვა?",
        a: `ზურგზე ბეჭდვა ერთი ცალის ფასს ${lari(BACK_PRINT_EXTRAS.small)}-ით ზრდის, თუ ზურგზე პატარა წარწერა ან ლოგოა, და ${lari(BACK_PRINT_EXTRAS.big)}-ით — თუ დიდი პრინტია.${
          TSHIRT_BOTH_SIDES
            ? ` მაგალითად, მაისური GILDAN ორივე მხარეს ბეჭდვით ${lari(TSHIRT_BOTH_SIDES.small)} ან ${lari(TSHIRT_BOTH_SIDES.big)} ღირს.`
            : ""
        }${FRONT_ONLY_ON_KA ? ` ${FRONT_ONLY_ON_KA} ერთი მხარე იბეჭდება.` : ""}`,
      },
    ]
  : [];

export const PRINTING_PAGE: ServicePageCopy = {
  slug: "maisurebze-bechdva",
  path: "/maisurebze-bechdva",
  seo: {
    title: "მაისურებზე ბეჭდვა თბილისში — ფასები, 1–3 დღე | maika.ge",
    description: `მაისურებზე და ჰუდებზე ბეჭდვა — ფასები მოდელების მიხედვით. DTF და FLEX 1 ცალიდან, შოლკოგრაფია და ქარგვა დიდი რაოდენობისთვის. მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["maisurebze-bechdva"],
  h1: "მაისურებზე ბეჭდვა თბილისში",
  intro: `maika.ge-ზე მაისურის დაბეჭდვა ერთი ცალიდანაც შეგიძლია — შენი ფოტოთი, ლოგოთი, წარწერით ან ხელოვნური ინტელექტით შექმნილი დიზაინით. 15 წელია ვკერავთ და ვბეჭდავთ თბილისში. შეკვეთა მზადდება ${LEAD_TIME_KA}ში, მიწოდება მთელ საქართველოშია.`,
  heroLinks: [DESIGNER_LINK, CORPORATE_LINK],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "თეთრი მაისური — მასზე შენს ფოტოს, ლოგოს ან წარწერას დავბეჭდავთ", width: 646, height: 948 },
    { src: "/showroom/tee-black-front.webp", alt: "შავი მაისური ბეჭდვისთვის — DTF ბეჭდვა ერთი ცალიდან", width: 660, height: 942 },
  ],
  sections: [
    {
      h2: "ბეჭდვის მეთოდები",
      body: "მეთოდს დიზაინისა და რაოდენობის მიხედვით ვარჩევთ. თუ არ იცი, რომელი გჭირდება, მოგვწერე და გირჩევთ.",
      bullets: [
        {
          term: "DTF ბეჭდვა",
          text: "ნებისმიერი ფერი, ფოტო და დეტალური დიზაინი, ერთი ცალიდანაც. ფერი ნათელია და პრინტი რეცხვას უძლებს. საიტიდან შეკვეთილი ნივთი DTF-ით იბეჭდება.",
        },
        { term: "შოლკოგრაფია", text: "დიდი ტირაჟისთვის: რაც მეტია რაოდენობა, მით იაფია ერთი ცალი." },
        { term: "თერმული ბეჭდვა (FLEX)", text: "გვარები, ნომრები და მარტივი ერთფეროვანი ლოგოები." },
        { term: "ქარგვა", text: "დიდი რაოდენობისთვის. პრემიუმ იერი პოლოებზე, ჰუდებზე და კეპებზე." },
      ],
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
        { href: "/logos-kargva", label: "ლოგოს ქარგვა" },
        { href: "/maisurebis-bechdva-erti-tsalidan", label: "მაისურების ბეჭდვა ერთი ცალიდან" },
      ],
    },
    {
      h2: "რაზე ვბეჭდავთ",
      body: `მაისურებზე (მათ შორის პოლოებზე, oversize და საბავშვო მოდელებზე), ჰუდებზე, ელვიან ჰუდებზე და ბომბერებზე, კეპებზე, ნაჭრის ჩანთებზე, ${MUG_ORDERABLE ? "წინსაფრებზე, ჭიქებზე" : "წინსაფრებზე"} და ტელეფონის ქეისებზე.`,
      links: [
        { href: "/t-shirt", label: "მაისურები" },
        { href: "/t-shirt/polo", label: "პოლო მაისურები" },
        { href: "/hoodie", label: "ჰუდები" },
        { href: "/hoodie/jel-zipper", label: "ელვიანი ჰუდები" },
        { href: "/hoodie/gildan-bomber", label: "ბომბერები" },
        { href: "/cap", label: "კეპები" },
        { href: "/tote-bag", label: "ნაჭრის ჩანთები" },
        { href: "/apron", label: "წინსაფრები" },
        ...ifMug({ href: "/mug", label: "ჭიქები" }),
        { href: "/phone-case", label: "ტელეფონის ქეისები" },
      ],
    },
    {
      id: PRICES_ANCHOR,
      h2: "ფასები",
      body: "მაისურზე ბეჭდვის ფასი მოდელზეა დამოკიდებული. ცხრილში ერთი ცალის ფასია: ნივთი და ცალმხრივი A4 ბეჭდვა წინა მხარეს.",
      table: PRICE_TABLE,
      bullets: BACK_PRINT_EXTRAS
        ? [
            { term: "ზურგზე პატარა წარწერა ან ლოგო", text: `+${lari(BACK_PRINT_EXTRAS.small)} ერთ ცალზე` },
            { term: "ზურგზე დიდი პრინტი", text: `+${lari(BACK_PRINT_EXTRAS.big)} ერთ ცალზე` },
          ]
        : undefined,
      note: "ზუსტ ჯამს კონსტრუქტორი მაშინვე გაჩვენებს. დიდ რაოდენობაზე ფასდაკლებაა — ფასს შეკვეთის დეტალების მიხედვით დაგითვლით.",
      links: [DESIGNER_LINK, { href: "/faq", label: "ყველა ფასი — ხშირი კითხვები" }],
    },
    {
      h2: "როგორ შევუკვეთო",
      steps: [
        "ატვირთე ფოტო ან ლოგო, დაწერე ტექსტი, ან აღწერე იდეა და AI დიზაინს უფასოდ შეგიქმნის.",
        "აირჩიე ნივთი, ბრენდი, ფერი და ზომა — როგორ გამოჩნდება, ეკრანზევე ნახავ.",
        "გადაიხადე ონლაინ, ან მოდი შოურუმში და შეუკვეთე ადგილზე.",
      ],
      links: [DESIGNER_LINK],
    },
    {
      h2: "ფაილის მომზადება",
      body: "საუკეთესო შედეგისთვის ატვირთე მაღალი გარჩევადობის ფოტო, ლოგო კი — სასურველია გამჭვირვალე ფონით (PNG). თუ ლოგო მხოლოდ დაბალი ხარისხით გაქვს ან ფაილი არ გაქვს საერთოდ, მოგვწერე და მაკეტის მომზადებაში დაგეხმარებით.",
    },
    {
      h2: "მზა დიზაინები ქართული წარწერით",
      body: "საკუთარი დიზაინი არ გაქვს? კატალოგში ასობით მზა დიზაინია: ქართული წარწერები, საქართველოს დროშა და სიმბოლიკა, იუმორი, სპორტი. აირჩიე და დაბეჭდე ნებისმიერ მაისურზე ან ჰუდზე.",
      links: [{ href: "/designs", label: "მზა დიზაინების კატალოგი" }],
    },
    {
      h2: "ვადა და პრინტის ზომა",
      body: `შეკვეთა მზადდება ${LEAD_TIME_KA}ში. კონკრეტული დღისთვის თუ გჭირდება, მოგვწერე და დაგეხმარებით. პრინტის სტანდარტული ზომა A4-ია, მაქსიმალური — A3.`,
    },
    {
      h2: "ბეჭდვა შენს მოტანილ ნივთზე",
      body: "შეგიძლია შენი მაისური ან ჰუდი მოიტანო და მასზე დაგიბეჭდავთ. ქსოვილს ადგილზე ვამოწმებთ — ყველა მასალა ბეჭდვისთვის არ გამოდგება. მოტანილ ნივთზე პასუხისმგებლობას ვერ ვიღებთ.",
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: `${COURIER_SENTENCE} შეკვეთის აღება შოურუმშიც შეიძლება: ${SHOWROOM_KA}.`,
      links: [{ href: "/contact", label: "მისამართი და სამუშაო საათები" }],
    },
    {
      h2: "კომპანიებისა და გუნდებისთვის",
      body: "ბრენდირებული მაისურები, ჰუდები და კეპები კომპანიის ლოგოთი, 10 ცალიდან ფასდაკლებით. ვართ დინამო თბილისის ოფიციალური პარტნიორი, ვთანამშრომლობთ Nike-ის ოფიციალურ წარმომადგენლობასთან საქართველოში და ცნობილი ბრენდების ადგილობრივ წარმომადგენლობებთან.",
      links: [CORPORATE_LINK, { href: "/sportuli-formebi", label: "სპორტული ფორმები გვარით და ნომრით" }, { href: "/portfolio", label: "ჩვენი ნამუშევრები" }],
    },
  ],
  faqHeading: "ხშირი კითხვები ბეჭდვაზე",
  faq: [
    {
      q: "რა ღირს მაისურზე ბეჭდვა?",
      a: `${PRINTING_PRICE_LEAD}ფასში შედის ნივთი და ცალმხრივი A4 ბეჭდვა. ${BACK_PRINT_SENTENCE}ზუსტი ფასი მოდელზეა დამოკიდებული და კონსტრუქტორში მაშინვე ჩანს.`,
    },
    ...BACK_PRINT_FAQ,
    {
      q: "ერთი ცალის დაბეჭდვაც შეიძლება?",
      a: "დიახ. DTF ბეჭდვით ერთ ცალსაც ვბეჭდავთ — ფოტოსაც და ნებისმიერ ფერად დიზაინსაც. 10 ცალიდან ფასდაკლებაა.",
    },
    {
      q: "რამდენ ხანში მზადდება შეკვეთა?",
      a: `${LEAD_TIME_KA}. დიდ ტირაჟზე, შოლკოგრაფიასა და ქარგვაზე ვადა რაოდენობაზეა დამოკიდებული და შეკვეთისას შეგითანხმებთ.`,
    },
    {
      q: "ფოტოს დაბეჭდვა მაისურზე შეიძლება?",
      a: "დიახ. ატვირთე ფოტო კონსტრუქტორში — DTF ბეჭდვა ფოტოს ფერებს და დეტალებს კარგად გადმოსცემს. რაც უკეთესი ხარისხისაა ფაილი, მით სუფთაა პრინტი.",
    },
    {
      q: "რა ზომის პრინტი შეიძლება?",
      a: "სტანდარტული ზომა A4-ია, მაქსიმალური — A3.",
    },
    {
      q: "ჩემს მოტანილ მაისურზე დამიბეჭდავთ?",
      a: "დიახ. ქსოვილს ადგილზე ვამოწმებთ, რომ ბეჭდვისთვის გამოდგეს. მოტანილ ნივთზე პასუხისმგებლობას ვერ ვიღებთ.",
    },
    {
      q: "ლოგოსთვის რომელი მეთოდი ჯობია?",
      a: "მცირე რაოდენობაზე და ფერად ლოგოზე — DTF, დიდ ტირაჟზე — შოლკოგრაფია ან ქარგვა, გვარებსა და ნომრებზე — FLEX. მოგვწერე და მეთოდს ერთად შევარჩევთ.",
    },
  ],
  cta: {
    h2: "დაიწყე ახლავე",
    body: "შექმენი დიზაინი საიტზე და შეუკვეთე რამდენიმე წუთში. კომპანიის ან გუნდის შეკვეთისთვის მოგვწერე — ფასს და ვადას შეგითანხმებთ.",
    links: [DESIGNER_LINK, CORPORATE_LINK, ...CONTACT_LINKS],
  },
  serviceType: "მაისურებზე ბეჭდვა",
};

// ── /sportuli-formebi ───────────────────────────────────────────────────────

const KIT_PRICE = "ფასი დამოკიდებულია დიზაინსა და რაოდენობაზე — მოგვწერეთ.";

export const SPORT_KITS_PAGE: ServicePageCopy = {
  slug: "sportuli-formebi",
  path: "/sportuli-formebi",
  seo: {
    title: "სპორტული ფორმები გვარით და ნომრით | maika.ge",
    description:
      "სპორტული ფორმები გუნდისთვის: მაისური, შორტი, ლოგო და თითოეულ მოთამაშეზე გვარი და ნომერი. აირჩიე ფეხბურთის ან კალათბურთის ფორმა. 10–12 კომპლექტიდან.",
  },
  name: SERVICE_PAGE_NAMES["sportuli-formebi"],
  h1: "სპორტული ფორმები გვარით და ნომრით",
  intro:
    "ვკერავთ სპორტულ ფორმებს გუნდებისთვის. კომპლექტში შედის მაისური და შორტი, გუნდის ლოგო, თითოეული მოთამაშის გვარი და ნომერი. ვამზადებთ ზრდასრულებისთვისაც და ნებისმიერი ასაკის ბავშვებისთვისაც. ფეხბურთისა და კალათბურთის ფორმებს ცალკე გვერდები აქვს — დეტალებით და ჩვენ მიერ შეკერილი ფორმების ფოტოებით.",
  heroLinks: CONTACT_LINKS,
  choices: [
    {
      href: "/fekhburtis-formebi",
      label: "ფეხბურთის ფორმები",
      text: "მაისური და შორტი ფეხბურთის გუნდისთვის, ზრდასრული და საბავშვო ზომებით — რეალური შეკვეთების ფოტოებით.",
    },
    {
      href: "/kalatburtis-formebi",
      label: "კალათბურთის ფორმები",
      text: "მაისური და შორტი კალათბურთის გუნდისთვის — გუნდის ფერებში, ლოგოთი, გვარით და ნომრით.",
    },
  ],
  images: [
    { src: "/products/sport/team-kit-black-green.webp", alt: "maika.ge-ზე შეკერილი სპორტული ფორმები — მაისური და შორტი, ზურგზე გვარი და ნომერი", width: 832, height: 1040 },
    { src: "/products/sport/team-kit-yellow.webp", alt: "ყვითელი სპორტული ფორმა გუნდისთვის — მაისური და შორტი ლოგოთი", width: 832, height: 1109 },
  ],
  sections: [
    {
      h2: "რა შედის ფორმაში",
      bullets: [
        { term: "მაისური და შორტი", text: "შენი გუნდის ფერებში, ინდივიდუალური დიზაინით." },
        { term: "გუნდის ლოგო", text: "მაისურზე, დიზაინით შეთანხმებულ ადგილას." },
        { term: "გვარი და ნომერი", text: "თითოეულ მოთამაშეზე ცალ-ცალკე, FLEX ან DTF ბეჭდვით." },
      ],
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "მოგვწერე და გაგვიზიარე იდეა ან უხეში ესკიზი — ფერები, ლოგო, სასურველი სტილი. თუ ესკიზი არ გაქვს, დაგეხმარებით.",
        "ერთად ვათანხმებთ დიზაინს, რაოდენობას და ზომებს.",
        "გამოგვიგზავნი მოთამაშეების გვარებს, ნომრებს და ზომებს.",
        "ვკერავთ და ვბეჭდავთ. ვადა რაოდენობაზეა დამოკიდებული — შეკვეთისას შეგითანხმებთ.",
      ],
    },
    {
      h2: "მინიმალური რაოდენობა",
      body: "გუნდის ფორმებს ვკერავთ 10–12 კომპლექტიდან, ზრდასრულებისთვის და ნებისმიერი ასაკის ბავშვებისთვის.",
    },
    {
      h2: "ფასი და ვადა",
      body: `${KIT_PRICE} ვადაც რაოდენობაზეა დამოკიდებული და შეკვეთისას შეგითანხმებთ.`,
    },
    {
      h2: "რას ვერ ვაკეთებთ",
      body: "ზოლიან ფორმებს და ფორმებს გრადიენტით (ფერის თანდათანობითი გადასვლით) ვერ ვკერავთ. ცნობილი კლუბებისა და ეროვნული ნაკრებების ფორმებს არ ვყიდით და არ ვკერავთ — არც მათ ასლებს ვამზადებთ. ვკერავთ მხოლოდ შენი გუნდის საკუთარ ფორმას.",
    },
    {
      h2: "გვარი და ნომერი შენს ფორმაზე",
      body: "თუ ფორმა უკვე გაქვს, მოიტანე — გვარს და ნომერს FLEX ან DTF ბეჭდვით დაგიტანთ.",
      links: [
        { href: "/gvari-da-nomeri", label: SERVICE_PAGE_NAMES["gvari-da-nomeri"] },
        { href: "/maisurebze-bechdva", label: "მაისურებზე ბეჭდვა — მეთოდები და ვადები" },
      ],
    },
  ],
  faqHeading: "ხშირი კითხვები სპორტულ ფორმებზე",
  faq: [
    {
      q: "რა მინიმალური რაოდენობით კერავთ ფორმებს?",
      a: "10–12 კომპლექტიდან. ერთი კომპლექტი არის მაისური და შორტი ლოგოთი, გვარით და ნომრით.",
    },
    { q: "რა ღირს გუნდის ფორმა?", a: KIT_PRICE },
    {
      q: "რამდენ ხანში მზადდება ფორმები?",
      a: "ვადა რაოდენობაზეა დამოკიდებული. დიზაინისა და რაოდენობის შეთანხმებისას ზუსტ ვადას გეტყვით.",
    },
    {
      q: "ბავშვებისთვისაც კერავთ?",
      a: "დიახ, ნებისმიერი ასაკის ბავშვებისთვის და ზრდასრულებისთვის.",
    },
    {
      q: "რა ტიპის ფორმებს ვერ კერავთ?",
      a: "ზოლიან და გრადიენტიან ფორმებს ვერ ვკერავთ. ცნობილი კლუბებისა და ნაკრებების ფორმებს არ ვყიდით და არ ვკერავთ, არც მათ ასლებს ვამზადებთ.",
    },
    {
      q: "ჩემს ფორმაზე გვარს და ნომერს დამიწერთ?",
      a: "დიახ. მოიტანე ფორმა და გვარს და ნომერს FLEX ან DTF ბეჭდვით დაგიტანთ.",
    },
  ],
  cta: {
    h2: "მოგვწერე შენი გუნდის შესახებ",
    body: "გაგვიზიარე იდეა, რაოდენობა და ზომები — დიზაინს, ფასს და ვადას ერთად შევათანხმებთ.",
    links: [...CONTACT_LINKS, CORPORATE_LINK],
  },
  serviceType: "სპორტული ფორმების შეკერვა",
};

// ── Phase 2 pages: shared facts ─────────────────────────────────────────────
//
// Owner-confirmed facts only (methods, A4 / A3, lead time, showroom, courier
// across Georgia without prices, team-kit minimum and limits, corporate
// paperwork, phone-case models). No price, no lari amount, no corporate
// minimum quantity on any of these pages — servicePages.test.tsx checks.

/** Delivery without courier prices (the phase-2 pages never state an amount). */
const DELIVERY_KA = `კურიერით ვაწვდით მთელ საქართველოში, შეკვეთის აღება კი შოურუმშიც შეიძლება: ${SHOWROOM_KA}.`;
const CONTACT_PAGE_LINK: ServiceLink = { href: "/contact", label: "მისამართი და სამუშაო საათები" };
const BROUGHT_ITEM_KA =
  "შეგიძლია შენი ნივთი მოიტანო და მასზე დაგიბეჭდავთ, თუმცა მოტანილი ნივთის ქსოვილის დაზიანებაზე პასუხისმგებლობას ვერ ვიღებთ.";
const KIT_LIMITS_KA =
  "ზოლიან ფორმებს და ფორმებს გრადიენტით (ფერის თანდათანობითი გადასვლით) ვერ ვკერავთ. ცნობილი კლუბებისა და ეროვნული ნაკრებების ფორმებს არ ვყიდით და არ ვკერავთ — არც მათ ასლებს ვამზადებთ. ვკერავთ მხოლოდ შენი გუნდის საკუთარ ფორმას.";
const PARTNERS_KA =
  "ვართ დინამო თბილისის ოფიციალური პარტნიორი და ვთანამშრომლობთ Nike-ის ოფიციალურ წარმომადგენლობასთან საქართველოში.";

// ── Real-work kit photos (public/portfolio/kits/) ───────────────────────────
//
// Finished kits from real orders, photographed in the showroom (EXIF / GPS
// stripped, cropped to 4:5, 960×1200 WebP). Alt texts describe what is
// visible — colours, shirt / shorts, front / back, surname and number — and
// never name the client company, club or brand on the kit.

const KIT_PHOTO = { width: 960, height: 1200 } as const;
const kitPhoto = (file: string, alt: string): ServiceImage => ({ src: `/portfolio/kits/${file}.webp`, alt, ...KIT_PHOTO });

export const FOOTBALL_KITS_GALLERY: ServiceImage[] = [
  kitPhoto(
    "fekhburtis-forma-tsiteli-gvari-nomeri",
    "maika.ge-ზე შეკერილი წითელი ფეხბურთის მაისური ზურგიდან — თეთრი გვარი, დიდი ნომერი 7 და კომპანიის ლოგო ზედა ნაწილში",
  ),
  kitPhoto(
    "fekhburtis-maisurebi-shavi-tsiteli-nomeri",
    "შავი და წითელი ფეხბურთის მაისურები თეთრი საყელოთი — შავზე მკერდზე კომპანიის ლოგო, წითელზე ზურგზე ნომერი 13 და წარწერა",
  ),
  kitPhoto(
    "fekhburtis-maisurebi-tsiteli-emblema-tsartsera",
    "წითელი ფეხბურთის მაისურები თეთრი საყელოთი და სახელოს კიდეებით — წინ გუნდის ემბლემა მკერდზე, ზურგზე გუნდის სახელი",
  ),
  kitPhoto(
    "fekhburtis-forma-tsiteli-maisuri-tetri-shorti",
    "ფეხბურთის ფორმის კომპლექტი: წითელი მაისური კომპანიის ლოგოთი მკერდზე და თეთრი შორტი წითელი ნომრით 13",
  ),
  kitPhoto(
    "savarjisho-maisurebi-shavi-emblema-gvari",
    "შავი სავარჯიშო მაისურები — წინ გუნდის ემბლემა მკერდზე, ზურგზე მოთამაშის ინიციალი და გვარი თეთრი ასოებით",
  ),
  kitPhoto(
    "fekhburtis-maisurebi-tsiteli-mokle-grdzeli-sakhelo",
    "წითელი მოკლესახელოიანი ფეხბურთის მაისური ნომრით 7 და იმავე ფერის გრძელსახელოიანი მაისური, ორივეზე ლოგო მკერდზე",
  ),
  kitPhoto(
    "fekhburtis-maisuri-muqi-lurji-nomeri",
    "მუქი ლურჯი ფეხბურთის მაისური სამკუთხა საყელოთი და თეთრი გვერდითი ჩასმებით — წინ ინიციალები და თეთრი ნომერი 7",
  ),
  kitPhoto(
    "sabavshvo-fekhburtis-forma-kviteli-nomeri",
    "საბავშვო ფეხბურთის ფორმა: ყვითელი მაისური მუქი ლურჯი ნომრით 5 ზურგზე და მუქი ლურჯი შორტი",
  ),
];

export const BASKETBALL_KITS_GALLERY: ServiceImage[] = [
  kitPhoto(
    "kalatburtis-forma-tetri-shavi",
    "თეთრი კალათბურთის უმკლავო მაისური შავი საყელოთი და გვერდებით, იმავე ფერების შორტით — მკერდზე გუნდის სახელი ქართულად და ლოგოები",
  ),
];

// ── /fekhburtis-formebi ─────────────────────────────────────────────────────

export const FOOTBALL_KITS_PAGE: ServicePageCopy = {
  slug: "fekhburtis-formebi",
  path: "/fekhburtis-formebi",
  seo: {
    title: "ფეხბურთის ფორმები გუნდისთვის — გვარით და ნომრით | maika.ge",
    description:
      "ფეხბურთის ფორმების შეკერვა გუნდისთვის: მაისური, შორტი, ლოგო, გვარი და ნომერი. 10–12 კომპლექტიდან, საბავშვო ზომებითაც. თბილისი, დინამო არენა.",
  },
  name: SERVICE_PAGE_NAMES["fekhburtis-formebi"],
  h1: "ფეხბურთის ფორმები გუნდისთვის",
  intro:
    "ვკერავთ ფეხბურთის ფორმებს სამოყვარულო, სასკოლო, კორპორატიული და საბავშვო გუნდებისთვის. ერთ კომპლექტში შედის მაისური და შორტი, გუნდის ლოგო, თითოეული მოთამაშის გვარი და ნომერი. ფეხბურთის ფორმები მზადდება შენი გუნდის ფერებში და შენს დიზაინზე, ნებისმიერი ზომით — ზრდასრულებისთვისაც და ნებისმიერი ასაკის ბავშვებისთვისაც. ყველაზე ხშირად უკვეთავენ კომპლექტს: მაისური და შორტი, ზურგზე გვარი და ნომერი.",
  heroLinks: CONTACT_LINKS,
  images: [
    { src: "/products/sport/team-kit-black-green.webp", alt: "maika.ge-ზე შეკერილი ფეხბურთის ფორმები — მაისური და შორტი, ზურგზე ქართული გვარი და ნომერი", width: 832, height: 1040 },
    { src: "/products/sport/team-kit-yellow.webp", alt: "ყვითელი ფეხბურთის ფორმა გუნდისთვის — მაისური და შორტი ლოგოთი", width: 832, height: 1109 },
    { src: "/products/sport/team-kit-23.webp", alt: "შავი და მწვანე გუნდის ფორმები ერთნაირი გვარით და ნომრით — მთავარი და სათადარიგო ფორმა", width: 832, height: 1109 },
    { src: "/products/sport/team-kit-navy.webp", alt: "მუქი ლურჯი ფეხბურთის მაისურები ყვითელი ნომრით და გუნდის ემბლემით", width: 832, height: 1109 },
  ],
  sections: [
    {
      h2: "ფეხბურთის ფორმების შეკერვა: რა შედის კომპლექტში",
      bullets: [
        { term: "მაისური და შორტი", text: "შენი გუნდის ფერებში, ინდივიდუალური დიზაინით, ზრდასრული და საბავშვო ზომებით." },
        { term: "გუნდის ლოგო", text: "მაისურზე, დიზაინით შეთანხმებულ ადგილას. ფერად ლოგოს DTF ბეჭდვით ვიტანთ." },
        { term: "გვარი და ნომერი", text: "თითოეულ მოთამაშეზე ცალ-ცალკე, თერმული ბეჭდვით (FLEX) ან DTF-ით." },
      ],
    },
    {
      h2: "ჩვენ მიერ შეკერილი ფორმები",
      body: "ყველა ფოტო ჩვენი რეალური შეკვეთიდანაა: ფორმები გუნდებისთვის, კომპანიებისთვის და ბავშვთა გუნდებისთვის — მაისური და შორტი ლოგოთი, გვარით და ნომრით.",
      gallery: FOOTBALL_KITS_GALLERY,
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "მოგვწერე და გამოგვიგზავნე უხეში ესკიზი: ფერები, ლოგო, სად გინდა გვარი და ნომერი. ესკიზი დასაწყისშივე გვჭირდება — მარტივი ნახატიც საკმარისია.",
        "ერთად ვათანხმებთ დიზაინს, კომპლექტების რაოდენობას და ზომებს.",
        "გამოგვიგზავნი სიას: თითოეული მოთამაშის გვარი, ნომერი და ზომა.",
        "ვკერავთ ფორმებს, ვბეჭდავთ ლოგოს, გვარებს და ნომრებს, შემდეგ კი კურიერით გიგზავნით ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "გვარი და ნომერი ფორმაზე",
      body: "გვარსა და ნომერს თერმული ბეჭდვით (FLEX) ვბეჭდავთ — ეს მეთოდი სწორედ ასოებისა და ციფრებისთვისაა და ერთფეროვან, კარგად წასაკითხ წარწერას იძლევა. ფერად ან დეტალურ ლოგოზე DTF ბეჭდვას ვიყენებთ, რომელიც ნებისმიერ ფერს გადმოსცემს. ფორმა უკვე გაქვს? მოიტანე და გვარს და ნომერს მასზე დაგიბეჭდავთ. მოტანილი ფორმის ქსოვილის დაზიანებაზე პასუხისმგებლობას ვერ ვიღებთ.",
      links: [{ href: "/dtf-bechdva", label: "DTF ბეჭდვა" }],
    },
    {
      h2: "ფორმის დიზაინი და ლოგო",
      body: "დიზაინს შენი გუნდის ფერებით ვიწყებთ: მთავარი ფერი, დამატებითი ფერი დეტალებზე, ლოგოს, გვარის და ნომრის ადგილი. ლოგო გამოგვიგზავნე მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ გუნდს ლოგო ჯერ არ აქვს ან მხოლოდ დაბალი ხარისხით გაქვს, მაკეტის მომზადებაში დაგეხმარებით.",
    },
    {
      h2: "მინიმალური რაოდენობა და საბავშვო ზომები",
      body: "გუნდის ფორმებს ვკერავთ 10–12 კომპლექტიდან. ზომები გვაქვს ზრდასრულებისთვის და ნებისმიერი ასაკის ბავშვებისთვის, ამიტომ ფეხბურთის სკოლისა თუ ბავშვთა გუნდის შეკვეთაც ჩვეულებრივ მიიღება.",
    },
    {
      h2: "რას ვერ ვაკეთებთ",
      body: KIT_LIMITS_KA,
    },
    {
      h2: "ვადა და ფასი",
      body: "ვადა კომპლექტების რაოდენობაზეა დამოკიდებული — დიზაინის შეთანხმებისას ზუსტ ვადას გეტყვით. ფასიც დიზაინსა და რაოდენობაზეა დამოკიდებული, ამიტომ ჯერ ესკიზი და რაოდენობა გამოგვიგზავნე და დაგითვლით. დიდ რაოდენობაზე ფასდაკლებაა.",
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
    {
      h2: "სხვა სპორტული ფორმები",
      body: `ფორმებს კალათბურთის გუნდებისთვისაც ვკერავთ, იმავე პირობებით. ${PARTNERS_KA}`,
      links: [
        { href: "/kalatburtis-formebi", label: "კალათბურთის ფორმები" },
        { href: "/sportuli-formebi", label: "სპორტული ფორმები გვარით და ნომრით" },
        { href: "/portfolio", label: "ჩვენი ნამუშევრები" },
      ],
    },
  ],
  faqHeading: "ხშირი კითხვები ფეხბურთის ფორმებზე",
  faq: [
    {
      q: "რა მინიმალური რაოდენობით კერავთ გუნდის ფორმებს?",
      a: "10–12 კომპლექტიდან. ერთი კომპლექტი არის მაისური და შორტი ლოგოთი, გვარით და ნომრით.",
    },
    { q: "საბავშვო ფორმებსაც კერავთ?", a: "დიახ, ნებისმიერი ასაკის ბავშვებისთვის და ზრდასრულებისთვის." },
    {
      q: "რა გჭირდებათ შეკვეთის დასაწყებად?",
      a: "უხეში ესკიზი — ფერები, ლოგო და სასურველი სტილი — და კომპლექტების სავარაუდო რაოდენობა. მოთამაშეების გვარებს, ნომრებს და ზომებს დიზაინის შეთანხმების შემდეგ გამოგვიგზავნი.",
    },
    {
      q: "კლუბის ან ნაკრების ფორმას შემიკერავთ?",
      a: "არა. ცნობილი კლუბებისა და ნაკრებების ფორმებს არ ვყიდით და არ ვკერავთ, არც მათ ასლებს ვამზადებთ. შეგიძლია შენი ფორმა მოიტანო და გვარს და ნომერს დაგიბეჭდავთ.",
    },
    { q: "ზოლიან ან გრადიენტიან ფორმას შემიკერავთ?", a: "არა, ზოლიან და გრადიენტიან ფორმებს ვერ ვკერავთ." },
    {
      q: "რამდენ ხანში მზადდება ფორმები?",
      a: "ვადა რაოდენობაზეა დამოკიდებული. დიზაინისა და რაოდენობის შეთანხმებისას ზუსტ ვადას გეტყვით.",
    },
  ],
  cta: {
    h2: "მოგვწერე შენი გუნდის შესახებ",
    body: "გამოგვიგზავნე ესკიზი, რაოდენობა და ზომები — დიზაინს, ფასს და ვადას ერთად შევათანხმებთ.",
    links: CONTACT_LINKS,
  },
  serviceType: "ფეხბურთის ფორმების შეკერვა",
};

// ── /kalatburtis-formebi ────────────────────────────────────────────────────

export const BASKETBALL_KITS_PAGE: ServicePageCopy = {
  slug: "kalatburtis-formebi",
  path: "/kalatburtis-formebi",
  seo: {
    title: "კალათბურთის ფორმები — მაისური, შორტი, ნომერი | maika.ge",
    description:
      "კალათბურთის ფორმების შეკერვა გუნდისთვის: მაისური და შორტი გუნდის ფერებში, ლოგო, გვარი და ნომერი. 10–12 კომპლექტიდან, საბავშვო ზომებითაც.",
  },
  name: SERVICE_PAGE_NAMES["kalatburtis-formebi"],
  h1: "კალათბურთის ფორმები გუნდისთვის",
  intro:
    "ვკერავთ კალათბურთის ფორმებს გუნდებისთვის: მაისურს და შორტს შენი გუნდის ფერებში, ლოგოთი, მოთამაშის გვარით და ნომრით. კალათბურთის ფორმები მზადდება ინდივიდუალურად, შენს დიზაინზე. ვამზადებთ როგორც ზრდასრულთა, ისე ნებისმიერი ასაკის ბავშვთა გუნდებისთვის — სკოლის, უბნის, სტუდენტური თუ კორპორატიული ტურნირისთვის.",
  heroLinks: CONTACT_LINKS,
  images: [
    { src: "/products/sport/jersey-1.webp", alt: "მწვანე უმკლავო კალათბურთის მაისური გუნდისთვის", width: 1024, height: 1024 },
    { src: "/products/sport/jersey-8.webp", alt: "მწვანე კალათბურთის მაისური გუნდის წარწერით მკერდზე", width: 1024, height: 1024 },
  ],
  sections: [
    {
      h2: "კალათბურთის ფორმები: რა შედის კომპლექტში",
      bullets: [
        { term: "მაისური და შორტი", text: "გუნდის ფერებში, ინდივიდუალური დიზაინით." },
        { term: "ლოგო ან გუნდის სახელი", text: "მკერდზე ან დიზაინით შეთანხმებულ სხვა ადგილას." },
        { term: "გვარი და ნომერი", text: "თითოეულ მოთამაშეზე ცალ-ცალკე, თერმული ბეჭდვით (FLEX) ან DTF-ით." },
      ],
    },
    {
      h2: "ჩვენ მიერ შეკერილი კალათბურთის ფორმა",
      body: "ფოტო ჩვენი რეალური შეკვეთიდანაა: უმკლავო მაისური და შორტი გუნდის ფერებში, გუნდის სახელით და ლოგოებით.",
      gallery: BASKETBALL_KITS_GALLERY,
    },
    {
      h2: "როგორ შევუკვეთო",
      steps: [
        "გამოგვიგზავნე უხეში ესკიზი — ფერები, ლოგო, ნომრის ადგილი. ესკიზი დასაწყისშივე გვჭირდება, მარტივი ნახატიც საკმარისია.",
        "ვათანხმებთ დიზაინს, კომპლექტების რაოდენობას და ზომებს.",
        "გვიგზავნი მოთამაშეების სიას: გვარი, ნომერი, ზომა.",
        "ვკერავთ, ვბეჭდავთ და კურიერით გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "ნომრები, გვარები და ლოგო",
      body: "ნომრებს და გვარებს თერმული ბეჭდვით (FLEX) ვბეჭდავთ — მკაფიო, ერთფეროვანი ასოები და ციფრები. ფერად, დეტალურ ლოგოს DTF ბეჭდვით ვიტანთ: ნებისმიერი ფერი და ფერის გადასვლა პრინტზე კარგად გადმოდის. თუ მაისურები უკვე გაქვთ, მოიტანეთ და ნომრებს მათზეც დავბეჭდავთ. მოტანილი ნივთის ქსოვილის დაზიანებაზე პასუხისმგებლობას ვერ ვიღებთ.",
      links: [{ href: "/dtf-bechdva", label: "DTF ბეჭდვა" }],
    },
    {
      h2: "დიზაინი და ლოგოს ფაილი",
      body: "დიზაინს გუნდის ფერებით ვიწყებთ: მაისურის და შორტის მთავარი ფერი, დამატებითი ფერი დეტალებზე, ლოგოს ან გუნდის სახელის და ნომრის ადგილი. ლოგო გამოგვიგზავნე მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ ფაილი არ გაქვს ან დაბალი ხარისხისაა, მაკეტის მომზადებაში დაგეხმარებით.",
    },
    {
      h2: "რაოდენობა და ზომები",
      body: "გუნდის ფორმებს ვკერავთ 10–12 კომპლექტიდან. ზომები გვაქვს ზრდასრულებისთვის და ნებისმიერი ასაკის ბავშვებისთვის.",
    },
    {
      h2: "რა შეზღუდვები გვაქვს",
      body: KIT_LIMITS_KA,
    },
    {
      h2: "ვადა, ფასი და მიწოდება",
      body: `ვადაც და ფასიც დიზაინსა და კომპლექტების რაოდენობაზეა დამოკიდებული — ესკიზის ნახვის შემდეგ ზუსტად გეტყვით. დიდ რაოდენობაზე ფასდაკლებაა. ${DELIVERY_KA}`,
      links: [CONTACT_PAGE_LINK],
    },
    {
      h2: "სხვა სპორტული ფორმები",
      body: `ფეხბურთის გუნდებისთვისაც ვკერავთ ფორმებს, იმავე პირობებით. ${PARTNERS_KA}`,
      links: [
        { href: "/fekhburtis-formebi", label: "ფეხბურთის ფორმები" },
        { href: "/sportuli-formebi", label: "სპორტული ფორმები გვარით და ნომრით" },
        { href: "/portfolio", label: "ჩვენი ნამუშევრები" },
      ],
    },
  ],
  faqHeading: "ხშირი კითხვები კალათბურთის ფორმებზე",
  faq: [
    { q: "რამდენი კომპლექტიდან კერავთ კალათბურთის ფორმებს?", a: "10–12 კომპლექტიდან. კომპლექტი არის მაისური და შორტი ლოგოთი, გვარით და ნომრით." },
    { q: "ბავშვთა გუნდისთვისაც კერავთ?", a: "დიახ, ნებისმიერი ასაკის ბავშვებისთვის და ზრდასრულებისთვის." },
    {
      q: "ესკიზი აუცილებელია?",
      a: "დიახ, უხეში ესკიზი დასაწყისშივე გვჭირდება — ფერები, ლოგო და ნომრის ადგილი. ხელით დახატულიც საკმარისია.",
    },
    {
      q: "ცნობილი კლუბის ან ნაკრების ფორმას შემიკერავთ?",
      a: "არა. ცნობილი კლუბებისა და ნაკრებების ფორმებს არ ვყიდით და არ ვკერავთ, არც მათ ასლებს ვამზადებთ. ვკერავთ მხოლოდ შენი გუნდის საკუთარ ფორმას.",
    },
    { q: "ზოლიან ან გრადიენტიან ფორმას აკეთებთ?", a: "არა, ზოლიან და გრადიენტიან ფორმებს ვერ ვკერავთ." },
    {
      q: "რამდენ ხანში მზადდება?",
      a: "ვადა კომპლექტების რაოდენობაზეა დამოკიდებული. დიზაინისა და რაოდენობის შეთანხმებისას ზუსტ ვადას გეტყვით.",
    },
  ],
  cta: {
    h2: "მოგვწერე შენი გუნდის შესახებ",
    body: "გამოგვიგზავნე ესკიზი, რაოდენობა და ზომები — დიზაინს, ფასს და ვადას ერთად შევათანხმებთ.",
    links: CONTACT_LINKS,
  },
  serviceType: "კალათბურთის ფორმების შეკერვა",
};

// ── Real-work DTF photos (public/portfolio/dtf/) ────────────────────────────
//
// Same mechanism as the kit photos above (ServiceSection.gallery, 960×1200
// 4:5 WebP, EXIF stripped): colourful, detailed prints from real orders —
// a photo, illustrations, colour gradients — from portfolio_items. Alt texts
// describe what is visible and never name the client or the brand on the item.

const dtfPhoto = (file: string, alt: string): ServiceImage => ({ src: `/portfolio/dtf/${file}.webp`, alt, ...KIT_PHOTO });

export const DTF_WORK_GALLERY: ServiceImage[] = [
  dtfPhoto(
    "shavi-hudi-dzaghlis-foto-zurgze",
    "შავი ჰუდი ზურგზე თეთრი ძაღლის ფოტოთი და ქართული ხელნაწერი წარწერით — ფოტოს DTF ბეჭდვა მუქ ქსოვილზე",
  ),
  dtfPhoto(
    "tetri-maisuri-datunias-ilustracia",
    "თეთრი მაისური ფერადი დათუნიას ილუსტრაციით — DTF ბეჭდვა ფერის რბილი გადასვლებით",
  ),
  dtfPhoto(
    "hudebi-feradi-ilustraciebit-zurgze",
    "ცისფერი და მუქი ლურჯი ჰუდები ზურგზე ფერადი ილუსტრაციებით — კატა ძაფის გორგლით და დალმატინელი ძაღლი",
  ),
  dtfPhoto(
    "tetri-maisurebi-sakhlebis-ilustracia",
    "ორი თეთრი მაისური მრავალსართულიანი სახლების დეტალური ილუსტრაციით — ერთი შავ-თეთრი, მეორე ფერადი",
  ),
  dtfPhoto(
    "shavi-maisurebi-feradi-tsartsera",
    "ორი შავი მაისური ფერადი ინგლისური წარწერით და გვირილებით — DTF ბეჭდვა მუქ მაისურზე",
  ),
  dtfPhoto(
    "shavi-maisuri-feris-gadasvla",
    "შავი მაისური მწვანიდან ლურჯამდე გადასული დიდი რკალებით და პატარა ლოგოთი მკერდზე — ფერის გადასვლა DTF ბეჭდვით",
  ),
  dtfPhoto(
    "shavi-maisuri-pandas-ilustracia",
    "შავი მაისური პოპკორნიანი პანდას ფერადი ილუსტრაციით და თეთრი ინგლისური წარწერით",
  ),
  dtfPhoto(
    "muqi-lurji-maisuri-dzaghli-kata",
    "მუქი ლურჯი მაისური ზურგზე წითელი ძაღლისა და მწვანე კატის ილუსტრაციით",
  ),
];

// ── /dtf-bechdva ────────────────────────────────────────────────────────────

export const DTF_PAGE: ServicePageCopy = {
  slug: "dtf-bechdva",
  path: "/dtf-bechdva",
  seo: {
    title: "DTF ბეჭდვა თბილისში — ფოტო და ლოგო ერთი ცალიდან | maika.ge",
    description: `DTF ბეჭდვა თბილისში მაისურებზე, ჰუდებზე, კეპებზე და ჩანთებზე: ფოტო და ფერადი ლოგო ერთი ცალიდანაც, მაქსიმუმ A3. მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["dtf-bechdva"],
  h1: "DTF ბეჭდვა თბილისში",
  intro: `DTF ბეჭდვით მაისურზე, ჰუდზე, კეპზე თუ ნაჭრის ჩანთაზე ნებისმიერ დიზაინს გადავიტანთ — ფოტოს, ფერად ლოგოს, წარწერას ან ილუსტრაციას, ერთი ცალიდანაც. ამ მეთოდით იბეჭდება ყველა ნივთი, რომელსაც maika.ge-ზე ონლაინ შეუკვეთავ. შეკვეთა მზადდება ${LEAD_TIME_KA}ში.`,
  heroLinks: [DESIGNER_LINK, ...CONTACT_LINKS.slice(1, 2)],
  images: [
    { src: "/showroom/tee-black-front.webp", alt: "შავი მაისური — DTF ბეჭდვით ფერადი ფოტოც და ლოგოც იბეჭდება", width: 660, height: 942 },
    { src: "/showroom/hoodie-gray-front.webp", alt: "ნაცრისფერი ჰუდი DTF ბეჭდვისთვის, შენი დიზაინით", width: 816, height: 952 },
  ],
  sections: [
    {
      h2: "რა არის DTF ბეჭდვა",
      body: "DTF-ის დროს დიზაინი ჯერ სპეციალურ ფირზე იბეჭდება, ფერების ქვეშ თეთრი ფენით, შემდეგ კი სითბოთი და წნევით ქსოვილზე გადადის. თეთრი ფენის წყალობით ფერი მუქ ქსოვილზეც ნათელი რჩება. ფერების რაოდენობა შეზღუდული არ არის, ამიტომ კარგად გადმოდის ფოტო, ფერის გადასვლა და წვრილი დეტალები.",
    },
    {
      h2: "DTF ბეჭდვის ნამუშევრები",
      body: "ყველა ფოტო ჩვენი რეალური შეკვეთიდანაა: ფოტო, ფერადი ილუსტრაცია, ფერის გადასვლა და წვრილი დეტალები — მაისურებზე და ჰუდებზე, თეთრ და მუქ ქსოვილზე.",
      gallery: DTF_WORK_GALLERY,
    },
    {
      h2: "რატომ ჯობია ერთი ცალისა და მცირე რაოდენობისთვის",
      bullets: [
        { term: "მომზადება არ სჭირდება", text: "შოლკოგრაფიისგან განსხვავებით ცალკე ფორმა არ მზადდება, ამიტომ ერთი ცალის დაბეჭდვაც გამართლებულია." },
        { term: "ყოველ ცალზე სხვა დიზაინი", text: "მაგალითად, გუნდის მაისურებზე სხვადასხვა სახელი ან ოჯახის მაისურებზე სხვადასხვა ფოტო." },
        { term: "ფოტო და ფერადი დიზაინი", text: "ფერების რაოდენობა ფასსა და ვადაზე გავლენას არ ახდენს." },
      ],
      links: [{ href: "/maisurebis-bechdva-erti-tsalidan", label: "მაისურების ბეჭდვა ერთი ცალიდან" }],
    },
    {
      h2: "რომელ ქსოვილზე იბეჭდება",
      body: `DTF კარგად ეკიდება ბამბას, პოლიესტერს და შერეულ ქსოვილს, თეთრსაც და მუქსაც. ვბეჭდავთ მაისურებზე (მათ შორის პოლოებზე, oversize და საბავშვო მოდელებზე), ჰუდებზე, ელვიან ჰუდებზე და ბომბერებზე, კეპებზე, ნაჭრის ჩანთებზე და წინსაფრებზე. ${BROUGHT_ITEM_KA} ქსოვილს ადგილზე ვამოწმებთ — ყველა მასალა ბეჭდვისთვის არ გამოდგება.`,
      links: [
        { href: "/t-shirt", label: "მაისურები" },
        { href: "/hoodie", label: "ჰუდები" },
        { href: "/cap", label: "კეპები" },
        { href: "/tote-bag", label: "ნაჭრის ჩანთები" },
        { href: "/apron", label: "წინსაფრები" },
      ],
    },
    {
      h2: "გამძლეობა და მოვლა",
      body: "პრინტი ქსოვილთან ერთად იღუნება და რეცხვას უძლებს. რომ ფერი დიდხანს შეინარჩუნოს:",
      bullets: [
        { term: "რეცხვა", text: "მაქსიმუმ 30 გრადუსზე." },
        { term: "გადმობრუნება", text: "რეცხვის წინ ნივთი შიგნით გადმოაბრუნე, რომ პრინტი არ გაიხახუნოს." },
      ],
    },
    {
      h2: "DTF, FLEX, შოლკოგრაფია თუ ქარგვა",
      body: "მეთოდს დიზაინისა და რაოდენობის მიხედვით ვარჩევთ:",
      table: {
        head: ["მეთოდი", "რაოდენობა", "რისთვის ჯობია"],
        rows: [
          ["DTF", "ერთი ცალიდან", "ფოტო, ფერადი ლოგო, ფერის გადასვლა და წვრილი დეტალები"],
          ["თერმული ბეჭდვა (FLEX)", "ერთი ცალიდან", "გვარები, ნომრები და მარტივი ერთფეროვანი ლოგო"],
          ["შოლკოგრაფია", "დიდი ტირაჟი", "ერთი ლოგო ბევრ ნივთზე — რაც მეტია რაოდენობა, მით იაფია ერთი ცალი"],
          ["ქარგვა", "დიდი რაოდენობა", "ნაქარგი ლოგო პოლოებზე, ჰუდებზე და კეპებზე — პრემიუმ იერი"],
        ],
      },
      note: "თუ არ იცი, რომელი გჭირდება, მოგვწერე და გირჩევთ.",
      links: [
        { href: "/maisurebze-bechdva", label: "მაისურებზე ბეჭდვა — ფასები და მეთოდები" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
        { href: "/logos-kargva", label: "ლოგოს ქარგვა" },
      ],
    },
    {
      h2: "პრინტის ზომა და ვადა",
      body: `პრინტის სტანდარტული ზომა A4-ია, მაქსიმალური — A3. დაბეჭდვა შეიძლება წინა მხარეს, ზურგზე ან ორივე მხარეს. შეკვეთა მზადდება ${LEAD_TIME_KA}ში; კონკრეტული დღისთვის თუ გჭირდება, მოგვწერე.`,
    },
    {
      h2: "ფაილის მომზადება",
      body: "ატვირთე მაღალი გარჩევადობის ფოტო, ლოგო კი — სასურველია გამჭვირვალე ფონით (PNG). ეკრანის ანაბეჭდი ან სოციალური ქსელიდან ჩამოტვირთული პატარა სურათი ხშირად ბუნდოვნად იბეჭდება. თუ კარგი ფაილი არ გაქვს, მაკეტის მომზადებაში დაგეხმარებით.",
    },
    {
      h2: "როგორ შევუკვეთო ონლაინ",
      steps: [
        "ატვირთე ფოტო ან ლოგო, დაწერე ტექსტი, ან აღწერე იდეა და AI დიზაინს უფასოდ შეგიქმნის.",
        "აირჩიე ნივთი, ფერი და ზომა — როგორ გამოჩნდება, ეკრანზევე ნახავ.",
        "გადაიხადე ონლაინ, ან მოდი შოურუმში და შეუკვეთე ადგილზე.",
      ],
      links: [DESIGNER_LINK],
    },
    {
      h2: "კომპანიებისა და გუნდებისთვის",
      body: "ფერადი ლოგო მცირე კომპანიისთვის, გუნდისთვის ან ღონისძიებისთვის — ერთი ცალიდანაც. კომპანიებს ვუწერთ ინვოისს, დიდ რაოდენობაზე კი ფასდაკლებაა.",
      links: [CORPORATE_LINK, { href: "/sportuli-formebi", label: "სპორტული ფორმები გვარით და ნომრით" }],
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები DTF-ზე",
  faq: [
    { q: "ერთი ცალის დაბეჭდვა შეიძლება?", a: "დიახ. DTF-ით ერთ ცალსაც ვბეჭდავთ — ფოტოსაც და ნებისმიერ ფერად დიზაინსაც." },
    {
      q: "ფოტოს დაბეჭდვა მაისურზე გამოვა?",
      a: "დიახ. ეს მეთოდი ფოტოს ფერებს და დეტალებს კარგად გადმოსცემს. რაც უკეთესი ხარისხისაა ფაილი, მით სუფთაა პრინტი.",
    },
    {
      q: "DTF ბეჭდვა რეცხვას უძლებს?",
      a: "დიახ. რომ ფერი დიდხანს შეინარჩუნოს, რეცხე მაქსიმუმ 30 გრადუსზე და ნივთი შიგნით გადმოაბრუნე.",
    },
    { q: "რომელ ქსოვილზე შეიძლება?", a: "ბამბაზე, პოლიესტერზე და შერეულ ქსოვილზე — თეთრზეც და მუქზეც." },
    { q: "რა ზომის პრინტი შეიძლება?", a: "სტანდარტული ზომა A4-ია, მაქსიმალური — A3." },
    { q: "რამდენ ხანში მზადდება?", a: `${LEAD_TIME_KA}. დიდ ტირაჟზე ვადა რაოდენობაზეა დამოკიდებული და შეკვეთისას შეგითანხმებთ.` },
    {
      q: "რით განსხვავდება შოლკოგრაფიისგან?",
      a: "DTF ერთი ცალიდან და ნებისმიერი ფერით იბეჭდება, შოლკოგრაფია კი დიდი ტირაჟისთვისაა — რაც მეტია რაოდენობა, მით იაფია ერთი ცალი.",
    },
  ],
  cta: {
    h2: "დაბეჭდე შენი დიზაინი",
    body: "ატვირთე ფოტო ან ლოგო კონსტრუქტორში და შეუკვეთე რამდენიმე წუთში. დიდი შეკვეთისთვის მოგვწერე — მეთოდს, ფასს და ვადას შეგითანხმებთ.",
    links: [DESIGNER_LINK, ...CONTACT_LINKS],
  },
  serviceType: "DTF ბეჭდვა",
};

// ── /shelkografia ───────────────────────────────────────────────────────────

export const SCREEN_PRINT_PAGE: ServicePageCopy = {
  slug: "shelkografia",
  path: "/shelkografia",
  seo: {
    title: "შოლკოგრაფია მაისურებზე — ბეჭდვა დიდი ტირაჟით | maika.ge",
    description:
      "შოლკოგრაფია მაისურებზე, ჰუდებზე და ჩანთებზე დიდი რაოდენობისთვის: ლოგო კომპანიის, ღონისძიების ან გუნდისთვის. ინვოისი და ფასდაკლება დიდ ტირაჟზე.",
  },
  name: SERVICE_PAGE_NAMES.shelkografia,
  h1: "შოლკოგრაფია მაისურებზე",
  intro:
    "შოლკოგრაფია (ასევე ცნობილია როგორც შელკოგრაფია ან ტრაფარეტული ბეჭდვა) ბეჭდვის კლასიკური მეთოდია დიდი ტირაჟისთვის: როცა ერთი და იგივე ლოგო ან წარწერა ბევრ მაისურზე, ჰუდზე თუ ნაჭრის ჩანთაზე უნდა დაიბეჭდოს. რაც მეტია რაოდენობა, მით იაფია ერთი ცალი. ვბეჭდავთ კომპანიებისთვის, ღონისძიებებისთვის, ფესტივალებისთვის და გუნდებისთვის თბილისში, მიწოდებით მთელ საქართველოში.",
  heroLinks: [...CONTACT_LINKS, CORPORATE_LINK],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "თეთრი მაისური — ლოგო შოლკოგრაფიით დიდი ტირაჟისთვის", width: 646, height: 948 },
    { src: "/showroom/tee-navy-front.webp", alt: "მუქი ლურჯი მაისური ღონისძიებისთვის, ერთნაირი ლოგოთი", width: 659, height: 941 },
  ],
  sections: [
    {
      h2: "როგორ მუშაობს შოლკოგრაფია",
      body: "დიზაინის თითოეული ფერისთვის ცალკე ბადე (შაბლონი) მზადდება, რომლის გავლითაც საღებავი პირდაპირ ქსოვილზე გადადის. მომზადებას დრო სჭირდება, მაგრამ შემდეგ ყოველი მომდევნო ცალი სწრაფად იბეჭდება — ამიტომაა ეს მეთოდი მომგებიანი სწორედ დიდ რაოდენობაზე.",
    },
    {
      h2: "როდის ჯობია შოლკოგრაფიით ბეჭდვა",
      bullets: [
        { term: "დიდი ტირაჟი", text: "ერთი და იგივე დიზაინი ბევრ ნივთზე — კომპანიის, ღონისძიების ან გუნდისთვის." },
        { term: "მარტივი ლოგო ან წარწერა", text: "მკაფიო ფორმები და რამდენიმე ფერი." },
        { term: "ერთნაირი ფორმა თანამშრომლებისთვის", text: "მაისურები, ჰუდები და ჩანთები ერთ სტილში." },
      ],
      note: "ფოტოზე, ფერის გადასვლებზე და მცირე რაოდენობაზე DTF ბეჭდვა ჯობია — ის ერთი ცალიდანაც იბეჭდება. პრემიუმ იერისთვის კი ქარგვას გირჩევთ.",
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/logos-kargva", label: "ლოგოს ქარგვა" },
      ],
    },
    {
      h2: "ვისთვის ვბეჭდავთ",
      body: "კომპანიის თანამშრომლებისთვის, კონფერენციებისა და ფესტივალებისთვის, სარბენი და საქველმოქმედო ღონისძიებებისთვის, სკოლებისა და უნივერსიტეტებისთვის, სპორტული გუნდებისა და გულშემატკივრებისთვის. ერთნაირი მაისური ჯგუფს ერთიან სახეს აძლევს და ფოტოებზეც კარგად ჩანს.",
    },
    {
      h2: "ფერები და პრინტის ადგილი",
      body: "ყოველ ფერს ცალკე ბადე სჭირდება, ამიტომ ფასსა და ვადაზე დიზაინის ფერების რაოდენობაც მოქმედებს — რაც ნაკლები ფერია, მით მარტივია ბეჭდვა. პრინტი შეიძლება წინა მხარეს, ზურგზე ან ორივე მხარეს. თუ ლოგო ბევრ ფერს ან ფერის გადასვლას შეიცავს, ერთად განვიხილავთ, რომელი მეთოდი ჯობია.",
    },
    {
      h2: "რაზე ვბეჭდავთ",
      body: "მაისურებზე, ჰუდებზე და ნაჭრის ჩანთებზე. ნივთს, ფერს და ზომებს შეკვეთისას ერთად ვარჩევთ, ხოლო თუ ნივთი შენ გაქვს, მოიტანე — ქსოვილს ადგილზე შევამოწმებთ.",
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "გვიგზავნი ლოგოს და გვეუბნები, რა ნივთი, რა რაოდენობა და რა ზომები გჭირდება.",
        "ვარჩევთ მეთოდს და გითანხმებთ მაკეტს: პრინტის ადგილს, ზომას და ფერებს.",
        "ვბეჭდავთ, ვფუთავთ და კურიერით გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "ფაილი და პრინტის ზომა",
      body: "ლოგო გამოგვიგზავნე მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ ფაილი არ გაქვს ან დაბალი ხარისხისაა, მაკეტის მომზადებაში დაგეხმარებით. პრინტის სტანდარტული ზომა A4-ია, მაქსიმალური — A3.",
    },
    {
      h2: "ვადა და ფასი",
      body: "ვადა და ფასი დამოკიდებულია რაოდენობაზე, ფერების რაოდენობასა და ნივთზე — ზუსტად შეკვეთისას შეგითანხმებთ. დიდ ტირაჟზე ფასდაკლებაა. კომპანიებს ყოველთვის ვუწერთ ინვოისს.",
      links: [CORPORATE_LINK],
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები შოლკოგრაფიაზე",
  faq: [
    {
      q: "რით განსხვავდება შოლკოგრაფია DTF-ისგან?",
      a: "შოლკოგრაფიით ერთი დიზაინი ბევრ ნივთზე იბეჭდება და რაც მეტია რაოდენობა, მით იაფია ერთი ცალი. DTF ერთი ცალიდან იბეჭდება და ფოტოს და ნებისმიერ ფერს გადმოსცემს.",
    },
    { q: "ფოტოს დაბეჭდვა შოლკოგრაფიით შეიძლება?", a: "ფოტოსთვის და ფერის გადასვლებისთვის DTF ბეჭდვას გირჩევთ." },
    {
      q: "რამდენ ხანში მზადდება შეკვეთა?",
      a: "ვადა რაოდენობაზე და ბეჭდვის მეთოდზეა დამოკიდებული. ზუსტ ვადას შეკვეთისას შეგითანხმებთ.",
    },
    { q: "ინვოისს გვიწერთ?", a: "დიახ, ინვოისს ყოველთვის ვწერთ. საჭიროების შემთხვევაში — ხელშეკრულებასაც და ზედნადებსაც." },
    { q: "ლოგო კარგი ხარისხით არ მაქვს — რა ვქნა?", a: "მოგვწერე — მაკეტის მომზადებაში დაგეხმარებით." },
    { q: "რეგიონებში აგზავნით?", a: "დიახ, კურიერით ვაწვდით მთელ საქართველოში." },
  ],
  cta: {
    h2: "მოგვწერე შეკვეთის დეტალები",
    body: "გამოგვიგზავნე ლოგო, ნივთი და რაოდენობა — მეთოდს, ფასს და ვადას შეგითანხმებთ.",
    links: [...CONTACT_LINKS, CORPORATE_LINK],
  },
  serviceType: "შოლკოგრაფია",
};

// ── /logos-kargva ───────────────────────────────────────────────────────────

export const EMBROIDERY_PAGE: ServicePageCopy = {
  slug: "logos-kargva",
  path: "/logos-kargva",
  seo: {
    title: "ლოგოს ქარგვა პოლოებზე, ჰუდებზე და კეპებზე | maika.ge",
    description:
      "ლოგოს ქარგვა პოლოებზე, ჰუდებზე და კეპებზე კომპანიებისა და გუნდებისთვის — დიდი რაოდენობისთვის. ინვოისი, ხელშეკრულება, მიწოდება მთელ საქართველოში.",
  },
  name: SERVICE_PAGE_NAMES["logos-kargva"],
  h1: "ლოგოს ქარგვა პოლოებზე, ჰუდებზე და კეპებზე",
  intro:
    "ნაქარგი ლოგო ტანსაცმელს პრემიუმ იერს აძლევს და კომპანიის სტილს აჩვენებს. ქარგვა განსაკუთრებით კარგად გამოიყურება პოლოებზე, ჰუდებზე და კეპებზე. ქარგვას ვაკეთებთ დიდი რაოდენობისთვის — კომპანიებისთვის, სასტუმროებისთვის, კაფე-რესტორნებისთვის, ღონისძიებებისა და გუნდებისთვის.",
  heroLinks: [...CONTACT_LINKS, CORPORATE_LINK],
  images: [
    { src: "/products/tshirt/polo-white-front.webp", alt: "თეთრი პოლო მაისური — ლოგოს ქარგვისთვის მკერდზე", width: 830, height: 1005 },
    { src: "/products/cap/cap-white-front.webp", alt: "თეთრი კეპი ნაქარგი ლოგოსთვის", width: 772, height: 634 },
  ],
  sections: [
    {
      h2: "ლოგოს ქარგვა: რაზე ვქარგავთ",
      bullets: [
        { term: "პოლო მაისურები", text: "ლოგო მკერდზე — თანამშრომლების ფორმისთვის." },
        { term: "ჰუდები და ბომბერები", text: "ლოგო მკერდზე ან დიზაინით შეთანხმებულ ადგილას." },
        { term: "კეპები", text: "ლოგო წინა მხარეს." },
      ],
      links: [
        { href: "/t-shirt/polo", label: "პოლო მაისურები" },
        { href: "/hoodie", label: "ჰუდები" },
        { href: "/cap", label: "კეპები" },
      ],
    },
    {
      h2: "როდის ჯობია ქარგვა და როდის — ბეჭდვა",
      body: "ქარგვა ჯობია, როცა გინდა გამძლე და „ძვირი“ იერი, ლოგო კი მარტივია და მკაფიო. ძალიან წვრილი დეტალები, ფოტო და ფერის თანდათანობითი გადასვლა ძაფით ზუსტად ვერ გადმოდის — ასეთ დიზაინზე DTF ბეჭდვას ან შოლკოგრაფიას გირჩევთ. რადგან ქარგვას მხოლოდ დიდ რაოდენობაზე ვაკეთებთ, მცირე შეკვეთაზე ფერადი ლოგო DTF-ით იბეჭდება.",
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
      ],
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "გვიგზავნი ლოგოს და გვეუბნები, რა ნივთზე, რა რაოდენობით და რა ზომებით გჭირდება.",
        "გითანხმებთ მაკეტს: ლოგოს ადგილს, ზომას და ძაფის ფერებს.",
        "ვქარგავთ, ვფუთავთ და კურიერით გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "ლოგოს ფაილი",
      body: "საუკეთესო შედეგისთვის გამოგვიგზავნე ლოგო მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ ლოგო მხოლოდ დაბალი ხარისხით გაქვს ან ფაილი არ გაქვს საერთოდ, მოგვწერე და მაკეტის მომზადებაში დაგეხმარებით.",
    },
    {
      h2: "ლოგოს ზომა და ადგილი",
      body: "მკერდზე ლოგო ჩვეულებრივ პატარაა, კეპზე კი წინა მხარის ზომას ერგება. ზუსტ ზომას და ადგილს მაკეტის შეთანხმებისას ვარჩევთ — ისე, რომ ლოგო კარგად იკითხებოდეს და ნივთზე ჰარმონიულად იჯდეს.",
    },
    {
      h2: "ქარგვა, DTF თუ შოლკოგრაფია",
      bullets: [
        { term: "ქარგვა", text: "რელიეფური, გამძლე და პრემიუმ იერი — დიდი რაოდენობისთვის." },
        { term: "DTF ბეჭდვა", text: "ნებისმიერი ფერი და ფოტო, ერთი ცალიდანაც." },
        { term: "შოლკოგრაფია", text: "მარტივი ლოგო დიდ ტირაჟზე: რაც მეტია რაოდენობა, მით იაფია ერთი ცალი." },
      ],
    },
    {
      h2: "ვისთვის ვქარგავთ",
      body: "თანამშრომლების ფორმისთვის — ოფისში, სასტუმროში, რესტორანში, სალონში თუ კლინიკაში; კომპანიის საჩუქრებისთვის; სპორტული კლუბებისა და სკოლების პოლოებისა და კეპებისთვის. ნაქარგი ლოგო განსაკუთრებით კარგია ყოველდღიური სამუშაო ფორმისთვის, რომელიც ხშირად ირეცხება.",
    },
    {
      h2: "ვადა, ფასი და დოკუმენტები",
      body: "ვადა და ფასი დამოკიდებულია რაოდენობაზე, ლოგოს ზომასა და ნივთზე — ზუსტად შეკვეთისას შეგითანხმებთ. დიდ რაოდენობაზე ფასდაკლებაა. კომპანიებს ყოველთვის ვუწერთ ინვოისს, საჭიროების შემთხვევაში ვაფორმებთ ხელშეკრულებას, მიღება-ჩაბარების აქტს და ზედნადებს.",
      links: [CORPORATE_LINK, { href: "/korporatiuli-sachukrebi", label: "კორპორატიული საჩუქრები" }],
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ქარგვაზე",
  faq: [
    {
      q: "ლოგოს ქარგვა რამდენიმე ცალზე შეიძლება?",
      a: "ქარგვას მხოლოდ დიდ რაოდენობაზე ვაკეთებთ. მცირე რაოდენობაზე ფერად ლოგოს DTF ბეჭდვით დაგიბეჭდავთ, ერთი ცალიდანაც.",
    },
    { q: "რა ნივთებზე ქარგავთ ლოგოს?", a: "ძირითადად პოლოებზე, ჰუდებზე და კეპებზე. სხვა ნივთზე თუ გჭირდება, მოგვწერე და გეტყვით." },
    {
      q: "ნებისმიერი ლოგოს მოქარგვა შეიძლება?",
      a: "მარტივი და მკაფიო ლოგო საუკეთესოდ იქარგება. ფოტოს, ძალიან წვრილ დეტალებს და ფერის გადასვლას DTF ბეჭდვა ჯობია.",
    },
    { q: "რამდენ ხანში მზადდება?", a: "ვადა რაოდენობაზეა დამოკიდებული. ზუსტ ვადას შეკვეთისას შეგითანხმებთ." },
    { q: "ინვოისს და ხელშეკრულებას აფორმებთ?", a: "ინვოისს ყოველთვის ვწერთ, ხელშეკრულებას და სხვა დოკუმენტებს — მოთხოვნის შემთხვევაში." },
    { q: "ლოგოს ფაილი არ მაქვს — რა ვქნა?", a: "მოგვწერე — მაკეტის მომზადებაში დაგეხმარებით." },
  ],
  cta: {
    h2: "მოგვწერე შეკვეთის დეტალები",
    body: "გამოგვიგზავნე ლოგო, ნივთი და რაოდენობა — მეთოდს, ფასს და ვადას შეგითანხმებთ.",
    links: [...CONTACT_LINKS, CORPORATE_LINK],
  },
  serviceType: "ლოგოს ქარგვა",
};

// ── /chiqaze-bechdva ────────────────────────────────────────────────────────

const MUG_LINK: ServiceLink = { href: "/mug", label: "შეუკვეთე ჭიქა ონლაინ" };

export const MUG_PAGE: ServicePageCopy = {
  slug: "chiqaze-bechdva",
  path: "/chiqaze-bechdva",
  seo: {
    title: "ჭიქაზე ბეჭდვა — შენი ფოტო, წარწერა ან ლოგო | maika.ge",
    description: `ჭიქაზე ბეჭდვა შენი ფოტოთი, წარწერით ან ლოგოთი — საჩუქრად, ოჯახისთვის ან კომპანიისთვის. შეუკვეთე ონლაინ, მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["chiqaze-bechdva"],
  h1: "ჭიქაზე ბეჭდვა შენი ფოტოთი",
  intro: `ჭიქა შენი ფოტოთი, წარწერით ან ლოგოთი — ერთ-ერთი ყველაზე მარტივი და პირადი საჩუქარია. maika.ge-ზე დიზაინს თავად აწყობ ონლაინ, ეკრანზევე ხედავ, როგორ გამოჩნდება, და შეკვეთა მზადდება ${LEAD_TIME_KA}ში. საჩუქრად იქნება, ოჯახისთვის თუ ოფისისთვის — დიზაინი მთლიანად შენზეა.`,
  heroLinks: [MUG_LINK, ...CONTACT_LINKS.slice(1, 2)],
  images: [
    { src: "/products/mug/mug-white-front.webp", alt: "თეთრი ჭიქა — ჭიქაზე ბეჭდვა შენი ფოტოთი, წარწერით ან ლოგოთი", width: 868, height: 796 },
  ],
  sections: [
    {
      h2: "რას ვბეჭდავთ ჭიქაზე",
      bullets: [
        { term: "ფოტო", text: "ოჯახის, მეგობრების, შინაური ცხოველის ან დასამახსოვრებელი დღის." },
        { term: "წარწერა", text: "სახელი, მილოცვა, ციტატა ან ხუმრობა — ქართულად თუ ნებისმიერ ენაზე." },
        { term: "ლოგო", text: "კომპანიის, კაფის ან გუნდის ლოგო." },
      ],
    },
    {
      h2: "ჭიქაზე ბეჭდვა ონლაინ: როგორ შევუკვეთო",
      steps: [
        "გახსენი ჭიქის კონსტრუქტორი და ატვირთე ფოტო ან ლოგო, ან დაწერე ტექსტი. იდეა თუ გაქვს, AI დიზაინს უფასოდ შეგიქმნის.",
        "განალაგე დიზაინი — როგორ გამოჩნდება, ეკრანზევე ნახავ.",
        "გადაიხადე ონლაინ, ან მოდი შოურუმში და შეუკვეთე ადგილზე.",
      ],
      links: [MUG_LINK],
    },
    {
      h2: "ფოტოს მომზადება",
      body: "საუკეთესო შედეგისთვის ატვირთე მაღალი გარჩევადობის ფოტო — პირდაპირ ტელეფონის კამერიდან, არა სოციალური ქსელიდან გადმოწერილი შეკუმშული ასლი. ჭიქა მრგვალია, ამიტომ სახე ან მთავარი დეტალი ფოტოს ცენტრში მოაქციე. ლოგოსთვის სასურველია გამჭვირვალე ფონი (PNG). ვბეჭდავთ თეთრ ჭიქაზე, რომელზეც ფერები სუფთად ჩანს. თუ ფაილი კარგი ხარისხის არ გაქვს, მოგვწერე და დაგეხმარებით.",
    },
    {
      h2: "დიზაინის იდეები",
      bullets: [
        { term: "დაბადების დღე", text: "სახელი, თარიღი და საყვარელი ფოტო." },
        { term: "წყვილისთვის", text: "ორი ჭიქა ერთმანეთთან შეხამებული წარწერებით." },
        { term: "ოფისისთვის", text: "კომპანიის ლოგო ან სლოგანი, თანამშრომლის სახელით." },
        { term: "მასწავლებლისთვის ან მწვრთნელისთვის", text: "მადლობის წარწერა და კლასის ან გუნდის ფოტო." },
        { term: "შინაური ცხოველი", text: "შენი ძაღლის ან კატის ფოტო და სახელი." },
      ],
    },
    {
      h2: "ჭიქა საჩუქრად",
      body: "ჭიქაზე ბეჭდვა კარგი იდეაა დაბადების დღეზე, ახალ წელზე, დედის დღეზე, ვალენტინობაზე თუ მასწავლებლის დასაჩუქრებლად. საკუთარი იდეა არ გაქვს? კატალოგში ასობით მზა დიზაინია ქართული წარწერებით.",
      links: [
        { href: "/designs", label: "მზა დიზაინების კატალოგი" },
        { href: "/maisurebi-kartuli-tsartserebit", label: "მაისურები ქართული წარწერით" },
      ],
    },
    {
      h2: "ერთი ჭიქა თუ მთელი ოჯახისთვის",
      body: "შეგიძლია ერთი ჭიქა შეუკვეთო, ან რამდენიმე — თითოეული განსხვავებული ფოტოთი ან სახელით, მთელი ოჯახისთვის ან მეგობრებისთვის. ერთნაირი დიზაინის ჭიქები კარგია ღონისძიებისთვისაც: ქორწილისთვის, იუბილესთვის ან კლასელების შეხვედრისთვის.",
    },
    {
      h2: "ჭიქები კომპანიის ლოგოთი",
      body: "ბრენდირებული ჭიქები ოფისისთვის, კლიენტებისთვის ან ღონისძიებისთვის — კომპანიის ლოგოთი. ჭიქას ყოველდღიურად იყენებენ, ამიტომ ლოგო მუდმივად თვალწინაა — ოფისში, სახლში თუ შეხვედრაზე. დიდ რაოდენობაზე ფასდაკლებაა, კომპანიებს ვუწერთ ინვოისს. მოგვწერე და ფასს და ვადას შეგითანხმებთ.",
      links: [
        { href: "/korporatiuli-sachukrebi", label: "კორპორატიული საჩუქრები" },
        CORPORATE_LINK,
      ],
    },
    {
      h2: "ვადა, მიწოდება და შოურუმი",
      body: `შეკვეთა მზადდება ${LEAD_TIME_KA}ში. ${DELIVERY_KA}`,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ჭიქაზე ბეჭდვაზე",
  faq: [
    { q: "ერთი ჭიქის შეკვეთა შეიძლება?", a: "დიახ, საიტიდან ერთი ჭიქის შეკვეთაც შეგიძლია — ან რამდენიმესი, თითოეული სხვადასხვა ფოტოთი ან სახელით." },
    { q: "რისი დაბეჭდვა შეიძლება ჭიქაზე?", a: "ფოტოს, წარწერის ან ლოგოს — ან მათი ერთად." },
    { q: "რამდენ ხანში მზადდება?", a: `${LEAD_TIME_KA}. დიდ კორპორატიულ შეკვეთაზე ვადა რაოდენობაზეა დამოკიდებული.` },
    { q: "ქართული წარწერა შეიძლება?", a: "დიახ. ტექსტი კონსტრუქტორში დაწერე, ან აირჩიე მზა დიზაინი ქართული წარწერით." },
    { q: "როგორ ვნახო, როგორ გამოჩნდება დიზაინი?", a: "ჭიქის კონსტრუქტორში დიზაინს ეკრანზევე ხედავ — შეკვეთამდე." },
    {
      q: "კომპანიის ლოგოთი ბევრ ჭიქას დაბეჭდავთ?",
      a: "დიახ. დიდ რაოდენობაზე ფასდაკლებაა და ინვოისს ვწერთ — მოგვწერე და დეტალებს შევათანხმებთ.",
    },
    { q: "რეგიონებში აგზავნით?", a: "დიახ, კურიერით ვაწვდით მთელ საქართველოში." },
  ],
  cta: {
    h2: "შექმენი შენი ჭიქა",
    body: "ატვირთე ფოტო ან დაწერე ტექსტი და შეუკვეთე რამდენიმე წუთში. კომპანიის შეკვეთისთვის მოგვწერე.",
    links: [MUG_LINK, ...CONTACT_LINKS],
  },
  serviceType: "ჭიქაზე ბეჭდვა",
};

// ── Real-work corporate photos (public/portfolio/corporate/) ────────────────
//
// Same mechanism as the kit photos (960×1200 4:5 WebP, EXIF stripped): real
// branded orders — hoodies first (the top New Year gift), then a kit, polos,
// T-shirts and a cap. None of them is in the "ჩვენი კორპორატიული ნამუშევრები"
// gallery lower on the page (lib/corporateWork.ts picks from portfolio_items at
// runtime). Alt texts never name the client company.

const corporatePhoto = (file: string, alt: string): ServiceImage => ({
  src: `/portfolio/corporate/${file}.webp`,
  alt,
  ...KIT_PHOTO,
});

export const CORPORATE_GIFTS_GALLERY: ServiceImage[] = [
  corporatePhoto(
    "iisferi-hudebi-logo-mkerdze-zurgze",
    "იისფერი ჰუდები ორგანიზაციის თეთრი ლოგოთი — პატარა მკერდზე, დიდი ფიფქისებრი ემბლემით ზურგზე",
  ),
  corporatePhoto(
    "korporatiuli-nakrebi-polo-hudi-chanta",
    "კორპორატიული ნაკრები ერთ სტილში: თეთრი პოლო, მწვანე ჰუდი და ნაჭრის ჩანთა ორგანიზაციის ფერადი ლოგოთი",
  ),
  corporatePhoto(
    "shavi-hudebi-logo-mkerdze-zurgze",
    "შავი ჰუდები ფერადი ლოგოთი — პატარა მკერდზე და დიდი ზურგზე, საახალწლო კორპორატიული საჩუქრის იდეა",
  ),
  corporatePhoto(
    "lurji-elviani-hudebi-logo",
    "ლურჯი და მუქი ლურჯი ელვიანი ჰუდები კომპანიის ფერადი ლოგოთი და წარწერით მკერდზე, დროშით სახელოზე",
  ),
  corporatePhoto(
    "shavi-natsrisferi-poloebi-logo",
    "შავი და ნაცრისფერი პოლოები კომპანიის თეთრი ლოგოთი — შავზე დიდი ლოგო ზურგზე, ნაცრისფერზე პატარა მკერდზე",
  ),
  corporatePhoto(
    "poloebi-logo-tanamshromlis-sakheli",
    "მუქი მწვანე და ლურჯი პოლოები კომპანიის ლოგოთი მკერდზე, ერთზე თანამშრომლის სახელიც",
  ),
  corporatePhoto(
    "maisurebi-sami-feri-logo",
    "შავი, თეთრი და ნაცრისფერი მაისურები კომპანიის ფერადი ლოგოთი — შავზე დიდი წარწერა ზურგზე, დანარჩენზე ლოგო მკერდზე",
  ),
  corporatePhoto("shavi-kepi-logo", "შავი კეპი კომპანიის თეთრი ლოგოთი წინა მხარეს"),
];

// ── /korporatiuli-sachukrebi ────────────────────────────────────────────────

export const CORPORATE_GIFTS_PAGE: ServicePageCopy = {
  slug: "korporatiuli-sachukrebi",
  path: "/korporatiuli-sachukrebi",
  seo: {
    title: "კორპორატიული საჩუქრები და ბრენდირება ლოგოთი | maika.ge",
    description:
      `კორპორატიული საჩუქრები და ბრენდირება ლოგოთი: ჰუდები, მაისურები, კეპები, ${MUG_ORDERABLE ? "ჭიქები, " : ""}ჩანთები და ქეისები. ინვოისი, ხელშეკრულება, სახელმწიფო შესყიდვები.`,
  },
  name: SERVICE_PAGE_NAMES["korporatiuli-sachukrebi"],
  h1: "კორპორატიული საჩუქრები ლოგოთი",
  intro:
    "ვამზადებთ ბრენდირებულ საჩუქრებს თანამშრომლებისთვის, პარტნიორებისთვის და კლიენტებისთვის — კომპანიის ლოგოთი, ერთ სტილში. კორპორატიული საჩუქრები კარგად მუშაობს ახალ წელზე, კომპანიის იუბილეზე, კონფერენციაზე, ტრენინგზე თუ ახალი თანამშრომლის მისასალმებლად. შენ ლოგოს გვიგზავნი, მაკეტს, ბეჭდვას და შეფუთვას ჩვენ ვაკეთებთ.",
  heroLinks: [...CONTACT_LINKS, CORPORATE_LINK],
  images: [
    { src: "/services/tote-pasticceria.webp", alt: "ნაჭრის ჩანთა კომპანიის ლოგოთი — კორპორატიული საჩუქარი maika.ge-დან", width: 900, height: 1200 },
    MUG_ORDERABLE
      ? { src: "/products/mug/mug-white-front.webp", alt: "თეთრი ჭიქა ბრენდირებისთვის, კომპანიის ლოგოთი", width: 868, height: 796 }
      : { src: "/showroom/hoodie-black-front.webp", alt: "შავი ჰუდი ბრენდირებისთვის, კომპანიის ლოგოთი — კორპორატიული საჩუქარი", width: 809, height: 949 },
  ],
  sections: [
    {
      h2: "რა შეიძლება იყოს კორპორატიული საჩუქრები",
      bullets: [
        { term: "მაისურები და პოლოები", text: "ლოგო წინა მხარეს, ზურგზე ან ორივე მხარეს." },
        { term: "ჰუდები და ბომბერები", text: "თბილი და პრაქტიკული საჩუქარი, ბეჭდვით ან ქარგვით." },
        { term: "კეპები", text: "ნაბეჭდი ან ნაქარგი ლოგოთი." },
        ...ifMug({ term: "ჭიქები", text: "ლოგოთი, სლოგანით ან თანამშრომლის სახელით." }),
        { term: "ნაჭრის ჩანთები", text: "ღონისძიებისთვის, კონფერენციისთვის ან მაღაზიისთვის." },
        { term: "ტელეფონის ქეისები", text: "ძირითადად iPhone, Xiaomi და Samsung მოდელებზე." },
      ],
      links: [
        { href: "/t-shirt", label: "მაისურები" },
        { href: "/hoodie", label: "ჰუდები" },
        { href: "/cap", label: "კეპები" },
        ...ifMug({ href: "/mug", label: "ჭიქები" }),
        { href: "/tote-bag", label: "ნაჭრის ჩანთები" },
        { href: "/phone-case", label: "ტელეფონის ქეისები" },
      ],
    },
    {
      h2: "ჩვენ მიერ დამზადებული კორპორატიული საჩუქრები",
      body: "ყველა ფოტო ჩვენი რეალური შეკვეთიდანაა: ჰუდები, პოლოები, მაისურები, კეპი და ნაჭრის ჩანთა კომპანიის ლოგოთი — ერთ სტილში, მკერდზე, ზურგზე ან ორივე მხარეს.",
      gallery: CORPORATE_GIFTS_GALLERY,
    },
    {
      h2: "ჰუდი და მაისური — საჩუქარი, რომელსაც ატარებენ",
      body: "ჰუდს და მაისურს თანამშრომელი თუ კლიენტი ყოველდღე იცვამს, ამიტომ კომპანიის ლოგო ოფისის გარეთაც ჩანს. ვამზადებთ ერთ სტილში, თითოეულის ზომით: ლოგო მკერდზე, ზურგზე ან ორივე მხარეს, ბეჭდვით ან ქარგვით. ზამთარში თბილი ჰუდი განსაკუთრებით პრაქტიკული საჩუქარია, მაისური და პოლო კი — ღონისძიებისა და გუნდისთვის.",
      links: [
        { href: "/hoodie", label: "ჰუდები" },
        { href: "/t-shirt", label: "მაისურები" },
        { href: "/corporate", label: "მაისურების ბრენდირება ლოგოთი" },
      ],
    },
    {
      h2: "საჩუქრების ბრენდირება: მეთოდები",
      bullets: [
        { term: "DTF ბეჭდვა", text: "ფერადი ლოგო ან ფოტო ნებისმიერ რაოდენობაზე, ერთი ცალიდანაც." },
        { term: "შოლკოგრაფია", text: "დიდი ტირაჟისთვის: რაც მეტია რაოდენობა, მით იაფია ერთი ცალი." },
        { term: "ქარგვა", text: "დიდი რაოდენობისთვის — პრემიუმ იერი პოლოებზე, ჰუდებზე და კეპებზე." },
      ],
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
        { href: "/logos-kargva", label: "ლოგოს ქარგვა" },
        ...ifMug({ href: "/chiqaze-bechdva", label: "ჭიქაზე ბეჭდვა" }),
      ],
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "გვიგზავნი ლოგოს და გვეუბნები, რა ნივთები, რა რაოდენობა და რა ზომები გჭირდება.",
        "ვარჩევთ ბრენდირების მეთოდს და გითანხმებთ მაკეტს.",
        "ვამზადებთ, ვფუთავთ და კურიერით გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "იდეები სხვადასხვა შემთხვევისთვის",
      bullets: [
        { term: "ახალი თანამშრომლის ნაკრები", text: MUG_ORDERABLE ? "მაისური, ჭიქა და ნაჭრის ჩანთა კომპანიის ლოგოთი." : "მაისური, ჰუდი და ნაჭრის ჩანთა კომპანიის ლოგოთი." },
        { term: "კონფერენცია და ტრენინგი", text: "ნაჭრის ჩანთა და მაისური ღონისძიების ლოგოთი." },
        { term: "გუნდური გასვლა ან კორპორატიული ტურნირი", text: "ერთნაირი მაისურები და კეპები." },
        { term: "კლიენტები და პარტნიორები", text: `${MUG_ORDERABLE ? "ჰუდი, ჭიქა" : "ჰუდი, კეპი"} ან ტელეფონის ქეისი — ყოველდღიური ნივთი, რომელზეც შენი ბრენდი ჩანს.` },
      ],
      note: "პირადი საჩუქარი გჭირდება ერთი ადამიანისთვის? ფოტოთი ან წარწერით ერთ ცალსაც დაგიბეჭდავთ.",
      links: [{ href: "/saakhaltslo-sachukari-fototi", label: "საახალწლო საჩუქარი ფოტოთი" }],
    },
    {
      h2: "დოკუმენტები და სახელმწიფო შესყიდვები",
      body: "ინვოისს ყოველთვის ვწერთ. მოთხოვნის შემთხვევაში ვაფორმებთ ხელშეკრულებას, მიღება-ჩაბარების აქტს, სასაქონლო ზედნადებს და საგადასახადო ანგარიშ-ფაქტურას, დოკუმენტებს კი ელექტრონული ხელმოწერითაც ვადასტურებთ. ვმონაწილეობთ სახელმწიფო შესყიდვებში და ფასების კვლევაში.",
    },
    {
      h2: "ლოგოს ფაილი",
      body: "გამოგვიგზავნე ლოგო მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ ლოგო მხოლოდ დაბალი ხარისხით გაქვს, მაკეტის მომზადებაში დაგეხმარებით. მაკეტში ჩანს, სად და რა ზომით იქნება ლოგო თითოეულ ნივთზე — წარმოებას მისი შეთანხმების შემდეგ ვიწყებთ.",
    },
    {
      h2: "ფასი და ვადა",
      body: "ფასი დამოკიდებულია ნივთზე, ბრენდირების მეთოდსა და რაოდენობაზე; დიდ რაოდენობაზე ფასდაკლებაა. ვადაც ტექნოლოგიასა და რაოდენობაზეა დამოკიდებული — ზუსტ ფასს და ვადას შეკვეთისას შეგითანხმებთ.",
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
    {
      h2: "ვისთან ვთანამშრომლობთ",
      body: `${PARTNERS_KA} ვამზადებთ ბრენდირებულ პროდუქციას საერთაშორისო და ქართული ბრენდებისთვის.`,
      links: [{ href: "/portfolio", label: "ჩვენი ნამუშევრები" }],
    },
  ],
  faqHeading: "ხშირი კითხვები კორპორატიულ საჩუქრებზე",
  faq: [
    { q: "ინვოისს გვიწერთ?", a: "დიახ, ინვოისს ყოველთვის ვწერთ." },
    {
      q: "რა დოკუმენტებს აფორმებთ?",
      a: "მოთხოვნის შემთხვევაში — ხელშეკრულებას, მიღება-ჩაბარების აქტს, სასაქონლო ზედნადებს და საგადასახადო ანგარიშ-ფაქტურას, ელექტრონული ხელმოწერითაც.",
    },
    { q: "სახელმწიფო შესყიდვებში მონაწილეობთ?", a: "დიახ, ვმონაწილეობთ სახელმწიფო შესყიდვებში და ფასების კვლევაში." },
    { q: "ფასდაკლება გაქვთ?", a: "დიახ, დიდ რაოდენობაზე ფასდაკლებაა. ზუსტ ფასს შეკვეთის დეტალების მიხედვით დაგითვლით." },
    {
      q: "რამდენ ხანში მზადდება შეკვეთა?",
      a: "ვადა ბრენდირების ტექნოლოგიასა და რაოდენობაზეა დამოკიდებული. ზუსტ ვადას შეკვეთისას შეგითანხმებთ.",
    },
    { q: "რომელი ტელეფონების ქეისები გაქვთ?", a: "ძირითადად iPhone, Xiaomi და Samsung მოდელების." },
  ],
  cta: {
    h2: "მოგვწერე შენი კომპანიის შესახებ",
    body: "გამოგვიგზავნე ლოგო, ნივთების სია და რაოდენობა — მაკეტს, ფასს და ვადას შეგითანხმებთ.",
    links: [...CONTACT_LINKS, CORPORATE_LINK],
  },
  serviceType: "კორპორატიული საჩუქრები",
};

// ── /maisurebi-kartuli-tsartserebit ─────────────────────────────────────────

export const GEORGIAN_TEXT_TEES_PAGE: ServicePageCopy = {
  slug: "maisurebi-kartuli-tsartserebit",
  path: "/maisurebi-kartuli-tsartserebit",
  seo: {
    title: "მაისურები ქართული წარწერით — მზა დიზაინები | maika.ge",
    description: `მაისურები ქართული წარწერით: ასობით მზა დიზაინი კატალოგში ან შენი საკუთარი ტექსტი. ბეჭდვა ერთი ცალიდან, მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["maisurebi-kartuli-tsartserebit"],
  h1: "მაისურები ქართული წარწერით",
  intro: `ქართული ასოები თავისთავად ლამაზია — და მაისურზე განსაკუთრებით. მაისურები ქართული წარწერით maika.ge-ზე ორნაირად შეგიძლია შეუკვეთო: აირჩიე ერთ-ერთი ასობით მზა დიზაინიდან კატალოგში — ქართული წარწერები, საქართველოს დროშა და სიმბოლიკა, იუმორი, სპორტი — ან დაწერე საკუთარი ტექსტი. დაგიბეჭდავთ ერთი ცალიდანაც, შეკვეთა კი მზადდება ${LEAD_TIME_KA}ში.`,
  heroLinks: [
    { href: "/designs", label: "მზა დიზაინების კატალოგი" },
    DESIGNER_LINK,
  ],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "თეთრი მაისური ქართული წარწერისთვის", width: 646, height: 948 },
    { src: "/showroom/tee-red-front.webp", alt: "წითელი მაისური — ქართული ასოებით დაბეჭდილი დიზაინისთვის", width: 704, height: 960 },
  ],
  sections: [
    {
      h2: "მაისურები ქართული წარწერით — მზა დიზაინები კატალოგში",
      body: "კატალოგში დიზაინები კატეგორიებადაა დალაგებული: ქართული, პატრიოტული, ქართული სუფრა, სასაცილო, წყვილები, სპორტი, მოგზაურობა და სხვა. აირჩიე დიზაინი, მერე ნივთი, ფერი და ზომა — და შეუკვეთე ონლაინ.",
      links: [
        { href: "/designs", label: "მზა დიზაინების კატალოგი" },
        { href: "/design/kartuli", label: "დიზაინის მაგალითი ქართული წარწერით" },
      ],
    },
    {
      h2: "შენი საკუთარი ქართული ტექსტი",
      body: "გინდა სახელი, ციტატა, ლექსის სტრიქონი, გუნდის დევიზი ან შიდა ხუმრობა? კონსტრუქტორში დაწერე ტექსტი, ან აღწერე იდეა და AI დიზაინს უფასოდ შეგიქმნის. როგორ გამოჩნდება მაისურზე, ეკრანზევე ნახავ.",
      links: [DESIGNER_LINK],
    },
    {
      h2: "რაზე დაიბეჭდება",
      body: `ქართული წარწერა შეიძლება დაიბეჭდოს მაისურზე (მათ შორის oversize და საბავშვო მოდელებზე), ჰუდზე${MUG_ORDERABLE ? ", ნაჭრის ჩანთაზე და ჭიქაზეც" : " და ნაჭრის ჩანთაზეც"}. პრინტის სტანდარტული ზომა A4-ია, მაქსიმალური — A3. ერთ შეკვეთაში შეგიძლია რამდენიმე სხვადასხვა დიზაინი და ზომა შეუკვეთო — მაგალითად, მთელი ოჯახისთვის.`,
      links: [
        { href: "/t-shirt", label: "მაისურები" },
        { href: "/hoodie", label: "ჰუდები" },
        { href: "/tote-bag", label: "ნაჭრის ჩანთები" },
        ...ifMug({ href: "/chiqaze-bechdva", label: "ჭიქაზე ბეჭდვა" }),
      ],
    },
    {
      h2: "როგორ ვბეჭდავთ",
      body: "ნივთები DTF ბეჭდვით იბეჭდება: წარწერა მკაფიოა, ფერი ნათელი, და ერთი ცალის დაბეჭდვაც შეიძლება. დიდ რაოდენობაზე შოლკოგრაფიასაც გირჩევთ.",
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
      ],
    },
    {
      h2: "როგორ შევუკვეთო",
      steps: [
        "გახსენი კატალოგი და აირჩიე დიზაინი, ან კონსტრუქტორში დაწერე შენი ტექსტი.",
        "აირჩიე ნივთი, ფერი და ზომა — როგორ გამოჩნდება, ეკრანზევე ნახავ.",
        "გადაიხადე ონლაინ, ან მოდი შოურუმში და შეუკვეთე ადგილზე.",
      ],
    },
    {
      h2: "ფერი და ზომა",
      body: "მუქ წარწერას თეთრ, ნაცრისფერ ან ყვითელ მაისურზე უკეთესი კონტრასტი აქვს, ღია წარწერას — შავ, მუქ ლურჯ ან წითელ მაისურზე. ზომა აირჩიე ზომების ცხრილით, რომელიც თითოეული მოდელის გვერდზეა; ეჭვი თუ გაქვს, მოგვწერე და დაგეხმარებით.",
    },
    {
      h2: "ღონისძიებისა და გუნდისთვის",
      body: "ერთნაირი მაისურები ქართული წარწერით კარგად გამოიყურება ღონისძიებაზე, ფესტივალზე, გუნდურ გასვლაზე თუ ოჯახურ თავყრილობაზე. დიდ რაოდენობაზე ფასდაკლებაა, კომპანიებს ვუწერთ ინვოისს.",
      links: [CORPORATE_LINK],
    },
    {
      h2: "საჩუქრად და სამოგზაუროდ",
      body: "ქართული წარწერიანი მაისური კარგი საჩუქარია უცხოეთში მცხოვრები მეგობრისთვის, სტუმრისთვის ან ოჯახის წევრისთვის — და საქართველოს ნაწილი, რომელიც ყოველდღე თან გაქვს. წყვილისთვის ან მეგობრებისთვის ერთნაირი დიზაინიც შეგიძლია შეუკვეთო. თუ საჩუქრის ზომაში არ ხარ დარწმუნებული, ზომების ცხრილი დაგეხმარება.",
    },
    {
      h2: "ვადა, მიწოდება და შოურუმი",
      body: `შეკვეთა მზადდება ${LEAD_TIME_KA}ში. ${DELIVERY_KA}`,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ქართული წარწერის მაისურებზე",
  faq: [
    { q: "ერთი მაისურის შეკვეთა შეიძლება?", a: "დიახ, ერთი ცალიდანაც ვბეჭდავთ — როგორც კატალოგის მზა დიზაინს, ისე შენს საკუთარ ტექსტს." },
    {
      q: "ჩემს ტექსტს დამიბეჭდავთ?",
      a: "დიახ. კონსტრუქტორში დაწერე ტექსტი ან ატვირთე შენი დიზაინი — როგორ გამოჩნდება, ეკრანზევე ნახავ.",
    },
    { q: "რამდენ ხანში მზადდება?", a: `${LEAD_TIME_KA}. დიდ რაოდენობაზე ვადა რაოდენობაზეა დამოკიდებული.` },
    { q: "ჰუდზეც დაიბეჭდება?", a: MUG_ORDERABLE ? "დიახ — ჰუდზე, ნაჭრის ჩანთაზე და ჭიქაზეც." : "დიახ — ჰუდზეც და ნაჭრის ჩანთაზეც." },
    { q: "რა ზომის შეიძლება იყოს წარწერა?", a: "პრინტის სტანდარტული ზომა A4-ია, მაქსიმალური — A3." },
    { q: "რეგიონებში აგზავნით?", a: "დიახ, კურიერით ვაწვდით მთელ საქართველოში." },
  ],
  cta: {
    h2: "აირჩიე შენი ქართული წარწერა",
    body: "დაათვალიერე კატალოგი ან შექმენი საკუთარი დიზაინი და შეუკვეთე რამდენიმე წუთში.",
    links: [{ href: "/designs", label: "მზა დიზაინების კატალოგი" }, DESIGNER_LINK, ...CONTACT_LINKS],
  },
  serviceType: "მაისურებზე ბეჭდვა ქართული წარწერით",
};

// ── Phase 3: /telefonis-qeisebi, /natsris-chantebi, /zhiletebi-da-satsvimrebi ─
//
// Same rules as phase 2: no price, no lari amount, no published quantity.
// Vests and raincoats are sewn to order and not sold on the site: no
// material, colour, size, quantity or price is stated — only made to order,
// branding with logo / text (DTF, შოლკოგრაფია, embroidery where suitable),
// company paperwork and a contact CTA. No photo of them exists, so that page
// has none (better none than a wrong one).

const PHONE_CASE_LINK: ServiceLink = { href: "/phone-case", label: "შექმენი ქეისი ონლაინ" };

export const PHONE_CASES_PAGE: ServicePageCopy = {
  slug: "telefonis-qeisebi",
  path: "/telefonis-qeisebi",
  seo: {
    title: "ტელეფონის ქეისები შენი დიზაინით და ფოტოთი | maika.ge",
    description: `ტელეფონის ქეისები შენი ფოტოთი, წარწერით ან დიზაინით — ძირითადად iPhone, Xiaomi და Samsung მოდელებზე. მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["telefonis-qeisebi"],
  h1: "ტელეფონის ქეისები შენი დიზაინით",
  intro: `ტელეფონის ქეისი შენი ფოტოთი, წარწერით ან დიზაინით — ნივთი, რომელიც ყოველდღე ხელში გიჭირავს და მხოლოდ შენ გაქვს. maika.ge-ზე ქეისის დიზაინს თავად აწყობ ონლაინ: ატვირთავ ფოტოს, დაწერ ტექსტს ან იდეას აღწერ და AI დიზაინს შეგიქმნის. როგორ გამოჩნდება, ეკრანზევე ხედავ, შეკვეთა კი მზადდება ${LEAD_TIME_KA}ში.`,
  heroLinks: [PHONE_CASE_LINK, ...CONTACT_LINKS.slice(1, 2)],
  images: [
    { src: "/services/phone-case-line-art.webp", alt: "თეთრი ტელეფონის ქეისი ხაზოვანი ნახატით, დაბეჭდილი maika.ge-ზე, შოურუმის ძველი ტელეფონის გვერდით", width: 900, height: 1200 },
    { src: "/services/phone-case-black.webp", alt: "შავი ტელეფონის ქეისი თეთრი ნახატით — დაბეჭდილი შეკვეთით", width: 900, height: 1200 },
  ],
  sections: [
    {
      h2: "რომელი ტელეფონებისთვის",
      body: "ქეისებს ძირითადად iPhone, Xiaomi და Samsung მოდელებისთვის ვამზადებთ. თუ არ ხარ დარწმუნებული, გვაქვს თუ არა ქეისი შენი ტელეფონისთვის, შეკვეთამდე მოგვწერე და გეტყვით.",
    },
    {
      h2: "რა შეიძლება დაიბეჭდოს ტელეფონის ქეისზე",
      bullets: [
        { term: "ფოტო", text: "ოჯახის, მეგობრების, შინაური ცხოველის ან დასამახსოვრებელი მოგზაურობის." },
        { term: "წარწერა", text: "სახელი, ინიციალები, ციტატა ან ხუმრობა — ქართულად თუ ნებისმიერ ენაზე." },
        { term: "დიზაინი", text: "შენი ნახატი, ლოგო ან AI-ით შექმნილი გამოსახულება." },
      ],
    },
    {
      h2: "როგორ შევუკვეთო ქეისი ონლაინ",
      steps: [
        "გახსენი ქეისის კონსტრუქტორი და ატვირთე ფოტო, დაწერე ტექსტი ან აღწერე იდეა — AI დიზაინს უფასოდ შეგიქმნის.",
        "განალაგე დიზაინი — როგორ გამოჩნდება ქეისზე, ეკრანზევე ნახავ.",
        "გადაიხადე ონლაინ, ან მოდი შოურუმში და შეუკვეთე ადგილზე.",
      ],
      links: [PHONE_CASE_LINK],
    },
    {
      h2: "ფოტოს მომზადება",
      body: "ქეისი ვიწრო და მაღალია, ამიტომ ვერტიკალური ფოტო საუკეთესოდ ერგება. მთავარი დეტალი — სახე ან წარწერა — ცენტრთან ახლოს მოაქციე, რომ კამერის ადგილს არ დაემთხვეს. ატვირთე მაღალი გარჩევადობის ფოტო, პირდაპირ კამერიდან და არა სოციალური ქსელიდან გადმოწერილი შეკუმშული ასლი. თუ ფაილი კარგი ხარისხის არ გაქვს, მოგვწერე და დაგეხმარებით.",
    },
    {
      h2: "ქეისი საჩუქრად",
      body: "ქეისი შენი ფოტოთი კარგი საჩუქარია დაბადების დღეზე, ვალენტინობაზე ან უბრალოდ ისე — წყვილის ფოტო, ოჯახის სურათი ან მეგობრების შიდა ხუმრობა. საკუთარი იდეა არ გაქვს? კატალოგში ასობით მზა დიზაინია ქართული წარწერებით.",
      links: [{ href: "/designs", label: "მზა დიზაინების კატალოგი" }],
    },
    {
      h2: "ქეისები კომპანიის ლოგოთი",
      body: "ბრენდირებული ტელეფონის ქეისები კლიენტებისთვის, პარტნიორებისთვის ან თანამშრომლებისთვის — ყოველდღიური ნივთი, რომელზეც შენი ბრენდი მუდმივად ჩანს. დიდ რაოდენობაზე ფასდაკლებაა, კომპანიებს ვუწერთ ინვოისს. მოგვწერე და ფასს და ვადას შეგითანხმებთ.",
      links: [{ href: "/korporatiuli-sachukrebi", label: "კორპორატიული საჩუქრები" }, CORPORATE_LINK],
    },
    {
      h2: "ვადა, მიწოდება და შოურუმი",
      body: `შეკვეთა მზადდება ${LEAD_TIME_KA}ში. ${DELIVERY_KA}`,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ტელეფონის ქეისებზე",
  faq: [
    { q: "რომელი ტელეფონების ქეისები გაქვთ?", a: "ძირითადად iPhone, Xiaomi და Samsung მოდელების. სხვა მოდელზე შეკვეთამდე მოგვწერე." },
    { q: "ერთი ქეისის შეკვეთა შეიძლება?", a: "დიახ, საიტიდან ერთი ქეისის შეკვეთაც შეგიძლია." },
    { q: "რამდენ ხანში მზადდება?", a: `${LEAD_TIME_KA}. კორპორატიულ შეკვეთაზე ვადა რაოდენობაზეა დამოკიდებული.` },
    { q: "როგორ ვნახო, როგორ გამოჩნდება დიზაინი?", a: "ქეისის კონსტრუქტორში დიზაინს ეკრანზევე ხედავ — შეკვეთამდე." },
    { q: "რეგიონებში აგზავნით?", a: "დიახ, კურიერით ვაწვდით მთელ საქართველოში." },
  ],
  cta: {
    h2: "შექმენი შენი ქეისი",
    body: "ატვირთე ფოტო ან დაწერე ტექსტი და შეუკვეთე რამდენიმე წუთში. კომპანიის შეკვეთისთვის მოგვწერე.",
    links: [PHONE_CASE_LINK, ...CONTACT_LINKS],
  },
  serviceType: "ტელეფონის ქეისზე ბეჭდვა",
};

// ── /natsris-chantebi ───────────────────────────────────────────────────────

const TOTE_LINK: ServiceLink = { href: "/tote-bag", label: "შექმენი ჩანთა ონლაინ" };

export const TOTE_BAGS_PAGE: ServicePageCopy = {
  slug: "natsris-chantebi",
  path: "/natsris-chantebi",
  seo: {
    title: "ნაჭრის ჩანთები ლოგოთი და დიზაინით | maika.ge",
    description: `ნაჭრის ჩანთები შენი დიზაინით ან კომპანიის ლოგოთი — პირადად, ღონისძიებისთვის ან ბიზნესისთვის. შეუკვეთე ონლაინ, მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["natsris-chantebi"],
  h1: "ნაჭრის ჩანთები ლოგოთი და დიზაინით",
  intro:
    "ნაჭრის ჩანთა ყოველდღიური ნივთია — მაღაზიაში, სამსახურში, უნივერსიტეტში თუ მოგზაურობისას. შენი დიზაინით, ფოტოთი ან წარწერით ის პირად აქსესუარად იქცევა, კომპანიის ლოგოთი კი — ბრენდის რეკლამად, რომელიც ქალაქში დადის. ერთ ჩანთას საიტიდან შეუკვეთავ, ღონისძიებისა თუ კომპანიისთვის კი დიდ რაოდენობასაც დაგიმზადებთ.",
  heroLinks: [TOTE_LINK, CORPORATE_LINK],
  images: [
    { src: "/services/tote-epam.webp", alt: "შავი ნაჭრის ჩანთა EPAM-ის ლოგოთი — maika.ge-ს კორპორატიული შეკვეთა", width: 900, height: 1200 },
    { src: "/services/tote-red.webp", alt: "წითელი ნაჭრის ჩანთა ქართული წარწერით, დაბეჭდილი maika.ge-ზე", width: 900, height: 1200 },
    { src: "/services/tote-pasticceria.webp", alt: "თეთრი ნაჭრის ჩანთა საკონდიტროს ლოგოთი — ბრენდირებული შეკვეთა", width: 900, height: 1200 },
  ],
  sections: [
    {
      h2: "ნაჭრის ჩანთა შენი დიზაინით",
      body: "პირადი ჩანთისთვის ატვირთე ფოტო ან ნახატი, დაწერე ტექსტი ან აირჩიე მზა დიზაინი კატალოგიდან — ქართული წარწერები, იუმორი, მოგზაურობა და სხვა. იდეა თუ გაქვს, AI დიზაინს უფასოდ შეგიქმნის. როგორ გამოჩნდება, კონსტრუქტორში ეკრანზევე ნახავ.",
      links: [TOTE_LINK, { href: "/designs", label: "მზა დიზაინების კატალოგი" }],
    },
    {
      h2: "ჩანთა საჩუქრად",
      body: "ნაჭრის ჩანთა შენი ფოტოთი ან წარწერით კარგი საჩუქარია მეგობრისთვის, მასწავლებლისთვის ან ოჯახის წევრისთვის — პრაქტიკული ნივთი, რომელსაც ყოველდღე გამოიყენებს. ერთ შეკვეთაში რამდენიმე სხვადასხვა დიზაინის ჩანთაც შეგიძლია შეუკვეთო.",
    },
    {
      h2: "ჩანთები ლოგოთი კომპანიისა და ღონისძიებისთვის",
      bullets: [
        { term: "კონფერენცია და ტრენინგი", text: "მონაწილის ნაკრები — ჩანთა ღონისძიების ლოგოთი." },
        { term: "მაღაზია და კაფე", text: "მრავალჯერადი ჩანთა შენი ბრენდით, პაკეტის ნაცვლად." },
        { term: "ფესტივალი და გამოფენა", text: "ერთნაირი ჩანთები სტუმრებისა და მოხალისეებისთვის." },
        { term: "თანამშრომლები და კლიენტები", text: "პრაქტიკული საჩუქარი, რომელსაც ყოველდღე იყენებენ." },
      ],
      note: "დიდ რაოდენობაზე ფასდაკლებაა, კომპანიებს ვუწერთ ინვოისს.",
      links: [{ href: "/korporatiuli-sachukrebi", label: "კორპორატიული საჩუქრები" }, CORPORATE_LINK],
    },
    {
      h2: "ბრენდირების მეთოდები",
      bullets: [
        { term: "DTF ბეჭდვა", text: "ფერადი ლოგო, ფოტო ან დეტალური დიზაინი, ერთი ცალიდანაც." },
        { term: "შოლკოგრაფია", text: "დიდი ტირაჟისთვის: რაც მეტია რაოდენობა, მით იაფია ერთი ცალი." },
      ],
      note: "მეთოდს დიზაინისა და რაოდენობის მიხედვით ერთად ვარჩევთ.",
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
      ],
    },
    {
      h2: "როგორ შევუკვეთო",
      steps: [
        "პირადი ჩანთისთვის გახსენი კონსტრუქტორი, ატვირთე დიზაინი და შეუკვეთე ონლაინ — ან მოდი შოურუმში.",
        "კომპანიის შეკვეთისთვის გამოგვიგზავნე ლოგო და გვითხარი, რამდენი ჩანთა გჭირდება.",
        "მაკეტს — პრინტის ადგილს და ზომას — შეგითანხმებთ, შემდეგ ვბეჭდავთ და გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "ლოგოს ფაილი",
      body: "ლოგო გამოგვიგზავნე მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ ფაილი არ გაქვს ან დაბალი ხარისხისაა, მაკეტის მომზადებაში დაგეხმარებით.",
    },
    {
      h2: "ვადა, მიწოდება და შოურუმი",
      body: `საიტიდან შეკვეთილი ჩანთა მზადდება ${LEAD_TIME_KA}ში; დიდ კორპორატიულ შეკვეთაზე ვადა რაოდენობაზეა დამოკიდებული. ${DELIVERY_KA}`,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ნაჭრის ჩანთებზე",
  faq: [
    { q: "ერთი ჩანთის შეკვეთა შეიძლება?", a: "დიახ, საიტიდან ერთი ჩანთის შეკვეთაც შეგიძლია." },
    {
      q: "კომპანიის ლოგოთი ბევრ ჩანთას დაბეჭდავთ?",
      a: "დიახ. დიდ რაოდენობაზე ფასდაკლებაა და ინვოისს ვწერთ — მოგვწერე და დეტალებს შევათანხმებთ.",
    },
    { q: "რამდენ ხანში მზადდება?", a: `${LEAD_TIME_KA}. დიდ კორპორატიულ შეკვეთაზე ვადა რაოდენობაზეა დამოკიდებული.` },
    { q: "ფოტოს დაბეჭდვა შეიძლება?", a: "დიახ. DTF ბეჭდვით ფოტოც და ნებისმიერი ფერიც კარგად გადმოიცემა." },
    { q: "რეგიონებში აგზავნით?", a: "დიახ, კურიერით ვაწვდით მთელ საქართველოში." },
  ],
  cta: {
    h2: "შექმენი შენი ჩანთა",
    body: "პირადი ჩანთა ონლაინ შეუკვეთე, კომპანიის ან ღონისძიების შეკვეთისთვის კი მოგვწერე.",
    links: [TOTE_LINK, ...CONTACT_LINKS, CORPORATE_LINK],
  },
  serviceType: "ნაჭრის ჩანთებზე ბეჭდვა",
};

// ── /zhiletebi-da-satsvimrebi ───────────────────────────────────────────────

export const VESTS_RAINCOATS_PAGE: ServicePageCopy = {
  slug: "zhiletebi-da-satsvimrebi",
  path: "/zhiletebi-da-satsvimrebi",
  seo: {
    title: "ჟილეტები და საწვიმრები ლოგოთი — შეკვეთით | maika.ge",
    description:
      "ჟილეტები და საწვიმრები კომპანიის ლოგოთი: შეკერვა შეკვეთით თანამშრომლებისთვის, ღონისძიებებისა და პრომოსთვის. ინვოისი და დოკუმენტები.",
  },
  name: SERVICE_PAGE_NAMES["zhiletebi-da-satsvimrebi"],
  h1: "ჟილეტები და საწვიმრები ლოგოთი",
  intro:
    "ჟილეტები და საწვიმრები კომპანიის ლოგოთი — თანამშრომლების ფორმისთვის, ღონისძიებებისთვის, მოხალისეებისა და სარეკლამო კამპანიებისთვის. ამ ნივთებს საიტზე არ ვყიდით: ვკერავთ შეკვეთით, შენი კომპანიის საჭიროების მიხედვით, და ვაბრენდირებთ ლოგოთი ან წარწერით. დეტალებს ერთად შევათანხმებთ.",
  heroLinks: [CORPORATE_LINK, ...CONTACT_LINKS],
  images: [
    { src: "/services/vest-green.webp", alt: "მწვანე ჟილეტი ელვით, შეკერილი შეკვეთით maika.ge-ზე", width: 900, height: 1200 },
    { src: "/services/vest-lexus.webp", alt: "შავი ჟილეტი Lexus-ის ლოგოთი — კორპორატიული შეკვეთა, შეკერილი maika.ge-ზე", width: 900, height: 1200 },
    { src: "/services/raincoat-orange.webp", alt: "ნარინჯისფერი გრძელი საწვიმარი კაპიუშონით, შეკერილი შეკვეთით maika.ge-ზე", width: 900, height: 1200 },
  ],
  sections: [
    {
      h2: "ჟილეტები და საწვიმრები შეკვეთით",
      body: "ჟილეტი და საწვიმარი მზა ასორტიმენტიდან არ იყიდება — თითოეული შეკვეთა შენი მოთხოვნით მზადდება. ამიტომ ონლაინ კონსტრუქტორში ამ ნივთებს ვერ ნახავ: მოგვწერე, გვითხარი, რა გჭირდება, და დეტალებს ერთად განვიხილავთ.",
    },
    {
      h2: "ვისთვის ვამზადებთ",
      bullets: [
        { term: "თანამშრომლების ფორმა", text: "ერთნაირი ჟილეტები მაღაზიის, საწყობის, მიწოდების ან სერვისის გუნდისთვის." },
        { term: "ღონისძიებები", text: "ორგანიზატორები, მოხალისეები და სტაფი, რომლებსაც სტუმრები ადვილად ცნობენ." },
        { term: "სარეკლამო კამპანიები", text: "ჟილეტი ან საწვიმარი ბრენდის ლოგოთი პრომო აქციისთვის." },
        { term: "გარე სამუშაოები", text: "საწვიმარი კომპანიის ლოგოთი გუნდისთვის, რომელიც ღია ცის ქვეშ მუშაობს." },
      ],
    },
    {
      h2: "ბრენდირება ლოგოთი ან წარწერით",
      bullets: [
        { term: "DTF ბეჭდვა", text: "ფერადი ლოგო ან დეტალური დიზაინი." },
        { term: "შოლკოგრაფია", text: "დიდი ტირაჟისთვის: რაც მეტია რაოდენობა, მით იაფია ერთი ცალი." },
        { term: "ქარგვა", text: "დიდი რაოდენობისთვის, სადაც ნივთი ამის საშუალებას იძლევა." },
      ],
      note: "რომელი მეთოდი ჯობია, ნივთზე, დიზაინსა და რაოდენობაზეა დამოკიდებული — შეკვეთისას გირჩევთ.",
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
        { href: "/logos-kargva", label: "ლოგოს ქარგვა" },
      ],
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "მოგვწერე ან დაგვირეკე და გვითხარი, რა გჭირდება: ჟილეტი, საწვიმარი თუ ორივე, და რა მიზნით.",
        "გამოგვიგზავნე ლოგო — ვარჩევთ ბრენდირების მეთოდს და გითანხმებთ მაკეტს.",
        "ვკერავთ, ვაბრენდირებთ და კურიერით გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "ლოგოს ფაილი",
      body: "ლოგო გამოგვიგზავნე მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ ლოგო მხოლოდ დაბალი ხარისხით გაქვს, მაკეტის მომზადებაში დაგეხმარებით. წარმოებას მაკეტის შეთანხმების შემდეგ ვიწყებთ.",
    },
    {
      h2: "დოკუმენტები კომპანიებისთვის",
      body: "ინვოისს ყოველთვის ვწერთ. მოთხოვნის შემთხვევაში ვაფორმებთ ხელშეკრულებას, მიღება-ჩაბარების აქტს, სასაქონლო ზედნადებს და საგადასახადო ანგარიშ-ფაქტურას.",
      links: [CORPORATE_LINK],
    },
    {
      h2: "ფასი და ვადა",
      body: "ფასი და ვადა დამოკიდებულია ნივთზე, რაოდენობასა და ბრენდირების მეთოდზე — ზუსტად შეკვეთის დეტალების განხილვისას შეგითანხმებთ.",
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ჟილეტებსა და საწვიმრებზე",
  faq: [
    {
      q: "ჟილეტს ან საწვიმარს საიტიდან ვიყიდი?",
      a: "არა — ეს ნივთები შეკვეთით მზადდება. მოგვწერე და დეტალებს ერთად შევათანხმებთ.",
    },
    {
      q: "ლოგოს როგორ ატანთ?",
      a: "DTF ბეჭდვით, დიდ ტირაჟზე — შოლკოგრაფიით, ხოლო სადაც შესაძლებელია, ქარგვით. მეთოდს ერთად შევარჩევთ.",
    },
    { q: "ინვოისს გვიწერთ?", a: "დიახ, ინვოისს ყოველთვის ვწერთ. საჭიროების შემთხვევაში — ხელშეკრულებასაც და ზედნადებსაც." },
    {
      q: "რამდენ ხანში მზადდება შეკვეთა?",
      a: "ვადა რაოდენობასა და ბრენდირების მეთოდზეა დამოკიდებული. ზუსტ ვადას შეკვეთისას შეგითანხმებთ.",
    },
    { q: "რეგიონებში აგზავნით?", a: "დიახ, კურიერით ვაწვდით მთელ საქართველოში." },
  ],
  cta: {
    h2: "მოგვწერე, რა გჭირდება",
    body: "გამოგვიგზავნე ლოგო და გვითხარი, რამდენი ჟილეტი ან საწვიმარი გჭირდება — დეტალებს, ფასს და ვადას შეგითანხმებთ.",
    links: [CORPORATE_LINK, ...CONTACT_LINKS],
  },
  serviceType: "ჟილეტების და საწვიმრების შეკერვა ლოგოთი",
};

// ── /restornis-da-kafes-forma — industry page (phase 4) ─────────────────────
// Owner-confirmed items only: T-shirts, polo shirts (100% cotton), hoodies,
// caps, aprons, mugs and tote bags. Pasticceria is a partner whose branded
// work may be shown. No prices, no minimum quantities.

const APRON_LINK: ServiceLink = { href: "/apron", label: "შექმენი წინსაფარი ონლაინ" };

export const RESTAURANT_PAGE: ServicePageCopy = {
  slug: "restornis-da-kafes-forma",
  path: "/restornis-da-kafes-forma",
  seo: {
    title: "რესტორნისა და კაფეს ფორმა ლოგოთი | maika.ge",
    description:
      `კაფესა და რესტორნის ფორმა ლოგოთი: მაისურები, პოლოები, წინსაფრები და კეპები თანამშრომლებისთვის, ${MUG_ORDERABLE ? "ჭიქები და ჩანთები" : "ნაჭრის ჩანთები"} სტუმრებისთვის. ინვოისი.`,
  },
  name: SERVICE_PAGE_NAMES["restornis-da-kafes-forma"],
  h1: "რესტორნისა და კაფეს ფორმა ლოგოთი",
  intro:
    `ერთნაირი ფორმა ლოგოთი რესტორანს, კაფეს, ბარს თუ საცხობს მოწესრიგებულ და დასამახსოვრებელ იერს აძლევს. maika.ge-ზე თანამშრომლებისთვის ვამზადებთ მაისურებს, პოლოებს, წინსაფრებს და კეპებს შენი ლოგოთი, სტუმრებისთვის კი — ${MUG_ORDERABLE ? "ბრენდირებულ ჭიქებს და ნაჭრის ჩანთებს" : "ბრენდირებულ ნაჭრის ჩანთებს"}. 15 წელია ვკერავთ და ვბეჭდავთ თბილისში.`,
  heroLinks: [CORPORATE_LINK, ...CONTACT_LINKS],
  images: [
    { src: "/products/apron/apron-white-front.webp", alt: "თეთრი წინსაფარი კაფეს ან რესტორნის ლოგოს დასაბეჭდად", width: 721, height: 1005 },
    { src: "/services/tote-pasticceria.webp", alt: "ნაჭრის ჩანთა Pasticceria-ს ლოგოთი — კორპორატიული შეკვეთა maika.ge-ზე", width: 900, height: 1200 },
  ],
  sections: [
    {
      h2: "რას ვაბრენდირებთ კაფესა და რესტორნისთვის",
      bullets: [
        { term: "მაისურები და პოლოები", text: "მიმტანების, ბარისტების და მზარეულების ყოველდღიური ფორმა. პოლოები 100% ბამბისაა." },
        { term: "წინსაფრები", text: "თეთრი ან შავი, ლოგოთი — სამზარეულოსა და დარბაზისთვის." },
        { term: "კეპები", text: "ლოგოთი წინა მხარეს — სამზარეულოსა და მიწოდების გუნდისთვის." },
        { term: "ჰუდები", text: "ცივი სეზონისთვის და გარეთ მომუშავე გუნდისთვის." },
        ...ifMug({ term: "ჭიქები", text: "კაფეს ლოგოთი — დარბაზისთვის ან სტუმრებისთვის საჩუქრად." }),
        { term: "ნაჭრის ჩანთები", text: "„თან წასაღებისთვის“ და ბრენდის მაღაზიისთვის, პლასტიკური პარკის ნაცვლად." },
      ],
    },
    {
      h2: "როგორ ავარჩიოთ ბრენდირების მეთოდი",
      bullets: [
        { term: "DTF ბეჭდვა", text: "ფერადი ლოგო ნებისმიერ რაოდენობაზე — ახალი კაფესთვის ან მცირე გუნდისთვის." },
        { term: "შოლკოგრაფია", text: "დიდი ტირაჟისთვის: რაც მეტია რაოდენობა, მით იაფია ერთი ცალი." },
        { term: "ქარგვა", text: "დიდი რაოდენობისთვის — ნაქარგი ლოგო პოლოზე და კეპზე გამძლე და პრემიუმ იერს იძლევა." },
      ],
      note: "კაფისა და რესტორნის ფორმა ხშირად ირეცხება, ამიტომ მეთოდს ნივთის, ლოგოსა და რაოდენობის მიხედვით ერთად შევარჩევთ.",
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
        { href: "/logos-kargva", label: "ლოგოს ქარგვა" },
      ],
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "მოგვწერე, რა გჭირდება: რომელი ნივთები, რამდენი თანამშრომლისთვის, რა ზომებით და რა ვადაში.",
        "გამოგვიგზავნე ლოგო — შევარჩევთ მეთოდს და შეგითანხმებთ მაკეტს: ლოგოს ადგილს, ზომას და ფერებს.",
        "ვამზადებთ, ვფუთავთ და კურიერით გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "ლოგოს ფაილი",
      body: "ლოგო გამოგვიგზავნე მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG). თუ მხოლოდ დაბალი ხარისხის ფაილი გაქვს, მაკეტის მომზადებაში დაგეხმარებით. წარმოებას მაკეტის შეთანხმების შემდეგ ვიწყებთ.",
    },
    {
      h2: "მოვლა",
      body: "დაბეჭდილი ფორმა რეცხე მაქსიმუმ 30°-ზე, ამოტრიალებული. ასე ლოგო და ფერები დიდხანს ინარჩუნებს იერს.",
    },
    {
      h2: "ფასი, ვადა და დოკუმენტები",
      body: "ფასი დამოკიდებულია ნივთზე, ბრენდირების მეთოდსა და რაოდენობაზე, დიდ შეკვეთაზე ფასდაკლებაა. ვადა მეთოდსა და რაოდენობაზეა დამოკიდებული — შეკვეთისას შეგითანხმებთ. ინვოისს ყოველთვის ვწერთ, მოთხოვნით — ხელშეკრულებასაც და ზედნადებსაც.",
      links: [CORPORATE_LINK],
    },
    {
      h2: "ერთი წინსაფარი ან მაისური ონლაინ",
      body: `ერთი ან რამდენიმე ნივთი თუ გჭირდება, დიზაინი თავად ააწყე ონლაინ: ატვირთე ლოგო, აირჩიე ფერი და ზომა. ასეთი შეკვეთა მზადდება ${LEAD_TIME_KA}ში.`,
      links: [APRON_LINK, DESIGNER_LINK],
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები კაფესა და რესტორნის ფორმაზე",
  faq: [
    {
      q: "რა ნივთებს ამზადებთ კაფესა და რესტორნისთვის?",
      a: `მაისურებს, პოლოებს, წინსაფრებს, კეპებს და ჰუდებს თანამშრომლებისთვის, სტუმრებისთვის კი — ${MUG_ORDERABLE ? "ჭიქებს და ნაჭრის ჩანთებს" : "ნაჭრის ჩანთებს"} ლოგოთი.`,
    },
    {
      q: "წინსაფარზე ლოგოს ბეჭდავთ?",
      a: "დიახ — თეთრ ან შავ წინსაფარზე. ერთი ან რამდენიმე ცალი ონლაინ შეგიძლია შეუკვეთო, დიდი რაოდენობისთვის მოგვწერე.",
    },
    {
      q: "ნაქარგი ლოგო შეიძლება?",
      a: "დიახ, დიდი რაოდენობისთვის — განსაკუთრებით პოლოებსა და კეპებზე. მცირე რაოდენობაზე ფერად ლოგოს DTF-ით ვბეჭდავთ.",
    },
    {
      q: "რამდენ ხანში მზადდება?",
      a: "ვადა ბრენდირების მეთოდსა და რაოდენობაზეა დამოკიდებული. ზუსტ ვადას შეკვეთისას შეგითანხმებთ.",
    },
    { q: "ინვოისს გვიწერთ?", a: "დიახ, ყოველთვის. საჭიროების შემთხვევაში — ხელშეკრულებასაც და ზედნადებსაც." },
  ],
  cta: {
    h2: "მოგვწერე, რა გჭირდება",
    body: "გამოგვიგზავნე ლოგო და გვითხარი, რამდენ თანამშრომელს რა ნივთები სჭირდება — ვარიანტებს, ფასს და ვადას შეგითანხმებთ.",
    links: [CORPORATE_LINK, ...CONTACT_LINKS],
  },
  serviceType: "რესტორნისა და კაფეს ფორმის ბრენდირება",
};

// ── /ghonisdziebis-maisurebi — industry page (phase 4) ──────────────────────
// Events, conferences, festivals, marathons, team building. EPAM and elf are
// partners whose branded work may be shown. No prices, no minimum quantities.

export const EVENTS_PAGE: ServicePageCopy = {
  slug: "ghonisdziebis-maisurebi",
  path: "/ghonisdziebis-maisurebi",
  seo: {
    title: "მაისურები ღონისძიებისთვის ლოგოთი | maika.ge",
    description:
      "მაისურები, ჩანთები, კეპები და ჟილეტები ლოგოთი ღონისძიებისთვის: კონფერენცია, ფესტივალი, მარათონი, თიმბილდინგი. DTF ან შოლკოგრაფია. ინვოისი.",
  },
  name: SERVICE_PAGE_NAMES["ghonisdziebis-maisurebi"],
  h1: "მაისურები ღონისძიებისთვის ლოგოთი",
  intro:
    "კონფერენცია, ფესტივალი, მარათონი, თიმბილდინგი თუ კომპანიის წლისთავი — ერთნაირი მაისურები ლოგოთი გუნდს აერთიანებს, სტუმრებს კი ღონისძიებას დაამახსოვრებს. maika.ge-ზე ვამზადებთ მაისურებს, ჰუდებს, კეპებს, ნაჭრის ჩანთებს და ჟილეტებს ღონისძიების დიზაინით — ორგანიზატორებისთვის, მოხალისეებისთვის და მონაწილეებისთვის.",
  heroLinks: [CORPORATE_LINK, ...CONTACT_LINKS],
  images: [
    { src: "/services/tote-epam.webp", alt: "ნაჭრის ჩანთა EPAM-ის ლოგოთი — ღონისძიების ნაკრები, დამზადებული maika.ge-ზე", width: 900, height: 1200 },
    { src: "/services/vests-elf.webp", alt: "ჟილეტები elf-ის ლოგოთი — ღონისძიების სტაფისთვის, შეკერილი maika.ge-ზე", width: 1000, height: 1000 },
  ],
  sections: [
    {
      h2: "რას ვამზადებთ ღონისძიებისთვის",
      bullets: [
        { term: "მაისურები", text: "მონაწილეებისთვის, გუნდისთვის ან სპიკერებისთვის — ერთნაირი დიზაინით ან სახელებით." },
        { term: "ჰუდები", text: "ღია ცის ქვეშ ღონისძიებისთვის და ცივი სეზონისთვის." },
        { term: "კეპები", text: "მარათონისთვის, ფესტივალისთვის და გარე აქტივობებისთვის." },
        { term: "ნაჭრის ჩანთები", text: "მონაწილის ნაკრები: ჩანთა ღონისძიების ლოგოთი." },
        { term: "ჟილეტები", text: "შეკვეთით — ორგანიზატორებისა და მოხალისეებისთვის, რომ სტუმრებმა ადვილად იცნონ." },
        ...ifMug({ term: "ჭიქები", text: "სპიკერებისთვის და პარტნიორებისთვის საჩუქრად." }),
      ],
      links: [
        { href: "/natsris-chantebi", label: "ნაჭრის ჩანთები" },
        { href: "/zhiletebi-da-satsvimrebi", label: "ჟილეტები და საწვიმრები" },
      ],
    },
    {
      h2: "როგორ ავარჩიოთ მეთოდი",
      bullets: [
        { term: "შოლკოგრაფია", text: "ბევრი მონაწილე, ერთი დიზაინი — რაც მეტია რაოდენობა, მით იაფია ერთი ცალი." },
        { term: "DTF ბეჭდვა", text: "ფერადი, დეტალური დიზაინი, ან სახელები თითოეულ მაისურზე." },
        { term: "ქარგვა", text: "დიდი რაოდენობისთვის — კეპებსა და ჰუდებზე, როცა ნივთი დიდხანს უნდა გამოიყენონ." },
      ],
      links: [
        { href: "/shelkografia", label: "შოლკოგრაფია" },
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
      ],
    },
    {
      h2: "დაგეგმე წინასწარ",
      body: "ღონისძიების თარიღი უცვლელია, ამიტომ მოგვწერე რაც შეიძლება ადრე. ვადა მეთოდსა და რაოდენობაზეა დამოკიდებული — როცა თარიღს, ნივთებს და რაოდენობას გაგვიზიარებ, გეტყვით, რა მოესწრება და როდის.",
    },
    {
      h2: "როგორ ვმუშაობთ",
      steps: [
        "მოგვწერე ღონისძიების თარიღი, ნივთები, რაოდენობა და ზომები.",
        "გამოგვიგზავნე ლოგო ან დიზაინი — შეგითანხმებთ მაკეტს: ადგილს, ზომას და ფერებს.",
        "ვამზადებთ, ვფუთავთ და კურიერით გიგზავნით, ან შოურუმში გადმოგცემთ.",
      ],
    },
    {
      h2: "ზომები და დიზაინის ფაილი",
      body: "მონაწილეების ზომები წინასწარ შეაგროვე — ასე ზედმეტი ან ნაკლები არ დაგრჩება. ლოგო გამოგვიგზავნე მაღალი გარჩევადობით, სასურველია გამჭვირვალე ფონით (PNG); თუ ფაილი არ გაქვს, მაკეტის მომზადებაში დაგეხმარებით.",
    },
    {
      h2: "ფასი და დოკუმენტები",
      body: "ფასი დამოკიდებულია ნივთზე, მეთოდსა და რაოდენობაზე, დიდ შეკვეთაზე ფასდაკლებაა. ინვოისს ყოველთვის ვწერთ, მოთხოვნით — ხელშეკრულებასაც, ზედნადებსაც და ანგარიშ-ფაქტურასაც.",
      links: [CORPORATE_LINK],
    },
    {
      h2: "მცირე ჯგუფისთვის — ონლაინ",
      body: `მეგობრების, ოჯახის ან მცირე გუნდის ღონისძიებისთვის დიზაინი თავად ააწყე ონლაინ — ერთი ცალიდანაც. ასეთი შეკვეთა მზადდება ${LEAD_TIME_KA}ში.`,
      links: [DESIGNER_LINK],
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ღონისძიების მაისურებზე",
  faq: [
    {
      q: "რამდენი ხნით ადრე უნდა შევუკვეთო?",
      a: "რაც შეიძლება ადრე — ვადა მეთოდსა და რაოდენობაზეა დამოკიდებული. თარიღს თუ გვეტყვი, გეტყვით, რა მოესწრება.",
    },
    {
      q: "თითოეულ მაისურზე სხვადასხვა სახელი შეიძლება?",
      a: "დიახ — სახელებს DTF-ით ან FLEX-ით ვბეჭდავთ.",
    },
    {
      q: "მონაწილის ნაკრებს აწყობთ?",
      a: MUG_ORDERABLE ? "დიახ — მაისური, ნაჭრის ჩანთა, კეპი ან ჭიქა ერთი დიზაინით." : "დიახ — მაისური, ნაჭრის ჩანთა და კეპი ერთი დიზაინით.",
    },
    { q: "ინვოისს გვიწერთ?", a: "დიახ, ყოველთვის. საჭიროების შემთხვევაში — ხელშეკრულებასაც და ზედნადებსაც." },
    { q: "რეგიონებში აგზავნით?", a: "დიახ, კურიერით ვაწვდით მთელ საქართველოში." },
  ],
  cta: {
    h2: "მოგვიყევი შენს ღონისძიებაზე",
    body: "თარიღი, ნივთები და რაოდენობა — ვარიანტებს, ფასს და ვადას შეგითანხმებთ.",
    links: [CORPORATE_LINK, ...CONTACT_LINKS],
  },
  serviceType: "ღონისძიების მაისურების და მერჩის დამზადება",
};

// ── /maisurze-potos-dabechdva — photo printing (phase 4) ────────────────────
// "Can you print my photo?" is one of the most frequent chat questions
// (claude/question-bank.md), and AI assistants named photo studios, not
// maika.ge, for it (claude/ai-visibility-test.md, 11.11). No prices, like the
// other phase-2+ pages: the designer shows the exact price.

export const PHOTO_PAGE: ServicePageCopy = {
  slug: "maisurze-potos-dabechdva",
  path: "/maisurze-potos-dabechdva",
  seo: {
    title: "მაისურზე ფოტოს დაბეჭდვა — ერთი ცალიდანაც | maika.ge",
    description: `${MUG_ORDERABLE ? "მაისურზე, ჰუდზე, ჭიქაზე" : "მაისურზე, ჰუდზე"} ან ქეისზე ფოტოს დაბეჭდვა თბილისში: ატვირთე ფოტო, ნახე ეკრანზე და შეუკვეთე ერთი ცალიდან. მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["maisurze-potos-dabechdva"],
  h1: "მაისურზე ფოტოს დაბეჭდვა",
  intro: `მაისური შენი ფოტოთი — დაბადების დღისთვის, ახალი წლისთვის, წყვილისთვის, მეგობრებისთვის ან უბრალოდ საკუთარი თავისთვის. maika.ge-ზე ფოტოს დაბეჭდვა ერთი ცალიდანაც შეგიძლია: ატვირთავ ფოტოს, ეკრანზევე ხედავ, როგორ გამოჩნდება მაისურზე, და შეკვეთა მზადდება ${LEAD_TIME_KA}ში. 15 წელია ვკერავთ და ვბეჭდავთ თბილისში.`,
  heroLinks: [DESIGNER_LINK, ...CONTACT_LINKS.slice(0, 1)],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "თეთრი მაისური ფოტოს დასაბეჭდად — maika.ge", width: 646, height: 948 },
    MUG_ORDERABLE
      ? { src: "/products/mug/mug-white-front.webp", alt: "თეთრი ჭიქა ფოტოს დასაბეჭდად — საჩუქარი ფოტოთი", width: 868, height: 796 }
      : { src: "/showroom/hoodie-white-front.webp", alt: "თეთრი ჰუდი ფოტოს დასაბეჭდად — საჩუქარი ფოტოთი", width: 808, height: 950 },
  ],
  sections: [
    {
      h2: "როგორ ვბეჭდავთ ფოტოს",
      body: "მაისურზე, ჰუდზე და ჩანთაზე ფოტოს DTF ტექნოლოგიით ვბეჭდავთ: ფერების რაოდენობა შეზღუდული არ არის, ამიტომ ფოტოს ფერები, ჩრდილები და წვრილი დეტალები კარგად გამოდის. ფერები მკვეთრია და რეცხვას უძლებს.",
      links: [{ href: "/dtf-bechdva", label: "DTF ბეჭდვა" }],
    },
    {
      h2: "რაზე შეგიძლია ფოტოს დაბეჭდვა",
      bullets: [
        { term: "მაისური", text: "კლასიკური, ოვერსაიზი ან საბავშვო — თეთრ მაისურზე ფერები ყველაზე სუფთად ჩანს." },
        { term: "ჰუდი", text: "ფოტო წინა მხარეს ან ზურგზე." },
        ...ifMug({ term: "ჭიქა", text: "ყველაზე ხშირი საჩუქარი ფოტოთი." }),
        { term: "ტელეფონის ქეისი", text: "ძირითადად iPhone, Xiaomi და Samsung მოდელებზე." },
        { term: "ნაჭრის ჩანთა", text: "ყოველდღიური ჩანთა შენი ფოტოთი." },
      ],
      links: [
        { href: "/t-shirt", label: "მაისურები" },
        { href: "/hoodie", label: "ჰუდები" },
        ...ifMug({ href: "/chiqaze-bechdva", label: "ჭიქაზე ბეჭდვა" }),
        { href: "/telefonis-qeisebi", label: "ტელეფონის ქეისები" },
      ],
    },
    {
      h2: "როგორ შევუკვეთო",
      steps: [
        "აირჩიე ნივთი და ატვირთე ფოტო — შეგიძლია წარწერაც დაამატო.",
        "აირჩიე ფერი და ზომა და ეკრანზევე ნახე, როგორ გამოჩნდება.",
        "გადაიხადე ონლაინ, ან მობრძანდი შოურუმში და ადგილზე შეუკვეთე.",
      ],
      links: [DESIGNER_LINK, { href: "/maisurebis-bechdva-erti-tsalidan", label: "მაისურების ბეჭდვა ერთი ცალიდან" }],
    },
    {
      h2: "როგორი ფოტო ჯობია",
      bullets: [
        { term: "მაღალი გარჩევადობა", text: "ატვირთე ფოტო პირდაპირ ტელეფონის კამერიდან. სოციალური ქსელიდან შენახული ან სქრინშოტი ხშირად ბუნდოვნად იბეჭდება." },
        { term: "კარგი განათება", text: "ნათელი, მკვეთრი ფოტო ყოველთვის უკეთ გამოდის, ვიდრე ბნელი." },
        { term: "მთავარი დეტალი ცენტრში", text: MUG_ORDERABLE ? "განსაკუთრებით ჭიქაზე და ქეისზე, სადაც კიდეები ნაკლებად ჩანს." : "განსაკუთრებით ქეისზე, სადაც კიდეები ნაკლებად ჩანს." },
      ],
      note: "ფოტო ცუდი ხარისხისაა და სხვა არ გაქვს? მოგვწერე — გეტყვით, როგორ დაიბეჭდება.",
    },
    {
      h2: "ზომა და ვადა",
      body: `პრინტის სტანდარტული ზომა A4-ია, მაქსიმალური — A3; დაბეჭდვა შეიძლება წინა მხარეს, ზურგზე ან ორივე მხარეს. შეკვეთა მზადდება ${LEAD_TIME_KA}ში. კონკრეტული დღისთვის თუ გჭირდება, მოგვწერე და დაგეხმარებით.`,
    },
    {
      h2: "საჩუქრის იდეები ფოტოთი",
      bullets: [
        { term: "დაბადების დღე", text: MUG_ORDERABLE ? "მაისური ან ჭიქა საერთო ფოტოთი და წარწერით." : "მაისური ან ჰუდი საერთო ფოტოთი და წარწერით." },
        {
          term: "ახალი წელი",
          text: MUG_ORDERABLE
            ? "ოჯახის ფოტო მაისურებზე ან ჭიქების ნაკრები — თითოეულზე სხვა ფოტოთი."
            : "ოჯახის ფოტო მაისურებზე — თითოეულზე სხვა ფოტოთი.",
        },
        { term: "წყვილისთვის", text: "ორი მაისური ერთმანეთის ფოტოთი ან ერთი ფოტოს ორი ნახევრით." },
        { term: "მეგობრებისთვის", text: "ერთნაირი მაისურები მოგზაურობისთვის, წვეულებისთვის ან გამოსაშვებისთვის." },
      ],
      links: [{ href: "/saakhaltslo-sachukari-fototi", label: "საახალწლო საჩუქარი ფოტოთი" }],
    },
    {
      h2: "მოვლა",
      body: "დაბეჭდილი ნივთი რეცხე მაქსიმუმ 30°-ზე, ამოტრიალებული — ასე ფოტო დიდხანს შეინარჩუნებს ფერებს.",
    },
    {
      h2: "შენს ნივთზე დაბეჭდვა",
      body: BROUGHT_ITEM_KA,
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ფოტოს დაბეჭდვაზე",
  faq: [
    { q: "შეიძლება მხოლოდ ერთი მაისური ფოტოთი?", a: "დიახ — ფოტოს ერთ ცალზეც ვბეჭდავთ." },
    { q: "ფოტო კარგად გამოჩნდება?", a: "DTF ფოტოს ფერებსა და დეტალებს კარგად ინარჩუნებს. რაც უკეთესი ხარისხისაა ფაილი, მით სუფთაა პრინტი." },
    { q: "რამდენ ხანში მზადდება?", a: `${LEAD_TIME_KA}. კონკრეტული დღისთვის თუ გჭირდება, მოგვწერე.` },
    { q: "ფოტოს გარდა წარწერაც შეიძლება?", a: "დიახ — დიზაინის აწყობისას ფოტოს წარწერასაც დაუმატებ." },
    { q: "ფერად მაისურზეც იბეჭდება ფოტო?", a: "დიახ, თუმცა ფოტოს ფერები ყველაზე ბუნებრივად თეთრ მაისურზე ჩანს." },
  ],
  cta: {
    h2: "ატვირთე ფოტო",
    body: "აწყობას რამდენიმე წუთი სჭირდება — ეკრანზევე ნახავ, როგორ გამოჩნდება.",
    links: [DESIGNER_LINK, ...CONTACT_LINKS],
  },
  serviceType: "ფოტოს დაბეჭდვა მაისურზე",
};

// ── /ai-dizaini — AI design (phase 4) ───────────────────────────────────────
// "Which site lets me design with AI and print it on a T-shirt?" — in the
// 11.11 and 23.11 AI tests (claude/ai-visibility-test.md) Gemini and Copilot
// named Printify, Printful, GPTShirt and Tees.ai, never maika.ge. Facts from
// the live designer: text-to-image with the style chips (designStyles.ts) and
// the background toggle, photo restyle presets / free-text edits / background
// removal (SimplePage RESTYLE_PRESETS, handleChatEdit), text in quotes, the
// display-only watermark. No prices, no generation counts.

export const AI_DESIGN_PAGE: ServicePageCopy = {
  slug: "ai-dizaini",
  path: "/ai-dizaini",
  seo: {
    title: "AI დიზაინი მაისურზე — შექმენი უფასოდ და დაბეჭდე | maika.ge",
    description: `შექმენი დიზაინი ხელოვნური ინტელექტით (AI) უფასოდ: აღწერე იდეა ან ატვირთე ფოტო, ნახე მაისურზე და დაბეჭდე ერთი ცალიდანაც. მზადდება ${LEAD_TIME_KA}ში.`,
  },
  name: SERVICE_PAGE_NAMES["ai-dizaini"],
  h1: "AI დიზაინი მაისურზე",
  intro: `maika.ge-ზე დიზაინს ხელოვნური ინტელექტი (AI) გიქმნის — უფასოდ, პირდაპირ საიტზე. დაწერე, რა გინდა, ან ატვირთე ფოტო, და AI მზა სურათს შეგიქმნის. მერე ერთი ღილაკით გადაიტან ${MUG_ORDERABLE ? "მაისურზე, ჰუდზე, ჭიქაზე" : "მაისურზე, ჰუდზე"} ან ქეისზე, ეკრანზევე ნახავ, როგორ გამოჩნდება, და შეუკვეთავ ერთი ცალიდანაც. შეკვეთა მზადდება ${LEAD_TIME_KA}ში. 15 წელია ვკერავთ და ვბეჭდავთ თბილისში.`,
  heroLinks: [DESIGNER_LINK, ...CONTACT_LINKS.slice(0, 1)],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "თეთრი მაისური AI დიზაინის დასაბეჭდად — maika.ge", width: 646, height: 948 },
  ],
  sections: [
    {
      h2: "როგორ მუშაობს AI დიზაინი",
      steps: [
        "გახსენი კონსტრუქტორი და AI-ის ველში აღწერე იდეა, ქართულად ან ინგლისურად. მაგალითად: „კატა ასტრონავტი, მთვარე და ვარსკვლავები“.",
        "სურვილისამებრ აირჩიე სტილი და ფონი: გამჭვირვალე ფონით მხოლოდ გამოსახულება დაიბეჭდება, ფონით — მთლიანი სურათი.",
        "AI დიზაინს შექმნის. არ მოგეწონა? თავიდან შექმენი ან იდეა შეცვალე.",
        "გადაიტანე მაისურზე, აირჩიე ფერი და ზომა და ეკრანზევე ნახე შედეგი.",
        "გადაიხადე ონლაინ, ან მობრძანდი შოურუმში და ადგილზე შეუკვეთე.",
      ],
      links: [DESIGNER_LINK],
    },
    {
      h2: "სტილები",
      body: "AI-ს სტილიც შეგიძლია მიუთითო: რეალისტური, ანიმაციური, ილუსტრაცია, ოილ არტი, ანიმე, კომიქსი, ხაზოვანი ნახატი, გრაფიკა ან 3D მულტფილმი. ერთი და იგივე იდეა სხვადასხვა სტილში სულ სხვანაირად გამოიყურება, ამიტომ სცადე რამდენიმე.",
    },
    {
      h2: "შენი ფოტო AI-ით",
      body: "ატვირთე ფოტო და AI მას გადააკეთებს: 3D მულტფილმის პერსონაჟად, ანიმედ, აკვარელად, ზეთის ფერწერად, პოპ-არტად, ესკიზად ან კომიქსად. შეუძლია ფონის მოშორებაც. საკუთარი მითითებაც შეგიძლია დაწერო, მაგალითად „დაამატე ქუდი“. ასე ჩვეულებრივი ფოტოსგან გამორჩეული საჩუქარი გამოდის.",
      links: [{ href: "/maisurze-potos-dabechdva", label: "მაისურზე ფოტოს დაბეჭდვა" }],
    },
    {
      h2: "იდეები AI დიზაინისთვის",
      bullets: [
        { term: "შინაური ცხოველი", text: "შენი ძაღლი ან კატა მულტფილმის გმირად." },
        { term: "საჩუქარი", text: "ახლობლის ფოტო 3D მულტფილმის სტილში — დაბადების დღისთვის ან ახალი წლისთვის." },
        { term: "მეგობრებისთვის", text: "ერთ სტილში შექმნილი დიზაინები ერთნაირი მაისურებისთვის." },
        { term: "გუნდისთვის", text: "საკუთარი ემბლემა ან ილუსტრაცია, რომელიც სხვას არ ექნება." },
      ],
      links: [{ href: "/hoodie", label: "ჰუდები" }, ...ifMug({ href: "/chiqaze-bechdva", label: "ჭიქაზე ბეჭდვა" })],
    },
    {
      h2: "წარწერა დიზაინზე",
      body: "თუ AI-ის დიზაინში წარწერა გინდა, ტექსტი ბრჭყალებში ჩაწერე. ზუსტი ქართული წარწერისთვის კი ტექსტი ცალკე დაამატე კონსტრუქტორში — ასე ასოები ზუსტად და სუფთად დაიბეჭდება.",
    },
    {
      h2: "როგორ იბეჭდება",
      body: "მაისურზე, ჰუდზე და ჩანთაზე AI დიზაინს DTF ტექნოლოგიით ვბეჭდავთ: ფერების რაოდენობა შეზღუდული არ არის, ამიტომ ფერადი ილუსტრაციები და წვრილი დეტალები კარგად გამოდის. პრინტის სტანდარტული ზომა A4-ია, მაქსიმალური — A3.",
      links: [{ href: "/dtf-bechdva", label: "DTF ბეჭდვა" }],
    },
    {
      h2: "მიწოდება და შოურუმი",
      body: DELIVERY_KA,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები AI დიზაინზე",
  faq: [
    { q: "AI დიზაინის შექმნა ფასიანია?", a: "არა, დიზაინის შექმნა უფასოა — იხდი მხოლოდ შეკვეთილ ნივთში." },
    { q: "მაისურზე maika.ge-ს ნიშანი დაიბეჭდება?", a: "არა. ეკრანზე დიზაინს maika.ge-ს ნიშანი ადევს, მაისურზე კი სუფთა დიზაინი იბეჭდება." },
    { q: "იდეა ქართულად შემიძლია დავწერო?", a: "დიახ, AI-ს ქართულადაც ესმის და ინგლისურადაც." },
    { q: "ერთი მაისურის შეკვეთა შეიძლება?", a: "დიახ, AI დიზაინს ერთ ცალზეც ვბეჭდავთ." },
    { q: "რამდენ ხანში მზადდება?", a: `${LEAD_TIME_KA}. კონკრეტული დღისთვის თუ გჭირდება, მოგვწერე.` },
  ],
  cta: {
    h2: "შექმენი დიზაინი AI-ით",
    body: "აღწერე იდეა ან ატვირთე ფოტო — ეკრანზევე ნახავ, როგორ გამოჩნდება მაისურზე.",
    links: [DESIGNER_LINK, ...CONTACT_LINKS],
  },
  serviceType: "AI დიზაინი და ბეჭდვა მაისურზე",
};

// ── /gvari-da-nomeri — name and number on a brought jersey (phase 4) ────────
// Owner (23.11): printing a name and number on a customer's own sports shirt is
// a frequent walk-in job and takes 30–40 minutes on average. FLEX for letters
// and numbers, DTF for colour logos (as on the kit pages). Club / national-team
// kits are never sewn or sold — printing on a shirt the customer brings is fine.

export const NAME_NUMBER_PAGE: ServicePageCopy = {
  slug: "gvari-da-nomeri",
  path: "/gvari-da-nomeri",
  seo: {
    title: "მაისურზე გვარის და ნომრის დაბეჭდვა — 30–40 წუთში | maika.ge",
    description: "მოიტანე სპორტული მაისური და ზურგზე გვარს და ნომერს დაგიბეჭდავთ საშუალოდ 30–40 წუთში, ქართული ან ლათინური ასოებით. დინამო არენა, თბილისი.",
  },
  name: SERVICE_PAGE_NAMES["gvari-da-nomeri"],
  h1: "მაისურზე გვარის და ნომრის დაბეჭდვა",
  intro: `გაქვს საყვარელი გუნდის მაისური ან შენი გუნდის ფორმა და ზურგზე გვარი და ნომერი გინდა? მოიტანე შოურუმში და დაგიბეჭდავთ — საშუალოდ 30–40 წუთში, ასე რომ ადგილზევე შეგიძლია დაელოდო. გვარს და ნომერს ვბეჭდავთ ქართული ან ლათინური ასოებით, ერთ მაისურზეც და მთელი გუნდის ფორმებზეც. 15 წელია ვკერავთ და ვბეჭდავთ თბილისში.`,
  heroLinks: [...CONTACT_LINKS.slice(0, 1), CONTACT_PAGE_LINK],
  images: [
    { src: "/products/sport/team-kit-black-green.webp", alt: "სპორტული მაისურები ზურგზე ქართული გვარით და ნომრით — maika.ge", width: 832, height: 1040 },
  ],
  sections: [
    {
      h2: "როგორ ხდება",
      steps: [
        "მოიტანე მაისური შოურუმში — დინამო არენა, მე-10 კარი.",
        "გვეტყვი გვარს და ნომერს და ერთად შევარჩევთ ზომას და ადგილს ზურგზე.",
        "დაგიბეჭდავთ საშუალოდ 30–40 წუთში. ბევრი მაისური თუ გაქვს, ვადას ადგილზე შეგითანხმებთ.",
      ],
      links: [CONTACT_PAGE_LINK],
    },
    {
      h2: "რომელ მაისურზე ვბეჭდავთ",
      bullets: [
        { term: "გულშემატკივრის მაისური", text: "საყვარელი კლუბის ან ნაკრების მაისური, რომელიც უკვე გაქვს — შენი გვარით ან საყვარელი მოთამაშის გვარით." },
        { term: "გუნდის ფორმა", text: "სამოყვარულო, სასკოლო ან კორპორატიული გუნდის მაისურები — თითოეულზე სხვა გვარი და ნომერი." },
        { term: "ვარჯიშის მაისური", text: "ფეხბურთის, კალათბურთის ან სხვა სპორტის მაისური, ზრდასრული და საბავშვო." },
      ],
    },
    {
      h2: "რა მეთოდით ვბეჭდავთ",
      body: "გვარს და ნომერს თერმული ბეჭდვით (FLEX) ვბეჭდავთ — ეს მეთოდი სწორედ ასოებისა და ციფრებისთვისაა: ერთფეროვანი, მკვეთრი და შორიდანაც კარგად იკითხება. თუ ნომრის გარდა ფერადი ლოგოც გინდა, მას DTF ბეჭდვით დავიტანთ.",
      links: [{ href: "/dtf-bechdva", label: "DTF ბეჭდვა" }],
    },
    {
      h2: "მოტანილი მაისური",
      body: "სპორტული მაისურების ქსოვილი განსხვავებულია, ამიტომ ბეჭდვამდე მაისურს ვათვალიერებთ. მოტანილი ნივთის ქსოვილის დაზიანებაზე პასუხისმგებლობას ვერ ვიღებთ. დაბეჭდილი მაისური რეცხე მაქსიმუმ 30°-ზე, ამოტრიალებული — ასე გვარი და ნომერი დიდხანს გაძლებს.",
    },
    {
      h2: "გუნდის ფორმა ჯერ არ გაქვს?",
      body: "ვკერავთ ფეხბურთისა და კალათბურთის ფორმებს გუნდებისთვის: მაისური და შორტი გუნდის ფერებში, ლოგოთი, ზურგზე გვარით და ნომრით, ნებისმიერი ზომით. ცნობილი კლუბებისა და ნაკრებების ფორმებს არ ვკერავთ და არ ვყიდით — მხოლოდ შენი გუნდის საკუთარ ფორმას.",
      links: [
        { href: "/fekhburtis-formebi", label: "ფეხბურთის ფორმები" },
        { href: "/sportuli-formebi", label: "სპორტული ფორმები გვარით და ნომრით" },
      ],
    },
    {
      h2: "მისამართი და სამუშაო საათები",
      body: `შოურუმი: ${SHOWROOM_KA}. ორშაბათიდან პარასკევის ჩათვლით 11:00–19:00, შაბათს 11:00–18:00, კვირას დაკეტილია.`,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები გვარის და ნომრის დაბეჭდვაზე",
  faq: [
    { q: "რამდენ ხანში დამიბეჭდავთ გვარს და ნომერს?", a: "საშუალოდ 30–40 წუთში — შოურუმში შეგიძლია დაელოდო." },
    { q: "საყვარელი კლუბის მაისურზე დამიბეჭდავთ?", a: "დიახ, თუ მაისური შენ მოიტანე. კლუბებისა და ნაკრებების ფორმებს თავად არ ვყიდით და არ ვკერავთ." },
    { q: "ქართული ასოებით შეიძლება?", a: "დიახ, ქართული ან ლათინური ასოებით — როგორც გინდა." },
    { q: "წინასწარ ჩაწერა მჭირდება?", a: "ერთ მაისურზე — არა, უბრალოდ მოდი სამუშაო საათებში. გუნდის მაისურებისთვის წინასწარ მოგვწერე." },
    { q: "ბავშვის მაისურზეც ბეჭდავთ?", a: "დიახ, ზრდასრულის და ბავშვის მაისურზეც." },
  ],
  cta: {
    h2: "მოიტანე მაისური",
    body: "დინამო არენა, მე-10 კარი — გვარს და ნომერს საშუალოდ 30–40 წუთში დაგიბეჭდავთ.",
    links: [...CONTACT_LINKS, CONTACT_PAGE_LINK],
  },
  serviceType: "გვარის და ნომრის დაბეჭდვა სპორტულ მაისურზე",
};

// ── /saakhaltslo-sachukari-fototi — New Year gift with your own photo ──────
// December demand: "საახალწლო საჩუქარი საკუთარი ფოტოთი — სად შევუკვეთო
// საქართველოში?" — Google and AI assistants named Etsy / Amazon / gift shops,
// never maika.ge. Rules on top of the phase-4 ones: no order deadline before
// New Year, no promotion, no product price (only a link to the price table
// on /maisurebze-bechdva); the courier prices are FAQ_DELIVERY_PRICES'.
// Packaging (owner, 07.12): every finished order goes in the same matte black
// paper bag with white handles and the white maika.ge logo; for New Year the bag
// has snowflakes printed on it. No gift boxes — nothing else is promised.
//
// The product list is the constructor's own (ORDERABLE_PRODUCTS): a paused
// product (Mug, TEMP_UNAVAILABLE_PRODUCTS) is left out and comes back with no
// edit here once it is unpaused. Kids' sizes / zip hoodies are mentioned only
// while SUB_PRODUCTS carries such a brand.

const NY_GIFT_PATH = "/saakhaltslo-sachukari-fototi";

/** "a, b და c" */
function joinKa(items: readonly string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} და ${items[items.length - 1]}` : (items[0] ?? "");
}

const hasBrand = (product: ProductType, re: RegExp): boolean => (SUB_PRODUCTS[product] ?? []).some((b) => re.test(b));
const KIDS_TEE = hasBrand("T-Shirt", /KIDS/);
const KIDS_HOODIE = hasBrand("Hoodie", /KIDS/);
const ZIP_HOODIE = hasBrand("Hoodie", /Zipper/);

/** Gift line per product, in the page's order; Sport (team kits) is not a gift item. */
const NY_GIFT_ITEMS: readonly [ProductType, ServiceBullet, ServiceLink][] = [
  [
    "T-Shirt",
    { term: "მაისური", text: `ოჯახის ფოტო, შინაური ცხოველი ან წარწერა — წინა მხარეს, ზურგზე ან ორივეზე${KIDS_TEE ? ", საბავშვო ზომებითაც" : ""}.` },
    { href: "/t-shirt", label: "მაისურები" },
  ],
  [
    "Hoodie",
    { term: "ჰუდი", text: `თბილი ზამთრის საჩუქარი${ZIP_HOODIE ? ", ჩვეულებრივი ან ელვიანი" : ""}${KIDS_HOODIE ? ", საბავშვო ზომებითაც" : ""}.` },
    { href: "/hoodie", label: "ჰუდები" },
  ],
  [
    "Phone Case",
    { term: "ტელეფონის ქეისი", text: "ფოტო, რომელიც ყოველდღე თან ექნება — ძირითადად iPhone, Xiaomi და Samsung მოდელებზე." },
    { href: "/phone-case", label: "ტელეფონის ქეისები" },
  ],
  [
    "Tote Bag",
    { term: "ნაჭრის ჩანთა", text: "ყოველდღიური ჩანთა ფოტოთი ან საყვარელი ფრაზით." },
    { href: "/tote-bag", label: "ნაჭრის ჩანთები" },
  ],
  [
    "Mug",
    { term: "ჭიქა", text: "ფოტოთი ან წარწერით — საჩუქარი, რომელსაც ყოველ დილით გამოიყენებენ." },
    { href: "/mug", label: "ჭიქები" },
  ],
  [
    "Cap",
    { term: "კეპი", text: "მოკლე წარწერით ან პატარა გამოსახულებით წინა მხარეს." },
    { href: "/cap", label: "კეპები" },
  ],
  [
    "Apron",
    { term: "წინსაფარი", text: "მისთვის, ვინც საახალწლო სუფრას ამზადებს — სახელით ან სასაცილო წარწერით." },
    { href: "/apron", label: "წინსაფრები" },
  ],
];

/** The gift lines the constructor can take an order for right now. */
export const NY_GIFT_PRODUCTS: readonly ProductType[] = NY_GIFT_ITEMS.map(([t]) => t).filter((t) => ORDERABLE_PRODUCTS.includes(t));
const nyGiftItems = NY_GIFT_ITEMS.filter(([t]) => NY_GIFT_PRODUCTS.includes(t));

/** "მაისურზე, ჰუდზე და ნაჭრის ჩანთაზე" — orderable gift items with a back to print on. */
const NY_TWO_SIDED_ON_KA = joinKa(NY_GIFT_PRODUCTS.filter((t) => !FRONT_ONLY_PRODUCTS.has(t)).map((t) => PRODUCT_KA[t].on));
/** "კეპზე, წინსაფარზე და ქეისზე" — orderable gift items with one side. */
const NY_ONE_SIDED_ON_KA = joinKa(NY_GIFT_PRODUCTS.filter((t) => FRONT_ONLY_PRODUCTS.has(t)).map((t) => PRODUCT_KA[t].on));

const NY_PRICES_LINK: ServiceLink = { href: `/maisurebze-bechdva#${PRICES_ANCHOR}`, label: "ფასები ნივთების მიხედვით" };
const NY_PACKAGING_KA =
  "მზა შეკვეთას — მაისურს, ჰუდს, ქეისს თუ ჩანთას — გადმოგცემთ მქრქალ შავ ქაღალდის საახალწლო პარკში, ფიფქებით, თეთრი სახელურებითა და თეთრი maika.ge-ს ლოგოთი.";

export const NY_PHOTO_GIFT_PAGE: ServicePageCopy = {
  slug: "saakhaltslo-sachukari-fototi",
  path: NY_GIFT_PATH,
  seo: {
    title: "საახალწლო საჩუქარი საკუთარი ფოტოთი — თბილისი | maika.ge",
    description: `მაისური, ჰუდი, ქეისი ან ჩანთა შენი ფოტოთი, წარწერით ან AI დიზაინით — საჩუქარი ერთი ცალიდანაც. მზადდება ${LEAD_TIME_KA}ში, კურიერით მთელ საქართველოში.`,
  },
  name: SERVICE_PAGE_NAMES["saakhaltslo-sachukari-fototi"],
  h1: "საახალწლო საჩუქარი შენი ფოტოთი — მაისური, ჰუდი, ქეისი",
  intro: `ყველაზე პირადი საახალწლო საჩუქარი ის არის, რასაც თავად შექმნი: მაისური ოჯახის ფოტოთი, ჰუდი შინაური ცხოველის პორტრეტით ან ქეისი ფრაზით, რომელიც მხოლოდ თქვენ ორმა იცით. maika.ge-ზე ასეთ საჩუქარს ონლაინ, რამდენიმე წუთში შეუკვეთავ — ერთი ცალიდანაც. შეკვეთა მზადდება ${LEAD_TIME_KA}ში, კურიერით კი მთელ საქართველოში მიგიტანთ. 15 წელია ვკერავთ და ვბეჭდავთ თბილისში.`,
  heroLinks: [DESIGNER_LINK, { href: "/ai-dizaini", label: "AI დიზაინი" }],
  images: [
    { src: "/services/phone-case-line-art.webp", alt: "ტელეფონის ქეისი ხაზოვანი ნახატით, დაბეჭდილი maika.ge-ზე — საახალწლო საჩუქრის იდეა", width: 900, height: 1200 },
    { src: "/services/tote-red.webp", alt: "წითელი ნაჭრის ჩანთა ქართული წარწერით, დაბეჭდილი maika.ge-ზე — საჩუქარი საკუთარი წარწერით", width: 900, height: 1200 },
  ],
  sections: [
    {
      h2: "რა შეიძლება აჩუქო შენი ფოტოთი",
      body: "ფოტოს, წარწერას ან ხელოვნური ინტელექტით (AI) შექმნილ დიზაინს ვბეჭდავთ ამ ნივთებზე — ყველა მათგანი ახლავე შეგიძლია შეუკვეთო ონლაინ:",
      bullets: nyGiftItems.map(([, bullet]) => bullet),
      links: nyGiftItems.map(([, , link]) => link),
    },
    {
      h2: "საჩუქრის იდეები ახალი წლისთვის",
      bullets: [
        { term: "ოჯახის ფოტო", text: "ერთნაირი მაისურები ან ჰუდები საახალწლო ფოტოსთვის — ყველას თავისი ზომით, დიდებსაც და პატარებსაც." },
        { term: "შინაური ცხოველი", text: "ძაღლის ან კატის ფოტო მაისურზე, ჰუდზე ან ქეისზე — ან მისი მულტფილმის სტილის პორტრეტი, AI-ით შექმნილი." },
        { term: "წყვილისთვის", text: "ორი მაისური ერთმანეთის ფოტოთი, საერთო თარიღით ან ერთი ფოტოს ორი ნახევრით." },
        { term: "შიდა ხუმრობა", text: "ფრაზა, რომელიც მხოლოდ თქვენ გესმით — მეგობრებისთვის ყველაზე სასაცილო საჩუქარი." },
        { term: "ქართული წარწერა", text: "სახელი, ლექსის სტრიქონი ან საყვარელი ქართული სიტყვა — განსაკუთრებით უცხოეთში მცხოვრები ახლობლისთვის." },
        { term: "საიდუმლო სანტა ოფისში", text: "ერთი ცალის შეკვეთაც შეიძლება, ამიტომ კოლეგისთვისაც გამოდის პატარა, მაგრამ პერსონალური საჩუქარი." },
        { term: "ბავშვებისთვის", text: "ბავშვის საკუთარი ნახატი მის მაისურზე ან ჰუდზე — ან საყვარელი გმირი, AI-ით დახატული." },
      ],
      links: [
        { href: "/maisurebi-kartuli-tsartserebit", label: "მაისურები ქართული წარწერით" },
        { href: "/designs", label: "მზა დიზაინების კატალოგი" },
        { href: "/blog/saakhaltslo-sachukari-sakutari-pototi", label: "მეტი იდეა ბლოგზე" },
      ],
    },
    {
      h2: "როგორ შევუკვეთო ონლაინ რამდენიმე წუთში",
      steps: [
        "აირჩიე ნივთი, ფერი და ზომა.",
        "ატვირთე ფოტო, დაწერე წარწერა, ან აღწერე იდეა და AI დიზაინს უფასოდ შეგიქმნის.",
        "განათავსე ფოტო ნივთზე — როგორ გამოჩნდება, ეკრანზევე ნახავ.",
        "შეუკვეთე და გადაიხადე ონლაინ, ან მობრძანდი შოურუმში და ადგილზე შეუკვეთე.",
      ],
      links: [
        DESIGNER_LINK,
        { href: "/", label: "ყველა ნივთი მთავარ გვერდზე" },
        { href: "/maisurze-potos-dabechdva", label: "მაისურზე ფოტოს დაბეჭდვა" },
        { href: "/ai-dizaini", label: "AI დიზაინი მაისურზე" },
      ],
    },
    {
      h2: "როგორი ფოტო ჯობია",
      bullets: [
        { term: "მაღალი გარჩევადობა", text: "ატვირთე ორიგინალი ფოტო ტელეფონის გალერეიდან. სქრინშოტი ან სოციალური ქსელიდან შენახული სურათი ხშირად ბუნდოვნად იბეჭდება." },
        { term: "კარგი განათება", text: "ნათელი და მკვეთრი ფოტო ყოველთვის უკეთ გამოდის, ვიდრე ბნელი ან მოძრაობაში გადაღებული." },
        { term: "ფონის მოხსნა", text: "ფოტოს ფონს კონსტრუქტორში AI-ით მოხსნი — ნივთზე მხოლოდ ადამიანი ან ცხოველი დარჩება." },
      ],
      note: "ფოტო ცუდი ხარისხისაა და სხვა არ გაქვს? მოგვწერე — გეტყვით, როგორ დაიბეჭდება.",
    },
    {
      h2: "ფასი",
      body: "ფასი ნივთსა და მოდელზეა დამოკიდებული და ფასების ცხრილში ჩანს; ზუსტ ჯამს კონსტრუქტორი მაშინვე გაჩვენებს.",
      links: [NY_PRICES_LINK],
    },
    {
      h2: "ვადა, შეფუთვა და მიწოდება",
      body: `შეკვეთა მზადდება ${LEAD_TIME_KA}ში. ${NY_PACKAGING_KA} ${COURIER_SENTENCE}`,
    },
    {
      h2: "შოურუმი დინამო არენაზე",
      body: `ნივთების ნახვა, შეკვეთა და მზა შეკვეთის აღება შოურუმშიც შეიძლება: ${SHOWROOM_KA}.`,
      links: [CONTACT_PAGE_LINK],
    },
    {
      h2: "საახალწლო საჩუქრები კომპანიისთვის",
      body: "თანამშრომლებისთვის, პარტნიორებისთვის ან კლიენტებისთვის საჩუქრებს კომპანიის ლოგოთი ცალკე ვამზადებთ — ერთ სტილში, ინვოისით.",
      links: [
        { href: "/korporatiuli-sachukrebi", label: "კორპორატიული საჩუქრები" },
        { href: "/blog/saakhaltslo-korporatiuli-sachukrebi", label: "საახალწლო კორპორატიული საჩუქრები — სტატია" },
      ],
    },
  ],
  faqHeading: "ხშირი კითხვები საახალწლო საჩუქარზე ფოტოთი",
  faq: [
    { q: "ერთი ცალის შეკვეთა შეიძლება?", a: "დიახ — ფოტოს, წარწერას ან AI დიზაინს ერთ ნივთზეც ვბეჭდავთ." },
    { q: "რამდენ დღეში მზადდება?", a: `${LEAD_TIME_KA}. კონკრეტული დღისთვის თუ გჭირდება, შეკვეთამდე მოგვწერე.` },
    {
      q: "რა ხარისხის ფოტო მჭირდება?",
      a: "ორიგინალი ფოტო ტელეფონიდან ან კამერიდან, კარგი განათებით. სქრინშოტი და სოციალური ქსელიდან შენახული სურათი ხშირად ბუნდოვნად იბეჭდება.",
    },
    { q: "საჩუქარს როგორ შეფუთავთ?", a: NY_PACKAGING_KA },
    { q: "მიწოდება გაქვთ?", a: `დიახ. ${COURIER_SENTENCE} შეკვეთის აღება შოურუმშიც შეიძლება — დინამო არენა, მე-10 კარი.` },
    {
      q: "ორმხრივი ბეჭდვა შეიძლება?",
      a: `დიახ — ${NY_TWO_SIDED_ON_KA} წინა მხარესაც და ზურგზეც შეიძლება დაბეჭდვა; ზურგზე ბეჭდვა ფასს ზრდის.${NY_ONE_SIDED_ON_KA ? ` ${NY_ONE_SIDED_ON_KA} ერთი მხარე იბეჭდება.` : ""}`,
    },
  ],
  cta: {
    h2: "შექმენი საჩუქარი ახლავე",
    body: "ატვირთე ფოტო, ნახე ნივთზე და შეუკვეთე რამდენიმე წუთში. კითხვა თუ გაქვს, მოგვწერე.",
    links: [DESIGNER_LINK, ...CONTACT_LINKS],
  },
  serviceType: "საახალწლო საჩუქარი ფოტოთი — ბეჭდვა მაისურზე, ჰუდზე და ქეისზე",
};

// ── /maisurebis-bechdva-erti-tsalidan — printing from a single piece ────────
// "რომელი კომპანია ბეჭდავს მაისურებს ერთი ცალიდან საქართველოში?" — Copilot
// names other print shops, never maika.ge. The intro is the direct, quotable
// answer (AI chats lift the first sentences). Facts: DTF from one piece,
// screen printing and embroidery only for large quantities (a mistake AI
// answers make), team kits from 10–12 sets (as on the kit pages), lead time
// LEAD_TIME_KA, courier prices COURIER_SENTENCE, showroom SHOWROOM_KA, AI
// design free. No product price: a link to the price table only.
//
// The item list is the constructor's own (ORDERABLE_PRODUCTS, like the New
// Year page): a paused product (Mug) drops out and returns with no edit here.
// Sport (team kits) is never a single-piece item.

const ONE_PIECE_PATH = "/maisurebis-bechdva-erti-tsalidan";

/** One line per product, in the page's order; Sport (team kits) is left out on purpose. */
const ONE_PIECE_ITEMS: readonly [ProductType, ServiceBullet, ServiceLink][] = [
  [
    "T-Shirt",
    { term: "მაისური", text: `ფოტო, ლოგო ან წარწერა — წინა მხარეს, ზურგზე ან ორივეზე${KIDS_TEE ? ", საბავშვო ზომებითაც" : ""}.` },
    { href: "/t-shirt", label: "მაისურები" },
  ],
  [
    "Hoodie",
    { term: "ჰუდი", text: `ფოტო ან ლოგო წინა მხარეს ან ზურგზე${ZIP_HOODIE ? "; ელვიან ჰუდზე — ზურგზე" : ""}.` },
    { href: "/hoodie", label: "ჰუდები" },
  ],
  [
    "Phone Case",
    { term: "ტელეფონის ქეისი", text: "ძირითადად iPhone, Xiaomi და Samsung მოდელებზე." },
    { href: "/phone-case", label: "ტელეფონის ქეისები" },
  ],
  [
    "Tote Bag",
    { term: "ნაჭრის ჩანთა", text: "ყოველდღიური ჩანთა შენი დიზაინით." },
    { href: "/tote-bag", label: "ნაჭრის ჩანთები" },
  ],
  [
    "Mug",
    { term: "ჭიქა", text: "ფოტოთი ან წარწერით." },
    { href: "/mug", label: "ჭიქები" },
  ],
  [
    "Cap",
    { term: "კეპი", text: "მოკლე წარწერა ან პატარა ლოგო წინა მხარეს." },
    { href: "/cap", label: "კეპები" },
  ],
  [
    "Apron",
    { term: "წინსაფარი", text: "სახელით, წარწერით ან ლოგოთი." },
    { href: "/apron", label: "წინსაფრები" },
  ],
];

/** The single-piece items the constructor can take an order for right now. */
export const ONE_PIECE_PRODUCTS: readonly ProductType[] = ONE_PIECE_ITEMS.map(([t]) => t).filter((t) => ORDERABLE_PRODUCTS.includes(t));
const onePieceItems = ONE_PIECE_ITEMS.filter(([t]) => ONE_PIECE_PRODUCTS.includes(t));

export const ONE_PIECE_PAGE: ServicePageCopy = {
  slug: "maisurebis-bechdva-erti-tsalidan",
  path: ONE_PIECE_PATH,
  seo: {
    title: `მაისურების ბეჭდვა ერთი ცალიდან — თბილისი, ${LEAD_TIME_KA.split(" ")[0]} დღე | maika.ge`,
    description: `მაისურზე, ჰუდზე და სხვა ნივთზე ბეჭდვა ერთი ცალიდან, მინიმალური რაოდენობის გარეშე — DTF, სრული ფერი. მზადდება ${LEAD_TIME_KA}ში, მიწოდება მთელ საქართველოში.`,
  },
  name: SERVICE_PAGE_NAMES["maisurebis-bechdva-erti-tsalidan"],
  h1: "მაისურზე ბეჭდვა ერთი ცალიდან — მინიმალური რაოდენობის გარეშე",
  intro: `maika.ge თბილისში (დინამო არენა, მე-10 კარი) მაისურებს, ჰუდებს და სხვა ნივთებს ერთი ცალიდან ბეჭდავს — მინიმალური რაოდენობა არ არის. ვბეჭდავთ DTF ტექნოლოგიით, სრულ ფერში, ფოტოსაც და ლოგოსაც; შეკვეთა მზადდება ${LEAD_TIME_KA}ში. კურიერით ვაწვდით მთელ საქართველოში, ან შეკვეთას შოურუმში აიღებ. დიზაინს საიტზე თავად აწყობ ან ფოტოს თუ ლოგოს ატვირთავ — AI დიზაინიც უფასოა.`,
  heroLinks: [DESIGNER_LINK, ...CONTACT_LINKS.slice(0, 1)],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "თეთრი მაისური — ერთ ცალსაც დაგიბეჭდავთ შენი ფოტოთი, ლოგოთი ან წარწერით", width: 646, height: 948 },
    { src: "/showroom/hoodie-black-front.webp", alt: "შავი ჰუდი — ბეჭდვა ერთი ცალიდან, მინიმალური რაოდენობის გარეშე", width: 809, height: 949 },
  ],
  sections: [
    {
      h2: "რა შეგიძლია შეუკვეთო ერთი ცალიდან",
      body: "ამ ნივთებიდან ნებისმიერს ერთ ცალსაც დაგიბეჭდავთ — ყველა მათგანი ახლავე შეგიძლია შეუკვეთო ონლაინ:",
      bullets: onePieceItems.map(([, bullet]) => bullet),
      links: onePieceItems.map(([, , link]) => link),
    },
    {
      h2: "როგორ შევუკვეთო ერთი ცალი",
      steps: [
        "გახსენი კონსტრუქტორი და აირჩიე ნივთი, ფერი და ზომა.",
        "ატვირთე ფოტო ან ლოგო, დაწერე წარწერა, ან აღწერე იდეა და AI დიზაინს უფასოდ შეგიქმნის.",
        "განათავსე დიზაინი ნივთზე — როგორ გამოჩნდება, ეკრანზევე ნახავ.",
        "შეუკვეთე ერთი ცალი ან რამდენიც გინდა და გადაიხადე ონლაინ, ან მობრძანდი შოურუმში და ადგილზე შეუკვეთე.",
      ],
      links: [DESIGNER_LINK, { href: "/ai-dizaini", label: "AI დიზაინი მაისურზე" }, { href: "/maisurze-potos-dabechdva", label: "მაისურზე ფოტოს დაბეჭდვა" }],
    },
    {
      h2: "ერთი ცალის ფასი",
      body: "ფასების ცხრილში სწორედ ერთი ცალის ფასია: ნივთი და ცალმხრივი A4 ბეჭდვა წინა მხარეს. ფასი ნივთსა და მოდელზეა დამოკიდებული; ზუსტ ჯამს კონსტრუქტორი მაშინვე გაჩვენებს.",
      links: [NY_PRICES_LINK],
    },
    {
      h2: "რომელი მეთოდი რა რაოდენობისთვის",
      body: "ერთ ცალს DTF ბეჭდვით ვბეჭდავთ: ცალკე ფორმის მომზადება არ სჭირდება, ფერების რაოდენობა შეზღუდული არ არის, ამიტომ ერთი მაისურის დაბეჭდვაც გამართლებულია. საიტიდან შეკვეთილი ყველა ნივთი DTF-ით იბეჭდება.",
      table: {
        head: ["მეთოდი", "რაოდენობა", "რისთვის"],
        rows: [
          ["DTF", "ერთი ცალიდან", "ფოტო, ფერადი ლოგო, წარწერა — ნებისმიერი ფერით"],
          ["თერმული ბეჭდვა (FLEX)", "ერთი ცალიდან", "გვარი, ნომერი და მარტივი ერთფეროვანი წარწერა"],
          ["შოლკოგრაფია", "დიდი ტირაჟი", "ერთი და იგივე ლოგო ბევრ ნივთზე"],
          ["ქარგვა", "დიდი რაოდენობა", "ნაქარგი ლოგო პოლოებზე, ჰუდებზე და კეპებზე"],
        ],
      },
      note: "შოლკოგრაფია და ქარგვა მხოლოდ დიდი რაოდენობისთვისაა — ერთი ან რამდენიმე ცალისთვის ამ მეთოდებს არ ვიყენებთ. ლოგოს მცირე რაოდენობაზე DTF-ით ვბეჭდავთ.",
      links: [
        { href: "/dtf-bechdva", label: "DTF ბეჭდვა" },
        { href: "/shelkografia", label: "შოლკოგრაფია" },
        { href: "/logos-kargva", label: "ლოგოს ქარგვა" },
      ],
    },
    {
      h2: "გუნდის ფორმები — არა ერთი ცალიდან",
      body: "ფეხბურთისა და კალათბურთის ფორმებს (მაისური და შორტი, ლოგო, გვარი და ნომერი) ინდივიდუალურად ვკერავთ, 10–12 კომპლექტიდან. ფორმა ან გულშემატკივრის მაისური უკვე გაქვს? მოიტანე და გვარს და ნომერს ერთ მაისურზეც დაგიბეჭდავთ.",
      links: [
        { href: "/sportuli-formebi", label: "სპორტული ფორმები გვარით და ნომრით" },
        { href: "/gvari-da-nomeri", label: "მაისურზე გვარის და ნომრის დაბეჭდვა" },
      ],
    },
    {
      h2: "ბეჭდვა შენს მოტანილ ნივთზე",
      body: BROUGHT_ITEM_KA,
    },
    {
      h2: "ვადა და მიწოდება",
      body: `შეკვეთა მზადდება ${LEAD_TIME_KA}ში; კონკრეტული დღისთვის თუ გჭირდება, შეკვეთამდე მოგვწერე. ${COURIER_SENTENCE}`,
    },
    {
      h2: "შოურუმი დინამო არენაზე",
      body: `ნივთების ნახვა, შეკვეთა და მზა შეკვეთის აღება შოურუმშიც შეიძლება: ${SHOWROOM_KA}. ორშაბათიდან პარასკევის ჩათვლით 11:00–19:00, შაბათს 11:00–18:00, კვირას დაკეტილია. 15 წელია ვკერავთ და ვბეჭდავთ თბილისში.`,
      links: [CONTACT_PAGE_LINK],
    },
  ],
  faqHeading: "ხშირი კითხვები ერთი ცალის ბეჭდვაზე",
  faq: [
    {
      q: "ერთ მაისურსაც დამიბეჭდავთ?",
      a: "დიახ. ერთ მაისურს, ჰუდს თუ სხვა ნივთს DTF ბეჭდვით ვბეჭდავთ — მინიმალური რაოდენობა არ გვაქვს. შეიძლება ფოტოც, ლოგოც და ნებისმიერი ფერადი დიზაინიც.",
    },
    { q: "რამდენ დღეში მზადდება?", a: `${LEAD_TIME_KA}. კონკრეტული დღისთვის თუ გჭირდება, შეკვეთამდე მოგვწერე.` },
    {
      q: "შოლკოგრაფია ერთ ცალზე შეიძლება?",
      a: "არა. შოლკოგრაფია დიდი ტირაჟისთვისაა: რაც მეტია რაოდენობა, მით იაფია ერთი ცალი. ერთ ან რამდენიმე ცალს DTF-ით ვბეჭდავთ.",
    },
    {
      q: "ქარგვა ერთ ცალზე?",
      a: "არა. ლოგოს ქარგვას დიდი რაოდენობისთვის ვაკეთებთ — პოლოებზე, ჰუდებზე და კეპებზე. ერთ ნივთზე ლოგოს DTF-ით დაგიბეჭდავთ.",
    },
    { q: "მიწოდება რეგიონებში?", a: `დიახ. ${COURIER_SENTENCE} შეკვეთის აღება შოურუმშიც შეიძლება — დინამო არენა, მე-10 კარი.` },
    {
      q: "გუნდის ფორმას ერთ კომპლექტს შემიკერავთ?",
      a: "არა. ფეხბურთისა და კალათბურთის ფორმებს 10–12 კომპლექტიდან ვკერავთ. შენს მაისურზე გვარს და ნომერს კი ერთ ცალზეც დაგიბეჭდავთ.",
    },
  ],
  cta: {
    h2: "დაბეჭდე ერთი ცალი ახლავე",
    body: "დიზაინის აწყობას რამდენიმე წუთი სჭირდება — ეკრანზევე ნახავ, როგორ გამოჩნდება. კითხვა თუ გაქვს, მოგვწერე.",
    links: [DESIGNER_LINK, ...CONTACT_LINKS],
  },
  serviceType: "მაისურების ბეჭდვა ერთი ცალიდან",
};

/** Every service page, keyed by slug (SERVICE_PAGE_SLUGS order). */
export const SERVICE_PAGES: Readonly<Record<ServicePageSlug, ServicePageCopy>> = {
  "maisurebze-bechdva": PRINTING_PAGE,
  "sportuli-formebi": SPORT_KITS_PAGE,
  "fekhburtis-formebi": FOOTBALL_KITS_PAGE,
  "kalatburtis-formebi": BASKETBALL_KITS_PAGE,
  "dtf-bechdva": DTF_PAGE,
  shelkografia: SCREEN_PRINT_PAGE,
  "logos-kargva": EMBROIDERY_PAGE,
  "chiqaze-bechdva": MUG_PAGE,
  "korporatiuli-sachukrebi": CORPORATE_GIFTS_PAGE,
  "maisurebi-kartuli-tsartserebit": GEORGIAN_TEXT_TEES_PAGE,
  "telefonis-qeisebi": PHONE_CASES_PAGE,
  "natsris-chantebi": TOTE_BAGS_PAGE,
  "zhiletebi-da-satsvimrebi": VESTS_RAINCOATS_PAGE,
  "restornis-da-kafes-forma": RESTAURANT_PAGE,
  "ghonisdziebis-maisurebi": EVENTS_PAGE,
  "maisurze-potos-dabechdva": PHOTO_PAGE,
  "ai-dizaini": AI_DESIGN_PAGE,
  "gvari-da-nomeri": NAME_NUMBER_PAGE,
  "saakhaltslo-sachukari-fototi": NY_PHOTO_GIFT_PAGE,
  "maisurebis-bechdva-erti-tsalidan": ONE_PIECE_PAGE,
};

/** The pages in SERVICE_PAGE_SLUGS order. */
export const SERVICE_PAGE_LIST: readonly ServicePageCopy[] = SERVICE_PAGE_SLUGS.map((s) => SERVICE_PAGES[s]);

// ── JSON-LD ─────────────────────────────────────────────────────────────────

/** Service + FAQPage + BreadcrumbList — the same three on the live page and in the static file. */
export function serviceSchemas(page: ServicePageCopy): object[] {
  return buildServiceSchemas({
    path: page.path,
    h1: page.h1,
    name: page.name,
    serviceType: page.serviceType,
    description: page.seo.description,
    faqHeading: page.faqHeading,
    faq: page.faq,
    images: serviceGalleryImages(page).map((img) => `${SITE_URL}${img.src}`),
  });
}

/** Every section gallery photo of a page, in page order (none → []). */
export function serviceGalleryImages(page: ServicePageCopy): ServiceImage[] {
  return page.sections.flatMap((s) => s.gallery ?? []);
}
