import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { ClipboardPaste, Copy, LayoutGrid, Lock, Maximize, RotateCw, Trash2, Unlock, Upload, X, ZoomIn, ZoomOut } from "lucide-react";
import { SHEET_WIDTH_CM, duplicateItem, updateItem, type DtfItem, type DtfRotation } from "@/lib/dtf/dtf";
import { PRODUCT_LABEL, SIDE_LABEL, jobItems, jobTitle, listJobs, sizesText, updateJob, type DtfJob } from "@/lib/dtf/sketch";
import { ordersForDtfItems, sketchUrlsForJobs, type DtfOrderInfo } from "@/lib/dtf/workboard";
import { FRAME_LEN_CM, flowLayout, fitProportional, frameCount, frameOf, framePitch, type BoardPos } from "@/lib/dtf/workboardLayout";

// „სამუშაო დაფა" (owner 2026-12-11): before „ჩალაგება", every file in the
// queue on a Corel-like board (left half) next to every order's sketch with
// garment size and details (right half), so a print size is checked against
// the real order and changed in place.
//   • drag a file to move it (board position is only for working — „ჩალაგება"
//     packs the sheet itself); the corner handle resizes keeping proportions;
//   • W / H fields (lock), 90° turn, copies — saved to the queue at once;
//   • zoom: mouse wheel (towards the cursor) or + / − / fit in the corner;
//   • clicking a file highlights its sketch and the other way round.
// Owner's fixes (same day): board 80 % / sketches 20 %; copy / paste (Ctrl+C,
// Ctrl+V or the buttons — a new queue item, 1 copy; an image copied from
// anywhere else is pasted as a new upload); reopening the board (e.g. „უკან"
// after „ჩალაგება") comes back at the same zoom / scroll / selection; a site-order
// sketch says when one of its items has no file in the queue.

const CHECKER = "repeating-conic-gradient(#8f96a0 0% 25%, #a7adb6 0% 50%) 50% / 12px 12px";
const BOARD_PAD_CM = 2;
const PITCH = framePitch(SHEET_WIDTH_CM);
const r1 = (v: number) => Math.round(v * 10) / 10;
/** board positions used to live in this browser only (11.12 morning) — read as a fallback */
const POS_KEY = "maika-dtf-board-pos";
/** ids already checked by the „lay it landscape" rule (once per file, so a manual turn back stays) */
const LAND_KEY = "maika-dtf-board-landscape";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  items: DtfItem[];
  /** file_path → image URL (thumbs) */
  urls: Record<string, string>;
  /** queue changed (size / rotation / copies) */
  onChanged: () => void;
  /** close the board and run „ჩალაგება" */
  onPack: () => void;
  /** image files pasted from the system clipboard → the normal upload dialog */
  onPasteFiles?: (files: File[]) => void;
}

type Card =
  | { kind: "order"; key: string; info: DtfOrderInfo; items: DtfItem[] }
  | { kind: "job"; key: string; job: DtfJob; items: DtfItem[] }
  | { kind: "other"; key: string; items: DtfItem[] };

function loadPos(): Record<string, BoardPos> {
  try { return JSON.parse(localStorage.getItem(POS_KEY) || "{}"); } catch { return {}; }
}
/** positions stored on the items (shared between computers) win over this browser's old ones */
function savedPositions(items: DtfItem[]): Record<string, BoardPos> {
  const out = loadPos();
  for (const it of items) if (it.board_x != null && it.board_y != null) out[it.id] = { x: it.board_x, y: it.board_y };
  return out;
}

function boxOf(it: DtfItem) {
  const turned = it.rotation === 90 || it.rotation === 270;
  return { w: turned ? it.height_cm : it.width_cm, h: turned ? it.width_cm : it.height_cm };
}

