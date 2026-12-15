// Pure helpers and copied page text shared by the build scripts
// (generate-sitemap.mjs, prerender.mjs, generate-llms-txt.mjs). No I/O, no
// network — everything here is unit-tested (src/test/seoStatic.test.ts).
//
// Text rule: every string a static page shows is text the live React page
// shows too. Where the text lives in a src/ module the scripts load that
// module (scripts/lib/appModules.mjs); the few strings that exist only inside
// a page component are copied below with their source, and
// src/test/seoStatic.test.ts fails if a source stops containing them.

export const SITE_URL = "https://maika.ge";

// ── Shared business facts ───────────────────────────────────────────────────

// /contact — every string below is copied VERBATIM from the codebase; the
// source of each is noted. Nothing is reworded, inferred or added: no prices,
// no production times. Change the source, then change it here.
// Used by the /contact and home prerender and by public/llms.txt.
export const CONTACT = {
  h1: "კონტაქტი და შოურუმი",                                   // ContactPage.tsx:112
  // SeoHead.tsx:25-26 (Organization schema description)
  about: "Maika.ge — საქართველოს ცნობილი ბრენდი 15 წლის გამოცდილებით კერვაში, ბეჭდვაში და კასტომ აპარელის წარმოებაში.",
  addressLabel: "მისამართი",                                    // ContactPage.tsx:120
  address: "ა. წერეთლის #2, დინამოს სტადიონი, კარი #10, თბილისი", // ContactPage.tsx:127
  hoursLabel: "სამუშაო საათები",                                // ContactPage.tsx:136
  hours: ["ორშ–პარ 11:00–19:00", "შაბ 11:00–18:00", "კვირა დაკეტილი"], // ContactPage.tsx:138-140
  phoneLabel: "ტელეფონი",                                       // ContactPage.tsx:149
  phones: [                                                     // ContactPage.tsx:21-22
    { display: "+(995 32) 2 05 06 20", tel: "+995322050620" },
    { display: "+995 599 05 08 07", tel: "+995599050807" },
  ],
  emailLabel: "ელფოსტა",                                        // ContactPage.tsx:167
  email: "maika@maika.ge",                                      // ContactPage.tsx:168-169
  mapLabel: "მდებარეობა",                                       // ContactPage.tsx:177
  mapLinkText: "გახსენი Google Maps-ში",                        // ContactPage.tsx:195
  // ContactPage.tsx:14 (MAPS_PLACE_URL)
  mapUrl: "https://www.google.com/maps/place/Maika.ge/@41.7231446,44.7910174,17z/data=!3m1!4b1!4m6!3m5!1s0x404473c7faeeac33:0x51850ad0fd75a99b!8m2!3d41.7231446!4d44.7910174!16s%2Fg%2F11h6g3tpzr",
  socials: [                                                    // labels: ContactBar.tsx aria-labels
    { label: "Facebook", url: "https://www.facebook.com/maika.ge" },       // SeoHead.tsx:36
    { label: "Instagram", url: "https://www.instagram.com/maika.ge_/" },   // SeoHead.tsx:37
    { label: "TikTok", url: "https://www.tiktok.com/@maika.ge" },          // SeoHead.tsx:38
    { label: "WhatsApp", url: "https://wa.me/995599050807" },              // ContactBar.tsx:21,63
  ],
  homeLinkText: "მთავარი გვერდი",                               // ContactPage.tsx:109
};

// ── Page copy that exists only inside a component ───────────────────────────
// Verbatim; seoStatic.test.ts checks each string against its source file.

/**
 * src/pages/CorporatePage.tsx. Its <title> / description, H1 and the SEO text
 * section are NOT copied here: they live in src/lib/corporateCopy.ts
 * (CORPORATE_SEO, CORPORATE_H1, CORPORATE_COPY), which prerender.mjs loads
 * through appModules.mjs. `h1` below is a copy for public/llms.txt only
 * (seoStatic.test.ts checks it equals CORPORATE_H1).
 */
export const CORPORATE = {
  backLabel: "მთავარი გვერდი",
  h1: "მაისურების ბრენდირება კომპანიის ლოგოთი", // corporateCopy.ts CORPORATE_H1
  intro:
    "გთავაზობთ კორპორატიულ მომსახურებას — ბრენდირებული ტანსაცმელი, აქსესუარები და სარეკლამო პროდუქცია თქვენი კომპანიისთვის. ინდივიდუალური მიდგომა ყველა პროექტისთვის.",
  features: ["ხარისხი", "სისწრაფე", "ინდივიდუალური მიდგომა", "კონკურენტული ფასები"],
  cta: "დაგვიკავშირდი",
};

