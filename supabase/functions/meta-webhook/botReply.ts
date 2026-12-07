// Social auto-reply bot — every decision and text transform, with NO Deno and
// NO supabase-js, so vitest covers it directly. autoReply.ts wires these to the
// database, gemini-proxy and the Graph API.

import type { Channel, SocialAttachment } from "./handler.ts";
import { isScheduleActive, type BotSchedule } from "./botSchedule.ts";

/** Send API `metadata` marker. Messenger echoes carry it back (message_echoes). */
export const BOT_METADATA = "maika-bot";

/** A human took over if an operator wrote in the conversation this recently. */
export const HUMAN_TAKEOVER_MS = 12 * 60 * 60 * 1000;
/** Cost / loop bound: at most this many bot messages per conversation per window. */
export const MAX_BOT_MESSAGES_PER_WINDOW = 25;
/** How close a stored echo's time must be to a bot send for a text match. */
export const ECHO_TEXT_MATCH_MS = 10 * 60 * 1000;
/** Rough cap for one bot answer (Messenger allows 2000 chars). */
export const MAX_REPLY_CHARS = 1000;
/** Instagram: "text must be UTF-8 and 1000 bytes or less". */
export const IG_MAX_BYTES = 1000;

export const CHAT_LINK = "https://maika.ge/chat";
/**
 * Sent when a design block could not become a sketch here. Owner 2026-11-01: no
 * maika.ge/chat link in DMs at all — an operator prepares the sketch instead.
 * (Name kept for the existing call sites.)
 */
export const DESIGN_LINK_LINE = "ამ ესკიზს ოპერატორი მოამზადებს და აქვე გამოგიგზავნით.";
/** 7.12 (owner): some sketches went out, one did not — only that one waits for the operator. */
export const DESIGN_PARTIAL_LINE = "ერთი ესკიზი ვერ მოვამზადე — მას ოპერატორი სამუშაო საათებში მოამზადებს და აქვე გამოგიგზავნით.";

/** The reply's last line when a sketch image follows (sketchFlow.ts). */
export const SKETCH_NOTICE = "ესკიზს ვამზადებ, ცოტა ხანში აქვე გამოგიგზავნით 🎨";
/**
 * Texts the bot itself sent around a sketch (incl. the retired follow-up). They
 * are stripped from the history and from the model's answer: left in, the model
 * copied them, wrote "I'm preparing a sketch" with no block, and nothing came.
 */
/**
 * SKETCH CAVEAT (add-only, owner 2026-11-25): the off-hours sketch comes with
 * the honest note that the AI may have misunderstood and the operator helps.
 */
export const SKETCH_CAVEAT = "თუ რამე ზუსტად ვერ გავიგე ან დახატვა ვერ გამოვიდა, სამუშაო საათებში ოპერატორი დაგეხმარებათ 🙏";
// ENGLISH SKETCH LINES (add-only, owner 2026-11-27): an English chat got the
// two Georgian system lines around its sketch.
export const SKETCH_NOTICE_EN = "I'm preparing the sketch — it will be here in a moment 🎨";
export const SKETCH_CAVEAT_EN = "If I misunderstood something or the sketch didn't come out right, an operator will help you during working hours 🙏";
export const SKETCH_SYSTEM_LINES = [
  SKETCH_NOTICE,
  "ესკიზი 👆 შესაცვლელად ან შესაკვეთად მოგვწერეთ.",
  SKETCH_CAVEAT,
  SKETCH_NOTICE_EN,
  SKETCH_CAVEAT_EN,
] as const;
/** The history's numbered image tag, „[ფოტო 2]" (photo sketches, 2026-10-31). */
export const photoTag = (n: number) => `[ფოტო ${n}]`;
/** Any image tag, numbered or the old bare „[ფოტო]" — the model may copy one. */
const ANY_IMAGE_TAG_RE = /\[ფოტო(?:\s*\d{1,2})?\]/g;

/**
 * The draft notes the history carries on our side (orderDraft.ts, add-only
 * 2026-11-01): „[ესკიზი 1: …]" per sketched item and „[შეკვეთა #… …]". The
 * model may copy them, like „[ფოტო]" before.
 */
