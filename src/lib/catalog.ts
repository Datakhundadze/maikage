// Product catalog types and data

import { preferWebP } from "@/lib/webpSupport";

export type ProductType =
  | "Hoodie" | "T-Shirt" | "Tote Bag" | "Cap" | "Apron" | "Phone Case" | "Mug" | "Sport";

export type ProductSubType = string;

export type ProductColor =
  | "White" | "Black" | "Beige" | "Light Gray" | "Red" | "Electric Blue"
  | "Dark Navy" | "Yellow" | "Orange" | "Light Blue" | "Standard Blue"
  | "Burgundy" | "Gray" | "Lime" | "Purple" | "Light Gray Melange"
  | "Cream" | "Light Cream" | "Pink" | "Khaki" | "Brown" | "Turquoise" | "Green" | "Dark Green" | "Blue"
  // Sol's-specific palette: distinct shades from the global names so GILDAN/JEL
  // keep their own Khaki/Pink/Electric Blue/Dark Navy hexes unchanged.
  | "Sol's Khaki" | "Sol's Pink" | "Sol's Emerald" | "Sol's Electric" | "Sol's Navy" | "Sol's Ultramarine"
  // GILDAN KIDS Hoodie's pastel pink (global "Pink" is a hot pink).
  | "Light Pink";

export type ProductView = "front" | "back";

export interface PlacementCoords {
  x: number;
  y: number;
  scale: number;
  scaleY?: number;
  rotation?: number;
}

export interface CatalogEntry {
  type: ProductType;
  subType: string;
  color: ProductColor;
  view: ProductView;
  filename: string;
  placementZone: PlacementCoords;
  imageUrl: string | null;
}

export interface ProductInfo {
  type: ProductType;
  icon: string;
  description: string;
}

// Product metadata
export const PRODUCTS: ProductInfo[] = [
  { type: "T-Shirt", icon: "👕", description: "Everyday essential" },
  { type: "Hoodie", icon: "🧥", description: "Classic pullover" },
  { type: "Tote Bag", icon: "👜", description: "Carry your style" },
  { type: "Cap", icon: "🧢", description: "Top it off" },
  { type: "Apron", icon: "👨‍🍳", description: "Creative canvas" },
  { type: "Phone Case", icon: "📱", description: "Protect in style" },
  { type: "Mug", icon: "☕", description: "Morning favorite" },
  { type: "Sport", icon: "⚽", description: "Sport jerseys & shorts" },
];

// Brand (sub-product) definitions per product type
export const SUB_PRODUCTS: Record<ProductType, string[]> = {
  "T-Shirt": ["GILDAN", "Sol's", "GILDAN HUMMER", "TH", "JEL T-Shirt", "GIORDANO", "Khundadze", "NIKE", "Polo", "Oversize", "GILDAN KIDS"],
  "Hoodie": ["GILDAN Hoodie", "Premium Washed Hoodie", "JEL Standard Hoodie", "JEL Zipper", "JEL Standard Zipper", "GILDAN Bomber", "GILDAN KIDS Hoodie"],
  "Tote Bag": [],
  "Cap": [],
  "Apron": [],
  "Phone Case": [],
  "Mug": [],
  "Sport": ["Sport Set"],
};

/**
 * Brands flagged as NEW in the brand picker.
 *
 * THE ONE PLACE TO EDIT. Adding or removing a badge is a single entry here —
 * the picker reads this set and nothing hardcodes a brand name at the render
 * site. Values must match SUB_PRODUCTS exactly (the lookup is by that string).
 *
 * A name that is no longer in SUB_PRODUCTS simply never matches, so a stale
 * entry is inert rather than a crash — but it is dead weight, so remove it.
 */
export const NEW_BRANDS: ReadonlySet<string> = new Set([
  "GILDAN HUMMER",
  "JEL T-Shirt",
]);

/**
 * Products TEMPORARILY hidden from the constructor's product picker.
 *
 * HIDE, NOT DELETE. Everything else about a hidden product stays exactly where
 * it is — its catalog entries, its images, its placement zones, and in
 * SimplePage its JERSEY_*_COORDS and SPORT_SEED_TEXT_Y. Bringing it back is
 * removing one line here, and nothing else has to be rebuilt.
 *
 * ⚠️ THE CHAT KNOWLEDGE BASE MUST AGREE. A product hidden here but still listed
 * in the KB's `product:` enum (gemini-proxy) lets the model keep emitting it,
 * and the block then resolves to something the customer cannot see or select.
 * Both sides or neither.
 *
 * Existing designs are unaffected: this filters the PICKER only, so a saved
 * order, an admin view or a restored session on a hidden product still renders
 * from the same catalog rows it always did.
 */
export const HIDDEN_PRODUCTS: ReadonlySet<ProductType> = new Set<ProductType>([
  "Sport",
]);

// TEMPORARY (owner, 17.11.2026): the mug press is under repair until the end of
// November. Unlike HIDDEN_PRODUCTS this hides the product from the PICKER only —
// the /mug landing route, its SEO, llms.txt and the service page all stay, and
// the landing page shows a "paused" notice instead of preselecting a mug.
// Remove "Mug" from this set in December to bring mugs back.
export const TEMP_UNAVAILABLE_PRODUCTS: ReadonlySet<ProductType> = new Set<ProductType>([
  "Mug",
]);

