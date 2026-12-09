// English pages under /en — the hub (/en) and English versions of the main
// service pages. Same facts as the Georgian pages (lib/serviceCopy.ts), written
// for people who search and ask AI assistants in English: visitors, expats,
// international companies.
//
// ONE SOURCE for the live page (pages/EnPage.tsx) and the static prerender
// (scripts/prerender.mjs → dist/en/<slug>/index.html, loaded through
// scripts/lib/appModules.mjs). Never retype a string from here.
//
// Rules (same as serviceCopy.ts):
// - Prices are never typed: product prices come from fromPrice (pricing.ts),
//   courier prices from FAQ_DELIVERY_PRICES, the lead time from LEAD_TIME_EN.
//   A price that cannot be computed drops its line. Prices appear only where
//   the Georgian twin shows them (the hub and /en/t-shirt-printing); the
//   other pages carry no amount, like their phase-2 Georgian twins.
// - Owner-confirmed facts only. Partner brands: Dinamo and Nike only.
// - Every page names its Georgian twin (kaPath) for hreflang.
import {
  FRONT_ONLY_PRODUCTS,
  HIDDEN_PRODUCTS,
  PRODUCTS,
  SUB_PRODUCTS,
  TEMP_UNAVAILABLE_PRODUCTS,
  type ProductType,
} from "@/lib/catalog";
import type { FaqItem } from "@/lib/faqContent";
import { FAQ_DELIVERY_PRICES, faqPageSchema } from "@/lib/faqContent";
import { fromPrice } from "@/lib/landingPrice";
import { LEAD_TIME_EN } from "@/lib/leadTime";
import { buildBreadcrumbList, SITE_URL } from "@/lib/seoSchemas";
import type { ServiceBullet, ServiceImage, ServiceLink, ServiceSection } from "@/lib/serviceCopy";
import { CORPORATE_GIFTS_GALLERY, DTF_WORK_GALLERY } from "@/lib/serviceCopy";

export interface EnPageCopy {
  /** "" for the hub, else the segment after /en/. */
  slug: string;
  /** "/en" or "/en/<slug>". */
  path: string;
  /** The Georgian page with the same content (hreflang ka / x-default). */
  kaPath: string;
  seo: { title: string; description: string };
  /** Breadcrumb / link label. */
  name: string;
  h1: string;
  intro: string;
  heroLinks: ServiceLink[];
  images?: ServiceImage[];
  sections: ServiceSection[];
  faqHeading: string;
  faq: FaqItem[];
  cta: { h2: string; body: string; links: ServiceLink[] };
  /** schema.org Service.serviceType ("" on the hub: LocalBusiness only). */
  serviceType: string;
}

export const EN_HOME_LABEL = "Home";
export const EN_SERVICES_HEADING = "Our services in English";
export const EN_GEORGIAN_LINK_LABEL = "ქართულად";
/** The link from a Georgian page to its English twin. */
export const EN_SWITCH_LABEL = "English";
/** Screen-reader labels of the photo viewer on English pages (components/PortfolioLightbox). */
export const EN_LIGHTBOX_LABELS = { title: "Photo viewer", close: "Close", prev: "Previous photo", next: "Next photo" } as const;

// ── Real-work photo galleries ───────────────────────────────────────────────
//
// The Georgian pages' galleries (lib/serviceCopy.ts — same files, same order,
// same size), with English alt texts. Alt texts never name a client.

function withEnglishAlts(gallery: readonly ServiceImage[], alts: readonly string[]): ServiceImage[] {
  if (alts.length !== gallery.length) throw new Error("enPages: one English alt per gallery photo");
  return gallery.map((img, i) => ({ ...img, alt: alts[i] }));
}

export const EN_DTF_WORK_GALLERY: ServiceImage[] = withEnglishAlts(DTF_WORK_GALLERY, [
  "Black hoodie with a photo of a white dog and handwritten Georgian lettering on the back — DTF photo print on dark fabric",
  "White T-shirt with a colourful teddy bear illustration — DTF print with soft colour gradients",
  "Light blue and navy hoodies with colourful illustrations on the back — a cat with a ball of yarn and a Dalmatian",
  "Two white T-shirts with a detailed illustration of tower blocks — one black and white, one in colour",
  "Two black T-shirts with colourful English lettering and daisies — DTF print on a dark T-shirt",
  "Black T-shirt with large arcs fading from green to blue and a small chest logo — a colour gradient printed with DTF",
  "Black T-shirt with a colourful illustration of a panda eating popcorn and white English lettering",
  "Navy T-shirt with a red dog and a green cat illustration on the back",
]);

export const EN_CORPORATE_GIFTS_GALLERY: ServiceImage[] = withEnglishAlts(CORPORATE_GIFTS_GALLERY, [
  "Purple hoodies with an organisation's white logo — small on the chest, a large snowflake-like emblem on the back",
  "A corporate set in one style: white polo, green hoodie and tote bag with an organisation's colourful logo",
  "Black hoodies with a colourful logo — small on the chest and large on the back, a New Year corporate gift idea",
  "Blue and navy zip hoodies with a company's colourful logo and lettering on the chest and a flag on the sleeve",
  "Black and grey polos with a company's white logo — large on the back of the black one, small on the chest of the grey one",
  "Dark green and blue polos with a company logo on the chest, one also with the employee's name",
  "Black, white and grey T-shirts with a company's colourful logo — large lettering on the back of the black one, a chest logo on the others",
  "Black cap with a company's white logo on the front",
]);

// ── Shared facts ────────────────────────────────────────────────────────────

/** What the constructor's picker offers right now (serviceCopy ORDERABLE_PRODUCTS). */
const EN_ORDERABLE: readonly ProductType[] = PRODUCTS.map((p) => p.type).filter(
  (t) => !HIDDEN_PRODUCTS.has(t) && !TEMP_UNAVAILABLE_PRODUCTS.has(t),
);
/**
 * Mugs on sale? While "Mug" is in TEMP_UNAVAILABLE_PRODUCTS (no mugs in the
 * shop) the general pages drop their "print it on a mug" lines; they return on
 * their own when the flag is removed. /en/mug-printing itself stays.
 */
export const EN_MUG_ORDERABLE: boolean = EN_ORDERABLE.includes("Mug");
const ifMug = <T>(item: T): T[] => (EN_MUG_ORDERABLE ? [item] : []);

const SHOWROOM_EN = "Dinamo Arena, Gate 10 (2 Akaki Tsereteli Ave, Tbilisi 0112)";
const HOURS_EN = "Monday–Friday 11:00–19:00, Saturday 11:00–18:00, closed on Sunday";

const lari = (amount: number): string => `${amount} GEL`;

function priceOf(product: ProductType): number | null {
  try {
    const p = fromPrice(product, null);
    return Number.isFinite(p) && p > 0 ? p : null;
  } catch {
    return null;
  }
}

function priceBullets(rows: readonly [string, ProductType, boolean][]): ServiceBullet[] {
  const out: ServiceBullet[] = [];
  for (const [term, product, from] of rows) {
    if (!EN_ORDERABLE.includes(product)) continue; // paused / hidden in the constructor
    const p = priceOf(product);
    if (p === null) continue;
    out.push({ term, text: from ? `from ${lari(p)}` : lari(p) });
  }
  return out;
}

const TSHIRT_FROM = priceOf("T-Shirt");
const HOODIE_FROM = priceOf("Hoodie");

const COURIER_EN = `We deliver by courier across Georgia: ${lari(FAQ_DELIVERY_PRICES.courier_tbilisi)} in Tbilisi, ${lari(FAQ_DELIVERY_PRICES.courier_outside)} to the regions.`;
const DELIVERY_EN = `We deliver by courier across Georgia, or you can pick up your order at our showroom: ${SHOWROOM_EN}.`;
const PARTNERS_EN =
  "We are an official partner of FC Dinamo Tbilisi and work with Nike's official representative in Georgia.";
const BROUGHT_ITEM_EN =
  "You can bring your own garment and we will print on it. We check the fabric on the spot — not every material takes a print — and we cannot take responsibility for damage to a garment you bring.";
const FILE_EN =
  "Send a high-resolution photo, and your logo preferably as a PNG with a transparent background. Screenshots and small images saved from social media often print blurry. No good file? Message us and we will help prepare the layout.";
const KIT_LIMITS_EN =
  "We don't make striped kits or kits with colour gradients. We don't sell or copy the kits of famous clubs or national teams — we only make your own team's kit.";
const INVOICE_EN = "Companies always get an invoice; on request we also sign a contract and issue a waybill and a tax invoice.";

const DESIGNER: ServiceLink = { href: "/t-shirt", label: "Design yours online" };
const CORPORATE: ServiceLink = { href: "/en/corporate-merch", label: "Corporate orders" };
const CONTACT_LINKS: ServiceLink[] = [
  { href: "tel:+995599050807", label: "Call +995 599 05 08 07" },
  { href: "https://wa.me/995599050807", label: "WhatsApp us" },
  { href: "https://www.facebook.com/maika.ge", label: "Message us on Facebook" },
];
const VISIT: ServiceSection = {
  h2: "Delivery and showroom",
  body: `${DELIVERY_EN} Showroom hours: ${HOURS_EN}.`,
  links: [{ href: "/contact", label: "Map and directions" }],
};

// ── /en (hub) ───────────────────────────────────────────────────────────────

const HUB_PRICE =
  TSHIRT_FROM !== null
    ? `A printed T-shirt starts from ${lari(TSHIRT_FROM)}${HOODIE_FROM !== null ? `, a printed hoodie from ${lari(HOODIE_FROM)}` : ""}. `
    : "";

