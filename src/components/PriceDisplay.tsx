import type { PricedBreakdown, SizeTier } from "@/lib/printTier";
import { SIZE_EXTRA } from "@/lib/printTier";
import { useAppState } from "@/hooks/useAppState";

interface PriceDisplayProps {
  breakdown: PricedBreakdown;
  /** Show the "+10 / +15 ₾ past the frame" hint (constructor, garments only). */
  sizeNote?: boolean;
}

export default function PriceDisplay({ breakdown, sizeNote }: PriceDisplayProps) {
  const { lang } = useAppState();
  const { basePrice, backExtra, aiSurcharge, total } = breakdown;
  const gel = lang === "en" ? "GEL" : "₾";

  const en = lang === "en";
  // Extras shown under the total: the back side (its size is automatic) and
  // the surcharge for a print enlarged past A4.
  const lines: { label: string; amount: number }[] = [];
  if (backExtra > 0) {
    const sizeLabel = breakdown.backSize
      ? en
        ? breakdown.backSize === "small" ? " (small)" : " (large)"
        : breakdown.backSize === "small" ? " (პატარა)" : " (დიდი)"
      : "";
    lines.push({ label: `${en ? "Back side" : "უკანა მხარე"}${sizeLabel}`, amount: backExtra });
  }
  const tierLine = (side: "front" | "back", tier?: SizeTier) => {
    if (!tier) return;
    const where = en ? (side === "front" ? "front" : "back") : side === "front" ? "წინ" : "ზურგზე";
    const what = en
      ? tier === "a3" ? "Large print, up to A3" : "Print larger than the frame"
      : tier === "a3" ? "დიდი პრინტი, A3-მდე" : "ჩარჩოზე დიდი პრინტი";
    lines.push({ label: `${what} (${where})`, amount: SIZE_EXTRA[tier] });
  };
  tierLine("front", breakdown.frontTier);
  tierLine("back", breakdown.backTier);
  if (aiSurcharge > 0) lines.push({ label: en ? "AI design" : "AI დიზაინი", amount: aiSurcharge });
  void basePrice;

  return (
    <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-card-foreground">
          {lang === "en" ? "Price" : "ფასი"}
        </span>
        <span className="text-lg font-bold text-primary">
          {total} {gel}
        </span>
      </div>
      {lines.length > 0 && (
        <ul className="mt-1.5 space-y-0.5">
          {lines.map((l) => (
            <li key={l.label} className="flex items-center justify-between text-xs text-muted-foreground">
              <span>+ {l.label}</span>
              <span className="whitespace-nowrap">+{l.amount} {gel}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
        {sizeNote
          ? en
            ? "Inside the dashed frame the price does not change. A design larger than the frame: +10 / +15 GEL (max A3)."
            : "ჩარჩოს შიგნით ფასი არ იცვლება. დიზაინი თუ ჩარჩოზე დიდია: +10 / +15₾ (მაქს. A3)."
          : en ? "Price includes A4 print size" : "თანხაში გათვალისწინებულია A4 ზომა"}
      </p>
    </div>
  );
}
