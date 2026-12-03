// The garment side an order has NO print on, shown blank next to the printed
// side so front and back are never mixed up (owner 2026-12-03). Display only.
import { useEffect, useState } from "react";
import { blankGarmentUrl, type OrderSide } from "@/lib/blankGarment";

interface Props {
  product: string | null | undefined;
  subProduct: string | null | undefined;
  color: string | null | undefined;
  side: OrderSide;
}

export default function BlankSideCard({ product, subProduct, color, side }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    blankGarmentUrl(product, subProduct, color, side).then((u) => { if (alive) setUrl(u); });
    return () => { alive = false; };
  }, [product, subProduct, color, side]);
  if (!url) return null;
  const label = side === "front" ? "წინა მხარე" : "უკანა მხარე";
  return (
    <div className="space-y-1.5" data-testid={`blank-side-${side}`}>
      <p className="text-xs font-semibold text-amber-600">{label} — ცარიელი, პრინტის გარეშე</p>
      <div className="w-64 h-64 rounded-lg border-2 border-dashed border-amber-500/60 bg-background overflow-hidden">
        <img src={url} alt={`${label} — პრინტის გარეშე`} className="w-full h-full object-contain" loading="lazy" />
      </div>
    </div>
  );
}
