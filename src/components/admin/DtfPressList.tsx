import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import type { DtfSheet } from "@/lib/dtf/dtf";
import { loadPressList, type PressList, type PressSheet } from "@/lib/dtf/pressList";

// „პრესის სია" (2026-12-07): for the press operator — every print of the chosen
// sheets with its garment, colour, size and side, grouped per order / sketch
// card, plus a numbered map of each sheet to find the print on the film.

const CHECKER = "repeating-conic-gradient(#8f96a0 0% 25%, #a7adb6 0% 50%) 50% / 10px 10px";
const MAP_W = 230; // px for 28 cm

function SheetMap({ ps }: { ps: PressSheet }) {
  const s = ps.sheet;
  const k = MAP_W / Number(s.width_cm || 28);
  const h = Math.max(40, Number(s.length_cm) * k);
  return (
    <div className="press-avoid inline-block align-top mr-4 mb-4">
      <p className="text-xs font-medium mb-1">{s.name || "ფურცელი"} · {Number(s.length_cm)} სმ</p>
      <div className="relative border border-border" style={{ width: MAP_W, height: h, background: CHECKER }}>
        {ps.marks.map(({ p, no, thumb }, i) => {
          const rot = Number(p.rotation) || 0;
          const turned = !p.img_w_cm && (rot === 90 || rot === 270);
          const iw = (p.img_w_cm ?? (turned ? p.h_cm : p.w_cm)) * k;
          const ih = (p.img_h_cm ?? (turned ? p.w_cm : p.h_cm)) * k;
          return (
            <div key={i} className="absolute" style={{ left: p.x_cm * k, top: p.y_cm * k, width: p.w_cm * k, height: p.h_cm * k, outline: "1px solid rgba(0,0,0,.25)" }}>
              {thumb && (
                <img src={thumb} alt="" className="absolute max-w-none" style={{
                  width: iw, height: ih, left: (p.w_cm * k - iw) / 2, top: (p.h_cm * k - ih) / 2,
                  transform: `rotate(${rot}deg)`, objectFit: "fill",
                }} />
              )}
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black text-white text-[10px] font-bold leading-none px-1.5 py-1 shadow">
                {no}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  sheets: DtfSheet[];
  title: string;
}

export default function DtfPressList({ open, onOpenChange, sheets, title }: Props) {
  const [data, setData] = useState<PressList | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setData(null);
    setErr(null);
    loadPressList(sheets).then(setData).catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [open, sheets]);

  function print() {
    const w = window.open("", "_blank");
    if (!w || !body.current) return;
    const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')].map((n) => n.outerHTML).join("\n");
    w.document.write(`<!doctype html><html lang="ka"><head><meta charset="utf-8"><title>${title}</title>${styles}
<style>body{background:#fff;color:#111;padding:16px}.press-avoid{break-inside:avoid}@page{size:A4;margin:10mm}</style></head>
<body><h1 style="font-size:18px;font-weight:700;margin-bottom:8px">${title}</h1>${body.current.innerHTML}</body></html>`);
    w.document.close();
    // wait for the images, then print
    const imgs = [...w.document.images];
    Promise.all(imgs.map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = im.onerror = () => r(null); }))))
      .then(() => { w.focus(); w.print(); });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[92vh] overflow-y-auto bg-white text-neutral-900">
        <DialogHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <DialogTitle>{title}</DialogTitle>
          <Button size="sm" variant="outline" className="gap-1 mr-8" onClick={print} disabled={!data}>
            <Printer className="h-4 w-4" /> ამობეჭდვა
          </Button>
        </DialogHeader>

        {err && <p className="text-sm text-destructive">ვერ ჩაიტვირთა: {err}</p>}
        {!data && !err && <p className="text-sm text-neutral-500">იტვირთება…</p>}

        {data && (
          <div ref={body} className="space-y-4 text-sm">
            <p className="text-neutral-600">
              {data.sheets.length} ფურცელი · {data.totalPrints} პრინტი · {data.groups.length} შეკვეთა/ესკიზი.
              ნომერი ფურცლის რუკაზე = ნომერი სიაში.
            </p>

            <div>{data.sheets.map((ps) => <SheetMap key={ps.sheet.id} ps={ps} />)}</div>

            {data.groups.map((g) => (
              <div key={g.key} className="press-avoid rounded-lg border border-neutral-300 p-3">
                <div className="flex gap-3">
                  {g.images.length > 0 && (
                    <div className="flex gap-2 shrink-0">
                      {g.images.map((im, i) => (
                        <figure key={i} className="w-36">
                          <img src={im.url} alt="" className="w-36 rounded border border-neutral-200 bg-white object-contain" />
                          {im.caption && <figcaption className="text-[11px] text-center text-neutral-500">{im.caption}</figcaption>}
                        </figure>
                      ))}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold">
                      {g.title}{g.color ? ` · ${g.color}` : ""}
                    </p>
                    {g.sizes && <p><span className="text-neutral-500">ზომები:</span> <b>{g.sizes}</b>{g.qty ? ` · სულ ${g.qty}` : ""}</p>}
                    {g.client && <p><span className="text-neutral-500">კლიენტი:</span> {g.client}</p>}
                    {g.notes && <p className="text-neutral-700"><span className="text-neutral-500">შენიშვნა:</span> {g.notes}</p>}

                    <table className="mt-2 w-full border-collapse text-[13px]">
                      <thead>
                        <tr className="text-left text-neutral-500 border-b border-neutral-200">
                          <th className="py-1 pr-2 w-10">№</th>
                          <th className="py-1 pr-2 w-14">პრინტი</th>
                          <th className="py-1 pr-2">სად</th>
                          <th className="py-1 pr-2">ზომა / რაოდენობა</th>
                          <th className="py-1 pr-2">პრინტის ზომა</th>
                          <th className="py-1">ფურცელი</th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.prints.map((p) => (
                          <tr key={p.item.id} className="border-b border-neutral-100 align-middle">
                            <td className="py-1 pr-2">
                              <span className="inline-block rounded-full bg-black text-white text-[11px] font-bold px-2 py-0.5">{p.no}</span>
                            </td>
                            <td className="py-1 pr-2">
                              <span className="w-12 h-12 rounded inline-flex items-center justify-center overflow-hidden" style={{ background: CHECKER }}>
                                {p.thumb && <img src={p.thumb} alt="" className="max-w-full max-h-full object-contain" />}
                              </span>
                            </td>
                            <td className="py-1 pr-2"><b>{p.side}</b>{p.placement ? <span className="text-neutral-600"> · {p.placement}</span> : null}</td>
                            <td className="py-1 pr-2">{p.sizes ?? "—"}</td>
                            <td className="py-1 pr-2 whitespace-nowrap">{p.item.width_cm} × {p.item.height_cm} სმ</td>
                            <td className="py-1 text-neutral-600">{p.sheetNames.join(", ")}{p.copies !== p.item.qty ? ` (${p.copies} ც.)` : ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
