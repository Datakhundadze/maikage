import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Lock, RotateCw, Trash2, Unlock, ZoomIn, ZoomOut } from "lucide-react";
import { MIN_GOOD_DPI, SHEET_MAX_LENGTH_CM, SHEET_WIDTH_CM, type DtfItem, type DtfPlacement, type PackedSheet } from "@/lib/dtf/dtf";

// „მინი ქორელი" sheet editor (2026-12-04, v3 — owner feedback): fixed
// 28 × 100 cm board. A selected copy works like in Corel:
//   • drag to move, arrow keys = 1 mm (Shift = 1 cm), Delete removes;
//   • 8 handles: corners = resize keeping proportions, 4 sides = stretch one side
//     (the opposite side stays put);
//   • round handle above = free rotation (snaps to 0/90/180/270 within 4°,
//     Shift = 15° steps); panel: X / Y / width / height (lock) / angle.
// Geometry: each copy = image (iw × ih, cm) rotated by `angle` around its centre;
// the layout stores the axis-aligned bounding box (x/y/w/h, used for overlaps
// and by the printing-PC agent) plus img_w_cm / img_h_cm / rotation.

const CHECKER = "repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%) 50% / 12px 12px";
const r1 = (v: number) => Math.round(v * 10) / 10;
const rad = (deg: number) => (deg * Math.PI) / 180;
const norm = (deg: number) => ((Math.round(deg) % 360) + 360) % 360;

interface Geo { cx: number; cy: number; iw: number; ih: number; a: number }

function toGeo(p: DtfPlacement): Geo {
  const a = norm(p.rotation || 0);
  let iw: number, ih: number;
  if (p.img_w_cm && p.img_h_cm) {
    iw = p.img_w_cm;
    ih = p.img_h_cm;
  } else {
    const turned = a === 90 || a === 270; // legacy: w/h is the box after a 90° step
    iw = turned ? p.h_cm : p.w_cm;
    ih = turned ? p.w_cm : p.h_cm;
  }
  return { cx: p.x_cm + p.w_cm / 2, cy: p.y_cm + p.h_cm / 2, iw, ih, a };
}

function bbox(g: Pick<Geo, "iw" | "ih" | "a">) {
  const c = Math.abs(Math.cos(rad(g.a))), s = Math.abs(Math.sin(rad(g.a)));
  return { w: g.iw * c + g.ih * s, h: g.iw * s + g.ih * c };
}

/** Keep the bounding box on the board (moves the centre only). */
function clampGeo(g: Geo): Geo {
  const b = bbox(g);
  const cx = Math.min(Math.max(g.cx, b.w / 2), Math.max(b.w / 2, SHEET_WIDTH_CM - b.w / 2));
  const cy = Math.min(Math.max(g.cy, b.h / 2), Math.max(b.h / 2, SHEET_MAX_LENGTH_CM - b.h / 2));
  return { ...g, cx, cy };
}

function fromGeo(p: DtfPlacement, g: Geo): DtfPlacement {
  const b = bbox(g);
  return {
    ...p,
    x_cm: r1(g.cx - b.w / 2),
    y_cm: r1(g.cy - b.h / 2),
    w_cm: r1(b.w),
    h_cm: r1(b.h),
    rotation: norm(g.a),
    img_w_cm: r1(g.iw),
    img_h_cm: r1(g.ih),
  };
}

