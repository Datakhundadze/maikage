// Meta (Messenger + Instagram DM) webhook — Deno entry point.
//
// Everything that can be tested lives in handler.ts (no Deno, no supabase-js).
// This file only: reads the two secrets from the environment, builds the
// service-role client, and supplies the store function.
//
// SECRETS — set in the Supabase project's function secrets, never in code:
//   META_APP_SECRET    the App Secret from the Meta App dashboard; signs every POST
//   META_VERIFY_TOKEN  a string you invent and paste into the dashboard's
//                      "Verify token" field; checked on the GET subscription call
//   META_PAGE_TOKEN    OPTIONAL. Long-lived Page access token (pages_messaging)
//                      for the social auto-reply bot (autoReply.ts). Without it
//                      the bot logs once and stays silent; the mirror is unaffected.
// Their values are never logged.
//
// SKETCH IMAGES (add-only, 2026-10-31). When the bot's reply carries a
// maika-generate / maika-mockup (text) block, the design is rendered on the
// product server-side and sent as an image (sketchFlow.ts). Libraries are
// npm packages pinned to exact versions: jpeg-js@0.4.4 (JPEG encode/decode,
// no dependencies) and opentype.js@1.3.4 (TTF outlines; its two caret deps,
// tiny-inflate and string.prototype.codepointat, have had no release since
// 2019 / 2018). PNG decoding is pngDecode.ts. Images go to the public
// "designs" bucket under social-sketches/. Run the SQL in
// migrations/20261031200000_social_bot_sketch_kind.sql BEFORE deploying.
// DM ORDERS (add-only, 2026-11-01, orderFlow.ts): sketches → social_order_drafts,
// a confirmed ```maika-order → orders + order_attribution rows (service role),
// print files → designs/social-orders/<hash>/. Run the SQL in
// migrations/20261101120000_social_order_drafts.sql BEFORE deploying; until
// then the draft read fails and the bot behaves exactly as before.
// PHOTO SKETCHES (add-only, 2026-10-31): a block with "photo": N places the
// customer's own photo N; it is read from the private social-uploads bucket
// with the service role (sketchDeps.downloadUpload) and never made public —
// only the rendered sketch goes to designs/social-sketches/<hash>/. No SQL.
// RECEIPTS (add-only, 2026-11-01, receiptFlow.ts): with an order waiting for
// the transfer, a new customer image is read by gemini-proxy read-receipt
// (trusted social call); a receipt is copied to social-uploads/receipts/
// <cart_id>/ (outside the 90-day purge, which deletes only attachment paths),
// recorded on the draft and noted on the orders rows. No SQL. REDEPLOY
// gemini-proxy too (the read-receipt action).
// PRINT FROM A GARMENT PHOTO (add-only, 2026-11-01): a photo block with
// "extract": true → gemini-proxy extract-print-gpt (trusted social call, as
// generate-design-gpt) recreates the print on magenta; sketchFlow keys it out
// and caches the transparent PNG in designs/social-sketches/cache/, which is
// also the order's print file. No SQL. REDEPLOY gemini-proxy too.
//
// AUTO-REPLY (add-only). After a NEW inbound customer row is stored, the bot
// run (autoReply.ts) is scheduled in the background like the photo copy. It
// reads public.social_bot_settings first; with enabled = false (the default)
// that single read is all it does, and nothing is ever sent.
//
// PHOTOS. After a NEW row is stored, its images are copied into the private
// "social-uploads" bucket in the background (EdgeRuntime.waitUntil), so the
// answer to Meta is never delayed by a download. At most every PURGE_EVERY_MS
// per isolate, photos older than RETENTION_DAYS are deleted the same way.
//
// DEPLOY. A GitHub merge does not deploy edge functions; deploy meta-webhook
// manually, then paste the callback URL into the Meta App dashboard:
//   https://<project-ref>.supabase.co/functions/v1/meta-webhook
// and subscribe the Page to the `messages` and `message_echoes` fields (and
// the Instagram account to `messages`). verify_jwt is false for this function
// in supabase/config.toml — Meta cannot send a Supabase JWT; the HMAC
// signature is the authentication.
//
// WHATSAPP (add-only, 2026-11-02, whatsapp.ts + whatsappSend.ts). Same Meta
// app, same callback URL, same META_APP_SECRET signature; body.object is
// "whatsapp_business_account". Secret WHATSAPP_TOKEN (system-user token with
// whatsapp_business_messaging): without it messages are still stored, but
// photos are not downloaded and nothing is sent. Run the SQL in
// migrations/20261102120000_social_whatsapp_channel.sql BEFORE subscribing
// the WhatsApp fields (the channel CHECK rejects 'whatsapp' until then). The
// bot answers ONLY conversation keys listed in social_bot_settings.allow_keys
// ("whatsapp:<phone_number_id>:<wa_id>"); an empty list answers nobody here.
//
// ON 500. handler.ts answers 500 only when the database write fails. Meta
// retries a non-2xx delivery with backoff for a while, which is the only
// replay we have for a transient outage. Meta can disable the subscription
// after prolonged failures; if that ever bites, make `store` swallow the error
// and return 200, at the cost of silently losing rows during the outage.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleMetaWebhook, type ContactsByMid, type SocialAttachment, type SocialMessageRow, type StoreResult } from "./handler.ts";
import {
  MAX_IMAGE_BYTES,
  SOCIAL_UPLOAD_BUCKET,
  mirrorRowImages,
  mirrorTargets,
  purgeExpired,
  type FetchedImage,
} from "./media.ts";
import type { SocialAdReferralRow } from "./referrals.ts";
import { redactPii } from "./redactPii.ts";
import { isBotCandidate, sendBody, sendImageBody, sendQuickRepliesBody, type BotSendRecord, type OutRow, type ThreadRow } from "./botReply.ts";
import type { QuickReply } from "./quickReplies.ts";
import { runAutoReply, scrubSecrets, type AutoReplyDeps, type SendResult } from "./autoReply.ts";
import { countSketchRows, type SketchDeps } from "./sketchFlow.ts";
import { loadSketchFont, sha256Hex } from "./sketchFont.ts";
import type { FontLike } from "./sketchRaster.ts";
import type { RgbaImage } from "./pngDecode.ts";
import type { OrderDeps } from "./orderFlow.ts";
import { OPEN_DRAFT_STATUSES, type DraftItem, type OrderDraft } from "./orderDraft.ts";
import { PRINT_BUCKET, type PrintDeps } from "./printFile.ts";
import type { ReceiptDeps } from "./receiptFlow.ts";
import { coerceReceiptFields, type ReceiptFields } from "./receiptCheck.ts";
import type { Channel } from "./handler.ts";
import { conversationKeyOf } from "./autoReply.ts";
import { BOT_LABEL_NAME, contactFromGraph, contactLookup, conversationLookupPath, labelIdFrom, nameFromConversations } from "./contactName.ts";
import { proxyChannelFor, waBotOutRow, type WaStoreExtras } from "./whatsapp.ts";
import {
  downloadWaMedia,
  postWhatsApp,
  scrubWaLog,
  strictAllowKeys,
  waImageBody,
  waMayMarkRead,
  waReadBody,
  waTextBody,
  withinReplyWindow,
} from "./whatsappSend.ts";
import jpeg from "npm:jpeg-js@0.4.4";
import opentype from "npm:opentype.js@1.3.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const META_APP_SECRET = Deno.env.get("META_APP_SECRET") ?? "";
const META_VERIFY_TOKEN = Deno.env.get("META_VERIFY_TOKEN") ?? "";
const META_PAGE_TOKEN = Deno.env.get("META_PAGE_TOKEN") ?? "";

