// DTF AGENT API (add-only, owner 2026-12-03).
//
// Called ONLY by the small program on the shop's printing PC ("maika DTF agent").
// It turns sheets that staff sent from admin → „DTF ბეჭდვა" (dtf_sheets.status =
// 'ready') into a PrintExp file, and drops files from a local folder into the
// DTF queue.
//
// AUTH: header `x-dtf-key: <key>`. The key is never stored — only its SHA-256 in
// public.dtf_agent_keys (revoked = false). verify_jwt = false in config.toml
// because the agent has no Supabase session. The service role stays here; the
// shop PC only holds this narrow key.
//
// ACTIONS (POST JSON {action, ...})
//   claim      → oldest 'ready' sheet, atomically set to 'processing'; returns
//                the sheet + 1-hour signed download URLs of its files.
//   done       {sheet_id, output_name}  → sheet 'done', its items 'printed'.
//   fail       {sheet_id, error}        → sheet 'error' (admin can put it back).
//   upload_url {filename}               → signed upload URLs in bucket "dtf"
//                                          (uploads/agent-…png + its _thumb.png).
//   register   {path, label, width_px, height_px, width_cm, height_cm, qty}
//                                       → new dtf_items row (source 'upload').
//   ping                                → {ok:true} (key check).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BUCKET = "dtf";
const SHEET_W = 28;
const SHEET_MAX = 100;

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : NaN);
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : "");

serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) return json(500, { error: "Not configured" });
  const key = (req.headers.get("x-dtf-key") ?? "").trim();
  if (key.length < 24) return json(401, { error: "Unauthorized" });

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const hash = await sha256Hex(key);
  const { data: k, error: kErr } = await admin
    .from("dtf_agent_keys").select("id").eq("key_sha256", hash).eq("revoked", false).maybeSingle();
  if (kErr) return json(500, { error: "Key check failed" });
  if (!k) return json(401, { error: "Unauthorized" });
  await admin.from("dtf_agent_keys").update({ last_used_at: new Date().toISOString() }).eq("id", k.id);

  let body: Record<string, unknown>;
  try { body = (await req.json()) ?? {}; } catch { return json(400, { error: "Bad JSON" }); }
  const action = str(body.action, 40);

  if (action === "ping") return json(200, { ok: true });

  if (action === "claim") {
    const { data: next, error } = await admin
      .from("dtf_sheets").select("id").eq("status", "ready")
      .order("sent_at", { ascending: true, nullsFirst: false }).limit(1).maybeSingle();
    if (error) return json(500, { error: "Read failed" });
    if (!next) return json(200, { sheet: null });
    // atomic: only one agent run can move it out of 'ready'
    const { data: sheet, error: upErr } = await admin
      .from("dtf_sheets").update({ status: "processing", error: null })
      .eq("id", next.id).eq("status", "ready").select("*").maybeSingle();
    if (upErr) return json(500, { error: "Claim failed" });
    if (!sheet) return json(200, { sheet: null });
    const layout = Array.isArray(sheet.layout) ? sheet.layout : [];
    const paths = [...new Set(layout.map((p: { file_path?: string }) => p.file_path).filter(Boolean))] as string[];
    const urls: Record<string, string> = {};
    if (paths.length) {
      const { data: signed, error: sErr } = await admin.storage.from(BUCKET).createSignedUrls(paths, 3600);
      if (sErr) {
        await admin.from("dtf_sheets").update({ status: "error", error: "signed URLs failed" }).eq("id", sheet.id);
        return json(500, { error: "Sign failed" });
      }
      for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
    }
    return json(200, { sheet, urls });
  }

  if (action === "done" || action === "fail") {
    const id = str(body.sheet_id, 64);
    if (!/^[0-9a-f-]{36}$/i.test(id)) return json(400, { error: "Bad sheet_id" });
    if (action === "done") {
      const { error } = await admin.from("dtf_sheets").update({
        status: "done", output_name: str(body.output_name, 200) || null, processed_at: new Date().toISOString(), error: null,
      }).eq("id", id).eq("status", "processing");
      if (error) return json(500, { error: "Update failed" });
      await admin.from("dtf_items").update({ status: "printed" }).eq("sheet_id", id);
    } else {
      const { error } = await admin.from("dtf_sheets").update({
        status: "error", error: str(body.error, 500) || "agent error", processed_at: new Date().toISOString(),
      }).eq("id", id);
      if (error) return json(500, { error: "Update failed" });
    }
    return json(200, { ok: true });
  }

  if (action === "upload_url") {
    const safe = str(body.filename, 120).replace(/\.[^.]+$/, "").replace(/[^\w.-]+/g, "_").slice(0, 60) || "file";
    const path = `uploads/agent-${Date.now()}-${safe}.png`;
    const thumb = path.replace(/\.png$/, "_thumb.png");
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(path);
    const { data: tData } = await admin.storage.from(BUCKET).createSignedUploadUrl(thumb);
    if (error || !data) return json(500, { error: "Upload URL failed" });
    return json(200, { path, signed_url: data.signedUrl, thumb_signed_url: tData?.signedUrl ?? null });
  }

  if (action === "register") {
    const path = str(body.path, 300);
    if (!/^uploads\/agent-[\w.-]+\.png$/.test(path)) return json(400, { error: "Bad path" });
    let w = num(body.width_cm), h = num(body.height_cm);
    if (!(w > 0) || !(h > 0)) return json(400, { error: "Bad size" });
    if (w > SHEET_W) { h *= SHEET_W / w; w = SHEET_W; }
    if (h > SHEET_MAX) { w *= SHEET_MAX / h; h = SHEET_MAX; }
    const qty = Math.max(1, Math.min(500, Math.round(num(body.qty)) || 1));
    const { error } = await admin.from("dtf_items").insert({
      source: "upload",
      label: str(body.label, 120) || null,
      file_path: path,
      width_px: Math.round(num(body.width_px)) || null,
      height_px: Math.round(num(body.height_px)) || null,
      width_cm: Math.round(w * 100) / 100,
      height_cm: Math.round(h * 100) / 100,
      qty,
      notes: "საბეჭდი კომპის საქაღალდიდან",
      created_by: null,
    });
    if (error) return json(500, { error: "Insert failed" });
    return json(200, { ok: true });
  }

  return json(400, { error: "Unknown action" });
});
