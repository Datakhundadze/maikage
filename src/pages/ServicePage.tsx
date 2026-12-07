import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { ArrowLeft } from "lucide-react";
import SeoHead, { SITE_URL } from "@/components/SeoHead";
import NotFound from "@/pages/NotFound";
import PrintServicesLinks from "@/components/PrintServicesLinks";
import CorporateWorkGallery from "@/components/CorporateWorkGallery";
import PortfolioLightbox from "@/components/PortfolioLightbox";
import { CORPORATE_WORK_PATHS } from "@/lib/corporateWork";
import {
  SERVICE_PAGES,
  serviceSchemas,
  type ServiceImage,
  type ServiceLink,
  type ServicePageCopy,
} from "@/lib/serviceCopy";
import type { ServicePageSlug } from "@/lib/serviceRouteSlugs";
import { EN_PATH_FOR_KA, EN_SWITCH_LABEL } from "@/lib/enPages";

// Service landing pages (/maisurebze-bechdva, /sportuli-formebi, …). Purely
// presentational: every string, the title / description and the JSON-LD come
// from lib/serviceCopy.ts — the same data the static prerender writes to
// dist/<slug>/index.html (scripts/lib/seo.mjs servicePageHtml), so the text a
// crawler gets before JS and the live page are the same, in the same order.
// Palette: CorporatePage / FaqPage's own (bg-white / dark:bg-[#0a0a0a]).

const linkClass =
  "font-medium text-gray-900 dark:text-white underline underline-offset-2 hover:text-amber-500 transition-colors";

function AnyLink({ link, className = linkClass }: { link: ServiceLink; className?: string }) {
  if (link.href.startsWith("/")) {
    return (
      <Link to={link.href} className={className}>
        {link.label}
      </Link>
    );
  }
  const external = link.href.startsWith("http");
  return (
    <a
      href={link.href}
      className={className}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {link.label}
    </a>
  );
}

function LinkRow({ links }: { links: ServiceLink[] }) {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1">
      {links.map((l) => (
        <AnyLink key={l.href + l.label} link={l} />
      ))}
    </p>
  );
}

/**
 * A section's real-work photos (ServiceSection.gallery): 4:5 tiles, 2 across
 * on a phone, 4 from md up; a tap opens the /portfolio viewer on that photo.
 * The prerender (scripts/lib/seo.mjs serviceGalleryHtml) writes the same
 * <img> tags — src, alt, width, height — without the buttons.
 */
