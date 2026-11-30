// Build-time prerender for /design/:slug and /blog/:slug. Runs AFTER
// `vite build` and writes one static HTML file per published row:
//
//   dist/design/<slug>/index.html
//   dist/blog/<slug>/index.html
//
// plus list / info routes:
//
//   dist/designs/index.html   every published design, linked, by category
//   dist/blog/index.html      every published post (title, date, summary)
//   (/blog/*: BlogPosting + BreadcrumbList JSON-LD, "<title> | maika.ge"
//   title, markdown body with crawlable internal links, the
//   "ბეჭდვის სერვისები" block and "სხვა სტატიები" — lib/blogSeo.ts +
//   scripts/lib/seo.mjs blogPostPage)
//   dist/contact/index.html   business facts copied verbatim from the app
//   dist/faq/index.html       the whole FAQ (lib/faqContent.ts), every Q&A,
//                             with its FAQPage JSON-LD (same builder as the
//                             live page)
//   dist/corporate/index.html CorporatePage's text and its SEO section
//                             (title + text from lib/corporateCopy.ts), with
//                             the partner names and the 12-photo corporate
//                             work gallery before its FAQ (lib/corporateWork.ts;
//                             also on /korporatiuli-sachukrebi)
//   dist/portfolio/index.html active portfolio_items: images (alt = title),
//                             categories
//   dist/showroom/index.html  ShowroomPage's heading; noindex while the page
//                             is (lib/showroomSeo.ts)
//   dist/<service>/index.html every service page in lib/serviceCopy.ts
//                             (/maisurebze-bechdva, /sportuli-formebi): the
//                             whole text, FAQ and Service / FAQPage /
//                             BreadcrumbList JSON-LD; its prices are read from
//                             pricing.ts there, as on /faq
//   (/corporate, /hoodie, the service pages: Service / FAQPage /
//   BreadcrumbList JSON-LD and photos; /design/* and every product landing
//   route: the "ბეჭდვის სერვისები" links block)
//   dist/<product>[/<brand>]/index.html
//                             every product landing route App.tsx registers
//                             (/t-shirt, /hoodie/premium-washed, …): hero
//                             heading, lead time, constructor links; a bare
//                             product route with copy in lib/landingCopy.ts
//                             (/t-shirt) also gets that text section, minus
//                             its price sentence
//
// Texts and slugs that live in src/ modules (FAQ, landing slugs, heroTitle,
// LEAD_TIME_KA, landing titles) are loaded from those modules through Vite
// (scripts/lib/appModules.mjs) — never retyped. Strings that exist only in a
// page component are copied in scripts/lib/seo.mjs, and a test fails if the
// component stops containing them. A static page shows only text its live
// page shows as well.
//
// dist/index.html is the SPA fallback for every route that has no file of
// its own. It is written exactly once, LAST, by writeHomeShell(): static home
// content inside #root plus an inline script that empties #root again on any
// path other than "/". Its <head> is never changed. Every other page above is
// built from the ORIGINAL shell read into memory before that step.
//
// Why this exists: the SPA shell (dist/index.html) is byte-identical for every
// URL, so a crawler that doesn't run JS — or snapshots before the data fetch
// lands — sees the generic homepage title and an empty <div id="root">. The
// static host serves dist/<path>/index.html for a request to /<path> (verified
// on production with a probe), so a file here becomes the raw response.
//
// Each file is dist/index.html with:
//   - <head>: title, description, canonical, og:title/description/url/image
//     set per row. Every tag except <title> carries data-rh="true", the marker
//     react-helmet-async 2.x uses to find the tags it owns (`meta[data-rh]`,
//     `link[data-rh]`). On mount Helmet adopts or replaces them instead of
//     appending duplicates; <title> is set through document.title, so there is
//     only ever one.
//   - <div id="root">: plain semantic HTML (h1, image, text, links). React's
//     createRoot replaces it on mount.
//
// No price is rendered and no Product JSON-LD is emitted: price comes from
// pricing.ts at runtime only, and the runtime page still emits its JSON-LD.
// The /faq page and the service pages are the exceptions: lib/faqContent.ts
// and lib/serviceCopy.ts read their prices from pricing.ts / fees.ts (no
// hand-typed product numbers), so those static pages and their JSON-LD carry
// every price exactly as the live pages show them.
//
// Data: Supabase REST with the public anon key and the same filters the pages
// use (catalog_designs.is_published = true, blog_posts.published = true).
//
// Failure mode: never fails the build. A fetch error, zero rows, a missing
// template or a throw inside one page logs a warning; the process exits 0 and
// the SPA fallback keeps serving those URLs exactly as before.

import { readFile, writeFile, mkdir, rename, unlink } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";
import { loadAppModules } from "./lib/appModules.mjs";
import {
  CONTACT,
  LANDING_HERO,
  LANDING_LABELS,
  PORTFOLIO,
  SHOWROOM,
  corporatePage,
  corporateWorkHtml,
  faqPageHtml,
  blogPostPage,
  blogIndexHtml,
  jsonLdText,
  markdownHtml,
  preloadScript,
  printServicesHtml,
  servicePageHtml,
  landingCopyHtml,
  landingRoutes,
} from "./lib/seo.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DIST = resolve(ROOT, "dist");
const TEMPLATE = resolve(DIST, "index.html");
const SITE_URL = "https://maika.ge";
const LOG = "[prerender]";

const FETCH_TIMEOUT_MS = 15_000;
const PAGE_SIZE = 1000;

// ── Helpers ─────────────────────────────────────────────────────────────────

const ESCAPE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPE[c]);

/** Slugs become directory names — reject anything that could escape dist/<kind>/. */
function unsafeSlugReason(slug) {
  if (typeof slug !== "string" || slug.trim() === "") return "empty";
  if (slug.includes("/")) return 'contains "/"';
  if (slug.includes("\\")) return 'contains "\\"';
  if (slug.includes("..")) return 'contains ".."';
  if (/[\u0000-\u001f\u007f]/.test(slug)) return "contains a control character";
  return null;
}

/** Resolve dist/<kind>/<slug>/index.html and prove it stays inside dist/<kind>/. */
function outputPath(kind, slug) {
  const base = resolve(DIST, kind);
  const file = resolve(base, slug, "index.html");
  if (!file.startsWith(base + sep)) throw new Error(`path escapes dist/${kind}: ${file}`);
  return file;
}

// The only list/info files this script may write, plus the product landing
// routes allowed one by one below. Anything else — above all dist/index.html,
// the SPA fallback — is refused.
const STATIC_ROUTES = new Set(["designs", "blog", "contact", "faq", "corporate", "portfolio", "showroom"]);
const LANDING_ROUTES = new Set();
const SERVICE_ROUTES = new Set();
const EN_ROUTES = new Set();
const ROUTE_SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Directories the per-row pages and the assets own; a landing slug never may.
const RESERVED_DIRS = new Set(["design", "assets", ...STATIC_ROUTES]);

/** Admit "<product>" or "<product>/<brand>" (lowercase slug segments only). */
function allowLandingRoute(route) {
  const parts = route.split("/");
  if (parts.length < 1 || parts.length > 2 || !parts.every((p) => ROUTE_SEGMENT.test(p)) || RESERVED_DIRS.has(parts[0])) {
    throw new Error(`refusing landing route: ${JSON.stringify(route)}`);
  }
  LANDING_ROUTES.add(route);
}

/** Admit a service page's single-segment slug (lib/serviceCopy.ts). */
function allowServiceRoute(route) {
  if (!ROUTE_SEGMENT.test(route) || RESERVED_DIRS.has(route) || LANDING_ROUTES.has(route)) {
    throw new Error(`refusing service route: ${JSON.stringify(route)}`);
  }
  SERVICE_ROUTES.add(route);
}

