import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Check, FileText, Plus, Trash2 } from "lucide-react";
import { thumbPath, type DtfItem } from "@/lib/dtf/dtf";
import { PLACEMENT_LABEL, SIDE_LABEL, jobItems, jobTitle, jobUrls, listJobs, updateJob, type DtfJob } from "@/lib/dtf/sketch";
import DtfAddImageDialog from "@/components/admin/DtfAddImageDialog";
import DtfSketchDialog from "@/components/admin/DtfSketchDialog";

// „ესკიზები" (2026-12-05): one card per order from Keti's sketch PDF, so the
// press operator sees garment, colour, quality, sizes and the print size of
// every print, with the print files linked to the card.

const CHECKER = "repeating-conic-gradient(#e5e5e5 0% 25%, #ffffff 0% 50%) 50% / 10px 10px";
const ITEM_STATUS: Record<string, string> = { queued: "რიგშია", placed: "ფურცელზეა", printed: "დაიბეჭდა" };

interface Props {
  /** bump to reload (queue changed elsewhere on the page) */
  reloadKey?: number;
  /** a print was added to the queue */
  onQueueChanged?: () => void;
}

interface Attach { job: DtfJob; si: number; key: string; width: number; qty: number; label: string; file: File }

export default function DtfJobsSection({ reloadKey, onQueueChanged }: Props) {
  const { toast } = useToast();
  const [jobs, setJobs] = useState<DtfJob[]>([]);
  const [items, setItems] = useState<DtfItem[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [sketchFile, setSketchFile] = useState<File | null>(null);
  const [attach, setAttach] = useState<Attach | null>(null);
  const pdfRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLInputElement>(null);
  const target = useRef<Omit<Attach, "file"> | null>(null);

  const load = useCallback(async () => {
    try {
      const js = await listJobs();
      const its = await jobItems(js.map((j) => j.id));
      setJobs(js);
      setItems(its);
      setUrls(await jobUrls(js, its));
    } catch (e) {
      toast({ title: "ესკიზები ვერ ჩაიტვირთა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => { load(); }, [load, reloadKey]);

  async function setStatus(j: DtfJob, status: DtfJob["status"]) {
    try {
      await updateJob(j.id, { status });
      setJobs((js) => js.filter((x) => x.id !== j.id));
    } catch (e) {
      toast({ title: "ვერ შეინახა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    }
  }

  return (
    <div className="rounded-lg border border-border">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-border bg-muted/30">
        <span className="text-sm font-medium mr-auto">ესკიზები — {jobs.length} შეკვეთა</span>
        <input ref={pdfRef} type="file" accept="application/pdf,.pdf" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) setSketchFile(f); e.target.value = ""; }} />
        <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => pdfRef.current?.click()}>
          <FileText className="h-3.5 w-3.5" /> ესკიზის ატვირთვა (PDF)
        </Button>
      </div>
      <input ref={imgRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && target.current) setAttach({ ...target.current, file: f });
          e.target.value = "";
        }} />

      {loading ? (
        <p className="p-3 text-sm text-muted-foreground">იტვირთება…</p>
      ) : jobs.length === 0 ? (
        <p className="p-3 text-sm text-muted-foreground">ღია ესკიზი არ არის. ქეთის PDF ატვირთე — AI დაყოფს შეკვეთებად და პრინტის ზომებს თვითონ დაითვლის.</p>
      ) : (
        <div className="grid gap-3 p-3 md:grid-cols-2">
          {jobs.map((j) => {
            const mine = items.filter((i) => i.job_id === j.id);
            return (
              <div key={j.id} className="rounded-lg border border-border p-3 space-y-2 text-sm">
                <div className="flex gap-3">
                  {j.sketch_path && urls[j.sketch_path] ? (
                    <a href={urls[j.sketch_path]} target="_blank" rel="noreferrer" className="shrink-0">
                      <img src={urls[j.sketch_path]} alt="ესკიზი" className="w-40 rounded border border-border bg-white" />
                    </a>
                  ) : null}
                  <div className="min-w-0 space-y-1">
                    <p className="font-semibold">{jobTitle(j) || "შეკვეთა"}</p>
                    {j.sizes.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {j.sizes.map((s) => <Badge key={s.size} variant="secondary" className="text-xs">{s.size} × {s.qty}</Badge>)}
                      </div>
                    )}
                    {j.total_qty ? <p className="text-muted-foreground">სულ {j.total_qty} ცალი</p> : null}
                    {j.client && <p>{j.client}</p>}
                    {j.notes && <p className="text-xs text-muted-foreground">{j.notes}</p>}
                    {j.source_name && <p className="text-[11px] text-muted-foreground">{j.source_name}</p>}
                  </div>
                </div>

                <div className="space-y-1">
                  {j.sides.map((s, si) => (
                    <div key={si} className="rounded bg-muted/40 px-2 py-1.5">
                      <p className="text-xs">
                        <span className="font-medium">{SIDE_LABEL[s.side] ?? s.side}</span> · {PLACEMENT_LABEL[s.placement] ?? s.placement}
                        {s.note ? <span className="text-muted-foreground"> · {s.note}</span> : null}
                      </p>
                      <div className="mt-1 space-y-1">
                        {s.groups.map((g) => {
                          const part = `${si}:${g.key}`;
                          const linked = mine.filter((i) => i.job_part === part);
                          return (
                            <div key={g.key} className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-medium">{g.label} × {g.qty}</span>
                              <span>→ {g.width_cm} სმ</span>
                              {linked.map((it) => (
                                <span key={it.id} className="inline-flex items-center gap-1">
                                  <span className="w-8 h-8 rounded inline-flex items-center justify-center overflow-hidden" style={{ background: CHECKER }}>
                                    {urls[thumbPath(it.file_path)] && <img src={urls[thumbPath(it.file_path)]} alt="" className="max-w-full max-h-full object-contain" />}
                                  </span>
                                  <Badge variant={it.status === "printed" ? "default" : "outline"} className="text-[10px]">
                                    {ITEM_STATUS[it.status] ?? it.status} · {Number(it.width_cm)} სმ
                                  </Badge>
                                </span>
                              ))}
                              {linked.length === 0 && (
                                <Button size="sm" variant="outline" className="h-6 gap-1 px-2 text-[11px]"
                                  onClick={() => {
                                    target.current = {
                                      job: j, si, key: g.key, width: g.width_cm, qty: g.qty,
                                      label: `${j.client || j.source_name || ""} · ${jobTitle(j)} · ${SIDE_LABEL[s.side] ?? s.side} · ${g.label}`.replace(/^ · /, "").slice(0, 120),
                                    };
                                    imgRef.current?.click();
                                  }}>
                                  <Plus className="h-3 w-3" /> საბეჭდი ფაილი
                                </Button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  {j.sides.length === 0 && <p className="text-xs text-muted-foreground">პრინტები მითითებული არ არის.</p>}
                </div>

                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-muted-foreground" onClick={() => setStatus(j, "archived")}>
                    <Trash2 className="h-3.5 w-3.5" /> წაშლა
                  </Button>
                  <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => setStatus(j, "done")}>
                    <Check className="h-3.5 w-3.5" /> დასრულდა
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {sketchFile && (
        <DtfSketchDialog open file={sketchFile} onOpenChange={(o) => { if (!o) setSketchFile(null); }}
          onSaved={() => { load(); onQueueChanged?.(); }} />
      )}
      <DtfAddImageDialog
        open={!!attach}
        onOpenChange={(o) => { if (!o) setAttach(null); }}
        file={attach?.file ?? null}
        source="upload"
        defaultLabel={attach?.label}
        defaultWidthCm={attach?.width}
        defaultQty={attach?.qty}
        jobId={attach?.job.id ?? null}
        jobPart={attach ? `${attach.si}:${attach.key}` : null}
        onAdded={() => { load(); onQueueChanged?.(); }}
      />
    </div>
  );
}
