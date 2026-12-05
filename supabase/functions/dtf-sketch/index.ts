// DTF sketch reader (2026-12-05).
//
// POST /functions/v1/dtf-sketch   body: { image: "data:image/jpeg;base64,…", mode?: "page" | "card" }
//
// Keti lays walk-in / Messenger orders out on one Corel page: garment mock-ups
// (front / back) with hand-typed notes — sizes × qty, colour, "only front",
// "A3 on the back"… This function asks a vision model to split such a page
// into order CARDS and read each card's data. The browser then crops the card
// images, computes print sizes from the shop's size table and saves dtf_jobs.
//
// Admin-only: verify_jwt = true + has_role(admin), like generate-descriptions.
// One ai_calls row per call (action "dtf-sketch") — a cost record only.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3-flash-preview";
const MAX_IMAGE_CHARS = 12_000_000;

const PROMPT = `შენ ხარ DTF საბეჭდი სახელოსნოს ასისტენტი. სურათი არის შეკვეთების ესკიზების გვერდი (Corel-იდან): მასზე დახატულია ტანსაცმელი (მაისური, ჰუდი, სვიტერი, ფორმა, კეპი...) წინიდან და/ან ზურგიდან, პრინტებით, და გვერდზე წერია ზომები, რაოდენობები და შენიშვნები.

დაყავი გვერდი ცალკეულ შეკვეთებად (ბარათებად). ერთი ბარათი = ერთი სახის ნივთი ერთი დიზაინით (მისი წინა და უკანა ხედი + მისი წარწერები). თუ ერთი და იგივე ნივთი რამდენჯერმე არის დახატული სხვადასხვა პრინტით — ეს ცალკე ბარათებია.

ყოველ ბარათზე დააბრუნე:
- box: ბარათის მთლიანი არე (ნახატები + მისი წარწერები) — [ymin, xmin, ymax, xmax], 0–1000 მასშტაბით მთელი სურათის მიმართ.
- product: "tshirt" | "hoodie" | "sweatshirt" | "longsleeve" | "polo" | "kit" | "cap" | "bag" | "other"  (ჰუდი = კაპიუშონით; sweatshirt = კაპიუშონის გარეშე გრძელსახელოიანი; kit = სპორტული ფორმა შორტით)
- color: ნივთის ფერი ქართულად (შავი, თეთრი, მუქი ლურჯი...)
- quality: მოდელი/ხარისხი/ბრენდი თუ წერია (მაგ. „ჰამერი", „oversize"), თორემ null
- sizes: [{"size":"S"|"M"|"L"|"XL"|"2XL"|"3XL"|"XS"|"kids"|..., "qty": რიცხვი}] — მხოლოდ რაც წერია. „2XL" და „XXL" ერთი და იგივეა → "2XL".
- total_qty: ჯამური რაოდენობა თუ წერია, თორემ sizes-ის ჯამი, თორემ null
- sides: ყოველ პრინტზე ცალკე ელემენტი:
  {"side":"front"|"back"|"sleeve"|"other",
   "placement":"full" (დიდი, მკერდის/ზურგის ცენტრში) | "chest" (პატარა ლოგო გულთან) | "neck" (პატარა კისერთან, ზურგზე ზემოთ) | "number" (ნომერი ფორმაზე) | "other",
   "print_box": [ymin,xmin,ymax,xmax] 0–1000 მთელი სურათის მიმართ — მხოლოდ თავად პრინტის არე,
   "width_fraction": პრინტის სიგანე / ტანსაცმლის ტანის სიგანე (მხრიდან მხრამდე, სახელოების გარეშე) ამ ნახატზე, 0–1,
   "note": მოკლე აღწერა (მაგ. „GET RICH ილუსტრაცია", „Bolt ლოგო") }
  თუ წარწერა ამბობს „მხოლოდ წინ" — ზურგის პრინტი არ ჩაწერო. „ა3/A3" → note-ში ჩაწერე "A3".
- client: კლიენტის სახელი/ტელეფონი/კომპანია თუ წერია, თორემ null
- notes: ყველა დანარჩენი წარწერა ამ ბარათზე, მოკლედ (მაგ. „ნომრები 13,14,15,16").

წარწერა ეკუთვნის იმ ნახატს, რომელთანაც ყველაზე ახლოსაა. არაფერი გამოიგონო.
დააბრუნე მხოლოდ JSON: {"cards":[...]} — markdown-ის გარეშე.`;