// Products that physically have no back to print on — one surface, one view.
// Listed as the exceptions rather than as "products WITH a back" because the
// back is the rule in this catalog (every garment and the tote have real back
// zones and assets) and these four are the deviation; the shorter list is the
// one a reader can verify at a glance.
//
// HIDDEN, NOT DELETED, exactly like Sport above: generateCatalog still builds
// a "back" entry for each of these (imageUrl null — no back asset has ever
// existed for them, so selecting it showed an empty preview). The UI simply
// never offers the view: the toggle is not rendered, setView refuses "back",
// and a product switch resets an already-selected back to front.
export const FRONT_ONLY_PRODUCTS: ReadonlySet<ProductType> = new Set<ProductType>([
  "Apron",
  "Cap",
  "Phone Case",
  "Mug",
]);

// Per-brand color availability
export const BRAND_COLORS: Record<string, ProductColor[]> = {
  // T-Shirt brands
  "GILDAN": ["White", "Black", "Beige", "Light Gray", "Red", "Electric Blue", "Dark Navy", "Yellow", "Orange", "Light Blue", "Standard Blue", "Burgundy", "Gray", "Lime", "Green", "Dark Green", "Purple"],
  // Sol's: hybrid — White & Black use real photos (sols-{white,black}-{front,back}.png),
  // the other six fall back to sols-white-{front,back}.png and get tinted on canvas
  // with their Sol's-specific hex values (see COLORS below).
  "Sol's": ["White", "Black", "Sol's Khaki", "Sol's Pink", "Sol's Emerald", "Sol's Electric", "Sol's Navy", "Sol's Ultramarine"],
  "GILDAN HUMMER": ["White", "Black", "Electric Blue", "Light Gray Melange"],
  "TH": ["White", "Black"],
  "JEL T-Shirt": ["Black", "Purple", "Gray", "Light Cream", "Pink", "Electric Blue", "Khaki", "Brown"],
  "GIORDANO": ["White", "Black"],
  "Khundadze": ["White", "Black"],
  "NIKE": ["Dark Navy", "White", "Cream"],
  "Polo": ["White", "Black", "Beige", "Light Gray", "Red", "Electric Blue", "Dark Navy", "Yellow", "Orange", "Light Blue", "Standard Blue", "Burgundy", "Gray", "Lime", "Green", "Dark Green", "Purple"],
  "Oversize": ["White", "Black"],
  "GILDAN KIDS": ["White", "Black", "Beige", "Light Gray", "Red", "Electric Blue", "Dark Navy", "Yellow", "Orange", "Light Blue", "Standard Blue", "Burgundy", "Gray", "Lime", "Green", "Dark Green", "Purple"],

  // Hoodie brands
  "GILDAN Hoodie": ["White", "Black", "Beige", "Light Gray", "Red", "Electric Blue", "Dark Navy", "Yellow", "Orange", "Light Blue", "Standard Blue", "Burgundy", "Gray", "Lime", "Green", "Dark Green", "Purple"],
  "Premium Washed Hoodie": ["Black", "Gray", "Khaki", "Pink", "Purple"],
  "JEL Standard Hoodie": ["White", "Black", "Red", "Burgundy", "Electric Blue", "Dark Navy", "Light Gray"],
  "JEL Zipper": ["Black", "Dark Navy", "Gray"],
  "JEL Standard Zipper": ["Black", "Dark Navy", "Light Gray Melange", "Blue"],
  "GILDAN Bomber": ["Black", "White", "Red", "Standard Blue", "Brown"],
  // Kids hoodie: same cut as GILDAN Hoodie (owner, 24.11.2026) — only these five colours.
  "GILDAN KIDS Hoodie": ["White", "Black", "Dark Navy", "Yellow", "Light Pink"],

  // Sport
  "Sport Set": ["White", "Black", "Beige", "Light Gray", "Red", "Electric Blue", "Dark Navy", "Yellow", "Orange", "Light Blue", "Standard Blue", "Burgundy", "Gray", "Lime", "Green", "Dark Green", "Purple"],

  // Standalone products (no sub-brands)
  "Cap": ["White", "Black", "Beige", "Light Gray", "Red", "Electric Blue", "Dark Navy", "Yellow", "Orange", "Light Blue", "Standard Blue", "Burgundy", "Gray", "Lime", "Green", "Dark Green", "Purple"],
  "Apron": ["White", "Black"],
  "Phone Case": [],
  "Tote Bag": ["White", "Black", "Cream", "Dark Navy", "Electric Blue", "Turquoise", "Green", "Lime", "Pink", "Red", "Burgundy", "Purple"],
  "Mug": ["White"],
};