export default function DtfWorkboard({ open, onOpenChange, items, urls, onChanged, onPack, onPasteFiles }: Props) {
  const { toast } = useToast();
  const [local, setLocal] = useState<DtfItem[]>(items);
  const [pos, setPos] = useState<Record<string, BoardPos>>({});
  const [scale, setScale] = useState(14); // px per cm
  const [sel, setSel] = useState<string | null>(null);
  const [lock, setLock] = useState(true);
  const [orders, setOrders] = useState<Record<string, DtfOrderInfo>>({});
  const [jobs, setJobs] = useState<DtfJob[]>([]);
  const [jobUrls, setJobUrls] = useState<Record<string, string>>({});
  const boardRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [clip, setClip] = useState<string | null>(null);
  const removeSelRef = useRef<() => void>(() => {});
  const pasteN = useRef(0);
  // last view (zoom is state; scroll kept here) — reopening restores it
  const view = useRef<{ left: number; top: number } | null>(null);
  const drag = useRef<null | { id: string; mode: "move" | "resize"; sx: number; sy: number; start: BoardPos; w: number; h: number; sl: number; st: number }>(null);
  // save state for the header: in-flight writes, last failure
  const [saving, setSaving] = useState(0);
  const [saveErr, setSaveErr] = useState(false);
  async function track<T>(p: Promise<T>): Promise<T> {
    setSaving((n) => n + 1);
    try {
      const r = await p;
      setSaveErr(false);
      return r;
    } catch (e) {
      setSaveErr(true);
      throw e;
    } finally {
      setSaving((n) => n - 1);
    }
  }

  // items in (first open, or a change from this or another computer) → local
  // copy + positions (saved ones kept, new ones flowed in). Not while a file is
  // being dragged: that update is applied when the drag ends.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const syncLater = useRef(false);
  const applyItems = useCallback((list: DtfItem[]) => {
    setLocal(list);
    setPos(flowLayout(list.map((it) => ({ id: it.id, ...boxOf(it) })), savedPositions(list), SHEET_WIDTH_CM));
  }, []);
  useEffect(() => {
    if (!open) return;
    if (drag.current) { syncLater.current = true; return; }
    applyItems(items);
  }, [open, items, applyItems]);

  // LANDSCAPE BY DEFAULT (owner 2026-12-16): an upright print that fits across the film
  // (its height ≤ 28 cm — every A4 does) is laid on its side: it uses less film length.
  // Done once per file; turning it back by hand is respected.
  useEffect(() => {
    if (!open || !items.length) return;
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(LAND_KEY) || "[]"); } catch { /* fresh */ }
    const known = new Set(seen);
    const fresh = items.filter((it) => !known.has(it.id));
    if (!fresh.length) return;
    const turn = fresh.filter((it) => it.rotation === 0 && it.height_cm > it.width_cm + 0.5 && it.height_cm <= SHEET_WIDTH_CM);
    const ids = new Set(items.map((i) => i.id));
    try { localStorage.setItem(LAND_KEY, JSON.stringify([...seen.filter((id) => ids.has(id)), ...fresh.map((i) => i.id)])); } catch { /* ignore */ }
    if (!turn.length) return;
    (async () => {
      try {
        const old = loadPos();
        for (const it of turn) {
          delete old[it.id];
          await track(updateItem(it.id, { rotation: 90, board_x: null, board_y: null }));
        }
        try { localStorage.setItem(POS_KEY, JSON.stringify(old)); } catch { /* ignore */ }
        onChanged();
      } catch (e) {
        toast({ title: "ვერ მობრუნდა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, items]);
  // sketches only need refetching when the set of orders / sketch cards changes
  const sketchKey = useMemo(
    () => Array.from(new Set(items.map((i) => `${i.order_id ?? ""}|${i.job_id ?? ""}`))).sort().join(","),
    [items],
  );

  // sketches: site orders (mockups) + Keti's sketch cards
  useEffect(() => {
    if (!open) return;
    let alive = true;
    (async () => {
      try {
        const [o, js] = await Promise.all([ordersForDtfItems(itemsRef.current), listJobs()]);
        if (!alive) return;
        setOrders(o);
        setJobs(js);
        setJobUrls(await sketchUrlsForJobs(js));
      } catch (e) {
        toast({ title: "ესკიზები ვერ ჩაიტვირთა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
      }
    })();
    return () => { alive = false; };
  }, [open, sketchKey, toast]);

  const cards = useMemo<Card[]>(() => {
    const byKey = new Map<string, Card>();
    for (const it of local) {
      if (it.order_id && orders[it.order_id]) {
        const info = orders[it.order_id];
        const key = `o:${info.cart_id ?? info.id}`;
        const c = byKey.get(key) as Extract<Card, { kind: "order" }> | undefined;
        if (c) c.items.push(it);
        else byKey.set(key, { kind: "order", key, info, items: [it] });
      } else if (it.job_id && jobs.some((j) => j.id === it.job_id)) {
        const key = `j:${it.job_id}`;
        const c = byKey.get(key) as Extract<Card, { kind: "job" }> | undefined;
        if (c) c.items.push(it);
        else byKey.set(key, { kind: "job", key, job: jobs.find((j) => j.id === it.job_id)!, items: [it] });
      } else {
        byKey.set(`i:${it.id}`, { kind: "other", key: `i:${it.id}`, items: [it] });
      }
    }
    return Array.from(byKey.values());
  }, [local, orders, jobs]);

  const orderIdsInQueue = useMemo(() => new Set(local.map((i) => i.order_id).filter((v): v is string => !!v)), [local]);

  const cardOf = useCallback((id: string) => cards.find((c) => c.items.some((i) => i.id === id))?.key ?? null, [cards]);

  const selectItem = (id: string | null) => {
    setSel(id);
    const k = id ? cardOf(id) : null;
    if (k) cardRefs.current[k]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  // scroll the board to a file (2026-12-19: a file dropped far down the film
  // looked "gone" — its chip on the right now brings it back into view)
  const reveal = (id: string) => {
    const el = boardRef.current, p = pos[id], it = local.find((x) => x.id === id);
    if (!el || !p || !it) return;
    const b = boxOf(it);
    el.scrollTo({
      left: Math.max(0, (p.x + BOARD_PAD_CM + b.w / 2) * scale - el.clientWidth / 2),
      top: Math.max(0, (p.y + BOARD_PAD_CM + b.h / 2) * scale - el.clientHeight / 2),
      behavior: "smooth",
    });
  };

  // film frames side by side, 28 cm × 1 m each; while a file is dragged an
  // extra empty frame is shown so it can be dropped into a new one
  const [dragging, setDragging] = useState(false);
  const frames = useMemo(
    () => frameCount(local.map((it) => ({ id: it.id, ...boxOf(it) })), pos, SHEET_WIDTH_CM) + (dragging ? 1 : 0),
    [local, pos, dragging],
  );
  const pitch = PITCH;
  const framesRef = useRef(frames);
  framesRef.current = frames;
  const boardW = frames * pitch - (pitch - SHEET_WIDTH_CM);
  const boardH = useMemo(() => {
    let max = FRAME_LEN_CM;
    for (const it of local) {
      const p = pos[it.id];
      if (p) max = Math.max(max, p.y + boxOf(it).h);
    }
    return max;
  }, [local, pos]);
  /** cm used in each frame (for the label under it) */
  const frameFill = useMemo(() => {
    const f: number[] = [];
    for (const it of local) {
      const p = pos[it.id];
      if (!p) continue;
      const b = boxOf(it);
      const k = frameOf(p, b, SHEET_WIDTH_CM);
      f[k] = Math.max(f[k] ?? 0, p.y + b.h);
    }
    return f;
  }, [local, pos]);

  // ── zoom ────────────────────────────────────────────────────────────────
  const zoomBy = (f: number, cx?: number, cy?: number) => {
    const el = boardRef.current;
    setScale((s) => {
      const next = Math.min(60, Math.max(3, s * f));
      if (el && cx !== undefined && cy !== undefined) {
        const r = el.getBoundingClientRect();
        const ox = cx - r.left + el.scrollLeft, oy = cy - r.top + el.scrollTop;
        requestAnimationFrame(() => {
          el.scrollLeft = (ox * next) / s - (cx - r.left);
          el.scrollTop = (oy * next) / s - (cy - r.top);
        });
      }
      return next;
    });
  };
  const fit = () => {
    const el = boardRef.current;
    if (!el) return;
    // up to two frames across the screen
    const shown = Math.min(framesRef.current, 2) * PITCH - (PITCH - SHEET_WIDTH_CM);
    setScale(Math.max(3, Math.min(60, (el.clientWidth - 24) / (shown + BOARD_PAD_CM * 2))));
    view.current = { left: 0, top: 0 };
  };
  useEffect(() => {
    const el = boardRef.current;
    if (!el || !open) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const v = view.current;
    const t = setTimeout(() => {   // after the first layout, so the frame count is known
      if (!v) { fit(); return; }
      const el = boardRef.current;
      if (el) { el.scrollLeft = v.left; el.scrollTop = v.top; }
    }, 50);
    return () => clearTimeout(t);
  }, [open]);

  // ── copy / paste ────────────────────────────────────────────────────────
  async function pasteCopy(srcId: string) {
    const src = local.find((x) => x.id === srcId);
    if (!src) { toast({ title: "დაკოპირებული ფაილი რიგში აღარ არის" }); setClip(null); return; }
    try {
      pasteN.current += 1;
      const base = pos[src.id] ?? { x: 0, y: 0 };
      const at = { x: r1(base.x + pasteN.current), y: r1(base.y + pasteN.current) };
      const copy = await track(duplicateItem(src, at));
      setPos((p) => ({ ...p, [copy.id]: at }));
      setLocal((ls) => [...ls, copy]);
      setSel(copy.id);
      onChanged();
      toast({ title: "ჩაისვა — 1 ცალი", description: "ზომა და ცალი შეცვალე ზემოთ, საჭიროებისამებრ." });
    } catch (e) {
      toast({ title: "ვერ ჩაისვა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
  }
  const copySel = () => {
    if (!sel) return;
    setClip(sel);
    pasteN.current = 0;
    toast({ title: "დაკოპირდა", description: "ჩასასმელად Ctrl+V ან „ჩასმა“." });
  };
  // keyboard: Ctrl/⌘+C copies the selected file; paste is the „paste" event, so an
  // image copied from elsewhere (Messenger, a browser…) works too
  const live = useRef({ copySel, pasteCopy, clip, onPasteFiles, removeSel: () => {} });
  live.current = { copySel, pasteCopy, clip, onPasteFiles, removeSel: () => removeSelRef.current() };
  useEffect(() => {
    if (!open) return;
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      if (e.key === "Delete") { e.preventDefault(); live.current.removeSel(); return; }
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === "c" || e.code === "KeyC") { live.current.copySel(); }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e.target)) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type));
      if (files.length && live.current.onPasteFiles) {
        e.preventDefault();
        live.current.onPasteFiles(files);
        return;
      }
      if (live.current.clip) {
        e.preventDefault();
        live.current.pasteCopy(live.current.clip);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("paste", onPaste); };
  }, [open]);

  // ── drag / resize ───────────────────────────────────────────────────────
  const onDown = (e: React.PointerEvent, it: DtfItem, mode: "move" | "resize") => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    selectItem(it.id);
    const b = boxOf(it);
    const el = boardRef.current;
    drag.current = { id: it.id, mode, sx: e.clientX, sy: e.clientY, start: pos[it.id] ?? { x: 0, y: 0 }, w: b.w, h: b.h, sl: el?.scrollLeft ?? 0, st: el?.scrollTop ?? 0 };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    // the board may scroll under a held file (wheel / trackpad): count it in, so
    // the file stays under the cursor instead of landing somewhere else
    const el = boardRef.current;
    const dx = (e.clientX - d.sx + ((el?.scrollLeft ?? d.sl) - d.sl)) / scale, dy = (e.clientY - d.sy + ((el?.scrollTop ?? d.st) - d.st)) / scale;
    if (d.mode === "move") {
      if (!dragging) setDragging(true);
      setPos((p) => ({ ...p, [d.id]: { x: r1(Math.max(-BOARD_PAD_CM, d.start.x + dx)), y: r1(Math.max(-BOARD_PAD_CM, d.start.y + dy)) } }));
    } else {
      const nw = Math.max(1, d.w + dx);
      const { w, h } = fitProportional(d.w, d.h, nw);
      setLocal((ls) => ls.map((x) => (x.id === d.id ? withBox(x, w, h) : x)));
    }
  };
  const onUp = async () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d) return;
    if (d.mode === "move") {
      const p = pos[d.id];
      if (p && (p.x !== d.start.x || p.y !== d.start.y)) await persist(d.id, { board_x: p.x, board_y: p.y });
    } else {
      const it = local.find((x) => x.id === d.id);
      if (it) await persist(it.id, { width_cm: r1(it.width_cm), height_cm: r1(it.height_cm) });
    }
    if (syncLater.current) { syncLater.current = false; applyItems(itemsRef.current); }
  };

  async function persist(id: string, patch: Partial<Pick<DtfItem, "width_cm" | "height_cm" | "rotation" | "qty" | "board_x" | "board_y">>) {
    setLocal((ls) => ls.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    try {
      await track(updateItem(id, patch));
      onChanged();
    } catch (e) {
      toast({ title: "ვერ შეინახა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
  }

  // remove the selected file from the queue (archived, not erased)
  async function removeSel() {
    const id = sel;
    if (!id) return;
    setLocal((ls) => ls.filter((x) => x.id !== id));
    setSel(null);
    try {
      await track(updateItem(id, { status: "archived" }));
      toast({ title: "ფაილი ამოღებულია რიგიდან" });
      onChanged();
    } catch (e) {
      toast({ title: "ვერ წაიშალა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
      onChanged();
    }
  }
  removeSelRef.current = removeSel;

  // „ყველას წაშლა": every file on the board (= the chosen day) leaves the queue.
  // Two clicks — the first only arms the button. Archived, not erased. A sketch
  // card left without a single file is closed with them.
  const [armAll, setArmAll] = useState(false);
  useEffect(() => { if (!armAll) return; const t = setTimeout(() => setArmAll(false), 5000); return () => clearTimeout(t); }, [armAll]);
  async function removeAll() {
    if (!armAll) { setArmAll(true); return; }
    setArmAll(false);
    const gone = local.slice();
    if (!gone.length) return;
    setLocal([]);
    setSel(null);
    try {
      for (let i = 0; i < gone.length; i += 8) {
        await track(Promise.all(gone.slice(i, i + 8).map((it) => updateItem(it.id, { status: "archived" }))));
      }
      const jobIds = Array.from(new Set(gone.map((it) => it.job_id).filter((x): x is string => !!x)));
      if (jobIds.length) {
        const left = new Set((await jobItems(jobIds)).map((it) => it.job_id));
        await Promise.all(jobIds.filter((id) => !left.has(id)).map((id) => updateJob(id, { status: "archived" })));
      }
      toast({ title: `${gone.length} ფაილი ამოღებულია რიგიდან` });
    } catch (e) {
      toast({ title: "ყველა ვერ წაიშალა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
    onChanged();
  }
  const uploadRef = useRef<HTMLInputElement>(null);

  const selected = local.find((x) => x.id === sel) ?? null;
  const selBox = selected ? boxOf(selected) : null;

  function setW(v: number) {
    if (!selected || !(v > 0)) return;
    const b = boxOf(selected);
    const nb = lock ? fitProportional(b.w, b.h, v) : { w: v, h: b.h };
    const next = withBox(selected, nb.w, nb.h);
    persist(selected.id, { width_cm: r1(next.width_cm), height_cm: r1(next.height_cm) });
  }
  function setH(v: number) {
    if (!selected || !(v > 0)) return;
    const b = boxOf(selected);
    const nb = lock ? { w: (b.w * v) / b.h, h: v } : { w: b.w, h: v };
    const next = withBox(selected, nb.w, nb.h);
    persist(selected.id, { width_cm: r1(next.width_cm), height_cm: r1(next.height_cm) });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-none w-screen h-screen p-0 gap-0 flex flex-col [&>button]:hidden">
        <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-border">
          <DialogTitle className="text-base mr-2">სამუშაო დაფა — {local.length} ფაილი</DialogTitle>
          <span
            className={`text-xs mr-2 ${saveErr ? "text-destructive" : "text-muted-foreground"}`}
            title="ყველა ცვლილება თავისით ინახება საიტზე და სხვა კომპიუტერზეც ჩანს"
          >
            {saving > 0 ? "ინახება…" : saveErr ? "ვერ შეინახა — სცადე თავიდან" : "შენახულია ✓"}
          </span>
          {selected && selBox && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="max-w-56 truncate font-medium">{selected.label}</span>
              <span>სიგანე</span>
              <Input key={`w${selected.id}${selBox.w}`} defaultValue={r1(selBox.w)} className="h-7 w-16 text-xs"
                onBlur={(e) => setW(parseFloat(e.target.value))} onKeyDown={(e) => { if (e.key === "Enter") setW(parseFloat((e.target as HTMLInputElement).value)); }} />
              <Button size="icon" variant="ghost" className="h-7 w-7" title="პროპორციის ჩაკეტვა" onClick={() => setLock((l) => !l)}>
                {lock ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              </Button>
              <span>სიმაღლე</span>
              <Input key={`h${selected.id}${selBox.h}`} defaultValue={r1(selBox.h)} className="h-7 w-16 text-xs"
                onBlur={(e) => setH(parseFloat(e.target.value))} onKeyDown={(e) => { if (e.key === "Enter") setH(parseFloat((e.target as HTMLInputElement).value)); }} />
              <span>სმ</span>
              <Button size="sm" variant="outline" className="h-7 gap-1 text-xs"
                onClick={() => persist(selected.id, { rotation: (((selected.rotation + 90) % 360) as DtfRotation) })}>
                <RotateCw className="h-3.5 w-3.5" /> {selected.rotation}°
              </Button>
              <span>ცალი</span>
              <Input key={`q${selected.id}${selected.qty}`} type="number" min={1} defaultValue={selected.qty} className="h-7 w-14 text-xs"
                onBlur={(e) => { const q = Math.max(1, parseInt(e.target.value) || 1); if (q !== selected.qty) persist(selected.id, { qty: q }); }} />
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!sel} onClick={copySel} title="მონიშნული ფაილის კოპირება (Ctrl+C)">
              <Copy className="h-4 w-4" /> კოპირება
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!clip} onClick={() => clip && pasteCopy(clip)}
              title="ჩასმა (Ctrl+V) — ახალი ფაილი რიგში, 1 ცალი. სხვაგან დაკოპირებული სურათიც Ctrl+V-ით ჩაისმება">
              <ClipboardPaste className="h-4 w-4" /> ჩასმა
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5 text-destructive" disabled={!sel} onClick={removeSel}
              title="მონიშნული ფაილის ამოღება რიგიდან (Delete)">
              <Trash2 className="h-4 w-4" /> წაშლა
            </Button>
            <Button size="sm" variant={armAll ? "destructive" : "outline"} className={armAll ? "gap-1.5" : "gap-1.5 text-destructive"}
              disabled={!local.length} onClick={removeAll}
              title="დაფაზე არსებული ყველა ფაილის ამოღება რიგიდან (ორი დაჭერა)">
              <Trash2 className="h-4 w-4" /> {armAll ? `დაადასტურე: ${local.length} ფაილი` : "ყველას წაშლა"}
            </Button>
            {onPasteFiles && (
              <>
                <input ref={uploadRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" multiple className="hidden"
                  onChange={(e) => { const fs = Array.from(e.target.files ?? []); e.target.value = ""; if (fs.length) onPasteFiles(fs); }} />
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => uploadRef.current?.click()}
                  title="სურათის ან ესკიზის PDF-ის ატვირთვა">
                  <Upload className="h-4 w-4" /> ატვირთვა (PDF / სურათი)
                </Button>
              </>
            )}
            <Button size="sm" className="gap-1.5" onClick={() => { onOpenChange(false); onPack(); }}>
              <LayoutGrid className="h-4 w-4" /> ჩალაგება
            </Button>
            <Button size="icon" variant="ghost" onClick={() => onOpenChange(false)} title="დახურვა"><X className="h-4 w-4" /></Button>
          </div>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-[4fr_1fr]">
          {/* left: the board */}
          <div className="relative min-h-0 border-r border-border">
            <div
              ref={boardRef}
              className="absolute inset-0 overflow-auto bg-muted/40"
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerDown={() => setSel(null)}
              onScroll={(e) => { view.current = { left: e.currentTarget.scrollLeft, top: e.currentTarget.scrollTop }; }}
            >
              <div
                className="relative m-3 rounded-sm"
                style={{
                  width: (boardW + BOARD_PAD_CM * 2) * scale,
                  height: (boardH + BOARD_PAD_CM * 2 + 2) * scale,
                }}
              >
                {/* film frames: 28 cm × 1 m each */}
                {Array.from({ length: frames }, (_, k) => (
                  <div
                    key={k}
                    className="absolute bg-background border border-dashed border-primary/50"
                    style={{ left: (BOARD_PAD_CM + k * pitch) * scale, top: BOARD_PAD_CM * scale, width: SHEET_WIDTH_CM * scale, height: FRAME_LEN_CM * scale }}
                  >
                    <span className="absolute left-0 -top-5 text-[11px] text-muted-foreground whitespace-nowrap">
                      {k + 1}. ფირი · {Math.round(frameFill[k] ?? 0)} / {FRAME_LEN_CM} სმ
                    </span>
                  </div>
                ))}
                {local.map((it) => {
                  const p = pos[it.id] ?? { x: 0, y: 0 };
                  const b = boxOf(it);
                  const url = urls[it.file_path];
                  const isSel = sel === it.id;
                  const inSelCard = sel && cardOf(sel) === cardOf(it.id);
                  return (
                    <div
                      key={it.id}
                      className={`absolute cursor-move select-none ${isSel ? "ring-2 ring-primary z-10" : inSelCard ? "ring-1 ring-primary/50" : "ring-1 ring-border"}`}
                      style={{ left: (p.x + BOARD_PAD_CM) * scale, top: (p.y + BOARD_PAD_CM) * scale, width: b.w * scale, height: b.h * scale, background: CHECKER }}
                      onPointerDown={(e) => onDown(e, it, "move")}
                      title={`${it.label ?? ""} · ${r1(b.w)}×${r1(b.h)} სმ · ${it.qty} ცალი`}
                    >
                      {url && (
                        <img
                          src={url}
                          alt=""
                          draggable={false}
                          className="absolute left-1/2 top-1/2 max-w-none pointer-events-none"
                          style={{
                            width: it.width_cm * scale,
                            height: it.height_cm * scale,
                            transform: `translate(-50%, -50%) rotate(${it.rotation}deg)`,
                          }}
                        />
                      )}
                      <span className="absolute left-0 top-0 bg-black/70 text-white text-[10px] px-1 leading-4">
                        {r1(b.w)}×{r1(b.h)}{it.qty > 1 ? ` ×${it.qty}` : ""}
                      </span>
                      {isSel && (
                        <span
                          className="absolute -right-1.5 -bottom-1.5 h-3 w-3 bg-primary border border-background cursor-nwse-resize"
                          onPointerDown={(e) => onDown(e, it, "resize")}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            {/* zoom corner */}
            <div className="absolute right-3 bottom-3 z-20 flex flex-col gap-1 rounded-md border border-border bg-background/95 p-1 shadow">
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => zoomBy(1.25)} title="გადიდება"><ZoomIn className="h-4 w-4" /></Button>
              <span className="text-[10px] text-center">{Math.round((scale / 14) * 100)}%</span>
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => zoomBy(0.8)} title="დაპატარავება"><ZoomOut className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={fit} title="მთელი სიგანე"><Maximize className="h-4 w-4" /></Button>
            </div>
          </div>

          {/* right: the sketches */}
          <div className="min-h-0 overflow-auto p-2 space-y-2">
            {cards.length === 0 && <p className="text-sm text-muted-foreground">რიგი ცარიელია.</p>}
            {cards.map((c) => {
              const active = sel ? cardOf(sel) === c.key : false;
              return (
                <div
                  key={c.key}
                  ref={(el) => { cardRefs.current[c.key] = el; }}
                  className={`rounded-lg border p-2 cursor-pointer ${active ? "border-primary ring-2 ring-primary/40" : "border-border"}`}
                  onClick={() => setSel(c.items[0]?.id ?? null)}
                >
                  {c.kind === "order" && <OrderSketch info={c.info} queued={orderIdsInQueue} />}
                  {c.kind === "job" && <JobSketch job={c.job} url={c.job.sketch_path ? jobUrls[c.job.sketch_path] : undefined} />}
                  {c.kind === "other" && <p className="text-sm font-medium">{c.items[0].label || "ფაილი"} <span className="text-xs text-muted-foreground">({c.items[0].source === "social" ? "ჩატიდან" : "ატვირთული"} — ესკიზი არ აქვს)</span></p>}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {c.items.map((it) => {
                      const b = boxOf(it);
                      return (
                        <button
                          key={it.id}
                          className={`text-xs rounded border px-1.5 py-0.5 ${sel === it.id ? "border-primary bg-primary/10" : "border-border"}`}
                          onClick={(e) => { e.stopPropagation(); selectItem(it.id); reveal(it.id); }}
                          title="დაფაზე ამ ფაილის ჩვენება"
                        >
                          {it.side ? `${SIDE_LABEL[it.side as "front" | "back"] ?? it.side} · ` : ""}{r1(b.w)}×{r1(b.h)} სმ{it.qty > 1 ? ` · ${it.qty} ცალი` : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Same item with a new box (w × h as shown on the board, i.e. after rotation). */
function withBox(it: DtfItem, w: number, h: number): DtfItem {
  const turned = it.rotation === 90 || it.rotation === 270;
  return turned ? { ...it, width_cm: h, height_cm: w } : { ...it, width_cm: w, height_cm: h };
}

function OrderSketch({ info, queued }: { info: DtfOrderInfo; queued: Set<string> }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold leading-tight">{info.name}</p>
      {info.units.map((u, i) => {
        const missing = u.dtf && !!u.printSides && !u.orderIds.some((id) => queued.has(id));
        return (
          <div key={i} className="space-y-1">
            <div className="flex gap-1">
              {u.front && <img src={u.front} alt="" className="min-w-0 flex-1 max-h-40 rounded border border-border bg-white object-contain" />}
              {u.back && <img src={u.back} alt="" className="min-w-0 flex-1 max-h-40 rounded border border-border bg-white object-contain" />}
            </div>
            <div className="text-xs space-y-0.5">
              <p><b>{u.product}</b>{u.model ? ` · ${u.model}` : ""}</p>
              <p>ფერი: {u.color || "—"}</p>
              <p className="text-sm">ზომა: <b>{u.size || "—"}</b>{u.count > 1 ? ` · ${u.count} ცალი` : ""}</p>
              {u.printSides && <p>ბეჭდვა: {u.printSides}</p>}
              {u.dtf && u.paidSize && <p>გადახდილი ზომა: <b>{u.paidSize}</b></p>}
              {!u.dtf && <p className="text-muted-foreground">DTF-ით არ იბეჭდება</p>}
              {missing && <p className="rounded bg-amber-100 px-1 py-0.5 text-amber-900">ფაილი რიგში არ არის — დაამატე „საიტის შეკვეთები“ ბლოკიდან</p>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function JobSketch({ job, url }: { job: DtfJob; url?: string }) {
  return (
    <div className="space-y-1">
      {url && <img src={url} alt="" className="w-full max-h-56 rounded border border-border bg-white object-contain" />}
      <div className="text-xs space-y-0.5">
        <p className="text-sm font-semibold leading-tight">{job.client || "ესკიზი"}{job.page ? ` · გვ. ${job.page}` : ""}</p>
        <p><b>{jobTitle(job) || (job.product ? PRODUCT_LABEL[job.product] : "")}</b></p>
        <p className="text-sm">ზომები: <b>{sizesText(job.sizes) || "—"}</b>{job.total_qty ? ` · სულ ${job.total_qty}` : ""}</p>
        {job.sides.map((s, i) => (
          <p key={i}>{SIDE_LABEL[s.side]}: {s.groups.map((g) => `${g.label} ${g.width_cm} სმ ×${g.qty}`).join(", ")}</p>
        ))}
        {job.notes && <p className="text-muted-foreground">{job.notes}</p>}
      </div>
    </div>
  );
}