/** Admit an English page's route: "en" or "en/<segment>" (lib/enPages.ts). */
function allowEnRoute(route) {
  const parts = route.split("/");
  if (parts[0] !== "en" || parts.length > 2 || (parts.length === 2 && !ROUTE_SEGMENT.test(parts[1]))) {
    throw new Error(`refusing English route: ${JSON.stringify(route)}`);
  }
  EN_ROUTES.add(route);
}

async function writeStatic(route, html) {
  if (!STATIC_ROUTES.has(route) && !LANDING_ROUTES.has(route) && !SERVICE_ROUTES.has(route) && !EN_ROUTES.has(route)) {
    throw new Error(`refusing to write unknown static route: ${route}`);
  }
  const file = resolve(DIST, route, "index.html");
  if (file === TEMPLATE || !file.startsWith(resolve(DIST, route) + sep)) {
    throw new Error(`refusing to write ${file}`);
  }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html, "utf8");
}

// SeoHead's DEFAULT_OG_IMAGE: emitted as og:image by every page that passes
// no image of its own (/designs, /blog, /contact).
const DEFAULT_OG_IMAGE = `${SITE_URL}/og-default.png`;

// Mirrors src/lib/categories.ts (label_ka by slug). Used only for the
// no-price description fallback below.
const CATEGORY_LABEL = {
  georgian: "ქართული",
  patriotic: "პატრიოტული",
  humor: "სასაცილო",
  music: "მუსიკა",
  movies: "კინო",
  "georgian-table": "ქართული სუფრა",
  couples: "წყვილები",
  art: "ხელოვნება",
  animals: "ცხოველები",
  "auto-moto": "აუტო-მოტო",
  sports: "სპორტი",
  professions: "პროფესიები",
  seasonal: "სეზონური",
  travel: "მოგზაურობა",
  various: "სხვადასხვა",
};

/**
 * Design meta description WITHOUT price. Follows the order of
 * src/lib/designMetaDescription.ts — and is identical to it whenever
 * meta_description_ka is set — but drops the "ფასი ₾…" segment, because the
 * price is computed by pricing.ts at runtime and must not be baked in here.
 * Where it differs, SeoHead replaces it on mount.
 */
function designDescription(d, app) {
  const explicit = d.meta_description_ka?.trim();
  if (explicit) return explicit;

  const longForm = d.description_ka?.trim();
  if (longForm && longForm.length >= 40) {
    const MAX_PREFIX = 120;
    let prefix = longForm.length > MAX_PREFIX ? longForm.slice(0, MAX_PREFIX) : longForm;
    if (longForm.length > MAX_PREFIX) {
      const lastSpace = prefix.lastIndexOf(" ");
      if (lastSpace > 60) prefix = prefix.slice(0, lastSpace);
      prefix = prefix.trimEnd().replace(/[,.;:!?—–-]+$/u, "");
    }
    const tail = /maika\.ge/i.test(prefix) ? "" : " შეუკვეთე Maika.ge-ზე.";
    return (prefix + tail).trim();
  }

  const label = d.category ? CATEGORY_LABEL[d.category] ?? d.category : null;
  // lib/designSeo.ts — the live fallback minus its price clause.
  if (app) return app.designFallbackDescription(d.title_ka, label, null);
  return label
    ? `${d.title_ka} — უნიკალური ${label} დიზაინი მაისურზე. DTF ბეჭდვა მაღალი ხარისხით. შეუკვეთე ონლაინ Maika.ge-ზე.`
    : `${d.title_ka} — უნიკალური დიზაინი მაისურზე. DTF ბეჭდვა მაღალი ხარისხით. შეუკვეთე ონლაინ Maika.ge-ზე.`;
}