if (!META_APP_SECRET || !META_VERIFY_TOKEN) {
  // Names only, never values. With an empty secret the handler refuses every
  // request, which is the safe failure.
  console.error("[meta-webhook] META_APP_SECRET and/or META_VERIFY_TOKEN not set — all deliveries will be refused");
}

/**
 * Insert with ON CONFLICT (meta_message_id) DO NOTHING semantics.
 *
 * PostgREST expresses that as an upsert with `ignoreDuplicates` on the unique
 * column (Prefer: resolution=ignore-duplicates). The whole batch goes in one
 * statement; if that statement fails for any reason, fall back to one row at
 * a time so a single bad row cannot take the rest of the batch with it, and
 * report an error only if a row still cannot be written.
 */
async function store(rows: SocialMessageRow[], contacts?: ContactsByMid): Promise<StoreResult> {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return { inserted: 0, error: "service role not configured" };
  const admin = makeAdmin();
  const table = () => admin.from("social_messages");

  const batch = await table()
    .upsert(rows, { onConflict: "meta_message_id", ignoreDuplicates: true })
    .select("meta_message_id");
  if (!batch.error) {
    afterStore(admin, rows, (batch.data ?? []).map((r: { meta_message_id: string }) => r.meta_message_id), contacts);
    return { inserted: batch.data?.length ?? 0, error: null };
  }

  console.warn(`[meta-webhook] batch insert failed (${batch.error.code ?? "?"}), retrying row by row: ${batch.error.message}`);
  let inserted = 0;
  const failures: string[] = [];
  const newIds: string[] = [];
  for (const row of rows) {
    const one = await table()
      .upsert(row, { onConflict: "meta_message_id", ignoreDuplicates: true })
      .select("meta_message_id");
    if (one.error) failures.push(`${row.meta_message_id}: ${one.error.message}`);
    else {
      inserted += one.data?.length ?? 0;
      for (const r of one.data ?? []) newIds.push((r as { meta_message_id: string }).meta_message_id);
    }
  }
  afterStore(admin, rows, newIds, contacts);
  if (failures.length > 0) {
    console.error(`[meta-webhook] ${failures.length} row(s) could not be stored: ${failures.join(" | ")}`);
    return { inserted, error: `${failures.length} row(s) failed` };
  }
  return { inserted, error: null };
}

// ── photos ─────────────────────────────────────────────────────────────────

function makeAdmin() {
  return createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}
type Admin = ReturnType<typeof makeAdmin>;

const log = (level: "info" | "warn" | "error", msg: string) =>
  console[level === "info" ? "log" : level](`[meta-webhook] ${msg}`);

/** Keep background work alive after the Response, without delaying it. */
function runInBackground(work: Promise<unknown>, label: string): void {
  const guarded = work.catch((e) => console.error(`[meta-webhook] ${label} failed (ignored):`, e));
  try {
    const rt = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
    if (rt && typeof rt.waitUntil === "function") rt.waitUntil(guarded);
  } catch {
    /* already running and guarded */
  }
}

async function fetchImage(url: string): Promise<FetchedImage | null> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("image/")) return null;
    const declared = Number(res.headers.get("content-length") ?? "0");
    if (declared > MAX_IMAGE_BYTES) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { bytes, contentType };
  } catch {
    return null;
  }
}

function deps(admin: Admin) {
  const bucket = () => admin.storage.from(SOCIAL_UPLOAD_BUCKET);
  const patchAttachments = async (mid: string, attachments: SocialAttachment[]) => {
    const { error } = await admin.from("social_messages").update({ attachments }).eq("meta_message_id", mid);
    if (error) log("warn", `attachments update failed for ${mid}: ${error.message}`);
    return !error;
  };
  return {
    fetchImage,
    upload: async (path: string, bytes: Uint8Array, contentType: string) => {
      const { error } = await bucket().upload(path, bytes, { contentType, upsert: false });
      if (!error) return "ok" as const;
      const msg = (error.message ?? "").toLowerCase();
      if (String((error as { statusCode?: unknown }).statusCode ?? "") === "409" || msg.includes("already exists") || msg.includes("duplicate")) {
        return "exists" as const;
      }
      log("warn", `upload ${path} failed: ${error.message}`);
      return "error" as const;
    },
    remove: async (paths: string[]) => {
      const { error } = await bucket().remove(paths);
      if (error) log("warn", `remove failed: ${error.message}`);
      return !error;
    },
    listExpired: async (cutoffIso: string, limit: number) => {
      const { data, error } = await admin
        .from("social_messages")
        .select("meta_message_id, attachments")
        .lt("sent_at", cutoffIso)
        .filter("attachments", "cs", JSON.stringify([{ stored: true }]))
        .limit(limit);
      if (error) {
        log("warn", `purge list failed: ${error.message}`);
        return [];
      }
      return data ?? [];
    },
    patchAttachments,
    log,
  };
}

const PURGE_EVERY_MS = 6 * 60 * 60 * 1000;
let lastPurgeAt = 0;

/** Copy the photos of rows inserted just now; now and then, delete old ones. */
function afterStore(admin: Admin, rows: SocialMessageRow[], newIds: string[], contacts?: ContactsByMid): void {
  const fresh = new Set(newIds);
  const withPhotos = rows.filter((r) => fresh.has(r.meta_message_id) && mirrorTargets(r.attachments).length > 0);
  const d = deps(admin);
  if (withPhotos.length > 0) {
    runInBackground(
      (async () => {
        let n = 0;
        for (const r of withPhotos) n += await mirrorRowImages(r, d);
        log("info", `photos stored: ${n}`);
      })(),
      "photo copy",
    );
  }
  const now = Date.now();
  if (now - lastPurgeAt > PURGE_EVERY_MS) {
    lastPurgeAt = now;
    runInBackground(purgeExpired(new Date(now), d), "photo purge");
  }
  // Auto-reply bot: only rows inserted just now (a Meta retry is a no-op),
  // inbound, not unsupported, with text or a photo. Background only.
  const candidates = rows.filter((r) => fresh.has(r.meta_message_id) && isBotCandidate(r));
  if (candidates.length > 0) {
    const ar = autoReplyDeps(admin);
    // Raw-text phone / email (orderContacts.ts) ride along in memory only.
    for (const r of candidates) runInBackground(runAutoReply(r, ar, { contacts: contacts?.get(r.meta_message_id) }), "auto-reply");
  }
}

// ── auto-reply bot ─────────────────────────────────────────────────────────

const GRAPH_SEND_URL = "https://graph.facebook.com/v21.0/me/messages";
const MAIKA_PAGE_ID = "159657880717306";

/**
 * META_PAGE_TOKEN may hold either a Page token or a USER / SYSTEM-USER token
 * (Business Settings → System users, never expires). The Send API needs a
 * Page token, so a user-type token is exchanged once per isolate via
 * GET me/accounts. A Page token makes me/accounts fail → used as-is.
 * Tokens travel only in the Authorization header and are never logged.
 */
