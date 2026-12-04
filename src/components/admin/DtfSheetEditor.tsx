import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lock, RotateCw, Trash2, Unlock, ZoomIn, ZoomOut } from "lucide-react";
import {
  MIN_GOOD_DPI,
  SHEET_MAX_LENGTH_CM,
  SHEET_WIDTH_CM,
  type DtfItem,
  type DtfPlacement,
  type DtfRotation,
  type PackedSheet,
} from "@/lib/dtf/dtf";

// „მინი ქორელი" sheet editor (2026-12-04): after „ჩალაგება" every copy on the
// fixed 28 × 100 cm board can be dragged, resized (corner = proportional,
// right / bottom edge = stretch one side only), rotated 90°, removed, or typed
// in exactly (x / y / width / height in cm, proportion lock). Arrow keys
// nudge the selected copy by 1 mm (Shift = 1 cm). Overlaps, copies that leave
// the sheet and low print resolution are outlined in red. The sheet length
// follows the lowest copy. Only this sheet's layout changes — the queue item
// keeps its own size.

const CHECKER = "repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%) 50% / 12px 12px";
const round1 = (v: number) => Math.round(v * 10) / 10;
const snap = (v: number) => Math.round(v * 10) / 10; // 1 mm grid

function sheetLength(placements: DtfPlacement[]): number {
  return round1(placements.reduce((m, p) => Math.max(m, p.y_cm + p.h_cm), 0));
}

interface Props {
  index: number;
  sheet: PackedSheet;
  urls: Record<string, string>;
  items: Record<string, DtfItem>;
  gapMm: number;
  onChange: (next: PackedSheet) => void;
  /** number of copies with a problem (overlap / off the sheet) — blocks sending */
  onBlockingChange?: (n: number) => void;
}

type DragKind = "move" | "resize" | "resizeW" | "resizeH";
type Drag = { kind: DragKind; i: number; sx: number; sy: number; orig: DtfPlacement } | null;

