import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { RotateCw, Upload, LayoutGrid, Send, Trash2, RefreshCw, Undo2, ClipboardList, PanelsLeftRight } from "lucide-react";
import {
  subscribeDtfChanges,
  DEFAULT_GAP_MM,
  MIN_GOOD_DPI,
  SHEET_MAX_LENGTH_CM,
  SHEET_WIDTH_CM,
  itemDpi,
  listQueue,
  listSheets,
  packItems,
  returnSheetToQueue,
  rotatedSize,
  sendSheetsToPrint,
  signedUrls,
  thumbPath,
  updateItem,
  type DtfItem,
  type DtfRotation,
  type DtfSheet,
  type PackedSheet,
} from "@/lib/dtf/dtf";
import DtfAddImageDialog from "@/components/admin/DtfAddImageDialog";
import DtfSheetEditor from "@/components/admin/DtfSheetEditor";
import DtfPdfDialog from "@/components/admin/DtfPdfDialog";
import DtfJobsSection from "@/components/admin/DtfJobsSection";
import DtfSiteOrdersSection from "@/components/admin/DtfSiteOrdersSection";
import DtfChatOrdersSection from "@/components/admin/DtfChatOrdersSection";

/** „ჩატის შეკვეთები" block — paused 2026-12-19 (owner). */
const CHAT_ORDERS_ON: boolean = false;
import DtfWorkboard from "@/components/admin/DtfWorkboard";
import DtfPressList from "@/components/admin/DtfPressList";
import { sheetDay } from "@/lib/dtf/pressList";

// Admin „DTF" tab — the shop's "mini Corel" (2026-12-02).
// Queue of print files (site orders via the print package's „DTF რიგში" button,
// or PNG uploads) → edit size / rotation / quantity → auto layout on 28 cm
// sheets (≤ 1 m) → „ბეჭდვაზე გაგზავნა". The shop-PC agent renders "ready"
// sheets into the printer file.

const CHECKER = "repeating-conic-gradient(#8f96a0 0% 25%, #a7adb6 0% 50%) 50% / 12px 12px";

const STATUS_LABELS: Record<DtfSheet["status"], string> = {
  draft: "დრაფტი",
  ready: "რიგშია პრინტერთან",
  processing: "მზადდება",
  done: "მზადაა",
  error: "შეცდომა",
};

const SOURCE_LABELS: Record<DtfItem["source"], string> = { order: "საიტი", upload: "ატვირთული", social: "სოც. ქსელი" };