/** src/pages/PortfolioPage.tsx (chip order and count label: lib/portfolioCategories.ts) */
export const PORTFOLIO = {
  title: "ჩვენი ნამუშევრები — დაბეჭდილი მაისურები და ჰუდები | maika.ge",
  description:
    "ჩვენი ნამუშევრები — დაბეჭდილი მაისურები, ჰუდები, სპორტული ფორმები და კორპორატიული შეკვეთები კომპანიების, გუნდებისა და ღონისძიებებისთვის.",
  backLabel: "მთავარი გვერდი",
  h1: "ჩვენი ნამუშევრები",
  intro:
    "ვბეჭდავთ მაისურებს, ჰუდებსა და სპორტულ ფორმებს, ვასრულებთ კორპორატიულ შეკვეთებს კომპანიებისთვის, გუნდებისა და ღონისძიებებისთვის.",
  allLabel: "ყველა",
  altFallback: "Maika.ge პორტფოლიო",
  ctaHeading: "გინდა შენი დიზაინით?",
  createCta: "შექმენი შენი დიზაინი",
  corporateCta: "კორპორატიული შეკვეთა",
};

/** src/pages/ShowroomPage.tsx */
export const SHOWROOM = {
  title: "ვირტუალური შოურუმი — Maika.ge",
  description: "გაიარეთ Maika.ge-ს შოურუმში 360° ვიდეოში, პირდაპირ ბრაუზერიდან.",
  h1: "ვირტუალური შოურუმი",
};

/** src/components/landing/LandingHero.tsx (h1 suffix, lead-time prefix, CTAs) */
export const LANDING_HERO = {
  h1Suffix: " — შენი დიზაინით",
  leadTimePrefix: "მზადდება ",
  uploadCta: "ატვირთე ფოტო",
  chatCta: "იდეა არ გაქვს? მოგვწერე",
  chatHref: "/chat",
};

/** Breadcrumb and brand-list labels on the static landing pages. */
export const LANDING_LABELS = {
  home: "მთავარი",      // the breadcrumb label every prerendered page uses (prerender.mjs)
  brand: "ბრენდი",      // i18n.ts ge config.brand — ProductConfigPanel's brand picker heading
};

/** CatalogGrid / BlogPage heading + subtitle — the same strings the /designs and /blog prerender use. */
export const LIST_PAGES = {
  catalog: { h1: "კატალოგი", intro: "მზა დიზაინები — აირჩიე და დაიბეჭდე ნებისმიერ პროდუქტზე" },
  // lib/blogSeo.ts BLOG_INDEX_H1 / BLOG_INDEX_INTRO (src/test/blogIndex.test.tsx checks they match).
  blog: {
    h1: "maika.ge ბლოგი",
    intro: "რჩევები მაისურებზე და ჰუდებზე ბეჭდვასა და ქარგვაზე, დიზაინსა და შეკვეთაზე — და ჩვენი პარტნიორობები, კოლაბორაციები და ივენთები.",
  },
};

// ── Landing routes ──────────────────────────────────────────────────────────

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Every product landing route App.tsx registers, plus the brand sub-routes
 * that ProductLandingPage accepts as canonical — resolved with the page's own
 * resolveProductSlug / resolveBrandSlug, so a product hidden or a brand removed
 * in catalog.ts drops out here exactly as it 404s / redirects there.
 *
 * @param app  the subset of loadAppModules() this needs
 * @returns {{ path: string, product: string, productSlug: string, brandSlug: string | null, brand: string | null }[]}
 *          products first (LANDING_PRODUCT_SLUGS order), each followed by its brands (BRAND_SLUGS order)
 */
export function landingRoutes({ LANDING_PRODUCT_SLUGS, BRAND_SLUGS, resolveProductSlug, resolveBrandSlug }) {
  const routes = [];
  for (const productSlug of LANDING_PRODUCT_SLUGS) {
    if (!SLUG.test(productSlug)) continue;
    const product = resolveProductSlug(productSlug);
    if (!product) continue;
    routes.push({ path: `/${productSlug}`, product, productSlug, brandSlug: null, brand: null });
    for (const brandSlug of Object.keys(BRAND_SLUGS[product] ?? {})) {
      if (!SLUG.test(brandSlug)) continue;
      const brand = resolveBrandSlug(product, brandSlug);
      if (!brand) continue;
      routes.push({ path: `/${productSlug}/${brandSlug}`, product, productSlug, brandSlug, brand });
    }
  }
  return routes;
}

/**
 * LandingCopySection (src/components/landing/LandingCopySection.tsx) as static
 * HTML: the same h2 / intro / h3 / body / link structure from
 * lib/landingCopy.ts. A section's `priceLead` (the "from" price sentence) is
 * never written — prices exist at runtime only — so the ფასი section starts
 * at its second sentence, as the live page does when no price is available.
 *
 * A section's `bullets` (CORPORATE_COPY) become a <ul> of
 * "<strong>term</strong> — text", as on the live page. Sections without
 * bullets (all of /t-shirt's) produce exactly the markup they always did.
 *
 * @param copy  landingCopyFor(...) result, or CORPORATE_COPY
 * @param h     prerender.mjs's own helpers: esc, link, style (its STYLE)
 */
