// QUICK REPLIES (add-only, owner 2026-12-04): „ფერები მომხმარებელს რო
// აარჩევინოს … მრგვალი წრეები". When the bot asks the customer to pick a
// garment colour or size, it appends a ```maika-choices block; on Messenger the
// last text then carries Quick Replies — a round colour swatch + name, or the
// sizes — and a tap comes back as a normal text message.
// Rolled out per conversation: social_bot_settings.quick_reply_keys (testing
// on the owner's own chat first). Everyone else gets the text only (the block
// is stripped by cleanBotReply's FENCE_RE as before).

import { COLOR_KA } from "./orderCatalog.ts";

export type Choices = { kind: "colors" | "sizes"; values: string[] };

/** Messenger allows 13 quick replies; a title is at most 20 characters. */
export const MAX_QUICK_REPLIES = 13;
const MAX_TITLE = 20;
export const COLOR_SWATCH_BASE_URL = "https://maika.ge/bot-colors/";

const CHOICES_RE = /```maika-choices[^\n]*\n?([\s\S]*?)(?:```|$)/i;

/** The first maika-choices block → colours (catalog names) or sizes; null if none / empty. Pure. */
export function parseChoices(raw: string): Choices | null {
  const m = String(raw ?? "").match(CHOICES_RE);
  if (!m) return null;
  const body = m[1].trim();
  const head = body.match(/^(colou?rs?|sizes?)\s*:\s*([\s\S]*)$/i);
  if (!head) return null;
  const kind: Choices["kind"] = /^colou?r/i.test(head[1]) ? "colors" : "sizes";
  const values: string[] = [];
  for (const tok of head[2].split(/[,\n;|]+/)) {
    const v = tok.trim().replace(/^["'„]|["'"]$/g, "").trim();
    if (!v) continue;
    if (kind === "colors" && !(v in COLOR_KA)) continue; // only catalog colour names
    if (kind === "sizes" && v.length > MAX_TITLE) continue;
    if (!values.includes(v)) values.push(v);
    if (values.length >= MAX_QUICK_REPLIES) break;
  }
  return values.length > 0 ? { kind, values } : null;
}

/** "Dark Green" → "dark-green" (also the swatch file name). Pure. */
export function colorSlug(name: string): string {
  return name.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export interface QuickReply { content_type: "text"; title: string; payload: string; image_url?: string }

/** The Send API quick_replies for a choice. Pure. */
export function buildQuickReplies(c: Choices): QuickReply[] {
  return c.values.slice(0, MAX_QUICK_REPLIES).map((v) =>
    c.kind === "colors"
      ? { content_type: "text", title: (COLOR_KA[v] ?? v).slice(0, MAX_TITLE), payload: `COLOR:${v}`, image_url: `${COLOR_SWATCH_BASE_URL}${colorSlug(v)}.png` }
      : { content_type: "text", title: v.slice(0, MAX_TITLE), payload: `SIZE:${v}` }
  );
}

/** The options as plain text — for chats without quick replies (the prompt no longer lists them in the text). Pure. */
export function choicesAsText(c: Choices): string {
  const list = c.kind === "colors" ? c.values.map((v) => COLOR_KA[v] ?? v) : c.values;
  return `${c.kind === "colors" ? "ფერები" : "ზომები"}: ${list.join(", ")}`;
}
