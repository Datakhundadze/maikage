import { useState, useRef, useCallback, useMemo, useEffect, lazy, Suspense, type ReactNode } from "react";
import { useAppState } from "@/hooks/useAppState";
import ProductConfigPanel from "@/components/ProductConfigPanel";
import ProductPreview, { type DesignLayer } from "@/components/ProductPreview";
import PreviewGenerationOverlay from "@/components/PreviewGenerationOverlay";
import { useProductConfig } from "@/hooks/useProductConfig";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Upload, Type, X, ChevronDown, Palette, Plus, ShoppingBag, Shirt, ArrowUpDown } from "lucide-react";
import QuantityStepper from "@/components/QuantityStepper";
import type { PlacementCoords } from "@/lib/catalog";
import { catalog, COLORS, BRAND_SIZES, type ProductType, type ProductColor, type ProductView } from "@/lib/catalog";
import { FROM_SHOWROOM_KEY, restoreShowroomSeedOnBack, stashShowroomSeed, consumeConstructorSeed, normalizeConstructorSeed, type ConstructorSeed, type SeedGenerate } from "@/lib/constructorSeed";
// In-place handoff from the floating chat widget when it is used on this page.
import { CONSTRUCTOR_APPLY_EVENT, type ConstructorApplyEvent } from "@/lib/constructorBridge";
// Style enum resolution for a seeded generation — shared with the chat side so
// both validate against getStyleOptions() and neither can inject free text.
import { styleForLang } from "@/lib/generateSuggestion";
// Text-colour palette — shared with the /chat handoff so both validate against
// the same list. Same values, same order as the former local constant.
import { TEXT_COLORS, resolveTextColorHex, contrastingTextColorHex } from "@/lib/textColors";
import type { DesignState, DesignStateSide } from "@/lib/designState";
import { useAnalytics } from "@/hooks/useAnalytics";
import { createDesignStartTracker } from "@/lib/designStart";
import { calculatePrice, getBackPrintExtras, type BackPrintSize } from "@/lib/pricing";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { getGuestSessionId } from "@/lib/guestSession";
// Announces a photo landing on the garment so the floating chat can offer to
// restyle it. Fire-and-forget: nothing here waits on it or reads a result.
import { announcePhotoUploaded } from "@/lib/photoRestyleOffer";
import PriceDisplay from "@/components/PriceDisplay";
import { DEFAULT_PRINT_FILL, autoBackSize, designExtent, hasSizeTiers, sizeTier, withSizeExtras, type SizeTier } from "@/lib/printTier";
// OrderDialog ships ~21 KB (radix dialog + form code) and never renders on
// initial paint — wait until the customer actually opens it.
const OrderDialog = lazy(() => import("@/components/OrderDialog"));
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/use-toast";
import ContactBar from "@/components/ContactBar";
import AppHeader from "@/components/AppHeader";
import SeoHead from "@/components/SeoHead";
import { runGenerationPipeline, callGemini, loadImage, restyleImage, editImage, RateLimitError, GenerationBlockedError, isolateDesign, editImageCutout, runTransparencyPipeline } from "@/lib/generation";
import { useGenerationLimit } from "@/hooks/useGenerationLimit";
import { useDesignStorage } from "@/hooks/useDesignStorage";
import { getStyleOptions } from "@/lib/designStyles";
import { chromaKeyGreen, chromaKeyGreenDesign } from "@/lib/chromaKey";
import { USE_GPT_PHOTO_BG, transparentShare } from "@/lib/aiModelSwitch";
import { extractPrintFromPhoto, ExtractPrintError } from "@/lib/extractPrint";
import { announceSketch } from "@/lib/constructorBridge";

/** How long a seeded order waits for its design to be on the garment before giving up. */
const ORDER_SEED_WAIT_MS = 12000;
/** How long a chat sketch may take to settle (a print extraction alone is ~15–40 s) before the chat is told it failed. */
const SKETCH_SHOT_WAIT_MS = 90000;
/** The mockup as the chat shows it: a small JPEG on a neutral grey ground. */
async function sketchForChat(png: string): Promise<string> {
  const img = new Image();
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error("mockup load failed"));
    img.src = png;
  });
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = Math.round((640 * img.naturalHeight) / Math.max(1, img.naturalWidth));
  const g = c.getContext("2d")!;
  g.fillStyle = "#cfd2d6"; // light enough for a black garment, dark enough for a white one
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.86);
}
import { cutoutIntent } from "@/lib/cutoutIntent";
import { keyDesignCutout, flattenOnWhite, MIN_KEYED_FRACTION } from "@/lib/designCutout";
import { t, colorKa } from "@/lib/i18n";
import type { AppStatus } from "@/hooks/useDesign";
import LoginModal from "@/components/LoginModal";
import { consumeDesignRecovery, registerDesignSnapshotProvider } from "@/lib/designRecovery";
import TryOnModal from "@/components/TryOnModal";
import SimpleAiChatPanel, { type AiChatMessage } from "@/components/SimpleAiChatPanel";
// Replace / add for a design from the floating chat onto a side that already
// has a photo — see lib/placementChoice.ts.
import PlacementChoice from "@/components/PlacementChoice";
import { ToastAction } from "@/components/ui/toast";
import {
  PLACEMENT_UNDO_MS,
  type PlacementDecision,
  canReplace,
  needsPlacementChoice,
  removeSidePhotos,
  restoreSidePhotos,
} from "@/lib/placementChoice";

const FONT_GROUPS = [
  {
    label: "ქართული ფონტები",
    fonts: [
      { name: "Noto Sans Georgian", family: "'Noto Sans Georgian', sans-serif" },
      { name: "Noto Serif Georgian", family: "'Noto Serif Georgian', serif" },
      { name: "BPG Arial", family: "'BPG Arial', sans-serif" },
      { name: "FiraGO", family: "'FiraGO', sans-serif" },
    ],
  },
  {
    label: "ინგლისური Sans",
    fonts: [
      { name: "Roboto", family: "'Roboto', sans-serif" },
      { name: "Open Sans", family: "'Open Sans', sans-serif" },
      { name: "Montserrat", family: "'Montserrat', sans-serif" },
      { name: "Oswald", family: "'Oswald', sans-serif" },
      { name: "Raleway", family: "'Raleway', sans-serif" },
      { name: "Arial", family: "Arial, sans-serif" },
      { name: "Verdana", family: "Verdana, sans-serif" },
      { name: "Tahoma", family: "Tahoma, sans-serif" },
    ],
  },
  {
    label: "ინგლისური Serif",
    fonts: [
      { name: "Playfair Display", family: "'Playfair Display', serif" },
      { name: "Merriweather", family: "'Merriweather', serif" },
      { name: "Garamond", family: "'Garamond', serif" },
      { name: "Times New Roman", family: "'Times New Roman', serif" },
    ],
  },
  {
    label: "სათაური / Display",
    fonts: [
      { name: "Impact", family: "Impact, sans-serif" },
      { name: "Anton", family: "'Anton', Impact, sans-serif" },
      { name: "Bebas Neue", family: "'Bebas Neue', Impact, sans-serif" },
    ],
  },
  {
    label: "Script / Mono",
    fonts: [
      { name: "Dancing Script", family: "'Dancing Script', cursive" },
      { name: "Pacifico", family: "'Pacifico', cursive" },
      { name: "Brush Script", family: "'Brush Script MT', cursive" },
      { name: "Monospace", family: "'Courier New', monospace" },
    ],
  },
];

const FONTS = FONT_GROUPS.flatMap((g) => g.fonts);



const LAYER_COLORS = [
  "bg-blue-500",
  "bg-orange-500",
  "bg-cyan-500",
  "bg-rose-500",
  "bg-amber-500",
];

const MAX_PHOTOS = 5;

// Phase B restyle presets — shown as chips in the photo "Edit with AI" panel.
// Each `instruction` is style-only + subject-preserving; the gemini-proxy
// "restyle" action prepends a fixed server-side GUARD. Free-text overrides a
// chip. The preset list lives here in the frontend (not the proxy) so it can be
// tuned without redeploying the edge function.
const RESTYLE_PRESETS: { key: string; ge: string; en: string; instruction: string }[] = [
  // Pixar 3D first so it sits right after the "ფონის მოხსნა" (remove-bg) chip.
  { key: "pixar", ge: "Pixar 3D", en: "Pixar 3D",
    instruction: "Re-render this photo in a 3D animated movie style — Pixar-like soft rendering, smooth subsurface-scattering skin, soft global illumination, big expressive eyes, rounded stylized forms. Keep the same subject, pose and composition. Do NOT reproduce any real Pixar character, film, or brand — original styling only." },
  { key: "anime", ge: "ანიმე", en: "Anime",
    instruction: "Repaint this photo in modern Japanese anime style — clean cel-shading, bold ink outlines, expressive eyes, vibrant flat color. Keep the same subject, pose, composition and background layout." },
  { key: "watercolor", ge: "აკვარელი", en: "Watercolor",
    instruction: "Repaint this photo as a soft watercolor painting — visible paper texture, bleeding pigments, gentle washes and light brush strokes. Preserve the same subject, pose and composition." },
  { key: "oil", ge: "ზეთის ფერწერა", en: "Oil",
    instruction: "Render this photo as a classical oil painting — thick impasto brush strokes, rich layered color, painterly lighting on canvas. Keep the subject's identity, pose and composition unchanged." },
  { key: "popart", ge: "პოპ-არტი", en: "Pop art",
    instruction: "Restyle this photo as bold pop-art — high-contrast flat color blocks, halftone dots, thick outlines, Warhol/Lichtenstein aesthetic. Keep the same subject, pose and layout." },
  { key: "sketch", ge: "ესკიზი", en: "Pencil sketch",
    instruction: "Convert this photo into a detailed hand-drawn graphite pencil sketch — fine cross-hatching, soft shading, white-paper background. Preserve the subject, proportions and composition." },
  { key: "comic", ge: "კომიქსი", en: "Comic",
    instruction: "Restyle this photo as Western comic-book art — bold inked linework, cel shading, dramatic flat colors and subtle halftone. Keep the same subject, pose, expression and composition." },
  { key: "realistic", ge: "რეალისტური", en: "Realistic",
    instruction: "Re-render this photo as a hyperrealistic photograph — natural lighting, real skin and fabric textures, photographic depth of field and fine detail, no illustration or stylization. Keep the same subject, pose and composition." },
];

// Simple funnels the customer's whole sentence into the `character` param, so
// garment-priming words in their text (e.g. "a cat on a t-shirt") fight the
// shared prompt's no-garment guard — and the realistic branch has no explicit
// no-garment rule at all. Append this reinforcement to `character` on BOTH
// generation paths (with-bg and without-bg). Verbatim copy of the admin Trend
// Agent's GUARD_NO_GARMENT (src/components/admin/AiAgent.tsx) — the proven
// wording — kept Simple-local so the shared gemini-proxy prompt and the admin
// agent stay untouched. The customer's text is preserved as-is before this.
const GUARD_NO_GARMENT =
  "Output ONLY the standalone design artwork itself on a plain solid " +
  "white background. Do NOT draw or include any t-shirt, hoodie, garment, " +
  "apparel, clothing, fabric, mockup, folded shirt, hanger, or product of " +
  "any kind. No clothing item, no product photo, no shirt — just the " +
  "isolated graphic artwork, centered, ready to be printed.";

// WITHOUT-background mode only. The customer's free-text often implies a scene
// ("…on Tbilisi rooftops"), which the model renders as a full-frame
// environment — leaving no plain background for runTransparencyPipeline to
// isolate, so the result comes back as a rectangular scene WITH background.
// This steers generation toward a single isolated subject on solid white so
// the cut-out is clean. NOT applied in with-background mode (scenes are fine
// there). Simple-side only — the shared gemini-proxy prompt and the
// transparency pipeline internals stay untouched.
const GUARD_ISOLATE_BG =
  "CRITICAL: render the subject as a SINGLE ISOLATED design element on a PLAIN " +
  "SOLID WHITE (#FFFFFF) background. Do NOT draw any scenery, environment, " +
  "landscape, room, sky, ground, floor, wall, building, rooftop, city, street " +
  "or any background setting — even if the description mentions a place or " +
  "location, treat it ONLY as theme/style inspiration, NEVER as a literal " +
  "background. No full-frame scene, no rectangular photo, no border. The " +
  "background must be empty pure white so the artwork can be cleanly cut out.";

// Appended to the character prompt ONLY when the user provided a quoted slogan
// (rendered via the `text` param). The model tends to place typography on a
// paper/card/poster surface; this keeps the lettering as standalone graphics.
// Client-side only — the shared gemini-proxy prompt stays untouched.
const GUARD_SLOGAN_NO_CARD =
  "Render any text as bold STANDALONE typography/lettering floating directly " +
  "on the plain background — NOT placed on a paper, card, poster, sign, banner, " +
  "sticker, label, note, frame, or any rectangular backdrop surface. No sheet " +
  "of paper, no card, no poster behind the text — just the letters as isolated " +
  "graphic artwork.";

// Display-only watermark: draw "maika.ge" bottom-right (white + drop-shadow,
// mirroring compositeMockup's style) onto a copy of the image, preserving
// transparency. Used to brand the AI result shown in the panel and the shared
// image — NEVER the transferImage that goes onto the product/order. Separate
// from the byte-stable compositeMockup / runGenerationPipeline. Falls back to
// the original on any failure so a watermark hiccup never breaks the result.
async function watermarkForDisplay(dataUrl: string): Promise<string> {
  try {
    const img = await loadImage(dataUrl);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    if (!w || !h) return dataUrl;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return dataUrl;
    ctx.drawImage(img, 0, 0);

    const fontSize = Math.max(14, Math.round(w * 0.032));
    ctx.font = `600 ${fontSize}px "BPG Nino Mtavruli", "Noto Sans Georgian", "Segoe UI", sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = "#ffffff";
    ctx.fillText("maika.ge", w - fontSize * 0.8, h - fontSize * 0.6);

    return canvas.toDataURL("image/png");
  } catch {
    return dataUrl;
  }
}

// Stable per-tab session id so all composite events from one customer's
// design session can be correlated when triaging an incident. Stored in
// sessionStorage so a page reload preserves the id across navigations.
function getCompositeSessionId(): string {
  try {
    if (typeof sessionStorage === "undefined") return "no-session";
    const KEY = "maika_composite_session_id";
    let id = sessionStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return "no-session";
  }
}

// Fire-and-forget telemetry sink. Keeps console.warn for in-browser
// debugging and also persists the event to composite_events so a
// reproducible incident can be triaged from the DB. The insert is
// awaited only to attach an error log — we never block the compositor
// on it.
function logCompositeEvent(
  eventType: string,
  eventData: Record<string, unknown>,
) {
  console.warn("[composite-telemetry]", { function: eventType, ...eventData });
  // composite_events is a new table not yet in the generated Database
  // types — `as any` mirrors the pattern already used elsewhere for
  // schema-ahead-of-types inserts (see OrderDialog.tsx).
  void (supabase as any)
    .from("composite_events")
    .insert({
      session_id: getCompositeSessionId(),
      event_type: eventType,
      event_data: eventData,
    })
    .then((res: { error: { message: string } | null }) => {
      if (res?.error) {
        console.warn(
          "[composite-telemetry] insert failed:",
          res.error.message,
        );
      }
    });
}

// Render a text string to a TIGHT raster canvas (sized to the glyph box, with
// a little padding for accents/descenders), so the word can be scaled as one
// unit like a photo. `aspect` = canvas.width / canvas.height. Returns null for
// empty content. Used by the live editor preview AND both compositors, so the
// raster (hence its aspect) is produced identically everywhere.
function renderTextRasterCanvas(
  content: string,
  fontFamily: string,
  color: string,
  fontSize: number,
): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  const lines = content.split("\n").filter((l) => l.trim());
  if (lines.length === 0) return null;
  const measureCtx = document.createElement("canvas").getContext("2d");
  if (!measureCtx) return null;
  measureCtx.font = `bold ${fontSize}px ${fontFamily}`;
  let widest = 0;
  for (const line of lines) {
    const w = measureCtx.measureText(line).width;
    if (w > widest) widest = w;
  }
  const lineHeight = fontSize * 1.25;
  const pad = Math.ceil(fontSize * 0.18);
  const w = Math.max(1, Math.ceil(widest) + pad * 2);
  const h = Math.max(1, Math.ceil(lineHeight * lines.length) + pad * 2);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${fontSize}px ${fontFamily}`;
  const startY = pad + lineHeight / 2;
  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], w / 2, startY + i * lineHeight);
  }
  return canvas;
}