// Per-brand size availability
export const BRAND_SIZES: Record<string, string[]> = {
  // T-Shirts
  "GILDAN": ["S", "M", "L", "XL", "XXL", "XXXL", "XXXXL"],
  "Sol's": ["S", "M", "L", "XL", "XXL"],
  "GILDAN HUMMER": ["S", "M", "L", "XL", "XXL"],
  "TH": ["S", "M", "L", "XL", "XXL"],
  "JEL T-Shirt": ["S", "M", "L", "XL", "XXL", "XXXL"],
  "GIORDANO": ["S", "M", "L", "XL", "XXL", "XXXL"],
  "Khundadze": ["S", "M", "L", "XL", "XXL"],
  "NIKE": ["S", "M", "L", "XL", "XXL"],
  "Polo": ["S", "M", "L", "XL", "XXL", "XXXL"],
  // Oversize: one-size — no size selector shown (entry intentionally omitted)
  "GILDAN KIDS": ["3/4 წელი", "5/6 წელი", "7/8 წელი", "9/11 წელი", "12/14 წელი"],
  // Sport
  "Sport Set": ["S", "M", "L", "XL", "XXL"],
  // Hoodies
  "GILDAN Hoodie": ["S", "M", "L", "XL", "XXL"],
  "Premium Washed Hoodie": ["S", "M", "L", "XL", "XXL"],
  "JEL Standard Hoodie": ["S", "M", "L", "XL", "XXL"],
  "JEL Zipper": ["S", "M", "L", "XL", "XXL"],
  "JEL Standard Zipper": ["S", "M", "L", "XL", "XXL"],
  "GILDAN Bomber": ["S", "M", "L", "XL", "XXL"],
  "GILDAN KIDS Hoodie": ["3/4 წელი", "5/6 წელი", "7/8 წელი", "9/11 წელი", "12/14 წელი"],
};

// All colors with display hex values
export const COLORS: { name: ProductColor; hex: string }[] = [
  { name: "White", hex: "#FFFFFF" },
  { name: "Black", hex: "#000000" },
  { name: "Beige", hex: "#F5F0DC" },
  { name: "Light Gray", hex: "#C8C8C8" },
  { name: "Light Gray Melange", hex: "#B8B8B8" },
  { name: "Gray", hex: "#808080" },
  { name: "Cream", hex: "#FFFDD0" },
  { name: "Light Cream", hex: "#FFF8E7" },
  { name: "Red", hex: "#E21818" },
  { name: "Burgundy", hex: "#800020" },
  { name: "Pink", hex: "#FF69B4" },
  { name: "Orange", hex: "#FF8C00" },
  { name: "Yellow", hex: "#FFD700" },
  { name: "Lime", hex: "#32CD32" },
  { name: "Green", hex: "#228B22" },
  // Owner 2026-12-04: green garments exist in stock (green + dark green).
  { name: "Dark Green", hex: "#1F4D2E" },
  { name: "Turquoise", hex: "#40E0D0" },
  { name: "Light Blue", hex: "#87CEEB" },
  { name: "Blue", hex: "#2563EB" },
  { name: "Standard Blue", hex: "#4169E1" },
  { name: "Electric Blue", hex: "#0066FF" },
  // Owner 2026-12-03: was #0A1128 — on a tinted mockup it read as black and got
  // mixed up at the press; lifted to a dark but clearly blue navy.
  { name: "Dark Navy", hex: "#1A2650" },
  { name: "Purple", hex: "#800080" },
  { name: "Khaki", hex: "#C3B091" },
  { name: "Brown", hex: "#654321" },
  // Sol's-specific shades
  { name: "Sol's Khaki", hex: "#41442F" },
  { name: "Sol's Pink", hex: "#EBC9D9" },
  { name: "Sol's Emerald", hex: "#007169" },
  { name: "Sol's Electric", hex: "#324F9A" },
  { name: "Sol's Navy", hex: "#333949" },
  { name: "Sol's Ultramarine", hex: "#141B5F" },
  { name: "Light Pink", hex: "#F3C3D5" },
];

// Phone case model list (stored in the `size` field of orders)
export interface PhoneCaseGroup {
  brand: string;
  models: string[];
}