export const EN_HUB: EnPageCopy = {
  slug: "",
  path: "/en",
  kaPath: "/",
  seo: {
    title: "Custom T-shirt & Hoodie Printing in Tbilisi | maika.ge",
    description: `Custom ${EN_MUG_ORDERABLE ? "T-shirts, hoodies, mugs" : "T-shirts, hoodies"} and phone cases printed with your photo, logo or an AI-made design — from a single item, ready in ${LEAD_TIME_EN}. Showroom at Dinamo Arena, Gate 10, Tbilisi.`,
  },
  name: "maika.ge in English",
  h1: "Custom T-shirt and hoodie printing in Tbilisi",
  intro: `maika.ge prints T-shirts, hoodies, ${EN_MUG_ORDERABLE ? "caps, tote bags, mugs" : "caps, tote bags"} and phone cases with your own photo, logo, text or a design made with AI — from a single item. We have been sewing and printing in Tbilisi for 15 years. Orders are ready in ${LEAD_TIME_EN}, and we deliver across Georgia. Our showroom is at Dinamo Arena, Gate 10.`,
  heroLinks: [DESIGNER, CORPORATE],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "White T-shirt ready for printing your photo, logo or text", width: 646, height: 948 },
    { src: "/showroom/tee-black-front.webp", alt: "Black T-shirt for DTF printing from a single item", width: 660, height: 942 },
  ],
  sections: [
    {
      h2: "What we print",
      bullets: [
        { term: "Your photo", text: `on a ${EN_MUG_ORDERABLE ? "T-shirt, hoodie, mug" : "T-shirt, hoodie"} or phone case — a personal gift from one piece.` },
        { term: "Your logo", text: "branded T-shirts, polos, hoodies, caps and tote bags for companies, events and teams." },
        { term: "Your text", text: "a name, a quote, an inside joke — in Georgian, English or any language." },
        { term: "A design made with AI", text: "describe your idea and the AI designer creates it for free, then you see it on the product." },
        { term: "Ready-made designs", text: "hundreds of designs in our catalogue: Georgian alphabet and inscriptions, the Georgian flag, humour, sport." },
      ],
      links: [{ href: "/designs", label: "Browse the design catalogue" }],
    },
    {
      h2: "Services",
      links: [
        { href: "/en/t-shirt-printing", label: "T-shirt & hoodie printing" },
        { href: "/en/dtf-printing", label: "DTF printing" },
        { href: "/en/screen-printing", label: "Screen printing" },
        { href: "/en/logo-embroidery", label: "Logo embroidery" },
        { href: "/en/team-kits", label: "Football & basketball team kits" },
        { href: "/en/corporate-merch", label: "Branded merch & corporate gifts" },
        { href: "/en/georgian-alphabet-t-shirts", label: "Georgian alphabet T-shirts" },
        { href: "/en/mug-printing", label: "Mug printing" },
        { href: "/en/phone-cases", label: "Custom phone cases" },
        { href: "/en/tote-bags", label: "Custom tote bags" },
        { href: "/en/restaurant-cafe-uniforms", label: "Restaurant & café uniforms" },
        { href: "/en/event-t-shirts", label: "Event T-shirts & merch" },
        { href: "/en/photo-t-shirt-printing", label: "Photo T-shirt printing" },
        { href: "/en/ai-t-shirt-design", label: "AI T-shirt design" },
        { href: "/en/name-and-number-printing", label: "Name & number printing" },
        { href: "/en/new-year-photo-gift", label: "New Year photo gift" },
        { href: "/en/t-shirt-printing-single-piece", label: "Single-piece T-shirt printing" },
      ],
    },
    {
      h2: "Prices",
      body: `${HUB_PRICE}The price includes a one-sided A4 print; the exact price shows instantly in the online designer, depending on the brand, print size and printing on both sides. Discounts from 10 items.`,
      links: [{ href: "/en/t-shirt-printing", label: "All prices" }],
    },
    {
      h2: "How to order",
      steps: [
        "Upload a photo or logo, type your text, or describe an idea and let the AI create a design for free.",
        "Choose the item, brand, colour and size — you see exactly how it will look.",
        "Pay online, or come to the showroom and order in person.",
      ],
      links: [DESIGNER],
    },
    { h2: "Lead time", body: `Orders are ready in ${LEAD_TIME_EN}. Need it for a specific day? Message us and we will do our best. Large runs, screen printing and embroidery are scheduled by quantity.` },
    { ...VISIT, body: `${COURIER_EN} You can also pick up your order at our showroom: ${SHOWROOM_EN}. Showroom hours: ${HOURS_EN}.` },
    { h2: "Partners", body: PARTNERS_EN, links: [{ href: "/portfolio", label: "Our work" }] },
  ],
  faqHeading: "Frequently asked questions",
  faq: [
    { q: "Can you print just one T-shirt?", a: "Yes. With DTF printing we print a single item too — a photo or any full-colour design." },
    { q: "How long does an order take?", a: `${LEAD_TIME_EN}. Large runs, screen printing and embroidery depend on the quantity; we agree the date when you order.` },
    { q: "Where is the showroom?", a: `${SHOWROOM_EN} — right at the stadium. Open ${HOURS_EN}.` },
    { q: "Do you deliver outside Tbilisi?", a: COURIER_EN },
    { q: "Can I order in English?", a: "Yes — write to us on WhatsApp or Facebook, or order online in the designer." },
  ],
  cta: {
    h2: "Start your design",
    body: "Create your design on the site and order in a few minutes. For company or team orders, message us and we will agree the price and the date.",
    links: [DESIGNER, ...CONTACT_LINKS],
  },
  serviceType: "",
};

// ── /en/t-shirt-printing ↔ /maisurebze-bechdva ──────────────────────────────

export const EN_TSHIRT: EnPageCopy = {
  slug: "t-shirt-printing",
  path: "/en/t-shirt-printing",
  kaPath: "/maisurebze-bechdva",
  seo: {
    title: "T-shirt Printing in Tbilisi — From 1 Item, 1–3 Days | maika.ge",
    description: `T-shirt and hoodie printing in Tbilisi: DTF and FLEX from a single item, screen printing and embroidery for large quantities. Upload a photo or logo and order online — ready in ${LEAD_TIME_EN}.`,
  },
  name: "T-shirt & hoodie printing",
  h1: "T-shirt and hoodie printing in Tbilisi",
  intro: `Print a T-shirt with your photo, logo, text or an AI-made design — even just one. We have been sewing and printing in Tbilisi for 15 years. Orders are ready in ${LEAD_TIME_EN}, with delivery across Georgia.`,
  heroLinks: [DESIGNER, CORPORATE],
  images: EN_HUB.images,
  sections: [
    {
      h2: "Printing methods",
      body: "We choose the method by the design and the quantity. Not sure which one you need? Ask us.",
      bullets: [
        { term: "DTF printing", text: "any colour, photos and fine detail, from one item. Bright colours that survive washing. Everything ordered online is printed with DTF." },
        { term: "Screen printing", text: "for large runs: the more you order, the cheaper each piece." },
        { term: "Heat transfer (FLEX)", text: "names, numbers and simple one-colour logos." },
        { term: "Embroidery", text: "for large quantities — a premium look on polos, hoodies and caps." },
      ],
      links: [
        { href: "/en/dtf-printing", label: "DTF printing" },
        { href: "/en/screen-printing", label: "Screen printing" },
        { href: "/en/logo-embroidery", label: "Logo embroidery" },
        { href: "/en/t-shirt-printing-single-piece", label: "Single-piece T-shirt printing" },
      ],
    },
    {
      h2: "What we print on",
      body: `T-shirts (including polos, oversized and kids' models), hoodies, zip hoodies and bombers, caps, tote bags, ${EN_MUG_ORDERABLE ? "aprons, mugs" : "aprons"} and phone cases.`,
      links: [
        { href: "/t-shirt", label: "T-shirts" },
        { href: "/hoodie", label: "Hoodies" },
        { href: "/cap", label: "Caps" },
        { href: "/tote-bag", label: "Tote bags" },
        ...ifMug({ href: "/mug", label: "Mugs" }),
        { href: "/phone-case", label: "Phone cases" },
      ],
    },
    {
      id: "prices", // = serviceCopy PRICES_ANCHOR (the anchor /en/new-year-photo-gift links to)
      h2: "Prices",
      bullets: priceBullets([
        ["Printed T-shirt", "T-Shirt", true],
        ["Printed hoodie", "Hoodie", true],
        ["Tote bag", "Tote Bag", false],
        ["Cap", "Cap", false],
        ["Apron", "Apron", false],
        ["Mug", "Mug", false],
        ["Phone case", "Phone Case", false],
      ]),
      note: "The price includes a one-sided A4 print. The exact price shows instantly in the designer — by brand, print size and printing on both sides. Discounts from 10 items.",
    },
    {
      h2: "How to order",
      steps: [
        "Upload a photo or logo, type your text, or describe an idea and the AI creates a design for free.",
        "Choose the item, brand, colour and size — you see how it looks on screen.",
        "Pay online, or come to the showroom and order in person.",
      ],
      links: [DESIGNER],
    },
    { h2: "Preparing your file", body: FILE_EN },
    { h2: "Lead time and print size", body: `Orders are ready in ${LEAD_TIME_EN}; for a specific day, message us. The standard print size is A4, the maximum is A3.` },
    { h2: "Printing on your own garment", body: BROUGHT_ITEM_EN },
    { ...VISIT, body: `${COURIER_EN} Pick-up is also possible at our showroom: ${SHOWROOM_EN}. Showroom hours: ${HOURS_EN}.` },
    {
      h2: "For companies and teams",
      body: `Branded T-shirts, hoodies and caps with your company logo, with discounts from 10 items. ${PARTNERS_EN}`,
      links: [CORPORATE, { href: "/en/team-kits", label: "Team kits with names and numbers" }],
    },
  ],
  faqHeading: "T-shirt printing — FAQ",
  faq: [
    {
      q: "How much does T-shirt printing cost?",
      a: `${TSHIRT_FROM !== null ? `A printed T-shirt starts from ${lari(TSHIRT_FROM)}${HOODIE_FROM !== null ? `, a hoodie from ${lari(HOODIE_FROM)}` : ""}. ` : ""}That includes a one-sided A4 print; the exact price depends on the brand, print size and two-sided printing and shows instantly in the designer.`,
    },
    { q: "Can you print a single T-shirt?", a: "Yes. DTF prints one item too — photos and any full-colour design. Discounts from 10 items." },
    { q: "How fast is it?", a: `${LEAD_TIME_EN}. Large runs, screen printing and embroidery depend on the quantity and are agreed when you order.` },
    { q: "Can you print a photo on a T-shirt?", a: "Yes. Upload it in the designer — DTF keeps the colours and detail of a photo. The better the file, the cleaner the print." },
    { q: "What print size is possible?", a: "Standard A4, maximum A3." },
    { q: "Will you print on a T-shirt I bring?", a: "Yes. We check the fabric on the spot; we cannot take responsibility for a garment you bring." },
    { q: "Which method is best for a logo?", a: "DTF for small quantities and colourful logos, screen printing or embroidery for large runs, FLEX for names and numbers." },
  ],
  cta: {
    h2: "Start now",
    body: "Create your design on the site and order in minutes. For a company or team order, message us — we will agree the price and the date.",
    links: [DESIGNER, ...CONTACT_LINKS],
  },
  serviceType: "T-shirt printing",
};

// ── /en/dtf-printing ↔ /dtf-bechdva ─────────────────────────────────────────

export const EN_DTF: EnPageCopy = {
  slug: "dtf-printing",
  path: "/en/dtf-printing",
  kaPath: "/dtf-bechdva",
  seo: {
    title: "DTF Printing on Clothes in Tbilisi — From 1 Item | maika.ge",
    description: `DTF printing on T-shirts, hoodies, caps and tote bags in Tbilisi: photos, full-colour logos and text from a single item. Ready in ${LEAD_TIME_EN}.`,
  },
  name: "DTF printing",
  h1: "DTF printing on clothes in Tbilisi",
  intro: `With DTF we transfer any design — a photo, a full-colour logo, text or an illustration — onto T-shirts, hoodies, caps and tote bags, even a single piece. Everything you order on maika.ge is printed this way, and it is ready in ${LEAD_TIME_EN}.`,
  heroLinks: [DESIGNER, ...CONTACT_LINKS.slice(1, 2)],
  sections: [
    {
      h2: "What is DTF printing",
      body: "The design is first printed on a special film, then pressed onto the fabric with heat. There is no limit on colours, so photos, colour gradients and fine detail come out well. Colours are bright and the print survives washing.",
    },
    {
      h2: "DTF printing — our work",
      body: "Every photo is from a real order: a photo, colourful illustrations, colour gradients and fine detail — on T-shirts and hoodies, on white and dark fabric.",
      gallery: EN_DTF_WORK_GALLERY,
    },
    {
      h2: "When DTF is the right choice",
      bullets: [
        { term: "Photos and colourful designs", text: "no limit on the number of colours." },
        { term: "One or a few items", text: "gifts, couple T-shirts, birthdays, small events." },
        { term: "A logo in a small quantity", text: "a colourful logo for a team or a small company." },
      ],
      note: "For large runs screen printing is often cheaper, for a premium look we recommend embroidery, and for names and numbers — FLEX.",
      links: [
        { href: "/en/t-shirt-printing-single-piece", label: "Single-piece T-shirt printing" },
        { href: "/en/screen-printing", label: "Screen printing" },
        { href: "/en/logo-embroidery", label: "Embroidery" },
      ],
    },
    {
      h2: "What we print on",
      body: "T-shirts (including polos, oversized and kids' models), hoodies, zip hoodies and bombers, caps, tote bags and aprons.",
    },
    {
      h2: "How to order online",
      steps: [
        "Upload a photo or logo, type text, or describe an idea and the AI designs it for free.",
        "Choose the item, colour and size and see the result on screen.",
        "Pay online, or order in person at the showroom.",
      ],
      links: [DESIGNER],
    },
    { h2: "What we need from you", body: FILE_EN },
    { h2: "Print size and lead time", body: `Standard print size A4, maximum A3 — on the front, the back or both. Ready in ${LEAD_TIME_EN}; for a specific day, message us.` },
    { h2: "For companies and teams", body: `A colourful logo for a small company, team or event — from one piece, with no setup. Names and numbers on sports kits are printed with FLEX. Discounts on large quantities. ${INVOICE_EN}` },
    { h2: "Printing on your own garment", body: BROUGHT_ITEM_EN },
    VISIT,
  ],
  faqHeading: "DTF printing — FAQ",
  faq: [
    { q: "Can you DTF-print a single item?", a: "Yes — one photo or any full-colour design on a single item." },
    { q: "Does a photo print well?", a: "Yes. DTF keeps a photo's colours and detail. The better the file, the cleaner the print." },
    { q: "Does a DTF print survive washing?", a: "Yes — the colours stay bright and the print survives washing." },
    { q: "What size can the print be?", a: "Standard A4, maximum A3." },
    { q: "How long does it take?", a: `${LEAD_TIME_EN}. For large runs the date depends on the quantity.` },
    { q: "DTF or screen printing?", a: "DTF prints from one item in any colours; screen printing is for large runs, where the more you order, the cheaper each piece." },
  ],
  cta: { h2: "Print your design", body: "Create it in the online designer, or send us your file.", links: [DESIGNER, ...CONTACT_LINKS] },
  serviceType: "DTF printing",
};

