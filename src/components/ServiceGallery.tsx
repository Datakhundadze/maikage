import { useState } from "react";
import PortfolioLightbox, { type PortfolioLightboxLabels } from "@/components/PortfolioLightbox";
import type { ServiceImage } from "@/lib/serviceCopy";

/**
 * A section's real-work photos (ServiceSection.gallery) on a service page
 * (pages/ServicePage.tsx) or its English twin (pages/EnPage.tsx): 4:5 tiles,
 * 2 across on a phone, 4 from md up; a tap opens the /portfolio viewer on
 * that photo. The prerender (scripts/lib/seo.mjs serviceGalleryHtml) writes
 * the same <img> tags — src, alt, width, height — without the buttons.
 */
export default function ServiceGallery({ images, labels }: { images: ServiceImage[]; labels?: PortfolioLightboxLabels }) {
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
      <PortfolioLightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} labels={labels} />
    </>
  );
}