// Rough markdown → plain text (lib/blogSeo.ts blogExcerpt minus the zero-width strip); /blog summaries + no-app fallback.
function excerpt(md, max = 155) {
  const text = String(md ?? "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#*_>`~-]/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// Inline styles for the static #root content. It is on screen until the JS
// bundle runs, so it should look intentional — but it must not touch the app:
// inline style attributes only (no <style> block, no class names), and no
// colours. Before main.tsx runs <html> has no theme class, so the shipped CSS
// paints body with the light :root palette (hsl(0 0% 95%) / hsl(240 6% 10%));
// main.tsx then adds .dark (default) or .green. Inheriting colour from body
// keeps the text readable in all three. Tailwind preflight zeroes heading and
// paragraph margins/sizes and strips link underlines, hence the explicit
// values below. Top padding clears the 56px (h-14) AppHeader.
const STYLE = {
  main: "box-sizing:border-box;max-width:720px;margin:0 auto;padding:80px 20px 48px;line-height:1.6;font-size:16px",
  nav: "font-size:14px;opacity:.75;margin:0 0 16px",
  h1: "font-size:28px;line-height:1.25;font-weight:700;margin:0 0 16px",
  h2: "font-size:22px;line-height:1.3;font-weight:700;margin:28px 0 12px",
  h3: "font-size:18px;line-height:1.35;font-weight:700;margin:24px 0 8px",
  p: "margin:0 0 16px",
  meta: "font-size:14px;opacity:.75;margin:0 0 16px",
  img: "display:block;max-width:100%;height:auto;margin:0 auto 24px;border-radius:16px",
  a: "color:inherit;text-decoration:underline;text-underline-offset:2px",
  footer: "margin:32px 0 0;font-size:14px",
  ul: "margin:0 0 16px;padding-left:20px;list-style:disc",
  li: "margin:0 0 6px",
  // Service-page tables (seo.mjs serviceTableHtml): the /maisurebze-bechdva prices.
  table: "width:100%;border-collapse:collapse;margin:0 0 16px;text-align:left",
  th: "padding:6px 12px 6px 0;border-bottom:1px solid currentColor;font-weight:700",
  td: "padding:6px 12px 6px 0;border-bottom:1px solid rgba(127,127,127,.35)",
  card: "margin:0 0 24px",
  cardImg: "display:block;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;border-radius:12px;margin:0 0 12px",
  gallery: "display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin:0 0 24px;padding:0;list-style:none",
  galleryImg: "display:block;width:100%;height:auto;border-radius:12px",
  inlineImg: "display:inline-block;width:48%;max-width:320px;height:auto;margin:0 1% 12px 0;border-radius:12px;vertical-align:top",
  // Corporate work gallery (seo.mjs corporateWorkHtml): square tiles, 4 across
  // in the 720px column, 2 on a phone (same auto-fill grid as /portfolio).
  squareImg: "display:block;width:100%;height:auto;aspect-ratio:1/1;object-fit:cover;border-radius:12px",
  // Service-page kit galleries (seo.mjs serviceGalleryHtml): 4:5 tiles in the
  // same auto-fill grid.
  portraitImg: "display:block;width:100%;height:auto;aspect-ratio:4/5;object-fit:cover;border-radius:12px",
  chips: "display:flex;flex-wrap:wrap;gap:8px;margin:0 0 24px;padding:0;list-style:none;font-size:14px",
  chip: "margin:0;padding:2px 12px;border:1px solid currentColor;border-radius:999px;opacity:.8",
};
const link = (href, text) => `<a href="${esc(href)}" style="${STYLE.a}">${esc(text)}</a>`;

// The static #root content is for crawlers and no-JS visitors. For a person
// with JS it used to sit on screen for a moment as an unstyled list of links
// ("a sitemap flashes before the site opens", David 2026-10-27). It is now
// wrapped in #seo-static and hidden by the inline script right after it,
// which runs while the parser is still inside #root — before first paint.
// No JS → the script never runs and the content stays readable. React's
// createRoot replaces #root's children on mount, wrapper included.
const HIDE_STATIC =
  '<script>var s=document.getElementById("seo-static");if(s)s.style.visibility="hidden"</script>';
const wrapStatic = (html) => `<div id="seo-static">${html}</div>${HIDE_STATIC}`;

/**
 * Shell + per-page head tags + root content. `robots` and `jsonLd` are the
 * SeoHead noindex tag and `schemas` scripts, emitted only when given.
 */
function renderPage(template, { title, description, canonical, image, rootHtml, robots, jsonLd, ogType, lang, alternates, preload }) {
  const tags = [
    `<meta data-rh="true" name="description" content="${esc(description)}" />`,
    `<link data-rh="true" rel="canonical" href="${esc(canonical)}" />`,
    ...(robots ? [`<meta data-rh="true" name="robots" content="${esc(robots)}" />`] : []),
    `<meta data-rh="true" property="og:title" content="${esc(title)}" />`,
    `<meta data-rh="true" property="og:description" content="${esc(description)}" />`,
    `<meta data-rh="true" property="og:url" content="${esc(canonical)}" />`,
    ...(ogType ? [`<meta data-rh="true" property="og:type" content="${esc(ogType)}" />`] : []),
    ...(image ? [`<meta data-rh="true" property="og:image" content="${esc(image)}" />`] : []),
    ...(jsonLd ?? []).map((schema) => `<script data-rh="true" type="application/ld+json">${jsonLdText(schema)}</script>`),
    // hreflang pairs (Georgian page ↔ its /en twin, lib/enPages.ts).
    ...(alternates ?? []).map((a) => `<link data-rh="true" rel="alternate" hreflang="${esc(a.hreflang)}" href="${esc(a.href)}" />`),
    ...(lang === "en" ? [`<meta data-rh="true" property="og:locale" content="en_US" />`] : []),
  ].join("\n    ");

  let html = template;
  // English pages (/en/…): the shell is lang="ka".
  if (lang === "en") html = html.replace(/<html lang="ka">/i, '<html lang="en">');
  // The shell's own description has no data-rh, so Helmet would never remove
  // it; drop it here so the file carries exactly one description.
  html = html.replace(/[ \t]*<meta\s+name="description"[^>]*>[ \t]*\n?/i, "");
  html = html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${esc(title)}</title>`);
  html = html.replace(/<\/head>/i, () => `    ${tags}\n  </head>`);
  html = html.replace(/<div id="root"><\/div>/, () => `<div id="root">${wrapStatic(rootHtml)}</div>`);
  // { kind, slug, data } for lib/pagePreload.ts — outside #root, so React's
  // mount never touches it.
  if (preload) html = html.replace(/<\/body>/i, () => `${preloadScript(preload.kind, preload.slug, preload.data)}\n  </body>`);
  return html;
}

/** One-line cause for a failed fetch: timeout, socket error code, or HTTP status. */
function reason(e) {
  if (e?.name === "AbortError") return `timed out after ${FETCH_TIMEOUT_MS / 1000}s`;
  const c = e?.cause;
  const detail = c?.code ?? c?.errors?.[0]?.code ?? c?.message;
  return String(detail ? `${e.message} (${detail})` : e?.message ?? e).replace(/\.$/, "");
}

// ── Data ────────────────────────────────────────────────────────────────────

function supabaseConfig() {
  // loadEnv reads the same .env files vite build just used.
  const env = { ...loadEnv("production", ROOT, "VITE_"), ...process.env };
  const url = env.PRERENDER_SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY not set");
  return { url: url.replace(/\/+$/, ""), publicUrl: (env.VITE_SUPABASE_URL || url).replace(/\/+$/, ""), key };
}

async function fetchAll({ url, key }, table, select, filter) {
  const rows = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const qs = `select=${select}&${filter}&order=slug.asc&limit=${PAGE_SIZE}&offset=${offset}`;
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
    let res;
    try {
      res = await fetch(`${url}/rest/v1/${table}?${qs}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" },
        signal: ctl.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    const page = await res.json();
    if (!Array.isArray(page)) throw new Error(`${table}: response is not an array`);
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

// ── Pages ───────────────────────────────────────────────────────────────────

/**
 * The "ბეჭდვის სერვისები" links (PrintServicesLinks), when the app modules
 * loaded: printServiceLinksFor(path) — the services most relevant to that
 * page, never the page itself.
 */
/** hreflang for a Georgian page that has an /en twin (lib/enPages.ts EN_PATH_FOR_KA); none otherwise. */
function kaAlternates(app, path) {
  const en = app?.EN_PATH_FOR_KA?.[path];
  if (!en) return undefined;
  const ka = path === "/" ? SITE_URL : `${SITE_URL}${path}`;
  return [
    { hreflang: "ka", href: ka },
    { hreflang: "en", href: `${SITE_URL}${en}` },
    { hreflang: "x-default", href: ka },
  ];
}

function servicesBlock(app, exclude) {
  if (typeof app?.printServiceLinksFor !== "function") return "";
  return printServicesHtml({ heading: app.PRINT_SERVICES_HEADING, links: app.printServiceLinksFor(exclude) }, { esc, link, style: STYLE }, exclude);
}

function designRoot(d, description, app) {
  const image = d.thumbnail_url || d.print_file_url;
  const label = d.category ? CATEGORY_LABEL[d.category] ?? d.category : null;
  const body = d.description_ka?.trim() || description;
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${link("/", "მთავარი")} › ${link("/designs", "კატალოგი")}${label ? ` › ${esc(label)}` : ""}</nav>`,
    `<h1 style="${STYLE.h1}">${esc(d.title_ka)}</h1>`,
    image ? `<img src="${esc(image)}" alt="${esc(d.title_ka)}" width="800" height="800" style="${STYLE.img}">` : "",
    `<p style="${STYLE.p}">${esc(body)}</p>`,
    servicesBlock(app),
    `<p style="${STYLE.footer}">${link("/designs", "ყველა დიზაინი კატალოგში")} · ${link("/", "Maika.ge მთავარი")}</p>`,
    `</main>`,
  ].filter(Boolean).join("\n");
}

/** /blog/:slug without the app modules (fallback only — blogPostPage is the normal path). */
function blogRoot(p, coverUrl) {
  const date = String(p.published_at ?? p.created_at ?? "").slice(0, 10);
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${link("/", "მთავარი")} › ${link("/blog", "ბლოგი")}</nav>`,
    `<article>`,
    `<h1 style="${STYLE.h1}">${esc(p.title_ka)}</h1>`,
    date ? `<p style="${STYLE.meta}"><time datetime="${esc(date)}">${esc(date)}</time></p>` : "",
    coverUrl ? `<img src="${esc(coverUrl)}" alt="${esc(p.title_ka)}" style="${STYLE.img}">` : "",
    markdownHtml(p.body_md, { esc, link, style: STYLE }),
    `</article>`,
    `<p style="${STYLE.footer}">${link("/blog", "ყველა სტატია")} · ${link("/", "Maika.ge მთავარი")}</p>`,
    `</main>`,
  ].filter(Boolean).join("\n");
}

/** Sort helper: newest first by an ISO timestamp, missing values last. */
const byDateDesc = (a, b) => String(b ?? "").localeCompare(String(a ?? ""));

/** dd.MM.yyyy in Tbilisi time — what BlogPage's date-fns format() shows a local visitor. */
function formatDateKa(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tbilisi", day: "2-digit", month: "2-digit", year: "numeric" })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${parts.day}.${parts.month}.${parts.year}`;
}

/**
 * /designs — every published design with a safe slug, as a plain link, under
 * its category label (CATEGORY_LABEL order). Within a group: newest first, as
 * CatalogPage orders them. Designs without a category close the list with no
 * heading, so no label is invented. Heading and subtitle copy CatalogPage.
 */
function designsIndexRoot(designs) {
  const groups = new Map();
  for (const d of [...designs].sort((a, b) => byDateDesc(a.created_at, b.created_at))) {
    const key = d.category || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(d);
  }
  const order = [
    ...Object.keys(CATEGORY_LABEL).filter((k) => groups.has(k)),
    ...[...groups.keys()].filter((k) => k && !(k in CATEGORY_LABEL)).sort(),
    ...(groups.has("") ? [""] : []),
  ];
  const list = (rows) =>
    `<ul style="${STYLE.ul}">\n` +
    rows.map((d) => `<li style="${STYLE.li}">${link(`/design/${d.slug}`, d.title_ka)}</li>`).join("\n") +
    `\n</ul>`;
  const sections = order.map((key) =>
    key
      ? `<section>\n<h2 style="${STYLE.h2}">${esc(CATEGORY_LABEL[key] ?? key)}</h2>\n${list(groups.get(key))}\n</section>`
      : `<section>\n${list(groups.get(key))}\n</section>`,
  );
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${link("/", "მთავარი")}</nav>`,
    `<h1 style="${STYLE.h1}">კატალოგი</h1>`,
    `<p style="${STYLE.p}">მზა დიზაინები — აირჩიე და დაიბეჭდე ნებისმიერ პროდუქტზე</p>`,
    ...sections,
    `</main>`,
  ].join("\n");
}

/**
 * /blog — every published post with a safe slug: title link, date, summary.
 * Order and copy follow BlogPage (published_at desc, then created_at desc).
 */
function blogIndexRoot(posts) {
  const sorted = [...posts].sort(
    (a, b) => byDateDesc(a.published_at, b.published_at) || byDateDesc(a.created_at, b.created_at),
  );
  const items = sorted.map((p) => {
    const date = formatDateKa(p.published_at ?? p.created_at);
    const summary = p.meta_description_ka || excerpt(p.body_md);
    return [
      `<article style="${STYLE.card}">`,
      `<h2 style="${STYLE.h3}">${link(`/blog/${p.slug}`, p.title_ka)}</h2>`,
      date ? `<p style="${STYLE.meta}"><time datetime="${esc(String(p.published_at ?? p.created_at).slice(0, 10))}">${esc(date)}</time></p>` : "",
      summary ? `<p style="${STYLE.p}">${esc(summary)}</p>` : "",
      `</article>`,
    ].filter(Boolean).join("\n");
  });
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${link("/", "მთავარი")}</nav>`,
    `<h1 style="${STYLE.h1}">ბლოგი</h1>`,
    `<p style="${STYLE.p}">სიახლეები, ივენთები და კოლაბორაციები</p>`,
    ...items,
    `</main>`,
  ].join("\n");
}

// /contact — CONTACT lives in scripts/lib/seo.mjs (shared with public/llms.txt).
const LEGAL_LINE = 'შპს „მაიკა ჯი" (MAIKA GE LLC) · ს/კ 404430175 · Georgia, Tbilisi, Krtsanisi district, Jerusalemi st., N 2/5';

function contactRoot() {
  const c = CONTACT;
  const ext = (href, text) =>
    `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" style="${STYLE.a}">${esc(text)}</a>`;
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${link("/", c.homeLinkText)}</nav>`,
    `<h1 style="${STYLE.h1}">${esc(c.h1)}</h1>`,
    `<p style="${STYLE.p}">${esc(c.about)}</p>`,
    `<h2 style="${STYLE.h3}">${esc(c.addressLabel)}</h2>`,
    `<p style="${STYLE.p}">${ext(c.mapUrl, c.address)}</p>`,
    `<h2 style="${STYLE.h3}">${esc(c.hoursLabel)}</h2>`,
    `<ul style="${STYLE.ul}">${c.hours.map((h) => `<li style="${STYLE.li}">${esc(h)}</li>`).join("")}</ul>`,
    `<h2 style="${STYLE.h3}">${esc(c.phoneLabel)}</h2>`,
    `<ul style="${STYLE.ul}">${c.phones.map((p) => `<li style="${STYLE.li}">${link(`tel:${p.tel}`, p.display)}</li>`).join("")}</ul>`,
    `<h2 style="${STYLE.h3}">${esc(c.emailLabel)}</h2>`,
    `<p style="${STYLE.p}">${link(`mailto:${c.email}`, c.email)}</p>`,
    `<h2 style="${STYLE.h3}">${esc(c.mapLabel)}</h2>`,
    `<p style="${STYLE.p}">${ext(c.mapUrl, c.mapLinkText)}</p>`,
    `<p style="${STYLE.footer}">${c.socials.map((x) => ext(x.url, x.label)).join(" · ")}</p>`,
    `<p style="${STYLE.footer}">${esc(LEGAL_LINE)}</p>`,
    `</main>`,
  ].join("\n");
}

/**
 * /portfolio — PortfolioPage's heading, intro, item count, its category chips
 * (as text, in the page's fixed order with counts: lib/portfolioCategories.ts)
 * and the gallery: same images (400w/800w), same alt (alt_text, else title,
 * else the fallback). The live page shows the first 24 behind a "მეტის ნახვა"
 * button; the static page lists them all. The closing CTA (constructor at "/",
 * /corporate) is always there. With no items: heading, intro and CTA only.
 */
function portfolioRoot(app, items) {
  const p = PORTFOLIO;
  const categories = app.orderPortfolioCategories(items);
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${link("/", p.backLabel)}</nav>`,
    `<h1 style="${STYLE.h1}">${esc(p.h1)}</h1>`,
    `<p style="${STYLE.p}">${esc(p.intro)}</p>`,
    items.length > 0 ? `<p style="${STYLE.meta}">${esc(app.portfolioCountLabel(items.length))}</p>` : "",
    categories.length > 0
      ? `<p style="${STYLE.meta}">${[`${p.allLabel} ${items.length}`, ...categories.map((c) => `${c.label} ${c.count}`)].map(esc).join(" · ")}</p>`
      : "",
    items.length > 0
      ? `<ul style="${STYLE.gallery}">\n` +
        items
          .map(
            (it) =>
              `<li><img src="${esc(it.url)}" srcset="${esc(it.srcSet)}" sizes="(min-width: 640px) 33vw, 50vw" alt="${esc(it.alt)}" loading="lazy" decoding="async" style="${STYLE.galleryImg}"></li>`,
          )
          .join("\n") +
        `\n</ul>`
      : "",
    `<h2 style="${STYLE.h2}">${esc(p.ctaHeading)}</h2>`,
    `<p style="${STYLE.footer}">${link("/", p.createCta)} · ${link("/corporate", p.corporateCta)}</p>`,
    `</main>`,
  ].filter(Boolean).join("\n");
}