// Draw a text raster CONTAIN-fit into a window box (canvas px), centred at
// (winCx, winCy) and honouring rotation — the SAME window-box model photos use
// (drawPhotoOntoCanvas). The window box comes from the layer's coords.scale /
// scaleY, so the composited text matches the editor preview's object-contain
// render exactly (no fixed font size, no reflow, no clipping).
function drawTextContained(
  ctx: CanvasRenderingContext2D,
  content: string,
  fontFamily: string,
  color: string,
  fontSize: number,
  winCx: number,
  winCy: number,
  winW: number,
  winH: number,
  rotationDeg: number,
): void {
  const raster = renderTextRasterCanvas(content, fontFamily, color, fontSize);
  if (!raster || winW <= 0 || winH <= 0) return;
  const rasterAspect = raster.width / raster.height;
  const boxAspect = winW / winH;
  let drawW: number;
  let drawH: number;
  if (rasterAspect >= boxAspect) {
    drawW = winW;
    drawH = winW / rasterAspect;
  } else {
    drawH = winH;
    drawW = winH * rasterAspect;
  }
  if (rotationDeg) {
    ctx.save();
    ctx.translate(winCx, winCy);
    ctx.rotate((rotationDeg * Math.PI) / 180);
    ctx.drawImage(raster, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else {
    ctx.drawImage(raster, winCx - drawW / 2, winCy - drawH / 2, drawW, drawH);
  }
}

interface PhotoLayer {
  id: string;
  image: string;
  coords: PlacementCoords;
  /** Source image's natural width / height. Populated asynchronously
   *  after the photo loads; used by DraggablePlacement to lock corner
   *  resize to this aspect so dragging doesn't stretch the image. */
  naturalAspect?: number;
  /** PAIRED LAYOUT — this photo shares the zone with seeded lettering placed
   *  BENEATH it, so every contain-fit refits into the zone's upper strip
   *  rather than the whole zone (see containFitCoords). Set only by the seed
   *  drain, and only when the seed carried a photo AND text; a manual upload,
   *  a photo-only seed and a chest / jersey-back seed never carry it. */
  paired?: boolean;
  /** Which way round the paired layout sits. Absent = "text-below", the shape
   *  the seed drain creates. PERSISTED ON THE LAYER on purpose: every re-fit
   *  reads it out of the layer it is already holding, so an image replacement
   *  cannot silently flip the design back — see containFitCoords. */
  pairedOrientation?: PairedOrientation;
  /** The customer has dragged, resized or panned this layer. Their placement
   *  then outranks the paired layout: a later re-fit (an AI edit, a background
   *  removal) keeps their box instead of snapping back to the seeded one. */
  userAdjusted?: boolean;
  /** Source-image crop / pan state, in zone fractions (same units as
   *  `coords.scale`). `sourceScale` is the source width; `sourceOffsetX/Y`
   *  is the source center offset from the window center. Undefined means
   *  cover-fit-centered (the editor renders that as the implicit default).
   *  Becomes defined once the customer drags an edge handle or pans. */
  sourceScale?: number;
  sourceOffsetX?: number;
  sourceOffsetY?: number;
  /** "ai" = an AI-chat DESIGN placed on the garment (lettering, figures), as
   *  opposed to an uploaded photo (absent). Background removal routes on it:
   *  a design goes to isolate-design + chromaKeyGreenDesign, which keep every
   *  letter; a photo keeps the unchanged isolate-subject path. Survives edits
   *  because every edit writes `{ ...p, image }`. */
  origin?: "ai";
}

// Render a photo layer onto a 2D canvas, honoring either the legacy
// cover-fit mode (no source state) or the new crop mode (source state
// present). zone* params are in canvas pixels; the photo's coords/source
// are interpreted as zone fractions. Rotation is applied around the
// window center. Caller controls ctx.globalAlpha.
function drawPhotoOntoCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  zoneX: number,
  zoneY: number,
  zoneW: number,
  zoneH: number,
  photo: {
    coords: PlacementCoords;
    sourceScale?: number;
    sourceOffsetX?: number;
    sourceOffsetY?: number;
  },
): void {
  const winW = zoneW * photo.coords.scale;
  const winH = zoneH * (photo.coords.scaleY ?? photo.coords.scale);
  const winCx = zoneX + zoneW * photo.coords.x;
  const winCy = zoneY + zoneH * photo.coords.y;
  const winX = winCx - winW / 2;
  const winY = winCy - winH / 2;
  const rotationDeg = photo.coords.rotation ?? 0;

  const hasCropState =
    photo.sourceScale !== undefined &&
    photo.sourceOffsetX !== undefined &&
    photo.sourceOffsetY !== undefined &&
    photo.sourceScale > 0 &&
    img.naturalWidth > 0 &&
    img.naturalHeight > 0;

  if (hasCropState) {
    // Source rect in canvas pixels (the image's "physical" placement on
    // the t-shirt mockup, independent of the window box).
    const naturalAspect = img.naturalWidth / img.naturalHeight;
    const srcW_canvas = zoneW * photo.sourceScale!;
    const srcH_canvas = srcW_canvas / naturalAspect;
    const srcCx_canvas = winCx + zoneW * photo.sourceOffsetX!;
    const srcCy_canvas = winCy + zoneH * photo.sourceOffsetY!;
    const srcX_canvas = srcCx_canvas - srcW_canvas / 2;
    const srcY_canvas = srcCy_canvas - srcH_canvas / 2;

    // Intersection of source rect with the window — that's what's
    // actually visible. Clip pre-rotation in window-space coordinates.
    const destX = Math.max(srcX_canvas, winX);
    const destY = Math.max(srcY_canvas, winY);
    const destR = Math.min(srcX_canvas + srcW_canvas, winX + winW);
    const destB = Math.min(srcY_canvas + srcH_canvas, winY + winH);
    const destW = destR - destX;
    const destH = destB - destY;
    if (destW <= 0 || destH <= 0) return;

    // Map the visible portion back to image-native pixel space.
    const sxFrac = (destX - srcX_canvas) / srcW_canvas;
    const syFrac = (destY - srcY_canvas) / srcH_canvas;
    const swFrac = destW / srcW_canvas;
    const shFrac = destH / srcH_canvas;
    const sx = sxFrac * img.naturalWidth;
    const sy = syFrac * img.naturalHeight;
    const sw = swFrac * img.naturalWidth;
    const sh = shFrac * img.naturalHeight;

    if (rotationDeg) {
      ctx.save();
      ctx.translate(winCx, winCy);
      ctx.rotate((rotationDeg * Math.PI) / 180);
      ctx.drawImage(img, sx, sy, sw, sh, destX - winCx, destY - winCy, destW, destH);
      ctx.restore();
    } else {
      ctx.drawImage(img, sx, sy, sw, sh, destX, destY, destW, destH);
    }
    return;
  }

  // Legacy cover-fit mode: center-crop the image to fill the window.
  // Matches the visual rendering of orders placed before crop UX shipped.
  const imgAspect = img.naturalWidth / img.naturalHeight;
  const winAspect = winW / winH;
  let srcX = 0;
  let srcY = 0;
  let srcW = img.naturalWidth;
  let srcH = img.naturalHeight;
  if (imgAspect > winAspect) {
    srcW = img.naturalHeight * winAspect;
    srcX = (img.naturalWidth - srcW) / 2;
  } else {
    srcH = img.naturalWidth / winAspect;
    srcY = (img.naturalHeight - srcH) / 2;
  }
  if (rotationDeg) {
    ctx.save();
    ctx.translate(winCx, winCy);
    ctx.rotate((rotationDeg * Math.PI) / 180);
    ctx.drawImage(img, srcX, srcY, srcW, srcH, -winW / 2, -winH / 2, winW, winH);
    ctx.restore();
  } else {
    ctx.drawImage(img, srcX, srcY, srcW, srcH, winX, winY, winW, winH);
  }
}

interface TextLayer {
  id: string;
  content: string;
  font: typeof FONTS[0];
  color: string;
  coords: PlacementCoords;
  /** Tight text-raster aspect (rasterW / rasterH), filled in once the raster
   *  renders. Drives aspect-locked resize (so the whole word scales as one
   *  unit) and lets the compositors contain-fit, mirroring photo layers. */
  naturalAspect?: number;
  /** PAIRED LAYOUT — this lettering sits in the band BELOW a seeded photo, so
   *  the rasterisation effect caps its height at PAIRED_TEXT_MAX_SCALE_Y
   *  instead of letting a short word grow back up into the picture. Set only
   *  by the seed drain, alongside the photo's own `paired`. */
  paired?: boolean;
  /** The seeded width this layer was created with, kept so the paired cap is a
   *  pure function of the word's aspect. Re-deriving from `coords.scale` would
   *  ratchet: a capped width would become the base for the next re-fit, and a
   *  word that got longer would never grow back. */
  pairedBaseScale?: number;
  /** Which way round the paired layout sits — kept in step with the photo's
   *  own field by the swap, which flips both in ONE update so they cannot
   *  diverge. Absent = "text-below". */
  pairedOrientation?: PairedOrientation;
  /** The customer has dragged or resized this lettering. Their placement then
   *  outranks the paired cap, exactly as it does for a photo layer. */
  userAdjusted?: boolean;
}

interface SideData {
  photos: PhotoLayer[];
  texts: TextLayer[];
}

const MAX_TEXTS = 5;

/**
 * How many past generations keep their re-transferable artwork. See
 * pruneRetainedTransfers for the memory reasoning; deliberately the same 5 as
 * MAX_PHOTOS, since five is also the most layers a customer can place.
 */
const MAX_RETAINED_TRANSFERS = 5;
const DEFAULT_TEXT_COORDS: PlacementCoords = { x: 0.5, y: 0.65, scale: 0.4, scaleY: 0.12 };

// Stagger text #1..#N diagonally (up-right) from the default position so a
// newly-added text's placement frame doesn't land exactly on top of the
// previous one. Keeps the default box size. index = current text count.
function staggeredTextCoords(index: number): PlacementCoords {
  const step = 0.07;
  return {
    x: Math.min(0.9, Math.max(0.1, DEFAULT_TEXT_COORDS.x + index * step)),
    y: Math.min(0.9, Math.max(0.1, DEFAULT_TEXT_COORDS.y - index * step)),
    scale: DEFAULT_TEXT_COORDS.scale,
    scaleY: DEFAULT_TEXT_COORDS.scaleY ?? DEFAULT_TEXT_COORDS.scale,
  };
}

// True when a side has at least one non-empty text element.
const sideHasText = (s: SideData) => s.texts.some((tl) => tl.content.trim().length > 0);

// Build a human-readable, copyable summary of the user's text so the admin
// can see the exact text, font, and color without reading it off the mockup.
function buildTextPrompt(front: SideData, back: SideData): string | null {
  const parts: string[] = [];
  const fmt = (label: string, s: SideData) => {
    s.texts.forEach((tl, i) => {
      if (!tl.content.trim()) return;
      const suffix = s.texts.length > 1 ? ` #${i + 1}` : "";
      parts.push(
        `${label}${suffix}:\n` +
          `  ტექსტი: ${tl.content}\n` +
          `  ფონტი: ${tl.font.family}\n` +
          `  ფერი: ${tl.color}`
      );
    });
  };
  fmt("წინა მხარე", front);
  fmt("უკანა მხარე", back);
  return parts.length ? parts.join("\n\n") : null;
}

// Build the structured editor state for persistence. Photo URLs start as
// null and are filled in by the order/cart submission flow once the
// originals upload completes.
function buildDesignStateInput(
  frontData: SideData,
  backData: SideData,
  product: string,
  subProduct: string,
  color: string,
  backPrintSize?: BackPrintSize,
  sizeTiers?: { front?: SizeTier | null; back?: SizeTier | null },
): DesignState | null {
  const buildSide = (s: SideData, view: "front" | "back"): DesignStateSide | null => {
    if (s.photos.length === 0 && !sideHasText(s)) return null;
    const resolvedSub = subProduct || catalog.getDefaultSubProduct(product as ProductType);
    const imageResult = catalog.findImageForColor(product as ProductType, resolvedSub, color as ProductColor, view);
    const zone = imageResult?.entry.placementZone;
    return {
      side: view,
      photos: s.photos.map((p, i) => ({
        url: null,
        x: p.coords.x,
        y: p.coords.y,
        scale: p.coords.scale,
        scaleY: p.coords.scaleY ?? p.coords.scale,
        rotation: p.coords.rotation ?? 0,
        z_order: i,
        natural_aspect: p.naturalAspect,
        source_scale: p.sourceScale,
        source_offset_x: p.sourceOffsetX,
        source_offset_y: p.sourceOffsetY,
      })),
      texts: s.texts
        .filter((tl) => tl.content.trim())
        .map((tl) => ({
          content: tl.content,
          font: tl.font.family,
          fontName: tl.font.name,
          color: tl.color,
          x: tl.coords.x,
          y: tl.coords.y,
          scale: tl.coords.scale,
          scaleY: tl.coords.scaleY ?? tl.coords.scale,
          rotation: tl.coords.rotation ?? 0,
          naturalAspect: tl.naturalAspect,
        })),
      zone: {
        x: zone?.x ?? 0.5,
        y: zone?.y ?? 0.5,
        width: zone?.scale ?? 1,
        height: zone?.scaleY ?? zone?.scale ?? 1,
      },
    };
  };
  const front = buildSide(frontData, "front");
  const back = buildSide(backData, "back");
  if (!front && !back) return null;
  // Record the charged back-print size (both sides only) so the admin sees it.
  if (front && back && backPrintSize) back.printSize = backPrintSize;
  // Record the paid size surcharge per side (lib/printTier.ts) — the print
  // package lifts its A4 cap only for a side that carries it.
  if (front && sizeTiers?.front) front.sizeTier = sizeTiers.front;
  if (back && sizeTiers?.back) back.sizeTier = sizeTiers.back;
  return { version: 1, front, back };
}

// 2026-12-17: the first photo no longer fills the zone (= A3). It starts at
// DEFAULT_PRINT_FILL (0.7 of the zone = 25 cm = the A4 the base price covers);
// only a design enlarged past the dashed frame adds the size surcharge (lib/printTier.ts, owner 2026-12-19).
// The empty placement frame uses the same box so a first-time upload lands
// exactly where the dashed box sits. Subsequent uploads use a smaller box
// offset from center so the customer can see each new photo distinctly
// instead of having every upload completely cover the previous one
// (which is what zone-fill defaults caused).
const DEFAULT_PHOTO_COORDS: PlacementCoords = { x: 0.5, y: 0.5, scale: DEFAULT_PRINT_FILL, scaleY: DEFAULT_PRINT_FILL };

// Stagger photos #2..#N at half size in a small diagonal so collisions are
// visible. Customer is expected to drag/resize from there.
function staggeredPhotoCoords(index: number): PlacementCoords {
  const step = 0.08;
  return {
    x: Math.min(0.95, Math.max(0.05, 0.5 + (index - 1) * step)),
    y: Math.min(0.95, Math.max(0.05, 0.5 + (index - 1) * step)),
    scale: 0.5,
    scaleY: 0.5,
  };
}

const DEFAULT_SIDE: SideData = {
  photos: [],
  texts: [],
};

// ── Chest placement for a seeded layer ───────────────────────────────────
// Coords are ZONE-relative (see useProductConfig): x/y are fractions of the
// printable zone, x=0.5 is its horizontal centre, and x grows to the RIGHT on
// screen (compositeSide: winCx = zoneX + zoneW * coords.x).
//
// ⚠️ ORIENTATION: the product photos are FRONT views, so the garment faces the
// viewer — the WEARER'S left chest (the heart side) is on the VIEWER'S RIGHT,
// i.e. x > 0.5. "left-chest" therefore takes the LARGER x. Do not mirror this.
//
// Sizes derive from DEFAULT_TEXT_COORDS rather than being invented: a chest
// print is CHEST_SCALE_FACTOR of a centred print, applied to scale and scaleY
// alike so the default's aspect is preserved, and sits in the upper third of
// the zone.
// 0.55 read as a tiny mark rather than a chest print. 0.85 is the largest value
// that still keeps chest TEXT clearly smaller than a centred print: a literal
// 2x on the old linear size would be 0.4*0.55*2 = 0.44, which EXCEEDS the
// centred box's own 0.40 width. 0.85 gives ~1.55x linear (~2.4x area) and stays
// ~15% under centre. Overflow is safe at both chest positions: the hard ceiling
// at x=0.72 is 2*(1-0.72)=0.56, and the widest box here is the photo at 0.425
// (right edge 0.72+0.2125 = 0.9325 < 1.0).
// A plain "დამიწერე X" from the chat should read as a NORMAL chest print, not a
// small mark. DEFAULT_TEXT_COORDS (scale 0.4) is only 40% of the printable
// zone's width; 0.8 fills most of it, which is what a standard DTF print looks
// like. The 0.3 aspect of the default box is preserved (0.24/0.8 = 0.12/0.4),
// and it stays inside the zone: x spans [0.10, 0.90], y spans [0.53, 0.77].
//
// ⚠️ SEEDED LAYERS ONLY. addTextLayer — the manual "+ ტექსტის დამატება" button —
// still uses staggeredTextCoords/DEFAULT_TEXT_COORDS and is untouched.
const SEED_TEXT_SCALE_FACTOR = 2;

const CHEST_SCALE_FACTOR = 0.85;
const CHEST_Y = 0.3;
const CHEST_X_OFFSET = 0.22;

export type SeedPlacement = "center" | "left-chest" | "right-chest";

/** The standard centred print for a SEEDED text layer — the chat's default. */
function seededTextCoords(index: number): PlacementCoords {
  const base = staggeredTextCoords(index);
  return {
    ...base,
    scale: base.scale * SEED_TEXT_SCALE_FACTOR,
    scaleY: (base.scaleY ?? base.scale) * SEED_TEXT_SCALE_FACTOR,
  };
}

// ── Sport ────────────────────────────────────────────────────────────────
//
// Sport shares the t-shirt's placement zone (DEFAULT_FRONT/BACK, centred at
// image-y 0.42) — but a Sport SET photo shows a jersey AND shorts, so the
// jersey occupies only the upper part of the frame. The seeded default of
// zone-y 0.65 therefore lands at image-y ≈ 0.47, which is the hem of the
// jersey rather than its chest. The ZONE is untouched (it is shared, and
// correct for manual placement); only where a SEEDED layer lands inside it
// moves up.
const SPORT_SEED_TEXT_Y = 0.38;

/** Seeded centre print, raised for Sport so it reads on the jersey's chest. */
function seededTextCoordsFor(product: string, index: number): PlacementCoords {
  const base = seededTextCoords(index);
  return product === "Sport" ? { ...base, y: SPORT_SEED_TEXT_Y } : base;
}

// ── Jersey back: name above, number below ────────────────────────────────
//
// A real football back is two prints, not one: the surname arched across the
// shoulders in modest lettering, and the squad number very large beneath it.
// Zone-relative, so these hold whatever the zone's pixel size turns out to be.
//
// Containment (centre ± half-extent) — both inside [0,1] with room:
//   name   x 0.5±0.30 → [0.20, 0.80] · y 0.13±0.05 → [0.08, 0.18]
//   number x 0.5±0.15 → [0.35, 0.65] · y 0.50±0.17 → [0.33, 0.67]
// The 0.15 gap between name bottom and number top is the visual separation a
// jersey needs; the number stands 3.4× the name's height, which is what makes
// the arrangement read as a jersey rather than as two captions.
//
// Both y values were lowered by 0.05 together — the arrangement sat too low on
// the garment. Moving them as a pair is what preserves the 0.15 gap and the
// 3.4× ratio; changing either alone would break the thing that makes it read as
// a jersey. x, scale and scaleY are untouched.
const JERSEY_NAME_COORDS: PlacementCoords = { x: 0.5, y: 0.13, scale: 0.60, scaleY: 0.10 };
const JERSEY_NUMBER_COORDS: PlacementCoords = { x: 0.5, y: 0.50, scale: 0.30, scaleY: 0.34 };

/** Chest coords for a TEXT layer, scaled down from DEFAULT_TEXT_COORDS. */
function chestTextCoords(placement: "left-chest" | "right-chest"): PlacementCoords {
  const baseScaleY = DEFAULT_TEXT_COORDS.scaleY ?? DEFAULT_TEXT_COORDS.scale;
  return {
    // wearer's left = viewer's right = larger x
    x: placement === "left-chest" ? 0.5 + CHEST_X_OFFSET : 0.5 - CHEST_X_OFFSET,
    y: CHEST_Y,
    scale: DEFAULT_TEXT_COORDS.scale * CHEST_SCALE_FACTOR,
    scaleY: baseScaleY * CHEST_SCALE_FACTOR,
  };
}

/** Chest coords for a PHOTO layer, scaled down from the zone-fill default. */
function chestPhotoCoords(placement: "left-chest" | "right-chest"): PlacementCoords {
  return {
    x: placement === "left-chest" ? 0.5 + CHEST_X_OFFSET : 0.5 - CHEST_X_OFFSET,
    y: CHEST_Y,
    // Photos default to filling the zone (scale 1); a chest print is a fraction
    // of that. addPhotoLayer's contain-fit probe then preserves x/y and
    // recomputes scale/scaleY from this base, so the aspect stays correct.
    scale: CHEST_SCALE_FACTOR * 0.5,
    scaleY: CHEST_SCALE_FACTOR * 0.5,
  };
}

/**
 * Where a SEEDED GENERATION's design lands, or null for the default placement
 * (zone-fill, centred — today's behaviour, untouched).
 *
 * The generated design reaches the garment as a photo layer, so it takes the
 * PHOTO geometry: chest → chestPhotoCoords, exactly as a chat photo with that
 * placement. "small" has no photo geometry of its own (a photo seed ignores it)
 * and the text one — DEFAULT_TEXT_COORDS, a 0.4×0.12 lettering box — is the
 * wrong shape for a picture: a portrait cut-out would contain-fit to 0.12 tall.
 * So "small" is the chest print's square box at the default photo centre —
 * both halves existing values, no new numbers.
 */
function seededGenerationCoords(placement: ConstructorSeed["placement"]): PlacementCoords | null {
  if (placement === "left-chest" || placement === "right-chest") return chestPhotoCoords(placement);
  if (placement === "small") {
    const chestBox = chestPhotoCoords("left-chest");
    return { ...DEFAULT_PHOTO_COORDS, scale: chestBox.scale, scaleY: chestBox.scaleY };
  }
  return null;
}

// ── Paired layout: photo above, lettering below ──────────────────────────
//
// A seed that carries BOTH a photo and text used to stack them on top of each
// other. Contain-fit always fills one zone dimension completely, so a portrait
// or square photo on a t-shirt kept scaleY 1 and left NO room underneath, and
// the seeded text box (y 0.65, scaleY 0.24) landed inside the picture.
//
// The fix is not a new coordinate but a shared zone: the photo is fitted into
// the upper 72% and the lettering takes the strip beneath it.
//
//   photo  centre y 0.36, box height ≤ 0.72  → occupies [0.00, 0.72]
//   text   centre y 0.86, scaleY 0.24        → occupies [0.74, 0.98]
//
// Both inside the zone with a 0.02 gap. The text's SIZE is untouched — only
// its y — so a "small" seed stays small and the raster effect's aspect fit
// behaves exactly as it does anywhere else.
// Which of the two shares the top. "text-below" is what the seed drain builds;
// "text-above" is the customer flipping it with the swap control.
//
//   text-below   photo [0.00, 0.72] · text [0.74, 0.98]
//   text-above   text  [0.02, 0.26] · photo [0.28, 1.00]
//
// A mirror of each other, same 0.02 gap, both inside the zone.
type PairedOrientation = "text-below" | "text-above";

// 2026-12-17: the whole paired arrangement is shrunk about the zone centre by
// DEFAULT_PRINT_FILL, so photo + lettering together start at A4 (no size
// surcharge) exactly like a single photo. The numbers in the comments above
// describe the layout BEFORE this factor; proportions and the gap are the same.
const pairedAt = (v: number) => 0.5 + (v - 0.5) * DEFAULT_PRINT_FILL;
const PAIRED_PHOTO_Y = pairedAt(0.36);
const PAIRED_PHOTO_Y_SWAPPED = pairedAt(0.64);
const PAIRED_PHOTO_BOX_SCALE = 1 * DEFAULT_PRINT_FILL;
const PAIRED_PHOTO_MAX_SCALE_Y = 0.72 * DEFAULT_PRINT_FILL;
const PAIRED_TEXT_Y = pairedAt(0.86);
const PAIRED_TEXT_Y_SWAPPED = pairedAt(0.14);
const PAIRED_TEXT_MAX_SCALE_Y = 0.24 * DEFAULT_PRINT_FILL;

/** Photo centre for an orientation. Absent orientation = the seeded default. */
function pairedPhotoY(orientation?: PairedOrientation): number {
  return orientation === "text-above" ? PAIRED_PHOTO_Y_SWAPPED : PAIRED_PHOTO_Y;
}

/** Lettering centre for an orientation. Absent = the seeded default. */
function pairedTextY(orientation?: PairedOrientation): number {
  return orientation === "text-above" ? PAIRED_TEXT_Y_SWAPPED : PAIRED_TEXT_Y;
}

/**
 * Contain-fit a photo's window box to its natural aspect. Shared by
 * addPhotoLayer's first-load probe and applyContainFit's re-fit so the two can
 * never drift apart.
 *
 * NON-PAIRED — every path that exists today. The box is the layer's own, and
 * the binding dimension is chosen against the ZONE's pixel aspect. This is the
 * former inline arithmetic moved verbatim, same operand order and all: a manual
 * upload, a photo-only seed, a chest seed, a background removal and a plain
 * chat edit each produce bit-identical coords to before.
 *
 * PAIRED — the box is the zone's full width by PAIRED_PHOTO_MAX_SCALE_Y of its
 * height, centred at PAIRED_PHOTO_Y. The binding dimension is chosen against
 * THAT box's pixel aspect rather than the zone's, because the box is no longer
 * zone-shaped; comparing against the zone would pick the wrong dimension and
 * let a landscape photo spill past 0.72. The aspect arithmetic is otherwise the
 * same, so the image is contain-fitted and NEVER stretched in either mode.
 */
function containFitCoords(
  base: PlacementCoords,
  naturalAspect: number,
  zoneW: number,
  zoneH: number,
  paired: boolean,
  orientation?: PairedOrientation,
): PlacementCoords {
  const boxScale = paired ? PAIRED_PHOTO_BOX_SCALE : base.scale;
  const boxScaleY = paired ? PAIRED_PHOTO_MAX_SCALE_Y : (base.scaleY ?? base.scale);
  const compareAspect = paired ? (boxScale * zoneW) / (boxScaleY * zoneH) : zoneW / zoneH;

  let scale: number;
  let scaleY: number;
  if (naturalAspect >= compareAspect) {
    // Wider than the box → width binds, height shrinks to match the aspect.
    scale = boxScale;
    scaleY = boxScale * zoneW / (naturalAspect * zoneH);
  } else {
    // Taller than the box → height binds, width shrinks to match the aspect.
    scaleY = boxScaleY;
    scale = boxScaleY * naturalAspect * zoneH / zoneW;
  }
  // Paired also OWNS the vertical position: the whole point is that the bottom
  // edge stays at 0.72 whatever aspect the image (or an edited replacement of
  // it) turns out to have. Non-paired leaves x/y exactly as it found them.
  return paired
    ? { ...base, y: pairedPhotoY(orientation), scale, scaleY }
    : { ...base, scale, scaleY };
}

/**
 * Size a PAIRED text layer's window box from its rendered raster aspect,
 * capped so it cannot climb back into the photo above it.
 *
 * The rasterisation effect's ordinary rule is "keep the seeded width, derive
 * the height from the word's aspect" — which is fine at the centre of a garment
 * but not in a fixed band, because fewer characters means wider glyphs means a
 * TALLER box. Measured on the real font: „საქართველო" derives a height of
 * 0.19, but „ნინო" derives 0.48 and „ია" derives 0.93, both of which reach up
 * past the photo's 0.72 floor and down past the zone's.
 *
 * So the height is capped at PAIRED_TEXT_MAX_SCALE_Y and BOTH axes shrink by
 * the same factor. The glyphs keep their aspect exactly: a short word renders
 * SMALLER, never vertically squashed. The box then sits at PAIRED_TEXT_Y with
 * its top edge at 0.74 — the target band, whatever the word.
 *
 * Derived from `baseScale` rather than the layer's current width so it is a
 * pure function of the aspect: applying it twice gives the same answer, and a
 * word that grows longer after being capped grows back to full width.
 */
function pairedTextCoords(
  base: PlacementCoords,
  baseScale: number,
  rasterAspect: number,
  zoneW: number,
  zoneH: number,
  orientation?: PairedOrientation,
): PlacementCoords {
  const y = pairedTextY(orientation);
  const uncappedScaleY = (baseScale * zoneW) / (rasterAspect * zoneH);
  if (uncappedScaleY <= PAIRED_TEXT_MAX_SCALE_Y) {
    return { ...base, y, scale: baseScale, scaleY: uncappedScaleY };
  }
  const factor = PAIRED_TEXT_MAX_SCALE_Y / uncappedScaleY;
  return {
    ...base,
    y,
    scale: baseScale * factor,
    scaleY: PAIRED_TEXT_MAX_SCALE_Y,
  };
}

let photoIdCounter = 0;
let chatMsgCounter = 0;
let textIdCounter = 0;

// Optional SEO override for the product landing routes (/hoodie, …). Absent at
// "/", where SeoHead below receives exactly the strings it always had.
//
// `hero` and `productPickerInitiallyOpen` are likewise passed only by
// ProductLandingPage: at "/" there is no hero and the product picker starts
// open (ProductConfigPanel's own default), exactly as before. `hero` may be a
// function so it can be handed the constructor's own photo picker.
//
// `afterContent` (ProductLandingPage, /t-shirt only) is rendered once, as the
// last child of the sidebar's scroll column — after the order buttons, before
// the theme footer — so it follows the whole constructor on a phone and on
// desktop alike. Absent everywhere else: nothing is rendered in its place.
interface SimplePageProps {
  seoTitle?: string;
  seoDescription?: string;
  hero?: ReactNode | ((api: { onUploadClick: () => void }) => ReactNode);
  productPickerInitiallyOpen?: boolean;
  afterContent?: ReactNode;
}

/**
 * A design from the floating chat waiting for the customer's replace / add
 * answer: either a constructor seed (applied by the seed drain) or the clean
 * artwork of a generation the floating chat asked for.
 */
type PendingPlacement =
  | { kind: "seed"; seed: ConstructorSeed }
  | { kind: "transfer"; image: string };

export default function SimplePage({ seoTitle, seoDescription, hero, productPickerInitiallyOpen, afterContent }: SimplePageProps = {}) {
  const { lang, theme, toggleTheme } = useAppState();
  const productConfig = useProductConfig();
  const { trackEvent } = useAnalytics();
  const { user } = useAuth();
  const { addItem: addToCart, adding: addingToCart } = useCart();
  const { toast } = useToast();

  const [orderDialogOpen, setOrderDialogOpen] = useState(false);
  const [sizeError, setSizeError] = useState(false);
  const [quantity, setQuantity] = useState<number>(1);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const designStartRef = useRef(createDesignStartTracker());

  useEffect(() => {
    trackEvent("page_visit", { page: "simple" });
  }, [trackEvent]);

  // Track if generation was saved for current design session
  const [openFontPickerId, setOpenFontPickerId] = useState<string | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);

  // Where the next uploaded photo will land (zone-relative). Defaults to
  // zone-fill, centred. The empty placement frame is wired to this so the
  // user can pre-position the upload by dragging the dashed box, and the
  // first uploaded photo lands exactly where they put it.
  const [nextPhotoCoords, setNextPhotoCoords] = useState<PlacementCoords>({ ...DEFAULT_PHOTO_COORDS });

  // Per-side state
  const [frontData, setFrontData] = useState<SideData>({ ...DEFAULT_SIDE });
  const [backData, setBackData] = useState<SideData>({ ...DEFAULT_SIDE });

  // Size of each side's design in zone fractions (lib/printTier.ts) — drives the
  // size surcharge and, since 2026-12-17, the back-print size: the back is no
  // longer picked by hand, it follows what is actually on it (lettering / a
  // small logo → "small", a big print → "big").
  const sideExtent = (sd: SideData) => designExtent([
    ...sd.photos.map((p) => p.coords),
    ...sd.texts.filter((tl) => tl.content.trim()).map((tl) => tl.coords),
  ]);
  const frontExtent = sideExtent(frontData);
  const backExtent = sideExtent(backData);
  const backPrintSize: BackPrintSize = autoBackSize(backExtent);

  const currentView = productConfig.config.view;
  const isFront = currentView === "front";
  const sideData = isFront ? frontData : backData;
  const setSideData = isFront ? setFrontData : setBackData;

  // Replace / add (lib/placementChoice.ts). `pendingPlacement` holds a design
  // from the floating chat until the customer answers; the decision then rides
  // in `placementDecisionRef` through the SAME apply code that was paused.
  const [pendingPlacement, setPendingPlacement] = useState<PendingPlacement | null>(null);
  const placementDecisionRef = useRef<PlacementDecision | null>(null);
  // The current side's photos as of THIS render. The seed drain runs before
  // photosRef's own effect in a commit that switches side, so after a side
  // change photosRef still holds the other side's photos for one run — fine for
  // its reuse check (a layer id from the other side never matches), wrong for
  // "does the target side already have a photo?".
  const sidePhotosNowRef = useRef(sideData.photos);
  sidePhotosNowRef.current = sideData.photos;

  // ── AI design (Phase 1) ──────────────────────────────────────────────
  // Guest quota = 2 (Studio keeps its default 5; shared hook is parameterized).
  const { checkLimit: checkAiLimit, recordGeneration: recordAiGeneration } = useGenerationLimit(2);
  const { saveDesign } = useDesignStorage();
  const [aiPrompt, setAiPrompt] = useState("");
  // DEFAULT = REALISTIC (was "" / ავტომატური). The chips are matched by their
  // LOCALISED label, so the default is read out of the same getStyleOptions
  // list the row renders — index 0 is the realistic chip in both languages.
  // „ავტომატური" is still offered and still selectable; only the initial
  // selection moved.
  //
  // ⚠️ COST: realistic routes to the PRO image model (0.560) rather than flash
  // (0.269 and below), so this roughly doubles the per-generation cost.
  // Confirmed as intended. The ROUTER is untouched — it reads this value
  // exactly as it always has.
  const [aiStyle, setAiStyle] = useState(() => getStyleOptions(lang)[0]);

  // Keep the selected chip selected across a language switch.
  //
  // The two style lists are PARALLEL, and a chip is active when its label ===
  // aiStyle. While the default was "" that was language-independent and this
  // never came up; a localised default would otherwise leave „რეალისტური" set
  // against an English row and nothing looking selected. Re-mapped by INDEX, so
  // it preserves whatever the customer picked, not just the default. "" is
  // language-independent and is left alone.
  const styleLangRef = useRef(lang);
  useEffect(() => {
    if (styleLangRef.current === lang) return;
    const prev = getStyleOptions(styleLangRef.current);
    const next = getStyleOptions(lang);
    styleLangRef.current = lang;
    setAiStyle((cur) => {
      if (!cur) return cur;
      const i = prev.indexOf(cur);
      return i >= 0 ? next[i] : cur;
    });
  }, [lang]);
  const [aiWithBackground, setAiWithBackground] = useState(false); // default: without background
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiStatus, setAiStatus] = useState<AppStatus>("GENERATING_DESIGN");
  // resultImage = shown in the panel; transferImage = injected as a layer.
  const [aiResult, setAiResult] = useState<{ resultImage: string; transferImage: string; downloadImage: string } | null>(null);

  // ── Design recovery across an OAuth redirect ─────────────────────────
  // Google / Apple sign-in navigates away and back; everything above is
  // React state and would be lost. While this page is mounted, LoginModal
  // can snapshot the design through this provider right before it redirects
  // (see src/lib/designRecovery.ts), and the effect below puts it back on
  // the next mount. Refs, not state, so the provider always reads the
  // latest render without re-registering on every keystroke.
  const recoverySnapshotRef = useRef({ frontData, backData, aiResult });
  recoverySnapshotRef.current = { frontData, backData, aiResult };
  useEffect(() => {
    return registerDesignSnapshotProvider(() => {
      const { frontData: front, backData: back, aiResult: result } = recoverySnapshotRef.current;
      return { front, back, aiResult: result };
    });
  }, []);
  useEffect(() => {
    consumeDesignRecovery<SideData, { resultImage: string; transferImage: string; downloadImage: string }>()
      .then((recovered) => {
        if (!recovered) return;
        const { snapshot, dropped } = recovered;
        setFrontData(snapshot.front);
        setBackData(snapshot.back);
        setAiResult(snapshot.aiResult);
        // A partial restore is acceptable; a silent one is not.
        if (dropped.photos > 0 || dropped.aiResult) {
          toast({
            title: lang === "en" ? "Design partly restored" : "დიზაინი ნაწილობრივ აღდგა",
            description: lang === "en"
              ? `${dropped.photos > 0 ? `${dropped.photos} photo(s) could not be kept. ` : ""}${dropped.aiResult ? "The last AI result could not be kept." : ""}`.trim()
              : `${dropped.photos > 0 ? `${dropped.photos} ფოტო ვერ შენარჩუნდა. ` : ""}${dropped.aiResult ? "ბოლო AI შედეგი ვერ შენარჩუნდა." : ""}`.trim(),
            variant: "destructive",
          });
        }
      })
      .catch((e) => console.warn("[Simple] design recovery failed:", e));
    // Mount only: the stash is consumed once per page load by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Per-layer "Edit with AI": which photo's background removal is in flight
  // (null = none) — drives the button's loading/disabled state.
  const [editingPhotoId, setEditingPhotoId] = useState<string | null>(null);
  // Chat panel state: the transcript, which photo's chat edit is in flight
  // (edit-image / restyle — separate lock from bg-removal so each shows its
  // own pending state; all disable each other), and the collapsed/expanded
  // state of the generation options row (progressive disclosure).
  const [chatMessages, setChatMessages] = useState<AiChatMessage[]>([]);
  const [chatEditingId, setChatEditingId] = useState<string | null>(null);
  const [chatOptionsOpen, setChatOptionsOpen] = useState(true);
  // Edit mode keeps its OWN collapse bit, defaulting closed.
  //
  // The options section is now rendered in both modes, but it must not arrive
  // expanded once a photo is placed: two open chip rows — style above, restyle
  // / remove-background below — read as one set of controls for the photo
  // being edited, which the style chips are not.
  //
  // Deriving it instead (optionsOpen={chatOptionsOpen && !hasPhotos}) collapses
  // it correctly but makes the toggle DEAD: onToggleOptions writes
  // chatOptionsOpen, the derived value recomputes to false, and tapping
  // „პარამეტრები" does nothing at all. A separate bit keeps the control live
  // in edit mode while leaving the customer's generation-mode preference
  // exactly as they left it.
  const [editOptionsOpen, setEditOptionsOpen] = useState(false);
  // Last text-to-image prompt — the regenerate button re-runs it after the
  // chat input has been cleared.
  const lastGenPromptRef = useRef("");

  // Append a message to the merged chat transcript (module counter mirrors
  // photoIdCounter's id pattern).
  const pushChat = useCallback((msg: Omit<AiChatMessage, "id">) => {
    setChatMessages(prev => [...prev, { ...msg, id: `msg-${++chatMsgCounter}` }]);
  }, []);

  // Drop the clean artwork from all but the most recent few generated bubbles.
  //
  // Keeping every result re-transferable would be the nicest behaviour and the
  // worst memory profile: these are base64 PNG data URLs held in React state,
  // roughly 1.5–3 MB each after the ~33% base64 overhead, and the transcript
  // ALREADY retains one per result for the thumbnail. Retaining the clean copy
  // too doubles the per-result cost, so it is bounded here while the thumbnail
  // — small on screen, but the same full-size string — is left exactly as it
  // was. Five covers "I preferred the second one" without letting an hour of
  // generating turn the tab into a memory problem.
  //
  // Only `transferImage` is cleared; the bubble, its picture and its place in
  // the conversation all stay. It simply loses its transfer button.
  const pruneRetainedTransfers = useCallback(() => {
    setChatMessages(prev => {
      const withArtwork = prev.filter(m => m.kind === "generated" && m.transferImage);
      if (withArtwork.length <= MAX_RETAINED_TRANSFERS) return prev;
      const keep = new Set(withArtwork.slice(-MAX_RETAINED_TRANSFERS).map(m => m.id));
      return prev.map(m =>
        m.kind === "generated" && m.transferImage && !keep.has(m.id)
          ? { ...m, transferImage: undefined }
          : m,
      );
    });
  }, []);
  const [showTryOn, setShowTryOn] = useState(false);
  // Opens the try-on with freshly composited mockups (set further down, once
  // computeFresh exists; handleAiTryOn is declared before it).
  const openTryOnFreshRef = useRef<(() => Promise<void>) | null>(null);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [loginModalMessage, setLoginModalMessage] = useState<string | undefined>();
  // Anti-abuse generation block (server-enforced): true → persistent "place an
  // order / contact us" notice in the AI panel. Cleared on a successful generate.
  const [aiBlocked, setAiBlocked] = useState(false);
  const aiStyleOptions = getStyleOptions(lang);

  // Helpers to update current side
  const updateField = <K extends keyof SideData>(key: K, value: SideData[K]) => {
    setSideData(prev => ({ ...prev, [key]: value }));
  };

  // Resolve the placement zone for the current product/color/view so the
  // upload handler and the layer builder can derive contain / cover-fit
  // math in zone-fraction units. The zone aspect (not always square)
  // shows up because source `scale` is in zone-X-fraction terms.
  const zoneForLayers = useMemo(() => {
    const { config } = productConfig;
    const resolvedSub = config.subProduct || catalog.getDefaultSubProduct(config.product as ProductType);
    const imageResult = catalog.findImageForColor(
      config.product as ProductType,
      resolvedSub,
      config.color as ProductColor,
      currentView,
    );
    return imageResult?.entry.placementZone;
  }, [productConfig, currentView]);

  // Append a photo layer from a data URL. Used by BOTH the file upload and
  // the AI "transfer to product" action, so a generated design behaves
  // exactly like an uploaded photo — same default coords/zone, same async
  // contain-fit, same DraggablePlacement handles, same order/cart path.
  //
  // `paired` is passed EXPLICITLY by the seed drain rather than inferred here
  // from whether a text layer happens to exist — that inference would also
  // catch a manual upload onto a design that already has lettering, which is
  // not what the customer asked for.
  //
  // RETURNS THE LAYER ID it created, so a caller that needs to act on the layer
  // afterwards can name it instead of hunting for it by data URL. Every
  // existing caller ignores the return and is unaffected.
  const addPhotoLayer = useCallback((dataUrl: string, opts?: { paired?: boolean; origin?: "ai" }): string => {
    const photoId = `photo-${++photoIdCounter}`;
    const paired = opts?.paired === true;
    const origin = opts?.origin;
    setSideData(prev => {
      if (prev.photos.length >= MAX_PHOTOS) return prev;
      const newPhoto: PhotoLayer = {
        id: photoId,
        image: dataUrl,
        ...(paired ? { paired: true } : {}),
        ...(origin ? { origin } : {}),
        // Paired: the bounding box of the upper strip, so the layout is already
        // right at first paint and stays right even if the probe below never
        // fires (a corrupt data URL). The probe then contain-fits INSIDE it.
        // First photo: land at wherever the user dragged the empty
        // placement frame (or zone-fill default if they never moved it).
        // Subsequent photos: stagger at half-size so they don't cover
        // each other completely.
        coords: paired
          ? { x: 0.5, y: PAIRED_PHOTO_Y, scale: PAIRED_PHOTO_BOX_SCALE, scaleY: PAIRED_PHOTO_MAX_SCALE_Y }
          : prev.photos.length === 0
            ? { ...nextPhotoCoords }
            : staggeredPhotoCoords(prev.photos.length),
      };
      return { ...prev, photos: [...prev.photos, newPhoto] };
    });
    // Auto-select the newly added photo so the keyboard delete handler
    // can target it without extra clicks.
    setSelectedLayerId(photoId);

    // Measure natural aspect asynchronously and apply CONTAIN-fit to the
    // photo's window so the entire image is visible by default — no
    // auto-crop, matching Canva / Figma / Photoshop behavior. Source state
    // is set explicitly so renderers skip the legacy cover-fit fallback.
    const probe = new Image();
    probe.onload = () => {
      if (!probe.naturalWidth || !probe.naturalHeight) return;
      const naturalAspect = probe.naturalWidth / probe.naturalHeight;
      const zoneW = zoneForLayers?.scale ?? 1;
      const zoneH = zoneForLayers?.scaleY ?? zoneForLayers?.scale ?? 1;
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => {
          if (p.id !== photoId) return p;
          const coords = containFitCoords(
            p.coords,
            naturalAspect,
            zoneW,
            zoneH,
            paired && !p.userAdjusted,
            p.pairedOrientation,
          );
          return {
            ...p,
            naturalAspect,
            coords,
            sourceScale: coords.scale,
            sourceOffsetX: 0,
            sourceOffsetY: 0,
          };
        }),
      }));
    };
    probe.src = dataUrl;

    // A photo is on the garment — say so, once, for anything that cares. The
    // chat widget listens and may offer a restyle; nothing here depends on it,
    // and no path above waits for or reads a result. Fired for EVERY add
    // (upload, AI transfer, chat handoff) because "a photo arrived" is the
    // fact; the once-per-session decision belongs to the listener, which is the
    // only thing that knows whether its panel is already open.
    announcePhotoUploaded();
    return photoId;
  }, [setSideData, nextPhotoCoords, zoneForLayers]);

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    designStartRef.current("upload");
    const reader = new FileReader();
    reader.onload = () => addPhotoLayer(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = "";
  }, [addPhotoLayer]);

  // ── AI generation handlers ───────────────────────────────────────────
  const handleAiGenerate = useCallback(async (promptOverride?: string) => {
    const text = (promptOverride ?? aiPrompt).trim();
    if (!text || aiGenerating) return;
    // A quoted phrase in the prompt is the slogan to render AS typography.
    // Passed via the `text` generation param (empty when no quote → the
    // model's default "no text" behavior is unchanged). Covers straight,
    // curly, Georgian („…“) and guillemet quotes.
    const slogan = text.match(/[«"„“”'`]([^«»"„“”'`]{2,120})[»"“”'`]/)?.[1]?.trim() ?? "";
    const limit = checkAiLimit();
    if (!limit.allowed) {
      if ('reason' in limit && limit.reason === "guest_limit") {
        setLoginModalMessage('message' in limit ? limit.message : undefined);
        setShowLoginModal(true);
      }
      return;
    }
    setAiGenerating(true);
    setAiStatus("GENERATING_DESIGN");
    setAiResult(null);
    try {
      recordAiGeneration();
      const { config } = productConfig;
      const resolvedSub = config.subProduct || catalog.getDefaultSubProduct(config.product as ProductType);
      const imageResult = catalog.findImageForColor(config.product as ProductType, resolvedSub, config.color as ProductColor, config.view);
      const productImageUrl = imageResult?.entry?.imageUrl ?? null;
      const isExactColor = imageResult?.isExact ?? false;
      const zone = imageResult?.entry?.placementZone;
      const placementCoords = config.placementCoords;
      const isRealistic = /realistic|photo|რეალ/i.test(aiStyle || "");
      // Reinforce the no-garment constraint, mirroring the admin Trend Agent.
      // The user's intent is preserved verbatim; the guard is appended after.
      const characterWithGuard = `${text} ${GUARD_NO_GARMENT}${slogan ? ` ${GUARD_SLOGAN_NO_CARD}` : ""}`;

      let resultImage: string;
      let transferImage: string;
      let transparentImage: string | null;
      let mockupImage: string | null;

      if (!aiWithBackground) {
        // WITHOUT background → full existing pipeline incl. runTransparencyPipeline.
        // Append GUARD_ISOLATE_BG so the subject is rendered on plain white with
        // no scenery — otherwise a scene-y prompt fills the frame and there's
        // nothing for the transparency pipeline to cleanly isolate.
        const gen = await runGenerationPipeline(
          {
            designParams: { character: `${characterWithGuard} ${GUARD_ISOLATE_BG}`, scene: "", style: aiStyle, text: slogan, characterImages: [], sceneImage: null, styleImage: null, textImage: null },
            product: config.product,
            color: config.color,
            // A slogan forces the pro model. "fast" selects
            // gemini-2.5-flash-image, which garbles non-Latin scripts —
            // Georgian slogans come back as scrambled Mtavruli capitals
            // instead of the Mkhedruli that was asked for. This is the model
            // the retired Studio used for text (speed defaulted to "pro"),
            // so it restores the pre-regression behavior. Textless designs
            // stay on flash — no cost change there.
            speed: slogan ? "pro" : "fast",
          },
          placementCoords,
          productImageUrl,
          (s) => setAiStatus(s as AppStatus),
          isExactColor,
          zone,
        );
        // Result panel shows the STANDALONE design (bg-removed artwork), not
        // the watermarked product mockup — the mockup is for the product
        // preview / post-transfer. transferImage stays the transparent artwork
        // so transfer / upscale / try-on operate on the cut-out.
        resultImage = gen.transparentImage;
        transferImage = gen.transparentImage;
        transparentImage = gen.transparentImage;
        mockupImage = gen.mockupImage;
      } else {
        // WITH background → bare generate-design, SKIP the transparency stage.
        // Simple's own layer compositing places it on the product on transfer,
        // so no Stage-3 composite is needed here. The `isRealistic` flag (not a
        // style-string override) selects the verbatim realistic prompt branch
        // in the proxy — identical prompt to runGenerationPipeline's realistic path.
        const { image: rawImage } = await callGemini("generate-design", {
          character: characterWithGuard, scene: "", style: aiStyle, text: slogan,
          characterImages: [], sceneImage: null, styleImage: null, textImage: null,
          product: config.product, color: config.color,
          // Slogan → pro, same reason as the without-background path above.
          // Realistic already required pro (flash is biased toward illustration).
          speed: slogan || isRealistic ? "pro" : "fast", isRealistic,
        });
        resultImage = rawImage;
        transferImage = rawImage;
        transparentImage = null;
        mockupImage = rawImage;
      }

      // DISPLAY (resultImage) gets a "maika.ge" watermark baked in (display-only
      // — transferImage stays clean for transfer/order/upscale/try-on). The
      // SHARE image (downloadImage) must also be watermarked: without-bg's mockup
      // already is (compositeMockup bakes it), but with-bg's mockup is the raw
      // generation, so stamp it here.
      const displayImage = await watermarkForDisplay(resultImage);
      const shareImage = aiWithBackground ? await watermarkForDisplay(mockupImage) : mockupImage;
      setAiResult({ resultImage: displayImage, transferImage, downloadImage: shareImage });
      setAiBlocked(false); // a successful generation means we're not blocked

      // Analytics generations row — mirrors Studio's generation-time insert.
      void (async () => {
        try {
          const genId = crypto.randomUUID();
          const upload = async (dataUrl: string | null, suffix: string) => {
            if (!dataUrl) return null;
            const blob = await fetch(dataUrl).then(r => r.blob());
            const path = `generations/${genId}-${suffix}.png`;
            const { error } = await supabase.storage.from("designs").upload(path, blob, { contentType: "image/png" });
            return error ? null : path;
          };
          const [mockupPath, transparentPath] = await Promise.all([
            upload(mockupImage, "mockup"),
            upload(transparentImage, "transparent"),
          ]);
          await supabase.from("generations").insert({
            user_id: user?.id ?? null,
            session_id: !user ? getGuestSessionId() : null,
            is_guest: !user,
            product: config.product,
            color: config.color,
            style: aiStyle || "simple-ai",
            prompt: text,
            mockup_image_path: mockupPath,
            transparent_image_path: transparentPath,
          });
        } catch (e) {
          console.error("[Simple AI] generations insert failed:", e);
        }
      })();

      // Auto-save to "My Designs" (logged-in only; guests skip).
      if (user) {
        void saveDesign({
          title: text.slice(0, 60) || "AI Design",
          prompt: text,
          product: config.product,
          color: config.color,
          placementX: placementCoords.x,
          placementY: placementCoords.y,
          placementScale: placementCoords.scale,
          transparentImageDataUrl: transparentImage ?? transferImage,
          mockupImageDataUrl: mockupImage ?? transferImage,
        }).catch((e) => console.error("[Simple AI] My Designs save failed:", e));
      }

      trackEvent("design_generated", { product: config.product, mode: "simple-ai" });
    } catch (err) {
      // Anti-abuse block (403): persistent "place an order / contact us" notice
      // in the panel — NOT the login modal (the user is already logged in).
      if (err instanceof GenerationBlockedError) {
        setAiBlocked(true);
      } else if (err instanceof RateLimitError) {
        // Server-side rate limit (429): anon → login modal, authed → toast.
        if (err.requiresLogin) {
          setLoginModalMessage(t(lang, "rateLimit.signIn"));
          setShowLoginModal(true);
        } else {
          toast({ title: t(lang, "rateLimit.slowDownTitle"), description: t(lang, "rateLimit.slowDown") });
        }
      } else {
        toast({ title: t(lang, "simpleAi.error"), description: err instanceof Error ? err.message : undefined, variant: "destructive" });
      }
    } finally {
      setAiGenerating(false);
    }
  }, [aiPrompt, aiStyle, aiWithBackground, aiGenerating, checkAiLimit, recordAiGeneration, productConfig, user, saveDesign, trackEvent, toast, lang]);

  // The body of handleAiTransfer, unchanged, with the new layer's id returned so
  // a replace can be undone. `replacing`: the side's photos were just removed in
  // the same batch, so the (render-time) MAX_PHOTOS count no longer applies —
  // addPhotoLayer still enforces the cap against the fresh state.
  const placeTransfer = useCallback((dataUrl: string, opts?: { replacing?: boolean }): string | null => {
    if (!opts?.replacing && sideData.photos.length >= MAX_PHOTOS) {
      toast({ title: t(lang, "simpleAi.maxPhotos"), variant: "destructive" });
      return null;
    }
    const id = addPhotoLayer(dataUrl, { origin: "ai" });
    toast({ title: t(lang, "simpleAi.transferred") });
    return id;
  }, [sideData.photos.length, addPhotoLayer, toast, lang]);

  // In-panel "Transfer" — behaviour unchanged (always appends).
  const handleAiTransfer = useCallback(() => {
    if (!aiResult) return;
    placeTransfer(aiResult.transferImage);
  }, [aiResult, placeTransfer]);

  // ── Replace / add helpers ─────────────────────────────────────────────
  // ჩანაცვლება: remove the CURRENT side's photo layers in ONE update (lettering
  // stays), and drop every reference that could point at a removed layer: the
  // selection, the chat-photo reuse record and the queued edit / background
  // removals. Returns what was removed, for the undo.
  const beginPlacementReplace = useCallback((): { side: "front" | "back"; removed: PhotoLayer[] } => {
    const side: "front" | "back" = isFront ? "front" : "back";
    const removed = sidePhotosNowRef.current;
    setSideData((prev) => removeSidePhotos<PhotoLayer, SideData>(prev).next);
    setSelectedLayerId(null);
    chatPhotoRef.current = null;
    setPendingEdit(null);
    setPendingRemoveBg(null);
    setPendingRemoveBgId(null);
    setPendingRemoveWhiteId(null);
    return { side, removed };
  }, [isFront, setSideData]);

  // "დიზაინი შეიცვალა · დაბრუნება" for PLACEMENT_UNDO_MS. The snapshot lives
  // only in this closure (memory, never storage). დაბრუნება puts the removed
  // layers back exactly — same objects, so same ids, positions and crops — and
  // removes what the replace placed. Written to the side the replace happened
  // on, even if the customer has switched view since.
  const showPlacementUndo = useCallback((side: "front" | "back", removed: PhotoLayer[], placedIds: string[]) => {
    const setSide = side === "front" ? setFrontData : setBackData;
    const handle = toast({
      title: "დიზაინი შეიცვალა",
      duration: PLACEMENT_UNDO_MS,
      action: (
        <ToastAction
          altText="დაბრუნება"
          className="min-h-11 px-4"
          onClick={() => {
            setSide((prev) => restoreSidePhotos<PhotoLayer, SideData>(prev, removed, placedIds));
            setSelectedLayerId(null);
            handle.dismiss();
          }}
        >
          დაბრუნება
        </ToastAction>
      ),
    });
  }, [toast]);

  // Put an EARLIER generated design back on the garment.
  //
  // Deliberately a sibling of handleAiTransfer rather than a change to it:
  // that one acts on `aiResult`, which only ever holds the latest run, and its
  // behaviour for the customer's usual press must not move. This takes the
  // artwork from the bubble itself and otherwise applies the identical rules —
  // same MAX_PHOTOS guard, same addPhotoLayer, same confirmation toast.
  //
  // ⚠️ The caller passes AiChatMessage.transferImage, the CLEAN artwork. It
  // must never be handed `image`, which watermarkForDisplay has stamped with
  // "maika.ge" and which would print on the garment.
  //
  // Costs nothing to run: no gateway call, no rate-limit row, no quota. It
  // exists precisely so a customer who preferred an earlier version does not
  // have to regenerate — which does cost a slot, and rarely reproduces it.
  const handleTransferPastResult = useCallback((dataUrl: string) => {
    if (sideData.photos.length >= MAX_PHOTOS) {
      toast({ title: t(lang, "simpleAi.maxPhotos"), variant: "destructive" });
      return;
    }
    addPhotoLayer(dataUrl, { origin: "ai" });
    toast({ title: t(lang, "simpleAi.transferred") });
  }, [sideData.photos.length, addPhotoLayer, toast, lang]);

  // Armed by the seeded-generation drain effect below, for the duration of ONE
  // run. A generation the customer started from the panel never sets it, so the
  // manual path keeps its opt-in "Place on t-shirt" press exactly as before.
  //
  // The ref is the source of truth for the transfer decision — it is read and
  // cleared inside an effect and must be exact at that instant. `seededRunActive`
  // mirrors it for RENDERING only (a ref cannot drive the preview overlay,
  // which needs a re-render to appear). The two are set and cleared together.
  const seededRunRef = useRef(false);
  const [seededRunActive, setSeededRunActive] = useState(false);
  // The panel settings a seeded run borrowed, plus what it set them to.
  // Non-null only while a seeded generation is in flight. A ref, not state,
  // because it is written and read inside effects and must be exact at that
  // instant — and because changing it must not itself cause a render.
  const preSeedPanelRef = useRef<{
    style: string;
    withBackground: boolean;
    seededStyle: string;
    seededWithBackground: boolean;
  } | null>(null);
  // Same idea for a seeded background removal — see the drain effect below.
  const [seededRemoveBgActive, setSeededRemoveBgActive] = useState(false);
  // …and for a seeded photo EDIT, which reports through the same overlay.
  const [seededEditActive, setSeededEditActive] = useState(false);

  // Surface each completed generation as a chat message. Keyed on the result
  // object's identity so re-renders don't duplicate the append —
  // handleAiGenerate's internals stay untouched.
  const lastResultRef = useRef<typeof aiResult>(null);
  useEffect(() => {
    if (aiResult && aiResult !== lastResultRef.current) {
      lastResultRef.current = aiResult;
      // `image` is the WATERMARKED display copy; `transferImage` is the clean
      // artwork. Both ride along so an earlier design can go back on the
      // garment later without a regeneration — see MAX_RETAINED_TRANSFERS.
      pushChat({
        role: "assistant",
        image: aiResult.resultImage,
        kind: "generated",
        transferImage: aiResult.transferImage,
      });
      // Batched with the append above, so both land in one commit and the
      // functional updater below already sees the new message.
      pruneRetainedTransfers();
      // A SEEDED run places itself. The customer asked for this design in the
      // chat and was sent here to see it on the garment; leaving it as a
      // thumbnail behind an unseen button is what made a working generation
      // look like a failure. Read-and-clear, so one arming can only ever
      // produce one transfer.
      const wasSeeded = seededRunRef.current;
      seededRunRef.current = false;
      if (wasSeeded) {
        if (needsPlacementChoice(sidePhotosNowRef.current.length, false)) {
          // The side already has a photo → ask (PlacementChoice) instead of
          // stacking the design on top of it. resolvePlacement places it.
          setPendingPlacement({ kind: "transfer", image: aiResult.transferImage });
        } else {
          handleAiTransfer();
          // …and unselected. handleAiTransfer goes through addPhotoLayer, which
          // selects what it adds — right for the customer's own "Place on
          // t-shirt" press, wrong for a design that placed itself while they
          // watched. Both setters land in the same batch, so this one wins.
          // The MANUAL press does not run this line and still arrives selected.
          setSelectedLayerId(null);
        }
      }
    }
  }, [aiResult, pushChat, handleAiTransfer, pruneRetainedTransfers]);

  // Disarm on any generation that ENDED without a result (error, block, rate
  // limit). Without this a failed seeded run would leave the flag armed and the
  // customer's next MANUAL generation would auto-place — the one way this
  // feature could leak into the opt-in path. Declared after the effect above so
  // that on a successful run the transfer has already consumed the flag.
  // Gated on the true→false transition, because on the commit that arms the
  // flag `aiGenerating` is still false in this render and an ungated check
  // would clear it immediately.
  const wasGeneratingRef = useRef(false);
  useEffect(() => {
    if (wasGeneratingRef.current && !aiGenerating) {
      seededRunRef.current = false;
      // Same transition takes the preview overlay down. Clearing it HERE rather
      // than in the result effect means the error, block and rate-limit paths —
      // which never set a result — also stop showing progress.
      setSeededRunActive(false);

      // Give the panel back. A seeded run borrows aiStyle / aiWithBackground to
      // reach handleAiGenerate (which reads them from its closure); without
      // this the borrowed values simply stayed, and the customer's own chip
      // choice was gone for the rest of the session. Restoring on the same
      // true→false transition covers every ending — success, error, block and
      // rate limit — so a failed handoff cannot strand the panel either.
      //
      // ONLY the seed's own value is taken back. The functional updaters read
      // the value at commit time and put the original back only if it is still
      // exactly what the seed set; if the customer tapped a chip while the
      // generation was running, that is a deliberate choice and it stands.
      const borrowed = preSeedPanelRef.current;
      preSeedPanelRef.current = null;
      if (borrowed) {
        setAiStyle((cur) => (cur === borrowed.seededStyle ? borrowed.style : cur));
        setAiWithBackground((cur) =>
          cur === borrowed.seededWithBackground ? borrowed.withBackground : cur,
        );
      }
    }
    wasGeneratingRef.current = aiGenerating;
  }, [aiGenerating]);

  // Share the (already-watermarked) result image via the native share sheet on
  // mobile. downloadImage is the watermarked mockup (without-bg) / watermarked
  // raw (with-bg) — never the clean transferImage. Falls back to a Web-Share
  // text/url, then to a plain download, on platforms without file sharing.
  const handleAiShare = useCallback(async () => {
    if (!aiResult) return;
    const src = aiResult.downloadImage;
    const title = "maika.ge";
    const text = lang === "en" ? "Check out my design on maika.ge" : "ნახე ჩემი დიზაინი maika.ge-ზე";
    try {
      const blob = await fetch(src).then((r) => r.blob());
      const file = new File([blob], "maika-design.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title, text });
        return;
      }
      if (typeof navigator.share === "function") {
        await navigator.share({ title, text, url: window.location.origin });
        return;
      }
      // No Web Share API (most desktops) → download the watermarked image.
      const a = document.createElement("a");
      a.href = src;
      a.download = "maika-design.png";
      a.click();
      toast({ title: lang === "en" ? "Image saved" : "სურათი შენახულია" });
    } catch (err) {
      // User-cancelled the native sheet → no-op. Other errors → toast.
      if (err instanceof Error && err.name === "AbortError") return;
      toast({
        title: lang === "en" ? "Share failed" : "გაზიარება ვერ მოხერხდა",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    }
  }, [aiResult, lang, toast]);

  // Measure a (possibly new) image's natural aspect and re-apply CONTAIN-fit to
  // an EXISTING photo layer — keeps the layer's position, recomputes scale for
  // the new aspect. Mirrors addPhotoLayer's probe; used by background removal,
  // whose transparent cutout can have a different aspect than the original.
  //
  // PAIRED LAYERS. This is the path that would otherwise break the layout, and
  // it is the common case now that one request can carry an edit AND lettering
  // („ამ ფოტოს თავზე დაახურე კეპკა და წარწერა გაუკეთე სალომე"). The plain
  // re-fit preserves the CENTRE and rewrites the box, so the box grows or
  // shrinks about y and the bottom edge moves — sliding an edited photo down
  // over the lettering beneath it, silently, with no way for the text to know.
  // A paired layer therefore re-fits into the same upper strip and keeps its
  // centre pinned at PAIRED_PHOTO_Y, so the bottom edge stays at 0.72 no matter
  // what aspect comes back from the model.
  //
  // MANUAL OVERRIDE WINS. Once the customer has dragged, resized or panned the
  // layer, `userAdjusted` turns the paired refit off and the ordinary re-fit
  // above runs instead — their placement survives the edit, which it would not
  // if we snapped the photo back to the seeded strip underneath them.
  const applyContainFit = useCallback((photoId: string, dataUrl: string) => {
    const probe = new Image();
    probe.onload = () => {
      if (!probe.naturalWidth || !probe.naturalHeight) return;
      const naturalAspect = probe.naturalWidth / probe.naturalHeight;
      const zoneW = zoneForLayers?.scale ?? 1;
      const zoneH = zoneForLayers?.scaleY ?? zoneForLayers?.scale ?? 1;
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => {
          if (p.id !== photoId) return p;
          const coords = containFitCoords(
            p.coords,
            naturalAspect,
            zoneW,
            zoneH,
            !!p.paired && !p.userAdjusted,
            // READ OFF THE LAYER, never a closure: the orientation the customer
            // last chose travels with the layer, so an AI edit or a background
            // removal re-fits into the strip the design is ACTUALLY in rather
            // than flipping it back to the seeded one.
            p.pairedOrientation,
          );
          return {
            ...p,
            naturalAspect,
            coords,
            sourceScale: coords.scale,
            sourceOffsetX: 0,
            sourceOffsetY: 0,
          };
        }),
      }));
    };
    probe.src = dataUrl;
  }, [setSideData, zoneForLayers]);

  // Per-layer "Edit with AI" → Remove background (A2, photo-appropriate path).
  // gemini-proxy "isolate-subject" puts the subject on a GREEN chroma screen,
  // then chromaKeyGreen keys the green to transparency client-side. Photos are
  // deliberately NOT sent through the design pipeline's convert-bg-black +
  // difference matting (runTransparencyPipeline), which returns a silhouette/
  // mask for photographic subjects. Replaces the layer image + re-fits (cutout
  // aspect may differ). 429 → login modal / slow-down toast like other AI calls.
  //
  // GUEST LIMIT. Background removal is a billable model call, and it was the one
  // AI action on this page with NO guest gate: only handleAiGenerate called
  // checkAiLimit, so a guest could run isolate-subject as often as they liked.
  // The only thing that ever stopped them was the server's shared per-IP bucket
  // (gen:ip:*, 4 units/hour, 4 units/day; this action costs 2) — which it spent out from under generation, with
  // no login prompt to explain why the next generation was refused. It now takes
  // the SAME gate and the SAME budget as a generation: the pair below is
  // handleAiGenerate's, unchanged, so a guest has one coherent allowance across
  // both actions instead of two unrelated ones. Logged-in users are unaffected —
  // checkLimit always allows them.
  const handleRemoveBgPhoto = useCallback(async (photo: PhotoLayer) => {
    if (editingPhotoId) return;
    const limit = checkAiLimit();
    if (!limit.allowed) {
      if ("reason" in limit && limit.reason === "guest_limit") {
        setLoginModalMessage("message" in limit ? limit.message : undefined);
        setShowLoginModal(true);
      }
      return;
    }
    setEditingPhotoId(photo.id);
    try {
      recordAiGeneration();
      // GPT path (default since 2026-10-22, src/lib/aiModelSwitch.ts): the model
      // returns a real transparent PNG, so there is no green screen to key and
      // the success check below reads the alpha share instead of keyedFraction.
      // Gemini path: unchanged.
      let transparentImage: string;
      let keyedFraction: number;
      if (USE_GPT_PHOTO_BG) {
        const { image: cutout } = await callGemini("isolate-subject-gpt", { image: photo.image });
        transparentImage = cutout;
        keyedFraction = await transparentShare(cutout);
      } else {
        const { image: greenBg } = await callGemini("isolate-subject", { image: photo.image });
        ({ image: transparentImage, keyedFraction } = await chromaKeyGreen(greenBg));
      }
      // ⚠️ VERIFY BEFORE DECLARING SUCCESS. The model can return the subject on
      // a backdrop that is NOT green — it happened in production, on a beige
      // one — and the key then removes nothing and hands back the image
      // unchanged. This used to be written into the layer with a success
      // toast, and a paying customer's print file went out with the background
      // still on it. keyedFraction is what the key actually removed: measured
      // through the real key, a genuine green backdrop keys 0.34-0.75 of the
      // frame under this action's "roughly centered, similar scale" prompt
      // (0.031 even for an absurd 8px green margin), while a wrong-colour
      // backdrop keys exactly 0. 0.02 is an order of magnitude below every
      // successful measurement and above nothing but true failures.
      if (keyedFraction < 0.02) {
        // The layer keeps the customer's photo exactly as it was. The call was
        // made and billed (recordAiGeneration above) — that is honest; the
        // failure is the model's output, discovered only after the spend.
        toast({
          title: lang === "en" ? "Background removal failed" : "ფონის მოხსნა ვერ მოხერხდა",
          description: lang === "en" ? "Please try again." : "სცადე ხელახლა.",
          variant: "destructive",
        });
        return;
      }
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => (p.id === photo.id ? { ...p, image: transparentImage } : p)),
      }));
      applyContainFit(photo.id, transparentImage);
      toast({ title: lang === "en" ? "Background removed ✓" : "ფონი მოიხსნა ✓" });
    } catch (err) {
      if (err instanceof RateLimitError) {
        if (err.requiresLogin) {
          setLoginModalMessage(t(lang, "rateLimit.signIn"));
          setShowLoginModal(true);
        } else {
          toast({ title: t(lang, "rateLimit.slowDownTitle"), description: t(lang, "rateLimit.slowDown") });
        }
      } else {
        toast({
          title: lang === "en" ? "Background removal failed" : "ფონის მოხსნა ვერ მოხერხდა",
          description: err instanceof Error ? err.message : undefined,
          variant: "destructive",
        });
      }
    } finally {
      setEditingPhotoId(null);
    }
  }, [editingPhotoId, checkAiLimit, recordAiGeneration, applyContainFit, setSideData, toast, lang]);

  // ── The print alone, off a photo of a READY garment (add-only, 2026-11-13) ──
  //
  // The site chat's "extract": true (KB example 5c). A sibling of
  // handleRemoveBgPhoto above, which is untouched: the same guest gate pair, the
  // same replace-the-layer-image + applyContainFit, the same 429 handling. What
  // differs is the call (extractPrintFromPhoto → gemini-proxy
  // "extract-print-web", GPT redraws the print flat on a magenta key, keyed out
  // and trimmed client-side) and the failure rule: a result that is not a print
  // on the key throws, and the layer keeps the customer's photo — never a
  // "done" toast over an unchanged image.
  // What the last seeded extraction came to — read by the chat-sketch effect, so
  // a failed one is reported to the chat instead of a picture of the raw photo.
  const extractResultRef = useRef<"ok" | "failed" | null>(null);
  const handleExtractPrint = useCallback(async (photo: PhotoLayer) => {
    if (editingPhotoId) return;
    const limit = checkAiLimit();
    if (!limit.allowed) {
      extractResultRef.current = "failed";
      if ("reason" in limit && limit.reason === "guest_limit") {
        setLoginModalMessage("message" in limit ? limit.message : undefined);
        setShowLoginModal(true);
      }
      return;
    }
    setEditingPhotoId(photo.id);
    try {
      recordAiGeneration();
      const print = await extractPrintFromPhoto(photo.image);
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => (p.id === photo.id ? { ...p, image: print } : p)),
      }));
      applyContainFit(photo.id, print);
      extractResultRef.current = "ok";
      toast({ title: lang === "en" ? "Print taken from the photo ✓" : "პრინტი ფოტოდან ამოვიღეთ ✓" });
    } catch (err) {
      extractResultRef.current = "failed";
      if (err instanceof RateLimitError) {
        if (err.requiresLogin) {
          setLoginModalMessage(t(lang, "rateLimit.signIn"));
          setShowLoginModal(true);
        } else {
          toast({ title: t(lang, "rateLimit.slowDownTitle"), description: t(lang, "rateLimit.slowDown") });
        }
      } else {
        toast({
          title: lang === "en" ? "Couldn't take the print from the photo" : "პრინტის ამოღება ფოტოდან ვერ მოხერხდა",
          description: err instanceof ExtractPrintError
            ? (lang === "en" ? "The photo is still on the garment as it was. Please try again." : "ფოტო პროდუქტზე უცვლელად დარჩა. სცადე ხელახლა.")
            : err instanceof Error ? err.message : undefined,
          variant: "destructive",
        });
      }
    } finally {
      setEditingPhotoId(null);
    }
  }, [editingPhotoId, checkAiLimit, recordAiGeneration, applyContainFit, setSideData, toast, lang]);

  // Background removal for an AI DESIGN layer (origin "ai") — ADD-ONLY sibling
  // of handleRemoveBgPhoto above, which stays exactly as it was for uploaded
  // photos. isolate-subject keeps only a photo's MAIN SUBJECT and, handed a
  // design, deleted all of its lettering; isolate-design keeps every element
  // and replaces only the background with green, and chromaKeyGreenDesign also
  // keys green trapped inside letters / between rays. Same quota gate, same
  // keyed-fraction check, same toasts, same in-flight flag as the photo path.
  const handleRemoveBgDesign = useCallback(async (photo: PhotoLayer) => {
    if (editingPhotoId) return;
    const limit = checkAiLimit();
    if (!limit.allowed) {
      if ("reason" in limit && limit.reason === "guest_limit") {
        setLoginModalMessage("message" in limit ? limit.message : undefined);
        setShowLoginModal(true);
      }
      return;
    }
    setEditingPhotoId(photo.id);
    try {
      recordAiGeneration();
      const greenBg = await isolateDesign(photo.image);
      const { image: transparentImage, keyedFraction } = await chromaKeyGreenDesign(greenBg);
      // Same failure rule as the photo path: no green backdrop → keep the layer.
      if (keyedFraction < MIN_KEYED_FRACTION) {
        toast({
          title: lang === "en" ? "Background removal failed" : "ფონის მოხსნა ვერ მოხერხდა",
          description: lang === "en" ? "Please try again." : "სცადე ხელახლა.",
          variant: "destructive",
        });
        return;
      }
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => (p.id === photo.id ? { ...p, image: transparentImage } : p)),
      }));
      applyContainFit(photo.id, transparentImage);
      toast({ title: lang === "en" ? "Background removed ✓" : "ფონი მოიხსნა ✓" });
    } catch (err) {
      if (err instanceof GenerationBlockedError) {
        setAiBlocked(true);
      } else if (err instanceof RateLimitError) {
        if (err.requiresLogin) {
          setLoginModalMessage(t(lang, "rateLimit.signIn"));
          setShowLoginModal(true);
        } else {
          toast({ title: t(lang, "rateLimit.slowDownTitle"), description: t(lang, "rateLimit.slowDown") });
        }
      } else {
        toast({
          title: lang === "en" ? "Background removal failed" : "ფონის მოხსნა ვერ მოხერხდა",
          description: err instanceof Error ? err.message : undefined,
          variant: "destructive",
        });
      }
    } finally {
      setEditingPhotoId(null);
    }
  }, [editingPhotoId, checkAiLimit, recordAiGeneration, applyContainFit, setSideData, toast, lang]);

  // Chat edit — the merged panel's free-text / chip edit path. Mirrors the
  // retired handleRestylePhoto pattern exactly (write the result back into the
  // SAME clean p.image slot — never watermarked, flows straight to
  // transfer/order — and re-fit since the output aspect may differ), with the
  // proxy action switched by mode: "edit" → edit-image (general
  // instruction-following, e.g. "add a hat"), "restyle" → restyle
  // (style-transfer-only guard; used by the preset chips). Appends the result
  // (or an error note) to the chat transcript.
  const handleChatEdit = useCallback(async (photo: PhotoLayer, instruction: string, mode: "edit" | "restyle") => {
    if (editingPhotoId || chatEditingId || aiGenerating) return;
    const text = instruction.trim();
    if (!text) return;
    // GUEST LIMIT. Both branches below are billable model calls — and both run
    // on the PRO image model, so a chat edit costs strictly more than a
    // generation does. This path had no client gate at all: handleAiGenerate
    // and handleRemoveBgPhoto each took one, and a restyle preset chip is a
    // ONE-TAP trigger, so a guest could spend their whole server-side budget
    // here without ever being told a limit existed. The pair below is
    // handleRemoveBgPhoto's, unchanged, so the three AI actions on this page
    // now share one coherent allowance instead of two gated and one open.
    // Logged-in users are unaffected — checkLimit always allows them.
    const limit = checkAiLimit();
    if (!limit.allowed) {
      if ("reason" in limit && limit.reason === "guest_limit") {
        setLoginModalMessage("message" in limit ? limit.message : undefined);
        setShowLoginModal(true);
      }
      return;
    }
    setChatEditingId(photo.id);
    try {
      recordAiGeneration();
      const edited = mode === "restyle"
        ? await restyleImage(photo.image, text)
        : await editImage(photo.image, text);
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => (p.id === photo.id ? { ...p, image: edited } : p)),
      }));
      applyContainFit(photo.id, edited);
      pushChat({ role: "assistant", image: edited, kind: "edited" });
    } catch (err) {
      if (err instanceof GenerationBlockedError) {
        setAiBlocked(true);
      } else if (err instanceof RateLimitError) {
        if (err.requiresLogin) {
          setLoginModalMessage(t(lang, "rateLimit.signIn"));
          setShowLoginModal(true);
        } else {
          toast({ title: t(lang, "rateLimit.slowDownTitle"), description: t(lang, "rateLimit.slowDown") });
        }
      } else {
        toast({
          title: lang === "en" ? "Edit failed" : "რედაქტირება ვერ მოხერხდა",
          description: err instanceof Error ? err.message : undefined,
          variant: "destructive",
        });
      }
      pushChat({
        role: "assistant",
        text: lang === "en" ? "Couldn't apply that — please try again." : "ვერ შესრულდა — სცადე თავიდან.",
        kind: "error",
      });
    } finally {
      setChatEditingId(null);
    }
  }, [editingPhotoId, chatEditingId, aiGenerating, checkAiLimit, recordAiGeneration, applyContainFit, setSideData, pushChat, toast, lang]);

  // Shared tail of the two ADD-ONLY chat paths below: same error handling and
  // the same "couldn't apply that" bubble as handleChatEdit (which is untouched).
  const reportChatEditError = useCallback((err: unknown) => {
    if (err instanceof GenerationBlockedError) {
      setAiBlocked(true);
    } else if (err instanceof RateLimitError) {
      if (err.requiresLogin) {
        setLoginModalMessage(t(lang, "rateLimit.signIn"));
        setShowLoginModal(true);
      } else {
        toast({ title: t(lang, "rateLimit.slowDownTitle"), description: t(lang, "rateLimit.slowDown") });
      }
    } else {
      toast({
        title: lang === "en" ? "Edit failed" : "რედაქტირება ვერ მოხერხდა",
        description: err instanceof Error ? err.message : undefined,
        variant: "destructive",
      });
    }
    pushChat({
      role: "assistant",
      text: lang === "en" ? "Couldn't apply that — please try again." : "ვერ შესრულდა — სცადე თავიდან.",
      kind: "error",
    });
  }, [pushChat, toast, lang]);

  // Chat edit that asks for the BACKGROUND gone („ფონი მოაშორე", "remove the
  // background and …"). ADD-ONLY: handleChatEdit sent these to edit-image, and
  // because the model cannot output alpha it painted a checkerboard into the
  // pixels. Here the edit runs as edit-image-cutout (result on #00FF00), the
  // green is keyed, and if the model ignored the green the result goes through
  // isolate-design ONCE and is keyed again. Nothing usable → the layer is left
  // exactly as it was and the customer is told.
  //
  // KEY BY ORIGIN. A design (origin "ai") uses chromaKeyGreenDesign, which also
  // keys green trapped inside letters. An uploaded photo keeps chromaKeyGreen's
  // border-only rule, so a genuinely green area inside a photo is never holed.
  //
  // COST: one generation off the allowance (same gate pair as handleChatEdit);
  // one pro-tier call, two when the fallback runs.
  const handleChatEditCutout = useCallback(async (photo: PhotoLayer, instruction: string) => {
    if (editingPhotoId || chatEditingId || aiGenerating) return;
    const text = instruction.trim();
    if (!text) return;
    const limit = checkAiLimit();
    if (!limit.allowed) {
      if ("reason" in limit && limit.reason === "guest_limit") {
        setLoginModalMessage("message" in limit ? limit.message : undefined);
        setShowLoginModal(true);
      }
      return;
    }
    setChatEditingId(photo.id);
    try {
      recordAiGeneration();
      const green = await editImageCutout(photo.image, text);
      const result = await keyDesignCutout(green, {
        key: photo.origin === "ai" ? chromaKeyGreenDesign : chromaKeyGreen,
        isolate: isolateDesign,
      });
      if (!result.image) {
        toast({
          title: lang === "en" ? "Background removal failed" : "ფონის მოხსნა ვერ მოხერხდა",
          description: lang === "en" ? "Please try again." : "სცადე ხელახლა.",
          variant: "destructive",
        });
        pushChat({
          role: "assistant",
          text: lang === "en" ? "Couldn't remove the background — please try again." : "ფონი ვერ მოიხსნა — სცადე თავიდან.",
          kind: "error",
        });
        return;
      }
      const cutout = result.image;
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => (p.id === photo.id ? { ...p, image: cutout } : p)),
      }));
      applyContainFit(photo.id, cutout);
      pushChat({ role: "assistant", image: cutout, kind: "edited" });
    } catch (err) {
      reportChatEditError(err);
    } finally {
      setChatEditingId(null);
    }
  }, [editingPhotoId, chatEditingId, aiGenerating, checkAiLimit, recordAiGeneration, applyContainFit, setSideData, pushChat, reportChatEditError, toast, lang]);

  // "Remove the WHITE from the design" („დიზაინიდან ამოიღე ყველა თეთრი ფერი")
  // — both chats. ADD-ONLY. Runs the EXISTING white-removal transparency
  // pipeline, runTransparencyPipeline, unchanged and called as-is
  // (convert-bg-black + difference matting, with its own white-threshold
  // fallback). The layer is flattened onto white first, because a design placed
  // from the AI chat is usually already transparent and that pipeline expects
  // artwork on clean white.
  //
  // COST: one generation off the allowance (same gate pair as the other AI
  // actions here). Model side: one convert-bg-black call (flash; not in the
  // server's BILLABLE_ACTIONS, so no server rate-limit unit).
  const handleRemoveWhite = useCallback(async (photo: PhotoLayer) => {
    if (editingPhotoId || chatEditingId || aiGenerating) return;
    const limit = checkAiLimit();
    if (!limit.allowed) {
      if ("reason" in limit && limit.reason === "guest_limit") {
        setLoginModalMessage("message" in limit ? limit.message : undefined);
        setShowLoginModal(true);
      }
      return;
    }
    setChatEditingId(photo.id);
    try {
      recordAiGeneration();
      const onWhite = await flattenOnWhite(photo.image);
      const { transparentImage } = await runTransparencyPipeline(onWhite, { isRealistic: false });
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p => (p.id === photo.id ? { ...p, image: transparentImage } : p)),
      }));
      applyContainFit(photo.id, transparentImage);
      pushChat({ role: "assistant", image: transparentImage, kind: "edited" });
    } catch (err) {
      reportChatEditError(err);
    } finally {
      setChatEditingId(null);
    }
  }, [editingPhotoId, chatEditingId, aiGenerating, checkAiLimit, recordAiGeneration, applyContainFit, setSideData, pushChat, reportChatEditError]);

  // ── Chat orchestration (merged panel) ──────────────────────────────────
  // Routing rule: no photo layers → free text is a text-to-image prompt
  // (handleAiGenerate, untouched); a photo exists → free text is an edit
  // command for the ACTIVE layer (selected, else most recent) via edit-image.
  // Preset chips stay on restyle; the bg chip stays on handleRemoveBgPhoto.
  const activeChatPhoto =
    sideData.photos.find(p => p.id === selectedLayerId) ??
    sideData.photos[sideData.photos.length - 1] ??
    null;

  const chatBusy = aiGenerating || chatEditingId !== null || editingPhotoId !== null;

  const handleChatSubmit = useCallback(() => {
    const text = aiPrompt.trim();
    if (!text || chatBusy) return;
    designStartRef.current("ai");
    pushChat({ role: "user", text });
    // Background / white removal requests get paths that produce REAL
    // transparency (lib/cutoutIntent). Everything else is unchanged.
    const cutout = activeChatPhoto ? cutoutIntent(text) : null;
    if (activeChatPhoto && cutout === "white") {
      handleRemoveWhite(activeChatPhoto);
    } else if (activeChatPhoto && cutout === "background") {
      handleChatEditCutout(activeChatPhoto, text);
    } else if (activeChatPhoto) {
      handleChatEdit(activeChatPhoto, text, "edit");
    } else {
      lastGenPromptRef.current = text;
      handleAiGenerate(text);
    }
    setAiPrompt("");
  }, [aiPrompt, chatBusy, activeChatPhoto, handleChatEdit, handleChatEditCutout, handleRemoveWhite, handleAiGenerate, pushChat]);

  const handleChatPresetChip = useCallback((preset: { ge: string; en: string; instruction: string }) => {
    if (!activeChatPhoto || chatBusy) return;
    pushChat({ role: "user", text: lang === "en" ? preset.en : preset.ge });
    handleChatEdit(activeChatPhoto, preset.instruction, "restyle");
  }, [activeChatPhoto, chatBusy, handleChatEdit, pushChat, lang]);

  const handleChatRemoveBg = useCallback(() => {
    if (!activeChatPhoto || chatBusy) return;
    pushChat({ role: "user", text: lang === "en" ? "Remove background" : "ფონის მოხსნა" });
    if (activeChatPhoto.origin === "ai") {
      // An AI design: keep every letter (isolate-design + design key).
      handleRemoveBgDesign(activeChatPhoto);
    } else {
      handleRemoveBgPhoto(activeChatPhoto);
    }
  }, [activeChatPhoto, chatBusy, handleRemoveBgPhoto, handleRemoveBgDesign, pushChat, lang]);

  const handleChatRegenerate = useCallback(() => {
    if (chatBusy || !lastGenPromptRef.current) return;
    pushChat({ role: "user", text: lastGenPromptRef.current });
    handleAiGenerate(lastGenPromptRef.current);
  }, [chatBusy, handleAiGenerate, pushChat]);

  // Open the inline virtual try-on modal with the generated design. TryOnModal
  // owns the whole flow (person upload → gemini-proxy "virtual-tryon" → result)
  // including its own 429 handling, so the user stays inside Simple.
  const handleAiTryOn = useCallback(() => {
    if (!aiResult) return;
    if (openTryOnFreshRef.current) void openTryOnFreshRef.current();
    else setShowTryOn(true);
  }, [aiResult]);

  // Proceed from a try-on RESULT straight to the order flow. Ensures the
  // tried-on design is actually placed on the product (reusing the same
  // addPhotoLayer path as transfer; it self-guards MAX_PHOTOS), then opens
  // the existing Simple OrderDialog. Mockups are rebuilt by the debounced
  // recompute effect from the updated design and read live by OrderDialog
  // at submit time. Wired into TryOnModal via its optional onOrder prop.
  const handleAiOrder = useCallback(() => {
    if (!aiResult) return;
    const alreadyPlaced = sideData.photos.some(p => p.image === aiResult.transferImage);
    if (!alreadyPlaced) addPhotoLayer(aiResult.transferImage, { origin: "ai" });
    setShowTryOn(false);
    // Size gate mirrors the main order button: brand-sized products (and
    // phone cases) need a size before the order form can open.
    const needsSize = (BRAND_SIZES[productConfig.config.subProduct]?.length > 0) || productConfig.config.product === "Phone Case";
    if (needsSize && !productConfig.config.size) {
      setSizeError(true);
      document.getElementById("size-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSizeError(false);
    setOrderDialogOpen(true);
  }, [aiResult, sideData.photos, addPhotoLayer, productConfig.config.subProduct, productConfig.config.product, productConfig.config.size]);

  const aiTransferLabel = (() => {
    const p = productConfig.config.product;
    if (p === "T-Shirt") return t(lang, "simpleAi.transferTshirt");
    if (p === "Hoodie") return t(lang, "simpleAi.transferHoodie");
    if (p === "Tote Bag") return t(lang, "simpleAi.transferBag");
    return t(lang, "simpleAi.transferDefault");
  })();

  const removePhoto = (id: string) => {
    setSideData(prev => ({
      ...prev,
      photos: prev.photos.filter(p => p.id !== id),
    }));
    if (selectedLayerId === id) setSelectedLayerId(null);
  };

  // ── Text layers (multi-text) ──────────────────────────────────────────
  const addTextLayer = useCallback(() => {
    designStartRef.current("text");
    const id = `text-${++textIdCounter}`;
    setSideData(prev => {
      if (prev.texts.length >= MAX_TEXTS) return prev;
      const newText: TextLayer = {
        id,
        content: "",
        font: FONTS[0],
        color: "#000000",
        coords: staggeredTextCoords(prev.texts.length),
      };
      return { ...prev, texts: [...prev.texts, newText] };
    });
    // Auto-select so the empty text's DraggablePlacement frame + handles show
    // immediately — the user can position it first, then type into it.
    setSelectedLayerId(id);
    setOpenFontPickerId(null);
  }, [setSideData]);

  const updateText = useCallback((id: string, patch: Partial<Omit<TextLayer, "id">>) => {
    setSideData(prev => ({
      ...prev,
      texts: prev.texts.map(tl => tl.id === id ? { ...tl, ...patch } : tl),
    }));
  }, [setSideData]);

  const removeText = useCallback((id: string) => {
    setSideData(prev => ({
      ...prev,
      texts: prev.texts.filter(tl => tl.id !== id),
    }));
    setSelectedLayerId(prev => (prev === id ? null : prev));
    setOpenFontPickerId(prev => (prev === id ? null : prev));
  }, [setSideData]);

  // ── Constructor seed intake (one-shot) ───────────────────────────────
  // A sender (today: the /chat "ესკიზის ნახვა" button) stashes a design in
  // localStorage and opens "/?constructor=1" in a NEW TAB. localStorage is used
  // because sessionStorage is per-tab and would be empty here.
  //
  // The seed is CONSUMED on mount — read and deleted in one step, into a ref,
  // BEFORE anything is applied — so it can never replay, and so the phased
  // application below can keep reading it after it is gone from storage.
  //
  // Product / brand / colour / side travel INSIDE the same seed (their usual
  // home, `maika-product-config`, is sessionStorage and is likewise empty in a
  // new tab), and are applied through useProductConfig's own setters one phase
  // per effect run — setProduct resets brand and colour, so the order
  // product → brand → colour → side matters and each must settle before the
  // next. Layers are only added once the config matches.
  //
  // APPENDS ONLY: existing frontData/backData layers are never cleared or
  // replaced, and a side already at MAX_PHOTOS / MAX_TEXTS silently skips that
  // layer rather than dropping the customer's own work.
  const seedAppliedRef = useRef(false);
  const seedRef = useRef<ConstructorSeed | null | undefined>(undefined);
  // Bumped when a seed arrives IN-PLACE (see the listener below). The seed
  // effect re-runs on it; a ref alone would not wake it.
  const [seedNonce, setSeedNonce] = useState(0);
  useEffect(() => {
    if (seedAppliedRef.current) return;
    if (seedRef.current === undefined) {
      // Reads AND deletes in one step, before any of it is applied.
      // …or, coming BACK from the bank's page, the showroom order this tab had
      // (constructorSeed.ts: restoreShowroomSeedOnBack)
      seedRef.current = consumeConstructorSeed() ?? restoreShowroomSeedOnBack();
      stashShowroomSeed(seedRef.current);
    }
    const seed = seedRef.current;
    if (!seed) {
      seedAppliedRef.current = true;
      return;
    }

    // Product selection, one phase per run (each setter resets the next level).
    if (seed.product && seed.product !== productConfig.config.product) {
      productConfig.setProduct(seed.product as ProductType);
      return;
    }
    if (seed.subProduct && seed.subProduct !== productConfig.config.subProduct) {
      productConfig.setSubProduct(seed.subProduct);
      return;
    }
    if (seed.color && seed.color !== productConfig.config.color) {
      productConfig.setColor(seed.color as ProductColor);
      return;
    }
    // Align the view before seeding; this effect re-runs once it settles.
    if (seed.side && seed.side !== currentView) {
      productConfig.setView(seed.side);
      return;
    }
    // A chest placement for a PHOTO is applied through the constructor's own
    // mechanism: nextPhotoCoords is "where the empty frame sits", and
    // addPhotoLayer uses it verbatim for the first photo. Set it, then let this
    // effect re-run and add the layer — deterministic, with no post-hoc patch
    // racing addPhotoLayer's async contain-fit probe (which preserves x/y and
    // recomputes scale from whatever base it finds).
    // ADD-ONLY (2026-11-14): EXACT coords from the showroom designer win over
    // every layout below — the visitor placed the print there and saw it printed.
    // Same mechanism as the chest: set nextPhotoCoords, re-run, and addPhotoLayer
    // lands the side's first photo on it verbatim. A chat seed has no
    // photoCoords / textCoords, so `exact` is false and nothing below changes.
    const exactPhoto = seed.image && seed.photoCoords ? seed.photoCoords : null;
    const exact = !!exactPhoto || !!seed.textCoords;
    if (exactPhoto) {
      if (nextPhotoCoords.x !== exactPhoto.x || nextPhotoCoords.y !== exactPhoto.y || nextPhotoCoords.scale !== exactPhoto.scale || nextPhotoCoords.scaleY !== exactPhoto.scaleY) {
        setNextPhotoCoords({ ...exactPhoto });
        return;
      }
    }
    const chest = !exact && (seed.placement === "left-chest" || seed.placement === "right-chest")
      ? seed.placement
      : null;
    if (seed.image && chest) {
      const want = chestPhotoCoords(chest);
      if (nextPhotoCoords.x !== want.x || nextPhotoCoords.y !== want.y || nextPhotoCoords.scale !== want.scale) {
        setNextPhotoCoords(want);
        return;
      }
    }
    // Same mechanism for a seeded GENERATION that asked for the chest or a
    // small print („გულთან პატარა გული"). Its result reaches the garment through
    // handleAiTransfer → addPhotoLayer, which lands the side's first photo at
    // nextPhotoCoords verbatim — so set it here, BEFORE the generation is
    // queued below, and let this effect re-run. handleAiGenerate never reads
    // nextPhotoCoords, so the product it generates against is unaffected; and
    // a seed without one of these placements skips this block entirely.
    const genCoords = seed.generate && !seed.image ? seededGenerationCoords(seed.placement) : null;
    if (genCoords) {
      if (nextPhotoCoords.x !== genCoords.x || nextPhotoCoords.y !== genCoords.y || nextPhotoCoords.scale !== genCoords.scale) {
        setNextPhotoCoords(genCoords);
        return;
      }
    }

    // PAIRED LAYOUT — the seed carries a photo AND lettering, with no explicit
    // position asked for. Photo into the zone's upper strip, lettering beneath.
    //
    // The two excluded placements are excluded because they are POSITIONAL
    // REQUESTS the customer made out loud: a chest print goes on the chest, and
    // a jersey back is the name-above-number arrangement. Overriding either with
    // this layout would be ignoring what they said. Everything else — no
    // placement, "center", "small" — is us choosing, so we choose the layout
    // that doesn't put the words on top of the picture.
    const pairedSeed =
      !!seed.image &&
      !!seed.text?.trim() &&
      !chest &&
      !exact &&
      seed.placement !== "jersey-back";

    // REPLACE / ADD. A photo arriving onto a side that already has one is held
    // until the customer answers (PlacementChoice); the answer re-runs this
    // same drain with the decision in placementDecisionRef. Read-and-clear, and
    // read HERE — after the product ladder has settled — so a re-run that has
    // to step through the ladder again still finds it.
    const decision = placementDecisionRef.current;
    placementDecisionRef.current = null;
    if (seed.image && decision === null) {
      const trackedNow = chatPhotoRef.current;
      const sameChatAttachment =
        !!trackedNow &&
        trackedNow.source === seed.image &&
        photosRef.current.some((p) => p.id === trackedNow.layerId);
      if (needsPlacementChoice(sidePhotosNowRef.current.length, sameChatAttachment)) {
        seedAppliedRef.current = true;
        setPendingPlacement({ kind: "seed", seed });
        return;
      }
    }

    seedAppliedRef.current = true;

    // ADD-ONLY (2026-11-14): the showroom's "შეკვეთა" asked for the order form.
    // Queued, not run: the layers below are not committed yet. Drained by the
    // pendingOrder effect further down.
    if (seed.order) setPendingOrder({ size: seed.size, image: !!seed.image, text: !!seed.text?.trim() });
    if (seed.order || seed.tryOn) setShowroomOrder(true);
    if (seed.order) {
      try { sessionStorage.setItem(FROM_SHOWROOM_KEY, "1"); } catch { /* ignore */ }
    }
    // ADD-ONLY (2026-11-23): the showroom's "ვირტუალური გასახდელი" asked for the
    // fitting room. Queued like the order; drained by the pendingTryOn effect.
    if (seed.tryOn) setPendingTryOn(true);
    // ADD-ONLY (2026-11-14): a chained seed — the showroom's other side — is
    // queued the same way and fed back through THIS drain once this one settled.
    // ADD-ONLY (2026-11-14): a plain design seed (the chat's sketch) is also
    // photographed for the chat once it has settled — see the pendingShot effect.
    if (!seed.order && !seed.then && !seed.generate && (seed.image || seed.text?.trim())) {
      extractResultRef.current = null;
      setPendingShot({ image: !!seed.image, text: !!seed.text?.trim(), extract: !!seed.extractPrint });
    }
    if (seed.then) setPendingNextSeed({ seed: seed.then, image: !!seed.image, text: !!seed.text?.trim() });

    // A seeded GENERATION is queued, not run, and queued only HERE — after the
    // product ladder above has settled. handleAiGenerate reads
    // productConfig.config to resolve the product image, exact-colour flag and
    // placement zone it generates against, so starting it any earlier would
    // generate for the product the customer was on, not the one they asked for.
    // The queue is drained by the effect below; see it for the rest.
    if (seed.generate) setPendingGen(seed.generate);

    // Photo: reuse the existing add path so the async naturalAspect probe and
    // contain-fit behave exactly as they do for a manual upload.
    //
    // ⚠️ ONE LAYER PER CHAT ATTACHMENT. This used to add unconditionally, so a
    // customer who already had their photo on the garment and asked the chat to
    // change it got a SECOND layer — the new one centred at half scale over the
    // old, which reads as a bad crop. Confirmed from a production screenshot.
    //
    // Deduplicating on the data URL is not enough, and this is the whole
    // difficulty: it works for the FIRST edit, where the attachment and the
    // layer's image are byte-identical, and fails for the second, because by
    // then handleChatEdit has replaced the layer's image with the edited result
    // and the attachment matches nothing. So what is remembered is not what the
    // layer LOOKS like but where it CAME FROM — the attachment that produced
    // it, paired with the id of the layer it produced. The codebase already
    // reached for exactly this when the edit-then-removal chain switched from a
    // data URL to an id "because the edit replaces the image the URL refers
    // to"; this is the same move, one step earlier.
    if (seed.image) {
      const tracked = chatPhotoRef.current;
      // Reusable only when BOTH still hold: the same attachment is in play, and
      // the layer it made is still on the garment. A customer who attaches a
      // DIFFERENT photo gets a second layer, which is what they asked for; one
      // who deleted the layer gets a fresh one.
      const reuse =
        !!tracked &&
        tracked.source === seed.image &&
        photosRef.current.some((p) => p.id === tracked.layerId);
      // Reuse changes NOTHING about the layer — not its box, not its paired
      // marks, not userAdjusted. It is already placed; the edit that follows
      // replaces its image and applyContainFit re-fits it from its own state,
      // exactly as the left panel's chips do.
      // ჩანაცვლება: the side's photos go in the same batch, just before the add,
      // so the new design lands as the side's FIRST photo (full placement, not
      // the half-size stagger).
      const replaced = decision === "replace" && !reuse ? beginPlacementReplace() : null;
      const targetId = reuse
        ? (tracked as { source: string; layerId: string }).layerId
        : addPhotoLayer(seed.image, { paired: pairedSeed });
      chatPhotoRef.current = { source: seed.image, layerId: targetId };
      if (replaced) showPlacementUndo(replaced.side, replaced.removed, [targetId]);
      // Background removal and the photo EDIT are both QUEUED, not run — the
      // layer does not exist until React commits the add above. The effects
      // below wait for it and then hand it to the constructor's own
      // handleRemoveBgPhoto / handleChatEdit. Same shape as the generation queue
      // a few lines up, and for the same reason.
      //
      // ORDER, when the customer asked for BOTH ("remove the background and put
      // glasses on the dog"): EDIT FIRST, then removal. Three reasons, and they
      // all point the same way. The edit model reads the whole photo, so it does
      // better with the background still there than with a subject floating on
      // transparency. Removal is a cleanup pass, so it belongs last, where it
      // also cuts around whatever the edit just added. And reversed, the edit
      // would re-render a background over the cutout and silently undo the
      // removal the customer asked for.
      //
      // So the edit OWNS the chain when both are set: it queues the removal
      // itself once it has finished, keyed by layer id rather than data URL
      // because the edit replaces the image the URL refers to.
      if (seed.extractPrint) {
        // ADD-ONLY (2026-11-13): a photo of a ready garment → its print alone.
        // Alone in its chain: an edit or a background removal after it has
        // nothing left to do (buildMockupSeed already drops removeBackground).
        setPendingExtract(targetId);
      } else if (seed.editPrompt) {
        setPendingEdit({
          layerId: targetId,
          prompt: seed.editPrompt,
          thenRemoveBg: !!seed.removeBackground,
          ...(seed.removeWhite ? { thenRemoveWhite: true } : {}),
        });
      } else if (seed.removeBackground) {
        setPendingRemoveBg(targetId);
      } else if (seed.removeWhite) {
        // White removal on the seeded layer — same queue-until-committed shape.
        // removeBackground wins when both are set, here and in the edit chain.
        setPendingRemoveWhiteId(targetId);
      }
    }

    // White removal with NO photo in the seed: the site assistant was asked to
    // change the design the customer is ALREADY looking at. Target the same
    // layer the constructor chat would (selected, else the most recent on this
    // side). No design on the garment → say so; nothing is spent.
    if (!seed.image && seed.removeWhite) {
      const photosNow = photosRef.current;
      const target =
        photosNow.find((p) => p.id === selectedLayerIdRef.current) ??
        photosNow[photosNow.length - 1] ??
        null;
      if (target) {
        setPendingRemoveWhiteId(target.id);
      } else {
        toast({
          title: lang === "en"
            ? "There is no design on the product yet."
            : "პროდუქტზე დიზაინი ჯერ არ არის.",
        });
      }
    }

    // Text: same layer shape addTextLayer builds (Georgian FONTS[0], black,
    // staggered coords) but with the seeded content, so the rasterisation
    // effect picks it up and fills naturalAspect normally.
    const seedText = seed.text?.trim();
    const seedNumber = seed.number?.trim();
    // A jersey back is TWO prints. Only here — every other placement is one
    // layer, and the number is ignored without it.
    const jersey = seed.placement === "jersey-back" && !!seedNumber;
    // The hex actually put on the layer, carried out to the toast below so it
    // can name the colour it really used. Captured rather than recomputed: the
    // contrast decision is made exactly once, in the branch below, and this is
    // only a copy of its answer.
    let appliedTextColor: string | null = null;
    if (seedText) {
      // An EXPLICIT choice is honoured even when it reads badly: a customer who
      // asked for black lettering on a black shirt gets black — that is their
      // call to make, and second-guessing it would be worse than obeying it.
      //
      // The fallback runs ONLY when they named no colour at all, or named one
      // the palette has no word for. Those are the cases where the old
      // unconditional black default produced black-on-black and the
      // seeded design arrived invisible. The garment name comes from the
      // already-resolved config; COLORS maps it to the same hex the swatch and
      // the composite use.
      const explicitColor = resolveTextColorHex(seed.textColor);
      const seedColor =
        explicitColor ??
        contrastingTextColorHex(COLORS.find((c) => c.name === productConfig.config.color)?.hex);
      appliedTextColor = seedColor;
      const nameId = `text-${++textIdCounter}`;
      const numberId = jersey ? `text-${++textIdCounter}` : null;
      setSideData((prev) => {
        // Both layers or neither: a name with the number silently dropped for
        // want of one slot would look like the arrangement simply failed.
        const needed = jersey ? 2 : 1;
        if (prev.texts.length + needed > MAX_TEXTS) return prev;
        const mkText = (id: string, content: string, coords: PlacementCoords): TextLayer => ({
          id,
          content,
          // the showroom's font when it is one of the constructor's own (add-only)
          font: (seed.font && FONTS.find((f) => f.family === seed.font)) || FONTS[0],
          // Palette-only: an unknown name resolves to null and falls back to
          // the default, so an arbitrary hex can never be injected.
          color: seedColor,
          coords,
        });
        if (jersey && numberId) {
          return {
            ...prev,
            texts: [
              ...prev.texts,
              mkText(nameId, seedText, JERSEY_NAME_COORDS),
              mkText(numberId, seedNumber as string, JERSEY_NUMBER_COORDS),
            ],
          };
        }
        // "small" reproduces the pre-2026-08 seeded size exactly
        // (staggeredTextCoords(0) IS DEFAULT_TEXT_COORDS); anything else
        // centred — including no placement — gets the standard print, raised
        // on Sport so it sits on the jersey chest rather than its hem.
        const baseTextCoords = seed.textCoords
          ? { x: seed.textCoords.x, y: seed.textCoords.y, scale: seed.textCoords.scale }
          : chest
          ? chestTextCoords(chest)
          : seed.placement === "small"
            ? staggeredTextCoords(prev.texts.length)
            : seededTextCoordsFor(productConfig.config.product, prev.texts.length);
        const newText = mkText(
          nameId,
          seedText,
          // PAIRED: the photo has been fitted into the zone's upper strip, so
          // the lettering takes the band beneath it. Only y moves — the size
          // stays whatever the branch above chose, so a "small" seed is still
          // small and the raster effect's aspect fit is unaffected.
          //
          // y is a CONSTANT, not derived from the photo, which is what makes it
          // settable here at all: the photo's real geometry does not exist yet
          // (its coords are the placeholder box until the load probe fires) and
          // the text is never repositioned afterwards, so there is no second
          // move to see.
          pairedSeed ? { ...baseTextCoords, y: PAIRED_TEXT_Y, scale: baseTextCoords.scale * DEFAULT_PRINT_FILL } : baseTextCoords,
        );
        return {
          ...prev,
          texts: [
            ...prev.texts,
            // The paired marks travel WITH the layer, because the height cap is
            // applied later — by the rasterisation effect, once the word has
            // actually been measured. `pairedBaseScale` is the width the branch
            // above chose (0.8 normally, 0.4 for a "small" seed), so the cap
            // stays a pure function of the word and never ratchets.
            pairedSeed
              ? { ...newText, paired: true, pairedBaseScale: baseTextCoords.scale * DEFAULT_PRINT_FILL }
              : newText,
          ],
        };
      });
    }

    // A SEEDED layer arrives UNSELECTED.
    //
    // addPhotoLayer selects whatever it adds, and the text branch above used to
    // do the same. That is right for a manual add — the customer is mid-edit and
    // wants the handles — but a customer arriving from the chat asked to SEE
    // their design on the garment. The selection frame's resize and rotate
    // handles read as an editing state they did not ask for, over the very thing
    // they came to look at.
    //
    // Cleared once, after BOTH add paths, so it covers a seeded photo, a seeded
    // text layer, and a seed that carried both. Tapping the design selects it
    // exactly as it does for any layer already on the garment; nothing else
    // about selection changes.
    if (seed.image || seedText) setSelectedLayerId(null);

    // SAY SO when a requested lettering colour could not be honoured.
    //
    // The parser resolves a textColor to the nearest name in the same family,
    // so this only fires when the request had no family here at all —
    // „ოქროსფერ-ვერცხლისფერი", a raw hex, a shade the palette has no word for.
    // The layer still gets a palette colour, because a text layer must have
    // SOME colour; what changes is that the customer is told rather than left
    // to wonder why their request came out a different colour. They can then
    // pick from the palette, which is two taps away with the layer already on
    // the garment.
    //
    // NAME THE COLOUR WE ACTUALLY USED. This said "black" unconditionally, which
    // was true only while the fallback WAS unconditionally black. Since the
    // contrast fallback shipped it is white on a dark garment — and on a dark
    // garment the old message was simply false, telling the customer their
    // lettering was black while they looked at white lettering.
    //
    // Read back off the applied hex, not recomputed: the palette carries both
    // the hex and the name, so this is a lookup, and the contrast decision is
    // never made twice. If a hex ever had no palette name the hex itself is
    // shown — unlovely, but true, and never the wrong colour's name.
    if (seedText && seed.textColor && !resolveTextColorHex(seed.textColor)) {
      const appliedName = TEXT_COLORS.find(
        (c) => c.hex.toLowerCase() === appliedTextColor?.toLowerCase(),
      )?.name;
      // colorKa falls back to the English name for a palette colour with no
      // Georgian mapping (Gold, Navy), which t() would render as the raw key
      // path "colors.Gold". Unreachable today — the fallback only ever returns
      // white or black — but it costs nothing to be right.
      const appliedLabel = appliedName
        ? (lang === "en" ? appliedName.toLowerCase() : colorKa(appliedName))
        : (appliedTextColor ?? "");
      toast({
        title: lang === "en"
          ? `"${seed.textColor}" isn't in the lettering palette — used ${appliedLabel}. Tap the text to change it.`
          : `„${seed.textColor}" არ არის წარწერის პალიტრაში — გამოვიყენეთ ${appliedLabel}. დააჭირე წარწერას შესაცვლელად.`,
      });
    }
  }, [currentView, productConfig, addPhotoLayer, setSideData, nextPhotoCoords, seedNonce, toast, lang, beginPlacementReplace, showPlacementUndo]);

  // ── In-place handoff from the floating chat widget ────────────────────────
  //
  // The widget is mounted on this route too, so a customer can ask for a design
  // while already looking at the constructor. Opening a second tab containing
  // the page they are on would be absurd, so we take the payload here instead.
  //
  // This is add-only on purpose: it does not touch any state the constructor
  // already owns. It writes the SAME two refs the mount seed uses and bumps the
  // nonce, so the payload then travels through the exact ladder above — same
  // product phases, same append-only layer rules, same generation queue. There
  // is one code path for applying a seed and this is not a second one.
  //
  // preventDefault() is the claim: the dispatcher checks it synchronously and
  // opens a tab only if nobody took it. So DECLINING is a real option, and we
  // decline a generation while one is already running — handleAiGenerate
  // returns early when aiGenerating, and claiming a request we would then drop
  // is exactly the "button that does nothing" this replaces. The tab it falls
  // back to actually runs it.
  useEffect(() => {
    const onApply = (e: Event) => {
      const seed = normalizeConstructorSeed((e as ConstructorApplyEvent).detail);
      if (!seed) return;
      if (seed.generate && aiGenerating) return; // busy → let it open a tab
      e.preventDefault();
      seedRef.current = seed;
      seedAppliedRef.current = false;
      setSeedNonce((n) => n + 1);
    };
    window.addEventListener(CONSTRUCTOR_APPLY_EVENT, onApply);
    return () => window.removeEventListener(CONSTRUCTOR_APPLY_EVENT, onApply);
  }, [aiGenerating]);

  // WHICH LAYER THE CHAT'S PHOTO BECAME, and which attachment made it.
  //
  // A ref, not state: nothing renders from it, and it must be readable and
  // writable inside the seed drain without adding a dependency that would
  // re-run that effect. Both halves are needed — the source proves it is still
  // the SAME attachment (a different photo is a different layer), the id
  // survives the edits that rewrite the layer's image out from under any
  // URL-based lookup.
  const chatPhotoRef = useRef<{ source: string; layerId: string } | null>(null);

  // A mirror of the current photo layers, for the seed drain's reuse check.
  //
  // The drain must ask "is that layer still on the garment?" without taking
  // sideData as a dependency: it carries the whole product ladder and the layer
  // adds, and re-running it on every photo change would be a different bug from
  // the one being fixed. A ref updated after each commit answers the question
  // with current data and changes nothing about when the effect runs.
  const photosRef = useRef(sideData.photos);
  useEffect(() => { photosRef.current = sideData.photos; }, [sideData.photos]);
  // Same idea for the selection, read only by the seed drain's no-photo
  // white-removal target (add-only).
  const selectedLayerIdRef = useRef(selectedLayerId);
  useEffect(() => { selectedLayerIdRef.current = selectedLayerId; }, [selectedLayerId]);

  // ── Seeded generation: run it through handleAiGenerate, never past it ─────
  //
  // WHY A LADDER RATHER THAN A CALL. handleAiGenerate takes only a prompt
  // override; `style` and `withBackground` reach it through aiStyle /
  // aiWithBackground, which are React state captured in its useCallback
  // closure. Calling it in the same tick as setAiStyle would run the OLD
  // closure and silently generate in the wrong style — the failure would look
  // like the model ignoring the request. So each field is set in its own effect
  // pass and the effect returns; React commits, handleAiGenerate is rebuilt
  // with the new value, this effect re-runs, and only when both already match
  // does the generation start.
  //
  // Ordering overall, from the seed effect above into this one:
  //   product → subProduct → colour → side → (placement) → layers
  //     → queue → style → withBackground → handleAiGenerate(prompt)
  // Every arrow is a separate commit, so by the last one productConfig.config
  // holds exactly what the chat asked for.
  //
  // EXACTLY ONCE: the request is cleared before the call, not after, so a
  // re-render inside handleAiGenerate cannot start a second generation.
  const [pendingGen, setPendingGen] = useState<SeedGenerate | null>(null);
  useEffect(() => {
    if (!pendingGen) return;
    // The seed carries the canonical ENGLISH label; the panel's state holds this
    // page's own language. styleForLang converts by index and returns "" (Auto)
    // for anything not in the enum, so an unknown style can never reach the
    // generation params as free text.
    const style = styleForLang(pendingGen.style, lang);
    // BORROW, DON'T KEEP. The two setters below are how the seed reaches
    // handleAiGenerate, but they write the panel's SHARED state — the same
    // state the style chips and the background toggle are bound to. Nothing
    // used to put it back, so one chat handoff permanently replaced whatever
    // the customer had chosen: a customer on "Realistic" who accepted a chat
    // design with no style ended up on Auto, and every generation they typed
    // afterwards silently routed to flash instead of pro. That is the quality
    // drop. Remember the pre-seed values here and hand them back when the run
    // ends — see the restore in the generation-finished effect above.
    //
    // Captured on the FIRST pass only: this effect is a ladder that re-enters
    // once per field, and a later pass would otherwise record the seed's own
    // values as if they were the customer's.
    if (!preSeedPanelRef.current) {
      preSeedPanelRef.current = {
        style: aiStyle,
        withBackground: aiWithBackground,
        seededStyle: style,
        seededWithBackground: pendingGen.withBackground,
      };
    }
    if (aiStyle !== style) { setAiStyle(style); return; }
    if (aiWithBackground !== pendingGen.withBackground) { setAiWithBackground(pendingGen.withBackground); return; }

    setPendingGen(null);
    // Mirror handleChatSubmit exactly: the prompt shows as the customer's own
    // bubble in the panel, and the regenerate button has something to repeat.
    pushChat({ role: "user", text: pendingGen.prompt });
    lastGenPromptRef.current = pendingGen.prompt;
    // Arm the auto-transfer for THIS run only — see the result effect above.
    // Set immediately before the call so nothing can run between the two.
    // The state mirror puts the progress overlay on the product preview, which
    // is the only part of this page a freshly-handed-over customer can see.
    seededRunRef.current = true;
    setSeededRunActive(true);
    void handleAiGenerate(pendingGen.prompt);
  }, [pendingGen, aiStyle, aiWithBackground, lang, handleAiGenerate, pushChat]);

  // ── Seeded background removal: through handleRemoveBgPhoto, never past it ──
  //
  // The chat can ask for a photo to arrive with its background already gone.
  // handleRemoveBgPhoto takes a PhotoLayer, so this waits for the layer the
  // seed just added to actually exist in state — matched on its data URL, which
  // addPhotoLayer copies verbatim and never rewrites (its async probe touches
  // coords only). It does NOT depend on selection, so nothing here selects
  // anything and the "seeded layers arrive unselected" rule is untouched.
  //
  // EXACTLY ONCE: cleared before the call, so a re-render inside
  // handleRemoveBgPhoto cannot start a second one.
  //
  // DEGRADES, never ends with nothing: the photo is already on the garment
  // before this runs. A refused quota, a failed call or a layer that never
  // appears all leave the customer with their photo and its background —
  // handleRemoveBgPhoto owns the login modal and the error toast, unchanged.
  // Holds a LAYER ID, not a data URL. Same reason as the edit queue below: the
  // layer this names may already have been rewritten by a previous turn, and an
  // id is the only handle that survives that. Retry-until-found is kept as it
  // was — on the add path the layer does not exist until React commits.
  const [pendingRemoveBg, setPendingRemoveBg] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingRemoveBg) return;
    const layer = sideData.photos.find((p) => p.id === pendingRemoveBg);
    if (!layer) return; // the add has not committed yet; this effect re-runs
    setPendingRemoveBg(null);
    setSeededRemoveBgActive(true);
    void handleRemoveBgPhoto(layer).finally(() => setSeededRemoveBgActive(false));
  }, [pendingRemoveBg, sideData.photos, handleRemoveBgPhoto]);

  // ── Seeded print extraction: through handleExtractPrint (add-only) ─────────
  // The same queue-until-committed shape as pendingRemoveBg above, by layer id.
  // Shares its progress overlay. A refused quota or a failed call leaves the
  // photo on the garment as it was; handleExtractPrint says so.
  const [pendingExtract, setPendingExtract] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingExtract) return;
    const layer = sideData.photos.find((p) => p.id === pendingExtract);
    if (!layer) return; // the add has not committed yet; this effect re-runs
    setPendingExtract(null);
    setSeededRemoveBgActive(true);
    void handleExtractPrint(layer).finally(() => setSeededRemoveBgActive(false));
  }, [pendingExtract, sideData.photos, handleExtractPrint]);

  // ── Seeded photo EDIT: through handleChatEdit, never past it ───────────────
  //
  // The chat can now ask for the uploaded photo to be CHANGED — "add black
  // round glasses to the dog". Before this the request had nowhere to go: the
  // block placed the original photo and the model, having no field for the
  // edit, explained which button to press instead. The edit never ran.
  //
  // Same contract as the background-removal queue above. handleChatEdit takes a
  // PhotoLayer, so this waits for the layer the seed just added to exist —
  // matched on its data URL, which addPhotoLayer copies verbatim. It does NOT
  // depend on selection, so the "seeded layers arrive unselected" rule holds.
  //
  // EXACTLY ONCE: cleared before the call, so a re-render inside handleChatEdit
  // cannot start a second one.
  //
  // DEGRADES, never ends with nothing. The photo is already on the garment
  // before this runs, so an exhausted quota, a refused call or a failed edit
  // all leave the customer with their photo, placed and usable — just
  // unedited. handleChatEdit owns the quota gate, the login modal, the error
  // toast and the "couldn't apply that" chat bubble, all unchanged.
  //
  // COST: one edit is ONE generation off the allowance (handleChatEdit's own
  // checkAiLimit/recordAiGeneration pair, the same one the manual path uses).
  // A photo that asks for an edit AND a background removal therefore spends
  // TWO — they are two model calls and neither is free.
  //
  // ⚠️ BY ID, NOT BY DATA URL — and this is a fix in its own right. `find`
  // returns the FIRST match, so while two layers could carry the same image the
  // edit could land on the wrong one: a customer who attached to the chat the
  // photo already on their garment would have had the OLDER layer edited and
  // the newly added duplicate left alone. The dedup above makes that pair
  // impossible, and keying on the id makes it unrepresentable.
  const [pendingEdit, setPendingEdit] = useState<
    { layerId: string; prompt: string; thenRemoveBg: boolean; thenRemoveWhite?: boolean } | null
  >(null);
  useEffect(() => {
    if (!pendingEdit) return;
    const layer = sideData.photos.find((p) => p.id === pendingEdit.layerId);
    if (!layer) return; // the add has not committed yet; this effect re-runs
    const { prompt, thenRemoveBg, thenRemoveWhite } = pendingEdit;
    setPendingEdit(null);
    setSeededEditActive(true);
    void handleChatEdit(layer, prompt, "edit").finally(() => {
      setSeededEditActive(false);
      // Hand the SAME layer on to background removal when both were asked for.
      // By id, not by data URL: handleChatEdit has just replaced p.image, so the
      // URL this effect matched on no longer exists. Queued even if the edit
      // failed or was refused — the two requests are independent, and a
      // customer who has one generation left should still get their background
      // removed rather than nothing.
      if (thenRemoveBg) setPendingRemoveBgId(layer.id);
      else if (thenRemoveWhite) setPendingRemoveWhiteId(layer.id);
    });
  }, [pendingEdit, sideData.photos, handleChatEdit]);

  // The second half of that chain. Identical to the removal queue above except
  // that it finds its layer by id, for the reason given there.
  const [pendingRemoveBgId, setPendingRemoveBgId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingRemoveBgId) return;
    const layer = sideData.photos.find((p) => p.id === pendingRemoveBgId);
    // Gone (the customer deleted it while the edit ran) → drop the request
    // rather than leaving it queued forever.
    if (!layer) { setPendingRemoveBgId(null); return; }
    setPendingRemoveBgId(null);
    setSeededRemoveBgActive(true);
    void handleRemoveBgPhoto(layer).finally(() => setSeededRemoveBgActive(false));
  }, [pendingRemoveBgId, sideData.photos, handleRemoveBgPhoto]);

  // ── Seeded WHITE removal (add-only): through handleRemoveWhite ─────────────
  // Same contract as the two removal queues above — by layer id, cleared
  // before the call (exactly once), dropped if the layer is gone, and reported
  // through the same preview overlay. handleRemoveWhite owns the quota gate,
  // the login modal and the error toast.
  const [pendingRemoveWhiteId, setPendingRemoveWhiteId] = useState<string | null>(null);
  useEffect(() => {
    if (!pendingRemoveWhiteId) return;
    const layer = sideData.photos.find((p) => p.id === pendingRemoveWhiteId);
    // The add (if any) is batched into the same commit as this request, so a
    // missing layer is gone for good (deleted, or refused at MAX_PHOTOS) —
    // drop the request rather than leave it queued forever.
    if (!layer) { setPendingRemoveWhiteId(null); return; }
    setPendingRemoveWhiteId(null);
    setSeededRemoveBgActive(true);
    void handleRemoveWhite(layer).finally(() => setSeededRemoveBgActive(false));
  }, [pendingRemoveWhiteId, sideData.photos, handleRemoveWhite]);

  // Pressing Delete or Backspace on a selected layer removes it. Skipped
  // when the focus is in a text input/textarea so the user can still edit
  // their text content normally.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) return;
      if (!selectedLayerId) return;
      if (selectedLayerId.startsWith("text-")) {
        removeText(selectedLayerId);
      } else {
        removePhoto(selectedLayerId);
      }
      setSelectedLayerId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLayerId]);

  // These two are the ONLY commit points for a customer moving, resizing or
  // panning a photo layer — DraggablePlacement's onCoordsChange / onSourceChange
  // reach the layer through nothing else. That makes them the honest place to
  // record `userAdjusted`, rather than trying to guess after the fact by
  // comparing coordinates against the ones we seeded (which would misread a
  // drag that happened to land back near the start, and would call every
  // programmatic re-fit a user edit).
  //
  // Only the PAIRED refit reads the flag. Every other path is untouched by it,
  // so dragging still behaves exactly as it does today, unclamped.
  const updatePhotoCoords = useCallback((id: string, coords: PlacementCoords) => {
    setSideData(prev => ({
      ...prev,
      photos: prev.photos.map(p => p.id === id ? { ...p, coords, userAdjusted: true } : p),
    }));
  }, [setSideData]);

  const updatePhotoSource = useCallback(
    (id: string, source: { scale: number; offsetX: number; offsetY: number }) => {
      setSideData(prev => ({
        ...prev,
        photos: prev.photos.map(p =>
          p.id === id
            ? {
                ...p,
                sourceScale: source.scale,
                sourceOffsetX: source.offsetX,
                sourceOffsetY: source.offsetY,
                userAdjusted: true,
              }
            : p,
        ),
      }));
    },
    [setSideData],
  );

  const clearDesign = () => {
    setSideData(prev => ({
      ...prev,
      photos: [],
      texts: [],
    }));
  };

  // Render each text element to its own transparent canvas image, keyed by
  // text id, for the live preview layers. Recomputes when the current side's
  // texts change. Multiline via \n.
  const [textImages, setTextImages] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      const aspects: Record<string, number> = {};
      for (const tl of sideData.texts) {
        if (!tl.content.trim()) continue;
        // Tight raster (same helper the compositors use) so object-contain in
        // the preview fills the window box snugly and the word never crops.
        const raster = renderTextRasterCanvas(tl.content, tl.font.family, tl.color, 160);
        if (!raster) continue;
        next[tl.id] = raster.toDataURL("image/png");
        aspects[tl.id] = raster.width / raster.height;
      }
      if (cancelled) return;
      setTextImages(next);
      // Store each text's raster aspect on its layer (drives the aspect-locked
      // resize + the compositors) and snug-fit the window height to that aspect
      // — only when the aspect actually CHANGED, so this never loops and never
      // fights an in-flight resize (resize keeps the aspect, so it's a no-op).
      setSideData((prev) => {
        const zoneW = zoneForLayers?.scale ?? 1;
        const zoneH = zoneForLayers?.scaleY ?? zoneForLayers?.scale ?? 1;
        let changed = false;
        const texts = prev.texts.map((tl) => {
          const aspect = aspects[tl.id];
          if (!aspect || aspect <= 0) return tl;
          if (tl.naturalAspect !== undefined && Math.abs(tl.naturalAspect - aspect) < 0.002) return tl;
          changed = true;
          // PAIRED lettering is sized by the capped rule instead, so a short
          // word cannot grow back up into the photo. Skipped once the customer
          // has resized it themselves — their size wins, as it does for photos.
          if (tl.paired && !tl.userAdjusted && zoneH > 0) {
            return {
              ...tl,
              naturalAspect: aspect,
              coords: pairedTextCoords(
                tl.coords,
                tl.pairedBaseScale ?? tl.coords.scale,
                aspect,
                zoneW,
                zoneH,
                tl.pairedOrientation,
              ),
            };
          }
          const newScaleY = zoneH > 0 ? (tl.coords.scale * zoneW) / (aspect * zoneH) : (tl.coords.scaleY ?? tl.coords.scale);
          return { ...tl, naturalAspect: aspect, coords: { ...tl.coords, scaleY: newScaleY } };
        });
        return changed ? { ...prev, texts } : prev;
      });
    });
    return () => { cancelled = true; };
  }, [sideData.texts, zoneForLayers, setSideData]);

  // Initial cover-fit source state for a photo whose customer hasn't yet
  // dragged an edge handle / panned. Matches what `object-cover` does
  // visually: source covers the window, with the longer dimension
  // extending beyond. The compositors and live preview both treat
  // missing source state as equivalent to this default.
  const coverFitSource = useCallback(
    (photo: PhotoLayer): { scale: number; offsetX: number; offsetY: number } | undefined => {
      const naturalAspect = photo.naturalAspect;
      if (!naturalAspect || naturalAspect <= 0) return undefined;
      const zoneW = zoneForLayers?.scale ?? 1;
      const zoneH = zoneForLayers?.scaleY ?? zoneForLayers?.scale ?? 1;
      const winScale = photo.coords.scale;
      const winScaleY = photo.coords.scaleY ?? photo.coords.scale;
      // Box pixel aspect (assuming square parent): (winScale × zoneW) / (winScaleY × zoneH).
      const boxAspect = (winScale * zoneW) / (winScaleY * zoneH);
      let sourceScale: number;
      if (naturalAspect >= boxAspect) {
        // Image is wider than box: source matches box HEIGHT, extends horizontally.
        sourceScale = (winScaleY * zoneH * naturalAspect) / zoneW;
      } else {
        // Image is taller than box: source matches box WIDTH.
        sourceScale = winScale;
      }
      return { scale: sourceScale, offsetX: 0, offsetY: 0 };
    },
    [zoneForLayers],
  );

  // Faint "ტექსტი" hint shown inside an EMPTY text layer's draggable frame so
  // the user has something to grab before typing. Editor-overlay only — never
  // composited into the mockup or print file (both skip empty texts).
  const textPlaceholder = useMemo(() => {
    if (typeof document === "undefined") return "";
    const W = 800, H = 240;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(120,120,120,0.5)";
    ctx.font = '600 96px "Noto Sans Georgian", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(lang === "en" ? "Text" : "ტექსტი", W / 2, H / 2);
    return canvas.toDataURL("image/png");
  }, [lang]);

  // Build layers array
  const layers = useMemo<DesignLayer[]>(() => {
    const result: DesignLayer[] = [];
    sideData.photos.forEach((photo, index) => {
      // If the customer has already cropped/panned this photo we carry
      // those stored values through. Otherwise we synthesize a cover-fit
      // default so DraggablePlacement always has a defined source state
      // to drag from (without it, the first edge-drag would shift from 0).
      const storedSource =
        photo.sourceScale !== undefined && photo.sourceOffsetX !== undefined && photo.sourceOffsetY !== undefined
          ? { scale: photo.sourceScale, offsetX: photo.sourceOffsetX, offsetY: photo.sourceOffsetY }
          : coverFitSource(photo);
      result.push({
        id: photo.id,
        image: photo.image,
        coords: photo.coords,
        onCoordsChange: (c) => updatePhotoCoords(photo.id, c),
        accentClass: LAYER_COLORS[index % LAYER_COLORS.length],
        selected: selectedLayerId === photo.id,
        onSelect: () => setSelectedLayerId(photo.id),
        naturalAspect: photo.naturalAspect,
        source: storedSource,
        onSourceChange: (s) => updatePhotoSource(photo.id, s),
      });
    });
    sideData.texts.forEach((tl) => {
      // Empty text → faint placeholder so its DraggablePlacement frame is
      // grabbable immediately; non-empty text → its rendered image (once ready).
      const img = tl.content.trim() ? textImages[tl.id] : textPlaceholder;
      if (!img) return;
      result.push({
        id: tl.id,
        image: img,
        coords: tl.coords,
        // The one commit point for a customer dragging or resizing lettering —
        // the text equivalent of updatePhotoCoords, and where `userAdjusted` is
        // recorded for the same reason: only the PAIRED height cap reads it, so
        // dragging and resizing are otherwise untouched.
        onCoordsChange: (c) => setSideData(prev => ({
          ...prev,
          texts: prev.texts.map((x) => x.id === tl.id ? { ...x, coords: c, userAdjusted: true } : x),
        })),
        accentClass: "bg-emerald-500",
        selected: selectedLayerId === tl.id,
        onSelect: () => setSelectedLayerId(tl.id),
        // Text carries naturalAspect (no crop `source`) → aspect-locked resize
        // (whole word scales as one unit) + object-contain render in the preview.
        naturalAspect: tl.naturalAspect,
      });
    });
    return result;
  }, [sideData.photos, sideData.texts, textImages, textPlaceholder, setSideData, updatePhotoCoords, updatePhotoSource, coverFitSource, selectedLayerId]);

  const hasPhotos = sideData.photos.length > 0;
  // The currently-selected PHOTO layer (undefined when nothing or a text layer
  // is selected) — drives the per-layer "Edit with AI" affordance.
  const selectedPhoto = sideData.photos.find(p => p.id === selectedLayerId);
  const canAddMore = sideData.photos.length < MAX_PHOTOS;

  // Wait for the user-selected font to actually be loaded before drawing
  // text on canvas. Without this the browser silently falls back to a system
  // font when canvas runs faster than the network request to fonts.googleapis,
  // which produced order mockups where the text either looked wrong or was so
  // small at fallback metrics that it was invisible at admin thumbnail size.
  const ensureFontReady = async (fontFamily: string) => {
    if (typeof document === "undefined" || !document.fonts) return;
    try {
      // Pull just the first family ("'Playfair Display', serif" → "Playfair Display").
      const first = fontFamily.split(",")[0].replace(/['"]/g, "").trim();
      if (first) await (document as any).fonts.load(`bold 80px "${first}"`);
      await document.fonts.ready;
    } catch { /* fonts API best-effort */ }
  };

  // Composite layers onto product image for a given side
  const compositeSide = useCallback(async (side: SideData, view: "front" | "back"): Promise<string | null> => {
    if (side.photos.length === 0 && !sideHasText(side)) return null;
    for (const tl of side.texts) {
      if (tl.content.trim()) await ensureFontReady(tl.font.family);
    }

    const { config } = productConfig;
    const resolvedSub = config.subProduct || catalog.getDefaultSubProduct(config.product as ProductType);
    const imageResult = catalog.findImageForColor(config.product as ProductType, resolvedSub, config.color as ProductColor, view);
    const baseImageUrl = imageResult?.entry.imageUrl ?? null;
    const needsColorFilter = imageResult ? !imageResult.isExact : false;
    const zone = imageResult?.entry.placementZone;

    const canvas = document.createElement("canvas");
    canvas.width = 800;
    canvas.height = 800;
    const ctx = canvas.getContext("2d")!;

    // Draw product base. For non-exact colors (e.g. GIORDANO Black uses the
     // White base image), tint with luminance-based RGB multiplication so the
     // composited mockup matches the live preview. Canvas CSS filters are
     // unreliable across browsers / image origins, so we manipulate pixels
     // directly — same logic as ProductPreview's colorizeImage().
     if (baseImageUrl) {
       try {
         const img = new Image();
         img.crossOrigin = "anonymous";
         await new Promise<void>((resolve, reject) => {
           img.onload = () => resolve();
           img.onerror = () => reject();
           img.src = baseImageUrl;
         });
         ctx.drawImage(img, 0, 0, 800, 800);
         if (needsColorFilter) {
           const colorEntry = COLORS.find((c) => c.name === config.color);
           const baseHex = colorEntry?.hex ?? "#FFFFFF";
           // Pure black would zero out shadow detail; #1a1a1a preserves texture.
           const targetHex = config.color === "Black" ? "#1a1a1a" : baseHex;
           const r = parseInt(targetHex.slice(1, 3), 16);
           const g = parseInt(targetHex.slice(3, 5), 16);
           const b = parseInt(targetHex.slice(5, 7), 16);
           const imageData = ctx.getImageData(0, 0, 800, 800);
           const data = imageData.data;
           for (let i = 0; i < data.length; i += 4) {
             if (data[i + 3] === 0) continue;
             const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
             const t = lum / 255;
             data[i] = Math.round(r * t);
             data[i + 1] = Math.round(g * t);
             data[i + 2] = Math.round(b * t);
           }
           ctx.putImageData(imageData, 0, 0);
         }
       } catch {
         ctx.fillStyle = "#f0f0f0";
         ctx.fillRect(0, 0, 800, 800);
       }
     } else {
       ctx.fillStyle = "#f0f0f0";
       ctx.fillRect(0, 0, 800, 800);
     }

    // Zone geometry (in canvas pixels) — still used for positioning photos
    // since coords are zone-relative, but no longer used to clip drawing.
    // Customers can now drag layers anywhere on the t-shirt (sleeves,
    // hem, etc.) and the mockup reflects exactly what they placed.
    const zoneW = zone ? 800 * zone.scale : 800;
    const zoneH = zone ? 800 * (zone.scaleY ?? zone.scale) : 800;
    const zoneX = zone ? 800 * zone.x - zoneW / 2 : 0;
    const zoneY = zone ? 800 * zone.y - zoneH / 2 : 0;

    // Draw photo layers (positioned via zone offset; clipping removed —
    // off-zone parts are visible on the mockup, matching the live preview).
    for (const photo of side.photos) {
      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject();
          img.src = photo.image;
        });
        drawPhotoOntoCanvas(ctx, img, zoneX, zoneY, zoneW, zoneH, photo);
      } catch { /* skip */ }
    }

    // [composite-telemetry] Captures the exact state the compositor sees
    // so a future incident can be triaged from composite_events without
    // depending on the customer's browser DevTools. Insert is fire-and-
    // forget; the compositor never blocks on it.
    {
      const firstText = side.texts.find((tl) => tl.content.trim());
      logCompositeEvent("compositeSide", {
        side: view,
        hasPhotos: side.photos.length > 0,
        photoCount: side.photos.length,
        hasText: sideHasText(side),
        textCount: side.texts.filter((tl) => tl.content.trim()).length,
        textPreview: firstText?.content.slice(0, 30) ?? "",
        zoneX, zoneY, zoneW, zoneH,
        fontFaceReady:
          typeof document !== "undefined" && document.fonts
            ? document.fonts.check('bold 80px "Noto Sans Georgian"')
            : null,
        timestamp: Date.now(),
      });
    }

    // Draw EVERY text element via the SAME window-box model photos use: the
    // text raster is contain-fit into the box the user sized (coords.scale ×
    // scaleY) at coords.x/y, so the mockup matches the editor preview exactly
    // (no fixed font size, no reflow, no clipping). 800 = mockup canvas width.
    for (const tl of side.texts) {
      if (!tl.content.trim()) continue;
      const tc = tl.coords;
      const winW = zoneW * tc.scale;
      const winH = zoneH * (tc.scaleY ?? tc.scale);
      const winCx = zoneX + zoneW * tc.x;
      const winCy = zoneY + zoneH * tc.y;
      drawTextContained(
        ctx, tl.content, tl.font.family, tl.color, Math.round(800 * 0.3),
        winCx, winCy, winW, winH, tc.rotation ?? 0,
      );
    }

    return canvas.toDataURL("image/png");
  }, [productConfig]);

  // Composite design-only (photos + text on transparent background, no product)
  // Used as the "print file" saved alongside the full mockup.
  //
  // Output is sized to the full mockup-canvas area (not the zone) so the
  // print file contains every layer the customer placed, including ones
  // that extend onto sleeves, hem, or beyond the dashed editor zone. The
  // print shop is free to crop to the actual garment area at their end.
  //
  // Resolution: 4000 px on the longer side. The mockup source is always
  // 800×800, so this is 5× linear scale ≈ 5x DPI on the source mockup.
  // For a 33×33 cm t-shirt print area that's ~300 DPI — enough for DTG /
  // sublimation print. The user's investigation suggested 5900×7080 for
  // a 50×60 cm rectangular front at 300 DPI, but our mockup canvas is
  // square and capping at 4000 keeps the data-URL size manageable while
  // still well above print-quality at common print sizes.
  const compositeDesignOnly = useCallback(async (side: SideData, view: "front" | "back"): Promise<string | null> => {
    if (side.photos.length === 0 && !sideHasText(side)) return null;
    for (const tl of side.texts) {
      if (tl.content.trim()) await ensureFontReady(tl.font.family);
    }

    const { config } = productConfig;
    const resolvedSub = config.subProduct || catalog.getDefaultSubProduct(config.product as ProductType);
    const imageResult = catalog.findImageForColor(config.product as ProductType, resolvedSub, config.color as ProductColor, view);
    const zone = imageResult?.entry.placementZone;

    const PRINT_MAX = 4000;
    const canvasW = PRINT_MAX;
    const canvasH = PRINT_MAX;

    const canvas = document.createElement("canvas");
    canvas.width = canvasW;
    canvas.height = canvasH;
    const ctx = canvas.getContext("2d")!;

    // Zone in print-canvas pixels — used to map zone-relative photo coords
    // to t-shirt-canvas positions, the same way compositeSide does.
    const printZoneW = zone ? canvasW * zone.scale : canvasW;
    const printZoneH = zone ? canvasH * (zone.scaleY ?? zone.scale) : canvasH;
    const printZoneX = zone ? canvasW * zone.x - printZoneW / 2 : 0;
    const printZoneY = zone ? canvasH * zone.y - printZoneH / 2 : 0;

    for (const photo of side.photos) {
      try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject();
          img.src = photo.image;
        });
        drawPhotoOntoCanvas(ctx, img, printZoneX, printZoneY, printZoneW, printZoneH, photo);
      } catch { /* skip */ }
    }

    // [composite-telemetry] same as compositeSide above.
    {
      const firstText = side.texts.find((tl) => tl.content.trim());
      logCompositeEvent("compositeDesignOnly", {
        side: view,
        hasPhotos: side.photos.length > 0,
        photoCount: side.photos.length,
        hasText: sideHasText(side),
        textCount: side.texts.filter((tl) => tl.content.trim()).length,
        textPreview: firstText?.content.slice(0, 30) ?? "",
        zoneX: printZoneX,
        zoneY: printZoneY,
        zoneW: printZoneW,
        zoneH: printZoneH,
        canvasW,
        canvasH,
        fontFaceReady:
          typeof document !== "undefined" && document.fonts
            ? document.fonts.check('bold 80px "Noto Sans Georgian"')
            : null,
        timestamp: Date.now(),
      });
    }

    // Draw EVERY text element into the print file via the same window-box
    // contain-fit as compositeSide (a dropped/mis-sized text = wrong product),
    // so the print file matches the editor + the mockup. Raster rendered at
    // print resolution (canvasW * 0.3) so it stays crisp when contain-fit.
    for (const tl of side.texts) {
      if (!tl.content.trim()) continue;
      const tc = tl.coords;
      const winW = printZoneW * tc.scale;
      const winH = printZoneH * (tc.scaleY ?? tc.scale);
      const winCx = printZoneX + printZoneW * tc.x;
      const winCy = printZoneY + printZoneH * tc.y;
      drawTextContained(
        ctx, tl.content, tl.font.family, tl.color, Math.round(canvasW * 0.3),
        winCx, winCy, winW, winH, tc.rotation ?? 0,
      );
    }

    return canvas.toDataURL("image/png");
  }, [productConfig]);

  // Save Simple mode design to generations table
  const saveToGenerations = useCallback(async (frontMockup: string | null, backMockup: string | null, designOnly: string | null) => {
    try {
      const { config } = productConfig;
      const genId = crypto.randomUUID();
      const imageData = frontMockup || backMockup;

      // Upload mockup image
      let mockupPath: string | null = null;
      if (imageData) {
        const blob = await fetch(imageData).then(r => r.blob());
        const path = `generations/${genId}-mockup.png`;
        const { error: upErr } = await supabase.storage.from("designs").upload(path, blob, { contentType: "image/png" });
        if (!upErr) mockupPath = path;
      }

      // Upload design-only (transparent) image — this is the print file
      let transparentPath: string | null = null;
      if (designOnly) {
        const blob = await fetch(designOnly).then(r => r.blob());
        const path = `generations/${genId}-transparent.png`;
        const { error: upErr } = await supabase.storage.from("designs").upload(path, blob, { contentType: "image/png" });
        if (!upErr) transparentPath = path;
      }

      const record = {
        user_id: user?.id ?? null,
        session_id: !user ? getGuestSessionId() : null,
        is_guest: !user,
        product: config.product,
        color: config.color,
        style: "simple",
        prompt: null,
        mockup_image_path: mockupPath,
        transparent_image_path: transparentPath,
      };
      await supabase.from("generations" as any).insert(record);
    } catch (e) {
      console.error("[Simple] Failed to save generation:", e);
    }
  }, [user, productConfig]);

  // Memoized mockup data URLs for order
  const [frontMockup, setFrontMockup] = useState<string | null>(null);
  const [backMockup, setBackMockup] = useState<string | null>(null);
  const [frontDesignOnly, setFrontDesignOnly] = useState<string | null>(null);
  const [backDesignOnly, setBackDesignOnly] = useState<string | null>(null);

  // Generate mockups when design changes — debounced so dragging stays
  // smooth. Each composite call rebuilds 800-3000 px canvases and emits
  // toDataURL strings, which is heavy enough to stutter every drag tick.
  // The live preview (DraggablePlacement layers) updates in real time
  // anyway, so the heavyweight composite only needs to run once the user
  // stops moving.
  useEffect(() => {
    const hasFrontDesign = frontData.photos.length > 0 || sideHasText(frontData);
    const hasBackDesign = backData.photos.length > 0 || sideHasText(backData);

    if (!hasFrontDesign) {
      setFrontMockup(null);
      setFrontDesignOnly(null);
    }
    if (!hasBackDesign) {
      setBackMockup(null);
      setBackDesignOnly(null);
    }

    if (!hasFrontDesign && !hasBackDesign) return;

    const timer = setTimeout(() => {
      if (hasFrontDesign) {
        compositeSide(frontData, "front").then(setFrontMockup);
        compositeDesignOnly(frontData, "front").then(setFrontDesignOnly);
      }
      if (hasBackDesign) {
        compositeSide(backData, "back").then(setBackMockup);
        compositeDesignOnly(backData, "back").then(setBackDesignOnly);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [frontData, backData, productConfig.config.product, productConfig.config.subProduct, productConfig.config.color]);

  // ── Virtual try-on (generalized) ────────────────────────────────────────
  // The design to try on: the placed design-only composite (photos + text —
  // covers uploads, transferred AI designs and text layers; front first,
  // try-on renders the garment's front), falling back to a generated-but-not-
  // yet-transferred AI result. null = nothing to try on → button hidden,
  // modal unmounted. handleAiTryOn stays untouched for the chat's
  // generated-message button; this path serves the persistent button below
  // the product preview.
  // ── The order trigger, hoisted so there is exactly ONE of it ─────────────
  //
  // These three were defined inside the left panel's render IIFE, which made
  // them unreachable from anywhere else — so a second order button would have
  // meant a second copy of the size gate, the fresh-composite step and the
  // saveToGenerations call, i.e. a second path to checkout that could drift.
  // Hoisting them changes no behaviour: same bodies, same order of operations,
  // same OrderDialog (whose props and wiring are untouched — it is still opened
  // by flipping `orderDialogOpen`, exactly as before).
  const needsSize = (BRAND_SIZES[productConfig.config.subProduct]?.length > 0) || productConfig.config.product === "Phone Case";

  // Both buttons must use fresh composite output. The useEffect that populates
  // frontMockup/backDesignOnly is debounced 250ms, so a quick click can race
  // past stale state and ship a missing back print file. Re-compute
  // synchronously here.
  const computeFresh = useCallback(async () => {
    const hasFront = frontData.photos.length > 0 || sideHasText(frontData);
    const hasBack = backData.photos.length > 0 || sideHasText(backData);
    const [fm, bm, fdo, bdo] = await Promise.all([
      hasFront ? compositeSide(frontData, "front") : Promise.resolve(null),
      hasBack ? compositeSide(backData, "back") : Promise.resolve(null),
      hasFront ? compositeDesignOnly(frontData, "front") : Promise.resolve(null),
      hasBack ? compositeDesignOnly(backData, "back") : Promise.resolve(null),
    ]);
    setFrontMockup(fm);
    setBackMockup(bm);
    setFrontDesignOnly(fdo);
    setBackDesignOnly(bdo);
    return { fm, bm, fdo, bdo };
  }, [frontData, backData, compositeSide, compositeDesignOnly]);

  // The try-on wears the composited mockup (garmentImage), so it must not be
  // stale either: recompute before opening, same as the order button.
  const openTryOnFresh = useCallback(async () => {
    try {
      await computeFresh();
    } catch (e) {
      console.warn("[Simple] mockup refresh before try-on failed:", e);
    }
    setShowTryOn(true);
  }, [computeFresh]);
  useEffect(() => {
    openTryOnFreshRef.current = openTryOnFresh;
  }, [openTryOnFresh]);

  const handleOrderClick = useCallback(async () => {
    if (needsSize && !productConfig.config.size) {
      setSizeError(true);
      document.getElementById("size-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSizeError(false);
    const { fm, bm, fdo, bdo } = await computeFresh();
    if (fm || bm) saveToGenerations(fm, bm, fdo || bdo);
    setOrderDialogOpen(true);
  }, [needsSize, productConfig.config.size, computeFresh, saveToGenerations]);

  // ── Seeded order: press the order button for a showroom visitor (add-only) ──
  //
  // The showroom designer ends in "შეკვეთა" (size picked there). Its seed lands
  // here like a chat seed; without this the visitor saw the constructor and had
  // to find and press the order button a second time (David, 2026-11-14).
  //
  // This only CALLS handleOrderClick above — the one function both order
  // buttons call. Size gate, fresh mockups, saveToGenerations and the dialog
  // are its own and are not copied here. It waits until what the seed asked for
  // is really on the garment (the photo measured, the lettering rasterised) and
  // nothing AI is running, so the mockups it computes are not of an empty shirt.
  // Gives up quietly after ORDER_SEED_WAIT_MS: the visitor is then simply in
  // the constructor, as before.
  // ── The sketch, back to the chat (add-only, 2026-11-14) ───────────────────
  //
  // The chat hands over a design and its panel then covers the garment (the
  // whole screen on a phone), so the customer saw a button and no sketch. Once
  // the seeded design is really on the garment and nothing is still working on
  // it, compose the mockup with compositeSide — called, not changed — and
  // announce it; the chat puts the picture in its bubble.
  //   - waits for the photo's measurement, the lettering's raster, and every
  //     seeded AI step (extraction, background removal, edit);
  //   - then one more SETTLE_MS, because an AI step swaps the layer's image and
  //     re-fits its box a moment later;
  //   - a failed extraction, or SKETCH_SHOT_WAIT_MS without settling, is
  //     announced WITHOUT a picture — the chat says so; never a picture of the
  //     customer's raw photo on a garment presented as the sketch.
  const [pendingShot, setPendingShot] = useState<{ image: boolean; text: boolean; extract: boolean } | null>(null);
  const pendingShotSince = useRef(0);
  const pendingShotSettled = useRef(0);
  useEffect(() => {
    if (!pendingShot) return;
    const SETTLE_MS = 700;
    if (!pendingShotSince.current) pendingShotSince.current = Date.now();
    const give = (image?: string) => {
      pendingShotSince.current = 0;
      pendingShotSettled.current = 0;
      setPendingShot(null);
      announceSketch(image);
    };
    if (Date.now() - pendingShotSince.current > SKETCH_SHOT_WAIT_MS) return give();
    if (pendingShot.extract && extractResultRef.current === "failed") return give();
    const photoReady = !pendingShot.image || sideData.photos.some((p) => !!p.naturalAspect);
    const textReady = !pendingShot.text || sideData.texts.some((tl) => !!tl.naturalAspect);
    const busy =
      !!editingPhotoId || !!chatEditingId || aiGenerating || seededRemoveBgActive ||
      !!pendingExtract || !!pendingRemoveBg || !!pendingEdit ||
      (pendingShot.extract && extractResultRef.current !== "ok");
    const poke = (ms: number) => {
      const again = window.setTimeout(() => setPendingShot((p) => (p ? { ...p } : p)), ms);
      return () => window.clearTimeout(again);
    };
    if (!photoReady || !textReady || busy) {
      pendingShotSettled.current = 0;
      return poke(400);
    }
    if (!pendingShotSettled.current) {
      pendingShotSettled.current = Date.now();
      return poke(SETTLE_MS);
    }
    if (Date.now() - pendingShotSettled.current < SETTLE_MS) return poke(200);
    pendingShotSince.current = 0;
    pendingShotSettled.current = 0;
    setPendingShot(null);
    void compositeSide(sideData, currentView)
      .then((png) => (png ? sketchForChat(png) : undefined))
      .then((jpg) => announceSketch(jpg))
      .catch(() => announceSketch());
  }, [pendingShot, sideData, currentView, editingPhotoId, chatEditingId, aiGenerating, seededRemoveBgActive, pendingExtract, pendingRemoveBg, pendingEdit, compositeSide]);

  // ── Chained seed: the showroom's second side (add-only, 2026-11-14) ────────
  //
  // A design on both sides arrives as one seed with a `then`. The first side is
  // applied by the drain as usual; when its photo is measured and its lettering
  // rasterised (both happen only while that side is the current view), the
  // second seed goes through the SAME drain, by the same three lines the chat
  // widget's in-place handoff uses (onApply above). No second way to apply a
  // seed. After ORDER_SEED_WAIT_MS it goes on regardless, so the second side
  // and the order are not lost to a slow first one.
  const [pendingNextSeed, setPendingNextSeed] = useState<{ seed: ConstructorSeed; image: boolean; text: boolean } | null>(null);
  const pendingNextSince = useRef(0);
  useEffect(() => {
    if (!pendingNextSeed) return;
    if (!pendingNextSince.current) pendingNextSince.current = Date.now();
    const late = Date.now() - pendingNextSince.current > ORDER_SEED_WAIT_MS;
    const photoReady = !pendingNextSeed.image || sideData.photos.some((p) => !!p.naturalAspect);
    const textReady = !pendingNextSeed.text || sideData.texts.some((tl) => !!tl.naturalAspect);
    const busy = !!editingPhotoId || aiGenerating || seededRemoveBgActive;
    if (!late && (!photoReady || !textReady || busy)) {
      const again = window.setTimeout(() => setPendingNextSeed((p) => (p ? { ...p } : p)), 400);
      return () => window.clearTimeout(again);
    }
    pendingNextSince.current = 0;
    const next = pendingNextSeed.seed;
    setPendingNextSeed(null);
    seedRef.current = next;
    seedAppliedRef.current = false;
    setSeedNonce((n) => n + 1);
  }, [pendingNextSeed, sideData.photos, sideData.texts, editingPhotoId, aiGenerating, seededRemoveBgActive]);

  const [pendingOrder, setPendingOrder] = useState<{ size?: string; image: boolean; text: boolean } | null>(null);
  // ── The showroom's order form keeps the showroom's look (add-only, look only) ──
  // David 2026-11-17: "the order form opened on a black background — I want
  // this on a transparent one too; the payment page can be the standard one".
  // While an order that came from the showroom is being prepared and its form
  // is open, a still of the showroom covers the constructor and the dialog is
  // skinned as glass (index.css, html.maika-order-glass). OrderDialog itself,
  // its wiring and everything about payment are untouched; closing the form
  // drops the skin and the constructor is there as always.
  // 2026-11-23: the look is on from the first paint (main.tsx set the class
  // when a showroom seed was waiting), it also covers the fitting room, and it
  // survives the instant between the fitting room closing and the order form
  // opening.
  const [showroomOrder, setShowroomOrder] = useState(() => document.documentElement.classList.contains("maika-order-glass"));
  const [pendingTryOn, setPendingTryOn] = useState(false);
  const [seedTryOnTick, setSeedTryOnTick] = useState(0);
  const showroomOrderSeenOpen = useRef(false);
  const showroomLookOpen = orderDialogOpen || showTryOn;
  useEffect(() => {
    if (!showroomOrder) return;
    if (showroomLookOpen) {
      showroomOrderSeenOpen.current = true;
      return;
    }
    const drop = () => {
      showroomOrderSeenOpen.current = false;
      setShowroomOrder(false);
      // the form was closed without paying: the next order here is not the showroom's
      try { sessionStorage.removeItem(FROM_SHOWROOM_KEY); } catch { /* ignore */ }
    };
    // closed (700 ms: the fitting room hands over to the order form), or never
    // opened (the seeded order gave up): do not leave the constructor covered
    const t = window.setTimeout(drop, showroomOrderSeenOpen.current ? 700 : 20000);
    return () => window.clearTimeout(t);
  }, [showroomOrder, showroomLookOpen]);
  useEffect(() => {
    if (!showroomOrder) {
      document.documentElement.classList.remove("maika-order-glass");
      return;
    }
    document.documentElement.classList.add("maika-order-glass");
    return () => document.documentElement.classList.remove("maika-order-glass");
  }, [showroomOrder]);
  const pendingOrderSince = useRef(0);
  useEffect(() => {
    if (!pendingOrder) return;
    if (!pendingOrderSince.current) pendingOrderSince.current = Date.now();
    if (Date.now() - pendingOrderSince.current > ORDER_SEED_WAIT_MS) {
      pendingOrderSince.current = 0;
      setPendingOrder(null);
      return;
    }
    const photoReady = !pendingOrder.image || sideData.photos.some((p) => !!p.naturalAspect);
    const textReady = !pendingOrder.text || sideData.texts.some((tl) => !!tl.naturalAspect);
    const busy = !!editingPhotoId || aiGenerating || seededRemoveBgActive;
    if (!photoReady || !textReady || busy) {
      // re-checked on the next state change, and on this tick in case none comes
      const again = window.setTimeout(() => setPendingOrder((p) => (p ? { ...p } : p)), 400);
      return () => window.clearTimeout(again);
    }
    // the size picked in the showroom, when this brand lists it
    const sizes = BRAND_SIZES[productConfig.config.subProduct] || [];
    if (pendingOrder.size && sizes.includes(pendingOrder.size) && productConfig.config.size !== pendingOrder.size) {
      productConfig.setSize(pendingOrder.size);
      return; // re-runs with the size in place
    }
    pendingOrderSince.current = 0;
    setPendingOrder(null);
    void handleOrderClick();
  }, [pendingOrder, sideData.photos, sideData.texts, editingPhotoId, aiGenerating, seededRemoveBgActive, productConfig, handleOrderClick]);

  // ── Swap: lettering above the photo, or below it ─────────────────────────
  //
  // PAIRED MODE ONLY, and paired mode means BOTH marks present: a photo layer
  // and a text layer that the seed drain created together. A photo-only design,
  // a text-only design, a manual upload and a chest or jersey-back seed carry no
  // `paired` mark at all — the seed drain sets it only for pairedSeed, which
  // excludes both placements — so none of them offers the control.
  const pairedPhoto = sideData.photos.find((p) => p.paired);
  const pairedText = sideData.texts.find((t) => t.paired);
  const pairedOrientation: PairedOrientation =
    pairedPhoto?.pairedOrientation ?? pairedText?.pairedOrientation ?? "text-below";
  const canSwapPaired = !!pairedPhoto && !!pairedText;

  // ONLY `y` MOVES. Not a re-fit: the boxes are already the right size for the
  // strip, so the swap is a mirror of two centres and nothing else.
  //
  // That is also the answer for a layer the customer has dragged or resized.
  // The swap is an EXPLICIT request — they tapped it — so it repositions both
  // layers whether or not they carry `userAdjusted`; refusing to move a layer
  // they had touched would make the control look broken. But it preserves their
  // SIZE exactly, because scale and scaleY are never written here. Discarding a
  // resize they had deliberately made would be the worse of the two mistakes,
  // and the one they could not undo.
  //
  // Both fields flip in ONE update, so the photo and the lettering can never
  // hold different orientations.
  const swapPairedOrientation = useCallback(() => {
    setSideData((prev) => {
      const photo = prev.photos.find((p) => p.paired);
      const text = prev.texts.find((t) => t.paired);
      if (!photo || !text) return prev;
      const next: PairedOrientation =
        (photo.pairedOrientation ?? "text-below") === "text-below" ? "text-above" : "text-below";
      return {
        ...prev,
        photos: prev.photos.map((p) =>
          p.paired
            ? { ...p, pairedOrientation: next, coords: { ...p.coords, y: pairedPhotoY(next) } }
            : p,
        ),
        texts: prev.texts.map((t) =>
          t.paired
            ? { ...t, pairedOrientation: next, coords: { ...t.coords, y: pairedTextY(next) } }
            : t,
        ),
      };
    });
  }, [setSideData]);

  // Rendered into BOTH preview slots, like seededGenerationOverlay — only one is
  // mounted per breakpoint. Sits at the card's TOP-LEFT, mirroring the loupe at
  // its top-right, so it collides with neither that button nor the design (the
  // placement zone is centred) nor the chat widget (bottom-right anchored).
  const swapControl = canSwapPaired ? (
    <button
      type="button"
      onClick={swapPairedOrientation}
      title={lang === "en" ? "Swap photo and text" : "ფოტოსა და წარწერის ადგილების გაცვლა"}
      aria-label={lang === "en" ? "Swap photo and text" : "ფოტოსა და წარწერის ადგილების გაცვლა"}
      className="absolute top-10 left-10 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-background/90 text-foreground shadow-sm backdrop-blur transition-colors hover:bg-muted"
    >
      <ArrowUpDown className="h-4 w-4" />
    </button>
  ) : null;

  const tryOnDesignImage = frontDesignOnly ?? backDesignOnly ?? aiResult?.transferImage ?? null;

  const handleTryOnOpen = useCallback(() => {
    if (!tryOnDesignImage) return;
    void openTryOnFresh();
  }, [tryOnDesignImage, openTryOnFresh]);

  // ADD-ONLY (2026-11-23): the fitting room asked for by a showroom seed opens
  // once the design is on the garment — the same button the customer presses.
  const pendingTryOnSince = useRef(0);
  useEffect(() => {
    if (!pendingTryOn) return;
    if (!pendingTryOnSince.current) pendingTryOnSince.current = Date.now();
    const busy = !!editingPhotoId || aiGenerating || seededRemoveBgActive;
    if (!tryOnDesignImage || busy) {
      if (Date.now() - pendingTryOnSince.current > ORDER_SEED_WAIT_MS) {
        pendingTryOnSince.current = 0;
        setPendingTryOn(false);
        return;
      }
      // re-checked on the next state change, and on a tick in case none comes
      const tick = window.setTimeout(() => setSeedTryOnTick((n) => n + 1), 400);
      return () => window.clearTimeout(tick);
    }
    pendingTryOnSince.current = 0;
    setPendingTryOn(false);
    handleTryOnOpen();
  }, [pendingTryOn, seedTryOnTick, tryOnDesignImage, editingPhotoId, aiGenerating, seededRemoveBgActive, handleTryOnOpen]);

  // Order from a try-on: with an aiResult delegate to the untouched
  // handleAiOrder (which also places the generated design if needed);
  // otherwise the design is already on the product, so run the same size
  // gate as the main order button and open the dialog.
  const handleTryOnOrder = useCallback(() => {
    if (aiResult) {
      handleAiOrder();
      return;
    }
    setShowTryOn(false);
    const needsSize = (BRAND_SIZES[productConfig.config.subProduct]?.length > 0) || productConfig.config.product === "Phone Case";
    if (needsSize && !productConfig.config.size) {
      setSizeError(true);
      document.getElementById("size-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setSizeError(false);
    setOrderDialogOpen(true);
  }, [aiResult, handleAiOrder, productConfig.config.subProduct, productConfig.config.product, productConfig.config.size]);

  // Progress over the product preview, for a SEEDED run only — the panel that
  // normally reports it is below the fold in the tab a chat handoff opens.
  // Rendered into BOTH preview slots (mobile inline, desktop main column); only
  // one is mounted per breakpoint, so it can never appear twice. Both gates are
  // required: `seededRunActive` excludes the manual path, `aiGenerating` means
  // it disappears the moment the run ends, however it ends.
  // A seeded background removal reports through the SAME overlay, using the
  // pipeline's own PROCESSING_TRANSPARENCY copy ("ფონის მოცილება…") rather than
  // new wording. Without it the customer watches an unchanged shirt for the
  // length of a model call — the exact failure the overlay was built for.
  // A seeded EDIT reports through it too, using GENERATING_DESIGN — the edit IS
  // a model call drawing on the photo, and inventing a fourth vocabulary for it
  // would say less than the words that already exist.
  // The customer's answer to PlacementChoice. A seed goes back through the
  // seed drain with the decision attached; a floating-chat generation goes
  // through placeTransfer, the in-panel Transfer's own body. ჩანაცვლება is
  // refused while an AI action runs (the button is disabled then, too).
  const resolvePlacement = (decision: PlacementDecision) => {
    const pending = pendingPlacement;
    if (!pending) return;
    if (decision === "replace" && !canReplace(chatBusy)) return;
    setPendingPlacement(null);
    if (pending.kind === "seed") {
      placementDecisionRef.current = decision;
      seedRef.current = pending.seed;
      seedAppliedRef.current = false;
      setSeedNonce((n) => n + 1);
      return;
    }
    const replaced = decision === "replace" ? beginPlacementReplace() : null;
    const id = placeTransfer(pending.image, { replacing: !!replaced });
    setSelectedLayerId(null);
    if (replaced && id) showPlacementUndo(replaced.side, replaced.removed, [id]);
  };

  const placementChoice = pendingPlacement ? (
    <PlacementChoice
      onReplace={() => resolvePlacement("replace")}
      onAdd={() => resolvePlacement("add")}
      replaceDisabled={!canReplace(chatBusy)}
    />
  ) : null;

  const seededGenerationOverlay = (seededRunActive && aiGenerating) || seededRemoveBgActive || seededEditActive ? (
    <PreviewGenerationOverlay
      status={seededRemoveBgActive ? "PROCESSING_TRANSPARENCY" : seededEditActive ? "GENERATING_DESIGN" : aiStatus}
      lang={lang}
    />
  ) : null;

  // Rendered in two slots — desktop main column below ProductPreview, and an
  // lg:hidden slot below the mobile inline preview — so it sits "under the
  // shirt" on both breakpoints. Stateless element, so sharing it is safe.
  //
  // ORDER LIVES HERE TOO. The customer is looking at the finished garment; the
  // order button was only in the left panel, below the price, which on a tall
  // design means scrolling away from the thing they just decided to buy. This
  // is a SECOND CALL SITE for handleOrderClick above — the same size gate, the
  // same fresh composite, the same OrderDialog — and not a second checkout.
  //
  // Shown only when there is something to order, which is also what keeps an
  // empty garment from carrying a primary CTA. Try-on stays conditional on its
  // own image (it needs a composited design), so the row can legitimately hold
  // the order button alone.
  const hasAnyDesign =
    frontData.photos.length > 0 || sideHasText(frontData) ||
    backData.photos.length > 0 || sideHasText(backData);
  const previewActions = hasAnyDesign ? (
    // Stacked on narrow viewports with ORDER FIRST, so the primary action is
    // never the lower of the two; one row from sm up, order taking the wider
    // half. Both grow to fill, so the row is the same height either way.
    <div className="flex flex-col sm:flex-row gap-2">
      <Button
        className="flex-1 gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
        onClick={handleOrderClick}
      >
        <ShoppingBag className="h-4 w-4" />
        შეკვეთა
      </Button>
      {tryOnDesignImage && (
        <Button variant="outline" className="flex-1 gap-1.5" onClick={handleTryOnOpen}>
          <Shirt className="h-4 w-4" />
          {t(lang, "simpleAi.tryOn")}
        </Button>
      )}
    </div>
  ) : null;

  // The AI design panel is rendered in two responsive slots: under the mobile
  // inline preview (lg:hidden) and in the desktop main column below the
  // product preview (hidden lg:flex). It's fully controlled, so a single
  // shared element rendered in both slots stays in sync — only one is visible
  // per breakpoint. Mirrors StudioPage's mobile-preview-in-sidebar pattern.
  const aiPanel = (
    <SimpleAiChatPanel
      lang={lang}
      messages={chatMessages}
      input={aiPrompt}
      onInputChange={setAiPrompt}
      onSubmit={handleChatSubmit}
      canSubmit={aiPrompt.trim().length > 0 && !chatBusy}
      busy={chatBusy}
      generating={aiGenerating}
      status={aiStatus}
      activePhoto={activeChatPhoto ? { id: activeChatPhoto.id, image: activeChatPhoto.image } : null}
      hasPhotos={hasPhotos}
      canUpload={canAddMore}
      onUploadClick={() => fileInputRef.current?.click()}
      restylePresets={RESTYLE_PRESETS}
      onPresetChip={handleChatPresetChip}
      onRemoveBg={handleChatRemoveBg}
      // Collapsed once a photo is placed, and still openable there — see
      // editOptionsOpen. Returning to generation mode restores whatever the
      // customer had chatOptionsOpen set to; the two never overwrite each
      // other.
      optionsOpen={hasPhotos ? editOptionsOpen : chatOptionsOpen}
      onToggleOptions={hasPhotos ? setEditOptionsOpen : setChatOptionsOpen}
      styleOptions={aiStyleOptions}
      selectedStyle={aiStyle}
      onSelectStyle={setAiStyle}
      withBackground={aiWithBackground}
      onToggleBackground={setAiWithBackground}
      hasResult={!!aiResult}
      transferLabel={aiTransferLabel}
      onTransfer={handleAiTransfer}
      onTransferImage={handleTransferPastResult}
      onRegenerate={handleChatRegenerate}
      onShare={handleAiShare}
      onTryOn={handleAiTryOn}
      blocked={aiBlocked}
    />
  );

  return (
    <div className="flex flex-col h-screen">
      <SeoHead
        title={seoTitle ?? "ფოტო და ტექსტი მაისურზე — Maika.ge"}
        description={seoDescription ?? "ატვირთე ფოტო და დაბეჭდე უნიკალური დიზაინი მაისურზე, oversize ჰუდიზე, ჩანთაზე ან ქეისზე. რეცხვაგამძლე ეკოლოგიური საღებავი, შეკვეთიდან იმავე ან მეორე დღეს."}
      />
      <AppHeader />
      <ContactBar />
      <LoginModal
        open={showLoginModal}
        onClose={() => setShowLoginModal(false)}
        message={loginModalMessage}
      />
      {tryOnDesignImage && (
        <TryOnModal
          open={showTryOn}
          onClose={() => setShowTryOn(false)}
          designImage={tryOnDesignImage}
          garmentImage={frontMockup ?? backMockup ?? null}
          onOrder={handleTryOnOrder}
        />
      )}
      {/* Sidebar + Main wrapper */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-[450px] lg:min-w-[450px] shrink-0 flex flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border lg:overflow-hidden">

        <div className="overflow-y-auto flex-1 p-4 space-y-6">
          {/* Landing hero — product landing routes only (ProductLandingPage). */}
          {typeof hero === "function" ? hero({ onUploadClick: () => fileInputRef.current?.click() }) : hero}

          {/* Product config */}
          <ProductConfigPanel
            config={productConfig.config}
            locked={false}
            productInitiallyOpen={productPickerInitiallyOpen}
            onProductChange={(p) => { productConfig.setProduct(p); setSizeError(false); }}
            onSubProductChange={(s) => { productConfig.setSubProduct(s); setSizeError(false); }}
            onColorChange={productConfig.setColor}
            onViewChange={productConfig.setView}
            selectedSize={productConfig.config.size}
            onSizeChange={(s) => { productConfig.setSize(s); setSizeError(false); }}
            sizeError={sizeError}
          />

          {/* Mobile-only inline preview — below view buttons, same as Studio mode.
              `relative` is the positioning context for the seeded-generation
              overlay below; it changes nothing on its own. */}
          <div className="relative lg:hidden rounded-xl overflow-hidden border border-border bg-background">
            {seededGenerationOverlay}
            {swapControl}
            {placementChoice}
            <ProductPreview
              productName={productConfig.config.product}
              subProduct={productConfig.config.subProduct}
              colorName={productConfig.config.color}
              view={productConfig.config.view}
              placementCoords={hasPhotos || sideHasText(sideData) ? productConfig.config.placementCoords : nextPhotoCoords}
              onCoordsChange={hasPhotos || sideHasText(sideData) ? productConfig.setPlacementCoords : setNextPhotoCoords}
              layers={layers.length > 0 ? layers : undefined}
              onBackgroundClick={() => setSelectedLayerId(null)}
              // Loupe zoom source = the debounce-composited mockup for the
              // current view (READ-only). undefined when no design → no button.
              loupeSrc={(hasPhotos || sideHasText(sideData)) ? (isFront ? frontMockup : backMockup) : undefined}
            />
          </div>

          {/* Order + try-on — mobile slot, directly below the inline preview */}
          {previewActions && <div className="lg:hidden">{previewActions}</div>}

          {/* Side indicator */}
          <div className="text-xs text-muted-foreground text-center">
            {lang === "en"
              ? `Editing: ${isFront ? "Front" : "Back"} side`
              : `რედაქტირება: ${isFront ? "წინა" : "უკანა"} მხარე`}
          </div>

          {/* AI chat panel — the SINGLE slot for both breakpoints (the desktop
              main column holds only the product preview). The chat contains
              the only visible upload zone; the hidden input below is the real
              upload mechanism it clicks, and it must stay mounted even with
              zero photos (the chat's empty-state upload depends on it). */}
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
          {aiPanel}

          {/* Photos — selection strip only (the upload moved into the chat):
              thumbnails pick the chat's active photo / preview layer and
              delete layers. Hidden entirely when there are no photos. */}
          {hasPhotos && (
          <div className="border-t border-sidebar-border pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-card-foreground flex items-center gap-2">
              <Upload className="h-3.5 w-3.5" />
              {lang === "en" ? "Photos" : "ფოტოები"}
              <span className="ml-auto text-[10px] font-normal text-muted-foreground">
                {sideData.photos.length}/{MAX_PHOTOS}
              </span>
            </h3>

            {/* Photo thumbnails */}
            {hasPhotos && (
              <div className="flex flex-wrap gap-2">
                {sideData.photos.map((photo, index) => (
                  <div
                    key={photo.id}
                    onClick={() => setSelectedLayerId(photo.id)}
                    className="relative group cursor-pointer"
                  >
                    <div className={`absolute -top-1 -left-1 h-4 w-4 rounded-full ${LAYER_COLORS[index % LAYER_COLORS.length]} flex items-center justify-center z-10`}>
                      <span className="text-[9px] text-white font-bold">{index + 1}</span>
                    </div>
                    <img
                      src={photo.image}
                      alt={`photo ${index + 1}`}
                      width={64}
                      height={64}
                      className={`h-16 w-16 rounded-lg object-cover border transition-colors ${
                        selectedLayerId === photo.id ? "border-primary ring-2 ring-primary/40" : "border-border"
                      }`}
                      loading="lazy"
                    />
                    <button
                      onClick={(e) => { e.stopPropagation(); removePhoto(photo.id); }}
                      className="absolute -top-1.5 -right-1.5 rounded-full bg-destructive text-destructive-foreground h-5 w-5 flex items-center justify-center hover:scale-110 transition-transform"
                      aria-label="წაშლა"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Handle-semantics hint. Was previously a floating tooltip
                in DraggablePlacement that overlapped the photo's top
                edge inside the print zone area (bug 2). Lifting it into
                the sidebar keeps the preview clean while still giving
                customers an inline reminder of what each handle does.
                Conditional on hasPhotos so the line only appears when
                it's relevant. */}
            {hasPhotos && (
              <p className="text-[10px] leading-snug text-muted-foreground">
                {lang === "en"
                  ? "Corners: resize • Edges: crop • Center: move (Alt: pan)"
                  : "კუთხეები: ზომა • კიდეები: ჭრა • ცენტრი: გადატანა (Alt: წანაცვლება)"}
              </p>
            )}

          </div>
          )}

          {/* Text — multiple independent text elements, each placeable separately */}
          <div className="border-t border-sidebar-border pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-card-foreground flex items-center gap-2">
              <Type className="h-3.5 w-3.5" />
              {lang === "en" ? "Text" : "ტექსტი"}
              <span className="ml-auto text-[10px] font-normal text-muted-foreground">
                {sideData.texts.length}/{MAX_TEXTS}
              </span>
            </h3>

            {sideData.texts.map((tl, index) => (
              <div
                key={tl.id}
                onClick={() => setSelectedLayerId(tl.id)}
                className={`space-y-2 rounded-lg border p-2.5 transition-colors ${
                  selectedLayerId === tl.id ? "border-primary/60 bg-primary/5" : "border-border"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-muted-foreground">
                    {lang === "en" ? "Text" : "ტექსტი"} #{index + 1}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); removeText(tl.id); }}
                    aria-label={lang === "en" ? "Remove" : "წაშლა"}
                    className="text-muted-foreground hover:text-destructive transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <Textarea
                  value={tl.content}
                  onChange={(e) => updateText(tl.id, { content: e.target.value })}
                  placeholder={lang === "en" ? "Enter your text..." : "შეიყვანეთ ტექსტი..."}
                  className="bg-card resize-none"
                  rows={2}
                />

                {/* Font picker (per text) */}
                <div className="relative">
                  <button
                    onClick={() => setOpenFontPickerId(openFontPickerId === tl.id ? null : tl.id)}
                    className="w-full flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-sm hover:border-primary/50 transition-colors"
                  >
                    <span style={{ fontFamily: tl.font.family }}>{tl.font.name}</span>
                    <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${openFontPickerId === tl.id ? "rotate-180" : ""}`} />
                  </button>
                  {openFontPickerId === tl.id && (
                    <div className="absolute z-50 mt-1 w-full rounded-md border border-border bg-popover shadow-lg max-h-64 overflow-y-auto">
                      {FONT_GROUPS.map((group) => (
                        <div key={group.label}>
                          <div className="px-3 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider bg-muted/50 sticky top-0">
                            {group.label}
                          </div>
                          {group.fonts.map((font) => (
                            <button
                              key={font.name}
                              onClick={() => { updateText(tl.id, { font }); setOpenFontPickerId(null); }}
                              className={`w-full text-left px-3 py-2 text-sm hover:bg-accent transition-colors flex items-center justify-between ${
                                tl.font.name === font.name ? "bg-accent text-accent-foreground" : "text-popover-foreground"
                              }`}
                            >
                              <span style={{ fontFamily: font.family, fontSize: "14px" }}>{font.name}</span>
                              <span style={{ fontFamily: font.family }} className="text-muted-foreground text-xs">
                                AaBb აბ
                              </span>
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Text color picker (per text) */}
                <div className="space-y-1.5">
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5">
                    <Palette className="h-3 w-3" />
                    {lang === "en" ? "Text Color" : "ტექსტის ფერი"}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {TEXT_COLORS.map((color) => (
                      <button
                        key={color.hex}
                        onClick={() => updateText(tl.id, { color: color.hex })}
                        className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 ${
                          tl.color === color.hex ? "border-primary scale-110 ring-2 ring-primary/30" : "border-border"
                        }`}
                        style={{ backgroundColor: color.hex }}
                        title={color.name}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ))}

            <Button
              variant="outline"
              size="sm"
              className="w-full gap-1.5"
              onClick={addTextLayer}
              disabled={sideData.texts.length >= MAX_TEXTS}
            >
              <Plus className="h-3.5 w-3.5" />
              {lang === "en" ? "Add text" : "ტექსტის დამატება"}
            </Button>
          </div>

          {(hasPhotos || sideHasText(sideData)) && (
            <Button variant="outline" size="sm" onClick={clearDesign}>
              {lang === "en" ? "Clear all" : "გასუფთავება"}
            </Button>
          )}

          {/* Price Display & Order */}
          {(() => {
            const hasFront = frontData.photos.length > 0 || sideHasText(frontData);
            const hasBack = backData.photos.length > 0 || sideHasText(backData);
            const baseBreakdown = calculatePrice(
              productConfig.config.product,
              productConfig.config.subProduct,
              hasFront,
              hasBack,
              false,
              backPrintSize,
            );
            const backExtras = getBackPrintExtras(
              productConfig.config.product,
              productConfig.config.subProduct,
            );
            // Only record a size in design_state when it actually changed the price.
            const chargedBackSize = hasFront && hasBack && backExtras ? backPrintSize : undefined;
            // Size surcharge (lib/printTier.ts): a side enlarged past A4 adds
            // +10 / +15 ₾. `breakdown` below is calculatePrice()'s result with
            // that added to `total`, so every consumer (cart, OrderDialog)
            // charges the same number the customer sees.
            const sizeTiers = {
              front: hasFront ? sizeTier(productConfig.config.product, "front", frontExtent) : null,
              back: hasBack ? sizeTier(productConfig.config.product, "back", backExtent) : null,
            };
            const breakdown = withSizeExtras(baseBreakdown, sizeTiers.front, sizeTiers.back);
            return (
              <>
                <PriceDisplay breakdown={breakdown} sizeNote={hasSizeTiers(productConfig.config.product)} />
                {(() => {
                  const handleAddToCart = async () => {
                    if (needsSize && !productConfig.config.size) {
                      setSizeError(true);
                      document.getElementById("size-selector")?.scrollIntoView({ behavior: "smooth", block: "center" });
                      return;
                    }
                    setSizeError(false);
                    const { fm, bm, fdo, bdo } = await computeFresh();
                    if (!fm && !bm) {
                      toast({ title: "ჯერ შექმენი დიზაინი", variant: "destructive" });
                      return;
                    }
                    try {
                      await addToCart({
                        product: productConfig.config.product,
                        subProduct: productConfig.config.subProduct,
                        color: productConfig.config.color,
                        size: productConfig.config.size || null,
                        isStudio: false,
                        frontMockupDataUrl: fm,
                        backMockupDataUrl: bm,
                        transparentImageDataUrl: fdo,
                        backTransparentImageDataUrl: bdo,
                        frontOriginalPhotos: frontData.photos.map(p => p.image),
                        backOriginalPhotos: backData.photos.map(p => p.image),
                        prompt: buildTextPrompt(frontData, backData),
                        productPrice: breakdown.total,
                        quantity,
                        designState: buildDesignStateInput(
                          frontData,
                          backData,
                          productConfig.config.product,
                          productConfig.config.subProduct,
                          productConfig.config.color,
                          chargedBackSize,
                          sizeTiers,
                        ),
                      });
                      toast({ title: "კალათაში დაემატა ✓" });
                      setQuantity(1);
                    } catch (e: any) {
                      toast({ title: "შეცდომა", description: e.message, variant: "destructive" });
                    }
                  };
                  return (
                    <>
                      <Button
                        className="w-full h-12 gap-2 bg-primary text-primary-foreground hover:bg-primary/90 font-semibold text-base"
                        onClick={handleOrderClick}
                      >
                        <ShoppingBag className="h-5 w-5" />
                        შეკვეთა
                      </Button>
                      <div>
                        <h3 className="text-sm font-semibold mb-2">რაოდენობა</h3>
                        <QuantityStepper value={quantity} onChange={setQuantity} />
                      </div>
                      <Button
                        variant="outline"
                        className="w-full h-11 gap-2 font-semibold text-sm"
                        onClick={handleAddToCart}
                        disabled={addingToCart}
                      >
                        <ShoppingBag className="h-4 w-4" />
                        {addingToCart ? "ემატება..." : "კალათაში დამატება"}
                      </Button>
                      <Suspense fallback={null}>
                        <OrderDialog
                          breakdown={breakdown}
                          product={productConfig.config.product}
                          subProduct={productConfig.config.subProduct}
                          color={productConfig.config.color}
                          isStudio={false}
                          externalOpen={orderDialogOpen}
                          onExternalOpenChange={setOrderDialogOpen}
                          frontMockupDataUrl={frontMockup}
                          backMockupDataUrl={backMockup}
                          transparentImageDataUrl={frontDesignOnly}
                          backTransparentImageDataUrl={backDesignOnly}
                          frontOriginalPhotos={frontData.photos.map(p => p.image)}
                          backOriginalPhotos={backData.photos.map(p => p.image)}
                          size={productConfig.config.size}
                          prompt={buildTextPrompt(frontData, backData)}
                          designState={buildDesignStateInput(
                            frontData,
                            backData,
                            productConfig.config.product,
                            productConfig.config.subProduct,
                            productConfig.config.color,
                            chargedBackSize,
                            sizeTiers,
                          )}
                          quantity={quantity}
                        >
                          <span className="hidden" />
                        </OrderDialog>
                      </Suspense>
                    </>
                  );
                })()}
              </>
            );
          })()}

          {afterContent}
        </div>

        {/* Footer: theme switcher */}
        <div className="shrink-0 border-t border-sidebar-border p-3 flex items-center justify-end gap-2">
          <div className="flex items-center gap-1.5 px-2">
            <button
              onClick={() => theme !== "dark" && toggleTheme()}
              className={`h-5 w-5 rounded-full bg-black border transition-all ${theme === "dark" ? "border-white/50 ring-2 ring-white/30 scale-110" : "border-white/20 opacity-50 hover:opacity-80"}`}
              title="Dark"
            />
            <button
              onClick={() => theme !== "green" && toggleTheme()}
              className={`h-5 w-5 rounded-full bg-[#25B988] transition-all ${theme === "green" ? "ring-2 ring-[#25B988]/60 scale-110" : "opacity-50 hover:opacity-80"}`}
              title="Green"
            />
          </div>
        </div>
      </aside>

      {/* Main column — desktop only; mobile/tablet use the inline preview in
          the sidebar. Holds ONLY the product preview — the AI chat panel
          lives in the sidebar on both breakpoints. The preview is an
          AUTO-HEIGHT, width-capped, centered block (NOT flex-1): its card is
          aspect-square, so its height comes from its width — a flex-1 box
          shorter than the square clipped it at the top. */}
      <main className="hidden lg:flex flex-1 bg-background overflow-y-auto flex-col">
        <div className="shrink-0 flex justify-center pt-2">
          {/* 38rem, matching ProductPreview's own lg cap so the overlay and the
              action row below stay flush with the card's edges. */}
          <div className="relative w-full max-w-[38rem]">
            {seededGenerationOverlay}
            {swapControl}
            {placementChoice}
            <ProductPreview
              productName={productConfig.config.product}
              subProduct={productConfig.config.subProduct}
              colorName={productConfig.config.color}
              view={productConfig.config.view}
              placementCoords={productConfig.config.placementCoords}
              onCoordsChange={productConfig.setPlacementCoords}
              layers={layers.length > 0 ? layers : undefined}
              onBackgroundClick={() => setSelectedLayerId(null)}
              // Loupe zoom source = the debounce-composited mockup for the
              // current view (READ-only). undefined when no design → no button.
              loupeSrc={(hasPhotos || sideHasText(sideData)) ? (isFront ? frontMockup : backMockup) : undefined}
            />
          </div>
        </div>
        {/* Order + try-on — desktop slot, directly below the product preview */}
        {previewActions && (
          <div className="shrink-0 border-t border-border p-3">
            <div className="max-w-[38rem] mx-auto w-full">{previewActions}</div>
          </div>
        )}
      </main>
      </div>
    </div>
  );
}