export default function AdminDtf() {
  const { toast } = useToast();
  const [items, setItems] = useState<DtfItem[]>([]);
  const [sheets, setSheets] = useState<DtfSheet[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [gapMm, setGapMm] = useState(DEFAULT_GAP_MM);
  const [autoRotate, setAutoRotate] = useState(true);
  const [preview, setPreview] = useState<{ sheets: PackedSheet[]; tooBig: DtfItem[] } | null>(null);
  const [blocking, setBlocking] = useState<Record<number, number>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const printsPdfRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File[]>([]);
  const [pendingTotal, setPendingTotal] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [pdfQueue, setPdfQueue] = useState<File[]>([]);
  const [incomingSketch, setIncomingSketch] = useState<File | null>(null);
  // „სამუშაო დაფა" (owner 2026-12-11)
  const [boardOpen, setBoardOpen] = useState(false);
  /** the preview came from the board's „ჩალაგება" → „უკან" reopens the board as it was */
  const [packedFromBoard, setPackedFromBoard] = useState(false);
  const [jobsKey, setJobsKey] = useState(0);
  // „პრესის სია" (2026-12-07): sheets shown to the press operator
  const [press, setPress] = useState<{ sheets: DtfSheet[]; title: string } | null>(null);
  const [pressDay, setPressDay] = useState<string>("");
  // day filter (owner 2026-12-16): work on one day's orders at a time. A site order counts by
  // its ORDER date, everything else (sketch, upload, chat photo) by the day it was added.
  const [day, setDay] = useState<string>("");
  const [orderDates, setOrderDates] = useState<Record<string, string>>({});
  const [siteDays, setSiteDays] = useState<Record<string, number>>({});

  // signed thumbnail URLs are reused for 45 min, so a live refresh does not
  // reload every picture on the page / board
  const urlCache = useRef<Record<string, { url: string; at: number }>>({});
  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true;
    if (!silent) setLoading(true);
    try {
      const [q, s] = await Promise.all([listQueue(), listSheets(80)]);
      setItems(q);
      setSheets(s);
      const oids = Array.from(new Set(q.map((i) => i.order_id).filter((v): v is string => !!v)));
      if (oids.length) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (supabase as any).from("orders").select("id,created_at").in("id", oids).then((r: { data: { id: string; created_at: string }[] | null }) => {
          if (r.data) setOrderDates((prev) => ({ ...prev, ...Object.fromEntries(r.data!.map((o) => [o.id, o.created_at])) }));
        });
      }
      // thumbnails first; items without one (older rows) fall back to the full file
      const now = Date.now();
      const fresh = (p: string) => { const c = urlCache.current[p]; return c && now - c.at < 45 * 60_000 ? c.url : undefined; };
      const need = Array.from(new Set(q.map((i) => i.file_path).filter((p) => !fresh(p))));
      if (need.length) {
        const thumbs = await signedUrls(need.map(thumbPath));
        const missing = need.filter((p) => !thumbs[thumbPath(p)]);
        const full = missing.length ? await signedUrls(missing) : {};
        for (const p of need) {
          const u = thumbs[thumbPath(p)] ?? full[p];
          if (u) urlCache.current[p] = { url: u, at: now };
        }
      }
      const map: Record<string, string> = {};
      for (const i of q) map[i.file_path] = fresh(i.file_path) as string;
      setUrls(map);
      setJobsKey((k) => k + 1);
    } catch (e) {
      if (!silent) toast({ title: "DTF რიგი ვერ ჩაიტვირთა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);
  // another computer (or the shop-PC agent) changed something → refresh quietly
  useEffect(() => subscribeDtfChanges(() => load({ silent: true })), [load]);

  // any edit invalidates the layout preview
  const patchLocal = (id: string, patch: Partial<DtfItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    setPreview(null);
  };

  async function save(id: string, patch: Partial<DtfItem>) {
    try {
      await updateItem(id, patch);
    } catch (e) {
      toast({ title: "ვერ შეინახა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
      load();
    }
  }

  function setWidth(it: DtfItem, w: number) {
    if (!(w > 0)) return;
    const k = it.height_cm / it.width_cm;
    let nw = Math.min(w, SHEET_WIDTH_CM), nh = nw * k;
    if (nh > SHEET_MAX_LENGTH_CM) { nh = SHEET_MAX_LENGTH_CM; nw = nh / k; }
    patchLocal(it.id, { width_cm: round1(nw), height_cm: round1(nh) });
  }
  function setHeight(it: DtfItem, h: number) {
    if (!(h > 0)) return;
    const k = it.width_cm / it.height_cm;
    let nh = Math.min(h, SHEET_MAX_LENGTH_CM), nw = nh * k;
    if (nw > SHEET_WIDTH_CM) { nw = SHEET_WIDTH_CM; nh = nw / k; }
    patchLocal(it.id, { width_cm: round1(nw), height_cm: round1(nh) });
  }

  // picked files go through the add dialog one by one (background, size, client)
  function onUpload(files: FileList | File[] | null) {
    if (!files?.length) return;
    const all = Array.from(files);
    const imgs = all.filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type));
    const pdfs = all.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (imgs.length + pdfs.length < all.length) toast({ title: "მხოლოდ PNG / JPG / WEBP სურათები ან PDF", variant: "destructive" });
    if (imgs.length) {
      setPending(imgs);
      setPendingTotal(imgs.length);
    }
    // A PDF is Keti's sketch (owner 2026-12-11: a sketch sent through
    // „ნახატები" put whole cards on the board) — the sketch reader cuts the
    // prints out and reads sizes / quantities. A PDF of ready prints only goes
    // through the small „PDF მზა პრინტებით" button.
    if (pdfs.length) {
      setIncomingSketch(pdfs[0]);
      if (pdfs.length > 1) toast({ title: "ესკიზი ერთ ჯერზე ერთი", description: `ახლა იხსნება „${pdfs[0].name}". დანარჩენი ცალ-ცალკე ატვირთე.` });
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  /** „უკან" after „ჩალაგება": drop the layout (nothing was saved) and go back to where it was. */
  function undoLayout() {
    setPreview(null);
    setBlocking({});
    if (packedFromBoard) setBoardOpen(true);
  }

  function layout() {
    if (!shown.length) return;
    setBlocking({});
    setPackedFromBoard(false);
    setPreview(packItems(shown, { gapMm, autoRotate }));
  }

  async function send() {
    if (!preview?.sheets.length) return;
    setBusy("იგზავნება…");
    try {
      const ids = await sendSheetsToPrint(preview.sheets.filter((sh) => sh.placements.length > 0), gapMm);
      toast({ title: `${ids.length} ფურცელი გაიგზავნა პრინტერთან ✓` });
      setPreview(null);
      load();
    } catch (e) {
      toast({ title: "ვერ გაიგზავნა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  async function backToQueue(id: string) {
    try {
      await returnSheetToQueue(id);
      toast({ title: "ფურცლის ფაილები რიგში დაბრუნდა" });
      load();
    } catch (e) {
      toast({ title: "ვერ დაბრუნდა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
  }

  // Day buttons are for SITE orders only (owner 2026-12-17): a file uploaded by
  // hand / from a sketch PDF has no day — it lives under „ატვირთული" (UPLOADED).
  const UPLOADED = "up";
  const dayOf = useCallback((it: DtfItem) => {
    if (!it.order_id) return UPLOADED;
    const d = new Date(orderDates[it.order_id] || it.created_at);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, [orderDates]);
  const allItems = items;
  const dayCounts = useMemo(() => {
    const m: Record<string, number> = { ...siteDays };
    for (const it of allItems) { const k = dayOf(it); if (k !== UPLOADED) m[k] = (m[k] ?? 0) + 1; }
    return m;
  }, [allItems, siteDays, dayOf]);
  const uploadedCount = useMemo(() => allItems.filter((it) => !it.order_id).length, [allItems]);
  const dayList = useMemo(() => Object.keys(dayCounts).sort().reverse(), [dayCounts]);
  const activeDay = day && (day === UPLOADED ? uploadedCount > 0 : dayCounts[day]) ? day : "";
  const shown = useMemo(() => (activeDay ? allItems.filter((it) => dayOf(it) === activeDay) : allItems), [allItems, activeDay, dayOf]);
  const totalCopies = useMemo(() => shown.reduce((s, i) => s + i.qty, 0), [shown]);
  const filmCm = preview?.sheets.reduce((s, sh) => s + sh.length_cm, 0) ?? 0;
  const itemsById = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items]);
  const blocked = preview ? preview.sheets.some((_, si) => (blocking[si] ?? 0) > 0) : false;

  return (
    <div
      className={`space-y-6 relative ${dragOver ? "ring-2 ring-primary ring-offset-4 rounded-lg" : ""}`}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setDragOver(false);
        onUpload(e.dataTransfer.files);
      }}
    >
      {dragOver && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-primary/10 text-lg font-semibold">
          ჩააგდე აქ — დაემატება DTF რიგში
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-semibold mr-auto">DTF — ფურცლის მომზადება</h2>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" multiple className="hidden" onChange={(e) => onUpload(e.target.files)} />
        <Button size="default" className="gap-1.5" disabled={!!busy} onClick={() => fileRef.current?.click()}>
          <Upload className="h-4 w-4" /> ატვირთვა — სურათი ან ქეთის ესკიზი (PDF)
        </Button>
        <input ref={printsPdfRef} type="file" accept="application/pdf,.pdf" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) setPdfQueue((q) => [...q, f]); e.target.value = ""; }} />
        <Button variant="ghost" size="sm" className="text-xs" disabled={!!busy} onClick={() => printsPdfRef.current?.click()}
          title="PDF, რომელშიც მხოლოდ მზა დასაბეჭდი სურათებია (მაისურის ნახატის გარეშე) — თითოეული ცალკე ჩავა რიგში">
          PDF მზა პრინტებით
        </Button>
        <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => load()} disabled={loading}>
          <RefreshCw className="h-4 w-4" /> განახლება
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        საიტის შეკვეთები, რომლებზეც „მივიღე" დააჭირეს, ქვემოთ ჩანს — „ყველას დამატება რიგში". Messenger / Instagram / WhatsApp-ის ფოტო — „შეტყობინებების" ჩატიდან, ღილაკით „DTF". დანარჩენი ყველაფერი (ფლეშკა, ტელეფონი, ქეთის ესკიზის PDF) — ერთი ღილაკი „ატვირთვა" ან ფაილის ჩაგდება ამ გვერდზე. PDF ესკიზად იკითხება: პრინტები მაისურებიდან ამოიჭრება, ზომები და რაოდენობა ბარათიდან.
      </p>

      {/* accepted site orders not yet in the queue (2026-12-11) */}
      {(dayList.length > 1 || (dayList.length > 0 && uploadedCount > 0)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm text-muted-foreground mr-1">დღე:</span>
          <Button size="sm" variant={activeDay ? "outline" : "default"} className="h-7 text-xs" onClick={() => { setDay(""); setPreview(null); }}>
            ყველა
          </Button>
          {dayList.map((d) => (
            <Button key={d} size="sm" variant={activeDay === d ? "default" : "outline"} className="h-7 text-xs" onClick={() => { setDay(d); setPreview(null); }}>
              {d.slice(8, 10)}.{d.slice(5, 7)} · {dayCounts[d]}
            </Button>
          ))}
          {uploadedCount > 0 && (
            <Button size="sm" variant={activeDay === UPLOADED ? "default" : "outline"} className="h-7 text-xs" onClick={() => { setDay(UPLOADED); setPreview(null); }}>
              ატვირთული · {uploadedCount}
            </Button>
          )}
          {activeDay && (
            <span className="text-xs text-muted-foreground ml-1">
              {activeDay === UPLOADED ? "ჩანს და ლაგდება მხოლოდ ხელით ატვირთული ფაილები" : "ჩანს და ლაგდება მხოლოდ ამ დღის საიტის შეკვეთები"}
            </span>
          )}
        </div>
      )}

      <DtfSiteOrdersSection reloadKey={jobsKey} onQueueChanged={load} day={activeDay} onDays={setSiteDays} />

      {/* Messenger / Instagram orders the operator confirmed with „შეკვეთა მიღებულია" */}
      {/* PAUSED by the owner 2026-12-19: not shown until the flow (how size / details /
          the processed file reach us) is decided. Flip CHAT_ORDERS_ON to bring it back. */}
      {CHAT_ORDERS_ON && (!activeDay || activeDay === UPLOADED) && <DtfChatOrdersSection reloadKey={jobsKey} onQueueChanged={load} />}

      {/* sketch cards (Keti's PDF) — hidden (not unmounted) while a site day is picked */}
      <div className={activeDay && activeDay !== UPLOADED ? "hidden" : undefined}>
      <DtfJobsSection
        reloadKey={jobsKey}
        onQueueChanged={load}
        incomingSketch={incomingSketch}
        onIncomingConsumed={() => setIncomingSketch(null)}
      />
      </div>

      {/* queue */}
      <div className="rounded-lg border border-border">
        <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-muted/30">
          <span className="text-sm font-medium">
            რიგი — {shown.length} ფაილი, {totalCopies} ცალი{activeDay ? ` (სულ რიგში ${items.length})` : ""}
          </span>
        </div>
        {loading ? (
          <p className="p-4 text-sm text-muted-foreground">იტვირთება…</p>
        ) : shown.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">{activeDay ? "ამ დღის ფაილი რიგში არ არის." : "რიგი ცარიელია."}</p>
        ) : (
          <div className="divide-y divide-border">
            {shown.map((it) => {
              const dpi = itemDpi(it);
              const box = rotatedSize(it);
              return (
                <div key={it.id} className="flex flex-wrap items-center gap-3 p-2">
                  <div className="w-16 h-16 rounded flex items-center justify-center overflow-hidden shrink-0" style={{ background: CHECKER }}>
                    {urls[it.file_path] && (
                      <img src={urls[it.file_path]} alt="" className="max-w-full max-h-full object-contain" style={{ transform: `rotate(${it.rotation}deg)` }} />
                    )}
                  </div>
                  <div className="min-w-[180px] flex-1">
                    <p className="text-sm font-medium leading-tight">{it.label || "—"}</p>
                    <div className="flex gap-1 mt-1 flex-wrap">
                      <Badge variant="secondary" className="text-[10px]">{SOURCE_LABELS[it.source]}{it.side ? ` · ${it.side === "front" ? "წინა" : "უკანა"}` : ""}</Badge>
                      {dpi != null && dpi < MIN_GOOD_DPI && (
                        <Badge variant="destructive" className="text-[10px]">{dpi} DPI — შეიძლება გაბუნდოვანდეს</Badge>
                      )}
                    </div>
                    {it.notes && <p className="text-[11px] text-muted-foreground mt-1">{it.notes}</p>}
                  </div>
                  <label className="text-xs flex items-center gap-1">
                    სიგანე
                    <Input type="number" step="0.5" min="1" max={SHEET_WIDTH_CM} className="h-8 w-20" value={it.width_cm}
                      onChange={(e) => setWidth(it, Number(e.target.value))}
                      onBlur={() => save(it.id, { width_cm: it.width_cm, height_cm: it.height_cm })} />
                  </label>
                  <label className="text-xs flex items-center gap-1">
                    სიმაღლე
                    <Input type="number" step="0.5" min="1" max={SHEET_MAX_LENGTH_CM} className="h-8 w-20" value={it.height_cm}
                      onChange={(e) => setHeight(it, Number(e.target.value))}
                      onBlur={() => save(it.id, { width_cm: it.width_cm, height_cm: it.height_cm })} />
                  </label>
                  <span className="text-xs text-muted-foreground">სმ</span>
                  <Button size="sm" variant="outline" className="h-8 gap-1" title="90° მობრუნება"
                    onClick={() => {
                      const r = ((it.rotation + 90) % 360) as DtfRotation;
                      patchLocal(it.id, { rotation: r });
                      save(it.id, { rotation: r });
                    }}>
                    <RotateCw className="h-3.5 w-3.5" /> {it.rotation}°
                  </Button>
                  <label className="text-xs flex items-center gap-1">
                    ცალი
                    <Input type="number" min="1" max="500" className="h-8 w-16" value={it.qty}
                      onChange={(e) => patchLocal(it.id, { qty: Math.max(1, Math.min(500, Math.round(Number(e.target.value) || 1))) })}
                      onBlur={() => save(it.id, { qty: it.qty })} />
                  </label>
                  <span className="text-[11px] text-muted-foreground w-24">ფურცელზე {box.w}×{box.h}</span>
                  <Button size="icon" variant="ghost" className="h-8 w-8" title="რიგიდან ამოღება"
                    onClick={async () => {
                      setItems((prev) => prev.filter((x) => x.id !== it.id));
                      setPreview(null);
                      await save(it.id, { status: "archived" });
                    }}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* layout */}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={() => setBoardOpen(true)} disabled={!shown.length || !!busy} className="gap-1.5">
          <PanelsLeftRight className="h-4 w-4" /> სამუშაო დაფა
        </Button>
        <Button onClick={layout} disabled={!shown.length || !!busy} className="gap-1.5">
          <LayoutGrid className="h-4 w-4" /> ჩალაგება ({SHEET_WIDTH_CM} სმ × {SHEET_MAX_LENGTH_CM / 100} მ)
        </Button>
        <label className="text-xs flex items-center gap-1">
          დაშორება
          <Input type="number" min="0" max="30" step="1" className="h-8 w-16" value={gapMm}
            onChange={(e) => { setGapMm(Math.max(0, Math.min(30, Number(e.target.value) || 0))); setPreview(null); }} />
          მმ
        </label>
        <label className="text-xs flex items-center gap-2">
          <Switch checked={autoRotate} onCheckedChange={(v) => { setAutoRotate(v); setPreview(null); }} />
          ავტომატური მობრუნება (ფირის ეკონომია)
        </label>
        {preview && (
          <Button variant="outline" onClick={undoLayout} disabled={!!busy} className="gap-1.5 ml-auto"
            title="ჩალაგების გაუქმება — ყველაფერი ბრუნდება ჩალაგებამდე მდგომარეობაში">
            <Undo2 className="h-4 w-4" /> უკან{packedFromBoard ? " — სამუშაო დაფაზე" : ""}
          </Button>
        )}
        {preview && preview.sheets.length > 0 && (
          <Button onClick={send} disabled={!!busy || blocked} variant="default" className="gap-1.5"
            title={blocked ? "ჯერ გაასწორე წითლად მონიშნული (ეხება სხვას / ფურცლიდან გადის)" : undefined}>
            <Send className="h-4 w-4" /> {busy ?? `ბეჭდვაზე გაგზავნა (${preview.sheets.length} ფურცელი, ${Math.round(filmCm)} სმ ფირი)`}
          </Button>
        )}
      </div>

      {preview && (
        <div className="space-y-2">
          {preview.tooBig.length > 0 && (
            <p className="text-sm text-destructive">ვერ ჩაეტია (ზომა შეამცირე): {preview.tooBig.map((i) => i.label || i.id.slice(0, 6)).join(", ")}</p>
          )}
          <div className="flex flex-wrap gap-6 items-start">
            {preview.sheets.map((s, si) => (
              <DtfSheetEditor
                key={si}
                index={si}
                sheet={s}
                urls={urls}
                items={itemsById}
                gapMm={gapMm}
                onChange={(next) => setPreview((pv) => (pv ? { ...pv, sheets: pv.sheets.map((x, k) => (k === si ? next : x)) } : pv))}
                onBlockingChange={(n) => setBlocking((b) => (b[si] === n ? b : { ...b, [si]: n }))}
              />
            ))}
          </div>
        </div>
      )}

      {/* sent sheets */}
      <div className="rounded-lg border border-border">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-border bg-muted/30">
          <span className="text-sm font-medium mr-auto">გაგზავნილი ფურცლები</span>
          {(() => {
            const sent = sheets.filter((s) => s.status !== "draft");
            const days = [...new Set(sent.map(sheetDay))];
            if (!days.length) return null;
            const day = days.includes(pressDay) ? pressDay : days[0];
            const ofDay = sent.filter((s) => sheetDay(s) === day);
            return (
              <>
                <select className="h-7 rounded-md border border-input bg-background px-2 text-xs" value={day} onChange={(e) => setPressDay(e.target.value)}>
                  {days.map((d) => <option key={d} value={d}>{d.split("-").reverse().join(".")}</option>)}
                </select>
                <Button size="sm" className="h-7 gap-1 text-xs" onClick={() => setPress({ sheets: ofDay, title: `პრესის სია · ${day.split("-").reverse().join(".")} · ${ofDay.length} ფურცელი` })}>
                  <ClipboardList className="h-3.5 w-3.5" /> დღის პრესის სია
                </Button>
              </>
            );
          })()}
        </div>
        {sheets.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">ჯერ არცერთი.</p>
        ) : (
          <div className="divide-y divide-border">
            {sheets.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <span className="font-medium">{s.name || s.id.slice(0, 8)}</span>
                <span className="text-muted-foreground">{(s.layout ?? []).length} ცალი · {Number(s.length_cm)} სმ</span>
                <Badge variant={s.status === "error" ? "destructive" : s.status === "done" ? "default" : "secondary"} className="text-[10px]">
                  {STATUS_LABELS[s.status] ?? s.status}
                </Badge>
                {s.output_name && <span className="text-xs text-muted-foreground">{s.output_name}</span>}
                {s.error && <span className="text-xs text-destructive">{s.error}</span>}
                <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setPress({ sheets: [s], title: `პრესის სია · ${s.name || s.id.slice(0, 8)}` })}>
                  <ClipboardList className="h-3.5 w-3.5" /> პრესის სია
                </Button>
                {(s.status === "ready" || s.status === "error") && (
                  <Button size="sm" variant="ghost" className="h-7 gap-1 ml-auto text-xs" onClick={() => backToQueue(s.id)}>
                    <Undo2 className="h-3.5 w-3.5" /> რიგში დაბრუნება
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {press && (
        <DtfPressList open sheets={press.sheets} title={press.title} onOpenChange={(o) => { if (!o) setPress(null); }} />
      )}

      <DtfWorkboard
        open={boardOpen}
        onOpenChange={setBoardOpen}
        items={shown}
        urls={urls}
        onChanged={load}
        onPack={async () => {
          // fresh queue: the board may have just saved a size
          const q = await listQueue();
          setBlocking({});
          setPackedFromBoard(true);
          setPreview(packItems(activeDay ? q.filter((it) => dayOf(it) === activeDay) : q, { gapMm, autoRotate }));
          load();
        }}
        onPasteFiles={(fs) => onUpload(fs)}
      />


      {pdfQueue.length > 0 && (
        <DtfPdfDialog
          open
          file={pdfQueue[0]}
          onOpenChange={(o) => {
            if (!o) setPdfQueue((q) => q.slice(1));
          }}
          onAdded={load}
        />
      )}
      <DtfAddImageDialog
        open={pending.length > 0}
        onOpenChange={(o) => {
          if (!o) setPending((p) => p.slice(1));
        }}
        file={pending[0] ?? null}
        source="upload"
        counter={pendingTotal > 1 ? `${pendingTotal - pending.length + 1} / ${pendingTotal}` : undefined}
        onAdded={load}
      />
    </div>
  );
}

function round1(v: number) {
  return Math.round(v * 10) / 10;
}