export const PHONE_CASE_GROUPS: PhoneCaseGroup[] = [
  {
    brand: "iPhone",
    models: [
      "iPhone 7", "iPhone 7+", "iPhone 8", "iPhone X", "iPhone XR",
      "iPhone 11", "iPhone 11 PRO",
      "iPhone 12/12PRO", "iPhone 12 PRO MAX",
      "iPhone 13/12 Mini", "iPhone 13", "iPhone 13 PRO", "iPhone 13 Pro Max",
      "iPhone 14", "iPhone 14 Pro", "iPhone 14 Pro Max",
      "iPhone 15", "iPhone 15PRO", "iPhone 15 PRO MAX",
      "iPhone 16E", "iPhone 16", "iPhone 16+", "iPhone 16 PRO", "iPhone 16 PRO MAX",
      "iPhone 17", "iPhone 17 PRO", "iPhone 17 PRO MAX",
    ],
  },
  {
    brand: "iPhone CLEAR",
    models: [
      "iPhone 7 CLEAR", "iPhone 7+ CLEAR", "iPhone X CLEAR",
      "iPhone 11 CLEAR", "iPhone 12 CLEAR", "iPhone 12 PRO MAX CLEAR",
      "iPhone 13 CLEAR", "iPhone 13 Pro CLEAR", "iPhone 13 Pro Max CLEAR", "iPhone 13 MINI CLEAR",
      "iPhone 14 CLEAR", "iPhone 14 Pro CLEAR", "iPhone 14 Pro Max CLEAR",
      "iPhone 15 CLEAR", "iPhone 15 PRO CLEAR", "iPhone 15 PRO MAX CLEAR",
    ],
  },
  {
    brand: "iPhone OLD",
    models: [
      "iPhone 7 OLD", "iPhone 7+ OLD", "iPhone X OLD", "iPhone X+ OLD",
      "iPhone XS Max OLD", "iPhone 11 Pro OLD", "iPhone 11 Pro Max OLD", "iPhone 12 MAX OLD",
    ],
  },
  {
    brand: "Samsung S",
    models: [
      "Samsung S21", "Samsung S21 Ultra",
      "Samsung S22", "Samsung S22+", "Samsung S22 Ultra",
      "Samsung S23 new", "Samsung S23+", "Samsung S23 Ultra",
      "Samsung S24", "Samsung S24+", "Samsung S24 Ultra",
      "Samsung S25", "Samsung S25+", "Samsung S25 Ultra",
    ],
  },
  {
    brand: "Samsung Galaxy A",
    models: [
      "Samsung galaxy A02", "Samsung galaxy A025", "Samsung galaxy A035",
      "Samsung galaxy A03", "Samsung galaxy A04", "Samsung galaxy A04E",
      "Samsung galaxy a045-13 5G", "Samsung galaxy A05", "Samsung galaxy A055",
      "Samsung galaxy A06", "Samsung galaxy A07",
      "Samsung galaxy A12", "Samsung galaxy A13", "Samsung galaxy A14", "Samsung galaxy A15", "Samsung galaxy A16",
      "Samsung galaxy A17",
      "Samsung galaxy A21 S",
      "Samsung galaxy A22", "Samsung galaxy A23", "Samsung galaxy A24", "Samsung galaxy A25", "Samsung galaxy A26",
      "Samsung galaxy A27",
      "Samsung galaxy A32 4G", "Samsung galaxy A32 5G", "Samsung galaxy A33", "Samsung galaxy A34", "Samsung galaxy A35", "Samsung galaxy A36",
      "Samsung galaxy A40",
      "Samsung galaxy A51", "Samsung galaxy A52", "Samsung galaxy A53", "Samsung galaxy A54", "Samsung galaxy A55", "Samsung galaxy A56",
      "Samsung galaxy A72", "Samsung galaxy A73",
    ],
  },
  {
    brand: "Samsung Galaxy S / FE",
    models: [
      "Samsung galaxy S8", "Samsung galaxy S9", "Samsung galaxy S10",
      "Samsung galaxy S20", "Samsung galaxy S20FE", "Samsung galaxy S21FE",
      "Samsung galaxy S23FE", "Samsung galaxy S24FE", "Samsung galaxy S25FE",
    ],
  },
  {
    brand: "Redmi",
    models: [
      "REDMI 8", "REDMI NOTE 8T", "REDMI NOTE 8", "REDMI NOTE 8 PRO",
      "REDMI NOTE 9", "REDMI NOTE 9 PRO",
      "REDMI NOTE10/10S", "REDMI NOTE 11-12 PRO",
      "REDMI NOTE 12 4G", "REDMI NOTE 12S",
      "REDMI NOTE 13C", "REDMI NOTE 13", "REDMI NOTE 13 PRO", "REDMI NOTE 13 PRO+",
      "REDMI NOTE 14 PRO",
    ],
  },
  {
    brand: "Xiaomi / Poco / Realme",
    models: [
      "Xiaomi Redmi 9S note",
      "Xiaomi Redmi 10C", "Xiaomi Redmi 12 note", "Xiaomi Redmi 13C", "Xiaomi Redmi 14C",
      "Xiaomi Poco X6", "Xiaomi Poco X7",
      "Xiaomi Realme C51", "Xiaomi Realme C55", "Xiaomi Realme C61",
    ],
  },
  {
    brand: "Honor",
    models: ["Honor X8A", "Honor X9C"],
  },
];

export const PHONE_CASE_MODELS: string[] = PHONE_CASE_GROUPS.flatMap(g => g.models);

// Default placement zones — the printable area shown as the dashed frame in the
// preview. Scale 0.35 ≈ 35% of canvas width, matching the chest area on a
// t-shirt mockup without overflowing the garment edges.
const DEFAULT_FRONT: PlacementCoords = { x: 0.5, y: 0.42, scale: 0.35 };
const DEFAULT_BACK: PlacementCoords = { x: 0.5, y: 0.42, scale: 0.35 };

// Hoodie-specific: design sits lower on the chest, below collar/zipper
const HOODIE_FRONT: PlacementCoords = { x: 0.50, y: 0.51, scale: 0.28, scaleY: 0.28 };
const HOODIE_BACK: PlacementCoords = { x: 0.5, y: 0.48, scale: 0.28, scaleY: 0.28 };
// Premium Washed Hoodie front: its kangaroo pocket starts higher on the
// mockup, so the zone sits higher to keep the print off the pocket.
const PREMIUM_WASHED_HOODIE_FRONT: PlacementCoords = { x: 0.50, y: 0.44, scale: 0.28, scaleY: 0.28 };

