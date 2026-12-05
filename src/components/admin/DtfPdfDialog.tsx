import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Printer } from "lucide-react";
import { addImageToDtf, SHEET_MAX_LENGTH_CM, SHEET_WIDTH_CM } from "@/lib/dtf/dtf";
import { coverage, openPdf, removeWhiteBackground, renderPage, splitPage, wholePage, type Piece, type RenderedPage } from "@/lib/dtf/pdfSplit";

// „PDF → DTF რიგი" (2026-12-05): one PDF with many walk-in / Messenger orders →
// every separate design becomes a queue item at its real size. Staff can untick
// pieces, set quantities and a client / note label, or take whole pages.

const CHECKER = "repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%) 50% / 12px 12px";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: File | null;
  onAdded?: () => void;
}

interface Row extends Piece {
  key: string;
  on: boolean;
  qty: number;
}

export default function DtfPdfDialog({ open, onOpenChange, file, onAdded }: Props) {
  const { toast } = useToast();
  const [pages, setPages] = useState<RenderedPage[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [gapMm, setGapMm] = useState(6);
  const [split, setSplit] = useState(true);
  const [whiteBg, setWhiteBg] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const raw = useRef<RenderedPage[]>([]); // untouched renders (white-bg removal works on copies)
  // pages fully covered = saved with a white page background. Only THESE get the
  // white-background removal: on a transparent page a white logo would be erased.
  const opaque = useRef<boolean[]>([]);
  const [nOpaque, setNOpaque] = useState(0);

  // 1) open + render every page
  useEffect(() => {
    if (!open || !file) return;
    let cancelled = false;
    setPages([]);
    setRows([]);
    setLabel(file.name.replace(/\.pdf$/i, ""));
    (async () => {
      try {
        setStatus("PDF იხსნება…");
        const doc = await openPdf(file);
        const out: RenderedPage[] = [];
        for (let p = 1; p <= doc.numPages; p++) {
          if (cancelled) return;
          setStatus(`გვერდი ${p} / ${doc.numPages}…`);
          out.push(await renderPage(doc, p));
        }
        doc.destroy?.();
        if (cancelled) return;
        raw.current = out;
        opaque.current = out.map((rp) => coverage(rp.canvas) > 0.97);
        const n = opaque.current.filter(Boolean).length;
        setNOpaque(n);
        setWhiteBg(n > 0);
        setPages(out);
        setStatus(null);
      } catch (e) {
        if (!cancelled) {
          setStatus(null);
          toast({ title: "PDF ვერ გაიხსნა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, file, toast]);

  // 2) split (re-runs on options)
  useEffect(() => {
    if (!raw.current.length || !pages.length) return;
    let cancelled = false;
    setStatus("ნახატები იძებნება…");
    const t = setTimeout(() => {
      const next: Row[] = [];
      for (const [pi, rp] of raw.current.entries()) {
        let src = rp;
        if (whiteBg && opaque.current[pi]) {
          const c = document.createElement("canvas");
          c.width = rp.canvas.width;
          c.height = rp.canvas.height;
          c.getContext("2d")!.drawImage(rp.canvas, 0, 0);
          src = { ...rp, canvas: removeWhiteBackground(c) };
        }
        const found = split ? splitPage(src, gapMm) : [wholePage(src)].filter(Boolean) as Piece[];
        for (const pc of found) next.push({ ...pc, key: `${pc.page}-${pc.index}`, on: true, qty: 1 });
      }
      if (!cancelled) {
        setRows(next);
        setStatus(null);
      }
    }, 30);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [pages, split, gapMm, whiteBg]);

  const chosen = useMemo(() => rows.filter((r) => r.on), [rows]);

  async function save() {
    setSaving(true);
    let ok = 0;
    try {
      for (const r of chosen) {
        setStatus(`იტვირთება ${ok + 1} / ${chosen.length}…`);
        let w = r.wCm;
        // anything wider than the film or longer than 1 m is scaled to fit
        if (w > SHEET_WIDTH_CM) w = SHEET_WIDTH_CM;
        if ((w * r.hCm) / r.wCm > SHEET_MAX_LENGTH_CM) w = (SHEET_MAX_LENGTH_CM * r.wCm) / r.hCm;
        const name = `${label.trim() || "PDF"} · გვ.${r.page}${split ? ` #${r.index}` : ""}`;
        await addImageToDtf({ canvas: r.canvas, source: "upload", label: name, widthCm: Math.round(w * 100) / 100, qty: r.qty, notes: "PDF-იდან" });
        ok++;
      }
      toast({ title: `${ok} ნახატი დაემატა DTF რიგში ✓` });
      onAdded?.();
      onOpenChange(false);
    } catch (e) {
      toast({ title: `შეცდომა (${ok} დაემატა)`, description: e instanceof Error ? e.message : String(e), variant: "destructive" });
      if (ok) onAdded?.();
    } finally {
      setSaving(false);
      setStatus(null);
    }
  }

  const setRow = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-4xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>PDF → DTF რიგი{file ? ` · ${file.name}` : ""}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-4 text-xs">
          <label className="space-y-1 flex-1 min-w-[200px]">
            <span>კლიენტი / შენიშვნა (ყველა ნახატს მიეწერება)</span>
            <Input value={label} onChange={(e) => setLabel(e.target.value.slice(0, 80))} className="h-9" />
          </label>
          <label className="flex items-center gap-2 pb-2">
            <Switch checked={split} onCheckedChange={setSplit} />
            ნახატებად დაშლა
          </label>
          {split && (
            <label className="space-y-1">
              <span>ერთ ნახატად ითვლება, თუ დაშორება &lt;</span>
              <div className="flex items-center gap-1">
                <Input type="number" min="1" max="50" className="h-9 w-16" value={gapMm}
                  onChange={(e) => setGapMm(Math.max(1, Math.min(50, Number(e.target.value) || 6)))} />
                მმ
              </div>
            </label>
          )}
          {nOpaque > 0 && (
            <label className="flex items-center gap-2 pb-2" title="ეს გვერდები თეთრი ფონით არის შენახული; გამჭვირვალე გვერდებს არ ეხება">
              <Switch checked={whiteBg} onCheckedChange={setWhiteBg} />
              თეთრი ფონის მოხსნა ({nOpaque} გვ.)
            </label>
          )}
        </div>

        {status && <p className="text-sm text-muted-foreground">{status}</p>}
        {!status && pages.length > 0 && rows.length === 0 && (
          <p className="text-sm text-destructive">ნახატი ვერ მოიძებნა — გამორთე „ნახატებად დაშლა" (მთლიანი გვერდები დაემატება).</p>
        )}

        {rows.length > 0 && (
          <>
            <div className="flex items-center gap-3 text-xs">
              <span>ნაპოვნია {rows.length}, მონიშნულია {chosen.length}</span>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, on: true })))}>ყველა</Button>
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, on: false })))}>არცერთი</Button>
            </div>
            <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 md:grid-cols-4">
              {rows.map((r) => (
                <div key={r.key} className={`rounded-md border p-2 space-y-1 ${r.on ? "border-primary" : "border-border opacity-50"}`}>
                  <button type="button" className="block w-full" onClick={() => setRow(r.key, { on: !r.on })}>
                    <div className="h-28 rounded flex items-center justify-center overflow-hidden" style={{ background: CHECKER }}>
                      <img src={r.thumb} alt="" className="max-h-full max-w-full object-contain" />
                    </div>
                  </button>
                  <div className="text-[11px] text-muted-foreground">
                    გვ.{r.page}{split ? ` #${r.index}` : ""} · {r.wCm.toFixed(1)}×{r.hCm.toFixed(1)} სმ
                    {r.wCm > SHEET_WIDTH_CM && <span className="text-destructive"> · 28 სმ-მდე დაპატარავდება</span>}
                  </div>
                  <label className="flex items-center gap-1 text-[11px]">
                    ცალი
                    <Input type="number" min="1" max="500" className="h-7 w-16" value={r.qty}
                      onChange={(e) => setRow(r.key, { qty: Math.max(1, Math.min(500, Math.round(Number(e.target.value) || 1))) })} />
                  </label>
                </div>
              ))}
            </div>
          </>
        )}

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>გაუქმება</Button>
          <Button onClick={save} disabled={saving || !!status || chosen.length === 0} className="gap-1.5">
            <Printer className="h-4 w-4" />
            {saving ? "იტვირთება…" : `DTF რიგში (${chosen.length})`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
