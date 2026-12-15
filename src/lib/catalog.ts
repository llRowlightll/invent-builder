import { supabase } from "@/integrations/supabase/client";
import type { ProductRow } from "./types";
import { tidsbegransad } from "./tidscache";
import { hamtaAlla } from "./hamta-alla";

// Tio minuter per Worker-instans (och per sidvisning i webbläsaren). Utan
// tidsgräns syntes en aktiverad eller ändrad artikel inte på kategorisidorna
// eller i sitemapen förrän instansen startades om (se tidscache.ts).
const KATALOG_TTL_MS = 10 * 60 * 1000;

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
