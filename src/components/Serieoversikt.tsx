import { Link } from "@tanstack/react-router";
import type { Locale } from "@/lib/i18n";
import { oversatt, talsprak } from "@/lib/oversatt";
import { forpackningsText, formatBelopp, inklMoms } from "@/lib/priser";
import type { Seriesida } from "@/lib/seriesida";

const RUBRIK = "text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground";
const TH = "p-3 text-left font-medium";
const THR = "p-3 text-right font-medium";

/**
 * Genvägar högst upp på sidan: konfiguratorn är lång (elva steg för CP96), och
 * den som kom för priset ska inte behöva leta under den.
 */
export function Seriegenvagar({ serie, locale }: { serie: Seriesida; locale: string }) {
  const lankar = [
    serie.artiklar.length > 0 && ["#artiklar", serie.antalPris > 0
      ? oversatt(locale, "{0} artiklar med pris", "{0} articles with price", [serie.antalPris])
      : oversatt(locale, "{0} artiklar", "{0} articles", [serie.artiklar.length])],
    serie.motsvarigheter.length > 0 && ["#motsvarigheter", oversatt(locale, "Motsvarigheter i andra fabrikat", "Equivalents from other brands")],
  ].filter((x): x is [string, string] => !!x);
  if (lankar.length === 0) return null;
  return (
    <nav aria-label={oversatt(locale, "På sidan", "On this page")} className="mt-4 flex flex-wrap gap-2">
      {lankar.map(([href, text]) => (
        <a key={href} href={href} className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground hover:border-info hover:text-info transition">
          {text} ↓
        </a>
      ))}
    </nav>
  );
}

