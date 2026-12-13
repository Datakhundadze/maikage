// PRODUCT CARDS (add-only, owner 2026-12-02): „შესაძლებელია ფოტოები გაუგზავნოს?"
// The bot answers „show me the models" with a ```maika-cards block listing
// card slugs; after the text, each card (public/bot-cards/<slug>.jpg on the
// site: photo + name + price + facts) goes out as one image message.
// Unknown slugs are dropped; a block never sends more than MAX_CARDS_PER_REPLY.

export const PRODUCT_CARD_SLUGS = [
  "hoodie-gildan-bomber",
  "hoodie-gildan",
  "hoodie-gildan-kids",
  "hoodie-jel-standard",
  "hoodie-premium-washed",
  "hoodie-jel-standard-zipper",
  "hoodie-jel-zipper",
  "tshirt-gildan",
  "tshirt-gildan-kids",
  "tshirt-th",
  "tshirt-polo",
  "tshirt-sols",
  "tshirt-khundadze",
  "tshirt-gildan-hummer",
  "tshirt-giordano",
  "tshirt-jel",
  "tshirt-oversize",
  "tshirt-nike",
  "cap",
  "tote-bag",
  "apron",
] as const;

export const MAX_CARDS_PER_REPLY = 7;
export const CARD_BASE_URL = "https://maika.ge/bot-cards/";
/** social_bot_replies.text of a card send (kind 'sketch'; never counted by countSketchRows). */
export const CARD_MARKER_PREFIX = "card:";

const KNOWN = new Set<string>(PRODUCT_CARD_SLUGS);
const CARDS_FENCE_RE = /```maika-cards[^\n]*\n?([\s\S]*?)(?:```|$)/gi;

/** The known card slugs of every maika-cards block, in order, deduplicated, capped. */
export function parseCardSlugs(raw: string): string[] {
  const out: string[] = [];
  for (const m of String(raw ?? "").matchAll(CARDS_FENCE_RE)) {
    for (const tok of m[1].split(/[\s,;]+/)) {
      const slug = tok.trim().toLowerCase().replace(/\.jpe?g$/, "");
      if (KNOWN.has(slug) && !out.includes(slug)) out.push(slug);
      if (out.length >= MAX_CARDS_PER_REPLY) return out;
    }
  }
  return out;
}

/**
 * ONLY ON REQUEST (add-only, daily review 2026-12-08; owner 2026-12-04: cards
 * only when the customer explicitly asks to see them). The prompt says so, yet
 * „ლურჯი ფერის ჰუდები გაქვთ ელვით?" still got two cards. Cards now go out only
 * when the customer's unanswered messages ask to see / be sent something, or
 * our last message offered the photos. Otherwise the text offers them.
 */
const ASKS_TO_SEE_RE =
  /ფოტო|სურათ|ნახვ|ნახოთ|ნახავ|მანახ|გვანახ|მენახ|ვნახ|მაჩვენ|გვაჩვენ|აჩვენ|გამომიგზავნ|გამოგვიგზავნ|გამოგზავნ|ჩამიგდ|მომწერეთ ფოტ|როგორ გამოიყურებ|\b(?:show|see|photos?|pics?|pictures?|images?|look like)\b|foto|surat|manax|manakh|vnax|vnakh|naxva|nakhva|machven|gamomigzavn|фото|покаж/i;
export const CARDS_OFFER_LINE = "თუ გინდათ, მოდელების ფოტოებს გამოგიგზავნით.";
export const CARDS_OFFER_LINE_EN = "I can send you photos of the models if you like.";
const OFFERED_PHOTOS_RE = /ფოტოებს გამოგიგზავნ|ფოტოები გამოგიგზავნ|გაჩვენოთ|send you photos/i;

/** A short yes to „photos?" (კი / დიახ / ხო / ok / yes / გთხოვთ …), not any next message. */
const ACCEPTS_RE = /^(?:კი|დიახ|ჰო|ხო|კარგი|კარგით|გთხოვთ|გამომიგზავნეთ|მინდა|ok|okay|yes|yeah|sure|please|ki|xo|ho|diax|da)(?:[\s!.,]|🙏|❤️|❤|👍)*$/iu;

export function cardsRequested(pendingTexts: (string | null | undefined)[], lastOutText: string | null | undefined): boolean {
  if (pendingTexts.some((t) => typeof t === "string" && ASKS_TO_SEE_RE.test(t))) return true;
  // After „თუ გინდათ, მოდელების ფოტოებს გამოგიგზავნით." only a yes counts
  // (13.12: the customer answered „L zoma" and got 7 product cards).
  if (typeof lastOutText !== "string" || !OFFERED_PHOTOS_RE.test(lastOutText)) return false;
  return pendingTexts.some((t) => typeof t === "string" && t.trim().length <= 30 && ACCEPTS_RE.test(t.trim()));
}

/** The reply without its cards: a closing „აირჩიეთ მოდელი:" lead-in becomes the offer line. */
export function withCardsOffer(text: string, english: boolean): string {
  const offer = english ? CARDS_OFFER_LINE_EN : CARDS_OFFER_LINE;
  const body = text.trimEnd().replace(/(^|[.!?\n])[^.!?\n]*:$/, "$1").trimEnd();
  return body === "" ? offer : `${body}\n\n${offer}`;
}

export function cardUrl(slug: string): string {
  return `${CARD_BASE_URL}${slug}.jpg`;
}

export interface CardSendDeps {
  recordSend: (conversationKey: string, kind: "sketch", text: string) => Promise<string | null>;
  markSent: (recordId: string, messageId: string) => Promise<void>;
  sendImage: (recipientId: string, url: string) => Promise<{ ok: boolean; status?: number; code?: unknown; messageId?: string | null }>;
  log: (level: "info" | "warn" | "error", msg: string) => void;
}

/** Send the cards one by one; stops at the first failure. Returns how many went out. */
export async function sendProductCards(conversationKey: string, recipientId: string, slugs: string[], deps: CardSendDeps): Promise<number> {
  let sent = 0;
  for (const slug of slugs) {
    // Recorded first, like every bot send: its echo must not look like an operator's.
    const id = await deps.recordSend(conversationKey, "sketch", `${CARD_MARKER_PREFIX}${slug}`);
    if (!id) {
      deps.log("error", "card: send record failed, not sending");
      break;
    }
    const res = await deps.sendImage(recipientId, cardUrl(slug));
    if (!res.ok) {
      deps.log("warn", `card send failed ${slug}: status=${res.status ?? "-"} code=${String(res.code ?? "-")}`);
      break;
    }
    sent++;
    if (res.messageId) await deps.markSent(id, res.messageId);
  }
  return sent;
}