// ── /en/screen-printing ↔ /shelkografia ─────────────────────────────────────

export const EN_SCREEN: EnPageCopy = {
  slug: "screen-printing",
  path: "/en/screen-printing",
  kaPath: "/shelkografia",
  seo: {
    title: "Screen Printing on T-shirts in Tbilisi — Large Runs | maika.ge",
    description: "Screen printing on T-shirts, hoodies and tote bags in Tbilisi for companies, events, festivals and teams. The more you order, the cheaper each piece. Invoice for companies.",
  },
  name: "Screen printing",
  h1: "Screen printing on T-shirts in Tbilisi",
  intro: "Screen printing is the classic method for large runs — when the same logo or text goes on many T-shirts, hoodies or tote bags. The more you order, the cheaper each piece. We print for companies, events, festivals and teams in Tbilisi and deliver across Georgia.",
  heroLinks: CONTACT_LINKS,
  sections: [
    { h2: "How screen printing works", body: "A separate screen is made for every colour of the design, and the ink goes through it straight onto the fabric. Setup takes time, but every following piece prints fast — which is why it pays off on large quantities." },
    {
      h2: "When screen printing is the right choice",
      bullets: [
        { term: "Large runs", text: "one design on many items — for a company, an event or a team." },
        { term: "A simple logo or text", text: "clear shapes and a few colours." },
        { term: "Matching staff uniforms", text: "T-shirts, hoodies and bags in one style." },
      ],
      note: "For photos, colour gradients and small quantities DTF is better — it prints from one item. For a premium look we recommend embroidery.",
      links: [{ href: "/en/dtf-printing", label: "DTF printing" }],
    },
    { h2: "Colours and print position", body: "Every colour needs its own screen, so the number of colours affects the price and the lead time. The print can go on the front, the back or both." },
    {
      h2: "How we work",
      steps: [
        "Send us your logo and tell us the item, the quantity and the sizes.",
        "We choose the method and agree the layout: position, size and colours.",
        "We print, pack and send it by courier, or hand it over at the showroom.",
      ],
    },
    { h2: "What we need from you", body: `${FILE_EN} Standard print size A4, maximum A3.` },
    { h2: "Price and lead time", body: `The price and the date depend on the quantity, the number of colours and the item — we agree them when you order. Discounts on large runs. ${INVOICE_EN}` },
    VISIT,
  ],
  faqHeading: "Screen printing — FAQ",
  faq: [
    { q: "Screen printing or DTF?", a: "Screen printing puts one design on many items and gets cheaper per piece as the quantity grows. DTF prints from one item and handles photos and any colour." },
    { q: "Can you screen-print a photo?", a: "For photos and colour gradients we recommend DTF." },
    { q: "How long does it take?", a: "It depends on the quantity and the method; we agree the exact date when you order." },
    { q: "Do you issue an invoice?", a: "Yes, always. On request — a contract and a waybill too." },
    { q: "Do you deliver to the regions?", a: "Yes, by courier across Georgia." },
  ],
  cta: { h2: "Send us your order details", body: "Logo, item, quantity and sizes — we will reply with the method, price and date.", links: [...CONTACT_LINKS, CORPORATE] },
  serviceType: "Screen printing",
};

// ── /en/logo-embroidery ↔ /logos-kargva ─────────────────────────────────────

export const EN_EMBROIDERY: EnPageCopy = {
  slug: "logo-embroidery",
  path: "/en/logo-embroidery",
  kaPath: "/logos-kargva",
  seo: {
    title: "Logo Embroidery on Polos, Hoodies & Caps in Tbilisi | maika.ge",
    description: "Logo embroidery on polo shirts, hoodies and caps in Tbilisi for companies, hotels, restaurants, events and teams — for large quantities. Invoice and contract for companies.",
  },
  name: "Logo embroidery",
  h1: "Logo embroidery on clothes in Tbilisi",
  intro: "An embroidered logo gives clothing a premium, durable look. It works especially well on polo shirts, hoodies and caps. We embroider for large quantities — companies, hotels, cafés and restaurants, events and teams.",
  heroLinks: CONTACT_LINKS,
  sections: [
    {
      h2: "What we embroider",
      bullets: [
        { term: "Polo shirts", text: "a logo on the chest — for staff uniforms." },
        { term: "Hoodies and bombers", text: "on the chest or wherever the design calls for." },
        { term: "Caps", text: "a logo on the front." },
      ],
    },
    { h2: "When embroidery is the right choice", body: "When you want a durable, high-end look and the logo is simple and clear. Very fine detail, photos and colour gradients don't translate well into thread — for those we recommend DTF or screen printing. Because we embroider only large quantities, a small order with a colourful logo is printed with DTF." },
    {
      h2: "How we work",
      steps: [
        "Send us your logo and tell us the item, quantity and sizes.",
        "We agree the layout: logo position, size and thread colours.",
        "We embroider, pack and send it by courier, or hand it over at the showroom.",
      ],
    },
    { h2: "What we need from you", body: FILE_EN },
    { h2: "Who we embroider for", body: "Staff uniforms for offices, hotels, restaurants, salons and clinics; company gifts; polos and caps for sports clubs and schools. An embroidered logo is ideal for workwear that is washed often." },
    { h2: "Price, lead time and documents", body: `The price and the date depend on the quantity, the logo size and the item — we agree them when you order. Discounts on large quantities. ${INVOICE_EN}` },
    VISIT,
  ],
  faqHeading: "Logo embroidery — FAQ",
  faq: [
    { q: "Can you embroider just a few pieces?", a: "We embroider only large quantities. For a few pieces we print a colourful logo with DTF, even a single item." },
    { q: "What do you embroider on?", a: "Mainly polo shirts, hoodies and caps. Need something else? Ask us." },
    { q: "Can any logo be embroidered?", a: "Simple, clear logos embroider best. For photos, very fine detail and gradients DTF is better." },
    { q: "How long does it take?", a: "It depends on the quantity; we agree the exact date when you order." },
    { q: "Do you sign contracts and issue invoices?", a: "Invoices always; a contract and other documents on request." },
  ],
  cta: { h2: "Send us your order details", body: "Logo, item, quantity and sizes — we will reply with the price and the date.", links: [...CONTACT_LINKS, CORPORATE] },
  serviceType: "Logo embroidery",
};

// ── /en/team-kits ↔ /sportuli-formebi ───────────────────────────────────────

export const EN_TEAM_KITS: EnPageCopy = {
  slug: "team-kits",
  path: "/en/team-kits",
  kaPath: "/sportuli-formebi",
  seo: {
    title: "Football & Basketball Team Kits with Names and Numbers | maika.ge",
    description: "Custom football and basketball kits for teams in Tbilisi: jersey, shorts, team logo, player names and numbers. From 10–12 kits, adult and kids' sizes.",
  },
  name: "Team kits",
  h1: "Football and basketball team kits with names and numbers",
  intro: "We make custom kits for football and basketball teams — amateur, school, corporate and kids' teams. A kit is a jersey and shorts in your team's colours, with the team logo and each player's name and number. Adult sizes and kids' sizes for any age.",
  heroLinks: CONTACT_LINKS,
  images: [
    { src: "/products/sport/team-kit-black-green.webp", alt: "Football kits sewn at maika.ge — shirt and shorts with Georgian names and numbers on the back", width: 832, height: 1040 },
    { src: "/products/sport/team-kit-yellow.webp", alt: "Yellow team kit — shirt and shorts with the team logo", width: 832, height: 1109 },
  ],
  sections: [
    {
      h2: "What a kit includes",
      bullets: [
        { term: "Jersey and shorts", text: "in your team's colours, with your own design." },
        { term: "Team logo", text: "on the jersey, where the design places it. Colourful logos are printed with DTF." },
        { term: "Name and number", text: "for every player, printed with FLEX or DTF." },
      ],
    },
    {
      h2: "How we work",
      steps: [
        "Message us with your idea or a rough sketch — colours, logo, style. No sketch? We will help.",
        "We agree the design, the quantity and the sizes.",
        "You send the players' names, numbers and sizes.",
        "We sew and print. The date depends on the quantity — we agree it when you order.",
      ],
    },
    { h2: "Minimum order", body: "Team kits start from 10–12 kits, for adults and for kids of any age." },
    { h2: "Price and lead time", body: "The price and the date depend on the design and the number of kits — message us and we will tell you after seeing the sketch. Discounts on larger orders." },
    { h2: "What we can't do", body: KIT_LIMITS_EN },
    { h2: "Names and numbers on your existing kit", body: "Already have kits? Bring them — we print names and numbers with FLEX or DTF." },
    { h2: "Partners", body: PARTNERS_EN },
    VISIT,
  ],
  faqHeading: "Team kits — FAQ",
  faq: [
    { q: "What is the minimum order?", a: "10–12 kits. One kit is a jersey and shorts with the logo, name and number." },
    { q: "How much does a team kit cost?", a: "It depends on the design and the quantity — message us." },
    { q: "How long does it take?", a: "It depends on the quantity; we give you the exact date once the design and quantity are agreed." },
    { q: "Do you make kids' kits?", a: "Yes, for kids of any age and for adults." },
    { q: "Which kits can't you make?", a: "Striped and gradient kits, and copies of famous clubs' or national teams' kits." },
    { q: "Can you add names and numbers to my kit?", a: "Yes — bring it and we print them with FLEX or DTF." },
  ],
  cta: { h2: "Tell us about your team", body: "Share the idea, the quantity and the sizes — we will agree the design, price and date together.", links: CONTACT_LINKS },
  serviceType: "Sports team kits",
};

// ── /en/corporate-merch ↔ /korporatiuli-sachukrebi ──────────────────────────

