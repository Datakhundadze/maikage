import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Printer, Sparkles } from "lucide-react";
import { aiCleanPhoto, autoCleanPhoto } from "@/lib/printPackage/buildPrintPackage";
import { MIN_GOOD_DPI, SHEET_MAX_LENGTH_CM, SHEET_WIDTH_CM, addImageToDtf, trimTransparent, type DtfSource } from "@/lib/dtf/dtf";

// „DTF რიგში დამატება" (2026-12-02) — one image from anywhere into the DTF
// queue: a file from a flash drive / phone / another PC (PNG, JPG, WEBP), or a
// photo a customer sent on Messenger / Instagram / WhatsApp. Same background
// options as the order print package: as is, solid background removed (free,
// in the browser), or AI cut-out (one paid GPT call, only on click).

const CHECKER = "repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%) 50% / 16px 16px";

type Mode = "original" | "auto" | "ai";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A local file … */
  file?: File | null;
  /** … or an already reachable URL (signed storage URL). */
  url?: string | null;
  source: DtfSource;
  defaultLabel?: string;
  /** Shown in the title, e.g. "2 / 5" when several files were picked. */
  counter?: string;
  onAdded?: () => void;
  /** Sketch card (2026-12-05): print width / qty from the card, item linked to the job. */
  defaultWidthCm?: number;
  defaultQty?: number;
  jobId?: string | null;
  jobPart?: string | null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("სურათი ვერ ჩაიტვირთა"));
    img.src = src;
  });
}

/** Does the image have any (partly) transparent pixel? Sampled, cheap. */
function hasTransparency(img: HTMLImageElement): boolean {
  const s = Math.min(1, 400 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * s));
  c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