// Second pass (2026-12-05): ONE card, cropped from the page and enlarged, so
// small sketches (a 2 cm sweatshirt drawing) are read correctly — sizes, which
// side each print is on, and tight print boxes.
const CARD_PROMPT = `შენ ხარ DTF საბეჭდი სახელოსნოს ასისტენტი. სურათზე არის ᲔᲠᲗᲘ შეკვეთის ესკიზი (გადიდებული ამონაჭერი Corel-ის გვერდიდან): ტანსაცმელი წინიდან და/ან ზურგიდან, პრინტებით, და მისი წარწერები (ზომები, რაოდენობები, შენიშვნები). კიდეებზე შეიძლება ჩანდეს მეზობელი შეკვეთის ნაწილი — ის არ ჩათვალო.

ყურადღებით:
- „წინ" / „ზურგზე" წარწერები აჩვენებს, რომელი ნახატია წინა და რომელი უკანა მხარე. ყოველი ხედის ყოველი პრინტი ცალკე ჩაწერე (წინ პატარა ლოგო + ზურგზე დიდი წარწერა = 2 ელემენტი).
- პატარა ლოგო მკერდზე/გულთან = "chest", მაშინაც კი თუ ფერადია.
- რაოდენობები და ზომები ზუსტად ისე, როგორც წერია. თუ წერია, მაგ., „ორმხრივი M 6, S 3" და „ცალმხრივი 1 ცალი 2XL (მხოლოდ წინ)", ჩაწერე sizes = M 6, S 3, 2XL 1 და notes-ში — რომელია მხოლოდ წინ.
- print_box ზუსტად პრინტზე, არა მთელ მაისურზე.

დააბრუნე ერთი ობიექტი:
{"product": "tshirt"|"hoodie"|"sweatshirt"|"longsleeve"|"polo"|"kit"|"cap"|"bag"|"other",
 "color": ფერი ქართულად,
 "quality": მოდელი/ხარისხი თუ წერია, თორემ null,
 "sizes": [{"size":"S","qty":3}, ...]  („XXL" → "2XL"),
 "total_qty": რიცხვი ან null,
 "sides": [{"side":"front"|"back"|"sleeve"|"other",
            "placement":"full"|"chest"|"neck"|"number"|"other",
            "print_box":[ymin,xmin,ymax,xmax] 0–1000 ამ სურათის მიმართ,
            "width_fraction": პრინტის სიგანე / ტანის სიგანე (მხრიდან მხრამდე), 0–1,
            "note": მოკლე აღწერა,
            "sizes": მხოლოდ თუ ეს პრინტი ყველა ზომაზე არ იბეჭდება — რომელ ზომებზე და რამდენი (მაგ. ზურგი მხოლოდ ორმხრივებზე: [{"size":"M","qty":6},{"size":"S","qty":3}]), თორემ არ ჩაწერო}],
 "client": კლიენტი/ტელეფონი ან null,
 "notes": დანარჩენი წარწერები მოკლედ ან null}
„მხოლოდ წინ" → მისი ზურგი არ ჩაწერო. „ა3/A3" → note-ში "A3". არაფერი გამოიგონო.
დააბრუნე მხოლოდ JSON, markdown-ის გარეშე.`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error("AI-მ JSON ვერ დააბრუნა");
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const started = Date.now();
  const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
  const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
  const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !ANON_KEY || !LOVABLE_API_KEY) return json({ error: "server not configured" }, 500);

  const callerClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await callerClient.auth.getUser();
  if (!user) return json({ error: "Unauthenticated" }, 401);
  const { data: isAdmin } = await callerClient.rpc("has_role", { _user_id: user.id, _role: "admin" });
  if (!isAdmin) return json({ error: "Admin role required" }, 403);

  let image = "";
  let mode = "page";
  try {
    const body = await req.json();
    image = body?.image ?? "";
    if (body?.mode === "card") mode = "card";
  } catch { /* handled below */ }
  if (typeof image !== "string" || image.length > MAX_IMAGE_CHARS || !/^data:image\/(png|jpeg|webp);base64,/.test(image)) {
    return json({ error: "image (data URL, png/jpeg/webp) is required" }, 400);
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
  const log = (success: boolean, errorCode: string | null) =>
    admin.from("ai_calls").insert({
      action: mode === "card" ? "dtf-sketch-card" : "dtf-sketch", model: MODEL, user_id: user.id, session_id: null, is_guest: false,
      success, duration_ms: Date.now() - started, error_code: errorCode,
    }).then(({ error }) => { if (error) console.error("[dtf-sketch] ai_calls insert", error); });

  try {
    const res = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [{
          role: "user",
          content: [{ type: "text", text: mode === "card" ? CARD_PROMPT : PROMPT }, { type: "image_url", image_url: { url: image } }],
        }],
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      await log(false, `http_${res.status}`);
      const msg = res.status === 402 ? "AI კრედიტი ამოიწურა" : res.status === 429 ? "AI დაკავებულია, სცადე წუთში" : `AI შეცდომა ${res.status}`;
      console.error("[dtf-sketch] gateway", res.status, body.slice(0, 300));
      return json({ error: msg }, 502);
    }
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((p: { text?: string }) => p?.text ?? "").join("") : "";
    const parsed = parseJson(text) as { cards?: unknown };
    const cards = mode === "card"
      ? (parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (Array.isArray(parsed.cards) ? parsed.cards.slice(0, 1) : [parsed]) : [])
      : Array.isArray(parsed?.cards) ? parsed.cards : [];
    await log(true, null);
    return json({ cards, model: MODEL });
  } catch (e) {
    await log(false, "parse_or_network");
    console.error("[dtf-sketch]", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