export const EN_CORPORATE: EnPageCopy = {
  slug: "corporate-merch",
  path: "/en/corporate-merch",
  kaPath: "/korporatiuli-sachukrebi",
  seo: {
    title: "Branded Merch & Corporate Gifts with Your Logo in Tbilisi | maika.ge",
    description: `Branded T-shirts, polos, hoodies, caps, ${EN_MUG_ORDERABLE ? "mugs " : ""}and tote bags with your company logo in Tbilisi — DTF, screen printing and embroidery. Invoice, contract and waybill.`,
  },
  name: "Branded merch & corporate gifts",
  h1: "Branded merch and corporate gifts in Tbilisi",
  intro: "We make branded merch for employees, partners and clients — with your company logo, in one style. It works for New Year, company anniversaries, conferences, trainings and welcome kits for new hires. You send the logo; we do the layout, printing and packing.",
  heroLinks: CONTACT_LINKS,
  sections: [
    {
      h2: "What we brand",
      bullets: [
        { term: "T-shirts and polos", text: "logo on the front, back or both." },
        { term: "Hoodies and bombers", text: "printed or embroidered." },
        { term: "Caps", text: "printed or embroidered logo." },
        ...ifMug({ term: "Mugs", text: "your logo on an everyday office item." }),
        { term: "Tote bags", text: "for conferences, shops and events." },
        { term: "Phone cases", text: "an everyday item with your brand on it." },
        { term: "Vests and raincoats", text: "made to order for staff, volunteers and campaigns." },
      ],
    },
    {
      h2: "Corporate gifts we have made",
      body: "Every photo is from a real order: hoodies, polos, T-shirts, a cap and a tote bag with a company logo — in one style, on the chest, the back or both.",
      gallery: EN_CORPORATE_GIFTS_GALLERY,
    },
    {
      h2: "Branding methods",
      bullets: [
        { term: "DTF printing", text: "colourful logo or photo, any quantity." },
        { term: "Screen printing", text: "large runs — the more you order, the cheaper each piece." },
        { term: "Embroidery", text: "large quantities — a premium look on polos, hoodies and caps." },
      ],
    },
    {
      h2: "How we work",
      steps: [
        "Send your logo and tell us what you need: items, quantity, sizes, deadline.",
        "We agree the layout — where and how big the logo goes on each item.",
        "We produce, pack and deliver by courier, or you pick up at the showroom.",
      ],
    },
    { h2: "What we need from you", body: `${FILE_EN} Production starts once the layout is approved.` },
    { h2: "Documents and public procurement", body: `${INVOICE_EN} Documents can be signed electronically.` },
    { h2: "Price and lead time", body: "The price depends on the item, the branding method and the quantity, with discounts on large orders. The lead time depends on the method and the quantity — we agree both when you order." },
    { h2: "Partners", body: `${PARTNERS_EN} We produce branded merchandise for international and Georgian brands.`, links: [{ href: "/portfolio", label: "Our work" }] },
    VISIT,
  ],
  faqHeading: "Corporate orders — FAQ",
  faq: [
    { q: "What can we brand with our logo?", a: `T-shirts, polos, hoodies, bombers, caps, ${EN_MUG_ORDERABLE ? "mugs, " : ""}tote bags, phone cases, and made-to-order vests and raincoats.` },
    { q: "Do you issue an invoice and sign a contract?", a: "Invoices always; a contract, acceptance act, waybill and tax invoice on request." },
    { q: "Which branding method should we choose?", a: "DTF for colourful logos and smaller quantities, screen printing for large runs, embroidery for a premium look on large quantities." },
    { q: "How long does a corporate order take?", a: "It depends on the method and the quantity; we agree the exact date when you order." },
    { q: "We only have a low-quality logo — what now?", a: "Send what you have and we will help prepare the layout." },
  ],
  cta: { h2: "Tell us about your company", body: "Items, quantity and deadline — we will reply with options, price and date.", links: CONTACT_LINKS },
  serviceType: "Branded merchandise and corporate gifts",
};

// ── /en/georgian-alphabet-t-shirts ↔ /maisurebi-kartuli-tsartserebit ────────

export const EN_GEORGIAN: EnPageCopy = {
  slug: "georgian-alphabet-t-shirts",
  path: "/en/georgian-alphabet-t-shirts",
  kaPath: "/maisurebi-kartuli-tsartserebit",
  seo: {
    title: "Georgian Alphabet T-shirts & Souvenirs in Tbilisi | maika.ge",
    description: `T-shirts and hoodies with the Georgian alphabet, Georgian words and symbols — hundreds of ready designs or your own text, printed from one item in ${LEAD_TIME_EN}. Tbilisi showroom and delivery.`,
  },
  name: "Georgian alphabet T-shirts",
  h1: "Georgian alphabet T-shirts in Tbilisi",
  intro: `Georgian letters are beautiful on their own — and especially on a T-shirt. Pick one of hundreds of ready designs in our catalogue (Georgian inscriptions, the flag and symbols, humour, sport) or write your own text in Georgian. We print from a single item, ready in ${LEAD_TIME_EN}.`,
  heroLinks: [{ href: "/designs?category=georgian", label: "Georgian designs" }, DESIGNER],
  sections: [
    { h2: "Ready-made designs", body: "The catalogue is sorted by category: Georgian, patriotic, the Georgian table, funny, couples, sport, travel and more. Choose a design, then the item, colour and size.", links: [{ href: "/designs", label: "Open the catalogue" }] },
    { h2: "Your own Georgian text", body: "A name, a quote, a line of poetry, a team motto? Type it in the designer, or describe the idea and the AI creates the design for free. You see the result on screen." },
    { h2: "What it prints on", body: `T-shirts (including oversized and kids' models), hoodies${EN_MUG_ORDERABLE ? ", tote bags and mugs" : " and tote bags"}. Standard print size A4, maximum A3. One order can hold several different designs.` },
    { h2: "A souvenir from Georgia", body: "A T-shirt with Georgian letters is a great gift for friends abroad, guests and family — a piece of Georgia you wear every day. Matching designs work well for couples and friends." },
    { h2: "Colour tips", body: "Dark lettering stands out on white, grey or yellow T-shirts; light lettering on black, navy or red. Use the size chart on each model's page, or ask us." },
    { h2: "For events and groups", body: "Matching T-shirts with Georgian inscriptions look great at events, festivals and team outings. Discounts on large quantities; companies get an invoice." },
    { ...VISIT, body: `Ready in ${LEAD_TIME_EN}. ${DELIVERY_EN} Showroom hours: ${HOURS_EN}.` },
  ],
  faqHeading: "Georgian alphabet T-shirts — FAQ",
  faq: [
    { q: "Can I order one T-shirt with my own Georgian text?", a: "Yes — type the text in the designer and we print a single item." },
    { q: "Where can I buy a Georgian alphabet T-shirt in Tbilisi?", a: `Order online on maika.ge, or visit our showroom: ${SHOWROOM_EN}.` },
    { q: "How long does it take?", a: `${LEAD_TIME_EN}.` },
    { q: "Do you ship outside Tbilisi?", a: "Yes, by courier across Georgia." },
  ],
  cta: { h2: "Choose your design", body: "Browse the Georgian designs or write your own text.", links: [{ href: "/designs?category=georgian", label: "Georgian designs" }, DESIGNER] },
  serviceType: "Georgian text T-shirt printing",
};

// ── /en/mug-printing ↔ /chiqaze-bechdva ─────────────────────────────────────

export const EN_MUG: EnPageCopy = {
  slug: "mug-printing",
  path: "/en/mug-printing",
  kaPath: "/chiqaze-bechdva",
  seo: {
    title: "Custom Mug Printing with Your Photo in Tbilisi | maika.ge",
    description: `Mugs printed with your photo, text or logo — designed online, ready in ${LEAD_TIME_EN}. Gifts, family sets and branded office mugs. Delivery across Georgia.`,
  },
  name: "Mug printing",
  h1: "Custom mug printing with your photo",
  intro: `A mug with your photo, text or logo is one of the simplest and most personal gifts. Design it yourself online, see how it looks on screen, and it is ready in ${LEAD_TIME_EN}.`,
  heroLinks: [{ href: "/mug", label: "Design your mug" }],
  sections: [
    {
      h2: "What we print on mugs",
      bullets: [
        { term: "Photos", text: "family, friends, pets or a day to remember." },
        { term: "Text", text: "a name, a greeting, a quote or a joke — in Georgian or any language." },
        { term: "Logos", text: "your company's, café's or team's logo." },
      ],
    },
    {
      h2: "How to order online",
      steps: [
        "Open the mug designer and upload a photo or logo, or type text. Have an idea? The AI designs it for free.",
        "Place the design — you see how it looks on screen.",
        "Pay online, or order in person at the showroom.",
      ],
      links: [{ href: "/mug", label: "Mug designer" }],
    },
    { h2: "Preparing your photo", body: "Upload a high-resolution photo straight from your phone camera, not a compressed copy from social media. A mug is round, so keep the face or the main detail in the centre. For logos, a transparent PNG is best. We print on white mugs, where colours look clean." },
    { h2: "Gift ideas", body: "Birthdays, New Year, Mother's Day, Valentine's Day or a thank-you for a teacher. A single mug or a set — each with a different photo or name — for the whole family." },
    { h2: "Mugs with your company logo", body: "Branded mugs for the office, clients or events. Discounts on large quantities.", links: [CORPORATE] },
    { ...VISIT, body: `Ready in ${LEAD_TIME_EN}. ${DELIVERY_EN} Showroom hours: ${HOURS_EN}.` },
  ],
  faqHeading: "Mug printing — FAQ",
  faq: [
    { q: "Can I order a single mug?", a: "Yes, one mug or several, each with its own design." },
    { q: "How long does it take?", a: `${LEAD_TIME_EN}.` },
    { q: "What photo works best?", a: "A sharp, high-resolution photo with the main detail in the centre." },
    { q: "Do you make mugs with a company logo?", a: "Yes, with discounts on large quantities." },
  ],
  cta: { h2: "Create your mug", body: "Upload a photo and see it on the mug in seconds.", links: [{ href: "/mug", label: "Design your mug" }] },
  serviceType: "Mug printing",
};

// ── /en/phone-cases ↔ /telefonis-qeisebi ────────────────────────────────────

export const EN_PHONE: EnPageCopy = {
  slug: "phone-cases",
  path: "/en/phone-cases",
  kaPath: "/telefonis-qeisebi",
  seo: {
    title: "Custom Phone Cases with Your Photo in Tbilisi | maika.ge",
    description: `Custom phone cases with your photo, text or design for iPhone, Xiaomi and Samsung — designed online, ready in ${LEAD_TIME_EN}. Delivery across Georgia.`,
  },
  name: "Custom phone cases",
  h1: "Custom phone cases with your photo",
  intro: `A phone case with your photo, text or design — something you hold every day and nobody else has. Design it online: upload a photo, type text or describe an idea for the AI. You see the result on screen, and it is ready in ${LEAD_TIME_EN}.`,
  heroLinks: [{ href: "/phone-case", label: "Design your case" }],
  sections: [
    { h2: "Which phones", body: "Mainly iPhone, Xiaomi and Samsung models. Not sure we have your model? Message us before ordering." },
    {
      h2: "What we print",
      bullets: [
        { term: "Photos", text: "family, friends, pets or a trip to remember." },
        { term: "Text", text: "a name, initials, a quote — in Georgian or any language." },
        { term: "Designs", text: "your drawing, a logo or an AI-made design." },
      ],
    },
    { h2: "Preparing your photo", body: "A case is narrow and tall, so a vertical photo fits best. Keep the main detail near the centre so it doesn't fall under the camera. Upload a high-resolution photo straight from the camera." },
    { h2: "Cases with your company logo", body: "Branded phone cases for clients, partners or staff. Discounts on large quantities; companies get an invoice.", links: [CORPORATE] },
    { ...VISIT, body: `Ready in ${LEAD_TIME_EN}. ${DELIVERY_EN} Showroom hours: ${HOURS_EN}.` },
  ],
  faqHeading: "Custom phone cases — FAQ",
  faq: [
    { q: "Which phone models do you have?", a: "Mainly iPhone, Xiaomi and Samsung. Ask us about your model before ordering." },
    { q: "How long does it take?", a: `${LEAD_TIME_EN}.` },
    { q: "Can I put my own photo on it?", a: "Yes — a vertical, high-resolution photo works best." },
  ],
  cta: { h2: "Create your case", body: "Upload a photo and see it on the case right away.", links: [{ href: "/phone-case", label: "Design your case" }, ...CONTACT_LINKS.slice(1, 2)] },
  serviceType: "Custom phone case printing",
};