/** /showroom — the page's (screen-reader) heading; the room itself is 3D. */
function showroomRoot() {
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${link("/", "მთავარი")}</nav>`,
    `<h1 style="${STYLE.h1}">${esc(SHOWROOM.h1)}</h1>`,
    `</main>`,
  ].join("\n");
}

/**
 * /<product>[/<brand>] — LandingHero's heading and lead-time line, its two
 * CTAs, and on a product route the brands the constructor's brand picker
 * offers, each linked to its own route. The page IS the constructor, so
 * "ატვირთე ფოტო" links to the route itself. No price (LandingHero's
 * "… ₾-დან" comes from pricing.ts at runtime).
 */
function landingRoot(route, { productKa, title, leadTime, brands, copy, services }) {
  const h = LANDING_HERO;
  const crumbs = [link("/", LANDING_LABELS.home)];
  if (route.brandSlug) crumbs.push(link(`/${route.productSlug}`, productKa));
  return [
    `<main style="${STYLE.main}">`,
    `<nav style="${STYLE.nav}">${crumbs.join(" › ")}</nav>`,
    `<h1 style="${STYLE.h1}">${esc(title + h.h1Suffix)}</h1>`,
    `<p style="${STYLE.p}">${esc(h.leadTimePrefix + leadTime)}</p>`,
    `<p style="${STYLE.p}">${link(route.path, h.uploadCta)} · ${link(h.chatHref, h.chatCta)}</p>`,
    brands.length > 0
      ? `<h2 style="${STYLE.h3}">${esc(LANDING_LABELS.brand)}</h2>\n` +
        `<ul style="${STYLE.ul}">${brands.map((b) => `<li style="${STYLE.li}">${link(b.path, b.brand)}</li>`).join("")}</ul>`
      : "",
    copy ? landingCopyHtml(copy, { esc, link, style: STYLE }) : "",
    services ?? "",
    `</main>`,
  ].filter(Boolean).join("\n");
}

/**
 * Pages built from src/ modules only — no Supabase: /faq, /corporate,
 * /showroom and every landing route. Each page fails on its own.
 */
async function writeAppPages(template, app, stats, corporateWork = "") {
  const page = async (name, route, build) => {
    try {
      await writeStatic(route, build());
      return true;
    } catch (e) {
      stats.failed.push(`${name}: ${e?.message ?? e}`);
      return false;
    }
  };

  if (!app) return;

  // /corporate — CorporatePage's text plus its SEO section; title,
  // description and section text from lib/corporateCopy.ts (seo.mjs
  // corporatePage builds it).
  if (await page("corporate", "corporate", () => {
    const corp = corporatePage(app, { esc, link, style: STYLE }, servicesBlock(app, "/corporate"), corporateWork);
    return renderPage(template, {
      title: corp.title,
      description: corp.description,
      canonical: `${SITE_URL}/corporate`,
      image: DEFAULT_OG_IMAGE,
      jsonLd: corp.jsonLd,
      rootHtml: corp.rootHtml,
    });
  })) stats.lists.push("corporate");

  // /faq — every Q&A, as on the live page; JSON-LD from faqContent.ts's
  // faqPageSchema, the builder FaqPage.tsx uses.
  if (await page("faq", "faq", () => renderPage(template, {
    title: app.FAQ_PAGE.title,
    description: app.FAQ_PAGE.description,
    canonical: `${SITE_URL}/faq`,
    image: DEFAULT_OG_IMAGE,
    jsonLd: [app.faqPageSchema(app.FAQ_GROUPS)],
    rootHtml: faqPageHtml(app.FAQ_PAGE, app.FAQ_GROUPS, { esc, link, style: STYLE }, { heading: app.SERVICES_HEADING, links: app.ALL_SERVICE_LINKS }),
  }))) {
    const count = app.FAQ_GROUPS.reduce((n, g) => n + g.items.length, 0);
    stats.lists.push(`faq (${count} Q&As)`);
  }

  if (await page("showroom", "showroom", () => renderPage(template, {
    title: SHOWROOM.title,
    description: SHOWROOM.description,
    canonical: `${SITE_URL}/showroom`,
    image: DEFAULT_OG_IMAGE,
    robots: app.SHOWROOM_INDEXABLE ? undefined : "noindex,nofollow",
    rootHtml: showroomRoot(),
  }))) stats.lists.push(app.SHOWROOM_INDEXABLE ? "showroom" : "showroom (noindex)");

  // Service pages — every string, the prices and the JSON-LD from
  // lib/serviceCopy.ts (the live ServicePage renders the same data).
  for (const sp of app.SERVICE_PAGE_LIST ?? []) {
    const route = String(sp?.path ?? "").replace(/^\//, "");
    if (await page(`service ${sp?.path}`, route, () => {
      allowServiceRoute(route);
      return renderPage(template, {
        title: sp.seo.title,
        description: sp.seo.description,
        canonical: `${SITE_URL}${sp.path}`,
        image: DEFAULT_OG_IMAGE,
        jsonLd: app.serviceSchemas(sp),
        alternates: kaAlternates(app, sp.path),
        rootHtml: servicePageHtml(
          sp,
          { esc, link, style: STYLE },
          servicesBlock(app, sp.path),
          app.CORPORATE_WORK_PATHS?.includes(sp.path) ? corporateWork : "",
          app.EN_PATH_FOR_KA?.[sp.path]
            ? `<nav style="${STYLE.nav}">${link("/", "მთავარი")} › ${esc(sp.name)} · ${link(app.EN_PATH_FOR_KA[sp.path], app.EN_SWITCH_LABEL)}</nav>`
            : null,
        ),
      });
    })) stats.lists.push(route);
  }

  // English pages (/en, /en/dtf-printing, …) — text, hreflang and JSON-LD
  // from lib/enPages.ts (the live EnPage renders the same data).
  let enCount = 0;
  for (const ep of app.EN_PAGE_LIST ?? []) {
    const route = String(ep?.path ?? "").replace(/^\//, "");
    if (await page(`english ${ep?.path}`, route, () => {
      allowEnRoute(route);
      const services = `<nav>\n<h2 style="${STYLE.h3}">${esc(app.EN_SERVICES_HEADING)}</h2>\n<p style="${STYLE.p}">${app
        .enServiceLinksFor(ep.path)
        .map((l) => link(l.href, l.label))
        .join(" · ")}</p>\n</nav>`;
      const nav = `<nav style="${STYLE.nav}">${ep.path === "/en" ? "" : `${link("/en", app.EN_HOME_LABEL)} › ${esc(ep.name)} · `}${link(ep.kaPath, app.EN_GEORGIAN_LINK_LABEL)}</nav>`;
      return renderPage(template, {
        title: ep.seo.title,
        description: ep.seo.description,
        canonical: `${SITE_URL}${ep.path}`,
        image: DEFAULT_OG_IMAGE,
        jsonLd: app.enSchemas(ep),
        alternates: app.enAlternates(ep),
        lang: "en",
        rootHtml: servicePageHtml(ep, { esc, link, style: STYLE }, services, "", nav),
      });
    })) enCount++;
  }
  if (enCount) stats.lists.push(`en (${enCount} pages)`);

  let routes = [];
  try {
    routes = landingRoutes(app);
  } catch (e) {
    stats.failed.push(`landing routes: ${e?.message ?? e}`);
  }
  for (const r of routes) {
    const route = r.path.slice(1);
    const ok = await page(`landing ${r.path}`, route, () => {
      allowLandingRoute(route);
      const productKa = app.productTypeKa(r.product);
      const seo = app.landingSeo(r.product, productKa, r.brand);
      const copy = app.landingCopyFor(r.productSlug, r.brandSlug);
      return renderPage(template, {
        title: seo.title,
        description: seo.description,
        canonical: `${SITE_URL}${r.path}`,
        image: DEFAULT_OG_IMAGE,
        // Service / FAQPage / BreadcrumbList when the copy carries them (/hoodie).
        jsonLd: app.landingCopySchemas(copy) ?? undefined,
        rootHtml: landingRoot(r, {
          productKa,
          title: app.heroTitle(productKa, r.brand, r.product),
          leadTime: app.LEAD_TIME_KA,
          brands: r.brandSlug ? [] : routes.filter((b) => b.brandSlug && b.productSlug === r.productSlug),
          copy,
          services: servicesBlock(app, r.path),
        }),
      });
    });
    if (ok) stats.landing++;
  }
}

/**
 * portfolio_items as PortfolioPage queries them: active, pinned first, then
 * newest. id / sort_order / created_at are for the corporate work gallery's
 * selection (lib/corporateWork.ts); /portfolio ignores them.
 */
async function fetchPortfolio({ url, key }) {
  const qs =
    "select=id,title,image_path,category,alt_text,sort_order,created_at&active=eq.true" +
    `&order=sort_order.asc.nullslast,created_at.desc&limit=${PAGE_SIZE}`;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${url}/rest/v1/portfolio_items?${qs}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/json" },
      signal: ctl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`portfolio_items: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error("portfolio_items: response is not an array");
  return rows;
}

