import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { addToShoppingList } from "@/lib/cart";
import { loadCatalog, loadPriser } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { oversatt } from "@/lib/oversatt";
import type { PubliktPris } from "@/lib/priser";
import { produktnamn } from "@/lib/produktnamn";
import { arFamiljepost, SERIE_TEXT } from "@/lib/serie";
import type { ProductRow } from "@/lib/types";
import { Prisrad } from "./Prisrad";

/** Katalograden och priset för ett förslag från AI:n, eller null tills de lästs. */
export function useForslagsartikel(sku: string): { produkt: ProductRow; pris?: PubliktPris } | null {
  const [rad, setRad] = useState<{ produkt: ProductRow; pris?: PubliktPris } | null>(null);
  useEffect(() => {
    let avbruten = false;
    setRad(null);
    Promise.all([loadCatalog(), loadPriser()]).then(([katalog, priser]) => {
      const produkt = katalog.find((p) => p.sku === sku);
      if (!avbruten && produkt) setRad({ produkt, pris: priser[sku] });
    }, () => { /* Utan katalogen står förslaget kvar utan pris. */ });
    return () => { avbruten = true; };
  }, [sku]);
  return rad;
}

/**
 * Pris, leveranstid, länk och köpknapp på ett förslag.
 *
 * 2027-01-01: frågan "vilken SMC-cylinder passar och vad kostar den?" gav rätt
 * artikel men inget pris, ingen länk till den och ingen väg till korgen, fast
 * priset stod på produktsidan.
 */
export function Forslagskop({ artikel, locale }: { artikel: { produkt: ProductRow; pris?: PubliktPris } | null; locale: string }) {
  const [tillagd, setTillagd] = useState(false);
  if (!artikel) return null;
  const { produkt, pris } = artikel;
  const serie = arFamiljepost(produkt);
  const knapp = serie ? (SERIE_TEXT[locale] ?? SERIE_TEXT.en).knapp : oversatt(locale, "Lägg i korg", "Add to cart");
  return (
    <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-border pt-3">
      <Prisrad pris={pris} leveransdagar={produkt.lead_time_days} locale={locale as Locale} />
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/$locale/product/$sku" params={{ locale, sku: produkt.sku } as never} className="text-sm font-medium text-info hover:underline">
          {oversatt(locale, "Se artikeln", "View article")}
        </Link>
        <button
          type="button"
          aria-live="polite"
          onClick={() => {
            addToShoppingList({ id: produkt.id, sku: produkt.sku, name: produktnamn(produkt, locale) });
            setTillagd(true);
            setTimeout(() => setTillagd(false), 2000);
          }}
          className={`h-10 rounded-lg px-4 text-sm font-semibold transition-colors ${tillagd ? "bg-success/15 text-success-deep" : pris ? "bg-cta text-cta-foreground hover:bg-cta-hover" : "border border-border bg-surface text-foreground hover:border-cta/40"}`}
        >
          {tillagd ? oversatt(locale, "✓ Tillagd", "✓ Added") : knapp}
        </button>
      </div>
    </div>
  );
}

/** Bara priset: i maskinbyggaren är nästa steg stycklistan, inte korgen. */
export function Forslagspris({ sku, locale }: { sku: string; locale: string }) {
  const artikel = useForslagsartikel(sku);
  return artikel ? <Prisrad pris={artikel.pris} leveransdagar={artikel.produkt.lead_time_days} locale={locale as Locale} /> : null;
}