// ── /en/tote-bags ↔ /natsris-chantebi ───────────────────────────────────────

export const EN_TOTE: EnPageCopy = {
  slug: "tote-bags",
  path: "/en/tote-bags",
  kaPath: "/natsris-chantebi",
  seo: {
    title: "Custom Tote Bags with Your Design or Logo in Tbilisi | maika.ge",
    description: `Cloth tote bags printed with your design, photo or company logo — one bag online in ${LEAD_TIME_EN}, or large runs for events and companies. Delivery across Georgia.`,
  },
  name: "Custom tote bags",
  h1: "Custom tote bags with your design or logo",
  intro: "A tote bag goes everywhere — shopping, work, university, travel. With your design, photo or text it becomes a personal accessory; with your company logo, an ad that walks around the city. Order one bag online, or a large run for an event or a company.",
  heroLinks: [{ href: "/tote-bag", label: "Design your bag" }, CORPORATE],
  sections: [
    { h2: "A tote bag with your design", body: "Upload a photo or drawing, type text, or pick a ready design from the catalogue — Georgian inscriptions, humour, travel and more. Have an idea? The AI designs it for free." },
    {
      h2: "Tote bags with a logo",
      bullets: [
        { term: "Conferences and trainings", text: "a participant kit — a bag with the event logo." },
        { term: "Shops and cafés", text: "a reusable bag with your brand instead of a plastic one." },
        { term: "Festivals and exhibitions", text: "matching bags for guests and staff." },
      ],
    },
    {
      h2: "Branding methods",
      bullets: [
        { term: "DTF printing", text: "colourful logo, photo or detailed design, from one bag." },
        { term: "Screen printing", text: "large runs — the more you order, the cheaper each bag." },
      ],
    },
    { h2: "What we need from you", body: FILE_EN },
    { ...VISIT, body: `A bag ordered online is ready in ${LEAD_TIME_EN}; for large corporate orders the date depends on the quantity. ${DELIVERY_EN} Showroom hours: ${HOURS_EN}.` },
  ],
  faqHeading: "Custom tote bags — FAQ",
  faq: [
    { q: "Can I order a single tote bag?", a: "Yes, online — printed with DTF." },
    { q: "Do you make tote bags with a company logo in bulk?", a: "Yes — DTF or screen printing, with discounts on large quantities and an invoice for companies." },
    { q: "How long does it take?", a: `${LEAD_TIME_EN} for online orders; large runs are agreed by quantity.` },
  ],
  cta: { h2: "Create your tote bag", body: "Design it online, or send us your logo for a bulk order.", links: [{ href: "/tote-bag", label: "Design your bag" }, ...CONTACT_LINKS] },
  serviceType: "Tote bag printing",
};

// ── /en/restaurant-cafe-uniforms ↔ /restornis-da-kafes-forma ────────────────

export const EN_RESTAURANT: EnPageCopy = {
  slug: "restaurant-cafe-uniforms",
  path: "/en/restaurant-cafe-uniforms",
  kaPath: "/restornis-da-kafes-forma",
  seo: {
    title: "Restaurant & Café Uniforms with Your Logo in Tbilisi | maika.ge",
    description: `Staff uniforms with your logo for restaurants, cafés, bars and bakeries in Tbilisi: T-shirts, polos, aprons, caps — plus branded ${EN_MUG_ORDERABLE ? "mugs and tote bags" : "tote bags"}. Invoice for companies.`,
  },
  name: "Restaurant & café uniforms",
  h1: "Restaurant and café uniforms with your logo",
  intro: `Matching uniforms with your logo give a restaurant, café, bar or bakery a tidy, memorable look. We make T-shirts, polos, aprons and caps with your logo for your staff, and branded ${EN_MUG_ORDERABLE ? "mugs and tote bags" : "tote bags"} for your guests. We have been sewing and printing in Tbilisi for 15 years.`,
  heroLinks: [CORPORATE, ...CONTACT_LINKS],
  images: [
    { src: "/products/apron/apron-white-front.webp", alt: "White apron ready for a café or restaurant logo", width: 721, height: 1005 },
    { src: "/services/tote-pasticceria.webp", alt: "Tote bag with the Pasticceria logo — a corporate order made by maika.ge", width: 900, height: 1200 },
  ],
  sections: [
    {
      h2: "What we brand for cafés and restaurants",
      bullets: [
        { term: "T-shirts and polos", text: "everyday uniforms for waiters, baristas and cooks. Our polos are 100% cotton." },
        { term: "Aprons", text: "white or black, with your logo — for the kitchen and the floor." },
        { term: "Caps", text: "logo on the front — for the kitchen and delivery team." },
        { term: "Hoodies", text: "for the cold season and staff working outside." },
        ...ifMug({ term: "Mugs", text: "with your café's logo — for the floor or as a gift for guests." }),
        { term: "Tote bags", text: "for takeaway and your shop, instead of plastic bags." },
      ],
    },
    {
      h2: "Choosing the branding method",
      bullets: [
        { term: "DTF printing", text: "a colourful logo in any quantity — for a new café or a small team." },
        { term: "Screen printing", text: "large runs — the more you order, the cheaper each piece." },
        { term: "Embroidery", text: "large quantities — an embroidered logo on polos and caps looks premium and lasts." },
      ],
      note: "Restaurant and café uniforms are washed often, so we choose the method together, by the item, the logo and the quantity.",
      links: [
        { href: "/en/dtf-printing", label: "DTF printing" },
        { href: "/en/screen-printing", label: "Screen printing" },
        { href: "/en/logo-embroidery", label: "Logo embroidery" },
      ],
    },
    {
      h2: "How we work",
      steps: [
        "Tell us what you need: which items, for how many people, which sizes and by when.",
        "Send your logo — we choose the method and agree the layout: position, size and colours.",
        "We produce, pack and deliver by courier, or hand it over at the showroom.",
      ],
    },
    { h2: "Your logo file", body: `${FILE_EN} Production starts once the layout is approved.` },
    { h2: "Care", body: "Wash printed uniforms at 30°C at most, turned inside out — the logo and colours keep their look much longer." },
    { h2: "Price, lead time and documents", body: `The price depends on the item, the method and the quantity, with discounts on larger orders. The lead time depends on the method and the quantity — we agree it when you order. ${INVOICE_EN}`, links: [CORPORATE] },
    { h2: "A single apron or T-shirt online", body: `Need just one or a few? Design it yourself online: upload your logo, choose the colour and size. Such orders are ready in ${LEAD_TIME_EN}.`, links: [{ href: "/apron", label: "Design an apron" }, DESIGNER] },
    VISIT,
  ],
  faqHeading: "Restaurant & café uniforms — FAQ",
  faq: [
    { q: "What do you make for cafés and restaurants?", a: `T-shirts, polos, aprons, caps and hoodies for staff, plus ${EN_MUG_ORDERABLE ? "mugs and tote bags" : "tote bags"} with your logo for guests.` },
    { q: "Do you print logos on aprons?", a: "Yes — on white or black aprons. Order one or a few online, or message us for larger quantities." },
    { q: "Can the logo be embroidered?", a: "Yes, for large quantities — especially on polos and caps. For small quantities we print a colourful logo with DTF." },
    { q: "How long does it take?", a: "It depends on the method and the quantity; we agree the exact date when you order." },
    { q: "Do you issue an invoice?", a: "Yes, always. On request — a contract and a waybill too." },
  ],
  cta: { h2: "Tell us what you need", body: "Send your logo and tell us which items your team needs — we will reply with options, price and date.", links: [CORPORATE, ...CONTACT_LINKS] },
  serviceType: "Restaurant and café uniform branding",
};

// ── /en/event-t-shirts ↔ /ghonisdziebis-maisurebi ───────────────────────────

export const EN_EVENTS: EnPageCopy = {
  slug: "event-t-shirts",
  path: "/en/event-t-shirts",
  kaPath: "/ghonisdziebis-maisurebi",
  seo: {
    title: "Event T-shirts & Merch with Your Logo in Tbilisi | maika.ge",
    description: "T-shirts, tote bags, caps and vests with your logo for conferences, festivals, marathons and team building in Tbilisi. DTF or screen printing, invoice for companies.",
  },
  name: "Event T-shirts & merch",
  h1: "Event T-shirts and merch with your logo",
  intro: "A conference, a festival, a marathon, team building or a company anniversary — matching T-shirts with a logo bring a team together and make the event memorable for guests. We make T-shirts, hoodies, caps, tote bags and vests with your event's design — for organisers, volunteers and participants.",
  heroLinks: [CORPORATE, ...CONTACT_LINKS],
  images: [
    { src: "/services/tote-epam.webp", alt: "Tote bag with the EPAM logo — an event kit made by maika.ge", width: 900, height: 1200 },
    { src: "/services/vests-elf.webp", alt: "Vests with the elf logo for event staff, made by maika.ge", width: 1000, height: 1000 },
  ],
  sections: [
    {
      h2: "What we make for events",
      bullets: [
        { term: "T-shirts", text: "for participants, the team or speakers — one design, or with names." },
        { term: "Hoodies", text: "for outdoor events and the cold season." },
        { term: "Caps", text: "for marathons, festivals and outdoor activities." },
        { term: "Tote bags", text: "a participant kit — a bag with the event logo." },
        { term: "Vests", text: "made to order for organisers and volunteers, so guests can spot them easily." },
        ...ifMug({ term: "Mugs", text: "a gift for speakers and partners." }),
      ],
      links: [
        { href: "/en/tote-bags", label: "Tote bags" },
        { href: "/en/corporate-merch", label: "Branded merch" },
      ],
    },
    {
      h2: "Choosing the method",
      bullets: [
        { term: "Screen printing", text: "many participants, one design — the more you order, the cheaper each piece." },
        { term: "DTF printing", text: "a colourful, detailed design, or a name on every T-shirt." },
        { term: "Embroidery", text: "large quantities — on caps and hoodies meant to be used for a long time." },
      ],
      links: [
        { href: "/en/screen-printing", label: "Screen printing" },
        { href: "/en/dtf-printing", label: "DTF printing" },
      ],
    },
    { h2: "Plan ahead", body: "An event date doesn't move, so message us as early as you can. The lead time depends on the method and the quantity — share the date, the items and the quantity, and we will tell you what can be ready and when." },
    {
      h2: "How we work",
      steps: [
        "Send us the event date, the items, the quantity and the sizes.",
        "Send the logo or design — we agree the layout: position, size and colours.",
        "We produce, pack and deliver by courier, or hand it over at the showroom.",
      ],
    },
    { h2: "Sizes and the design file", body: `Collect participants' sizes in advance, so nothing is left over or missing. ${FILE_EN}` },
    { h2: "Price and documents", body: `The price depends on the item, the method and the quantity, with discounts on larger orders. ${INVOICE_EN}`, links: [CORPORATE] },
    { h2: "Small groups — online", body: `For friends, family or a small team, design it yourself online — even a single piece. Such orders are ready in ${LEAD_TIME_EN}.`, links: [DESIGNER] },
    VISIT,
  ],
  faqHeading: "Event T-shirts — FAQ",
  faq: [
    { q: "How early should we order?", a: "As early as possible — the lead time depends on the method and the quantity. Tell us the date and we will tell you what can be ready." },
    { q: "Can every T-shirt have a different name?", a: "Yes — names are printed with DTF or FLEX." },
    { q: "Do you put together participant kits?", a: EN_MUG_ORDERABLE ? "Yes — a T-shirt, tote bag, cap or mug in one design." : "Yes — a T-shirt, tote bag and cap in one design." },
    { q: "Do you issue an invoice?", a: "Yes, always. On request — a contract and a waybill too." },
    { q: "Do you deliver outside Tbilisi?", a: "Yes, by courier across Georgia." },
  ],
  cta: { h2: "Tell us about your event", body: "The date, the items and the quantity — we will reply with options, price and date.", links: [CORPORATE, ...CONTACT_LINKS] },
  serviceType: "Event T-shirts and merchandise",
};

