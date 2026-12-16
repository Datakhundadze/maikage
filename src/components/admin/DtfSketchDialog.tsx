import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { addImageToDtf, MIN_GOOD_DPI } from "@/lib/dtf/dtf";
import { openPdf, type PdfDoc } from "@/lib/dtf/pdfSplit";
import {
  PRODUCT_LABEL, SIDE_LABEL, PLACEMENT_LABEL, cropBox, draftFromAi, guessPrintLayer, refineCard, listLayers, pageImages, printFromImages, renderPrintRegion, renderPrintKeyed, imageCoverage,
  parseSizes, readSketch, regroup, renderPageAt, saveJob, sizeIsLongSide, sizesText, widthForLongSide,
  type AiCard, type DraftCard, type PageImage, type PdfLayer, type Placement, type Product,
} from "@/lib/dtf/sketch";

// „ესკიზი → ბარათები" (2026-12-05): Keti's sketch PDF → AI reads the order
// cards → staff checks / fixes them → cards are saved (dtf_jobs) and, when the
// PDF has a print layer, every print goes to the DTF queue per size group.

const CHECKER = "repeating-conic-gradient(#8f96a0 0% 25%, #a7adb6 0% 50%) 50% / 12px 12px";
const VIEW_DPI = 110;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: File | null;
  onSaved?: () => void;
}

interface PageData {
  page: number;
  view: HTMLCanvasElement; // white background, for AI + sketch crops
  /** per card, per side: the print cut from the print layer at print resolution (null = none) */
  printImgs: (HTMLCanvasElement | null)[][];
  /** raster images placed on the page (prints are usually these) */
  images: PageImage[];
  cards: DraftCard[];
}

/** thumbnail data URL of a canvas (small) */
function thumb(c: HTMLCanvasElement, side = 360): string {
  const s = Math.min(1, side / Math.max(c.width, c.height));
  const t = document.createElement("canvas");
  t.width = Math.max(1, Math.round(c.width * s));
  t.height = Math.max(1, Math.round(c.height * s));
  t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height);
  return t.toDataURL("image/png");
}

/** per card side: embedded image(s) inside the AI print box; else the print layer (if any) */
async function renderPrints(doc: PdfDoc, page: number, cards: DraftCard[], layers: string[] | null, images: PageImage[]) {
  const out: (HTMLCanvasElement | null)[][] = [];
  for (const c of cards) {
    const row: (HTMLCanvasElement | null)[] = [];
    for (const sd of c.sides) {
      let img: HTMLCanvasElement | null = null;
      if (sd.print_box) {
        // photo / PNG prints: the embedded image itself. Vector logos and typed text
        // (or image + text): the area rendered from the PDF, garment colour keyed out.
        const fromImg = printFromImages(images, sd.print_box);
        const keyed = await renderPrintKeyed(doc, page, sd.print_box).catch((e) => { console.warn("[dtf] keyed", e); return null; });
        // a keyed result far bigger than the AI box = the garment itself got in (raster mock-up) → not usable
        const area = (q: number[]) => Math.max(0, q[2] - q[0]) * Math.max(0, q[3] - q[1]);
        const keyedOk = !!keyed && area(keyed.ink) <= 3 * Math.max(area(sd.print_box), 100);
        if (fromImg && (!keyedOk || imageCoverage(images, sd.print_box, keyed!.ink) >= 0.8)) img = fromImg;
        else img = keyedOk ? keyed!.canvas : fromImg;
        if (!img && layers) img = await renderPrintRegion(doc, page, sd.print_box, layers);
      }
      row.push(img);
    }
    out.push(row);
  }
  return out;
}

