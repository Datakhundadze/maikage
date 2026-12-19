import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, MessageCircle, Plus, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import DtfAddImageDialog from "@/components/admin/DtfAddImageDialog";
import { CHAT_ORDER_DAYS, closeChatOrder, listChatOrders, type ChatOrder, type ChatOrderFile } from "@/lib/dtf/chatOrders";

// „ჩატის შეკვეთები" (2026-12-19): Messenger / Instagram conversations in which
// the operator sent „შეკვეთა მიღებულია". Each shows the sketches made in that
// chat; „რიგში" opens the usual add-image dialog (size, quantity, background)
// with that file. „მზადაა" / „არ არის შეკვეთა" removes the row from the list.

const CHANNEL: Record<string, string> = { messenger: "Messenger", instagram: "Instagram", whatsapp: "WhatsApp" };
const when = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

interface Props {
  reloadKey?: number;
  onQueueChanged?: () => void;
}

export default function DtfChatOrdersSection({ reloadKey, onQueueChanged }: Props) {
  const { toast } = useToast();
  const [rows, setRows] = useState<ChatOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [pick, setPick] = useState<{ order: ChatOrder; file: ChatOrderFile } | null>(null);
  const [added, setAdded] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    try {
      setRows(await listChatOrders());
    } catch (e) {
      toast({ title: "ჩატის შეკვეთები ვერ ჩაიტვირთა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);
  useEffect(() => { load(); }, [load, reloadKey]);

  async function close(o: ChatOrder, action: "done" | "dismissed") {
    setBusy(o.messageId);
    try {
      await closeChatOrder(o, action);
      setRows((r) => r.filter((x) => x.messageId !== o.messageId));
    } catch (e) {
      toast({ title: "ვერ შეინახა", description: e instanceof Error ? e.message : String(e), variant: "destructive" });
    } finally {
      setBusy(null);
    }
  }

  if (loading || !rows.length) return null;

  return (
    <div className="rounded-lg border border-border">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-border bg-muted/30">
        <p className="text-sm font-semibold flex items-center gap-1.5">
          <MessageCircle className="h-4 w-4" /> ჩატის შეკვეთები — {rows.length}
          <span className="font-normal text-xs text-muted-foreground ml-1">ოპერატორმა მისწერა „შეკვეთა მიღებულია" (ბოლო {CHAT_ORDER_DAYS} დღე)</span>
        </p>
        <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" onClick={load}><RefreshCw className="h-3.5 w-3.5" /> განახლება</Button>
      </div>
      <div className="divide-y divide-border">
        {rows.map((o) => (
          <div key={o.messageId} className="p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm">
                <b>{o.name}</b>
                <span className="text-xs text-muted-foreground"> · {CHANNEL[o.channel] ?? o.channel} · დადასტურდა {when(o.confirmedAt)}</span>
                {added[o.messageId] ? <span className="text-xs text-emerald-600"> · რიგში დაემატა {added[o.messageId]} ფაილი</span> : null}
              </p>
              <div className="flex gap-1.5">
                <Button size="sm" className="h-7 gap-1 text-xs" disabled={busy === o.messageId} onClick={() => close(o, "done")}>
                  {busy === o.messageId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} მზადაა
                </Button>
                <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" disabled={busy === o.messageId} onClick={() => close(o, "dismissed")}>
                  <X className="h-3.5 w-3.5" /> არ არის შეკვეთა
                </Button>
              </div>
            </div>
            {o.files.length ? (
              <div className="flex flex-wrap gap-2">
                {o.files.map((f) => (
                  <div key={f.id} className="flex items-end gap-1.5 rounded border border-border p-1.5">
                    <a href={f.sketchUrl} target="_blank" rel="noreferrer" title="ესკიზის გახსნა">
                      <img src={f.sketchUrl} alt="ესკიზი" className="h-24 w-20 rounded bg-white object-cover" loading="lazy" />
                    </a>
                    <div className="space-y-1">
                      <p className="text-[11px] text-muted-foreground leading-tight">{when(f.created_at)}<br />{f.isPrint ? "საბეჭდი ფაილი" : f.fileUrl ? "კლიენტის ფოტო" : "ფაილი არ არის"}</p>
                      <Button size="sm" variant="secondary" className="h-7 gap-1 text-xs" disabled={!f.fileUrl} onClick={() => setPick({ order: o, file: f })}>
                        <Plus className="h-3.5 w-3.5" /> რიგში
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                ამ ჩატში ბოტის ესკიზი არ არის. ფაილი დაამატე „ატვირთვა"-ით, ან „შეტყობინებები" ჩანართში კლიენტის ფოტოზე ღილაკით „DTF".
              </p>
            )}
          </div>
        ))}
      </div>
      {pick && (
        <DtfAddImageDialog
          open
          onOpenChange={(open) => { if (!open) setPick(null); }}
          url={pick.file.fileUrl}
          source="social"
          defaultLabel={pick.order.name}
          onAdded={() => {
            setAdded((a) => ({ ...a, [pick.order.messageId]: (a[pick.order.messageId] ?? 0) + 1 }));
            onQueueChanged?.();
          }}
        />
      )}
    </div>
  );
}