let cachedPageToken: string | null = null;
async function pageToken(): Promise<string> {
  if (cachedPageToken) return cachedPageToken;
  try {
    const res = await fetch("https://graph.facebook.com/v21.0/me/accounts?fields=id,access_token&limit=100", {
      headers: { Authorization: `Bearer ${META_PAGE_TOKEN}` },
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => null) as { data?: { id?: unknown; access_token?: unknown }[] } | null;
    const page = Array.isArray(data?.data) ? data!.data!.find((p) => p?.id === MAIKA_PAGE_ID) : undefined;
    if (res.ok && page && typeof page.access_token === "string" && page.access_token) {
      cachedPageToken = page.access_token;
      console.log("[meta-webhook] page token resolved from a user-type token");
      return cachedPageToken;
    }
  } catch {
    /* fall through: use the secret as a Page token */
  }
  cachedPageToken = META_PAGE_TOKEN;
  return cachedPageToken;
}

/**
 * Graph Send API. Works for Messenger PSIDs and, with the same Page token,
 * for Instagram IGSIDs (Messenger Platform for Instagram: POST me/messages).
 * The token goes in the Authorization header, never the URL, so no error
 * message or log line can carry it.
 */
async function graphSend(channel: Channel, recipientId: string, text: string): Promise<SendResult> {
  return await postGraph(sendBody(channel, recipientId, text));
}

/** The Send API call itself, for a text (graphSend) or an image (graphSendImage) body. */
async function postGraph(body: Record<string, unknown>): Promise<SendResult> {
  try {
    const res = await fetch(GRAPH_SEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${await pageToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await res.json().catch(() => null) as
      | { message_id?: unknown; error?: { code?: unknown; error_subcode?: unknown; type?: unknown } }
      | null;
    if (!res.ok) {
      if (res.status === 401) cachedPageToken = null; // re-resolve next time
      const err = data?.error;
      const code = err ? `${String(err.code ?? "?")}/${String(err.error_subcode ?? "-")}/${String(err.type ?? "-")}` : "no_body";
      return { ok: false, status: res.status, code };
    }
    return { ok: true, messageId: typeof data?.message_id === "string" ? data.message_id : null };
  } catch (e) {
    return { ok: false, status: 0, code: e instanceof Error ? e.name : "fetch_error" };
  }
}

/** QUICK REPLIES (add-only, 2026-12-04): a text with quick_replies. */
async function graphSendQuickReplies(channel: Channel, recipientId: string, text: string, replies: QuickReply[]): Promise<SendResult> {
  return await postGraph(sendQuickRepliesBody(channel, recipientId, text, replies));
}

/** A sketch image by its public URL. */
async function graphSendImage(channel: Channel, recipientId: string, url: string): Promise<SendResult> {
  return await postGraph(sendImageBody(channel, recipientId, url));
}

/** gemini-proxy faq-chat, server to server, as the trusted social channel. */
async function askBot(
  channel: Channel,
  conversationKey: string,
  history: { role: "user" | "assistant"; content: string }[],
  schedule: string,
  opts?: { orders?: boolean; images?: string[]; adTitle?: string | null },
): Promise<string | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/gemini-proxy`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "faq-chat",
        // dm_orders: the DM order rules (socialChannel.ts) — only when the draft table is readable.
        // images: the customer's photos of this burst (data URLs), so the model sees them.
        params: { messages: history, lang: "ka", session_id: conversationKey, channel, schedule, ...(DM_INFO_ONLY ? { dm_info_only: true } : {}), ...(DM_INFO_ONLY && DM_SKETCHES ? { dm_sketches: true } : {}), ...(opts?.adTitle ? { dm_ad_title: opts.adTitle } : {}), ...(opts?.orders ? { dm_orders: true } : {}), ...(opts?.images && opts.images.length > 0 ? { images: opts.images } : {}) },
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const data = await res.json().catch(() => null) as { text?: unknown; code?: unknown } | null;
    if (!res.ok) {
      log("error", `auto-reply: gemini-proxy HTTP ${res.status} code=${String(data?.code ?? "-")}`);
      return null;
    }
    const text = typeof data?.text === "string" ? data.text : "";
    if (!text.trim()) {
      log("warn", "auto-reply: gemini-proxy returned empty text");
      return null;
    }
    return text;
  } catch (e) {
    log("error", `auto-reply: gemini-proxy call failed: ${scrubSecrets(e instanceof Error ? e.name : "error")}`);
    return null;
  }
}

/** INFO ONLY (add-only, owner 2026-11-20): the DM bot answers questions only. */
const DM_INFO_ONLY = true;
/**
 * SKETCH OFFER (add-only, owner 2026-11-25): inside INFO ONLY the bot may again
 * TRY a sketch (no orders), with SKETCH_CAVEAT. false → info only as before.
 */
const DM_SKETCHES = true;

/** ADS (add-only, owner 2026-11-25): the ad that opened this conversation, latest first. */
async function latestAdTitle(admin: Admin, key: string): Promise<string | null> {
  const { data, error } = await admin
    .from("social_ad_referrals")
    .select("ad_title")
    .eq("conversation_key", key)
    .not("ad_title", "is", null)
    .order("occurred_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  const t = (data as { ad_title?: unknown } | null)?.ad_title;
  return typeof t === "string" && t.trim() ? t.slice(0, 200) : null;
}

// CONTACT NAMES (add-only, 2026-11-26): after a sketch is saved, store the
// customer's Meta profile name for the admin "ბოტის ესკიზები" page — this
// conversation first, then up to 5 older sketch conversations still unnamed
// (backfill). Best-effort: any failure only skips the name. No name is logged.
async function rememberContactNames(admin: Admin, currentKey: string): Promise<void> {
  const { data: sketchKeys } = await admin
    .from("social_sketch_files")
    .select("conversation_key")
    .order("created_at", { ascending: false })
    .limit(200);
  const keys = [currentKey, ...((sketchKeys ?? []) as { conversation_key: string }[]).map((r) => r.conversation_key)]
    .filter((k, i, a) => a.indexOf(k) === i);
  // A row may exist only for the bot label (2026-11-27) — "known" = has a name.
  const { data: known } = await admin.from("social_contacts").select("conversation_key, name, username").in("conversation_key", keys);
  const have = new Set(((known ?? []) as { conversation_key: string; name: string | null; username: string | null }[])
    .filter((r) => r.name || r.username).map((r) => r.conversation_key));
  const todo = keys.filter((k) => !have.has(k) && contactLookup(k)).slice(0, 6);
  for (const key of todo) {
    const look = contactLookup(key)!;
    try {
      const res = await fetch(`https://graph.facebook.com/v21.0/${look.customerId}?fields=${look.fields}`, {
        headers: { Authorization: `Bearer ${await pageToken()}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        log("warn", `contact name lookup failed (${look.channel}, HTTP ${res.status})`);
        // FALLBACK NAME (add-only, 2026-11-27)
        const alt = await participantName(look).catch(() => null);
        if (alt) await saveContactName(admin, key, look.channel, alt);
        continue;
      }
      // FALLBACK NAME (add-only, 2026-11-27): the profile fields came back empty
      // for Messenger customers — ask the conversation participants instead.
      const name = contactFromGraph(look.channel, await res.json().catch(() => null))
        ?? await participantName(look).catch(() => null);
      if (!name) continue;
      const { error } = await admin.from("social_contacts").upsert({
        conversation_key: key,
        channel: look.channel,
        name: name.name,
        username: name.username,
        updated_at: new Date().toISOString(),
      });
      if (error) log("warn", `contact name save failed (${error.code ?? "?"})`);
    } catch {
      log("warn", `contact name lookup failed (${look.channel})`);
    }
  }
}

// FALLBACK NAME + BOT LABEL (add-only, owner 2026-11-27) ──────────────────
async function graphGet(path: string): Promise<{ ok: boolean; status: number; data: unknown }> {
  const res = await fetch(`https://graph.facebook.com/v21.0/${path}`, {
    headers: { Authorization: `Bearer ${await pageToken()}` },
    signal: AbortSignal.timeout(10_000),
  });
  return { ok: res.ok, status: res.status, data: await res.json().catch(() => null) };
}

async function participantName(look: NonNullable<ReturnType<typeof contactLookup>>) {
  const r = await graphGet(conversationLookupPath(MAIKA_PAGE_ID, look));
  if (!r.ok) {
    log("warn", `contact participants lookup failed (${look.channel}, HTTP ${r.status})`);
    return null;
  }
  return nameFromConversations(r.data, look.customerId);
}

async function saveContactName(admin: Admin, key: string, channel: string, name: { name: string | null; username: string | null }) {
  const { error } = await admin.from("social_contacts").upsert({
    conversation_key: key, channel, name: name.name, username: name.username, updated_at: new Date().toISOString(),
  });
  if (error) log("warn", `contact name save failed (${error.code ?? "?"})`);
}

// Every conversation the bot answers gets the Page inbox label BOT_LABEL_NAME
// (Business Suite shows and filters it), once per conversation:
// social_contacts.bot_labeled_at marks it done. Best-effort, never blocks a reply.
let botLabelId: string | null = null;
// One lookup / create at a time: the chunks of one reply label concurrently,
// and two parallel creates would make two labels of the same name.
let botLabelPending: Promise<string | null> | null = null;
function botLabel(): Promise<string | null> {
  if (botLabelId) return Promise.resolve(botLabelId);
  botLabelPending ??= findOrCreateBotLabel().finally(() => { botLabelPending = null; });
  return botLabelPending;
}
// 2026-12-01 (add-only): why the last label step failed, saved on the contact
// row (social_contacts.bot_label_error) — function logs are not readable to us.
let botLabelError: string | null = null;
const graphErr = (stage: string, status: number, data: unknown): string => {
  const e = (data as { error?: { message?: unknown; code?: unknown } } | null)?.error;
  return `${stage} HTTP ${status} ${String(e?.code ?? "")} ${String(e?.message ?? "").slice(0, 200)}`.trim();
};
async function findOrCreateBotLabel(): Promise<string | null> {
  const list = await graphGet(`${MAIKA_PAGE_ID}/custom_labels?fields=id,page_label_name&limit=200`);
  if (!list.ok) botLabelError = graphErr("list", list.status, list.data);
  botLabelId = list.ok ? labelIdFrom(list.data, BOT_LABEL_NAME) : null;
  if (botLabelId) return botLabelId;
  const create = async () => {
    const r = await fetch(`https://graph.facebook.com/v21.0/${MAIKA_PAGE_ID}/custom_labels`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await pageToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ page_label_name: BOT_LABEL_NAME }),
      signal: AbortSignal.timeout(10_000),
    });
    return { r, body: await r.json().catch(() => null) as { id?: unknown; error?: { code?: unknown } } | null };
  };
  let { r: res, body: made } = await create();
  // 2026-12-03 (add-only): the first real failure was „create HTTP 400 2 Service
  // temporarily unavailable" — Graph's transient codes 1/2 get one retry after 3 s.
  if (!res.ok && (made?.error?.code === 1 || made?.error?.code === 2)) {
    await new Promise((ok) => setTimeout(ok, 3000));
    ({ r: res, body: made } = await create());
  }
  if (!res.ok || typeof made?.id !== "string") {
    log("warn", `bot label create failed (HTTP ${res.status})`);
    botLabelError = graphErr("create", res.status, made);
    return null;
  }
  botLabelId = made.id;
  return botLabelId;
}

