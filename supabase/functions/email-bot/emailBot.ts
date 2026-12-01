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