function sheetLength(placements: DtfPlacement[]): number {
  return r1(placements.reduce((m, p) => Math.max(m, p.y_cm + p.h_cm), 0));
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

// sx/sy = which side the handle is on (−1 left/top, 0 none, 1 right/bottom)
type Drag =
  | { kind: "move"; i: number; px: number; py: number; g: Geo }
  | { kind: "size"; i: number; px: number; py: number; g: Geo; sx: number; sy: number }
  | { kind: "rotate"; i: number; g: Geo }
  | null;

const HANDLES: { sx: number; sy: number; cursor: string; title: string }[] = [
  { sx: -1, sy: -1, cursor: "nwse-resize", title: "ზომა პროპორციით" },
  { sx: 1, sy: -1, cursor: "nesw-resize", title: "ზომა პროპორციით" },
  { sx: 1, sy: 1, cursor: "nwse-resize", title: "ზომა პროპორციით" },
  { sx: -1, sy: 1, cursor: "nesw-resize", title: "ზომა პროპორციით" },
  { sx: 0, sy: -1, cursor: "ns-resize", title: "მხოლოდ სიმაღლე (ზემოდან)" },
  { sx: 0, sy: 1, cursor: "ns-resize", title: "მხოლოდ სიმაღლე (ქვემოდან)" },
  { sx: -1, sy: 0, cursor: "ew-resize", title: "მხოლოდ სიგანე (მარცხნიდან)" },
  { sx: 1, sy: 0, cursor: "ew-resize", title: "მხოლოდ სიგანე (მარჯვნიდან)" },
];

export default function DtfSheetEditor({ index, sheet, urls, items, gapMm, onChange, onBlockingChange }: Props) {
  const [scale, setScale] = useState(7); // px per cm — the whole 1 m board fits on screen
  const [lock, setLock] = useState(true);
  const [sel, setSel] = useState<number | null>(null);
  const drag = useRef<Drag>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const P = sheet.placements;
  const gap = gapMm / 10;

  const commit = (placements: DtfPlacement[]) => onChange({ placements, length_cm: sheetLength(placements) });
  const setGeo = (i: number, g: Geo) => commit(P.map((p, k) => (k === i ? fromGeo(p, clampGeo(g)) : p)));

  const problems = useMemo(() => {
    const out: Record<number, string> = {};
    P.forEach((a, i) => {
      if (a.x_cm < -0.05 || a.x_cm + a.w_cm > SHEET_WIDTH_CM + 0.05 || a.y_cm < -0.05 || a.y_cm + a.h_cm > SHEET_MAX_LENGTH_CM + 0.05) {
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
        const g = toGeo(a);
        const dpiW = it.width_px / (g.iw / 2.54);
        const dpi = it.height_px ? Math.min(dpiW, it.height_px / (g.ih / 2.54)) : dpiW;
        if (dpi < MIN_GOOD_DPI - 0.5) out[i] = `${Math.round(dpi)} DPI — ბუნდოვანი იქნება`;
      }
    });
    return out;
  }, [P, gap, gapMm, items]);

  const blocking = useMemo(() => Object.values(problems).filter((t) => !t.includes("DPI")).length, [problems]);
  useEffect(() => {
    onBlockingChange?.(blocking);
  }, [blocking, onBlockingChange]);

  /** pointer position on the board, cm */
  function boardPos(e: { clientX: number; clientY: number }) {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }

  function start(e: React.PointerEvent, i: number, d: Exclude<Drag, null>) {
    e.preventDefault();
    e.stopPropagation();
    setSel(i);
    drag.current = d;
    boxRef.current?.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const pos = boardPos(e);
    if (d.kind === "move") {
      setGeo(d.i, { ...d.g, cx: r1(d.g.cx + pos.x - d.px), cy: r1(d.g.cy + pos.y - d.py) });
    } else if (d.kind === "rotate") {
      // the handle sits above the top edge → 0° when the pointer is straight above the centre
      let a = (Math.atan2(pos.y - d.g.cy, pos.x - d.g.cx) * 180) / Math.PI + 90;
      if (e.shiftKey) a = Math.round(a / 15) * 15;
      else {
        a = Math.round(a);
        const near = Math.round(a / 90) * 90;
        if (Math.abs(a - near) <= 4) a = near;
      }
      setGeo(d.i, { ...d.g, a: norm(a) });
    } else {
      const { g, sx, sy } = d;
      const dx = pos.x - d.px, dy = pos.y - d.py;
      const c = Math.cos(rad(g.a)), s = Math.sin(rad(g.a));
      const lx = dx * c + dy * s; // movement along the image's own axes
      const ly = -dx * s + dy * c;
      let iw = g.iw, ih = g.ih;
      if (sx !== 0 && sy !== 0) {
        // corner: one scale factor (projection on the corner direction)
        const f = 1 + (sx * lx * g.iw + sy * ly * g.ih) / (g.iw * g.iw + g.ih * g.ih);
        iw = g.iw * f;
        ih = g.ih * f;
      } else {
        if (sx !== 0) iw = g.iw + sx * lx;
        if (sy !== 0) ih = g.ih + sy * ly;
      }
      iw = Math.max(0.5, iw);
      ih = Math.max(0.5, ih);
      // the opposite side stays put: move the centre by half the growth along the axis
      const gx = (sx * (iw - g.iw)) / 2, gy = (sy * (ih - g.ih)) / 2;
      const cx = g.cx + gx * c - gy * s;
      const cy = g.cy + gx * s + gy * c;
      const b = bbox({ iw, ih, a: g.a });
      if (b.w > SHEET_WIDTH_CM + 0.01 || b.h > SHEET_MAX_LENGTH_CM + 0.01) return; // would not fit the board
      setGeo(d.i, { cx, cy, iw: r1(iw), ih: r1(ih), a: g.a });
    }
  }
  function onPointerUp() {
    drag.current = null;
  }

  useEffect(() => {
    if (sel == null) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const p = P[sel];
      if (!p) return;
      const g = toGeo(p);
      const step = e.shiftKey ? 1 : 0.1;
      if (e.key === "ArrowLeft") g.cx -= step;
      else if (e.key === "ArrowRight") g.cx += step;
      else if (e.key === "ArrowUp") g.cy -= step;
      else if (e.key === "ArrowDown") g.cy += step;
      else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        commit(P.filter((_, k) => k !== sel));
        setSel(null);
        return;
      } else if (e.key === "Escape") return setSel(null);
      else return;
      e.preventDefault();
      setGeo(sel, g);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, P]);

  const W = SHEET_WIDTH_CM * scale;
  const H = SHEET_MAX_LENGTH_CM * scale; // fixed 1 m board — it never grows or jumps while dragging
  const s = sel != null && P[sel] ? P[sel] : null;
  const sg = s ? toGeo(s) : null;
  const label = (p: DtfPlacement) => items[p.item_id]?.label || "—";
  const nProblems = Object.keys(problems).length;

  function setSize(iw: number, ih: number) {
    if (sel == null || !sg) return;
    const b = bbox({ iw, ih, a: sg.a });
    if (b.w <= SHEET_WIDTH_CM + 0.01 && b.h <= SHEET_MAX_LENGTH_CM + 0.01) setGeo(sel, { ...sg, iw, ih });
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>
          ფურცელი {index + 1} — {P.length} ცალი, <b className="text-foreground">{sheet.length_cm} სმ</b>
        </span>
        <Button size="icon" variant="ghost" className="h-6 w-6" title="დაპატარავება" onClick={() => setScale((v) => Math.max(4, v - 2))}>
          <ZoomOut className="h-3.5 w-3.5" />
        </Button>
        <Button size="icon" variant="ghost" className="h-6 w-6" title="გადიდება" onClick={() => setScale((v) => Math.min(40, v + 2))}>
          <ZoomIn className="h-3.5 w-3.5" />
        </Button>
        {nProblems > 0 && <span className="text-destructive">⚠ {nProblems} პრობლემა</span>}
      </div>

      <div
        ref={boxRef}
        className="relative border border-dashed border-border select-none touch-none"
        style={{ width: W, height: H, background: CHECKER }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerDown={() => setSel(null)}
      >
        <div className="absolute left-0 right-0 border-t border-primary/60 pointer-events-none" style={{ top: sheet.length_cm * scale }} />
        {P.map((p, i) => {
          const g = toGeo(p);
          const bad = problems[i];
          const isSel = sel === i;
          return (
            <div
              key={`${p.item_id}-${p.copy}-${i}`}
              className={`absolute cursor-move ${bad ? "outline outline-2 outline-destructive" : isSel ? "outline outline-2 outline-primary" : "outline outline-1 outline-primary/30"}`}
              style={{
                left: g.cx * scale,
                top: g.cy * scale,
                width: g.iw * scale,
                height: g.ih * scale,
                transform: `translate(-50%, -50%) rotate(${g.a}deg)`,
                zIndex: isSel ? 10 : 1,
              }}
              title={`${label(p)} · ${r1(g.iw)}×${r1(g.ih)} სმ${g.a ? ` · ${g.a}°` : ""}${bad ? ` · ${bad}` : ""}`}
              onPointerDown={(e) => {
                const pos = boardPos(e);
                start(e, i, { kind: "move", i, px: pos.x, py: pos.y, g });
              }}
            >
              {urls[p.file_path] && (
                <img src={urls[p.file_path]} alt="" draggable={false} className="absolute inset-0 h-full w-full max-w-none pointer-events-none" />
              )}
              {isSel && (
                <>
                  {/* rotation handle */}
                  <div className="absolute left-1/2 -top-6 h-6 w-px bg-primary pointer-events-none" />
                  <div
                    className="absolute left-1/2 -top-8 -ml-2 h-4 w-4 rounded-full bg-background border-2 border-primary cursor-grab"
                    title="მოტრიალება (Shift = 15°)"
                    onPointerDown={(e) => start(e, i, { kind: "rotate", i, g })}
                  />
                  {HANDLES.map((h) => (
                    <div
                      key={`${h.sx}${h.sy}`}
                      className={`absolute bg-primary border border-background rounded-sm ${h.sx && h.sy ? "h-3 w-3" : h.sx ? "h-5 w-2" : "h-2 w-5"}`}
                      style={{
                        left: h.sx === -1 ? 0 : h.sx === 1 ? "100%" : "50%",
                        top: h.sy === -1 ? 0 : h.sy === 1 ? "100%" : "50%",
                        transform: "translate(-50%, -50%)",
                        cursor: h.cursor,
                      }}
                      title={h.title}
                      onPointerDown={(e) => {
                        const pos = boardPos(e);
                        start(e, i, { kind: "size", i, px: pos.x, py: pos.y, g, sx: h.sx, sy: h.sy });
                      }}
                    />
                  ))}
                </>
              )}
            </div>
          );
        })}
      </div>

      {s && sg && sel != null ? (
        <div className="flex flex-wrap items-end gap-2 rounded-md border border-border p-2 text-xs" style={{ maxWidth: Math.max(W, 360) }}>
          <div className="w-full font-medium truncate">{label(s)}</div>
          <label className="space-y-0.5">
            <span>X, სმ</span>
            <Input type="number" step="0.1" className="h-8 w-[4.5rem]" value={s.x_cm}
              onChange={(e) => setGeo(sel, { ...sg, cx: (Number(e.target.value) || 0) + s.w_cm / 2 })} />
          </label>
          <label className="space-y-0.5">
            <span>Y, სმ</span>
            <Input type="number" step="0.1" className="h-8 w-[4.5rem]" value={s.y_cm}
              onChange={(e) => setGeo(sel, { ...sg, cy: (Number(e.target.value) || 0) + s.h_cm / 2 })} />
          </label>
          <label className="space-y-0.5">
            <span>სიგანე, სმ</span>
            <Input type="number" step="0.5" className="h-8 w-[4.5rem]" value={r1(sg.iw)}
              onChange={(e) => {
                const iw = Math.max(0.5, Number(e.target.value) || 0.5);
                setSize(iw, lock ? (iw * sg.ih) / sg.iw : sg.ih);
              }} />
          </label>
          <Button size="icon" variant={lock ? "secondary" : "outline"} className="h-8 w-8" onClick={() => setLock((v) => !v)}
            title={lock ? "პროპორცია ჩაკეტილია — დააჭირე, რომ სიგანე და სიმაღლე ცალ-ცალკე შეცვალო" : "პროპორცია თავისუფალია"}>
            {lock ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
          </Button>
          <label className="space-y-0.5">
            <span>სიმაღლე, სმ</span>
            <Input type="number" step="0.5" className="h-8 w-[4.5rem]" value={r1(sg.ih)}
              onChange={(e) => {
                const ih = Math.max(0.5, Number(e.target.value) || 0.5);
                setSize(lock ? (ih * sg.iw) / sg.ih : sg.iw, ih);
              }} />
          </label>
          <label className="space-y-0.5">
            <span>კუთხე, °</span>
            <Input type="number" step="1" className="h-8 w-16" value={sg.a}
              onChange={(e) => setGeo(sel, { ...sg, a: norm(Number(e.target.value) || 0) })} />
          </label>
          <Button size="sm" variant="outline" className="h-8 gap-1" onClick={() => setGeo(sel, { ...sg, a: norm(sg.a + 90) })}>
            <RotateCw className="h-3.5 w-3.5" /> 90°
          </Button>
          <Button size="sm" variant="ghost" className="h-8 gap-1 text-destructive" onClick={() => { commit(P.filter((_, k) => k !== sel)); setSel(null); }}>
            <Trash2 className="h-3.5 w-3.5" /> ამოღება
          </Button>
          {problems[sel] && <span className="w-full text-destructive">⚠ {problems[sel]}</span>}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground" style={{ maxWidth: Math.max(W, 260) }}>
          დააჭირე ნახატს: გადაიტანე მაუსით · კუთხეები = ზომა პროპორციით · გვერდები = გაწელვა ერთ მხარეს · მრგვალი სახელური ზემოთ = მოტრიალება (Shift = 15°) · ისრები = 1 მმ (Shift = 1 სმ) · Delete = ამოღება.
        </p>
      )}
    </div>
  );
}
