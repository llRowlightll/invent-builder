/**
 * De aktiva artiklarna som har ett publikt pris (publika_priser), för
 * startsidan: sajtens starkaste sida länkade inte till en enda produkt, och
 * de prissatta -- de som går att beställa direkt -- syntes inte därifrån
 * (2026-12-15). Samma lista kan bli en produktfil till Google Merchant Center.
 *
 * Ett från-pris (en serie) räknas inte: det är inget pris för en artikel.
 */
import { loadCatalog } from "./catalog";
import { prissattaAv } from "./prissatta-urval";
import { hamtaPublikaPriser } from "./priser-hamta";
import type { PubliktPris } from "./priser";
import { tidsbegransad } from "./tidscache";

export type PrissattArtikel = {
  id: string;
  sku: string;
  name: string;
  name_en: string | null;
  family: string | null;
  image_url: string | null;
  lead_time_days: number | null;
  brand: { slug: string; name: string };
  category: { slug: string; name: string };
  pris: PubliktPris;
};

// Tio minuter per Worker-instans, som katalogen (se tidscache.ts): startsidan
// renderas ofta, men en nyprissatt eller aktiverad artikel ska synas snart.
// Ett databasfel (loadCatalog kastar) ger den förra listan. Ett tomt svar är däremot ett svar:
// stängs priserna av (priser.visa) ska de försvinna, inte ligga kvar. Ett fel
// i publika_priser går inte att skilja från avstängda priser (priser-hamta.ts),
// så det döljer avsnittet högst tio minuter.
const prissatta = tidsbegransad(hamtaPrissattaNu, 10 * 60 * 1000);

export function hamtaPrissatta(): Promise<PrissattArtikel[]> {
  return prissatta().catch(() => []);
}

async function hamtaPrissattaNu(): Promise<PrissattArtikel[]> {
  // Hela katalogen, hämtad sida för sida (catalog.ts). En egen skulista med
  // .limit(5000) gav bara de första 1 000 raderna (API:ts tak).
  const katalog = await loadCatalog();
  const skus = katalog.map((p) => p.sku);
  // publika_priser tar högst 500 åt gången.
  const priser: Record<string, PubliktPris> = {};
  for (let i = 0; i < skus.length; i += 500) Object.assign(priser, await hamtaPublikaPriser(skus.slice(i, i + 500)));
  return prissattaAv(katalog, priser).map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    name_en: p.name_en ?? null,
    family: p.family,
    image_url: p.image_url,
    lead_time_days: p.lead_time_days,
    brand: p.brand,
    category: p.category,
    pris: p.pris,
  }));
}