// ── /en/photo-t-shirt-printing ↔ /maisurze-potos-dabechdva ──────────────────

export const EN_PHOTO: EnPageCopy = {
  slug: "photo-t-shirt-printing",
  path: "/en/photo-t-shirt-printing",
  kaPath: "/maisurze-potos-dabechdva",
  seo: {
    title: "Photo T-shirt Printing in Tbilisi — From 1 Item | maika.ge",
    description: `Print your own photo on a ${EN_MUG_ORDERABLE ? "T-shirt, hoodie, mug" : "T-shirt, hoodie"} or phone case in Tbilisi: upload it, see it on screen and order even a single piece. Ready in ${LEAD_TIME_EN}.`,
  },
  name: "Photo T-shirt printing",
  h1: "Photo T-shirt printing in Tbilisi",
  intro: `A T-shirt with your own photo — for a birthday, New Year, a couple, friends or just for yourself. On maika.ge you can print a photo on a single piece: upload it, see on screen how it looks, and your order is ready in ${LEAD_TIME_EN}. We have been sewing and printing in Tbilisi for 15 years.`,
  heroLinks: [DESIGNER, CONTACT_LINKS[0]],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "White T-shirt ready for printing your photo — maika.ge", width: 646, height: 948 },
    EN_MUG_ORDERABLE
      ? { src: "/products/mug/mug-white-front.webp", alt: "White mug ready for your photo — a photo gift", width: 868, height: 796 }
      : { src: "/showroom/hoodie-white-front.webp", alt: "White hoodie ready for your photo — a photo gift", width: 808, height: 950 },
  ],
  sections: [
    {
      h2: "How we print photos",
      body: "On T-shirts, hoodies and tote bags we print photos with DTF: there is no limit on colours, so a photo's colours, shadows and fine detail come out well. Colours are bright and survive washing.",
      links: [{ href: "/en/dtf-printing", label: "DTF printing" }],
    },
    {
      h2: "What you can print a photo on",
      bullets: [
        { term: "T-shirt", text: "classic, oversized or kids' — colours look cleanest on a white T-shirt." },
        { term: "Hoodie", text: "the photo on the front or the back." },
        ...ifMug({ term: "Mug", text: "the most popular photo gift." }),
        { term: "Phone case", text: "mainly iPhone, Xiaomi and Samsung models." },
        { term: "Tote bag", text: "an everyday bag with your photo." },
      ],
      links: [
        ...ifMug({ href: "/en/mug-printing", label: "Mug printing" }),
        { href: "/en/phone-cases", label: "Phone cases" },
        { href: "/en/tote-bags", label: "Tote bags" },
      ],
    },
    {
      h2: "How to order",
      steps: [
        "Choose the item and upload your photo — you can add text too.",
        "Pick the colour and size and see how it looks on screen.",
        "Pay online, or come to the showroom and order in person.",
      ],
      links: [DESIGNER, { href: "/en/t-shirt-printing-single-piece", label: "Single-piece T-shirt printing" }],
    },
    {
      h2: "Which photo works best",
      bullets: [
        { term: "High resolution", text: "upload straight from your phone camera. Screenshots and images saved from social media often print blurry." },
        { term: "Good light", text: "a bright, sharp photo always prints better than a dark one." },
        { term: "Main detail in the centre", text: `especially on ${EN_MUG_ORDERABLE ? "mugs and " : ""}phone cases, where the edges show less.` },
      ],
      note: "Only have a low-quality photo? Message us and we will tell you how it will print.",
    },
    { h2: "Size and lead time", body: `Standard print size A4, maximum A3 — on the front, the back or both. Ready in ${LEAD_TIME_EN}; need it for a specific day? Message us and we will help.` },
    {
      h2: "Photo gift ideas",
      bullets: [
        { term: "Birthday", text: `a T-shirt or ${EN_MUG_ORDERABLE ? "mug" : "hoodie"} with a shared photo and a caption.` },
        { term: "New Year", text: EN_MUG_ORDERABLE ? "family photos on T-shirts, or a set of mugs — each with a different photo." : "family photos on T-shirts — each with a different photo." },
        { term: "Couples", text: "two T-shirts with each other's photo, or two halves of one photo." },
        { term: "Friends", text: "matching T-shirts for a trip, a party or graduation." },
      ],
    },
    { h2: "Care", body: "Wash printed items at 30°C at most, turned inside out — the photo keeps its colours much longer." },
    { h2: "Printing on your own garment", body: BROUGHT_ITEM_EN },
    VISIT,
  ],
  faqHeading: "Photo printing — FAQ",
  faq: [
    { q: "Can I order just one T-shirt with a photo?", a: "Yes — we print a photo on a single piece too." },
    { q: "Will the photo look good?", a: "DTF keeps a photo's colours and detail. The better the file, the cleaner the print." },
    { q: "How long does it take?", a: `${LEAD_TIME_EN}. Need it for a specific day? Message us.` },
    { q: "Can I add text to the photo?", a: "Yes — add it while you put the design together." },
    { q: "Does a photo print on a coloured T-shirt?", a: "Yes, though a photo's colours look most natural on a white T-shirt." },
  ],
  cta: { h2: "Upload your photo", body: "It takes a few minutes — you see on screen how it will look.", links: [DESIGNER, ...CONTACT_LINKS] },
  serviceType: "Photo printing on T-shirts",
};

// ── /en/ai-t-shirt-design ↔ /ai-dizaini ─────────────────────────────────────

export const EN_AI_DESIGN: EnPageCopy = {
  slug: "ai-t-shirt-design",
  path: "/en/ai-t-shirt-design",
  kaPath: "/ai-dizaini",
  seo: {
    title: "AI T-shirt Design — Create Free, Print in Tbilisi | maika.ge",
    description: `Design a T-shirt with AI for free: describe an idea or upload a photo, see it on the T-shirt and print even a single piece in Tbilisi. Ready in ${LEAD_TIME_EN}.`,
  },
  name: "AI T-shirt design",
  h1: "AI T-shirt design in Tbilisi",
  intro: `On maika.ge an AI designer creates your design for free, right on the site. Describe what you want or upload a photo, and the AI makes the picture. Then put it on a ${EN_MUG_ORDERABLE ? "T-shirt, hoodie, mug" : "T-shirt, hoodie"} or phone case in one click, see on screen how it looks, and order even a single piece. Orders are ready in ${LEAD_TIME_EN}. We have been sewing and printing in Tbilisi for 15 years.`,
  heroLinks: [DESIGNER, CONTACT_LINKS[0]],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "White T-shirt ready for your AI design — maika.ge", width: 646, height: 948 },
  ],
  sections: [
    {
      h2: "How AI design works",
      steps: [
        "Open the designer and describe your idea in the AI field, in English or Georgian. For example: \"a cat astronaut, the moon and stars\".",
        "Optionally pick a style and a background: with a transparent background only the image prints, with a background the whole picture does.",
        "The AI creates the design. Don't like it? Create it again or change the idea.",
        "Put it on the T-shirt, pick the colour and size, and see the result on screen.",
        "Pay online, or come to the showroom and order in person.",
      ],
      links: [DESIGNER],
    },
    {
      h2: "Styles",
      body: "You can give the AI a style: realistic, animated, illustration, oil art, anime, comics, line art, graphic or 3D cartoon. The same idea looks completely different in each style, so try a few.",
    },
    {
      h2: "Your photo, reworked by AI",
      body: "Upload a photo and the AI turns it into a 3D cartoon character, anime, watercolour, oil painting, pop art, pencil sketch or comic, or removes the background. You can also type your own instruction, such as \"add a hat\". It turns an ordinary photo into a one-of-a-kind gift.",
      links: [{ href: "/en/photo-t-shirt-printing", label: "Photo T-shirt printing" }],
    },
    {
      h2: "Ideas",
      bullets: [
        { term: "Pets", text: "your dog or cat as a cartoon hero." },
        { term: "Gifts", text: "a loved one's photo as a 3D cartoon for a birthday or New Year." },
        { term: "Friends", text: "designs made in one style for matching T-shirts." },
        { term: "Teams", text: "your own emblem or illustration that nobody else has." },
      ],
    },
    { h2: "Text on the design", body: "Want text in the AI design? Put it in quotes in your description. For exact Georgian lettering, add the text separately in the designer so the letters print exactly right." },
    {
      h2: "How it is printed",
      body: "On T-shirts, hoodies and tote bags we print AI designs with DTF: there is no limit on colours, so colourful illustrations and fine detail come out well. Standard print size A4, maximum A3.",
      links: [{ href: "/en/dtf-printing", label: "DTF printing" }],
    },
    VISIT,
  ],
  faqHeading: "AI design — FAQ",
  faq: [
    { q: "Is AI design free?", a: "Yes, creating the design is free — you only pay for the item you order." },
    { q: "Will the maika.ge mark be printed?", a: "No. The on-screen preview carries a maika.ge mark; the T-shirt is printed with the clean design." },
    { q: "Can I order just one T-shirt?", a: "Yes — we print an AI design on a single piece too." },
    { q: "How long does it take?", a: `${LEAD_TIME_EN}. Need it for a specific day? Message us.` },
  ],
  cta: { h2: "Create a design with AI", body: "Describe an idea or upload a photo — you see on screen how it looks on the T-shirt.", links: [DESIGNER, ...CONTACT_LINKS] },
  serviceType: "AI T-shirt design and printing",
};

// ── /en/name-and-number-printing ↔ /gvari-da-nomeri ─────────────────────────