export function landingCopyHtml(copy, { esc, link, style }, beforeFaqHtml = "") {
  return [
    `<section>`,
    `<h2 style="${style.h2}">${esc(copy.h2)}</h2>`,
    `<p style="${style.p}">${esc(copy.intro)}</p>`,
    ...(copy.images?.length ? [imagesHtml(copy.images, { esc, style })] : []),
    ...copy.sections.map((s) =>
      [
        `<h3 style="${style.h3}">${esc(s.h3)}</h3>`,
        s.body !== undefined ? `<p style="${style.p}">${esc(s.body)}</p>` : "",
        s.bullets?.length
          ? `<ul style="${style.ul}">${s.bullets
              .map((b) => `<li style="${style.li}"><strong>${esc(b.term)}</strong> — ${esc(b.text)}</li>`)
              .join("")}</ul>`
          : "",
        s.link ? `<p style="${style.p}">${link(s.link.href, s.link.label)}</p>` : "",
      ].filter(Boolean).join("\n"),
    ),
    ...(beforeFaqHtml ? [beforeFaqHtml] : []),
    ...(copy.faq?.length
      ? [
          [
            copy.faqHeading ? `<h2 style="${style.h2}">${esc(copy.faqHeading)}</h2>` : "",
            ...copy.faq.map((item) => `<h3 style="${style.h3}">${esc(item.q)}</h3>\n<p style="${style.p}">${esc(item.a)}</p>`),
          ].filter(Boolean).join("\n"),
        ]
      : []),
    `</section>`,
  ].join("\n");
}

/**
 * Photos (lib/landingCopy.ts / lib/serviceCopy.ts `images`): same src, alt
 * and pixel size as the live page, lazy-loaded.
 */
export function imagesHtml(images, { esc, style }) {
  return `<p style="${style.p}">${images
    .map(
      (img) =>
        `<img src="${esc(img.src)}" alt="${esc(img.alt)}" width="${esc(img.width)}" height="${esc(img.height)}" loading="lazy" decoding="async" style="${style.inlineImg ?? ""}">`,
    )
    .join(" ")}</p>`;
}

/**
 * The "ბეჭდვის სერვისები" block (components/PrintServicesLinks.tsx) as static
 * HTML: heading + the service links (lib/serviceRouteSlugs.ts SERVICE_LINKS),
 * minus the page's own URL.
 *
 * @param services  { heading, links } — PRINT_SERVICES_HEADING / SERVICE_LINKS
 * @param h         prerender.mjs's own helpers: esc, link, style (its STYLE)
 * @param exclude   the current page's path, left out
 */
export function printServicesHtml(services, { esc, link, style }, exclude) {
  const links = (services?.links ?? []).filter((l) => l.href !== exclude);
  if (links.length === 0) return "";
  return `<nav>\n<h2 style="${style.h3}">${esc(services.heading)}</h2>\n<ul style="${style.ul}">${links
    .map((l) => `<li style="${style.li}">${link(l.href, l.label)}</li>`)
    .join("")}</ul>\n</nav>`;
}

// ── Blog ────────────────────────────────────────────────────────────────────

const INTERNAL_HREF = (href) => typeof href === "string" && href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/\\");
const EXTERNAL_HREF = (href) => typeof href === "string" && /^https?:\/\//i.test(href);
const ZERO_WIDTH = /\u200b|\u200c|\u200d|\ufeff/g;

/**
 * One line of markdown inline text → escaped HTML. Links: an internal href
 * ("/dtf-bechdva") becomes a crawlable <a href> through `link` (as the live
 * MarkdownView's react-router <Link>); an http(s) href becomes an external
 * <a> (new tab, as MarkdownView); any other scheme keeps only its text.
 * Images are dropped; emphasis / code markers are stripped. Every text node
 * and attribute is escaped — no markup from the source passes through.
 */
export function markdownInlineHtml(text, { esc, link, style }) {
  const clean = (t) => esc(String(t).replace(/[*_`~]+/g, "").replace(ZERO_WIDTH, ""));
  const out = [];
  const re = /(!?)\[([^\]]*)\]\(\s*<?([^)\s>]*)>?(?:\s+"[^"]*")?\s*\)/g;
  const src = String(text ?? "");
  let last = 0;
  let m;
  while ((m = re.exec(src))) {
    out.push(clean(src.slice(last, m.index)));
    last = m.index + m[0].length;
    if (m[1]) continue; // image
    const label = String(m[2]).replace(/[*_`~]+/g, "").replace(ZERO_WIDTH, "").trim();
    const href = m[3];
    if (INTERNAL_HREF(href) && label) out.push(link(href, label));
    else if (EXTERNAL_HREF(href) && label)
      out.push(`<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" style="${style.a}">${esc(label)}</a>`);
    else out.push(esc(label));
  }
  out.push(clean(src.slice(last)));
  return out.join("").trim();
}

/**
 * Blog markdown → static HTML for crawlers: headings (an "#" becomes <h2> —
 * the page owns the single <h1>), paragraphs, bullet / numbered lists, links
 * (markdownInlineHtml). Images, embeds and tables are left out.
 */
