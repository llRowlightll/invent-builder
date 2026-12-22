import type { Locale } from "@/lib/i18n";
import { forpackningsText, formatBelopp, I_LAGER_DAGAR, inklMoms, type PubliktPris } from "@/lib/priser";

const TEXT: Record<Locale, { inkl: string; exkl: string; fran: string; offert: string; leverans: string; indikativt: string }> = {
  sv: { inkl: "inkl. moms", exkl: "exkl. moms", fran: "från", offert: "Pris i offert, 1–2 arbetsdagar", leverans: "Leverans ca {d} dagar", indikativt: "Indikativt pris" },
  en: { inkl: "incl. VAT", exkl: "excl. VAT", fran: "from", offert: "Price on quote, 1–2 working days", leverans: "Delivery approx. {d} days", indikativt: "Indicative price" },
  de: { inkl: "inkl. MwSt.", exkl: "zzgl. MwSt.", fran: "ab", offert: "Preis im Angebot, 1–2 Arbeitstage", leverans: "Lieferung ca. {d} Tage", indikativt: "Richtpreis" },
  es: { inkl: "con IVA", exkl: "sin IVA", fran: "desde", offert: "Precio en la oferta, 1–2 días laborables", leverans: "Entrega aprox. {d} días", indikativt: "Precio orientativo" },
};

/**
 * Priset på ett produktkort: samma ordning som på produktsidan, inklusive moms
 * störst och exklusive under. Leveranstiden visas bara när priset är dagens,
 * eftersom de då är avlästa samtidigt; övriga leveranstider är uppskattningar.
 */
export function Prisrad({ pris, leveransdagar, locale }: { pris?: PubliktPris; leveransdagar?: number | null; locale: Locale }) {
  const o = TEXT[locale] ?? TEXT.sv;
  if (!pris) return <p className="text-sm text-muted-foreground">{o.offert}</p>;
  const forp = forpackningsText(pris.forpackning, locale);
  return (
    <div>
      <p className="text-base font-semibold text-foreground">
        {pris.fran && <span className="font-normal">{o.fran} </span>}
        {formatBelopp(inklMoms(pris.pris), locale)}{" "}
        <span className="text-xs font-normal text-muted-foreground">{o.inkl}</span>
      </p>
      <p className="text-xs text-muted-foreground">
        {formatBelopp(pris.pris, locale)} {o.exkl}{forp && `, ${forp}`}
      </p>
      {pris.dagspris && leveransdagar != null ? (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-foreground">
          <span className={`size-2 shrink-0 rounded-full ${leveransdagar <= I_LAGER_DAGAR ? "bg-success" : "bg-warning"}`} aria-hidden />
          {o.leverans.replace("{d}", String(leveransdagar))}
        </p>
      ) : (
        <p className="mt-1 text-xs text-muted-foreground">{o.indikativt}</p>
      )}
    </div>
  );
}