// Tote Bag-specific: move design zone down by 18%
const TOTE_BAG_FRONT: PlacementCoords = { ...DEFAULT_FRONT, y: DEFAULT_FRONT.y + 0.18 };
const TOTE_BAG_BACK: PlacementCoords = { ...DEFAULT_BACK, y: DEFAULT_BACK.y + 0.18 };

// Mug-specific: shift design left by 8%
const MUG_FRONT: PlacementCoords = { ...DEFAULT_FRONT, x: DEFAULT_FRONT.x - 0.08 };

// Apron-specific: smaller zone centered on the chest/bib area
const APRON_FRONT: PlacementCoords = { x: 0.5, y: 0.42, scale: 0.22 };

// Phone Case-specific: design sits in the printable area (below camera bump)
const PHONE_CASE_FRONT: PlacementCoords = { x: 0.5, y: 0.62, scale: 0.38 };

// Sport Shorts: small design centered on upper front
const SHORTS_FRONT: PlacementCoords = { x: 0.5, y: 0.28, scale: 0.22 };
const SHORTS_BACK: PlacementCoords = { x: 0.5, y: 0.25, scale: 0.22 };

// Known real image mappings: type|subType|color|view -> URL
const KNOWN_IMAGES: Record<string, string> = {
  // T-Shirt brands
  "T-Shirt|GILDAN|White|front": "/products/tshirt/gildan-white-front.png",
  "T-Shirt|GILDAN|White|back": "/products/tshirt/gildan-white-back.png",
  "T-Shirt|GILDAN KIDS|White|front": "/products/tshirt/gildan-white-front.png",
  "T-Shirt|GILDAN KIDS|White|back": "/products/tshirt/gildan-white-back.png",
  "T-Shirt|GILDAN HUMMER|White|front": "/products/tshirt/gildan-hummer-white-front.png",
  "T-Shirt|GILDAN HUMMER|White|back": "/products/tshirt/gildan-hummer-white-back.png",
  "T-Shirt|GIORDANO|White|front": "/products/tshirt/giordano-white-front.png",
  "T-Shirt|GIORDANO|White|back": "/products/tshirt/giordano-white-back.png",
  "T-Shirt|Khundadze|White|front": "/products/tshirt/khundadze-white-front.png",
  "T-Shirt|Khundadze|White|back": "/products/tshirt/khundadze-white-back.png",
  "T-Shirt|NIKE|White|front": "/products/tshirt/nike-white-front.png",
  "T-Shirt|NIKE|White|back": "/products/tshirt/nike-white-back.png",
  "T-Shirt|Polo|White|front": "/products/tshirt/polo-white-front.png",
  "T-Shirt|Polo|White|back": "/products/tshirt/polo-white-back.png",
  "T-Shirt|TH|White|front": "/products/tshirt/th-white-front.png.png",
  "T-Shirt|TH|White|back": "/products/tshirt/th-white-back.png.png",
  "T-Shirt|TH|Black|front": "/products/tshirt/th-black-front.png.png",
  "T-Shirt|TH|Black|back": "/products/tshirt/th-black-back.png.png",
  "T-Shirt|JEL T-Shirt|Black|front": "/products/tshirt/jel-tshirt-black-back.png",
  "T-Shirt|JEL T-Shirt|Black|back": "/products/tshirt/jel-tshirt-black-front.png",
  "T-Shirt|JEL T-Shirt|Purple|front": "/products/tshirt/jel-tshirt-purple-front.png",
  "T-Shirt|JEL T-Shirt|Purple|back": "/products/tshirt/jel-tshirt-purple-back.png",
  "T-Shirt|JEL T-Shirt|Gray|front": "/products/tshirt/jel-tshirt-gray-front.png",
  "T-Shirt|JEL T-Shirt|Gray|back": "/products/tshirt/jel-tshirt-gray-back.png",
  "T-Shirt|JEL T-Shirt|Light Cream|front": "/products/tshirt/jel-tshirt-cream-front.png",
  "T-Shirt|JEL T-Shirt|Light Cream|back": "/products/tshirt/jel-tshirt-cream-back.png",
  "T-Shirt|JEL T-Shirt|Pink|front": "/products/tshirt/jel-tshirt-pink-front.png",
  "T-Shirt|JEL T-Shirt|Pink|back": "/products/tshirt/jel-tshirt-pink-back.png",
  "T-Shirt|JEL T-Shirt|Electric Blue|front": "/products/tshirt/jel-tshirt-electric-blue-front.png",
  "T-Shirt|JEL T-Shirt|Electric Blue|back": "/products/tshirt/jel-tshirt-electric-blue-back.png",
  "T-Shirt|JEL T-Shirt|Khaki|front": "/products/tshirt/jel-tshirt-khaki-front.png",
  "T-Shirt|JEL T-Shirt|Khaki|back": "/products/tshirt/jel-tshirt-khaki-back.png",
  "T-Shirt|JEL T-Shirt|Brown|front": "/products/tshirt/jel-tshirt-brown-front.png",
  "T-Shirt|JEL T-Shirt|Brown|back": "/products/tshirt/jel-tshirt-brown-back.png",

  // Sol's T-Shirt
  "T-Shirt|Sol's|White|front": "/products/tshirt/sols-white-front.png",
  "T-Shirt|Sol's|White|back": "/products/tshirt/sols-white-back.png",
  "T-Shirt|Sol's|Black|front": "/products/tshirt/sols-black-front.png",
  "T-Shirt|Sol's|Black|back": "/products/tshirt/sols-black-back.png",

  // Oversize T-Shirt
  "T-Shirt|Oversize|White|front": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/tshirt/oversize-white-front.png",
  "T-Shirt|Oversize|White|back": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/tshirt/oversize-white-back.png",
  "T-Shirt|Oversize|Black|front": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/tshirt/oversize-black-front.png",
  "T-Shirt|Oversize|Black|back": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/tshirt/oversize-black-back.png",

  // Sport Set
  "Sport|Sport Set|White|front": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/sport/sport-set-white-front.png",
  "Sport|Sport Set|White|back": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/sport/sport-set-white-back.png",
  "Sport|Sport Set|Black|front": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/sport/sport-set-black-front.png",
  "Sport|Sport Set|Black|back": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/sport/sport-set-black-back.png",

  // Hoodie brands
  "Hoodie|GILDAN Hoodie|White|front": "/products/hoodie/gildan-hoodie-white-front.png.png",
  "Hoodie|GILDAN Hoodie|White|back": "/products/hoodie/gildan-hoodie-white-back.png.png",
  "Hoodie|GILDAN Hoodie|Black|front": "/products/hoodie/gildan-hoodie-black-front.png.png",
  "Hoodie|GILDAN Hoodie|Black|back": "/products/hoodie/gildan-hoodie-black-back.png.png",
  "Hoodie|Premium Washed Hoodie|Black|front": "/products/hoodie/jel-hoodie-black-front.png.png",
  "Hoodie|Premium Washed Hoodie|Black|back": "/products/hoodie/jel-hoodie-black-back.png.png",
  "Hoodie|Premium Washed Hoodie|Pink|front": "/products/hoodie/jel-hoodie-pink-front.png.png",
  "Hoodie|Premium Washed Hoodie|Pink|back": "/products/hoodie/jel-hoodie-pink-back.png.png",
  "Hoodie|Premium Washed Hoodie|Purple|front": "/products/hoodie/jel-hoodie-purple-front.png",
  "Hoodie|Premium Washed Hoodie|Purple|back": "/products/hoodie/jel-hoodie-purple-back.png",
  "Hoodie|Premium Washed Hoodie|Khaki|front": "/products/hoodie/jel-hoodie-khaki-front.png.png",
  "Hoodie|Premium Washed Hoodie|Khaki|back": "/products/hoodie/jel-hoodie-khaki-back.png.png",
  "Hoodie|Premium Washed Hoodie|Gray|front": "/products/hoodie/jel-hoodie-lightgray-front.png.png",
  "Hoodie|Premium Washed Hoodie|Gray|back": "/products/hoodie/jel-hoodie-lightgray-back.png.png",
  "Hoodie|JEL Zipper|Black|front": "/products/hoodie/jel-zipper-black-front.png.png",
  "Hoodie|JEL Zipper|Black|back": "/products/hoodie/jel-zipper-black-back.png.png",
  "Hoodie|JEL Zipper|Dark Navy|front": "/products/hoodie/jel-zipper-navy-front.png.png",
  "Hoodie|JEL Zipper|Dark Navy|back": "/products/hoodie/jel-zipper-navy-back.png.png",
  "Hoodie|JEL Zipper|Gray|front": "/products/hoodie/jel-zipper-gray-front.png.png",
  "Hoodie|JEL Zipper|Gray|back": "/products/hoodie/jel-zipper-gray-back.png.png",
  "Hoodie|JEL Standard Zipper|Black|front": "/products/hoodie/jel-standard-zipper-black-front.png",
  "Hoodie|JEL Standard Zipper|Black|back": "/products/hoodie/jel-standard-zipper-black-back.png",
  "Hoodie|JEL Standard Zipper|Dark Navy|front": "/products/hoodie/jel-standard-zipper-navy-front.png",
  "Hoodie|JEL Standard Zipper|Dark Navy|back": "/products/hoodie/jel-standard-zipper-navy-back.png",
  "Hoodie|JEL Standard Zipper|Light Gray Melange|front": "/products/hoodie/jel-standard-zipper-lightgray-front.png",
  "Hoodie|JEL Standard Zipper|Light Gray Melange|back": "/products/hoodie/jel-standard-zipper-lightgray-back.png",
  "Hoodie|JEL Standard Zipper|Blue|front": "/products/hoodie/jel-standard-zipper-blue-front.png",
  "Hoodie|JEL Standard Zipper|Blue|back": "/products/hoodie/jel-standard-zipper-blue-back.png",
  "Hoodie|JEL Standard Hoodie|White|front": "/products/hoodie/jel-standard-hoodie-white-front.png.png",
  "Hoodie|JEL Standard Hoodie|White|back": "/products/hoodie/jel-standard-hoodie-white-back.png.png",
  "Hoodie|JEL Standard Hoodie|Black|front": "/products/hoodie/jel-standard-hoodie-black-front.png.png",
  "Hoodie|JEL Standard Hoodie|Black|back": "/products/hoodie/jel-standard-hoodie-black-back.png.png",
  "Hoodie|GILDAN Bomber|White|front": "/products/hoodie/gildan-bomber-white-front.png.png",
  "Hoodie|GILDAN Bomber|White|back": "/products/hoodie/gildan-bomber-white-back.png.png",
  "Hoodie|GILDAN Bomber|Black|front": "/products/hoodie/gildan-bomber-black-front.png.png",
  "Hoodie|GILDAN Bomber|Black|back": "/products/hoodie/gildan-bomber-black-back.png.png",
  // GILDAN KIDS Hoodie: identical shape to the adult GILDAN Hoodie (owner) — same photos.
  "Hoodie|GILDAN KIDS Hoodie|White|front": "/products/hoodie/gildan-hoodie-white-front.png.png",
  "Hoodie|GILDAN KIDS Hoodie|White|back": "/products/hoodie/gildan-hoodie-white-back.png.png",
  "Hoodie|GILDAN KIDS Hoodie|Black|front": "/products/hoodie/gildan-hoodie-black-front.png.png",
  "Hoodie|GILDAN KIDS Hoodie|Black|back": "/products/hoodie/gildan-hoodie-black-back.png.png",

  // Standalone products
  "Cap|Cap|White|front": "/products/cap/CAP.png",
  "Apron|Apron|White|front": "/products/apron/APRON.png",
  "Tote Bag|Tote Bag|White|front": "/products/totebag/TOTE%20BAG.png",
  "Tote Bag|Tote Bag|White|back": "/products/totebag/TOTE%20BAG.png",
  "Phone Case|Phone Case|White|front": "https://ykoseamefoabptuijsza.supabase.co/storage/v1/object/public/products/phonecase/PHONE_CASE.png",
  "Mug|Mug|White|front": "/products/mug/MUG.png",
};