export function markdownHtml(md, h) {
  const { style } = h;
  const inline = (s) => markdownInlineHtml(s, h);
  const html = [];
  let para = [];
  let list = null; // { tag, items }
  const flushPara = () => {
    const lines = para.map(inline).filter(Boolean);
    if (lines.length) html.push(`<p style="${style.p}">${lines.join("<br>")}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list?.items.length) {
      const ulStyle = list.tag === "ol" ? style.ul.replace("list-style:disc", "list-style:decimal") : style.ul;
      html.push(`<${list.tag} style="${ulStyle}">${list.items.map((i) => `<li style="${style.li}">${i}</li>`).join("")}</${list.tag}>`);
    }
    list = null;
  };
  for (const raw of String(md ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.replace(ZERO_WIDTH, "").trimEnd();
    if (line.trim() === "") { flushPara(); flushList(); continue; }
    const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      flushPara(); flushList();
      const level = Math.min(Math.max(heading[1].length, 2), 6);
      const text = inline(heading[2]);
      if (text) html.push(`<h${level} style="${level === 2 ? style.h2 : style.h3}">${text}</h${level}>`);
      continue;
    }
    if (/^\s{0,3}(?:[-*_]\s*){3,}$/.test(line)) { flushPara(); flushList(); continue; } // hr
    const item = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (item) {
      flushPara();
      const tag = item[1] ? "ul" : "ol";
      if (list && list.tag !== tag) flushList();
      if (!list) list = { tag, items: [] };
      const text = inline(item[3]);
      if (text) list.items.push(text);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) continue; // table row
    flushList();
    para.push(line.replace(/^\s*>\s?/, ""));
  }
  flushPara(); flushList();
  return html.join("\n");
}

/**
 * /blog as static HTML, in BlogPage's order: h1, intro, then each section
 * (lib/blogSeo.ts blogIndexSections — "სტატიები და რჩევები" first, then
 * "პარტნიორობები და კოლაბორაციები") as <h2> + one card per post: cover
 * (lazy, explicit size, alt = title) linked to the post, title link, excerpt,
 * date. Every link is a crawlable <a href>.
 *
 * @param sections  [{ heading, posts }] — blogIndexSections(...)
 * @param h         prerender.mjs's helpers: esc, link, style
 * @param opts      { h1, intro, coverFor(post) → src | null, cover: {width,height}, dateOf(post) → { iso, text }, excerptOf(post) → string }
 */
export function blogIndexHtml(sections, { esc, link, style }, { h1, intro, coverFor, cover, dateOf, excerptOf }) {
  const card = (p) => {
    const href = `/blog/${p.slug}`;
    const src = coverFor(p);
    const date = dateOf(p);
    const summary = excerptOf(p);
    return [
      `<article style="${style.card ?? ""}">`,
      src
        ? `<a href="${esc(href)}"><img src="${esc(src)}" alt="${esc(p.title_ka)}" width="${esc(cover.width)}" height="${esc(cover.height)}" loading="lazy" decoding="async" style="${style.cardImg ?? style.img ?? ""}"></a>`
        : "",
      `<h3 style="${style.h3}">${link(href, p.title_ka)}</h3>`,
      summary ? `<p style="${style.p}">${esc(summary)}</p>` : "",
      date?.text ? `<p style="${style.meta ?? ""}"><time datetime="${esc(date.iso)}">${esc(date.text)}</time></p>` : "",
      `</article>`,
    ].filter(Boolean).join("\n");
  };
  return [
    `<main style="${style.main}">`,
    `<nav style="${style.nav}">${link("/", "მთავარი")}</nav>`,
    `<h1 style="${style.h1}">${esc(h1)}</h1>`,
    `<p style="${style.p}">${esc(intro)}</p>`,
    ...sections.map((s) => [`<section>`, `<h2 style="${style.h2}">${esc(s.heading)}</h2>`, ...s.posts.map(card), `</section>`].join("\n")),
    `</main>`,
  ].join("\n");
}

/** "სხვა სტატიები" — up to 3 other posts as plain links (BlogPostPage). */
export function otherPostsHtml(heading, posts, { esc, link, style }) {
  if (!posts?.length) return "";
  return `<nav>\n<h2 style="${style.h3}">${esc(heading)}</h2>\n<ul style="${style.ul}">${posts
    .map((p) => `<li style="${style.li}">${link(`/blog/${p.slug}`, p.title_ka)}</li>`)
    .join("")}</ul>\n</nav>`;
}

/**
 * /blog/:slug as static HTML, in BlogPostPage's order: breadcrumb nav, cover,
 * h1, date, body, "ბეჭდვის სერვისები", "სხვა სტატიები". Head values and
 * JSON-LD come from lib/blogSeo.ts (the same builders the live page uses).
 *
 * @param p          the blog_posts row
 * @param coverUrl   public cover URL or null
 * @param app        loadAppModules() result (blogPostTitle, blogPostSchemas, …)
 * @param h          prerender.mjs's helpers: esc, link, style
 * @param extra      { servicesHtml, others } — others: rows for "სხვა სტატიები"
 * @returns {{ title: string, description: string, jsonLd: object[], rootHtml: string }}
 */
export function blogPostPage(p, coverUrl, app, h, { servicesHtml = "", others = [] } = {}) {
  const { esc, link, style } = h;
  const date = String(app.blogPostDate(p) ?? "").slice(0, 10);
  return {
    title: app.blogPostTitle(p.title_ka),
    description: app.blogPostDescription(p),
    jsonLd: app.blogPostSchemas(p, coverUrl),
    rootHtml: [
      `<main style="${style.main}">`,
      `<nav style="${style.nav}">${link("/", "მთავარი")} › ${link("/blog", "ბლოგი")}</nav>`,
      `<article>`,
      coverUrl ? `<img src="${esc(coverUrl)}" alt="${esc(p.title_ka)}" style="${style.img}">` : "",
      `<h1 style="${style.h1}">${esc(p.title_ka)}</h1>`,
      date ? `<p style="${style.meta}"><time datetime="${esc(date)}">${esc(date)}</time></p>` : "",
      markdownHtml(p.body_md, h),
      `</article>`,
      servicesHtml,
      otherPostsHtml(app.BLOG_OTHER_POSTS_HEADING, others, h),
      `<p style="${style.footer}">${link("/blog", "ყველა სტატია")} · ${link("/", "Maika.ge მთავარი")}</p>`,
      `</main>`,
    ].filter(Boolean).join("\n"),
  };
}

/**
 * /corporate as static HTML: <title> / description from CORPORATE_SEO, the
 * Service / FAQPage / BreadcrumbList JSON-LD (CORPORATE_SCHEMAS), and a
 * #root that follows CorporatePage's order — back link, h1, intro, the four
 * feature labels, the SEO text section (CORPORATE_COPY), then the CTA. The
 * CTA opens an inquiry form on the live page; here it links to /contact.
 *
 * @param app   { CORPORATE_SEO, CORPORATE_COPY } from src/lib/corporateCopy.ts
 * @param h     prerender.mjs's own helpers: esc, link, style (its STYLE)
 * @param servicesHtml  the "ბეჭდვის სერვისები" block (printServicesHtml), last in <main>
 * @param corporateWork corporateWorkHtml(...) — partner names + work gallery, before the FAQ
 * @returns {{ title: string, description: string, jsonLd: object[], rootHtml: string }}
 */
export function corporatePage({ CORPORATE_SEO, CORPORATE_COPY, CORPORATE_SCHEMAS }, { esc, link, style }, servicesHtml = "", corporateWork = "") {
  const c = CORPORATE;
  return {
    title: CORPORATE_SEO.title,
    description: CORPORATE_SEO.description,
    jsonLd: CORPORATE_SCHEMAS ?? [],
    rootHtml: [
      `<main style="${style.main}">`,
      `<nav style="${style.nav}">${link("/", c.backLabel)}</nav>`,
      `<h1 style="${style.h1}">${esc(c.h1)}</h1>`,
      `<p style="${style.p}">${esc(c.intro)}</p>`,
      `<ul style="${style.ul}">${c.features.map((f) => `<li style="${style.li}">${esc(f)}</li>`).join("")}</ul>`,
      landingCopyHtml(CORPORATE_COPY, { esc, link, style }, corporateWork),
      `<p style="${style.footer}">${link("/contact", c.cta)}</p>`,
      servicesHtml,
      `</main>`,
    ].filter(Boolean).join("\n"),
  };
}

// ── Corporate work gallery + partners ───────────────────────────────────────

/**
 * components/CorporateWorkGallery.tsx as static HTML, for /corporate and
 * /korporatiuli-sachukrebi (before the FAQ): the partner names
 * (lib/corporateWork.ts CORPORATE_PARTNERS, a list labelled
 * "ვისთან ვთანამშრომლობთ"), then — when there are photos — the h2, the intro,
 * the square photo grid (lazy, explicit 400×400) and the crawlable link to
 * /portfolio. No photos (fetch failed / none match): the partner list only,
 * as on the live page.
 *
 * @param w      { CORPORATE_WORK_COPY, CORPORATE_PARTNERS, CORPORATE_PARTNERS_HEADING,
 *                 CORPORATE_WORK_TILE, CORPORATE_WORK_SIZES } from lib/corporateWork.ts
 * @param images corporateWorkImage(...) results, in order ({ src, srcSet, alt })
 * @param h      prerender.mjs's own helpers: esc, link, style (its STYLE)
 */
export function corporateWorkHtml(w, images, { esc, link, style }) {
  const tile = w.CORPORATE_WORK_TILE;
  const partners =
    `<ul aria-label="${esc(w.CORPORATE_PARTNERS_HEADING)}" style="${style.chips ?? style.ul}">` +
    w.CORPORATE_PARTNERS.map((name) => `<li style="${style.chip ?? style.li}">${esc(name)}</li>`).join("") +
    `</ul>`;
  const gallery = images?.length
    ? [
        `<section data-corporate-work="">`,
        `<h2 style="${style.h2}">${esc(w.CORPORATE_WORK_COPY.heading)}</h2>`,
        `<p style="${style.p}">${esc(w.CORPORATE_WORK_COPY.intro)}</p>`,
        `<ul style="${style.gallery ?? style.ul}">\n` +
          images
            .map(
              (img) =>
                `<li><img src="${esc(img.src)}" srcset="${esc(img.srcSet)}" sizes="${esc(w.CORPORATE_WORK_SIZES)}" alt="${esc(img.alt)}" width="${tile}" height="${tile}" loading="lazy" decoding="async" style="${style.squareImg ?? ""}"></li>`,
            )
            .join("\n") +
          `\n</ul>`,
        `<p style="${style.p}">${link(w.CORPORATE_WORK_COPY.allLink.href, w.CORPORATE_WORK_COPY.allLink.label)}</p>`,
        `</section>`,
      ].join("\n")
    : "";
  return [partners, gallery].filter(Boolean).join("\n");
}

// ── Service pages ───────────────────────────────────────────────────────────

/**
 * /maisurebze-bechdva, /sportuli-formebi as static HTML: pages/ServicePage's
 * structure, in its order — breadcrumb, h1, intro, the hero links, the choice
 * cards (page.choices, a <ul> of exact-anchor links), every
 * section (h2, body, bullet list "<strong>term</strong> — text", numbered
 * steps, note, links), the FAQ (h2 + h3/p per Q&A) and the CTA block. Every
 * string comes from lib/serviceCopy.ts (loaded through appModules.mjs); the
 * prices in it are read from pricing.ts there, as on the live page.
 *
 * @param page  a ServicePageCopy (lib/serviceCopy.ts)
 * @param h     prerender.mjs's own helpers: esc, link, style (its STYLE)
 * @param servicesHtml  the "ბეჭდვის სერვისები" block (printServicesHtml), last in <main>
 * @param corporateWork corporateWorkHtml(...) on /korporatiuli-sachukrebi, before the FAQ
 */
/**
 * A service section's table (lib/serviceCopy.ts ServiceTable — e.g. the price
 * table on /maisurebze-bechdva): a real <table> with a header row, every cell
 * as plain text, the same cells the live page renders.
 */
export function serviceTableHtml(table, { esc, style }) {
  const th = style.th ?? "";
  const td = style.td ?? "";
  return [
    `<table style="${style.table ?? ""}">`,
    `<thead><tr>${table.head.map((h) => `<th scope="col" style="${th}">${esc(h)}</th>`).join("")}</tr></thead>`,
    `<tbody>${table.rows.map((row) => `<tr>${row.map((c) => `<td style="${td}">${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody>`,
    `</table>`,
  ].join("");
}

/**
 * A service section's real-work photo gallery (lib/serviceCopy.ts
 * ServiceSection.gallery — the kit photos on /fekhburtis-formebi and
 * /kalatburtis-formebi): a <ul> of <img> tags with the live page's src
 * (absolute path), Georgian alt, width / height, lazy-loaded; 4:5 tiles.
 */
export function serviceGalleryHtml(images, { esc, style }) {
  return (
    `<ul data-service-gallery="" style="${style.gallery ?? style.ul}">\n` +
    images
      .map(
        (img) =>
          `<li><img src="${esc(img.src)}" alt="${esc(img.alt)}" width="${esc(img.width)}" height="${esc(img.height)}" loading="lazy" decoding="async" style="${style.portraitImg ?? ""}"></li>`,
      )
      .join("\n") +
    `\n</ul>`
  );
}

export function servicePageHtml(page, { esc, link, style }, servicesHtml = "", corporateWork = "", navHtml = null) {
  const links = (list) => `<p style="${style.p}">${list.map((l) => link(l.href, l.label)).join(" · ")}</p>`;
  return [
    `<main style="${style.main}">`,
    navHtml ?? `<nav style="${style.nav}">${link("/", LANDING_LABELS.home)} › ${esc(page.name)}</nav>`,
    `<h1 style="${style.h1}">${esc(page.h1)}</h1>`,
    `<p style="${style.p}">${esc(page.intro)}</p>`,
    page.heroLinks?.length ? links(page.heroLinks) : "",
    page.choices?.length
      ? `<ul style="${style.ul}">${page.choices
          .map((c) => `<li style="${style.li}"><strong>${link(c.href, c.label)}</strong> — ${esc(c.text)}</li>`)
          .join("")}</ul>`
      : "",
    page.images?.length ? imagesHtml(page.images, { esc, style }) : "",
    ...page.sections.map((s) =>
      [
        s.id ? `<section id="${esc(s.id)}">` : `<section>`,
        `<h2 style="${style.h2}">${esc(s.h2)}</h2>`,
        s.body !== undefined ? `<p style="${style.p}">${esc(s.body)}</p>` : "",
        s.table?.rows?.length ? serviceTableHtml(s.table, { esc, style }) : "",
        s.gallery?.length ? serviceGalleryHtml(s.gallery, { esc, style }) : "",
        s.bullets?.length
          ? `<ul style="${style.ul}">${s.bullets
              .map((b) => `<li style="${style.li}"><strong>${esc(b.term)}</strong> — ${esc(b.text)}</li>`)
              .join("")}</ul>`
          : "",
        s.steps?.length
          ? `<ol style="${style.ul.replace("list-style:disc", "list-style:decimal")}">${s.steps
              .map((step) => `<li style="${style.li}">${esc(step)}</li>`)
              .join("")}</ol>`
          : "",
        s.note !== undefined ? `<p style="${style.p}">${esc(s.note)}</p>` : "",
        s.links?.length ? links(s.links) : "",
        `</section>`,
      ].filter(Boolean).join("\n"),
    ),
    corporateWork,
    [
      `<section>`,
      `<h2 style="${style.h2}">${esc(page.faqHeading)}</h2>`,
      ...page.faq.map((item) => `<h3 style="${style.h3}">${esc(item.q)}</h3>\n<p style="${style.p}">${esc(item.a)}</p>`),
      `</section>`,
    ].join("\n"),
    [
      `<section>`,
      `<h2 style="${style.h2}">${esc(page.cta.h2)}</h2>`,
      `<p style="${style.p}">${esc(page.cta.body)}</p>`,
      links(page.cta.links),
      `</section>`,
    ].join("\n"),
    servicesHtml,
    `</main>`,
  ].filter(Boolean).join("\n");
}

/** Sitemap entries for the service pages: same weight as a product route. */
export function serviceSitemapEntries(pages) {
  return pages.map((p) => ({ loc: `${SITE_URL}${p.path}`, priority: "0.8", changefreq: "monthly" }));
}

// ── Sitemap ─────────────────────────────────────────────────────────────────

/** Same priorities / changefreq as the sitemap edge function's product-routes block. */
export function landingSitemapEntries(routes) {
  return routes.map((r) => ({
    loc: `${SITE_URL}${r.path}`,
    priority: r.brandSlug ? "0.7" : "0.8",
    changefreq: "monthly",
  }));
}

const XML_ESCAPE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const xmlEsc = (s) => String(s).replace(/[&<>"']/g, (c) => XML_ESCAPE[c]);
const xmlUnesc = (s) =>
  String(s).replace(/&(amp|lt|gt|quot|apos);/g, (_, n) => ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" })[n]);

/** Every <loc> in a sitemap, unescaped, in document order. */
export function sitemapLocs(xml) {
  return [...String(xml).matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g)].map((m) => xmlUnesc(m[1]));
}

/**
 * Appends the entries whose loc the sitemap does not already list, just before
 * </urlset>. Existing entries are left byte-for-byte as they are (the edge
 * function stays the source of truth for them); duplicates among `entries`
 * are added once. Returns the xml unchanged when nothing is missing or when
 * there is no </urlset> to append before.
 *
 * @returns {{ xml: string, added: string[] }}
 */
export function mergeSitemapEntries(xml, entries) {
  const have = new Set(sitemapLocs(xml));
  const added = [];
  const blocks = [];
  for (const e of entries) {
    if (have.has(e.loc)) continue;
    have.add(e.loc);
    added.push(e.loc);
    blocks.push(
      `  <url>\n    <loc>${xmlEsc(e.loc)}</loc>\n    <changefreq>${xmlEsc(e.changefreq)}</changefreq>\n    <priority>${xmlEsc(e.priority)}</priority>\n  </url>\n`,
    );
  }
  const end = String(xml).lastIndexOf("</urlset>");
  if (blocks.length === 0 || end === -1) return { xml, added: end === -1 ? [] : added };
  return { xml: xml.slice(0, end) + blocks.join("") + xml.slice(end), added };
}

// ── FAQ ─────────────────────────────────────────────────────────────────────

/**
 * A money amount: the lari sign, or a number followed by "ლარ…" / "GEL".
 * Landing pages, /corporate and llms.txt must not carry one (their prices
 * are computed by pricing.ts at runtime). The /faq page is the exception: its
 * prices are read from pricing.ts at build time (see faqPageHtml).
 */
export function containsPrice(text) {
  return /₾|\d\s*(?:ლარ|GEL\b)/i.test(String(text ?? ""));
}

/**
 * /faq #root — FaqPage's back link, heading, intro and EVERY Q&A, grouped as
 * on the page (h2 = group heading, h3 = question, p = answer). The FAQ's
 * prices are not typed anywhere: faqContent.ts reads them from pricing.ts /
 * fees.ts, so the static page quotes exactly what the live page and the
 * checkout show. The FAQPage JSON-LD comes from faqContent.ts faqPageSchema,
 * the builder FaqPage.tsx uses.
 *
 * After the Q&As, when given, the "სერვისები" links block FaqPage shows
 * (lib/serviceRouteSlugs.ts SERVICES_HEADING / SERVICE_LINKS).
 *
 * @param page      FAQ_PAGE
 * @param groups    FAQ_GROUPS
 * @param h         prerender.mjs's own helpers: esc, link, style (its STYLE)
 * @param services  optional { heading, links }
 */
export function faqPageHtml(page, groups, { esc, link, style }, services) {
  return [
    `<main style="${style.main}">`,
    `<nav style="${style.nav}">${link("/", page.backLabel)}</nav>`,
    `<h1 style="${style.h1}">${esc(page.h1)}</h1>`,
    `<p style="${style.p}">${esc(page.intro)}</p>`,
    ...groups.map((g) =>
      [
        `<section>`,
        `<h2 style="${style.h2}">${esc(g.heading)}</h2>`,
        ...g.items.map(
          (item) =>
            `<h3 style="${style.h3}">${esc(item.q)}</h3>\n<p style="${style.p}">${esc(item.a)}</p>` +
            (item.link ? `\n<p style="${style.p}">${link(item.link.href, item.link.label)}</p>` : ""),
        ),
        `</section>`,
      ].join("\n"),
    ),
    ...(services?.links?.length
      ? [
          `<nav>\n<h2 style="${style.h2}">${esc(services.heading)}</h2>\n<ul style="${style.ul}">${services.links
            .map((l) => `<li style="${style.li}">${link(l.href, l.label)}</li>`)
            .join("")}</ul>\n</nav>`,
        ]
      : []),
    `</main>`,
  ].join("\n");
}

/** JSON for an inline <script type="application/ld+json">: no "</script>" breakout. */
export function jsonLdText(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

/**
 * The page's data for the live app, so /blog/:slug and /design/:slug render
 * real content on first paint instead of a spinner while Supabase answers
 * (lib/pagePreload.ts reads it). Googlebot's renderer snapshots the page; a
 * spinner + default title on every post/design made them look identical and
 * Google folded them into one canonical. Same escaping as JSON-LD.
 */
export const PAGE_PRELOAD_ID = "page-preload";
export function preloadScript(kind, slug, data) {
  return `<script id="${PAGE_PRELOAD_ID}" type="application/json">${jsonLdText({ kind, slug, data })}</script>`;
}

// ── llms.txt ────────────────────────────────────────────────────────────────

/**
 * public/llms.txt (https://llmstxt.org): what Maika.ge is, what it makes,
 * where and when, how to reach it, and the main URLs. Every fact is a string
 * the site already shows — CONTACT (the /contact page), the landing titles and
 * description tail (lib/landingSeo.ts), the corporate / portfolio / FAQ copy.
 * No prices.
 *
 * @param input.routes       landingRoutes(...) — products only are listed
 * @param input.productKa    (product) => Georgian product label
 * @param input.landingSeo   lib/landingSeo.ts
 * @param input.servicesKa   LANDING_TAIL_KA — photo / text / AI design, DTF, lead time, showroom, delivery
 * @param input.faqPage      FAQ_PAGE
 * @param input.servicePages lib/serviceCopy.ts SERVICE_PAGE_LIST (optional)
 */
export function buildLlmsTxt({ routes, productKa, landingSeo, servicesKa, faqPage, servicePages = [], enPages = [] }) {
  const c = CONTACT;
  const brandSuffix = " | maika.ge";
  const products = routes.filter((r) => !r.brandSlug);
  const lines = [
    "# Maika.ge",
    "",
    `> ${c.about}`,
    "",
    "## ბეჭდვა შენი დიზაინით",
    "",
    servicesKa,
    "",
    ...products.map((r) => {
      const title = landingSeo(r.product, productKa(r.product), null).title;
      return `- [${title.endsWith(brandSuffix) ? title.slice(0, -brandSuffix.length) : title}](${SITE_URL}${r.path})`;
    }),
    "",
    ...(servicePages.length
      ? ["## სერვისები", "", ...servicePages.map((p) => `- [${p.h1}](${SITE_URL}${p.path}): ${p.seo.description}`), ""]
      : []),
    // English pages (lib/enPages.ts): for assistants answering in English.
    ...(enPages.length
      ? ["## In English", "", ...enPages.map((p) => `- [${p.h1}](${SITE_URL}${p.path}): ${p.seo.description}`), ""]
      : []),
    `## ${CORPORATE.h1}`,
    "",
    CORPORATE.intro,
    "",
    `- [${CORPORATE.h1}](${SITE_URL}/corporate)`,
    "",
    `## ${c.addressLabel}`,
    "",
    c.address,
    "",
    `- [${c.mapLinkText}](${c.mapUrl})`,
    "",
    `## ${c.hoursLabel}`,
    "",
    ...c.hours.map((h) => `- ${h}`),
    "",
    `## ${c.phoneLabel}`,
    "",
    ...c.phones.map((p) => `- ${p.display}`),
    "",
    `## ${c.emailLabel}`,
    "",
    `- ${c.email}`,
    "",
    "## ბმულები",
    "",
    `- [${c.h1}](${SITE_URL}/contact)`,
    `- [${faqPage.h1}](${SITE_URL}/faq): ${faqPage.intro}`,
    `- [${PORTFOLIO.h1}](${SITE_URL}/portfolio): ${PORTFOLIO.intro}`,
    `- [${LIST_PAGES.catalog.h1}](${SITE_URL}/designs): ${LIST_PAGES.catalog.intro}`,
    `- [${LIST_PAGES.blog.h1}](${SITE_URL}/blog): ${LIST_PAGES.blog.intro}`,
    ...c.socials.map((s) => `- [${s.label}](${s.url})`),
    "",
  ];
  return lines.join("\n");
}