async function labelBotConversation(admin: Admin, key: string): Promise<void> {
  const look = contactLookup(key);
  if (!look) return;
  // 2026-11-30: the name no longer waits for the label (Instagram has no labels).
  await rememberContactNames(admin, key).catch(() => {});
  const { data: done } = await admin.from("social_contacts").select("bot_labeled_at").eq("conversation_key", key).maybeSingle();
  if ((done as { bot_labeled_at?: string | null } | null)?.bot_labeled_at) return;
  if (look.channel !== "messenger") return; // Instagram DMs have no Page labels
  const saveErr = async (msg: string | null) => {
    await admin.from("social_contacts").upsert({ conversation_key: key, channel: look.channel, bot_label_error: msg ?? "unknown" });
  };
  const labelId = await botLabel();
  if (!labelId) {
    await saveErr(botLabelError);
    return;
  }
  const res = await fetch(`https://graph.facebook.com/v21.0/${labelId}/label`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await pageToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ user: look.customerId }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    log("warn", `bot label assign failed (${look.channel}, HTTP ${res.status})`);
    await saveErr(graphErr("assign", res.status, await res.json().catch(() => null)));
    return;
  }
  const { error } = await admin.from("social_contacts").upsert({
    conversation_key: key, channel: look.channel, bot_labeled_at: new Date().toISOString(),
  });
  if (error) log("warn", `bot label mark failed (${error.code ?? "?"})`);
  else log("info", `bot label assigned (${look.channel})`);
}