export const DRAFT_TAG_RE = /\[(?:ესკიზ(?:ი|ები)|შეკვეთა\s+#)[^\]\n]*\]/g;

/**
 * SHARED POST / REEL / VIDEO (add-only, daily review 2026-12-07): a customer
 * shared a reel and asked „ამ მაიკას თუ დამიმზადებთ?"; the history had no trace
 * of it, so the bot answered as if it knew the design. The history now says it
 * cannot be seen. Photos, audio, files, stickers and story mentions: unchanged.
 */
const UNSEEN_SHARE_TYPES = new Set(["ig_reel", "reel", "ig_post", "post", "share", "video"]);
export const UNSEEN_SHARE_TAG = "[გაზიარებული პოსტი/ვიდეო — შიგთავსს ვერ ვხედავ]";
const UNSEEN_SHARE_RE = /\[გაზიარებული[^\]\n]*\]/g;

/** Remove the sketch system lines and the history's image tags from a text. */
export function stripSketchSystemText(text: string): string {
  let t = text;
  for (const line of SKETCH_SYSTEM_LINES) t = t.split(line).join("");
  t = t.replace(ANY_IMAGE_TAG_RE, "").replace(DRAFT_TAG_RE, "").replace(UNSEEN_SHARE_RE, "");
  // Meta can drop or swap the emoji; also catch the lines without it.
  t = t.replace(/ესკიზს ვამზადებ,? ცოტა ხანში აქვე გამოგიგზავნით\s*\S{0,2}/g, "")
    .replace(/ესკიზი\s*\S{0,2}\s*შესაცვლელად ან შესაკვეთად მოგვწერეთ\.?/g, "");
  return t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export const HANDOFF_RE = /ოპერატორ|operator|ადამიან|human|ცოცხალ/i;

export function wantsHuman(text: string | null | undefined): boolean {
  return typeof text === "string" && HANDOFF_RE.test(text);
}

// ── fixed texts ────────────────────────────────────────────────────────────

const WORKING_HOURS = "სამუშაო საათებში (ორშ–პარ 11:00–19:00, შაბ 11:00–18:00)";

/** When the operator is back, in the words of the schedule. */
export function operatorBack(schedule: BotSchedule): string {
  return schedule === "sunday" ? "ორშაბათს, 11:00-დან" : WORKING_HOURS;
}

export function handoffMessage(schedule: BotSchedule): string {
  return `კარგი, ოპერატორს გადავეცი 🙌 ის გიპასუხებთ ${operatorBack(schedule)}.`;
}

/**
 * The paid-sketch cap is reached (owner 2026-11-01): a fixed text, sent at
 * most once per reply, and the conversation goes to the operator (handoff
 * reason HANDOFF_REASON_SKETCH_CAP) — instead of DESIGN_LINK_LINE.
 */
export function sketchCapMessage(schedule: BotSchedule): string {
  return `ესკიზების დღიური ლიმიტი ამოიწურა 🙏 ოპერატორს გადავეცი — ის მოგიმზადებთ და გიპასუხებთ ${operatorBack(schedule)}.`;
}
export const HANDOFF_REASON_SKETCH_CAP = "sketch_cap";

export function photoMessage(schedule: BotSchedule): string {
  return `ფოტო მივიღეთ, მადლობა 📷 ოპერატორი ნახავს და გიპასუხებთ ${operatorBack(schedule)}.`;
}

/**
 * INTRO (add-only, owner 2026-11-14): the bot introduces itself as maika.ge's
 * new AI colleague before its first message to a conversation (see
 * autoReply.ts, deps.introOnFirstReply). Replaces the Business Suite away
 * message, which was turned off the same day.
 */
export function introMessage(schedule: BotSchedule): string {
  return [
    // Owner 2026-11-18: „ოპერატორი" was said three times — now once, shorter.
    "გამარჯობა! 👋 მე ვარ maika.ge-ს ახალი თანამშრომელი, თანაც AI 🤖 თუ რამე შემეშლება, გვაპატიეთ 🙏",
    `ადამიანთან საუბარი თუ გინდათ, დაწერეთ „ოპერატორი" და ${operatorBack(schedule)} მოგწერთ.`,
  ].join("\n");
}

/**
 * ENGLISH INTRO (add-only, owner 2026-11-24): a customer who writes in English
 * ("Hello! Do you have …") gets the introduction in English. English only when
 * the customer's text has NO Georgian letters AND a common English word —
 * Georgian written in Latin letters („gamarjoba", „fasi?") stays Georgian.
 */
const EN_HINT_RE =
  /\b(?:hello|hi|hey|hiya|greetings|good (?:morning|afternoon|evening|day)|thanks|thank you|please|do you|can you|could you|can i|i want|i need|i'?d like|i would like|how much|what|where|when|which|is it|are you|have|price|t-?shirts?|hoodies?|printing)\b/i;
const GEORGIAN_LETTER_RE = /[\u10A0-\u10FF\u1C90-\u1CBF\u2D00-\u2D2F]/;
/** ENGLISH SKETCH LINES (2026-11-27): the model answered in English (no Georgian letter, some Latin words). */
export function isEnglishReply(text: string): boolean {
  return !GEORGIAN_LETTER_RE.test(text) && /[A-Za-z]{3,}/.test(text);
}
export function introLanguage(customerTexts: string[]): "ka" | "en" {
  const all = customerTexts.join(" ");
  if (GEORGIAN_LETTER_RE.test(all)) return "ka";
  return EN_HINT_RE.test(all) ? "en" : "ka";
}

export const INTRO_EN_MARK = "I'm maika.ge's new team member, and I'm an AI";
export function introMessageEn(schedule: BotSchedule): string {
  const back = schedule === "sunday" ? "on Monday from 11:00" : "during working hours (Mon–Fri 11:00–19:00, Sat 11:00–18:00)";
  return [
    `Hello! 👋 ${INTRO_EN_MARK} 🤖 Sorry if I get something wrong 🙏`,
    `If you'd like to talk to a person, write "operator" and we'll reply ${back}.`,
  ].join("\n");
}

/**
 * A message that is ONLY a greeting ("გამარჯობა", "hello", "სალამი 👋").
 * Owner 2026-11-15: to a first "გამარჯობა" the bot sent its introduction AND
 * the model's "გამარჯობა! რით შემიძლია დაგეხმაროთ? …" — "the second message is
 * extra, leave only the first". Used by autoReply: intro + greeting-only →
 * the intro alone. Anything beyond greeting words (a question, a product, a
 * digit) is not a bare greeting and gets its answer as before.
 */
const GREETING_WORDS = new Set([
  "გამარჯობა", "გამარჯობათ", "გამარჯობაათ", "გაგიმარჯოთ", "გაგიმარჯოს", "გაუმარჯოს", "მოგესალმებით", "მოგესალმები",
  "სალამი", "სალამ", "ჰეი", "ჰაი", "ჰელოუ", "დილა", "მშვიდობისა", "საღამო", "მშვიდობის",
  "gamarjoba", "gamarjobat", "gamarjobaat", "gagimarjot", "mogesalmebit", "salami", "salam",
  "hello", "hi", "hey", "hallo", "privet", "привет", "здравствуйте", "здрасте", "добрый", "день", "вечер",
]);
export function isBareGreeting(text: string | null | undefined): boolean {
  const words = (text ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w !== "");
  return words.length > 0 && words.length <= 3 && words.every((w) => GREETING_WORDS.has(w));
}

/**
 * ONE GREETING (add-only, owner 2026-11-16): after the intro (which already
 * says „გამარჯობა"), a greeting at the very start of the model's first reply
 * is dropped. Text without a leading greeting, or only a greeting, is kept.
 */
export function stripLeadingGreeting(text: string): string {
  // FIX (owner 2026-11-25): the greeting must END its own sentence („!", „."
  // or a line break). „სალამი, შეკვეთის ვადა 1–3 სამუშაო დღე." used to lose
  // everything up to „სამუშაო" — a comma now stops the match.
  const m = text.match(/^\s*(?:გამარჯობა|მოგესალმებით|სალამი|hello|hi)(?![\p{L}\p{N}])[^\n.!?,]{0,25}(?:[!.]+[ \t]*\n*|[ \t]*\n+)/iu);
  if (!m) return text;
  const rest = text.slice(m[0].length);
  return rest.trim() === "" ? text : rest;
}

export function emptyReplyFallback(schedule: BotSchedule): string {
  return `ამ კითხვაზე ოპერატორი გიპასუხებთ ${operatorBack(schedule)}. ოპერატორთან დასაკავშირებლად დაწერეთ „ოპერატორი".`;
}

// ── echoes: bot or human? ──────────────────────────────────────────────────

export interface OutRow {
  meta_message_id: string;
  text: string | null;
  sent_at: string;
  /** Needed only to recognise the bot's own sketch image echoes (no text). */
  attachments?: SocialAttachment[] | null;
}

/** An image-only echo this close to a recorded 'sketch' send is the bot's own. */
export const SKETCH_ECHO_MS = 2 * 60 * 1000;

/** No text, and at least one image attachment. */
export function isImageOnly(row: Pick<OutRow, "text" | "attachments">): boolean {
  const noText = row.text === null || row.text.trim() === "";
  return noText && Array.isArray(row.attachments) && row.attachments.length > 0 &&
    row.attachments.every((a) => a && a.type === "image");
}

export interface BotSendRecord {
  meta_message_id: string | null;
  text: string | null;
  kind: string;
  created_at: string;
}

/**
 * Is this outbound (echo) row one of the bot's own sends?
 *  1. its mid is a Send API message_id the bot recorded, or
 *  2. its text equals a bot send's text (both redacted the same way) and the
 *     two times are within ECHO_TEXT_MATCH_MS. The bot records its text BEFORE
 *     calling Meta, so this also covers the echo landing before the mid is
 *     written back, and an Instagram echo whose mid differs from the Send API's.
 *  3. it is an image-only echo within SKETCH_ECHO_MS of a 'sketch' send.
 */
export function isBotEcho(row: OutRow, sends: BotSendRecord[]): boolean {
  const t = Date.parse(row.sent_at);
  for (const s of sends) {
    if (s.meta_message_id && s.meta_message_id === row.meta_message_id) return true;
    if (row.text !== null && s.text !== null && row.text === s.text) {
      const st = Date.parse(s.created_at);
      if (Number.isFinite(t) && Number.isFinite(st) && Math.abs(t - st) <= ECHO_TEXT_MATCH_MS) return true;
    }
  }
  // 3. A sketch image echo has no text to match. If its mid was not written
  //    back (yet) or differs (Instagram), an image-only echo within
  //    SKETCH_ECHO_MS of a recorded 'sketch' send is the bot's own.
  if (isImageOnly(row) && Number.isFinite(t)) {
    for (const s of sends) {
      if (s.kind !== "sketch") continue;
      const st = Date.parse(s.created_at);
      if (Number.isFinite(st) && Math.abs(t - st) <= SKETCH_ECHO_MS) return true;
    }
  }
  return false;
}

/**
 * Meta Business Suite automations (instant reply, away message, location
 * reply) come back as echoes too. They are not an operator taking over, so
 * they must not silence the bot. Matched on stable fragments of their text.
 */
const META_AUTOMATION_FRAGMENTS = [
  "maika.ge-ის გუნდი მალე გიპასუხებთ",
  "დაგვიკავშირდით არასამუშაო დროს",
  "ახლა არასამუშაო დროა",
  "maika.ge-ს ახალი თანამშრომელი, თანაც AI",
  "ოპერატორი უახლოეს სამუშაო საათებში",
  // ENGLISH INTRO (add-only, 2026-11-24)
  "I'm maika.ge's new team member, and I'm an AI",
  // META AD FOLLOW-UP (add-only, owner 2026-11-25): Meta itself sends
  // "Hi Giorgi! We wanted to follow up. Do you have any questions?" when a
  // customer re-opens the thread from a Click-to-Messenger ad. It is not an
  // operator — 24.11 20:25 the bot stayed silent until 11:07 because of it.
  "We wanted to follow up. Do you have any questions?",
];
export function isMetaAutomationEcho(text: string | null): boolean {
  if (!text) return false;
  return META_AUTOMATION_FRAGMENTS.some((f) => text.includes(f));
}

/** An operator wrote in this conversation within HUMAN_TAKEOVER_MS. */
export function humanTookOver(outRows: OutRow[], sends: BotSendRecord[], now: Date): boolean {
  const since = now.getTime() - HUMAN_TAKEOVER_MS;
  return outRows.some((r) => Date.parse(r.sent_at) >= since && !isBotEcho(r, sends) && !isMetaAutomationEcho(r.text));
}

/**
 * OFF PERIOD (add-only, owner 2026-11-16): start (ms) of the current stretch
 * of bot hours — e.g. Saturday 18:00 for a Sunday run. null outside bot hours.
 * Found by stepping back 15 min until working hours, then refining by minute.
 */
export function offPeriodStart(schedule: unknown, now: Date): number | null {
  if (!isScheduleActive(schedule, now)) return null;
  const MIN = 60 * 1000;
  let t = Math.floor(now.getTime() / MIN) * MIN;
  for (let i = 0; i < 4 * 24 * 4; i++) {
    const prev = t - 15 * MIN;
    if (!isScheduleActive(schedule, new Date(prev))) {
      for (let m = prev + MIN; m < t; m += MIN) if (isScheduleActive(schedule, new Date(m))) return m;
      return t;
    }
    t = prev;
  }
  return t;
}

/**
 * HUMAN TAKEOVER THIS OFF PERIOD (add-only, owner 2026-11-16): an operator
 * reply silences the bot only when it came in the CURRENT bot hours (or the
 * last HUMAN_TAKEOVER_MS, whichever is shorter). An operator answer at 17:00
 * no longer keeps the bot quiet the whole night (a customer waited ~38 h).
 */
export function humanTookOverThisOffPeriod(outRows: OutRow[], sends: BotSendRecord[], now: Date, schedule: unknown): boolean {
  const start = offPeriodStart(schedule, now);
  const since = Math.max(now.getTime() - HUMAN_TAKEOVER_MS, start ?? Number.NEGATIVE_INFINITY);
  return outRows.some((r) => Date.parse(r.sent_at) >= since && !isBotEcho(r, sends) && !isMetaAutomationEcho(r.text));
}

// ── operator conversations after hours (add-only, owner 2026-11-20) ────────
//
// „ოპერატორის საუბარი არ გააგრძელოს ხოლმე სამუშაო დროის მერე, უთხრას რო
// მორჩა სამუშაო დრო და ხვალ მივწერთ": an operator wrote in this conversation
// in the last 24 h BEFORE the current bot hours → the bot does not continue
// it. It sends ONE fixed note per bot-hours stretch and stays silent.

export const OPERATOR_THREAD_MS = 24 * 60 * 60 * 1000;
export const OPERATOR_CLOSED_PREFIX = "სამუშაო დრო დასრულდა";
const GE_DATIVE_DAYS = ["კვირას", "ორშაბათს", "სამშაბათს", "ოთხშაბათს", "ხუთშაბათს", "პარასკევს", "შაბათს"];

/** First minute (ms) after `now` outside the bot hours = the next opening. */
export function nextWorkStart(schedule: unknown, now: Date): number | null {
  if (!isScheduleActive(schedule, now)) return now.getTime();
  const MIN = 60 * 1000;
  let t = Math.floor(now.getTime() / MIN) * MIN;
  for (let i = 0; i < 8 * 24 * 4; i++) {
    const next = t + 15 * MIN;
    if (!isScheduleActive(schedule, new Date(next))) {
      for (let m = t + MIN; m <= next; m += MIN) if (!isScheduleActive(schedule, new Date(m))) return m;
      return next;
    }
    t = next;
  }
  return null;
}

/** „დღეს 11:00-დან" / „ხვალ 11:00-დან" / „ორშაბათს 11:00-დან" (Tbilisi, UTC+4). */
export function nextOpenPhrase(schedule: unknown, now: Date): string {
  const at = nextWorkStart(schedule, now);
  if (at === null) return WORKING_HOURS;
  const local = (ms: number) => new Date(ms + 4 * 60 * 60 * 1000);
  const a = local(now.getTime());
  const b = local(at);
  const day = (d: Date) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const diff = Math.round((day(b) - day(a)) / 86_400_000);
  const hhmm = `${String(b.getUTCHours()).padStart(2, "0")}:${String(b.getUTCMinutes()).padStart(2, "0")}`;
  const when = diff === 0 ? "დღეს" : diff === 1 ? "ხვალ" : GE_DATIVE_DAYS[b.getUTCDay()];
  return `${when} ${hhmm}-დან`;
}

export function operatorClosedMessage(schedule: unknown, now: Date): string {
  return `${OPERATOR_CLOSED_PREFIX} 🙏 ოპერატორი ${nextOpenPhrase(schedule, now)} მოგწერთ.`;
}

/** An operator wrote in the 24 h before the current bot hours began. */
export function operatorThreadBeforeOffPeriod(outRows: OutRow[], sends: BotSendRecord[], now: Date, schedule: unknown): boolean {
  const start = offPeriodStart(schedule, now);
  if (start === null) return false;
  const since = now.getTime() - OPERATOR_THREAD_MS;
  return outRows.some((r) => {
    const t = Date.parse(r.sent_at);
    return t >= since && t < start && !isBotEcho(r, sends) && !isMetaAutomationEcho(r.text);
  });
}

/** The closing note already went out in the current bot hours. */
export function operatorClosedSentThisOffPeriod(sends: BotSendRecord[], now: Date, schedule: unknown): boolean {
  const start = offPeriodStart(schedule, now);
  if (start === null) return false;
  return sends.some((s) => Date.parse(s.created_at) >= start && (s.text ?? "").startsWith(OPERATOR_CLOSED_PREFIX));
}

/**
 * GOODBYE (add-only, daily review 2026-12-07): „ჯერ იყოს, თუ გადავწყვეტ
 * დაგიკავშირდებით. მადლობა" got „ოპერატორი ხვალ 11:00-დან მოგწერთ". A message
 * that only closes the conversation needs no closing note. Deliberately narrow:
 * a question mark, a digit or any other word → not a goodbye, the note goes out.
 */
const GOODBYE_WORDS = new Set([
  "მადლობა", "მადლობთ", "გმადლობთ", "დიდი", "კარგი", "კარგით", "კეთილი", "ოკ", "ოკეი", "გასაგებია", "ხვალამდე", "ნახვამდის",
  "კარგად", "ბრძანდებოდეთ", "ძილი", "ნებისა", "ღამე", "მშვიდობისა", "thanks", "thank", "you", "ok", "okay", "bye", "goodbye",
]);
/** „კარგი" alone may be a yes to the operator's question: one of these is required. */
const GOODBYE_CORE_RE = /(?:^|\s)(?:გ?მადლობა?თ?|ხვალამდე|ნახვამდის|ბრძანდებოდეთ|ნებისა|მშვიდობისა|thanks|thank you|bye|goodbye)(?=\s|$)/;
const WILL_CONTACT_RE = /(?:თუ|როცა|როდესაც)\s+გადავწყვეტ\S*(?:\s+\S+){0,2}\s+(?:დაგიკავშირდებ|მოგწერ|შეგეხმიანებ)/;
export function isGoodbye(text: string | null | undefined): boolean {
  const t = (text ?? "").toLowerCase().replace(/<3/g, " ");
  if (/[?\d]/.test(t)) return false;
  const clean = t.replace(/[^\p{L}\s]/gu, " ").trim().replace(/\s+/g, " ");
  if (clean === "") return false;
  const words = clean.split(" ");
  if (words.length <= 5 && words.every((w) => GOODBYE_WORDS.has(w)) && GOODBYE_CORE_RE.test(clean)) return true;
  return words.length <= 10 && WILL_CONTACT_RE.test(clean);
}

// ── the decision ───────────────────────────────────────────────────────────

export interface ThreadRow {
  meta_message_id: string;
  direction: "in" | "out";
  text: string | null;
  attachments: SocialAttachment[] | null;
  unsupported: boolean;
  sent_at: string;
}

export const hasImage = (r: Pick<ThreadRow, "attachments">) =>
  Array.isArray(r.attachments) && r.attachments.some((a) => a && a.type === "image");

/** Should this freshly stored row be looked at by the bot at all? */
export function isBotCandidate(r: { direction: string; unsupported: boolean; text: string | null; attachments: SocialAttachment[] | null }): boolean {
  if (r.direction !== "in" || r.unsupported) return false;
  return (typeof r.text === "string" && r.text.trim() !== "") || hasImage(r);
}

/**
 * Inbound messages after the last outbound one — the customer's current
 * "burst" (people often send three short messages, or a photo then a question).
 * `thread` is oldest-first.
 */
export function pendingInbound(thread: ThreadRow[]): ThreadRow[] {
  let lastOut = -1;
  // A Meta Business Suite automation (instant reply / away message) is not an
  // answer to the customer: the bot still owes one after it.
  thread.forEach((r, i) => { if (r.direction === "out" && !isMetaAutomationEcho(r.text)) lastOut = i; });
  return thread.slice(lastOut + 1).filter((r) => r.direction === "in");
}

export interface DecideInput {
  settings: { enabled: boolean; schedule: unknown } | null;
  now: Date;
  handedOff: boolean;
  /** Outbound rows of the conversation within (at least) HUMAN_TAKEOVER_MS. */
  outRows: OutRow[];
  /** The bot's own sends in the conversation within (at least) HUMAN_TAKEOVER_MS. */
  botSends: BotSendRecord[];
  tokenSet: boolean;
  /** The row that triggered this run. */
  trigger: { meta_message_id: string; sent_at: string };
  /** Last messages of the conversation, oldest-first (includes the trigger). */
  thread: ThreadRow[];
  /** Add-only (2026-11-16): true → human takeover counts only within the current bot hours. */
  offPeriodTakeover?: boolean;
  /** Add-only (2026-11-20): 24 h of outbound rows + bot sends → operator conversations get one closing note. */
  operatorClosing?: { outRows: OutRow[]; botSends: BotSendRecord[] };
  /** QUICK REPLIES test chats (add-only, 2026-12-04): answered at any hour. */
  ignoreSchedule?: boolean;
}

export type Decision =
  | { action: "skip"; reason: string }
  | { action: "handoff" }
  | { action: "closed" }
  | { action: "reply" };

export function decideAutoReply(i: DecideInput): Decision {
  if (!i.settings || i.settings.enabled !== true) return { action: "skip", reason: "disabled" };
  if (!isScheduleActive(i.settings.schedule, i.now) && i.ignoreSchedule !== true) return { action: "skip", reason: "outside_schedule" };
  if (i.handedOff) return { action: "skip", reason: "handed_off" };
  if (
    i.offPeriodTakeover === true
      ? humanTookOverThisOffPeriod(i.outRows, i.botSends, i.now, i.settings.schedule)
      : humanTookOver(i.outRows, i.botSends, i.now)
  ) return { action: "skip", reason: "human_active" };
  if (!i.tokenSet) return { action: "skip", reason: "no_token" };

  // A newer customer message exists: its own run answers the whole burst.
  const trigAt = Date.parse(i.trigger.sent_at);
  if (i.thread.some((r) => r.direction === "in" && r.meta_message_id !== i.trigger.meta_message_id && Date.parse(r.sent_at) > trigAt)) {
    return { action: "skip", reason: "superseded" };
  }

  const since = i.now.getTime() - HUMAN_TAKEOVER_MS;
  const recentSends = i.botSends.filter((s) => Date.parse(s.created_at) >= since);
  if (recentSends.length >= MAX_BOT_MESSAGES_PER_WINDOW) return { action: "skip", reason: "cap" };

  const pending = pendingInbound(i.thread);
  if (pending.length === 0) return { action: "skip", reason: "nothing_pending" };
  // OPERATOR CONVERSATION (owner 2026-11-20): not continued after hours — one note, then silence.
  if (i.operatorClosing && operatorThreadBeforeOffPeriod(i.operatorClosing.outRows, i.operatorClosing.botSends, i.now, i.settings.schedule)) {
    if (pending.every((r) => !hasImage(r) && isGoodbye(r.text))) return { action: "skip", reason: "goodbye" };
    return operatorClosedSentThisOffPeriod(i.operatorClosing.botSends, i.now, i.settings.schedule)
      ? { action: "skip", reason: "operator_thread" }
      : { action: "closed" };
  }
  if (pending.some((r) => wantsHuman(r.text))) return { action: "handoff" };
  // Photos go to the AI reply like text (2026-10-31): the model sees them as
  // „[ფოტო N]" and answers with one sketch block per photo. photoMessage is
  // only the fallback when that call fails (autoReply.ts).
  return { action: "reply" };
}

// ── history for faq-chat ───────────────────────────────────────────────────

export interface ChatTurn { role: "user" | "assistant"; content: string }

/**
 * The customer's photos in the history window, by number: paths[N - 1] is the
 * private social-uploads path of „[ფოტო N]", or null when that image is not
 * (yet / any more) in our storage. `pending` = the numbers sent in the
 * current burst (after our last message).
 */
export interface PhotoRefs {
  paths: (string | null)[];
  pending: number[];
}

export interface HistoryWithPhotos {
  turns: ChatTurn[];
  photos: PhotoRefs;
}

/** The private storage path of a stored image attachment, else null. */
function storedPath(a: SocialAttachment): string | null {
  return a.stored === true && a.purged !== true && typeof a.path === "string" && a.path.trim() !== "" ? a.path : null;
}

/** Last messages (oldest-first) → faq-chat turns: in → user, out → assistant. */
export function buildHistory(thread: ThreadRow[], max = 8): ChatTurn[] {
  return buildHistoryWithPhotos(thread, max).turns;
}

/**
 * buildHistory plus photo numbering: every customer image in the window gets
 * „[ფოტო N]", N counting from 1 in arrival order (a message with three images
 * → three tags), and its storage path goes to photos.paths[N - 1]. Our own
 * outbound images (sketches) get no tag and no number.
 */
export function buildHistoryWithPhotos(thread: ThreadRow[], max = 8): HistoryWithPhotos {
  const turns: ChatTurn[] = [];
  const paths: (string | null)[] = [];
  const pending: number[] = [];
  const window = thread.filter((r) => !(r.direction === "out" && isMetaAutomationEcho(r.text))).slice(-max);
  const pendingIds = new Set(pendingInbound(window).map((r) => r.meta_message_id));
  for (const r of window) {
    // Our side: no image tag and no sketch system lines (see SKETCH_SYSTEM_LINES).
    if (r.direction === "out") {
      const content = stripSketchSystemText(typeof r.text === "string" ? r.text : "");
      if (content) turns.push({ role: "assistant", content: content.slice(0, 1000) });
      continue;
    }
    const tags: string[] = [];
    for (const a of Array.isArray(r.attachments) ? r.attachments : []) {
      if (!a || a.type !== "image") continue;
      paths.push(storedPath(a));
      tags.push(photoTag(paths.length));
      if (pendingIds.has(r.meta_message_id)) pending.push(paths.length);
    }
    // A shared post / reel / video without a picture we hold (see UNSEEN_SHARE_TAG).
    if (tags.length === 0 && Array.isArray(r.attachments) && r.attachments.some((a) => a && UNSEEN_SHARE_TYPES.has(a.type))) tags.push(UNSEEN_SHARE_TAG);
    // The text is capped first, so a long message never loses its tags.
    const text = typeof r.text === "string" ? r.text.trim().slice(0, 900) : "";
    const content = [text, ...tags].filter((s) => s !== "").join(" ");
    if (!content) continue;
    turns.push({ role: "user", content: content.slice(0, 1000) });
  }
  // faq-chat answers the last user turn; never end on our own message.
  while (turns.length > 0 && turns[turns.length - 1].role !== "user") turns.pop();
  return { turns, photos: { paths, pending } };
}

// ── cleaning the bot's answer for a DM ─────────────────────────────────────

const FENCE_RE = /```maika-([a-z0-9_-]+)[^\n]*\n?[\s\S]*?(```|$)/gi;

/**
 * Strip every ```maika-*``` block (meant for the website widget) and the
 * markdown a DM cannot render. If a mockup / generate block was removed, add
 * one line pointing to the chat where the design can be seen — or, with
 * opts.designNotice (a sketch image will follow), that line instead. Cap the length.
 * The proxy already ran fixBankAccounts / sanitizeReply on this text.
 */
/** Raw model control tokens that must never reach a customer (add-only, 2026-11-16). */
export const MODEL_TOKEN_RE = /<\/?(?:bos|eos|pad|unk|start_of_turn|end_of_turn|start_of_image|end_of_image)>|<\|[a-z_]{1,30}\|>/gi;

/** SITE-ONLY LINE (add-only, owner GO 2026-11-30): the site chat's sign-in line
 * for order status reached an Instagram DM — there is no sign-in in a DM. */
export const SITE_ORDER_LINE_RE = /შესვლის შემდეგ გაჩვენებ|sign in and i'?ll show you your order/i;
export const DM_ORDER_STATUS_LINE = "შეკვეთის სტატუსს ოპერატორი გადაამოწმებს სამუშაო საათებში და აქვე მოგწერთ 🙏";

/** A reply line the bot must never send (owner 2026-11-20). */
export const UNSAFE_LINE_RE = /\[(?:phone|email|iban)[^\]]*\]|მარაგშია/i;

export function cleanBotReply(
  raw: string,
  schedule: BotSchedule = "sunday",
  opts?: { designNotice?: string; allowPriceList?: boolean; trimPriceList?: boolean },
): string {
  let hadDesign = false;
  let text = String(raw ?? "").replace(FENCE_RE, (_m, kind: string) => {
    const k = kind.toLowerCase();
    if (k === "mockup" || k === "generate") hadDesign = true;
    return "";
  });
  text = stripSketchSystemText(text)
    // Owner 2026-11-16: a raw model token („<bos>") reached a customer.
    .replace(MODEL_TOKEN_RE, "")
    // Owner 2026-12-05: the internal photo note „[თანდართული: ფოტო 1, ფოტო 2]" reached a customer.
    .replace(/\[(?:თანდართული|attached)[^\]\n]*\]/gi, "")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label: string, url: string) => (sameLink(label, url) ? url : `${label}: ${url}`))
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    // Owner 2026-11-18: Messenger shows markdown bullets raw („*   GILDAN…").
    .replace(/^[ \t]*[*-][ \t]+(?=\S)/gm, "• ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  // Owner 2026-11-01: one price line, not the model list (unless they asked for models).
  // Owner 2026-11-01 (later): he LIKES the full model list — trimming is off by
  // default; trimPriceList stays for an explicit opts.trimPriceList.
  if (opts?.trimPriceList) text = trimPriceList(text);
  // Owner 2026-11-01: never the website-chat link in a DM — drop any line with it.
  text = text.split("\n").filter((l) => !/maika\.ge\/chat/i.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  // Owner 2026-11-20: a masked number from the stored history („[phone:***75]")
  // must never be copied into a reply, and stock is never „confirmed". The real
  // IBANs (fixed by gemini-proxy bankAccounts.ts) pass.
  text = text.split("\n").filter((l) => !UNSAFE_LINE_RE.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  // SITE-ONLY LINE (add-only, 2026-11-30): swap the site's sign-in line for the operator line.
  if (SITE_ORDER_LINE_RE.test(text)) {
    text = text.split("\n").filter((l) => !SITE_ORDER_LINE_RE.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();
    text = text ? `${text}\n${DM_ORDER_STATUS_LINE}` : DM_ORDER_STATUS_LINE;
  }

  // A sketch image is on its way (sketchFlow.ts): say so instead of the link.
  const link = hadDesign && opts?.designNotice
    ? opts.designNotice
    : hadDesign ? DESIGN_LINK_LINE : "";
  const budget = MAX_REPLY_CHARS - (link ? link.length + 1 : 0);
  text = capText(text, budget);
  if (!text) text = emptyReplyFallback(schedule);
  return link ? `${text}\n${link}` : text;
}

/** "[maika.ge/chat](https://maika.ge/chat)" → just the URL, not "label: url". */
function sameLink(label: string, url: string): boolean {
  const bare = (u: string) => u.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "").toLowerCase();
  return bare(label) === bare(url);
}

/** Cut at a sentence / line end before `max` characters, else at a space. */
export function capText(text: string, max: number): string {
  const chars = Array.from(text);
  if (chars.length <= max) return text;
  const head = chars.slice(0, max - 1).join("");
  const cut = Math.max(head.lastIndexOf("\n"), head.lastIndexOf(". "), head.lastIndexOf("! "), head.lastIndexOf("? "));
  const at = cut > max * 0.5 ? cut + 1 : Math.max(head.lastIndexOf(" "), Math.floor(max * 0.5));
  return head.slice(0, at).trimEnd() + "…";
}

const utf8 = new TextEncoder();
const bytes = (s: string) => utf8.encode(s).length;

/**
 * Split for the channel's limit. Messenger: one message. Instagram: chunks of
 * at most IG_MAX_BYTES UTF-8 bytes (Georgian letters are 3 bytes each, so a
 * 1000-character answer is ~3 chunks), cut at line, then word boundaries.
 */
export function splitForChannel(text: string, channel: Channel): string[] {
  if (channel !== "instagram" || bytes(text) <= IG_MAX_BYTES) return [text];
  const out: string[] = [];
  let rest = text;
  while (rest && bytes(rest) > IG_MAX_BYTES) {
    const chars = Array.from(rest);
    let n = 0;
    let b = 0;
    while (n < chars.length && b + bytes(chars[n]) <= IG_MAX_BYTES) { b += bytes(chars[n]); n++; }
    const head = chars.slice(0, n).join("");
    let cut = head.lastIndexOf("\n");
    if (cut < head.length * 0.4) cut = head.lastIndexOf(" ");
    if (cut < head.length * 0.4) cut = head.length;
    out.push(head.slice(0, cut).trim());
    rest = rest.slice(head.slice(0, cut).length).trim();
  }
  if (rest) out.push(rest);
  return out.filter((s) => s.length > 0);
}

// ── Graph API send body ────────────────────────────────────────────────────

/**
 * Messenger: `metadata` is a documented Send API field and comes back on the
 * echo. Instagram's send docs do not list it, so it is left out there (an
 * unknown field is a risk of a 400) and the bot relies on social_bot_replies.
 */
export function sendBody(channel: Channel, recipientId: string, text: string): Record<string, unknown> {
  const message: Record<string, unknown> = { text };
  if (channel === "messenger") message.metadata = BOT_METADATA;
  return { recipient: { id: recipientId }, messaging_type: "RESPONSE", message };
}

/**
 * QUICK REPLIES (add-only, owner 2026-12-04): a text with Messenger quick_replies
 * (quickReplies.ts). Same body as sendBody plus the quick_replies field.
 */
export function sendQuickRepliesBody(channel: Channel, recipientId: string, text: string, quickReplies: unknown[]): Record<string, unknown> {
  const body = sendBody(channel, recipientId, text);
  (body.message as Record<string, unknown>).quick_replies = quickReplies;
  return body;
}

/**
 * A sketch image by URL (Graph Send API attachment). Messenger: is_reusable
 * false and the metadata marker, both documented Send API fields. Instagram's
 * send docs show only {type: "image", payload: {url}} (png / jpeg, ≤ 8 MB), so
 * nothing else is added there.
 */
export function sendImageBody(channel: Channel, recipientId: string, url: string): Record<string, unknown> {
  const payload: Record<string, unknown> = { url };
  if (channel === "messenger") payload.is_reusable = false;
  const message: Record<string, unknown> = { attachment: { type: "image", payload } };
  if (channel === "messenger") message.metadata = BOT_METADATA;
  return { recipient: { id: recipientId }, messaging_type: "RESPONSE", message };
}

// ── one price line (owner 2026-11-01) ───────────────────────────────────────

const PRICE_LINE_RE = /(\d+)\s*₾\s*\.?\s*$/;
/** The customer asked which models / brands exist → the list is what they want. */
export const ASKS_FOR_MODELS_RE = /მოდელ|ბრენდ|სახეობ|რა გაქვთ|რომელი გაქვთ|ჩამომითვალ/i;

/**
 * The model kept pasting the whole model list. A run of 3+ consecutive price
 * lines („… — 35₾") becomes its FIRST line + „სხვა მოდელები X₾-დან" (X = the
 * cheapest of the rest); a „…ფასები…:" heading right above the run goes too.
 */
export function trimPriceList(text: string): string {
  const lines = text.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; ) {
    let j = i;
    while (j < lines.length && PRICE_LINE_RE.test(lines[j].trim())) j++;
    if (j - i >= 3) {
      const prev = out[out.length - 1];
      if (prev !== undefined && /ფას/.test(prev) && /:\s*$/.test(prev.trim())) out.pop();
      const rest = lines.slice(i + 1, j).map((l) => Number(PRICE_LINE_RE.exec(l.trim())?.[1] ?? NaN)).filter((n) => Number.isFinite(n));
      out.push(lines[i].trim());
      if (rest.length > 0) out.push(`სხვა მოდელები ${Math.min(...rest)}₾-დან.`);
      i = j;
    } else {
      out.push(lines[i]);
      i++;
    }
  }
  return out.join("\n");
}