export const EN_NAME_NUMBER: EnPageCopy = {
  slug: "name-and-number-printing",
  path: "/en/name-and-number-printing",
  kaPath: "/gvari-da-nomeri",
  seo: {
    title: "Name & Number Printing on Jerseys in Tbilisi | maika.ge",
    description: "Bring your football or basketball jersey and we print a name and number on the back in 30–40 minutes on average. Georgian or Latin letters. Dinamo Arena, Gate 10, Tbilisi.",
  },
  name: "Name and number printing",
  h1: "Name and number printing on jerseys in Tbilisi",
  intro: "Have a fan jersey or your team's kit and want a name and number on the back? Bring it to our showroom and we print it in 30–40 minutes on average, so you can wait on the spot. Georgian or Latin letters, on a single jersey or a whole team's kits. We have been sewing and printing in Tbilisi for 15 years.",
  heroLinks: [CONTACT_LINKS[0], { href: "/contact", label: "Map and directions" }],
  images: [
    { src: "/products/sport/team-kit-black-green.webp", alt: "Jerseys with Georgian names and numbers on the back — maika.ge", width: 832, height: 1040 },
  ],
  sections: [
    {
      h2: "How it works",
      steps: [
        "Bring the jersey to the showroom — Dinamo Arena, Gate 10.",
        "Tell us the name and number; we agree the size and placement on the back together.",
        "We print it in 30–40 minutes on average. Many jerseys? We agree the timing on the spot.",
      ],
    },
    {
      h2: "Which jerseys",
      bullets: [
        { term: "Fan jerseys", text: "your favourite club or national-team jersey that you already own — with your name or a player's." },
        { term: "Team kits", text: "amateur, school or company teams — a different name and number on each." },
        { term: "Training jerseys", text: "football, basketball or other sports, adult and kids' sizes." },
      ],
    },
    { h2: "How we print", body: "Names and numbers are printed with heat-transfer vinyl (FLEX), made for letters and digits: one solid colour, sharp and readable from a distance. A colour logo goes on with DTF." },
    { h2: "Your own jersey", body: "Sports fabrics differ, so we check the jersey before printing. We cannot take responsibility for damage to the fabric of a brought item. Wash at 30°C at most, inside out." },
    {
      h2: "Need team kits?",
      body: "We sew football and basketball kits for teams: shirt and shorts in your colours, with the logo, names and numbers, in any size. We never sew or sell famous clubs' or national teams' kits.",
      links: [{ href: "/en/team-kits", label: "Team kits" }],
    },
    VISIT,
  ],
  faqHeading: "Name and number printing — FAQ",
  faq: [
    { q: "How long does it take?", a: "30–40 minutes on average — you can wait at the showroom." },
    { q: "Will you print on my club's jersey?", a: "Yes, if you bring it. We do not sell or sew club or national-team kits ourselves." },
    { q: "Georgian letters?", a: "Yes — Georgian or Latin, as you prefer." },
    { q: "Do I need to book?", a: "Not for one jersey — just come during opening hours. For a team's jerseys, message us first." },
  ],
  cta: { h2: "Bring your jersey", body: "Dinamo Arena, Gate 10 — name and number in 30–40 minutes on average.", links: [...CONTACT_LINKS, { href: "/contact", label: "Map and directions" }] },
  serviceType: "Name and number printing on sports jerseys",
};

// ── /en/new-year-photo-gift ↔ /saakhaltslo-sachukari-fototi ────────────────
// Same facts and rules as the Georgian page: no order deadline, no promotion,
// no product price (a link to the price list), courier prices from
// FAQ_DELIVERY_PRICES, the product list from the constructor's own filter
// (a paused product — Mug — drops out and returns on its own).

const enHasBrand = (product: ProductType, re: RegExp): boolean => (SUB_PRODUCTS[product] ?? []).some((b) => re.test(b));

/** "a, b and c" */
function joinEn(items: readonly string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : (items[0] ?? "");
}

/** Gift line per product (lower-case name for sentences), in the page's order. */
const EN_NY_GIFT_ITEMS: readonly [ProductType, string, ServiceBullet, ServiceLink][] = [
  [
    "T-Shirt",
    "T-shirts",
    { term: "T-shirt", text: `a family photo, your pet or a line of text — on the front, the back or both${enHasBrand("T-Shirt", /KIDS/) ? ", in kids' sizes too" : ""}.` },
    { href: "/t-shirt", label: "T-shirts" },
  ],
  [
    "Hoodie",
    "hoodies",
    { term: "Hoodie", text: `a warm winter gift${enHasBrand("Hoodie", /Zipper/) ? ", pullover or zip-up" : ""}${enHasBrand("Hoodie", /KIDS/) ? ", in kids' sizes too" : ""}.` },
    { href: "/hoodie", label: "Hoodies" },
  ],
  [
    "Phone Case",
    "phone cases",
    { term: "Phone case", text: "a photo they carry every day — mainly iPhone, Xiaomi and Samsung models." },
    { href: "/phone-case", label: "Phone cases" },
  ],
  [
    "Tote Bag",
    "tote bags",
    { term: "Tote bag", text: "an everyday bag with a photo or a favourite phrase." },
    { href: "/tote-bag", label: "Tote bags" },
  ],
  [
    "Mug",
    "mugs",
    { term: "Mug", text: "with a photo or text — a gift they use every morning." },
    { href: "/mug", label: "Mugs" },
  ],
  [
    "Cap",
    "caps",
    { term: "Cap", text: "a short line of text or a small image on the front." },
    { href: "/cap", label: "Caps" },
  ],
  [
    "Apron",
    "aprons",
    { term: "Apron", text: "for whoever cooks the New Year feast — with their name or a funny line." },
    { href: "/apron", label: "Aprons" },
  ],
];
const enNyGiftItems = EN_NY_GIFT_ITEMS.filter(([t]) => EN_ORDERABLE.includes(t));
const EN_NY_TWO_SIDED = joinEn(enNyGiftItems.filter(([t]) => !FRONT_ONLY_PRODUCTS.has(t)).map(([, n]) => n));
const EN_NY_ONE_SIDED = joinEn(enNyGiftItems.filter(([t]) => FRONT_ONLY_PRODUCTS.has(t)).map(([, n]) => n));
const EN_NY_PACKAGING =
  "Every finished order — T-shirt, hoodie, phone case or bag — comes in our matte black paper New Year bag with snowflakes, white handles and the white maika.ge logo.";

export const EN_NY_GIFT: EnPageCopy = {
  slug: "new-year-photo-gift",
  path: "/en/new-year-photo-gift",
  kaPath: "/saakhaltslo-sachukari-fototi",
  seo: {
    title: "New Year Gift with Your Own Photo in Tbilisi | maika.ge",
    description: `A T-shirt, hoodie, phone case or tote bag with your photo, text or an AI-made design — even a single piece. Ready in ${LEAD_TIME_EN}, delivered across Georgia.`,
  },
  name: "New Year photo gift",
  h1: "New Year gift with your own photo — T-shirt, hoodie, phone case",
  intro: `The most personal New Year gift is one you make yourself: a T-shirt with a family photo, a hoodie with your pet's portrait, or a phone case with a phrase only the two of you understand. On maika.ge you order it online in a few minutes — even a single piece. Orders are ready in ${LEAD_TIME_EN}, and we deliver by courier across Georgia. We have been sewing and printing in Tbilisi for 15 years.`,
  heroLinks: [DESIGNER, { href: "/en/ai-t-shirt-design", label: "AI design" }],
  images: [
    { src: "/services/phone-case-line-art.webp", alt: "Phone case with a line drawing, printed at maika.ge — a New Year gift idea", width: 900, height: 1200 },
    { src: "/services/tote-red.webp", alt: "Red tote bag with a Georgian inscription, printed at maika.ge — a gift with your own text", width: 900, height: 1200 },
  ],
  sections: [
    {
      h2: "What you can gift with your photo",
      body: "We print a photo, text or a design made with AI on these items — every one of them can be ordered online right now:",
      bullets: enNyGiftItems.map(([, , b]) => b),
      links: enNyGiftItems.map(([, , , l]) => l),
    },
    {
      h2: "New Year gift ideas",
      bullets: [
        { term: "Family photo", text: "matching T-shirts or hoodies for the New Year photo — everyone in their own size, big and small." },
        { term: "Your pet", text: "your dog or cat on a T-shirt, hoodie or phone case — or a cartoon-style portrait made with AI." },
        { term: "For a couple", text: "two T-shirts with each other's photo, a shared date, or two halves of one photo." },
        { term: "Inside jokes", text: "a phrase only your friends get — the funniest gift of the evening." },
        { term: "Georgian inscriptions", text: "a name, a line of poetry or a favourite Georgian word — especially for someone living abroad." },
        { term: "Secret Santa at the office", text: "a single piece is fine, so even a small gift for a colleague can be personal." },
        { term: "For kids", text: "a child's own drawing on their T-shirt or hoodie — or a favourite character drawn by AI." },
      ],
      links: [
        { href: "/en/georgian-alphabet-t-shirts", label: "Georgian alphabet T-shirts" },
        { href: "/designs", label: "Browse the design catalogue" },
      ],
    },
    {
      h2: "How to order online in a few minutes",
      steps: [
        "Choose the item, colour and size.",
        "Upload a photo, type your text, or describe an idea and let the AI create a design for free.",
        "Place the photo on the item — you see exactly how it will look.",
        "Order and pay online, or come to the showroom and order in person.",
      ],
      links: [DESIGNER, { href: "/en/photo-t-shirt-printing", label: "Photo T-shirt printing" }, { href: "/en/ai-t-shirt-design", label: "AI T-shirt design" }],
    },
    {
      h2: "Which photo works best",
      bullets: [
        { term: "High resolution", text: "upload the original from your phone's gallery. Screenshots and images saved from social media often print blurry." },
        { term: "Good light", text: "a bright, sharp photo always prints better than a dark or blurred one." },
        { term: "Background removal", text: "remove a photo's background with AI right in the designer — only the person or the pet stays on the item." },
      ],
      note: "Only have a low-quality photo? Message us and we will tell you how it will print.",
    },
    {
      h2: "Price",
      body: "The price depends on the item and the model and is listed on our printing page; the designer shows the exact total instantly.",
      links: [{ href: "/en/t-shirt-printing#prices", label: "Prices by item" }],
    },
    { h2: "Lead time, packaging and delivery", body: `Orders are ready in ${LEAD_TIME_EN}. ${EN_NY_PACKAGING} ${COURIER_EN}` },
    {
      h2: "Showroom at Dinamo Arena",
      body: `You can see the items, order and pick up your order at our showroom: ${SHOWROOM_EN}. Open ${HOURS_EN}.`,
      links: [{ href: "/contact", label: "Map and directions" }],
    },
    {
      h2: "New Year gifts for companies",
      body: "Gifts with your company logo for employees, partners or clients are a separate service — in one style, with an invoice.",
      links: [CORPORATE],
    },
  ],
  faqHeading: "New Year photo gifts — FAQ",
  faq: [
    { q: "Can I order a single piece?", a: "Yes — we print a photo, text or an AI design on a single item." },
    { q: "How long does it take?", a: `${LEAD_TIME_EN}. Need it for a specific day? Message us before you order.` },
    { q: "What photo quality do I need?", a: "The original photo from your phone or camera, in good light. Screenshots and images saved from social media often print blurry." },
    { q: "How is the gift packed?", a: EN_NY_PACKAGING },
    { q: "Do you deliver?", a: `Yes. ${COURIER_EN} You can also pick up at the showroom — Dinamo Arena, Gate 10.` },
    {
      q: "Can you print on both sides?",
      a: `Yes — ${EN_NY_TWO_SIDED} can be printed on the front and the back; a back print adds to the price.${EN_NY_ONE_SIDED ? ` ${EN_NY_ONE_SIDED.charAt(0).toUpperCase()}${EN_NY_ONE_SIDED.slice(1)} have one printable side.` : ""}`,
    },
  ],
  cta: {
    h2: "Create your gift now",
    body: "Upload a photo, see it on the item and order in a few minutes. Questions? Message us.",
    links: [DESIGNER, ...CONTACT_LINKS],
  },
  serviceType: "New Year photo gifts — printing on T-shirts, hoodies and phone cases",
};

