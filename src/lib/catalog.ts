import { supabase } from "@/integrations/supabase/client";
import type { ProductRow } from "./types";
import { tidsbegransad } from "./tidscache";

// Tio minuter per Worker-instans (och per sidvisning i webbläsaren). Utan
// tidsgräns syntes en aktiverad eller ändrad artikel inte på kategorisidorna
// eller i sitemapen förrän instansen startades om (se tidscache.ts).
const KATALOG_TTL_MS = 10 * 60 * 1000;

/**
 * Hämtar ALLA rader, i sidor. API:t lämnar ut högst 1 000 rader per anrop.
 *
 * Hittat 2026-10-02: specarna hämtades med .limit(5000) utan sortering, men
 * tabellen har drygt 7 000 rader. Tusentals specrader föll bort på måfå, och
 * de produkter det drabbade såg ut att sakna data: jämförelsen visade "—" för
 * tre av fyra ISO 15552-cylindrar som har 6–12 specrader var i databasen, och
 * chattens slagfilter släppte igenom en cylinder med 10 mm slag mot ett krav
 * på 50 mm, eftersom slaget var "okänt". Sorteringen på id gör sidorna
 * stabila: ingen rad hoppas över och ingen kommer två gånger.
 */
const SIDA = 1000;
async function hamtaAlla<T>(
  fraga: (fran: number, till: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const alla: T[] = [];
  for (let fran = 0; ; fran += SIDA) {
    const { data, error } = await fraga(fran, fran + SIDA - 1);
    if (error) throw error;
    alla.push(...(data ?? []));
    if (!data || data.length < SIDA) return alla;
  }
}

const katalog = tidsbegransad(hamtaKatalog, KATALOG_TTL_MS);

export function loadCatalog(): Promise<ProductRow[]> {
  return katalog();
}

async function hamtaKatalog(): Promise<ProductRow[]> {
  const [products, specs] = await Promise.all([
    hamtaAlla((fran, till) => supabase
      .from("products")
      // SECURITY: purchase_price + margin are internal commercial data and are
      // deliberately NOT selected here — this query runs with the anon key in
      // the browser. Admin pricing reads them separately as an authenticated
      // admin. The DB also REVOKEs these columns from the anon role.
      .select(
        "id,sku,name,name_en,description,description_en,description_de,description_es,family,lead_time_days,availability,ip_rating,fieldbus,voltage,image_url,weight_kg,length_mm,width_mm,height_mm,brand:brands(slug,name),category:categories(slug,name)",
      )
      .eq("status", "active")
      .order("id")
      .range(fran, till)),
    hamtaAlla((fran, till) => supabase
      .from("product_specs")
      .select("product_id,key,value,unit")
      .order("id")
      .range(fran, till)),
  ]);
  if (!products.length) throw new Error("No products");
  const specMap = new Map<string, ProductRow["specs"]>();
  for (const s of specs ?? []) {
    const m = specMap.get(s.product_id) ?? {};
    m[s.key] = { value: s.value, unit: s.unit };
    specMap.set(s.product_id, m);
  }
  return (products as unknown as ProductRow[]).map((p) => ({
    ...p,
    specs: specMap.get(p.id) ?? {},
  }));
}

export function clearCatalogCache() {
  katalog.rensa();
}

export function bySku(catalog: ProductRow[], sku: string) {
  return catalog.find((p) => p.sku === sku);
}
export function byCategory(catalog: ProductRow[], slug: string) {
  return catalog.filter((p) => p.category.slug === slug);
}
export function specNum(p: ProductRow, key: string): number | null {
  const v = p.specs?.[key]?.value;
  if (v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