/** = supabase.storage.from("portfolio").getPublicUrl(image_path) */
const portfolioPublicUrl = (cfg, imagePath) =>
  encodeURI(`${cfg.publicUrl}/storage/v1/object/public/portfolio/${imagePath.replace(/^\/+/, "")}`);

/**
 * The corporate work block for /corporate and /korporatiuli-sachukrebi
 * (seo.mjs corporateWorkHtml, lib/corporateWork.ts selection — the live
 * CorporateWorkGallery picks the same rows). No rows (no config / failed
 * fetch): partner names only, no gallery.
 */
function corporateWorkBlock(app, cfg, rows, stats) {
  if (typeof app?.selectCorporateWork !== "function") return "";
  let images = [];
  if (cfg && rows) {
    images = app.selectCorporateWork(rows).map((r) => app.corporateWorkImage(r, portfolioPublicUrl(cfg, r.image_path)));
  }
  stats.notes.push(`corporate work gallery: ${images.length} images`);
  return corporateWorkHtml(app, images, { esc, link, style: STYLE });
}

/**
 * /portfolio. Needs the app modules (image transform). Without data — no
 * Supabase config, a failed fetch, zero rows — it is the page's empty state.
 * `rows`: fetchPortfolio's result, or null when it failed.
 */
async function writePortfolio(template, app, cfg, rows, stats) {
  if (!app) return;
  let items = [];
  if (cfg && rows) {
    try {
      items = rows
        .filter((r) => typeof r?.image_path === "string" && r.image_path)
        .map((r) => {
          const publicUrl = portfolioPublicUrl(cfg, r.image_path);
          const w400 = app.transformedDisplayUrl(publicUrl, { width: 400 });
          return {
            category: r.category,
            url: w400,
            srcSet: `${w400} 400w, ${app.transformedDisplayUrl(publicUrl, { width: 800 })} 800w`,
            alt: r.alt_text || r.title || PORTFOLIO.altFallback,
          };
        });
    } catch (e) {
      console.warn(`${LOG} WARNING: portfolio rows unusable: ${reason(e)}. /portfolio written without images.`);
      items = [];
    }
  }
  try {
    await writeStatic("portfolio", renderPage(template, {
      title: PORTFOLIO.title,
      description: PORTFOLIO.description,
      canonical: `${SITE_URL}/portfolio`,
      image: DEFAULT_OG_IMAGE,
      rootHtml: portfolioRoot(app, items),
    }));
    stats.lists.push(`portfolio (${items.length} images)`);
  } catch (e) {
    stats.failed.push(`portfolio: ${e?.message ?? e}`);
  }
}

