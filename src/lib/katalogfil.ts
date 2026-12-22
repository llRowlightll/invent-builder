/**
 * Hela katalogen med priser i en fil: /katalog.json?sprak=sv (2026-12-22).
 *
 * Webbläsaren hämtade förut 1 145 artiklar och 15 000 specrader direkt ur
 * databasen, 18 anrop och cirka 3 MB per sidvisning. Filen byggs på servern,
 * sparas i Cloudflares nät (kantcache.ts) och hämtas en gång.
 *
 * Tomma fält utelämnas och specarna skrivs som [värde, enhet]. Beskrivningen
 * följer med på svenska och engelska (sökningen läser båda) och på sidans språk.
 */
import type { ProductRow } from "./types.ts";
import type { PubliktPris } from "./priser.ts";

const VERSION = 1;
const TOMMA = {
  name_en: null, description: null, description_en: null, description_de: null, description_es: null,
  family: null, lead_time_days: null, availability: null, weight_kg: null, ip_rating: null, fieldbus: null,
  voltage: null, image_url: null, length_mm: null, width_mm: null, height_mm: null,
};

export function skrivKatalogfil(katalog: ProductRow[], priser: Record<string, PubliktPris>, locale: string): string {
  const artiklar = katalog.map((p) => {
    const { specs, ...falt } = p;
    const ut: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(falt)) {
      if (v == null) continue;
      if (k === "description_de" && locale !== "de") continue;
      if (k === "description_es" && locale !== "es") continue;
      ut[k] = v;
    }
    ut.s = Object.fromEntries(Object.entries(specs).map(([k, v]) => [k, v.unit == null ? [v.value] : [v.value, v.unit]]));
    return ut;
  });
  return JSON.stringify({ v: VERSION, artiklar, priser });
}

/** Kastar när filen inte är en katalog; anroparen läser då databasen direkt. */
export function lasKatalogfil(fil: unknown): { artiklar: ProductRow[]; priser: Record<string, PubliktPris> } {
  const f = fil as { v?: number; artiklar?: Record<string, unknown>[]; priser?: Record<string, PubliktPris> } | null;
  if (f?.v !== VERSION || !Array.isArray(f.artiklar) || f.artiklar.length === 0) throw new Error("katalogfilen gick inte att läsa");
  const artiklar = f.artiklar.map(({ s, ...falt }) => ({
    ...TOMMA,
    ...falt,
    specs: Object.fromEntries(
      Object.entries((s ?? {}) as Record<string, [string, string?]>).map(([k, v]) => [k, { value: v[0], unit: v[1] ?? null }]),
    ),
  })) as unknown as ProductRow[];
  return { artiklar, priser: f.priser ?? {} };
}

/**
 * Artiklar man kan köpa nu först: dagspris, sedan indikativt pris, sedan resten.
 * Inom varje grupp efter artikelnummer med talen i storleksordning, som i en
 * katalog: CP96SDB32-50C, CP96SDB32-100C, CP96SDB40-50C.
 */
const ARTIKELORDNING = new Intl.Collator("sv", { numeric: true });
export function sorteraKatalog<T extends { sku: string }>(rader: T[], priser: Record<string, PubliktPris>): T[] {
  const vikt = (p: T) => {
    const pris = priser[p.sku];
    return !pris || pris.fran ? 2 : pris.dagspris ? 0 : 1;
  };
  return rader
    .map((p) => [p, vikt(p)] as const)
    .sort((a, b) => a[1] - b[1] || ARTIKELORDNING.compare(a[0].sku, b[0].sku))
    .map(([p]) => p);
}