function autoReplyDeps(admin: Admin): AutoReplyDeps {
  const warn = (what: string, error: { code?: string; message?: string } | null) => {
    if (error) log("warn", `auto-reply: ${what} failed (${error.code ?? "?"}): ${error.message ?? ""}`);
  };
  return {
    now: () => new Date(),
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
    tokenSet: META_PAGE_TOKEN.length > 0,
    // INTRO (add-only, owner 2026-11-14): the bot introduces itself first.
    introOnFirstReply: true,
    // OFF PERIOD (add-only, 2026-11-16): a daytime operator reply no longer mutes the night bot.
    offPeriodTakeover: true,
    // OPERATOR CLOSING (add-only, owner 2026-11-20): no continuing an operator's conversation after hours.
    operatorClosing: true,
    loadSettings: async () => {
      const { data, error } = await admin.from("social_bot_settings").select("enabled, schedule, allow_keys, quick_reply_keys").limit(1).maybeSingle();
      warn("settings read", error);
      return error || !data ? null : {
        enabled: data.enabled === true,
        schedule: String(data.schedule ?? ""),
        allowKeys: Array.isArray(data.allow_keys) ? (data.allow_keys as unknown[]).filter((k): k is string => typeof k === "string") : [],
        // QUICK REPLIES (add-only, 2026-12-04): test conversations.
        quickReplyKeys: Array.isArray(data.quick_reply_keys) ? (data.quick_reply_keys as unknown[]).filter((k): k is string => typeof k === "string") : [],
      };
    },
    isHandedOff: async (key) => {
      const { data, error } = await admin.from("social_bot_handoffs").select("conversation_key").eq("conversation_key", key).maybeSingle();
      warn("handoff read", error);
      // Fail closed: if we cannot tell, treat the conversation as handed off.
      return error ? true : !!data;
    },
    insertHandoff: async (key, reason) => {
      const { error } = await admin
        .from("social_bot_handoffs")
        .upsert({ conversation_key: key, reason }, { onConflict: "conversation_key", ignoreDuplicates: true });
      warn("handoff insert", error);
    },
    loadThread: async (key, limit) => {
      const { data, error } = await admin
        .from("social_messages")
        .select("meta_message_id, direction, text, attachments, unsupported, sent_at")
        .eq("conversation_key", key)
        .order("sent_at", { ascending: false })
        .limit(limit);
      warn("thread read", error);
      return ((data ?? []) as ThreadRow[]).reverse();
    },
    loadOutRows: async (key, sinceIso) => {
      const { data, error } = await admin
        .from("social_messages")
        .select("meta_message_id, text, sent_at, attachments")
        .eq("conversation_key", key)
        .eq("direction", "out")
        .gte("sent_at", sinceIso)
        .limit(200);
      warn("outbound read", error);
      // Fail closed: an unreadable history counts as "a human is here".
      if (error) return [{ meta_message_id: "?", text: null, sent_at: new Date().toISOString() }];
      return (data ?? []) as OutRow[];
    },
    loadBotSends: async (key, sinceIso) => {
      const { data, error } = await admin
        .from("social_bot_replies")
        .select("meta_message_id, text, kind, created_at")
        .eq("conversation_key", key)
        .gte("created_at", sinceIso)
        .limit(200);
      warn("bot sends read", error);
      return (data ?? []) as BotSendRecord[];
    },
    recordSend: async (key, kind, text) => {
      // Redacted exactly like the echo's social_messages.text, so isBotEcho
      // can match the two by text.
      const { data, error } = await admin
        .from("social_bot_replies")
        .insert({ conversation_key: key, kind, text: redactPii(text) })
        .select("id")
        .maybeSingle();
      warn("send record", error);
      // BOT LABEL (add-only, 2026-11-27): mark the chat in Business Suite.
      // 2026-11-30: a bare promise died with the request (no label, no log) —
      // keep it alive with waitUntil like the other background work.
      runInBackground(labelBotConversation(admin, key), "bot label");
      return (data as { id?: string } | null)?.id ?? null;
    },
    markSent: async (id, messageId) => {
      const { error } = await admin.from("social_bot_replies").update({ meta_message_id: messageId }).eq("id", id);
      warn("send record update", error);
    },
    // ADS (add-only, 2026-11-25): the opening ad goes along so the bot knows what they saw.
    askBot: async (channel, key, history, schedule, opts) =>
      askBot(channel, key, history, schedule, { ...(opts ?? {}), adTitle: await latestAdTitle(admin, key).catch(() => null) }),
    send: graphSend,
    log,
    // PRODUCT CARDS (add-only, owner 2026-12-02): maika-cards → card images (productCards.ts).
    cards: { sendImage: graphSendImage },
    // QUICK REPLIES (add-only, owner 2026-12-04): maika-choices → quick_replies (test chats).
    quickReplies: { sendText: graphSendQuickReplies },
    sketchCaveat: DM_INFO_ONLY && DM_SKETCHES,
    // SKETCH FILES (add-only, 2026-11-26): the admin inbox lists them with download buttons.
    sketchFiles: {
      save: async (rows) => {
        if (rows.length === 0) return;
        const { error } = await admin.from("social_sketch_files").insert(rows);
        if (error) log("warn", `sketch files insert failed (${error.code ?? "?"}): ${error.message ?? ""}`);
        // CONTACT NAMES (add-only, 2026-11-26): who the sketch went to, for the admin page.
        await rememberContactNames(admin, rows[0].conversation_key).catch(() => {});
      },
      // PHOTO STAYS A PHOTO (add-only, 2026-12-11): customer photos already
      // placed as they are in this conversation (kind 'photo', source_path set).
      plainPhotoPaths: async (key) => {
        const { data, error } = await admin.from("social_sketch_files")
          .select("source_path").eq("conversation_key", key).eq("kind", "photo").not("source_path", "is", null).limit(50);
        if (error) return [];
        return ((data ?? []) as { source_path: string | null }[]).map((r) => r.source_path).filter((p): p is string => !!p);
      },
    },
    // INFO ONLY (owner 2026-11-20): no DM sketches and no DM orders — the bot only
    // answers questions (gemini-proxy dm_info_only). Flip DM_INFO_ONLY to restore.
    ...(DM_INFO_ONLY ? (DM_SKETCHES ? { sketch: sketchDeps(admin) } : {}) : { sketch: sketchDeps(admin), order: orderDeps(admin) }),
    receipt: receiptDeps(admin),
  };
}

// ── bank-transfer receipts (add-only, 2026-11-01) ──────────────────────────
//
// Service role throughout (RLS bypassed), like the order writes above. The
// image never leaves our side except to gemini-proxy as a data URL; no
// amount, name, IBAN or path is logged.