// ── /en/t-shirt-printing-single-piece ↔ /maisurebis-bechdva-erti-tsalidan ───
// Same facts and rules as the Georgian page: DTF from one piece, screen
// printing and embroidery for large quantities only, team kits from 10–12
// sets, no product price (a link to the price list), courier prices from
// FAQ_DELIVERY_PRICES, the item list from the constructor's own filter (a
// paused product — Mug — drops out and returns on its own; Sport never).

const EN_ONE_PIECE_ITEMS: readonly [ProductType, ServiceBullet, ServiceLink][] = [
  [
    "T-Shirt",
    { term: "T-shirt", text: `a photo, logo or text — on the front, the back or both${enHasBrand("T-Shirt", /KIDS/) ? ", in kids' sizes too" : ""}.` },
    { href: "/t-shirt", label: "T-shirts" },
  ],
  [
    "Hoodie",
    { term: "Hoodie", text: `a photo or logo on the front or the back${enHasBrand("Hoodie", /Zipper/) ? "; on a zip hoodie, on the back" : ""}.` },
    { href: "/hoodie", label: "Hoodies" },
  ],
  ["Phone Case", { term: "Phone case", text: "mainly iPhone, Xiaomi and Samsung models." }, { href: "/phone-case", label: "Phone cases" }],
  ["Tote Bag", { term: "Tote bag", text: "an everyday bag with your design." }, { href: "/tote-bag", label: "Tote bags" }],
  ["Mug", { term: "Mug", text: "with a photo or text." }, { href: "/mug", label: "Mugs" }],
  ["Cap", { term: "Cap", text: "a short line of text or a small logo on the front." }, { href: "/cap", label: "Caps" }],
  ["Apron", { term: "Apron", text: "with a name, text or a logo." }, { href: "/apron", label: "Aprons" }],
];
const enOnePieceItems = EN_ONE_PIECE_ITEMS.filter(([t]) => EN_ORDERABLE.includes(t));

export const EN_ONE_PIECE: EnPageCopy = {
  slug: "t-shirt-printing-single-piece",
  path: "/en/t-shirt-printing-single-piece",
  kaPath: "/maisurebis-bechdva-erti-tsalidan",
  seo: {
    title: "Single-piece T-shirt printing in Tbilisi — no minimum order | maika.ge",
    description: `T-shirt, hoodie and custom item printing in Tbilisi from a single piece, no minimum order: full-colour DTF, ready in ${LEAD_TIME_EN}, courier across Georgia or showroom pick-up.`,
  },
  name: "Single-piece T-shirt printing",
  h1: "Single-piece T-shirt printing in Tbilisi — no minimum order",
  intro: `maika.ge in Tbilisi (Dinamo Arena, Gate 10) prints T-shirts, hoodies and other items from a single piece — there is no minimum order. We print with DTF in full colour, photos and logos alike, and orders are ready in ${LEAD_TIME_EN}. We deliver by courier across Georgia, or you pick up your order at the showroom. Design it yourself on the site or upload a photo or logo — AI design is free.`,
  heroLinks: [DESIGNER, CONTACT_LINKS[0]],
  images: [
    { src: "/showroom/tee-white-front.webp", alt: "White T-shirt — we print even a single one with your photo, logo or text", width: 646, height: 948 },
    { src: "/showroom/hoodie-black-front.webp", alt: "Black hoodie — printing from one piece, no minimum order", width: 809, height: 949 },
  ],
  sections: [
    {
      h2: "What you can order as a single piece",
      body: "We print any of these items as a single piece — every one of them can be ordered online right now:",
      bullets: enOnePieceItems.map(([, b]) => b),
      links: enOnePieceItems.map(([, , l]) => l),
    },
    {
      h2: "How to order one piece",
      steps: [
        "Open the designer and choose the item, colour and size.",
        "Upload a photo or logo, type your text, or describe an idea and let the AI create a design for free.",
        "Place the design on the item — you see exactly how it will look.",
        "Order one piece or as many as you like and pay online, or come to the showroom and order in person.",
      ],
      links: [DESIGNER, { href: "/en/ai-t-shirt-design", label: "AI T-shirt design" }, { href: "/en/photo-t-shirt-printing", label: "Photo T-shirt printing" }],
    },
    {
      h2: "Price of a single piece",
      body: "Our price list shows the price of one piece: the item plus a one-sided A4 print on the front. It depends on the item and the model; the designer shows the exact total instantly.",
      links: [{ href: "/en/t-shirt-printing#prices", label: "Prices by item" }],
    },
    {
      h2: "Which method for which quantity",
      body: "A single piece is printed with DTF: it needs no screen or setup and has no limit on colours, so printing just one T-shirt makes sense. Everything ordered on the site is printed with DTF.",
      table: {
        head: ["Method", "Quantity", "Best for"],
        rows: [
          ["DTF", "from one piece", "photos, colourful logos, text — any colours"],
          ["Heat transfer (FLEX)", "from one piece", "names, numbers and simple one-colour text"],
          ["Screen printing", "large runs", "the same logo on many items"],
          ["Embroidery", "large quantities", "embroidered logos on polos, hoodies and caps"],
        ],
      },
      note: "Screen printing and embroidery are for large quantities only — we don't use them for one or a few pieces. A logo in a small quantity is printed with DTF.",
      links: [
        { href: "/en/dtf-printing", label: "DTF printing" },
        { href: "/en/screen-printing", label: "Screen printing" },
        { href: "/en/logo-embroidery", label: "Logo embroidery" },
      ],
    },
    {
      h2: "Team kits — not from one piece",
      body: "We sew football and basketball kits (shirt and shorts, logo, names and numbers) to order, from 10–12 kits. Already have a kit or a fan jersey? Bring it and we print a name and number even on a single shirt.",
      links: [
        { href: "/en/team-kits", label: "Team kits" },
        { href: "/en/name-and-number-printing", label: "Name & number printing" },
      ],
    },
    { h2: "Printing on your own garment", body: BROUGHT_ITEM_EN },
    { h2: "Lead time and delivery", body: `Orders are ready in ${LEAD_TIME_EN}; need it for a specific day? Message us before you order. ${COURIER_EN}` },
    {
      h2: "Showroom at Dinamo Arena",
      body: `You can see the items, order and pick up your order at our showroom: ${SHOWROOM_EN}. Open ${HOURS_EN}. We have been sewing and printing in Tbilisi for 15 years.`,
      links: [{ href: "/contact", label: "Map and directions" }],
    },
  ],
  faqHeading: "Single-piece printing — FAQ",
  faq: [
    { q: "Will you print just one T-shirt?", a: "Yes. We print a single T-shirt, hoodie or other item with DTF — there is no minimum order. A photo, a logo or any full-colour design." },
    { q: "How many days does it take?", a: `${LEAD_TIME_EN}. Need it for a specific day? Message us before you order.` },
    { q: "Can you screen print a single piece?", a: "No. Screen printing is for large runs: the more you order, the cheaper each piece. One or a few pieces are printed with DTF." },
    { q: "Can you embroider a single piece?", a: "No. We embroider logos for large quantities — on polos, hoodies and caps. On a single item we print the logo with DTF." },
    { q: "Do you deliver to the regions?", a: `Yes. ${COURIER_EN} You can also pick up at the showroom — Dinamo Arena, Gate 10.` },
    { q: "Will you sew a single team kit?", a: "No. We sew football and basketball kits from 10–12 kits. A name and number on your own shirt, though, we print even on a single piece." },
  ],
  cta: {
    h2: "Print a single piece now",
    body: "Putting the design together takes a few minutes — you see on screen how it will look. Questions? Message us.",
    links: [DESIGNER, ...CONTACT_LINKS],
  },
  serviceType: "Single-piece T-shirt printing",
};

// ── Lists, links, JSON-LD ───────────────────────────────────────────────────

/** Every English page, hub first. */
export const EN_PAGE_LIST: readonly EnPageCopy[] = [
  EN_HUB,
  EN_TSHIRT,
  EN_DTF,
  EN_SCREEN,
  EN_EMBROIDERY,
  EN_TEAM_KITS,
  EN_CORPORATE,
  EN_GEORGIAN,
  EN_MUG,
  EN_PHONE,
  EN_TOTE,
  EN_RESTAURANT,
  EN_EVENTS,
  EN_PHOTO,
  EN_AI_DESIGN,
  EN_NAME_NUMBER,
  EN_NY_GIFT,
  EN_ONE_PIECE,
];

/** path → page, for the router. */
export const EN_PAGES: Record<string, EnPageCopy> = Object.fromEntries(EN_PAGE_LIST.map((p) => [p.path, p]));

/** Georgian path → its English twin (hreflang on the Georgian pages). */
export const EN_PATH_FOR_KA: Record<string, string> = Object.fromEntries(EN_PAGE_LIST.map((p) => [p.kaPath, p.path]));

/** The services block at the foot of every English page (the hub's list). */
export function enServiceLinksFor(path: string): ServiceLink[] {
  const list = EN_HUB.sections.find((s) => s.h2 === "Services")?.links ?? [];
  return [{ href: "/en", label: "maika.ge in English" }, ...list].filter((l) => l.href !== path);
}

/** hreflang alternates for a page: en, ka and x-default (the Georgian page). */
export function enAlternates(page: EnPageCopy): { hreflang: string; href: string }[] {
  const ka = page.kaPath === "/" ? SITE_URL : `${SITE_URL}${page.kaPath}`;
  return [
    { hreflang: "en", href: `${SITE_URL}${page.path}` },
    { hreflang: "ka", href: ka },
    { hreflang: "x-default", href: ka },
  ];
}

const PROVIDER_EN = {
  "@type": "LocalBusiness",
  name: "Maika.ge",
  url: SITE_URL,
  image: `${SITE_URL}/maika-logo.png`,
  telephone: "+995599050807",
  email: "maika@maika.ge",
  address: {
    "@type": "PostalAddress",
    streetAddress: "2 Akaki Tsereteli Ave, Dinamo Arena, Gate 10",
    addressLocality: "Tbilisi",
    postalCode: "0112",
    addressCountry: "GE",
  },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "11:00", closes: "19:00" },
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "11:00", closes: "18:00" },
  ],
};

/** JSON-LD: Service (or LocalBusiness on the hub) + FAQPage + BreadcrumbList — live page and static file alike. */
export function enSchemas(page: EnPageCopy): object[] {
  const url = `${SITE_URL}${page.path}`;
  // Service.image — the real-work gallery photos, absolute; left out when none.
  const galleryImages = page.sections.flatMap((s) => s.gallery ?? []);
  const main = page.serviceType
    ? {
        "@context": "https://schema.org",
        "@type": "Service",
        name: page.h1,
        serviceType: page.serviceType,
        description: page.seo.description,
        url,
        inLanguage: "en",
        ...(galleryImages.length > 0 ? { image: galleryImages.map((img) => `${SITE_URL}${img.src}`) } : {}),
        provider: PROVIDER_EN,
        areaServed: [
          { "@type": "Country", name: "Georgia" },
          { "@type": "City", name: "Tbilisi" },
        ],
      }
    : { "@context": "https://schema.org", ...PROVIDER_EN, description: page.seo.description, inLanguage: "en" };
  const crumbs = page.path === "/en" ? [{ name: EN_HOME_LABEL }] : [{ name: EN_HOME_LABEL, url: `${SITE_URL}/en` }, { name: page.name }];
  return [main, faqPageSchema([{ heading: page.faqHeading, items: [...page.faq] }]), buildBreadcrumbList(crumbs)];
}