// CSS filter strings to colorize a white product mockup to the target color
export const COLOR_FILTERS: Record<ProductColor, string> = {
  "White": "brightness(1) saturate(0)",
  "Black": "brightness(0.15) saturate(0)",
  "Beige": "sepia(0.4) brightness(1.1) saturate(0.6)",
  "Light Gray": "brightness(0.85) saturate(0)",
  "Light Gray Melange": "brightness(0.8) saturate(0.1)",
  "Gray": "brightness(0.6) saturate(0)",
  "Cream": "brightness(1.05) sepia(0.3) saturate(0.6)",
  "Light Cream": "brightness(1.1) sepia(0.2) saturate(0.5)",
  "Red": "brightness(0.9) saturate(3) hue-rotate(0deg)",
  "Burgundy": "brightness(0.6) saturate(2) hue-rotate(330deg)",
  "Pink": "brightness(1) saturate(2) hue-rotate(320deg)",
  "Orange": "brightness(1) saturate(3) hue-rotate(20deg)",
  "Yellow": "brightness(1.1) saturate(3) hue-rotate(45deg)",
  "Lime": "brightness(1) saturate(3) hue-rotate(80deg)",
  "Green": "brightness(0.8) saturate(3) hue-rotate(110deg)",
  "Dark Green": "brightness(0.45) saturate(2) hue-rotate(110deg)",
  "Turquoise": "brightness(0.9) saturate(3) hue-rotate(165deg)",
  "Light Blue": "brightness(1.1) saturate(2) hue-rotate(190deg)",
  "Blue": "brightness(0.7) saturate(3) hue-rotate(210deg)",
  "Standard Blue": "brightness(0.8) saturate(3) hue-rotate(200deg)",
  "Electric Blue": "brightness(1) saturate(4) hue-rotate(200deg)",
  "Dark Navy": "brightness(0.4) saturate(2) hue-rotate(210deg)",
  "Purple": "brightness(0.7) saturate(2) hue-rotate(270deg)",
  "Khaki": "sepia(0.6) brightness(0.9) saturate(0.8)",
  "Brown": "sepia(0.8) brightness(0.7) saturate(1.2)",
  // Sol's-specific filter approximations (live preview uses canvas pixel tint;
  // these are kept only because COLOR_FILTERS is typed Record<ProductColor, _>).
  "Sol's Khaki": "sepia(0.5) brightness(0.4) saturate(1)",
  "Sol's Pink": "brightness(1) saturate(1.2) hue-rotate(320deg)",
  "Sol's Emerald": "brightness(0.6) saturate(3) hue-rotate(150deg)",
  "Sol's Electric": "brightness(0.5) saturate(2) hue-rotate(220deg)",
  "Sol's Navy": "brightness(0.4) saturate(0.8) hue-rotate(220deg)",
  "Sol's Ultramarine": "brightness(0.35) saturate(3) hue-rotate(230deg)",
  "Light Pink": "brightness(1.05) saturate(1) hue-rotate(320deg)",
};