export default function DtfSheetEditor({ index, sheet, urls, items, gapMm, onChange, onBlockingChange }: Props) {
  const [scale, setScale] = useState(7); // px per cm — the whole 1 m board fits on screen
  const [lock, setLock] = useState(true);
  const [sel, setSel] = useState<number | null>(null);
  const drag = useRef<Drag>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const P = sheet.placements;
  const gap = gapMm / 10;

  const commit = (placements: DtfPlacement[]) => onChange({ placements, length_cm: sheetLength(placements) });
  const update = (i: number, patch: Partial<DtfPlacement>) => commit(P.map((p, k) => (k === i ? { ...p, ...patch } : p)));

  // problems: overlap (incl. gap), outside the sheet, resolution
  const problems = useMemo(() => {
    const out: Record<number, string> = {};
    P.forEach((a, i) => {
      if (a.x_cm < -0.01 || a.x_cm + a.w_cm > SHEET_WIDTH_CM + 0.01 || a.y_cm < -0.01 || a.y_cm + a.h_cm > SHEET_MAX_LENGTH_CM + 0.01) {
        out[i] = "ფურცლიდან გადის";
        return;
      }
      for (let j = 0; j < P.length; j++) {
        if (j === i) continue;
        const b = P[j];
        const g = gap - 0.01;
        if (a.x_cm < b.x_cm + b.w_cm + g && b.x_cm < a.x_cm + a.w_cm + g && a.y_cm < b.y_cm + b.h_cm + g && b.y_cm < a.y_cm + a.h_cm + g) {
          out[i] = gap > 0 ? `ეხება სხვას (დაშორება < ${gapMm} მმ)` : "ეხება სხვას";
          return;
        }
      }
      const it = items[a.item_id];
      if (it?.width_px) {
        const turned = a.rotation === 90 || a.rotation === 270;
        const srcW = turned ? a.h_cm : a.w_cm; // image size before rotation
        const srcH = turned ? a.w_cm : a.h_cm;
        const dpiW = it.width_px / (srcW / 2.54);
        const dpi = it.height_px ? Math.min(dpiW, it.height_px / (srcH / 2.54)) : dpiW;
        if (dpi < MIN_GOOD_DPI) out[i] = `${Math.round(dpi)} DPI — ბუნდოვანი იქნება`;
      }
    });
    return out;
  }, [P, gap, gapMm, items]);

  // overlaps / off-sheet block sending; low DPI only warns
  const blocking = useMemo(() => Object.values(problems).filter((t) => !t.includes("DPI")).length, [problems]);
  useEffect(() => {
    onBlockingChange?.(blocking);
  }, [blocking, onBlockingChange]);

  function onPointerDown(e: React.PointerEvent, i: number, kind: DragKind) {
    e.preventDefault();
    e.stopPropagation();
    setSel(i);
    drag.current = { kind, i, sx: e.clientX, sy: e.clientY, orig: { ...P[i] } };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / scale;
    const dy = (e.clientY - d.sy) / scale;
    const o = d.orig;
    if (d.kind === "move") {
      const x = Math.min(Math.max(0, snap(o.x_cm + dx)), Math.max(0, SHEET_WIDTH_CM - o.w_cm));
      const y = Math.min(Math.max(0, snap(o.y_cm + dy)), Math.max(0, SHEET_MAX_LENGTH_CM - o.h_cm));
      update(d.i, { x_cm: round1(x), y_cm: round1(y) });
    } else if (d.kind === "resizeW") {
      const w = Math.max(0.5, Math.min(o.w_cm + dx, SHEET_WIDTH_CM - o.x_cm));
      update(d.i, { w_cm: round1(w) });
    } else if (d.kind === "resizeH") {
      const h = Math.max(0.5, Math.min(o.h_cm + dy, SHEET_MAX_LENGTH_CM - o.y_cm));
      update(d.i, { h_cm: round1(h) });
    } else {
      const k = o.h_cm / o.w_cm;
      // project the pointer movement on the box diagonal → one scale factor (grow or shrink)
      const f = 1 + (dx * o.w_cm + dy * o.h_cm) / (o.w_cm * o.w_cm + o.h_cm * o.h_cm);
      let w = o.w_cm * f;
      w = Math.max(1, Math.min(w, SHEET_WIDTH_CM - o.x_cm, (SHEET_MAX_LENGTH_CM - o.y_cm) / k));
      update(d.i, { w_cm: round1(w), h_cm: round1(w * k) });
    }
  }
  function onPointerUp() {
    drag.current = null;
  }

  // keyboard nudge for the selected copy
  useEffect(() => {
    if (sel == null) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const step = e.shiftKey ? 1 : 0.1;
      const p = P[sel];
      if (!p) return;
      let { x_cm: x, y_cm: y } = p;
      if (e.key === "ArrowLeft") x -= step;
      else if (e.key === "ArrowRight") x += step;
      else if (e.key === "ArrowUp") y -= step;
      else if (e.key === "ArrowDown") y += step;
      else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        commit(P.filter((_, k) => k !== sel));
        setSel(null);
        return;
      } else if (e.key === "Escape") return setSel(null);
      else return;
      e.preventDefault();
      x = Math.min(Math.max(0, x), SHEET_WIDTH_CM - p.w_cm);
      y = Math.min(Math.max(0, y), SHEET_MAX_LENGTH_CM - p.h_cm);
      update(sel, { x_cm: round1(x), y_cm: round1(y) });
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, P]);

  function rotate(i: number) {
    const p = P[i];
    const w = p.h_cm, h = p.w_cm;
    const x = Math.min(p.x_cm, Math.max(0, SHEET_WIDTH_CM - w));
    update(i, { rotation: (((p.rotation + 90) % 360) as DtfRotation), w_cm: w, h_cm: h, x_cm: round1(x) });
  }

  const W = SHEET_WIDTH_CM * scale;
  const H = SHEET_MAX_LENGTH_CM * scale; // fixed 1 m board — it never grows or jumps while dragging
  const s = sel != null ? P[sel] : null;
  const label = (p: DtfPlacement) => items[p.item_id]?.label || "—";
  const nProblems = Object.keys(problems).length;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>
          ფურცელი {index + 1} — {P.length} ცალი, <b className="text-foreground">{sheet.length_cm} სმ</b>
        </span>
        <Button size="icon" variant="ghost" className="h-6 w-6" title="დაპატარავება" onClick={() => setScale((v) => Math.max(6, v - 3))}>
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <Button size="icon" variant="ghost" className="h-6 w-6" title="გადიდება" onClick={() => setScale((v) => Math.min(40, v + 3))}>
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        {nProblems > 0 && <span className="text-destructive">⚠ {nProblems} პრობლემა</span>}
      </div>

      <div
        ref={boxRef}
        className="relative border border-dashed border-border select-none touch-none overflow-hidden"
        style={{ width: W, height: H, background: CHECKER }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        onPointerDown={() => setSel(null)}
      >
        {/* end of the film used */}
        <div className="absolute left-0 right-0 border-t border-primary/60" style={{ top: sheet.length_cm * scale }} />
        {P.map((p, i) => {
          const turned = p.rotation === 90 || p.rotation === 270;
          const iw = (turned ? p.h_cm : p.w_cm) * scale;
          const ih = (turned ? p.w_cm : p.h_cm) * scale;
          const bad = problems[i];
          const isSel = sel === i;
          return (
            <div
              key={`${p.item_id}-${p.copy}-${i}`}
              className={`absolute cursor-move ${bad ? "outline outline-2 outline-destructive" : isSel ? "outline outline-2 outline-primary" : "outline outline-1 outline-primary/30"}`}
              style={{ left: p.x_cm * scale, top: p.y_cm * scale, width: p.w_cm * scale, height: p.h_cm * scale }}
              title={`${label(p)} · ${p.w_cm}×${p.h_cm} სმ${bad ? ` · ${bad}` : ""}`}
              onPointerDown={(e) => onPointerDown(e, i, "move")}
            >
              {urls[p.file_path] && (
                <img
                  src={urls[p.file_path]}
                  alt=""
                  draggable={false}
                  className="absolute max-w-none pointer-events-none"
                  style={{
                    width: iw,
                    height: ih,
                    left: (p.w_cm * scale - iw) / 2,
                    top: (p.h_cm * scale - ih) / 2,
                    transform: `rotate(${p.rotation}deg)`,
                  }}
                />
              )}
              {isSel && (
                <>
                  <div
                    className="absolute top-1/2 -right-1.5 -mt-2.5 h-5 w-2 rounded-sm bg-primary border border-background cursor-ew-resize"
                    onPointerDown={(e) => onPointerDown(e, i, "resizeW")}
                    title="მხოლოდ სიგანე (გაწელვა)"
                  />
                  <div
                    className="absolute left-1/2 -bottom-1.5 -ml-2.5 h-2 w-5 rounded-sm bg-primary border border-background cursor-ns-resize"
                    onPointerDown={(e) => onPointerDown(e, i, "resizeH")}
                    title="მხოლოდ სიმაღლე (გაწელვა)"
                  />
                  <div
                    className="absolute -right-1.5 -bottom-1.5 h-3 w-3 rounded-sm bg-primary border border-background cursor-nwse-resize"
                    onPointerDown={(e) => onPointerDown(e, i, "resize")}
                    title="ზომა (პროპორციით)"
                  />
                </>
              )}
            </div>
          );
        })}
      </div>

      {s && sel != null ? (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-border p-2 text-xs" style={{ maxWidth: Math.max(W, 340) }}>
          <div className="w-full font-medium truncate">{label(s)}</div>
          <label className="space-y-0.5">
            <span>X, სმ</span>
            <Input type="number" step="0.1" className="h-8 w-20" value={s.x_cm}
              onChange={(e) => update(sel, { x_cm: round1(Math.max(0, Math.min(SHEET_WIDTH_CM - s.w_cm, Number(e.target.value) || 0))) })} />
          </label>
          <label className="space-y-0.5">
            <span>Y, სმ</span>
            <Input type="number" step="0.1" className="h-8 w-20" value={s.y_cm}
              onChange={(e) => update(sel, { y_cm: round1(Math.max(0, Math.min(SHEET_MAX_LENGTH_CM - s.h_cm, Number(e.target.value) || 0))) })} />
          </label>
          <label className="space-y-0.5">
            <span>სიგანე, სმ</span>
            <Input type="number" step="0.5" className="h-8 w-20" value={s.w_cm}
              onChange={(e) => {
                const k = s.h_cm / s.w_cm;
                const w = Math.max(0.5, Math.min(SHEET_WIDTH_CM - s.x_cm, Number(e.target.value) || 0.5));
                update(sel, lock ? { w_cm: round1(w), h_cm: round1(w * k) } : { w_cm: round1(w) });
              }} />
          </label>
          <Button size="icon" variant={lock ? "secondary" : "outline"} className="h-8 w-8" onClick={() => setLock((v) => !v)}
            title={lock ? "პროპორცია ჩაკეტილია — დააჭირე, რომ სიგანე და სიმაღლე ცალ-ცალკე შეცვალო" : "პროპორცია თავისუფალია"}>
            {lock ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </Button>
          <label className="space-y-0.5">
            <span>სიმაღლე, სმ</span>
            <Input type="number" step="0.5" className="h-8 w-20" value={s.h_cm}
              onChange={(e) => {
                const k = s.w_cm / s.h_cm;
                const h = Math.max(0.5, Math.min(SHEET_MAX_LENGTH_CM - s.y_cm, Number(e.target.value) || 0.5));
                if (lock) {
                  const w = Math.min(h * k, SHEET_WIDTH_CM - s.x_cm);
                  update(sel, { w_cm: round1(w), h_cm: round1(w / k) });
                } else update(sel, { h_cm: round1(h) });
              }} />
          </label>
          <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => rotate(sel)}>
            <RotateCw className="h-3.5 w-3.5" /> 90°
          </Button>
          <Button size="sm" variant="ghost" className="h-8 gap-1 text-destructive" onClick={() => { commit(P.filter((_, k) => k !== sel)); setSel(null); }}>
            <Trash2 className="h-3.5 w-3.5" /> ფურცლიდან ამოღება
          </Button>
          {problems[sel] && <span className="w-full text-destructive">⚠ {problems[sel]}</span>}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground" style={{ maxWidth: W }}>
          დააჭირე ნახატს: გადაიტანე მაუსით · კუთხის კვადრატი = ზომა პროპორციით · მარჯვენა / ქვედა ზოლი = მხოლოდ სიგანე / სიმაღლე · ისრები = 1 მმ (Shift = 1 სმ) · Delete = ამოღება.
        </p>
      )}
    </div>
  );
}