export default function DtfSketchDialog({ open, onOpenChange, file, onSaved }: Props) {
  const { toast } = useToast();
  const [status, setStatus] = useState<string | null>(null);
  const [pages, setPages] = useState<PageData[]>([]);
  const [layers, setLayers] = useState<PdfLayer[]>([]);
  const [printLayer, setPrintLayer] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const docRef = useRef<PdfDoc | null>(null);
  const thumbs = useRef(new Map<string, string>());
  const cachedPrint = (pd: PageData, _c: DraftCard, ci: number, si: number) => pd.printImgs[ci]?.[si] ?? null;

  // open + layers + AI per page
  useEffect(() => {
    if (!open || !file) return;
    let cancelled = false;
    setPages([]);
    thumbs.current.clear();
    (async () => {
      try {
        setStatus("PDF იხსნება…");
        const doc = await openPdf(file);
        docRef.current = doc;
        const ls = await listLayers(doc).catch(() => []);
        const pl = ls.length > 1 ? guessPrintLayer(ls) : null;
        setLayers(ls);
        setPrintLayer(pl ?? "");
        const out: PageData[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          if (cancelled) return;
          setStatus(`გვერდი ${p} / ${doc.numPages} — AI კითხულობს ესკიზს…`);
          const view = await renderPageAt(doc, p, VIEW_DPI, { white: true });
          const ai = await readSketch(view);
          // zoom pass: every card read again, enlarged (4 at a time)
          const refined: AiCard[] = new Array(ai.length);
          let done = 0;
          setStatus(`გვერდი ${p} — ბარათები იკითხება დეტალურად (0 / ${ai.length})…`);
          const queue = ai.map((c, i) => [c, i] as const);
          await Promise.all(Array.from({ length: Math.min(4, queue.length) }, async () => {
            for (let next = queue.shift(); next; next = queue.shift()) {
              refined[next[1]] = await refineCard(doc, p, next[0]);
              if (cancelled) return;
              setStatus(`გვერდი ${p} — ბარათები იკითხება დეტალურად (${++done} / ${ai.length})…`);
            }
          }));
          if (cancelled) return;
          const cards = refined.map(draftFromAi);
          setStatus(`გვერდი ${p} — პრინტები იჭრება…`);
          const images = await pageImages(doc, p).catch((e) => { console.warn("[dtf] images", e); return [] as PageImage[]; });
          const printImgs = await renderPrints(doc, p, cards, pl ? pl.split(",") : null, images);
          out.push({ page: p, view, printImgs, cards, images });
          setPages([...out]);
        }
        setStatus(null);
      } catch (e) {
        if (!cancelled) setStatus(`შეცდომა: ${e instanceof Error ? e.message : String(e)}`);
      }
    })();
    return () => { cancelled = true; };
  }, [open, file]);

  // print layer changed by hand → re-render it
  async function changeLayer(id: string) {
    setPrintLayer(id);
    const doc = docRef.current;
    if (!doc) return;
    setStatus("პრინტების ფენა იხატება…");
    try {
      const next: PageData[] = [];
      for (const pd of pages) next.push({ ...pd, printImgs: await renderPrints(doc, pd.page, pd.cards, id ? id.split(",") : null, pd.images) });
      thumbs.current.clear();
      setPages(next);
    } finally {
      setStatus(null);
    }
  }

  function edit(pi: number, ci: number, fn: (c: DraftCard) => DraftCard) {
    setPages((ps) => ps.map((p, i) => (i !== pi ? p : { ...p, cards: p.cards.map((c, j) => (j === ci ? fn(c) : c)) })));
  }

  function cardThumb(pd: PageData, c: DraftCard, ci: number): string | null {
    if (!c.box) return null;
    const k = `s${pd.page}-${ci}`;
    if (!thumbs.current.has(k)) thumbs.current.set(k, thumb(cropBox(pd.view, c.box, 4)));
    return thumbs.current.get(k)!;
  }
  function printThumb(pd: PageData, c: DraftCard, ci: number, si: number): { url: string; dpi: number } | null {
    const k = `p${pd.page}-${ci}-${si}-${(c.sides[si]?.print_box ?? []).join(",")}`;
    const img = cachedPrint(pd, c, ci, si);
    if (!img) return null;
    if (!thumbs.current.has(k)) thumbs.current.set(k, thumb(img, 160));
    const maxW = Math.max(...c.sides[si].groups.map((g) => g.width_cm));
    return { url: thumbs.current.get(k)!, dpi: Math.round(img.width / (maxW / 2.54)) };
  }

  async function save() {
    setSaving(true);
    let jobs = 0, prints = 0;
    try {
      const name = file?.name.replace(/\.pdf$/i, "") ?? "";
      for (const pd of pages) {
        for (let ci = 0; ci < pd.cards.length; ci++) {
          const c = pd.cards[ci];
          if (!c.include) continue;
          setStatus(`ინახება ბარათი ${jobs + 1}…`);
          const sketch = c.box ? cropBox(pd.view, c.box, 4) : null;
          const jobId = await saveJob(c, sketch, name, pd.page);
          jobs++;
          for (let si = 0; si < c.sides.length; si++) {
            const s = c.sides[si];
            const img = cachedPrint(pd, c, ci, si);
            if (!img) continue;
            for (const g of s.groups) {
              await addImageToDtf({
                canvas: img, source: "upload",
                label: `${c.client || name} · ${PRODUCT_LABEL[c.product]} ${c.color} · ${SIDE_LABEL[s.side]} · ${g.label}`.slice(0, 120),
                widthCm: sizeIsLongSide(s) ? widthForLongSide(g.width_cm, img.width, img.height) : g.width_cm, qty: g.qty, notes: "ესკიზიდან", jobId, jobPart: `${si}:${g.key}`,
              });
              prints++;
            }
          }
        }
      }
      toast({ title: `შეინახა ${jobs} ბარათი`, description: prints ? `${prints} პრინტი დაემატა DTF რიგში` : "პრინტის ფაილები ბარათებზე დაამატე" });
      onSaved?.();
      onOpenChange(false);
    } catch (e) {
      toast({ title: "ვერ შეინახა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setSaving(false);
      setStatus(null);
    }
  }

  const nCards = pages.reduce((a, p) => a + p.cards.filter((c) => c.include).length, 0);
  const hasPrints = true;

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>ესკიზი → შეკვეთის ბარათები {file ? `· ${file.name}` : ""}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">პრინტების ფენა:</span>
          <select className="h-8 rounded-md border border-input bg-background px-2 text-sm" value={printLayer}
            onChange={(e) => changeLayer(e.target.value)} disabled={!!status || layers.length < 2}>
            <option value="">— არ არის (მხოლოდ ბარათები)</option>
            {(() => {
              const all = guessPrintLayer(layers);
              return all && all.includes(",") ? <option value={all}>ყველა „პრინტი" ფენა</option> : null;
            })()}
            {layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          {!hasPrints && !status && (
            <span className="text-xs text-amber-600"></span>
          )}
        </div>
        {status && <p className="text-sm text-muted-foreground">{status}</p>}

        <div className="space-y-3">
          {pages.map((pd, pi) => pd.cards.map((c, ci) => {
            const st = cardThumb(pd, c, ci);
            return (
              <div key={`${pi}-${ci}`} className={`rounded-lg border p-3 flex gap-3 ${c.include ? "border-border" : "border-dashed opacity-50"}`}>
                <div className="w-44 shrink-0 space-y-2">
                  <label className="flex items-center gap-1.5 text-xs">
                    <input type="checkbox" checked={c.include} onChange={(e) => edit(pi, ci, (x) => ({ ...x, include: e.target.checked }))} /> შენახვა
                  </label>
                  {st ? <img src={st} alt="" className="w-full rounded border border-border bg-white" /> : <div className="h-24 rounded bg-muted" />}
                </div>
                <div className="flex-1 min-w-0 space-y-2 text-sm">
                  <div className="flex flex-wrap gap-2">
                    <select className="h-8 rounded-md border border-input bg-background px-2" value={c.product}
                      onChange={(e) => edit(pi, ci, (x) => regroup({ ...x, product: e.target.value as Product }))}>
                      {(Object.keys(PRODUCT_LABEL) as Product[]).map((p) => <option key={p} value={p}>{PRODUCT_LABEL[p]}</option>)}
                    </select>
                    <Input className="h-8 w-32" placeholder="ფერი" value={c.color} onChange={(e) => edit(pi, ci, (x) => ({ ...x, color: e.target.value }))} />
                    <Input className="h-8 w-36" placeholder="ხარისხი / მოდელი" value={c.quality} onChange={(e) => edit(pi, ci, (x) => ({ ...x, quality: e.target.value }))} />
                    <Input className="h-8 w-44" placeholder="L-12, XL-4" defaultValue={sizesText(c.sizes)}
                      onBlur={(e) => edit(pi, ci, (x) => {
                        const sizes = parseSizes(e.target.value);
                        return regroup({ ...x, sizes, total_qty: sizes.reduce((a, s) => a + s.qty, 0) || x.total_qty });
                      })} />
                    <span className="self-center text-muted-foreground">სულ: {c.total_qty ?? "?"}</span>
                  </div>
                  <Input className="h-8" placeholder="კლიენტი / ტელეფონი" value={c.client} onChange={(e) => edit(pi, ci, (x) => ({ ...x, client: e.target.value }))} />
                  {c.notes && <p className="text-xs text-muted-foreground">შენიშვნა: {c.notes}</p>}
                  <div className="space-y-1.5">
                    {c.sides.length === 0 && <p className="text-xs text-muted-foreground">პრინტი ვერ ამოიცნო.</p>}
                    {c.sides.map((s, si) => {
                      const pt = printThumb(pd, c, ci, si);
                      return (
                        <div key={si} className="flex flex-wrap items-center gap-2 rounded bg-muted/40 px-2 py-1.5">
                          {pt ? (
                            <div className="w-12 h-12 rounded flex items-center justify-center overflow-hidden" style={{ background: CHECKER }}>
                              <img src={pt.url} alt="" className="max-w-full max-h-full object-contain" />
                            </div>
                          ) : null}
                          <span className="font-medium">{SIDE_LABEL[s.side]}</span>
                          <select className="h-7 rounded border border-input bg-background px-1 text-xs" value={s.placement}
                            onChange={(e) => edit(pi, ci, (x) => regroup({ ...x, sides: x.sides.map((y, k) => (k === si ? { ...y, placement: e.target.value as Placement } : y)) }))}>
                            {(Object.keys(PLACEMENT_LABEL) as Placement[]).map((p) => <option key={p} value={p}>{PLACEMENT_LABEL[p]}</option>)}
                          </select>
                          {s.note && <span className="text-xs text-muted-foreground">{s.note}</span>}
                          <span className="flex flex-wrap gap-1.5 ml-auto">
                            {s.groups.map((g, gi) => (
                              <span key={g.key} className="inline-flex items-center gap-1 rounded border border-border bg-background px-1.5 py-0.5 text-xs">
                                {g.label} ×{g.qty} →
                                <input type="number" step="0.5" min={2} max={28} className="w-12 bg-transparent text-right" value={g.width_cm}
                                  title={sizeIsLongSide(s) ? "პრინტის გრძელი მხარე (მაღალ პრინტზე — სიმაღლე)" : "პრინტის სიგანე"}
                                  onChange={(e) => {
                                    const v = Number(e.target.value);
                                    edit(pi, ci, (x) => ({ ...x, sides: x.sides.map((y, k) => (k !== si ? y : { ...y, groups: y.groups.map((z, q) => (q === gi ? { ...z, width_cm: v } : z)) })) }));
                                  }} /> სმ
                              </span>
                            ))}
                          </span>
                          {pt && pt.dpi < MIN_GOOD_DPI && <span className="w-full text-xs text-amber-600">ხარისხი დაბალია ({pt.dpi} DPI) — ბუნდოვანი გამოვა.</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          }))}
          {!status && pages.length > 0 && nCards === 0 && pages.every((p) => p.cards.length === 0) && (
            <p className="text-sm text-muted-foreground">AI-მ შეკვეთები ვერ იპოვა ამ PDF-ში.</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>გაუქმება</Button>
          <Button onClick={save} disabled={saving || !!status || nCards === 0}>
            {saving ? "ინახება…" : `შენახვა — ${nCards} ბარათი`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
