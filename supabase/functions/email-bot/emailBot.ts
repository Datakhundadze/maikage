// Pure helpers for the email-bot function (tested in src/test/emailBot.test.ts).

export const ALLOWED_SENDER = "maika@maika.ge";

export interface BotRequest {
  threadId: string;
  messageId: string;
  messages: unknown[];
  images: string[];
}

/** Request body from the Apps Script → BotRequest, or null when malformed. */
export function botRequestFrom(v: unknown): BotRequest | null {
  const b = (v ?? {}) as Record<string, unknown>;
  const id = (x: unknown) => (typeof x === "string" && /^[A-Za-z0-9_-]{6,64}$/.test(x) ? x : null);
  const threadId = id(b.thread_id);
  const messageId = id(b.message_id);
  if (!threadId || !messageId) return null;
  if (!Array.isArray(b.messages) || b.messages.length === 0 || b.messages.length > 40) return null;
  const images = Array.isArray(b.images)
    ? b.images.filter((u): u is string => typeof u === "string" && /^data:image\/(png|jpe?g|webp);base64,/.test(u) && u.length <= 6_000_000).slice(0, 3)
    : [];
  return { threadId, messageId, messages: b.messages, images };
}

/** Draft body = the reply + a blank line + our standard signature. */
export function composeBody(reply: string, signature: string): string {
  const r = reply.trim();
  return signature ? `${r}\n\n${signature}` : r;
}

// ── NEWSLETTER queue requests (add-only, 2026-12-03) ─────────────────────
export type NewsletterRequest =
  | { kind: "next"; campaign: string; limit: number }
  | { kind: "mark"; campaign: string; results: { email: string; ok: boolean; error: string | null }[] };

const CAMPAIGN_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const EMAIL_RE = /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[^\s@<>,;"']+$/;

/** Validates a newsletter_next / newsletter_mark body; null for anything else. Pure. */
export function newsletterRequestFrom(body: unknown): NewsletterRequest | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  if (b.action !== "newsletter_next" && b.action !== "newsletter_mark") return null;
  const campaign = typeof b.campaign === "string" ? b.campaign : "";
  if (!CAMPAIGN_RE.test(campaign)) return null;
  if (b.action === "newsletter_next") {
    const n = Number(b.limit);
    const limit = Number.isFinite(n) ? Math.max(1, Math.min(100, Math.floor(n))) : 50;
    return { kind: "next", campaign, limit };
  }
  if (!Array.isArray(b.results) || b.results.length === 0 || b.results.length > 100) return null;
  const results: { email: string; ok: boolean; error: string | null }[] = [];
  for (const r of b.results) {
    if (!r || typeof r !== "object") return null;
    const x = r as Record<string, unknown>;
    if (typeof x.email !== "string" || !EMAIL_RE.test(x.email)) return null;
    results.push({ email: x.email, ok: x.ok === true, error: x.ok === true ? null : String(x.error ?? "error").slice(0, 300) });
  }
  return { kind: "mark", campaign, results };
}
