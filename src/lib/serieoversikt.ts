/**
 * Seriens storlekar och artiklar i ordning (bara räkningen; hämtningen ligger i
 * seriesida.ts). En inköpare jämför slaglängder och priser i en serie, och den
 * tabellen finns varken hos tillverkaren eller hos de stora grossisterna.
 */
import { tillverkarensNummer } from "./artikelnummer.ts";
import { cylinderfakta } from "./cylinderfakta.ts";
import { borrningar, cylinderstandard } from "./likvardiga.ts";
import { arFamiljepost } from "./serie.ts";
import type { PubliktPris } from "./priser.ts";
import type { ProductRow } from "./types";

export interface Serieartikel {
  sku: string; kod: string; namn: string;
  borr: number | null; slag: number | null;
  pris: PubliktPris | null; ledtid: number | null;
}
export interface Storlek {
  borr: number;
  /** Teoretisk och användbar kraft ut vid 6 bar, null när underlaget inte räcker. */
  kraftN: number | null; anvandbarN: number | null;
  anslutning: string | null;
  slag: number[];
  /** Lägsta pris exkl. moms bland storlekens artiklar. */
  fran: number | null;
}
export interface Oversikt {
  artiklar: Serieartikel[]; storlekar: Storlek[]; antalPris: number; fran: number | null; dagspris: number;
  /** Cylinderstandarden när hela serien har samma (konfiguratorns egen kolumn är tom för bland annat CP96). */
  standard: string | null;
}

const heltal = (v: unknown): number | null => {
  const s = String(v ?? "").trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};

export function serieoversikt(rader: ProductRow[], priser: Record<string, PubliktPris>, namn: (p: ProductRow) => string): Oversikt {
  // Seriens egen rad ("SMC-CP96") är ingen artikel som går att beställa.
  const riktiga = rader.filter((p) => !arFamiljepost(p));
  const artiklar = riktiga.map((p): Serieartikel => {
    const b = borrningar(p.specs?.bore_mm?.value);
    const pris = priser[p.sku];
    return {
      sku: p.sku,
      kod: tillverkarensNummer(p) ?? p.sku,
      namn: namn(p),
      borr: b.enstaka.length === 1 && b.intervall.length === 0 ? b.enstaka[0] : null,
      slag: heltal(p.specs?.stroke_mm?.value),
      pris: pris && !pris.fran ? pris : null,
      ledtid: p.lead_time_days ?? null,
    };
  }).sort((a, b) =>
    (a.borr ?? 1e9) - (b.borr ?? 1e9) || (a.slag ?? 1e9) - (b.slag ?? 1e9) || a.kod.localeCompare(b.kod, "sv", { numeric: true }));

  const perBorr = new Map<number, Serieartikel[]>();
  for (const a of artiklar) if (a.borr !== null) perBorr.set(a.borr, [...(perBorr.get(a.borr) ?? []), a]);
  const radFor = new Map(riktiga.map((p) => [p.sku, p]));
  const lagst = (x: Serieartikel[]) => x.reduce<number | null>((m, a) => (a.pris && (m === null || a.pris.pris < m) ? a.pris.pris : m), null);

  const storlekar = [...perBorr].map(([borr, lista]): Storlek => {
    const fakta = lista.map((a) => cylinderfakta(radFor.get(a.sku)!)).find((f) => f !== null) ?? null;
    const sex = fakta?.rader.find((r) => r.bar === 6) ?? null;
    const portar = [...new Set(lista.map((a) => String(radFor.get(a.sku)!.specs?.port?.value ?? "")).filter(Boolean))];
    return {
      borr,
      kraftN: sex?.utN ?? null,
      anvandbarN: sex?.anvandbarUtN ?? null,
      // Olika anslutningar i samma storlek: då säger tabellen ingenting.
      anslutning: portar.length === 1 ? portar[0] : null,
      slag: [...new Set(lista.map((a) => a.slag).filter((s): s is number => s !== null))].sort((a, b) => a - b),
      fran: lagst(lista),
    };
  });
  const standarder = new Set(rader.map((p) => cylinderstandard(p.specs?.standard?.value)));
  return {
    artiklar, storlekar,
    standard: standarder.size === 1 ? [...standarder][0] : null,
    antalPris: artiklar.filter((a) => a.pris).length,
    dagspris: artiklar.filter((a) => a.pris?.dagspris).length,
    fran: lagst(artiklar),
  };
}
