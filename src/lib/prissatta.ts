/**
 * De aktiva artiklarna som har ett publikt pris (publika_priser), för
 * startsidan: sajtens starkaste sida länkade inte till en enda produkt, och
 * de prissatta -- de som går att beställa direkt -- syntes inte därifrån
 * (2026-12-15). Samma lista kan bli en produktfil till Google Merchant Center.
 *
 * Ett från-pris (en serie) räknas inte: det är inget pris för en artikel.
 */
import { supabase } from "@/integrations/supabase/client";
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
// Ett databasfel ger den förra listan. Ett tomt svar är däremot ett svar:
// stängs priserna av (priser.visa) ska de försvinna, inte ligga kvar. Ett fel
// i publika_priser går inte att skilja från avstängda priser (priser-hamta.ts),
// så det döljer avsnittet högst tio minuter.
const prissatta = tidsbegransad(hamtaPrissattaNu, 10 * 60 * 1000);

export function hamtaPrissatta(): Promise<PrissattArtikel[]> {
  return prissatta().catch(() => []);
}

async function hamtaPrissattaNu(): Promise<PrissattArtikel[]> {
  const { data: skuRader, error } = await supabase.from("products").select("sku").eq("status", "active").limit(5000);
  if (error || !skuRader) throw error ?? new Error("products");
  const skus = skuRader.map((r) => r.sku as string);
  // publika_priser tar högst 500 åt gången.
  const priser: Record<string, PubliktPris> = {};
  for (let i = 0; i < skus.length; i += 500) Object.assign(priser, await hamtaPublikaPriser(skus.slice(i, i + 500)));
  const medPris = Object.values(priser).filter((p) => !p.fran).map((p) => p.sku);
  if (medPris.length === 0) return [];
  const { data: prod, error: prodFel } = await supabase
    .from("products")
    .select("id,sku,name,name_en,family,image_url,lead_time_days,brand:brands(slug,name),category:categories(slug,name)")
    .eq("status", "active")
    .in("sku", medPris);
  if (prodFel) throw prodFel;
  const rader = ((prod ?? []) as unknown as Omit<PrissattArtikel, "pris">[])
    .filter((p) => priser[p.sku] && p.brand && p.category)
    .map((p) => ({ ...p, pris: priser[p.sku] }))
    .sort((a, b) => a.category.slug.localeCompare(b.category.slug) || a.sku.localeCompare(b.sku, "sv", { numeric: true }));
  return rader;
}