/** gemini-proxy read-receipt as the trusted social call. */
async function readReceipt(channel: Channel, conversationKey: string, image: string): Promise<ReceiptFields | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/gemini-proxy`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "read-receipt", params: { image, channel, session_id: conversationKey } }),
      signal: AbortSignal.timeout(45_000),
    });
    const data = await res.json().catch((): null => null) as { receipt?: unknown; code?: unknown } | null;
    if (!res.ok) {
      log("error", `receipt: read-receipt HTTP ${res.status} code=${String(data?.code ?? "-")}`);
      return null;
    }
    return coerceReceiptFields(data?.receipt);
  } catch (e) {
    log("error", `receipt: read-receipt call failed: ${e instanceof Error ? e.name : "error"}`);
    return null;
  }
}

function receiptDeps(admin: Admin): ReceiptDeps {
  const uploads = () => admin.storage.from(SOCIAL_UPLOAD_BUCKET);
  return {
    readReceipt,
    downloadUpload: async (path: string): Promise<Uint8Array | null> => {
      try {
        const { data, error } = await uploads().download(path);
        if (error || !data) return null;
        const bytes = new Uint8Array(await data.arrayBuffer());
        return bytes.length > 0 && bytes.length <= MAX_IMAGE_BYTES ? bytes : null;
      } catch {
        return null;
      }
    },
    copyUpload: async (fromPath: string, toPath: string): Promise<boolean> => {
      const { error } = await uploads().copy(fromPath, toPath);
      if (!error) return true;
      const msg = (error.message ?? "").toLowerCase();
      // A re-run finds its own earlier copy.
      if (msg.includes("already exists") || msg.includes("duplicate")) return true;
      log("warn", `receipt: copy failed: ${error.message}`);
      return false;
    },
    orderTotal: async (cartId: string): Promise<{ total: number; createdAt: string | null } | null> => {
      const { data, error } = await admin.from("orders").select("total_price, created_at").eq("cart_id", cartId).limit(200);
      if (error) {
        log("warn", `receipt: orders read failed (${error.code ?? "?"})`);
        return null;
      }
      const rows = (data ?? []) as { total_price: number | string | null; created_at: string | null }[];
      if (rows.length === 0) return null;
      const total = rows.reduce((s: number, r: { total_price: number | string | null }) => s + Number(r.total_price ?? 0), 0);
      const times = rows.map((r: { created_at: string | null }) => r.created_at).filter((t): t is string => typeof t === "string").sort();
      return { total: Math.round(total * 100) / 100, createdAt: times[0] ?? null };
    },
    loadOrderComments: async (cartId: string): Promise<{ id: string; comment: string | null }[] | null> => {
      const { data, error } = await admin.from("orders").select("id, comment").eq("cart_id", cartId).limit(200);
      if (error) {
        log("warn", `receipt: orders comment read failed (${error.code ?? "?"})`);
        return null;
      }
      return (data ?? []) as { id: string; comment: string | null }[];
    },
    updateOrderComment: async (id: string, comment: string): Promise<boolean> => {
      // comment only — payment_status / status are the operator's.
      const { error } = await admin.from("orders").update({ comment }).eq("id", id);
      if (error) log("warn", `receipt: orders comment update failed (${error.code ?? "?"})`);
      return !error;
    },
  };
}

// ── DM orders (add-only, 2026-11-01) ───────────────────────────────────────
//
// public.social_order_drafts (migration 20261101120000_social_order_drafts.sql,
// RUN IT BEFORE DEPLOYING — without it loadDraft answers "error" and the bot
// behaves exactly as before: no draft, no order rules). orders and
// order_attribution are written with the service role (RLS bypassed), like
// the payment functions do. No customer field is ever logged.

const DRAFT_COLUMNS =
  "id, conversation_key, channel, status, items, lines, delivery_type, delivery_price, total, customer, receipt, cart_id, created_at, updated_at";

function toDraft(r: Record<string, unknown>): OrderDraft {
  return {
    ...(r as unknown as OrderDraft),
    items: Array.isArray(r.items) ? (r.items as DraftItem[]) : [],
    lines: Array.isArray(r.lines) ? (r.lines as OrderDraft["lines"]) : null,
    customer: r.customer && typeof r.customer === "object" ? (r.customer as OrderDraft["customer"]) : {},
    delivery_price: r.delivery_price === null || r.delivery_price === undefined ? null : Number(r.delivery_price),
    total: r.total === null || r.total === undefined ? null : Number(r.total),
  };
}

function orderDeps(admin: Admin): OrderDeps {
  const drafts = () => admin.from("social_order_drafts");
  const loadDraft = async (key: string): Promise<OrderDraft | null | "error"> => {
    const { data, error } = await drafts()
      .select(DRAFT_COLUMNS)
      .eq("conversation_key", key)
      .in("status", OPEN_DRAFT_STATUSES)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) {
      log("warn", `order draft read failed (${error.code ?? "?"}): ${error.message ?? ""}`);
      return "error";
    }
    return data ? toDraft(data as Record<string, unknown>) : null;
  };
  return {
    loadDraft,
    createDraft: async (row) => {
      const { data, error } = await drafts()
        .insert({ conversation_key: row.conversation_key, channel: row.channel, status: "collecting", items: row.items ?? [], customer: row.customer ?? {} })
        .select(DRAFT_COLUMNS)
        .maybeSingle();
      if (!error && data) return toDraft(data as Record<string, unknown>);
      // 23505 = the one-open-draft index: another run opened it a moment ago.
      if (error && error.code !== "23505") log("warn", `order draft insert failed (${error.code ?? "?"}): ${error.message ?? ""}`);
      const again = await loadDraft(row.conversation_key);
      return again === "error" ? null : again;
    },
    updateDraft: async (id, patch, guard) => {
      let q = drafts().update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
      if (guard?.status) q = q.eq("status", guard.status);
      if (guard?.cartIdNull) q = q.is("cart_id", null);
      const { data, error } = await q.select("id");
      if (error) {
        log("warn", `order draft update failed (${error.code ?? "?"}): ${error.message ?? ""}`);
        return false;
      }
      return Array.isArray(data) && data.length > 0;
    },
    insertOrders: async (rows) => {
      const { error } = await admin.from("orders").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
      if (error) log("error", `order insert failed (${error.code ?? "?"}): ${error.message ?? ""}`);
      return !error;
    },
    insertAttribution: async (rows) => {
      const { error } = await admin.from("order_attribution").upsert(rows, { onConflict: "order_id", ignoreDuplicates: true });
      if (error) log("warn", `order attribution insert failed (${error.code ?? "?"}): ${error.message ?? ""}`);
      return !error;
    },
    newId: () => crypto.randomUUID(),
    hashKey: (s: string) => sha256Hex(s),
    print: printDeps(admin),
  };
}

function printDeps(admin: Admin): PrintDeps {
  const sk = sketchDeps(admin);
  return {
    now: () => Date.now(),
    loadFont: sk.loadFont,
    decodeJpeg: sk.decodeJpeg,
    cacheGet: sk.cacheGet,
    downloadUpload: sk.downloadUpload,
    hashKey: (s: string) => sha256Hex(s),
    upload: async (path: string, bytes: Uint8Array, contentType: string): Promise<string | null> => {
      const bucket = admin.storage.from(PRINT_BUCKET);
      const { error } = await bucket.upload(path, bytes, { contentType, upsert: true });
      if (error) {
        log("warn", `order print upload failed: ${error.message}`);
        return null;
      }
      return bucket.getPublicUrl(path).data.publicUrl ?? null;
    },
  };
}

// ── sketch images ──────────────────────────────────────────────────────────

const SKETCH_BUCKET = "designs";
const MAX_SKETCH_INPUT_BYTES = 15 * 1024 * 1024;

async function fetchBytes(url: string, timeoutMs: number): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) {
      log("warn", `sketch: fetch ${new URL(url).host} HTTP ${res.status}`);
      return null;
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes.length > 0 && bytes.length <= MAX_SKETCH_INPUT_BYTES ? bytes : null;
  } catch (e) {
    log("warn", `sketch: fetch ${new URL(url).host} failed: ${e instanceof Error ? e.name : "error"}`);
    return null;
  }
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** gemini-proxy generate-design-gpt as the trusted social call; the PNG bytes. */
async function generateSketchDesign(
  channel: Channel,
  conversationKey: string,
  params: Record<string, unknown>,
  timeoutMs: number,
): Promise<Uint8Array | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/gemini-proxy`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "generate-design-gpt", params: { ...params, channel, session_id: conversationKey } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch(() => null) as { image?: unknown; code?: unknown } | null;
    if (!res.ok) {
      log("error", `sketch: generate-design-gpt HTTP ${res.status} code=${String(data?.code ?? "-")}`);
      return null;
    }
    const image = typeof data?.image === "string" ? data.image : "";
    const m = /^data:image\/[a-z+.-]+;base64,(.+)$/i.exec(image);
    if (m) return base64ToBytes(m[1]);
    if (/^https:\/\//i.test(image)) return await fetchBytes(image, 20_000);
    log("error", "sketch: generate-design-gpt returned no image");
    return null;
  } catch (e) {
    log("error", `sketch: generate-design-gpt call failed: ${e instanceof Error ? e.name : "error"}`);
    return null;
  }
}

/**
 * gemini-proxy extract-print-gpt as the trusted social call (add-only,
 * 2026-11-01): the garment photo (data URL) → the print alone on magenta,
 * PNG bytes. Neither the image nor its path is logged. printColor
 * (2026-11-02): a sketchParse.PRINT_COLORS name → params.printColor (the
 * proxy validates it again against its own fixed list).
 */
