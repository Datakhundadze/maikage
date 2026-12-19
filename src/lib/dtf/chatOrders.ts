// DTF „ჩატის შეკვეთები" (2026-12-19).
// The operator answers customers in Messenger / Instagram itself. When an order
// is agreed she sends the saved reply „შეკვეთა მიღებულია" — that outgoing
// message (mirrored into social_messages by meta-webhook) is the mark. This
// module lists the marked conversations that have not been handled yet, with
// the sketches the bot made in them, so their files can go to the DTF queue.
// READ-ONLY on social_* tables; the only write is dtf_chat_orders (handled).

import { supabase } from "@/integrations/supabase/client";
import { SOCIAL_UPLOAD_BUCKET } from "@/lib/socialInbox";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

/** Stem of the operator's confirmation phrase („შეკვეთა მიღებულია" / „…მიღებული გვაქვს"). */
export const CHAT_ORDER_MARK = "შეკვეთა მიღებულ";
/** How far back confirmations are listed. */
export const CHAT_ORDER_DAYS = 10;
const SKETCH_PRINT_BUCKET = "designs";

export interface ChatOrderFile {
  id: string;
  kind: string;
  sketchUrl: string;
  /** print-ready PNG (bot-extracted) or the customer's own photo; null when neither is stored */
  fileUrl: string | null;
  isPrint: boolean;
  created_at: string;
}

export interface ChatOrder {
  /** the confirmation message */
  messageId: string;
  conversationKey: string;
  channel: string;
  name: string;
  confirmedAt: string;
  files: ChatOrderFile[];
}

export async function listChatOrders(): Promise<ChatOrder[]> {
  const since = new Date(Date.now() - CHAT_ORDER_DAYS * 86400_000).toISOString();
  const { data: msgs, error } = await db
    .from("social_messages")
    .select("meta_message_id, conversation_key, channel, sent_at")
    .eq("direction", "out")
    .ilike("text", `%${CHAT_ORDER_MARK}%`)
    .gte("sent_at", since)
    .order("sent_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  const all = (msgs ?? []) as { meta_message_id: string; conversation_key: string; channel: string; sent_at: string }[];
  if (!all.length) return [];

  const { data: done, error: dErr } = await db.from("dtf_chat_orders").select("meta_message_id").in("meta_message_id", all.map((m) => m.meta_message_id));
  if (dErr) throw dErr;
  const handled = new Set(((done ?? []) as { meta_message_id: string }[]).map((d) => d.meta_message_id));
  // one row per conversation: its latest unhandled confirmation
  const latest = new Map<string, (typeof all)[number]>();
  for (const m of all) if (!handled.has(m.meta_message_id) && !latest.has(m.conversation_key)) latest.set(m.conversation_key, m);
  const open = [...latest.values()];
  if (!open.length) return [];
  const keys = open.map((m) => m.conversation_key);

  const [contacts, sketches] = await Promise.all([
    db.from("social_contacts").select("conversation_key, name, username").in("conversation_key", keys),
    db.from("social_sketch_files").select("id, conversation_key, kind, sketch_url, print_path, source_path, created_at")
      .in("conversation_key", keys).gte("created_at", new Date(Date.now() - (CHAT_ORDER_DAYS + 20) * 86400_000).toISOString())
      .order("created_at", { ascending: false }).limit(400),
  ]);
  if (contacts.error) throw contacts.error;
  if (sketches.error) throw sketches.error;
  const nameOf = new Map<string, string>();
  for (const c of (contacts.data ?? []) as { conversation_key: string; name: string | null; username: string | null }[]) {
    nameOf.set(c.conversation_key, c.name || (c.username ? `@${c.username}` : ""));
  }
  type S = { id: string; conversation_key: string; kind: string; sketch_url: string; print_path: string | null; source_path: string | null; created_at: string };
  const rows = (sketches.data ?? []) as S[];
  const sources = rows.filter((r) => !r.print_path && r.source_path).map((r) => r.source_path as string);
  const signed: Record<string, string> = {};
  if (sources.length) {
    const { data: urls } = await supabase.storage.from(SOCIAL_UPLOAD_BUCKET).createSignedUrls(sources, 60 * 60);
    for (const u of urls ?? []) if (u.path && u.signedUrl) signed[u.path] = u.signedUrl;
  }
  const filesOf = new Map<string, ChatOrderFile[]>();
  for (const r of rows) {
    const list = filesOf.get(r.conversation_key) ?? [];
    if (list.length >= 6) continue;   // the latest six sketches of the conversation
    list.push({
      id: r.id, kind: r.kind, sketchUrl: r.sketch_url, created_at: r.created_at, isPrint: !!r.print_path,
      fileUrl: r.print_path
        ? supabase.storage.from(SKETCH_PRINT_BUCKET).getPublicUrl(r.print_path).data.publicUrl
        : r.source_path ? signed[r.source_path] ?? null : null,
    });
    filesOf.set(r.conversation_key, list);
  }
  return open.map((m) => ({
    messageId: m.meta_message_id,
    conversationKey: m.conversation_key,
    channel: m.channel,
    name: nameOf.get(m.conversation_key) || "კლიენტი (სახელი უცნობია)",
    confirmedAt: m.sent_at,
    files: filesOf.get(m.conversation_key) ?? [],
  }));
}

/** The confirmation is handled — it leaves the list. */
export async function closeChatOrder(o: Pick<ChatOrder, "messageId" | "conversationKey">, action: "done" | "dismissed"): Promise<void> {
  const { error } = await db.from("dtf_chat_orders").upsert({ meta_message_id: o.messageId, conversation_key: o.conversationKey, action }, { onConflict: "meta_message_id" });
  if (error) throw error;
}