export default function DtfAddImageDialog({ open, onOpenChange, file, url, source, defaultLabel, counter, onAdded, defaultWidthCm, defaultQty, jobId, jobPart }: Props) {
  const { toast } = useToast();
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [transparent, setTransparent] = useState(false);
  const [autoUrl, setAutoUrl] = useState<string | null>(null);
  const [autoColor, setAutoColor] = useState<string | null>(null);
  const [aiUrl, setAiUrl] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("original");
  const [analyzing, setAnalyzing] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [label, setLabel] = useState("");
  const [widthCm, setWidthCm] = useState(20);
  const [qty, setQty] = useState(1);

  // load + analyse once per opening
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const created: string[] = [];
    const src = file ? URL.createObjectURL(file) : url ?? null;
    if (file && src) created.push(src);
    setSrcUrl(src);
    setAutoUrl(null);
    setAutoColor(null);
    setAiUrl(null);
    setMode("original");
    setQty(defaultQty ?? 1);
    setLabel(defaultLabel ?? (file ? file.name.replace(/\.[^.]+$/, "") : ""));
    if (!src) return;
    (async () => {
      setAnalyzing(true);
      try {
        const img = await loadImage(src);
        if (cancelled) return;
        setNatural({ w: img.naturalWidth, h: img.naturalHeight });
        const tr = hasTransparency(img);
        setTransparent(tr);
        // default print width: real size at 300 DPI, capped to the sheet / 25 cm for photos
        const at300 = (img.naturalWidth / 300) * 2.54;
        const k = img.naturalHeight / img.naturalWidth;
        let w = Math.min(at300, tr ? SHEET_WIDTH_CM : 25);
        if (w * k > SHEET_MAX_LENGTH_CM) w = SHEET_MAX_LENGTH_CM / k;
        setWidthCm(defaultWidthCm ? Math.min(defaultWidthCm, SHEET_WIDTH_CM) : Math.round(w * 10) / 10);
        if (!tr) {
          const auto = await autoCleanPhoto(src);
          if (cancelled) {
            if (auto) URL.revokeObjectURL(auto.url);
            return;
          }
          if (auto) {
            created.push(auto.url);
            setAutoUrl(auto.url);
            setAutoColor(auto.color);
            setMode("auto");
          }
        }
      } catch (e) {
        if (!cancelled) toast({ title: "სურათი ვერ ჩაიტვირთა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
      } finally {
        if (!cancelled) setAnalyzing(false);
      }
    })();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [open, file, url, defaultLabel, defaultWidthCm, defaultQty, toast]);

  const chosenUrl = mode === "ai" ? aiUrl : mode === "auto" ? autoUrl : srcUrl;

  // the artwork that will be printed = chosen version with transparent borders trimmed
  const [art, setArt] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    if (!chosenUrl) return setArt(null);
    let cancelled = false;
    (async () => {
      try {
        const img = await loadImage(chosenUrl);
        const c = document.createElement("canvas");
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext("2d")!.drawImage(img, 0, 0);
        const t = trimTransparent(c);
        if (!cancelled) setArt({ w: t.width, h: t.height });
      } catch {
        if (!cancelled) setArt(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chosenUrl]);

  const aspect = art ? art.h / art.w : natural ? natural.h / natural.w : 1;
  const heightCm = Math.round(widthCm * aspect * 10) / 10;
  const dpi = useMemo(() => (art && widthCm > 0 ? Math.round(art.w / (widthCm / 2.54)) : null), [art, widthCm]);

  async function runAi() {
    if (!srcUrl) return;
    setAiBusy(true);
    try {
      setAiUrl(await aiCleanPhoto(srcUrl));
      setMode("ai");
    } catch (e) {
      toast({ title: "AI-მ ფონი ვერ მოხსნა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setAiBusy(false);
    }
  }

  async function save() {
    if (!chosenUrl || !(widthCm > 0)) return;
    setSaving(true);
    try {
      const img = await loadImage(chosenUrl);
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d")!.drawImage(img, 0, 0);
      const art = trimTransparent(c);
      const notes = [
        mode === "auto" ? `ერთფეროვანი ფონი მოხსნილი (${autoColor ?? "?"})` : mode === "ai" ? "ფონი მოხსნილი AI-ით" : !transparent ? "ფონი არ მოხსნილა — მთელი ოთხკუთხედი დაიბეჭდება" : null,
      ].filter(Boolean).join("; ");
      await addImageToDtf({ canvas: art, source, label: label.trim(), widthCm, qty, notes: notes || null, jobId, jobPart });
      toast({ title: "DTF რიგში დაემატა ✓", description: `${label.trim() || "ფაილი"} · ${widthCm}×${heightCm} სმ · ${qty} ცალი` });
      onAdded?.();
      onOpenChange(false);
    } catch (e) {
      toast({ title: "ვერ დაემატა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  const tile = (m: Mode, title: string, src: string | null) => (
    <button
      type="button"
      disabled={!src}
      onClick={() => setMode(m)}
      className={`space-y-1 text-left rounded-lg border-2 p-1 transition ${mode === m ? "border-primary" : "border-transparent"} disabled:opacity-40`}
    >
      <div className="w-32 h-32 rounded overflow-hidden flex items-center justify-center" style={{ background: CHECKER }}>
        {src ? <img src={src} alt={title} className="max-w-full max-h-full object-contain" /> : <span className="text-[10px] text-muted-foreground">—</span>}
      </div>
      <p className="text-[11px] leading-tight">{title}</p>
    </button>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>DTF რიგში დამატება{counter ? ` · ${counter}` : ""}</DialogTitle>
        </DialogHeader>
        {analyzing ? (
          <p className="text-sm text-muted-foreground">სურათი მოწმდება…</p>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium mb-2">ფონი</p>
              <div className="flex gap-2 flex-wrap items-start">
                {tile("original", transparent ? "როგორც არის (გამჭვირვალე)" : "როგორც არის (ფონით)", srcUrl)}
                {!transparent && tile("auto", autoUrl ? "ერთფეროვანი ფონი მოხსნილი" : "ერთფეროვანი ფონი არ აქვს", autoUrl)}
                {!transparent && tile("ai", "AI-ით მოხსნილი", aiUrl)}
                {!transparent && (
                  <Button size="sm" variant="outline" className="h-8 text-xs gap-1 self-center" disabled={aiBusy || saving} onClick={runAi}>
                    <Sparkles className="h-3 w-3" />
                    {aiBusy ? "მუშავდება…" : aiUrl ? "AI თავიდან" : "ფონის მოხსნა AI-ით"}
                  </Button>
                )}
              </div>
              {!transparent && mode === "original" && (
                <p className="text-xs text-amber-600 mt-2">ფონი არ არის მოხსნილი — დაიბეჭდება მთელი ოთხკუთხედი, ფონის ჩათვლით.</p>
              )}
              {!transparent && <p className="text-xs text-muted-foreground mt-1">AI ღილაკი ერთ GPT გამოძახებას ხარჯავს.</p>}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs space-y-1 flex-1 min-w-[200px]">
                <span>კლიენტი / შენიშვნა</span>
                <Input value={label} onChange={(e) => setLabel(e.target.value.slice(0, 120))} placeholder="მაგ.: გიორგი, 599…, ინსტაგრამი" className="h-9" />
              </label>
              <label className="text-xs space-y-1">
                <span>სიგანე, სმ</span>
                <Input type="number" min="1" max={SHEET_WIDTH_CM} step="0.5" className="h-9 w-24" value={widthCm}
                  onChange={(e) => {
                    let w = Math.max(0, Math.min(SHEET_WIDTH_CM, Number(e.target.value) || 0));
                    if (w * aspect > SHEET_MAX_LENGTH_CM) w = SHEET_MAX_LENGTH_CM / aspect;
                    setWidthCm(Math.round(w * 10) / 10);
                  }} />
              </label>
              <div className="text-xs pb-2 text-muted-foreground">× {heightCm} სმ</div>
              <label className="text-xs space-y-1">
                <span>ცალი</span>
                <Input type="number" min="1" max="500" className="h-9 w-20" value={qty}
                  onChange={(e) => setQty(Math.max(1, Math.min(500, Math.round(Number(e.target.value) || 1))))} />
              </label>
            </div>
            {dpi != null && (
              <p className={`text-xs ${dpi < MIN_GOOD_DPI ? "text-destructive" : "text-muted-foreground"}`}>
                ხარისხი ამ ზომაზე: {dpi} DPI{dpi < MIN_GOOD_DPI ? " — დაბალია, შეიძლება გაბუნდოვანდეს. შეამცირე ზომა ან მოითხოვე უკეთესი ფაილი." : ""}
              </p>
            )}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            გამოტოვება
          </Button>
          <Button onClick={save} disabled={analyzing || saving || aiBusy || !chosenUrl || !(widthCm > 0)} className="gap-1.5">
            <Printer className="h-4 w-4" />
            {saving ? "იტვირთება…" : "DTF რიგში"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
