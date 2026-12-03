// EMAIL BOT (add-only, owner 2026-12-01).
//
// Called every few minutes by an Apps Script that runs inside the owner's own
// Google account (maika@maika.ge). The script posts one new customer e-mail
// thread; this function asks gemini-proxy (action "email-reply-draft") for a
// reply and returns the text. The SCRIPT saves it as a Gmail DRAFT in the same
// thread — nothing here sends e-mail. The owner reads each draft and sends it.
//
// AUTH: no shared secret. The script sends ScriptApp.getIdentityToken(), a
// Google-signed OpenID token. We verify its signature against Google's public
// keys and require email === maika@maika.ge (verified). verify_jwt = false in
// config.toml because the caller has no Supabase JWT.
//
// Logged per message in public.email_bot_log (category, note, proposed
// invoice) — no e-mail bodies are stored.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "https://esm.sh/jose@5.9.6";
import { botRequestFrom, composeBody, ALLOWED_SENDER, newsletterRequestFrom } from "./emailBot.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const GOOGLE_JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const MAX_PER_HOUR = 60;

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function callerOk(authorization: string | null): Promise<boolean> {
  const m = /^Bearer\s+(.+)$/i.exec((authorization ?? "").trim());
  if (!m) return false;
  try {
    const { payload } = await jwtVerify(m[1], GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
    });
    return payload.email === ALLOWED_SENDER && payload.email_verified === true;
  } catch {
    return false;
  }
}

serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  if (!(await callerOk(req.headers.get("Authorization")))) return json(401, { error: "Unauthorized" });
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return json(500, { error: "Not configured" });

  let body: unknown;
  try { body = await req.json(); } catch { return json(400, { error: "Bad JSON" }); }
  // NEWSLETTER (add-only, 2026-12-03): the New Year mailing script (same Google
  // account, same identity check) asks for the unsubscribed addresses before every
  // batch, so an address from maika.ge/unsubscribe is skipped from the next batch on.
  if ((body as { action?: unknown } | null)?.action === "unsubscribed") {
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const { data, error } = await admin.from("email_unsubscribes").select("email").limit(10000);
    if (error) return json(500, { error: "Read failed" });
    return json(200, { emails: (data ?? []).map((r: { email: string }) => r.email) });
  }
  // NEWSLETTER queue (add-only, 2026-12-03): the recipient list lives in
  // public.newsletter_recipients, not in the script. "newsletter_next" hands out
  // the next pending addresses (unsubscribed ones are marked skipped first);
  // "newsletter_mark" records what the script sent.
  const nl = newsletterRequestFrom(body);
  if (nl) {
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    if (nl.kind === "mark") {
      for (const r of nl.results) {
        const { error } = await admin.from("newsletter_recipients")
          .update({ status: r.ok ? "sent" : "failed", sent_at: new Date().toISOString(), error: r.ok ? null : r.error })
          .eq("campaign", nl.campaign).eq("email", r.email).eq("status", "pending");
        if (error) return json(500, { error: "Mark failed" });
      }
      return json(200, { ok: true });
    }
    const { data: rows, error } = await admin.from("newsletter_recipients").select("email")
      .eq("campaign", nl.campaign).eq("status", "pending").order("email").limit(nl.limit);
    if (error) return json(500, { error: "Read failed" });
    const emails = (rows ?? []).map((r: { email: string }) => r.email);
    let skipped: string[] = [];
    if (emails.length) {
      const { data: un, error: uerr } = await admin.from("email_unsubscribes").select("email")
        .in("email", emails.map((e) => e.toLowerCase()));
      if (uerr) return json(500, { error: "Read failed" });
      const off = new Set((un ?? []).map((r: { email: string }) => r.email.toLowerCase()));
      skipped = emails.filter((e) => off.has(e.toLowerCase()));
      if (skipped.length) {
        await admin.from("newsletter_recipients").update({ status: "skipped", error: "unsubscribed" })
          .eq("campaign", nl.campaign).in("email", skipped);
      }
    }
    return json(200, { emails: emails.filter((e) => !skipped.includes(e)), skipped: skipped.length });
  }
  const bot = botRequestFrom(body);
  if (!bot) return json(400, { error: "Bad request" });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  // Already handled? (the script also remembers, this is the second guard)
  const { data: seen } = await admin.from("email_bot_log").select("id").eq("message_id", bot.messageId).maybeSingle();
  if (seen) return json(200, { skip: true, reason: "already_handled" });

  // Cost guard: at most MAX_PER_HOUR drafts per hour.
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await admin.from("email_bot_log").select("id", { count: "exact", head: true }).gte("created_at", hourAgo);
  if ((count ?? 0) >= MAX_PER_HOUR) return json(429, { error: "Hourly limit" });

  let draft: Record<string, unknown> | null = null;
  let signature = "";
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/gemini-proxy`, {
      method: "POST",
      headers: { Authorization: `Bearer ${SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "email-reply-draft", params: { messages: bot.messages, images: bot.images } }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.draft) {
      console.error(`[email-bot] gemini-proxy HTTP ${res.status}`);
      return json(502, { error: "Draft failed" });
    }
    draft = data.draft;
    signature = typeof data.signature === "string" ? data.signature : "";
  } catch (e) {
    console.error("[email-bot] gemini-proxy call failed:", e instanceof Error ? e.name : "error");
    return json(502, { error: "Draft failed" });
  }

  const reply = typeof draft?.reply === "string" ? draft.reply : "";
  const category = typeof draft?.category === "string" ? draft.category : "other_customer";
  const note = typeof draft?.note === "string" ? draft.note : "";
  const invoice = draft?.invoice ?? null;

  const { error: logErr } = await admin.from("email_bot_log").insert({
    thread_id: bot.threadId,
    message_id: bot.messageId,
    category,
    has_reply: reply.length > 0,
    note: note || null,
    invoice,
  });
  if (logErr) console.error("[email-bot] log insert failed:", logErr.code ?? "error");

  console.log(`[email-bot] ${category} reply=${reply.length > 0}`);
  if (!reply) return json(200, { skip: true, reason: category });
  return json(200, { skip: false, category, body: composeBody(reply, signature), note, invoice });
});