async function emit(kind, rows, build, stats) {
  for (const row of rows) {
    const reason = unsafeSlugReason(row?.slug);
    if (reason) {
      stats.skipped.push(`${kind}: ${JSON.stringify(row?.slug)} (${reason})`);
      continue;
    }
    try {
      const file = outputPath(kind, row.slug);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, build(row), "utf8");
      stats[kind]++;
    } catch (e) {
      stats.failed.push(`${kind}/${row.slug}: ${e?.message ?? e}`);
    }
  }
}

async function writePages() {
  const started = Date.now();
  let template;
  try {
    template = await readFile(TEMPLATE, "utf8");
  } catch {
    console.warn(`${LOG} dist/index.html not found — run after vite build. Skipping prerender.`);
    return;
  }
  if (!/<div id="root"><\/div>/.test(template) || !/<\/head>/i.test(template)) {
    console.warn(`${LOG} dist/index.html has no empty <div id="root"> or </head> — template changed? Skipping prerender.`);
    return;
  }

  const stats = { design: 0, blog: 0, landing: 0, lists: [], skipped: [], failed: [], notes: [] };

  // /contact — no data needed, so it does not depend on Supabase at all.
  try {
    await writeStatic("contact", renderPage(template, {
      title: "კონტაქტი და შოურუმი | Maika.ge",
      description: "მოგვაკითხეთ შოურუმში — ა. წერეთლის #2, დინამოს სტადიონი, კარი #10, თბილისი. სამუშაო საათები, ტელეფონი, ელფოსტა და მდებარეობა რუკაზე.",
      canonical: `${SITE_URL}/contact`,
      image: DEFAULT_OG_IMAGE,
      rootHtml: contactRoot(),
    }));
    stats.lists.push("contact");
  } catch (e) {
    stats.failed.push(`contact: ${e?.message ?? e}`);
  }

  // /faq, /corporate, /showroom, landing routes — src/ modules only.
  const app = await loadAppModules(LOG);
  if (!app) console.warn(`${LOG} /faq, /corporate, /portfolio, /showroom and the landing routes skipped; SPA fallback serves them.`);

  let cfg = null;
  try {
    cfg = supabaseConfig();
  } catch (e) {
    console.warn(`${LOG} ${e.message}. Skipping data-driven pages; SPA fallback serves them.`);
  }

  // portfolio_items, fetched once: /portfolio and the corporate work gallery
  // on /corporate + /korporatiuli-sachukrebi. null = failed (both degrade).
  let portfolioRows = null;
  if (app && cfg) {
    try {
      portfolioRows = await fetchPortfolio(cfg);
    } catch (e) {
      console.warn(`${LOG} WARNING: portfolio fetch failed: ${reason(e)}. /portfolio written without images; corporate pages without the work gallery.`);
    }
  }

  let corporateWork = "";
  try {
    corporateWork = corporateWorkBlock(app, cfg, portfolioRows, stats);
  } catch (e) {
    stats.failed.push(`corporate work gallery: ${e?.message ?? e} — pages written with the partner names only`);
    try {
      corporateWork = corporateWorkHtml(app, [], { esc, link, style: STYLE });
    } catch {
      corporateWork = "";
    }
  }
  await writeAppPages(template, app, stats, corporateWork);

  await writePortfolio(template, app, cfg, portfolioRows, stats);

  if (cfg) await writeDataPages(template, cfg, stats, app);

  for (const s of stats.skipped) console.warn(`${LOG} skipped unsafe slug — ${s}`);
  for (const f of stats.failed) console.warn(`${LOG} WARNING: page failed — ${f}`);
  for (const n of stats.notes) console.log(`${LOG} ${n}`);
  console.log(
    `${LOG} wrote ${stats.design} design + ${stats.blog} blog + ${stats.landing} landing pages` +
      ` + lists [${stats.lists.join(", ")}]` +
      ` (${stats.skipped.length} skipped, ${stats.failed.length} failed) in ${Date.now() - started}ms.`,
  );
  return app;
}

