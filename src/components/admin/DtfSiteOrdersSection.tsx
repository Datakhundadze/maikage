import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Plus, ShoppingBag } from "lucide-react";
import { addPackageToDtf, listSiteOrdersNotInDtf } from "@/lib/dtf/dtf";
import type { PackageOrderRow } from "@/lib/printPackage/buildPrintPackage";

// „საიტის შეკვეთები — რიგში ჯერ არ არის" (owner 2026-12-11): every accepted
// site order whose prints are not in the DTF queue yet, one click to add them
// (same sizes as the „საბეჭდი პაკეტი" — paid A4 cap, kids 85 %).

interface Props {
  reloadKey?: number;
  onQueueChanged?: () => void;
  /** day filter (2026-12-16): "YYYY-MM-DD" of the order date, "" = all */
  day?: string;
  /** order days of the rows not yet in the queue → count */
  onDays?: (days: Record<string, number>) => void;
}

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const label = (r: PackageOrderRow) =>
  [`${r.first_name ?? ""} ${r.last_name ?? ""}`.trim(), r.product, r.color, r.size].filter(Boolean).join(" · ");

export default function DtfSiteOrdersSection({ reloadKey, onQueueChanged, day, onDays }: Props) {
  const { toast } = useToast();
  const [allRows, setRows] = useState<PackageOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listSiteOrdersNotInDtf());
    } catch (e) {
      toast({ title: "საიტის შეკვეთები ვერ ჩაიტვირთა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => { load(); }, [load, reloadKey]);
  useEffect(() => {
    const m: Record<string, number> = {};
    for (const r of allRows) { const k = dayKey(r.created_at); m[k] = (m[k] ?? 0) + 1; }
    onDays?.(m);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRows]);
  const rows = day ? allRows.filter((r) => dayKey(r.created_at) === day) : allRows;

  async function add(list: PackageOrderRow[]) {
    if (!list.length) return;
    try {
      let added = 0;
      const skipped: string[] = [];
      for (let i = 0; i < list.length; i++) {
        setBusy(`${i + 1} / ${list.length}…`);
        const res = await addPackageToDtf([{ row: list[i], count: 1 }], {}, (m) => setBusy(`${i + 1} / ${list.length} · ${m}`));
        added += res.added + res.updated;
        if (res.skipped.length) skipped.push(label(list[i]));
      }
      toast({
        title: `DTF რიგში დაემატა ${added} ფაილი ✓`,
        description: skipped.length ? `ვერ მომზადდა: ${skipped.join("; ")} — გახსენი მისი „საბეჭდი პაკეტი"` : undefined,
      });
      onQueueChanged?.();
      await load();
    } catch (e) {
      toast({ title: "ვერ დაემატა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  if (loading || rows.length === 0) return null;

  return (
    <div className="rounded-lg border-2 border-primary/60">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b border-border bg-primary/10">
        <ShoppingBag className="h-4 w-4" />
        <span className="text-sm font-medium mr-auto">საიტის შეკვეთები — რიგში ჯერ არ არის: {rows.length}</span>
        <Button size="sm" className="h-8 gap-1" disabled={!!busy} onClick={() => add(rows)}>
          <Plus className="h-4 w-4" /> {busy ? busy : `ყველას დამატება რიგში (${rows.length})`}
        </Button>
      </div>
      <div className="divide-y divide-border max-h-64 overflow-auto">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="mr-auto">{label(r)}</span>
            <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString("ka-GE")}</span>
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={!!busy} onClick={() => add([r])}>
              რიგში
            </Button>
          </div>
        ))}
      </div>
    </div>
  );
}
