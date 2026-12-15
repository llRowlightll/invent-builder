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

// En timme per Worker-instans, som sitemapen: startsidan renderas ofta.
let sparad: { rader: PrissattArtikel[]; tid: number } | null = null;
const SPARA_MS = 60 * 60 * 1000;

export async function hamtaPrissatta(): Promise<PrissattArtikel[]> {
  if (sparad && Date.now() - sparad.tid < SPARA_MS) return sparad.rader;
  const { data: skuRader, error } = await supabase.from("products").select("sku").eq("status", "active").limit(5000);
  if (error || !skuRader) return [];
  const skus = skuRader.map((r) => r.sku as string);
  // publika_priser tar högst 500 åt gången.
  const priser: Record<string, PubliktPris> = {};
  for (let i = 0; i < skus.length; i += 500) Object.assign(priser, await hamtaPublikaPriser(skus.slice(i, i + 500)));
  const prissatta = Object.values(priser).filter((p) => !p.fran).map((p) => p.sku);
  // Tomt sparas inte: ett tillfälligt fel ska inte dölja avsnittet en timme.
  if (prissatta.length === 0) return [];
  const { data: prod } = await supabase
    .from("products")
    .select("id,sku,name,name_en,family,image_url,lead_time_days,brand:brands(slug,name),category:categories(slug,name)")
    .eq("status", "active")
    .in("sku", prissatta);
  const rader = ((prod ?? []) as unknown as Omit<PrissattArtikel, "pris">[])
    .filter((p) => priser[p.sku] && p.brand && p.category)
    .map((p) => ({ ...p, pris: priser[p.sku] }))
    .sort((a, b) => a.category.slug.localeCompare(b.category.slug) || a.sku.localeCompare(b.sku, "sv", { numeric: true }));
  if (rader.length > 0) sparad = { rader, tid: Date.now() };
  return rader;
}