/** The blog_posts columns BlogPostPage selects — its preloaded `post`. */
const blogPreloadRow = (p) => ({
  slug: p.slug,
  title_ka: p.title_ka,
  body_md: p.body_md ?? "",
  cover_path: p.cover_path ?? null,
  meta_description_ka: p.meta_description_ka ?? null,
  published_at: p.published_at ?? null,
  created_at: p.created_at,
  updated_at: p.updated_at,
});

/** /design/*, /designs, /blog/*, /blog — Supabase rows. */
async function writeDataPages(template, cfg, stats, app) {
  // Designs
  try {
    const designs = await fetchAll(
      cfg,
      "catalog_designs",
      "slug,title_ka,thumbnail_url,print_file_url,category,meta_description_ka,description_ka,created_at",
      "is_published=eq.true",
    );
    if (designs.length === 0) console.warn(`${LOG} catalog_designs returned 0 published rows — no design pages written.`);
    await emit("design", designs, (d) => {
      const description = designDescription(d, app);
      const label = d.category ? CATEGORY_LABEL[d.category] ?? d.category : null;
      // lib/designSeo.ts — DesignDetailPage's SeoHead title.
      const title = app ? app.designSeoTitle(d.title_ka, label) : `${d.title_ka} — Maika.ge`;
      const image = d.thumbnail_url || d.print_file_url;
      return renderPage(template, {
        title,
        description,
        canonical: `${SITE_URL}/design/${d.slug}`,
        image,
        rootHtml: designRoot(d, description, app),
        // DesignPreloadView: shown while the live page loads its design/product.
        preload: {
          kind: "design",
          slug: d.slug,
          data: {
            title,
            description,
            image: image || null,
            name: d.title_ka,
            body: d.description_ka?.trim() || description,
            categoryLabel: label,
          },
        },
      });
    }, stats);

    // /designs — the crawl hub. Links exactly the designs that got a page.
    if (stats.design > 0) {
      try {
        const linked = designs.filter((d) => !unsafeSlugReason(d?.slug));
        await writeStatic("designs", renderPage(template, {
          // lib/pageSeo.ts — CatalogPage's SeoHead.
          title: app ? app.CATALOG_SEO.title : "კატალოგი — Maika.ge დიზაინები",
          description: app
            ? app.CATALOG_SEO.description
            : "აარჩიე მზა დიზაინი Maika.ge-ის კატალოგიდან — ქართული მოტივები, ფიროსმანი, მუსიკა, კინო, პატრიოტული. სხვადასხვა სტილისა და ხარისხის მაისურები.",
          canonical: `${SITE_URL}/designs`,
          image: DEFAULT_OG_IMAGE,
          rootHtml: designsIndexRoot(linked),
        }));
        stats.lists.push(`designs (${linked.length} links)`);
      } catch (e) {
        stats.failed.push(`designs index: ${e?.message ?? e}`);
      }
    }
  } catch (e) {
    console.warn(`${LOG} WARNING: design fetch failed: ${reason(e)}. No design pages written; SPA fallback serves /design/*.`);
  }

  // Blog posts (read live at build time; a new or edited post needs a rebuild:
  // push a real file change, then Publish; an empty commit doesn't build)
  try {
    const posts = await fetchAll(
      cfg,
      "blog_posts",
      "slug,title_ka,body_md,cover_path,meta_description_ka,published_at,created_at,updated_at",
      "published=eq.true",
    );
    if (posts.length === 0) console.warn(`${LOG} blog_posts returned 0 published rows — no blog pages written.`);
    const linkable = posts.filter((p) => !unsafeSlugReason(p?.slug));
    const blogApp = typeof app?.blogPostSchemas === "function" ? app : null;
    if (!blogApp) console.warn(`${LOG} lib/blogSeo.ts not loaded — blog pages written without JSON-LD / related links.`);
    // Same URL supabase.storage.from("blog").getPublicUrl(cover_path) builds.
    const storageUrl = (key) => `${cfg.publicUrl}/storage/v1/object/public/blog/${key}`;
    // cover_path: a storage key, a site path ("/blog/x.webp") or an https URL
    // (lib/blogSeo.ts blogCover — the live page resolves it the same way).
    const coverOf = (p) => {
      if (blogApp) return blogApp.blogCover(p.cover_path, storageUrl);
      const raw = String(p.cover_path ?? "").trim();
      if (!raw) return null;
      if (raw.startsWith("/")) return raw.startsWith("//") ? null : { src: raw, absolute: `${SITE_URL}${raw}`, kind: "site" };
      if (/^https:\/\//i.test(raw)) return { src: raw, absolute: raw, kind: "url" };
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
      return { src: storageUrl(raw), absolute: storageUrl(raw), kind: "storage" };
    };
    await emit("blog", posts, (p) => {
      // Absolute: the same URL goes to og:image, the JSON-LD image and the <img>.
      const coverUrl = coverOf(p)?.absolute ?? null;
      const canonical = `${SITE_URL}/blog/${p.slug}`;
      if (!blogApp) {
        return renderPage(template, {
          title: `${p.title_ka} — Maika.ge ბლოგი`,
          description: p.meta_description_ka || excerpt(p.body_md),
          canonical,
          image: coverUrl,
          ogType: "article",
          rootHtml: blogRoot(p, coverUrl),
          preload: { kind: "blog", slug: p.slug, data: blogPreloadRow(p) },
        });
      }
      const page = blogPostPage(p, coverUrl, blogApp, { esc, link, style: STYLE }, {
        servicesHtml: servicesBlock(blogApp, `/blog/${p.slug}`),
        others: blogApp.otherBlogPosts(linkable, p.slug),
      });
      return renderPage(template, {
        title: page.title,
        description: page.description,
        canonical,
        image: coverUrl ?? DEFAULT_OG_IMAGE,
        ogType: "article",
        jsonLd: page.jsonLd,
        rootHtml: page.rootHtml,
        preload: { kind: "blog", slug: p.slug, data: blogPreloadRow(p) },
      });
    }, stats);
    // /blog — the list page. dist/blog/ is a real directory once any post
    // page exists, so /blog must have an index of its own: the prerendered
    // list, or — if building it fails — the SPA shell byte-for-byte, exactly
    // as before this list existed.
    if (stats.blog > 0) {
      try {
        const listed = linkable;
        await writeStatic("blog", renderPage(template, {
          // lib/blogSeo.ts — BlogPage's SeoHead.
          title: blogApp ? blogApp.BLOG_INDEX_SEO.title : "ბლოგი — მაისურებზე ბეჭდვის რჩევები და იდეები | maika.ge",
          description: blogApp
            ? blogApp.BLOG_INDEX_SEO.description
            : "Maika.ge-ის სიახლეები: პარტნიორული ივენთები, ბანაკები, კოლაბორაციები და ბექსთეიჯი.",
          canonical: `${SITE_URL}/blog`,
          image: DEFAULT_OG_IMAGE,
          rootHtml: blogApp
            ? blogIndexHtml(blogApp.blogIndexSections(listed), { esc, link, style: STYLE }, {
                h1: blogApp.BLOG_INDEX_H1,
                intro: blogApp.BLOG_INDEX_INTRO,
                cover: blogApp.BLOG_CARD_COVER,
                // BlogPage's card src: storage covers downscaled, site / https covers as they are.
                coverFor: (p) => {
                  const c = coverOf(p);
                  if (!c) return null;
                  return c.kind === "storage" ? blogApp.transformedDisplayUrl(c.src, { width: 800 }) : c.src;
                },
                dateOf: (p) => ({
                  iso: String(p.published_at ?? p.created_at ?? "").slice(0, 10),
                  text: formatDateKa(p.published_at ?? p.created_at),
                }),
                excerptOf: (p) => p.meta_description_ka || excerpt(p.body_md),
              })
            : blogIndexRoot(listed),
        }));
        stats.lists.push(`blog (${listed.length} posts)`);
      } catch (e) {
        stats.failed.push(`blog index: ${e?.message ?? e} — wrote the SPA shell instead`);
        await writeStatic("blog", template);
      }
    }
  } catch (e) {
    console.warn(`${LOG} WARNING: blog fetch failed: ${reason(e)}. No blog pages written; SPA fallback serves /blog/*.`);
  }
}

// ── Home content in the SPA shell ───────────────────────────────────────────
//
// The host's only fallback is dist/index.html (verified in production:
// 200.html / 404.html are never used as fallback), so "/" cannot get a file of
// its own. Instead the shell's #root carries static home content, and an
// inline script right after it empties #root on every other path before first
// paint. React's createRoot replaces #root's children on mount either way.
//
// Every string is copied verbatim from the codebase (sources noted). No
// prices, no production times.
const HOME = {
  h1: "მაისურებზე და ჰუდებზე ბეჭდვა შენი დიზაინით",      // LandingPage.tsx hero h1 ("მაისურებზე და ჰუდებზე ბეჭდვა " + "შენი დიზაინით")
  tagline: "შექმენი უნიკალური დიზაინი მარტივად", // LandingPage.tsx hero subtitle (the non-"en" branch)
  links: [
    { href: "/designs", text: "კატალოგი" },                     // i18n.ts:228 nav.catalog
    { href: "/blog", text: "ბლოგი" },                           // BlogPage.tsx:58
    { href: "/contact", text: "კონტაქტი" },                     // i18n.ts:230 nav.contact
    { href: "/faq", text: "ხშირად დასმული კითხვები" },          // FaqPage.tsx:165
    { href: "/corporate", text: "კორპორატიული განყოფილება" },   // CorporatePage.tsx:27
    { href: "/portfolio", text: "პორტფოლიო" },                  // i18n.ts:229 nav.portfolio
    { href: "/privacy", text: "კონფიდენციალურობის პოლიტიკა" },  // PrivacyPage.tsx:102
  ],
};

// Empties #root on any path but "/". Runs synchronously while the parser is
// still inside #root, so the home content is gone before first paint.
const HOME_GUARD =
  '<script>if(location.pathname!=="/"){var r=document.getElementById("root");if(r)r.innerHTML=""}</script>';

function homeRoot(app) {
  const c = CONTACT;
  // LandingPage's "სერვისები" section (lib/serviceRouteSlugs.ts): each link
  // with its one-line description, when the app modules loaded.
  // Then the other service pages as a compact list (MORE_SERVICE_LINKS).
  const more = app?.MORE_SERVICE_LINKS?.length
    ? `\n<ul style="${STYLE.ul}">${app.MORE_SERVICE_LINKS.map((l) => `<li style="${STYLE.li}">${link(l.href, l.label)}</li>`).join("")}</ul>`
    : "";
  const services = app?.SERVICE_LINKS?.length
    ? `<section>\n<h2 style="${STYLE.h2}">${esc(app.SERVICES_HEADING)}</h2>\n<ul style="${STYLE.ul}">${app.SERVICE_LINKS.map((l) => `<li style="${STYLE.li}">${link(l.href, l.label)}${l.description ? ` — ${esc(l.description)}` : ""}</li>`).join("")}</ul>${more}\n</section>`
    : "";
  const ext = (href, text) =>
    `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" style="${STYLE.a}">${esc(text)}</a>`;
  return [
    `<main style="${STYLE.main}">`,
    `<h1 style="${STYLE.h1}">${esc(HOME.h1)}</h1>`,
    `<p style="${STYLE.p}">${esc(HOME.tagline)}</p>`,
    `<p style="${STYLE.p}">${esc(c.about)}</p>`,
    `<nav><ul style="${STYLE.ul}">${HOME.links.map((l) => `<li style="${STYLE.li}">${link(l.href, l.text)}</li>`).join("")}</ul></nav>`,
    services,
    `<h2 style="${STYLE.h3}">${esc(c.addressLabel)}</h2>`,
    `<p style="${STYLE.p}">${ext(c.mapUrl, c.address)}</p>`,
    `<h2 style="${STYLE.h3}">${esc(c.hoursLabel)}</h2>`,
    `<ul style="${STYLE.ul}">${c.hours.map((h) => `<li style="${STYLE.li}">${esc(h)}</li>`).join("")}</ul>`,
    `<h2 style="${STYLE.h3}">${esc(c.phoneLabel)}</h2>`,
    `<ul style="${STYLE.ul}">${c.phones.map((p) => `<li style="${STYLE.li}">${link(`tel:${p.tel}`, p.display)}</li>`).join("")}</ul>`,
    `<h2 style="${STYLE.h3}">${esc(c.emailLabel)}</h2>`,
    `<p style="${STYLE.p}">${link(`mailto:${c.email}`, c.email)}</p>`,
    `<p style="${STYLE.footer}">${esc(LEGAL_LINE)}</p>`,
    `</main>`,
  ].join("\n");
}

/**
 * Inserts the home block into dist/index.html — the fallback for EVERY route,
 * so it is defensive at each step and leaves the file untouched on any doubt:
 *  - exactly one empty <div id="root"></div>, else skip;
 *  - the result minus the inserted block must equal the original bytes, and
 *    everything up to </head> must be unchanged, else skip;
 *  - written to a temp file in dist/ and renamed over index.html.
 */
async function writeHomeShell(app) {
  const tmp = `${TEMPLATE}.home-tmp`;
  try {
    const original = await readFile(TEMPLATE);
    const html = original.toString("utf8");
    if (!Buffer.from(html, "utf8").equals(original)) {
      console.warn(`${LOG} home shell: dist/index.html is not clean UTF-8 — left untouched.`);
      return;
    }
    const EMPTY_ROOT = '<div id="root"></div>';
    const count = html.split(EMPTY_ROOT).length - 1;
    if (count !== 1) {
      console.warn(`${LOG} home shell: expected exactly one ${EMPTY_ROOT}, found ${count} — dist/index.html left untouched.`);
      return;
    }
    const block = wrapStatic(homeRoot(app)) + HOME_GUARD;
    const at = html.indexOf(EMPTY_ROOT) + '<div id="root">'.length;
    const enriched = html.slice(0, at) + block + html.slice(at);

    const headEnd = html.indexOf("</head>");
    const restored = enriched.slice(0, at) + enriched.slice(at + block.length);
    if (
      headEnd === -1 ||
      at <= headEnd ||
      !Buffer.from(restored, "utf8").equals(original) ||
      enriched.slice(0, headEnd) !== html.slice(0, headEnd)
    ) {
      console.warn(`${LOG} home shell: verification failed — dist/index.html left untouched.`);
      return;
    }

    await writeFile(tmp, enriched, "utf8");
    await rename(tmp, TEMPLATE);
    console.log(`${LOG} home shell: added ${Buffer.byteLength(block, "utf8")} bytes of home content to dist/index.html #root.`);
  } catch (e) {
    console.warn(`${LOG} WARNING: home shell failed: ${e?.message ?? e}. dist/index.html left untouched.`);
    try { await unlink(tmp); } catch { /* no temp file */ }
  }
}

async function main() {
  // Every other page first, all from the ORIGINAL shell held in memory…
  const app = await writePages();
  // …then, last, the home content into the shell itself.
  await writeHomeShell(app);
}

main()
  .catch((e) => console.warn(`${LOG} unexpected error: ${e?.message ?? e}. Build continues.`))
  .finally(() => {
    process.exitCode = 0;
  });