function ServiceGallery({ images }: { images: ServiceImage[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className={`grid gap-3 ${images.length >= 4 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-2"}`}>
        {images.map((img, i) => (
          <li key={img.src}>
            <button
              type="button"
              onClick={() => setOpen(i)}
              className="group block w-full overflow-hidden rounded-xl bg-gray-100 dark:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <img
                src={img.src}
                alt={img.alt}
                width={img.width}
                height={img.height}
                loading="lazy"
                decoding="async"
                className="block w-full h-auto aspect-[4/5] object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </button>
          </li>
        ))}
      </ul>
      <PortfolioLightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />
    </>
  );
}

function ServicePageView({ page }: { page: ServicePageCopy }) {
  const { hash } = useLocation();
  // The route is lazy-loaded: on /maisurebze-bechdva#prices the browser's own
  // hash scroll fires before the section exists. Re-scroll once rendered.
  useEffect(() => {
    if (!hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: "start" });
  }, [hash]);

  return (
    <div className="min-h-screen bg-white dark:bg-[#0a0a0a] text-gray-900 dark:text-white">
      <SeoHead
        title={page.seo.title}
        description={page.seo.description}
        url={`${SITE_URL}${page.path}`}
        schemas={serviceSchemas(page)}
      />
      {/* hreflang ↔ the /en twin (lib/enPages.ts); same tags in the static file. */}
      {EN_PATH_FOR_KA[page.path] && (
        <Helmet>
          <link rel="alternate" hrefLang="ka" href={`${SITE_URL}${page.path}`} />
          <link rel="alternate" hrefLang="en" href={`${SITE_URL}${EN_PATH_FOR_KA[page.path]}`} />
          <link rel="alternate" hrefLang="x-default" href={`${SITE_URL}${page.path}`} />
        </Helmet>
      )}
      <main className="max-w-3xl mx-auto px-4 py-12">
        <nav aria-label="breadcrumb" className="mb-8 flex items-center justify-between text-sm text-gray-500 dark:text-white/40">
          <Link to="/" className="inline-flex items-center gap-2 hover:text-gray-900 dark:hover:text-white transition-colors">
            <ArrowLeft className="h-4 w-4" />
            მთავარი
          </Link>
          {EN_PATH_FOR_KA[page.path] && (
            <Link to={EN_PATH_FOR_KA[page.path]} lang="en" className="hover:text-gray-900 dark:hover:text-white transition-colors">
              {EN_SWITCH_LABEL}
            </Link>
          )}
        </nav>

        <h1 className="text-3xl font-bold mb-4">{page.h1}</h1>
        <p className="text-gray-600 dark:text-white/60 leading-relaxed mb-6">{page.intro}</p>
        <div className="mb-10 flex flex-wrap gap-3">
          {page.heroLinks.map((l, i) => (
            <AnyLink
              key={l.href + l.label}
              link={l}
              className={
                i === 0
                  ? "inline-flex items-center rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-semibold px-5 py-2.5 text-sm transition-colors"
                  : "inline-flex items-center rounded-xl border border-gray-300 dark:border-white/20 hover:border-amber-500 font-semibold px-5 py-2.5 text-sm transition-colors"
              }
            />
          ))}
        </div>

        {page.images && page.images.length > 0 && (
          <div className="mb-10 grid grid-cols-2 gap-4">
            {page.images.map((img) => (
              <img
                key={img.src}
                src={img.src}
                alt={img.alt}
                width={img.width}
                height={img.height}
                loading="lazy"
                decoding="async"
                className="w-full h-auto rounded-2xl bg-gray-100 dark:bg-white/5 object-contain"
              />
            ))}
          </div>
        )}

        <div className="space-y-8 text-sm leading-relaxed text-gray-600 dark:text-white/60">
          {page.sections.map((s) => (
            <section key={s.h2} id={s.id} className="space-y-3 scroll-mt-20">
              <h2 className="text-xl font-bold leading-snug text-gray-900 dark:text-white">{s.h2}</h2>
              {s.body !== undefined && <p>{s.body}</p>}
              {s.table && s.table.rows.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-gray-300 dark:border-white/20">
                        {s.table.head.map((h) => (
                          <th key={h} scope="col" className="py-2 pr-4 font-semibold text-gray-900 dark:text-white">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {s.table.rows.map((row) => (
                        <tr key={row.join("|")} className="border-b border-gray-200 dark:border-white/10">
                          {row.map((cell, i) => (
                            <td key={i} className={`py-2 pr-4 ${i === 0 ? "text-gray-900 dark:text-white" : ""}`}>
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {s.gallery && s.gallery.length > 0 && <ServiceGallery images={s.gallery} />}
              {s.bullets && s.bullets.length > 0 && (
                <ul className="list-disc space-y-1 pl-5">
                  {s.bullets.map((b) => (
                    <li key={b.term}>
                      <strong className="font-semibold text-gray-900 dark:text-white">{b.term}</strong> — {b.text}
                    </li>
                  ))}
                </ul>
              )}
              {s.steps && s.steps.length > 0 && (
                <ol className="list-decimal space-y-1 pl-5">
                  {s.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              )}
              {s.note !== undefined && <p>{s.note}</p>}
              {s.links && s.links.length > 0 && <LinkRow links={s.links} />}
            </section>
          ))}

          {/* /korporatiuli-sachukrebi: partner names + corporate work gallery
              before the FAQ (same block in the prerendered file). */}
          {CORPORATE_WORK_PATHS.includes(page.path) && <CorporateWorkGallery />}

          <section className="space-y-4">
            <h2 className="text-xl font-bold leading-snug text-gray-900 dark:text-white">{page.faqHeading}</h2>
            {page.faq.map((item) => (
              <div key={item.q} className="space-y-1">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">{item.q}</h3>
                <p>{item.a}</p>
              </div>
            ))}
          </section>

          <section className="space-y-3 rounded-2xl border border-gray-200 dark:border-white/10 p-6">
            <h2 className="text-xl font-bold leading-snug text-gray-900 dark:text-white">{page.cta.h2}</h2>
            <p>{page.cta.body}</p>
            <LinkRow links={page.cta.links} />
          </section>
        </div>

        {/* Related services (same block in the prerendered file). */}
        <PrintServicesLinks excludeHref={page.path} />
      </main>
    </div>
  );
}

export default function ServicePage({ slug }: { slug: ServicePageSlug }) {
  const page = Object.prototype.hasOwnProperty.call(SERVICE_PAGES, slug) ? SERVICE_PAGES[slug] : undefined;
  if (!page) return <NotFound />;
  return <ServicePageView page={page} />;
}