async function extractSketchPrint(
  channel: Channel,
  conversationKey: string,
  image: string,
  timeoutMs: number,
  printColor?: string,
  edit?: string,
): Promise<Uint8Array | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/gemini-proxy`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "extract-print-gpt", params: { image, channel, session_id: conversationKey, ...(printColor ? { printColor } : {}), ...(edit ? { edit } : {}) } }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const data = await res.json().catch((): null => null) as { image?: unknown; code?: unknown } | null;
    if (!res.ok) {
      log("error", `sketch: extract-print-gpt HTTP ${res.status} code=${String(data?.code ?? "-")}`);
      return null;
    }
    const out = typeof data?.image === "string" ? data.image : "";
    const m = /^data:image\/[a-z+.-]+;base64,(.+)$/i.exec(out);
    if (m) return base64ToBytes(m[1]);
    if (/^https:\/\//i.test(out)) return await fetchBytes(out, 20_000);
    log("error", "sketch: extract-print-gpt returned no image");
    return null;
  } catch (e) {
    log("error", `sketch: extract-print-gpt call failed: ${e instanceof Error ? e.name : "error"}`);
    return null;
  }
}

function sketchDeps(admin: Admin): SketchDeps {
  return {
    countSketches: async (key, sinceIso) => {
      const { data, error } = await admin
        .from("social_bot_replies")
        .select("text")
        .eq("conversation_key", key)
        .eq("kind", "sketch")
        .gte("created_at", sinceIso)
        .limit(200);
      if (error) {
        log("warn", `sketch: count read failed (${error.code ?? "?"}): ${error.message ?? ""}`);
        return null;
      }
      return countSketchRows((data ?? []) as { text: string | null }[]);
    },
    generateDesign: generateSketchDesign,
    extractPrint: extractSketchPrint,
    fetchImage: fetchBytes,
    loadFont: () =>
      loadSketchFont({
        fetchBytes: (url) => fetchBytes(url, 15_000),
        parse: (buf) => opentype.parse(buf) as unknown as FontLike,
        log,
      }),
    decodeJpeg: (bytes) => {
      // 24 MP = sketchFlow.PHOTO_MAX_PIXELS (customer photos; product photos are ~1 MP).
      const d = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 128, maxResolutionInMP: 24 });
      return { width: d.width, height: d.height, data: new Uint8ClampedArray(d.data.buffer, d.data.byteOffset, d.data.byteLength) };
    },
    encodeJpeg: (img: RgbaImage, quality) => {
      const out = jpeg.encode({ data: img.data, width: img.width, height: img.height }, quality);
      return new Uint8Array(out.data.buffer, out.data.byteOffset, out.data.byteLength);
    },
    upload: async (path, bytes) => {
      const bucket = admin.storage.from(SKETCH_BUCKET);
      const { error } = await bucket.upload(path, bytes, { contentType: "image/jpeg", upsert: false });
      if (error) {
        log("warn", `sketch: upload failed: ${error.message}`);
        return null;
      }
      return bucket.getPublicUrl(path).data.publicUrl ?? null;
    },
    hashKey: (key) => sha256Hex(key),
    sendImage: graphSendImage,
    // Generated designs by params hash (sketchFlow.designCacheKey), same bucket.
    cacheGet: async (k) => {
      const { data, error } = await admin.storage.from(SKETCH_BUCKET).download(`social-sketches/cache/${k}.png`);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    cachePut: async (k, png) => {
      const { error } = await admin.storage.from(SKETCH_BUCKET)
        .upload(`social-sketches/cache/${k}.png`, png, { contentType: "image/png", upsert: true });
      if (error) log("warn", `sketch: cache put failed: ${error.message}`);
    },
    // The customer's own photo, from the PRIVATE bucket with the service role —
    // never a public or signed URL. The path is not logged.
    downloadUpload: async (path: string): Promise<Uint8Array | null> => {
      try {
        const { data, error } = await admin.storage.from(SOCIAL_UPLOAD_BUCKET).download(path);
        if (error || !data) {
          log("warn", "sketch: customer photo download failed");
          return null;
        }
        const bytes = new Uint8Array(await data.arrayBuffer());
        return bytes.length > 0 && bytes.length <= MAX_SKETCH_INPUT_BYTES ? bytes : null;
      } catch (e) {
        log("warn", `sketch: customer photo download failed: ${e instanceof Error ? e.name : "error"}`);
        return null;
      }
    },
  };
}

// ── ad referrals ───────────────────────────────────────────────────────────
//
// Which ad / m.me / ig.me link opened a conversation → social_ad_referrals.
// ON CONFLICT (conversation_key, ad_id_key, occurred_at) DO NOTHING, so a Meta
// retry is a no-op (conversation_key and ad_id_key are generated columns).
// Best-effort: an error is logged and the delivery still gets its normal answer.
// Standalone referral events only arrive if the Page is also subscribed to
// `messaging_referrals` (Messenger; CTM ad + first message needs it too) and,
// for Instagram ig.me links, `messaging_referral`. Postback referrals need
// `messaging_postbacks`.
async function storeReferrals(rows: SocialAdReferralRow[]): Promise<void> {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    log("warn", "referrals not stored: service role not configured");
    return;
  }
  const { error } = await makeAdmin()
    .from("social_ad_referrals")
    .upsert(rows, { onConflict: "conversation_key,ad_id_key,occurred_at", ignoreDuplicates: true });
  if (error) log("warn", `referral insert failed (ignored, ${error.code ?? "?"}): ${error.message}`);
}

// ── WhatsApp Cloud API (add-only, 2026-11-02) ─────────────────────────────
//
// Everything below runs only for body.object "whatsapp_business_account"
// (handler.ts → whatsapp.ts → storeWhatsApp). The Messenger / Instagram
// functions above are reused unchanged; where they speak to Meta or to
// gemini-proxy, the WhatsApp deps put a WhatsApp sender in front of them.

const WHATSAPP_TOKEN = Deno.env.get("WHATSAPP_TOKEN") ?? "";

/** Log lines of the WhatsApp path: no full phone number, no full wamid. */
const waLog = (level: "info" | "warn" | "error", msg: string): void => log(level, scrubWaLog(msg));

let waTokenWarned = false;
/** WHATSAPP_TOKEN present? If not, say so ONCE per isolate (name only, never a value). */
function waTokenSet(what: string): boolean {
  if (WHATSAPP_TOKEN) return true;
  if (!waTokenWarned) {
    waTokenWarned = true;
    log("warn", `whatsapp: WHATSAPP_TOKEN not set — ${what} skipped (messages are still stored)`);
  }
  return false;
}

/**
 * The image fetch of the WhatsApp mirror. A Graph media endpoint (inbound
 * photo) → two-step download WITH the Bearer; anything else (the bot's own
 * sketch, a public designs URL) → the plain fetchImage, WITHOUT the token.
 */
async function waFetchImage(url: string): Promise<FetchedImage | null> {
  if (url.startsWith("https://graph.facebook.com/")) {
    if (!waTokenSet("media download")) return null;
    return await downloadWaMedia(fetch, url, WHATSAPP_TOKEN, MAX_IMAGE_BYTES);
  }
  return await fetchImage(url);
}

/** Same ON CONFLICT (meta_message_id) DO NOTHING upsert as store(), batch then row by row. */
async function waUpsert(admin: Admin, rows: SocialMessageRow[]): Promise<{ inserted: number; newIds: string[]; error: string | null }> {
  const table = () => admin.from("social_messages");
  const batch = await table().upsert(rows, { onConflict: "meta_message_id", ignoreDuplicates: true }).select("meta_message_id");
  if (!batch.error) {
    const ids = (batch.data ?? []).map((r: { meta_message_id: string }): string => r.meta_message_id);
    return { inserted: ids.length, newIds: ids, error: null };
  }
  waLog("warn", `whatsapp: batch insert failed (${batch.error.code ?? "?"}), retrying row by row: ${batch.error.message}`);
  let failed = 0;
  let lastError = "";
  const newIds: string[] = [];
  for (const row of rows) {
    const one = await table().upsert(row, { onConflict: "meta_message_id", ignoreDuplicates: true }).select("meta_message_id");
    if (one.error) {
      failed += 1;
      lastError = `${one.error.code ?? "?"}: ${one.error.message}`;
    } else {
      for (const r of one.data ?? []) newIds.push((r as { meta_message_id: string }).meta_message_id);
    }
  }
  if (failed > 0) {
    waLog("error", `whatsapp: ${failed} row(s) could not be stored (last: ${lastError})`);
    return { inserted: newIds.length, newIds, error: `${failed} row(s) failed` };
  }
  return { inserted: newIds.length, newIds, error: null };
}

/** HandlerDeps.whatsapp.store — inbound messages and the operator's phone-app echoes. */
async function storeWhatsApp(rows: SocialMessageRow[], extras: WaStoreExtras): Promise<StoreResult> {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return { inserted: 0, error: "service role not configured" };
  const admin = makeAdmin();
  const r = await waUpsert(admin, rows);
  afterStoreWhatsApp(admin, rows, r.newIds, extras);
  return { inserted: r.inserted, error: r.error };
}

/** Photos, purge, mark-read and the bot — for rows inserted just now. Background only. */
function afterStoreWhatsApp(admin: Admin, rows: SocialMessageRow[], newIds: string[], extras: WaStoreExtras): void {
  const fresh = new Set(newIds);
  const d = { ...deps(admin), fetchImage: waFetchImage, log: waLog };
  const withPhotos = rows.filter((r: SocialMessageRow): boolean => fresh.has(r.meta_message_id) && mirrorTargets(r.attachments).length > 0);
  if (withPhotos.length > 0) {
    runInBackground(
      (async (): Promise<void> => {
        let n = 0;
        for (const r of withPhotos) n += await mirrorRowImages(r, d);
        waLog("info", `whatsapp: photos stored: ${n}`);
      })(),
      "whatsapp photo copy",
    );
  }
  const now = Date.now();
  if (now - lastPurgeAt > PURGE_EVERY_MS) {
    lastPurgeAt = now;
    runInBackground(purgeExpired(new Date(now), d), "photo purge");
  }

  const inbound = rows.filter((r: SocialMessageRow): boolean => fresh.has(r.meta_message_id) && r.direction === "in");
  if (inbound.length === 0) return;
  if (!waTokenSet("mark-read and auto-reply")) return;

  // Blue ticks only where the bot is in charge (enabled + explicitly allow-listed):
  // marking every customer's message read would hide unread chats on the operator's phone.
  runInBackground(
    (async (): Promise<void> => {
      const settings = await autoReplyDeps(admin).loadSettings();
      for (const r of inbound) {
        if (!waMayMarkRead(settings, conversationKeyOf(r), new Date())) continue;
        const res = await postWhatsApp(fetch, r.page_id, WHATSAPP_TOKEN, waReadBody(r.meta_message_id), 10_000);
        if (!res.ok) waLog("warn", `whatsapp: mark-read failed status=${res.status} code=${res.code}`);
      }
    })(),
    "whatsapp mark-read",
  );

  // The bot: customer words or a photo (no placeholder types), inside the 24 h window.
  const nowDate = new Date(now);
  const candidates = inbound.filter((r: SocialMessageRow): boolean =>
    isBotCandidate(r) && extras.botEligible.has(r.meta_message_id) && withinReplyWindow(r.sent_at, nowDate)
  );
  for (const r of candidates) {
    runInBackground(runAutoReply(r, waAutoReplyDeps(admin, r.page_id), { contacts: extras.contacts.get(r.meta_message_id) }), "whatsapp auto-reply");
  }
}

/**
 * Send through the Cloud API and, on success, store the message as an out row.
 * Meta does NOT echo Cloud API sends back (smb_message_echoes carries only the
 * phone app's messages), so without this row the inbox would miss the bot's
 * answers and the next run would see no "our side" in the thread.
 */
async function waSendAndStore(
  admin: Admin,
  phoneNumberId: string,
  to: string,
  body: Record<string, unknown>,
  text: string | null,
  attachments: SocialAttachment[],
): Promise<SendResult> {
  if (!waTokenSet("send")) return { ok: false, status: 0, code: "no_token" };
  const res = await postWhatsApp(fetch, phoneNumberId, WHATSAPP_TOKEN, body);
  if (!res.ok) return res;
  const mid = res.messageId ?? `wa-out:${crypto.randomUUID()}`;
  const row = waBotOutRow(phoneNumberId, to, mid, text, attachments, new Date());
  const stored = await waUpsert(admin, [row]).catch((): null => null);
  if (!stored || stored.error) waLog("warn", "whatsapp: bot message sent but its row was not stored");
  else afterStoreWhatsApp(admin, [row], stored.newIds, { contacts: new Map(), botEligible: new Set<string>() });
  return res;
}

/**
 * The Messenger auto-reply deps with WhatsApp in front: Cloud API sends, a
 * strict allow-list, and gemini-proxy asked as a trusted DM channel
 * (proxyChannelFor — the proxy accepts only messenger / instagram, so it is
 * not touched). Drafts, handoffs, caps, sketches and orders are keyed by the
 * conversation key "whatsapp:<phone_number_id>:<wa_id>" exactly as for Messenger.
 */
function waAutoReplyDeps(admin: Admin, phoneNumberId: string): AutoReplyDeps {
  const base = autoReplyDeps(admin);
  const sendText = (_channel: Channel, to: string, text: string): Promise<SendResult> =>
    waSendAndStore(admin, phoneNumberId, to, waTextBody(to, text), text, []);
  const sendImage = (_channel: Channel, to: string, url: string): Promise<SendResult> =>
    waSendAndStore(admin, phoneNumberId, to, waImageBody(to, url), null, [{ type: "image", url }]);
  const sketch: SketchDeps | undefined = base.sketch
    ? {
      ...base.sketch,
      sendImage,
      generateDesign: (channel: Channel, key: string, params: Record<string, unknown>, timeoutMs: number): Promise<Uint8Array | null> =>
        generateSketchDesign(proxyChannelFor(channel), key, params, timeoutMs),
      extractPrint: (channel: Channel, key: string, image: string, timeoutMs: number, printColor?: string, edit?: string): Promise<Uint8Array | null> =>
        extractSketchPrint(proxyChannelFor(channel), key, image, timeoutMs, printColor, edit),
    }
    : undefined;
  const receipt: ReceiptDeps | undefined = base.receipt
    ? {
      ...base.receipt,
      readReceipt: (channel: Channel, key: string, image: string): Promise<ReceiptFields | null> => readReceipt(proxyChannelFor(channel), key, image),
    }
    : undefined;
  return {
    ...base,
    cards: { sendImage },
    tokenSet: WHATSAPP_TOKEN.length > 0,
    loadSettings: async (): Promise<{ enabled: boolean; schedule: string; allowKeys?: string[] } | null> => {
      const s = await base.loadSettings();
      return s ? { ...s, allowKeys: strictAllowKeys(s.allowKeys) } : null;
    },
    askBot: (
      channel: Channel,
      key: string,
      history: { role: "user" | "assistant"; content: string }[],
      schedule: string,
      opts?: { orders?: boolean; images?: string[] },
    ): Promise<string | null> => askBot(proxyChannelFor(channel), key, history, schedule, opts),
    send: sendText,
    log: waLog,
    sketch,
    receipt,
  };
}

serve((req) =>
  handleMetaWebhook(req, {
    appSecret: META_APP_SECRET,
    verifyToken: META_VERIFY_TOKEN,
    store,
    storeReferrals,
    whatsapp: { store: storeWhatsApp },
  })
);