/** Storlekar, artiklar med pris och motsvarigheter för en serie. Allt ligger i sidans HTML. */
export function Serieoversikt({ serie, namn, locale }: { serie: Seriesida; namn: string; locale: string }) {
  const n = (v: number) => v.toLocaleString(talsprak(locale), { maximumFractionDigits: 0 });
  const kr = (v: number) => formatBelopp(v, locale as Locale);
  const { storlekar, artiklar } = serie;
  const harKraft = storlekar.some((s) => s.kraftN !== null);
  const harAnslutning = storlekar.some((s) => s.anslutning);
  const harSlag = storlekar.some((s) => s.slag.length > 0);
  const harMatt = artiklar.some((a) => a.borr !== null && a.slag !== null);

  return (
    <>
      {storlekar.length > 1 && (harKraft || harSlag) && (
        <section id="storlekar" className="mt-12 scroll-mt-20">
          <h2 className={RUBRIK}>{oversatt(locale, "Storlekar i {0}", "Sizes in {0}", [namn])}</h2>
          <div className="mt-3 overflow-x-auto rounded-md border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt/50 text-xs text-muted-foreground">
                  <th scope="col" className={TH}>{oversatt(locale, "Borrning", "Bore")}</th>
                  {harKraft && <th scope="col" className={THR}>{oversatt(locale, "Kraft ut vid 6 bar", "Force, extend at 6 bar")}</th>}
                  {harKraft && <th scope="col" className={THR}>{oversatt(locale, "Att räkna med", "To size with")}</th>}
                  {harAnslutning && <th scope="col" className={TH}>{oversatt(locale, "Anslutning", "Port")}</th>}
                  {harSlag && <th scope="col" className={TH}>{oversatt(locale, "Slaglängder i katalogen (mm)", "Strokes in the catalogue (mm)")}</th>}
                  {serie.fran !== null && <th scope="col" className={THR}>{oversatt(locale, "Från, exkl. moms", "From, excl. VAT")}</th>}
                </tr>
              </thead>
              <tbody>
                {storlekar.map((s) => (
                  <tr key={s.borr} className="border-b border-border last:border-0 odd:bg-surface-alt/50">
                    <th scope="row" className={TH}>Ø{s.borr.toLocaleString(talsprak(locale))}</th>
                    {harKraft && <td className="p-3 text-right tabular-nums">{s.kraftN === null ? "–" : `${n(s.kraftN)} N`}</td>}
                    {harKraft && <td className="p-3 text-right tabular-nums">{s.anvandbarN === null ? "–" : `${n(s.anvandbarN)} N`}</td>}
                    {harAnslutning && <td className="p-3">{s.anslutning ?? "–"}</td>}
                    {harSlag && <td className="p-3 tabular-nums">{s.slag.length ? s.slag.map((x) => x.toLocaleString(talsprak(locale), { useGrouping: false })).join(", ") : "–"}</td>}
                    {serie.fran !== null && <td className="p-3 text-right tabular-nums whitespace-nowrap">{s.fran === null ? "–" : kr(s.fran)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {harKraft && (
            <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
              {oversatt(locale,
                "Kraften är beräknad ur borrningen. Att räkna med är 75 % av den teoretiska kraften, för tätningarnas friktion.",
                "The force is calculated from the bore. To size with is 75% of the theoretical force, to allow for seal friction.")}{" "}
              <Link to="/$locale/verktyg/cylinderkraft" params={{ locale } as never} className="text-info hover:underline">
                {oversatt(locale, "Räkna med egna värden", "Calculate with your own values")} →
              </Link>
            </p>
          )}
        </section>
      )}

      {artiklar.length > 0 && (
        <section id="artiklar" className="mt-12 scroll-mt-20">
          <h2 className={RUBRIK}>
            {serie.antalPris > 0
              ? oversatt(locale, "Artiklar och priser i {0}", "Articles and prices in {0}", [namn])
              : oversatt(locale, "Artiklar i {0}", "Articles in {0}", [namn])}
          </h2>
          {serie.antalPris > 0 && (
            <p className="mt-2 text-sm text-foreground/80 leading-relaxed max-w-2xl">
              {oversatt(locale,
                "{0} av {1} artiklar har pris. Dagspris är kontrollerat inom 72 timmar och är priset du betalar; övriga priser är ungefärliga tills de kontrollerats igen.",
                "{0} of {1} articles have a price. A day price has been checked within 72 hours and is the price you pay; other prices are approximate until they have been checked again.",
                [serie.antalPris, artiklar.length])}
            </p>
          )}
          <div className="mt-3 overflow-x-auto rounded-md border border-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-alt/50 text-xs text-muted-foreground">
                  <th scope="col" className={TH}>{oversatt(locale, "Artikelnummer", "Part number")}</th>
                  <th scope="col" className={TH}>{harMatt ? oversatt(locale, "Borrning × slag", "Bore × stroke") : oversatt(locale, "Benämning", "Name")}</th>
                  {serie.antalPris > 0 && <th scope="col" className={THR}>{oversatt(locale, "Exkl. moms", "Excl. VAT")}</th>}
                  {serie.antalPris > 0 && <th scope="col" className={`${THR} hidden sm:table-cell`}>{oversatt(locale, "Inkl. moms", "Incl. VAT")}</th>}
                  <th scope="col" className={`${THR} hidden sm:table-cell`}>{oversatt(locale, "Leveranstid", "Lead time")}</th>
                </tr>
              </thead>
              <tbody>
                {artiklar.map((a) => (
                  <tr key={a.sku} className="border-b border-border last:border-0 odd:bg-surface-alt/50">
                    <th scope="row" className="p-3 text-left font-normal">
                      <Link to="/$locale/product/$sku" params={{ locale, sku: a.sku } as never} className="font-mono text-xs sm:text-sm whitespace-nowrap text-info hover:underline">{a.kod}</Link>
                    </th>
                    <td className={harMatt ? "p-3 whitespace-nowrap" : "p-3"}>{harMatt ? (a.borr !== null && a.slag !== null ? `Ø${a.borr} × ${a.slag} mm` : "–") : a.namn}</td>
                    {serie.antalPris > 0 && (
                      <td className="p-3 text-right tabular-nums whitespace-nowrap">
                        {a.pris ? kr(a.pris.pris) : "–"}
                        {a.pris && a.pris.forpackning > 1 && <span className="block text-xs text-muted-foreground">{forpackningsText(a.pris.forpackning, locale as Locale)}</span>}
                        {a.pris && !a.pris.dagspris && <span className="block text-xs text-muted-foreground">{oversatt(locale, "ungefärligt", "approximate")}</span>}
                      </td>
                    )}
                    {serie.antalPris > 0 && <td className="hidden sm:table-cell p-3 text-right tabular-nums whitespace-nowrap">{a.pris ? kr(inklMoms(a.pris.pris)) : "–"}</td>}
                    <td className="hidden sm:table-cell p-3 text-right whitespace-nowrap">
                      {a.ledtid === null ? oversatt(locale, "på förfrågan", "on request") : oversatt(locale, "ca {0} dagar", "approx. {0} days", [a.ledtid])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {serie.motsvarigheter.length > 0 && (
        <section id="motsvarigheter" className="mt-12 scroll-mt-20">
          <h2 className={RUBRIK}>{oversatt(locale, "Motsvarar {0} i andra fabrikat", "Equivalent to {0} from other brands", [namn])}</h2>
          <ul className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {serie.motsvarigheter.map((m) => (
              <li key={m.sku} className="rounded-md border border-border bg-card p-3 hover:border-info">
                <Link to="/$locale/product/$sku" params={{ locale, sku: m.sku } as never} className="block">
                  <span className="block text-xs text-muted-foreground">{m.marke}</span>
                  <span className="block font-medium text-sm mt-0.5 line-clamp-2">{m.namn}</span>
                </Link>
                {m.grund && <span className="mt-1.5 block text-xs text-muted-foreground">{m.grund}</span>}
              </li>
            ))}
          </ul>
          {serie.representant && (
            <Link to="/$locale/motsvarighet/$sku" params={{ locale, sku: serie.representant } as never} className="mt-3 inline-flex text-sm font-medium text-info hover:underline">
              {oversatt(locale, "Jämför dem i en tabell", "Compare them in a table")} →
            </Link>
          )}
        </section>
      )}
    </>
  );
}