// Generate catalog entries
function generateCatalog(): CatalogEntry[] {
  const entries: CatalogEntry[] = [];

  for (const product of PRODUCTS) {
    const subTypes = SUB_PRODUCTS[product.type];
    const subs = subTypes.length > 0 ? subTypes : [product.type];

    for (const sub of subs) {
      const brandColors = BRAND_COLORS[sub] || [];
      if (brandColors.length === 0 && product.type === "Phone Case") {
        // Phone case has no color variants, add one default entry
        for (const view of ["front", "back"] as ProductView[]) {
          const key = `${product.type}|${sub}|White|${view}`;
          entries.push({
            type: product.type,
            subType: sub,
            color: "White" as ProductColor,
            view,
            filename: `phone-case-${view}.png`,
            placementZone: view === "front" ? PHONE_CASE_FRONT : DEFAULT_BACK,
            imageUrl: KNOWN_IMAGES[key] || null,
          });
        }
        continue;
      }

      for (const color of brandColors) {
        for (const view of ["front", "back"] as ProductView[]) {
          const key = `${product.type}|${sub}|${color}|${view}`;
          entries.push({
            type: product.type,
            subType: sub,
            color,
            view,
            filename: `${product.type.toLowerCase().replace(/\s/g, "-")}-${sub.toLowerCase().replace(/\s/g, "-")}-${color.toLowerCase().replace(/\s/g, "-")}-${view}.png`,
            placementZone: product.type === "Hoodie"
              ? (view === "front"
                ? (sub === "Premium Washed Hoodie" ? PREMIUM_WASHED_HOODIE_FRONT : HOODIE_FRONT)
                : HOODIE_BACK)
              : product.type === "Tote Bag"
                ? (view === "front" ? TOTE_BAG_FRONT : TOTE_BAG_BACK)
                : product.type === "Mug"
                  ? MUG_FRONT
                  : product.type === "Apron"
                    ? APRON_FRONT
                    : (view === "front" ? DEFAULT_FRONT : DEFAULT_BACK),
            imageUrl: KNOWN_IMAGES[key] || null,
          });
        }
      }
    }
  }
  return entries;
}

