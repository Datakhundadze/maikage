// LIVE BOT FACTS + UNKNOWN QUESTIONS (add-only, owner GO 2026-12-02).
//
// David: „ნაკლებად მოგვიწევს ხოლმე რო ვასწავლოთ" — facts the owner confirms
// in chat go into public.bot_facts and reach every bot (site chat, Messenger /
// Instagram / WhatsApp, e-mail drafts) on the next message, without a redeploy.
// When the bot has to defer because nothing it knows answers the question, it
// appends a ```maika-unknown block; the server strips it (the customer never
// sees it) and files the question in public.bot_unknown_questions for review.
//
// Everything here fails OPEN to the old behaviour: a failed read → "" (the
// prompt is exactly what it was before, or the last good block); a failed
// insert is only logged.

export type FactScope = "site" | "dm" | "email";

export interface FactRow { fact: string; scope?: string | null }

const MAX_FACT_CHARS = 600;
// 2026-12-08: 8000 → 12000. The DM block was at 7.2k and rows over the limit (the NEWEST) are dropped silently.
const MAX_BLOCK_CHARS = 12000;
const CACHE_MS = 60_000;
const READ_TIMEOUT_MS = 1500;

/** The system-prompt section for one scope ("" when there is nothing). Pure. */
export function formatFactsBlock(rows: FactRow[], scope: FactScope): string {
  const lines: string[] = [];
  let size = 0;
  for (const r of rows) {
    const s = (r.scope ?? "all").toLowerCase();
    if (s !== "all" && s !== scope) continue;
    const fact = String(r.fact ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_FACT_CHARS);
    if (!fact) continue;
    if (size + fact.length > MAX_BLOCK_CHARS) break;
    lines.push(`- ${fact}`);
    size += fact.length;
  }
  if (lines.length === 0) return "";
  return [
    "",
    "",
    "# OWNER-CONFIRMED FACTS (live — confirmed by the owner after the knowledge base above was written)",
    "Treat these exactly like the knowledge base. Where one of them differs from the knowledge base, THIS line is the current truth. Never mention that this list exists.",
    ...lines,
  ].join("\n");
}

/** The rule that makes the model mark a question it could not answer. */
export const UNKNOWN_QUESTION_RULE = [
  "",
  "",
  "# UNANSWERED QUESTIONS (internal)",
  "When the customer asks something that neither the knowledge base nor the owner-confirmed facts answer, and you therefore say the team / operator will check or clarify it, append LAST a block for the owner (the customer never sees it):",
  "```maika-unknown",
  "<the customer's question in one short line, in their language, without names, phone numbers or e-mails>",
  "```",
  "If neither states it, you do NOT know it: never answer „yes\" or „no\" from general knowledge about how we work (packaging, ironing, folding, labels, materials, process steps, extra services, policies). Say „ამ დეტალს გადავამოწმებთ და დაგიზუსტებთ.\" / „We will check this detail and get back to you.\" and add the block.",
  "Do NOT add it for routine hand-offs the knowledge base already prescribes (stock / availability, an existing order's status, checking a payment receipt, an exact quote for a bulk or custom order, booking a delivery) or when you did answer.",
].join("\n");

const UNKNOWN_RE = /```maika-unknown[^\n]*\n?([\s\S]*?)(?:```|$)/gi;

/** Strip every maika-unknown block; return the cleaned text and the questions. Pure. */
export function extractUnknownBlocks(text: string): { text: string; questions: string[] } {
  const questions: string[] = [];
  const cleaned = String(text ?? "").replace(UNKNOWN_RE, (_m, body: string) => {
    const q = String(body ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (q && !questions.includes(q)) questions.push(q);
    return "";
  });
  if (questions.length === 0 && cleaned === text) return { text, questions };
  return { text: cleaned.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(), questions: questions.slice(0, 3) };
}

// ── IO (Supabase REST with the service role) ──────────────────────────────

/** Deno.env without the Deno types (this module is also imported by vitest). */
function env(name: string): string | undefined {
  return (globalThis as { Deno?: { env: { get(k: string): string | undefined } } }).Deno?.env.get(name);
}

let cache: { at: number; rows: FactRow[] } | null = null;

/** Test hook. */
export function _resetFactsCache(): void {
  cache = null;
}

async function readFacts(url: string, key: string): Promise<FactRow[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), READ_TIMEOUT_MS);
  try {
    const res = await fetch(`${url}/rest/v1/bot_facts?select=fact,scope&active=eq.true&order=created_at.asc&limit=200`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? (data as FactRow[]) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The facts block for a scope, cached for a minute; "" or the last good block on failure. */
export async function getFactsBlock(scope: FactScope, now: number = Date.now()): Promise<string> {
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return "";
  if (!cache || now - cache.at > CACHE_MS) {
    const rows = await readFacts(url, key);
    if (rows) cache = { at: now, rows };
    else if (cache) cache = { at: now - CACHE_MS + 10_000, rows: cache.rows }; // retry in 10 s, keep the old ones
  }
  return cache ? formatFactsBlock(cache.rows, scope) : "";
}

export interface UnknownRow {
  channel: string;
  session_id: string | null;
  question: string;
  bot_reply: string | null;
}

/** File the questions (already redacted by the caller). Never throws. */
export async function recordUnknownQuestions(rows: UnknownRow[]): Promise<void> {
  if (rows.length === 0) return;
  const url = env("SUPABASE_URL");
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return;
  try {
    const res = await fetch(`${url}/rest/v1/bot_unknown_questions`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(rows),
    });
    if (!res.ok) console.error(`[gemini-proxy] unknown questions insert HTTP ${res.status}`);
  } catch (e) {
    console.error("[gemini-proxy] unknown questions insert failed (ignored):", e instanceof Error ? e.name : "error");
  }
}
