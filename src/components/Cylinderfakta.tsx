import { Link } from "@tanstack/react-router";
import type { Cylinderfakta as Fakta } from "@/lib/cylinderfakta";
import { oversatt, talsprak } from "@/lib/oversatt";

/**
 * Kraft och luftförbrukning för just den här cylindern, räknat på servern.
 * Siffrorna och när de visas: lib/cylinderfakta.ts.
 */
export function Cylinderfakta({ fakta, locale }: { fakta: Fakta; locale: string }) {
  const n = (v: number, d = 0) => v.toLocaleString(talsprak(locale), { maximumFractionDigits: d, minimumFractionDigits: d });
  const harIn = fakta.rader.some((r) => r.inN !== null);
  const sex = fakta.rader.find((r) => r.bar === 6);
  const cell = "p-3 text-right tabular-nums";
  return (
    <section className="mt-10">
      <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        {oversatt(locale, "Kraft och luftförbrukning", "Force and air consumption")}
      </h2>
      <div className="mt-3 overflow-x-auto rounded-md border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface-alt/50 text-xs text-muted-foreground">
              <th scope="col" className="p-3 text-left font-medium">{oversatt(locale, "Tryck", "Pressure")}</th>
              <th scope="col" className="p-3 text-right font-medium">{oversatt(locale, "Kraft ut", "Force, extend")}</th>
              {harIn && <th scope="col" className="p-3 text-right font-medium">{oversatt(locale, "Kraft in", "Force, retract")}</th>}
              <th scope="col" className="p-3 text-right font-medium">{oversatt(locale, "Att räkna med, ut", "To size with, extend")}</th>
            </tr>
          </thead>
          <tbody>
            {fakta.rader.map((r) => (
              <tr key={r.bar} className="border-b border-border last:border-0 odd:bg-surface-alt/50">
                <th scope="row" className="p-3 text-left font-medium">{r.bar} bar</th>
                <td className={cell}>{n(r.utN)} N</td>
                {harIn && <td className={cell}>{r.inN === null ? "–" : `${n(r.inN)} N`}</td>}
                <td className={`${cell} font-medium`}>{n(r.anvandbarUtN)} N</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-foreground/80 leading-relaxed">
        {sex && oversatt(locale,
          "Vid 6 bar lyfter Ø{0} ungefär {1} kg lodrätt med säkerhetsfaktor 2.",
          "At 6 bar, Ø{0} lifts about {1} kg vertically with a safety factor of 2.",
          [fakta.borrMm, n(fakta.lodrattKg)])}
        {fakta.nlPerDubbelslag !== null && (
          <>
            {" "}
            {oversatt(locale,
              "Ett dubbelslag på {0} mm drar {1} normalliter luft vid 6 bar.",
              "One double stroke of {0} mm uses {1} standard litres of air at 6 bar.",
              [fakta.slagMm, n(fakta.nlPerDubbelslag, fakta.nlPerDubbelslag < 10 ? 2 : 1)])}
          </>
        )}
      </p>
      <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
        {oversatt(locale,
          "Beräknat av Maskinval ur borrning och tryck: kraft = π/4 · d² · p. Att räkna med är 75 % av den teoretiska kraften, för tätningarnas friktion.",
          "Calculated by Maskinval from bore and pressure: force = π/4 · d² · p. To size with is 75% of the theoretical force, to allow for seal friction.")}
        {fakta.kolvstangMm
          ? ` ${oversatt(locale, "Kolvstång Ø{0} mm enligt standarden.", "Piston rod Ø{0} mm according to the standard.", [fakta.kolvstangMm])}`
          : ""}{" "}
        <Link to="/$locale/verktyg/cylinderkraft" params={{ locale } as never} className="text-info hover:underline">
          {oversatt(locale, "Räkna med egna värden", "Calculate with your own values")} →
        </Link>
      </p>
    </section>
  );
}