// Singleton catalog service with O(1) lookups
class CatalogService {
  private entries: CatalogEntry[];
  private lookupMap: Map<string, CatalogEntry>;
  private subProductCache: Map<ProductType, string[]>;
  private colorCache: Map<string, ProductColor[]>;

  constructor() {
    this.entries = generateCatalog();
    this.lookupMap = new Map();
    this.subProductCache = new Map();
    this.colorCache = new Map();

    for (const entry of this.entries) {
      const key = `${entry.type}|${entry.subType}|${entry.color}|${entry.view}`;
      this.lookupMap.set(key, entry);
    }

    for (const [type, subs] of Object.entries(SUB_PRODUCTS)) {
      this.subProductCache.set(type as ProductType, subs);
    }

    for (const entry of this.entries) {
      const key = `${entry.type}|${entry.subType}`;
      if (!this.colorCache.has(key)) {
        this.colorCache.set(key, []);
      }
      const colors = this.colorCache.get(key)!;
      if (!colors.includes(entry.color)) {
        colors.push(entry.color);
      }
    }
  }

  findProduct(type: ProductType, subType: string, color: ProductColor, view: ProductView): CatalogEntry | undefined {
    return this.lookupMap.get(`${type}|${subType}|${color}|${view}`);
  }

  /** Find the image to display: exact color match (no colorization) or base image for tinting.
   *  imageUrl is swapped to .webp on browsers that support it (see preferWebP)
   *  so canvas-loaded mockups ship as 30-50× smaller files. The .png originals
   *  remain at the same path as fallback for legacy clients. */
  findImageForColor(type: ProductType, subType: string, color: ProductColor, view: ProductView): { entry: CatalogEntry; isExact: boolean } | undefined {
    const withWebPUrl = (entry: CatalogEntry): CatalogEntry => (
      entry.imageUrl ? { ...entry, imageUrl: preferWebP(entry.imageUrl) } : entry
    );

    // 1. Try exact color match — use as-is, no colorization needed
    const exact = this.lookupMap.get(`${type}|${subType}|${color}|${view}`);
    if (exact?.imageUrl) return { entry: withWebPUrl(exact), isExact: true };

    // 2. Try White base for colorization
    const white = this.lookupMap.get(`${type}|${subType}|White|${view}`);
    if (white?.imageUrl) return { entry: withWebPUrl(white), isExact: false };

    // 3. Fallback: any color with a real image
    const colors = this.getAvailableColors(type, subType);
    for (const c of colors) {
      const entry = this.lookupMap.get(`${type}|${subType}|${c}|${view}`);
      if (entry?.imageUrl) return { entry: withWebPUrl(entry), isExact: false };
    }
    return undefined;
  }

  /** @deprecated Use findImageForColor instead */
  findBaseImage(type: ProductType, subType: string, view: ProductView): CatalogEntry | undefined {
    const result = this.findImageForColor(type, subType, "White" as ProductColor, view);
    return result?.entry;
  }

  getSubProducts(type: ProductType): string[] {
    return this.subProductCache.get(type) || [];
  }

  getAvailableColors(type: ProductType, subType?: string): ProductColor[] {
    const sub = subType || (this.getSubProducts(type)[0] ?? type);
    return this.colorCache.get(`${type}|${sub}`) || [];
  }

  getDefaultSubProduct(type: ProductType): string {
    const subs = this.getSubProducts(type);
    return subs.length > 0 ? subs[0] : type;
  }
}

export const catalog = new CatalogService();
