import { supabase } from "@/integrations/supabase/client";
import type { ProductRow } from "./types";
import type { PubliktPris } from "./priser";
import { hamtaPublikaPriser } from "./priser-hamta";
import { lasKatalogfil } from "./katalogfil";
import { tidsbegransad } from "./tidscache";
import { hamtaAlla } from "./hamta-alla";

// Tio minuter per Worker-instans (och per sidvisning i webbläsaren). Utan
// tidsgräns syntes en aktiverad eller ändrad artikel inte på kategorisidorna
// eller i sitemapen förrän instansen startades om (se tidscache.ts).
const KATALOG_TTL_MS = 10 * 60 * 1000;

/**
 * Webbläsaren läser hela katalogen med priser ur en enda fil, sparad i
 * Cloudflares nät (/katalog.json, katalogfil.ts). Förut hämtade varje besökare
 * den direkt ur databasen, 18 anrop och cirka 3 MB. Servern läser databasen.
 */
const iWebblasaren = typeof window !== "undefined";

const filer = new Map<string, ReturnType<typeof tidsbegransad<{ artiklar: ProductRow[]; priser: Record<string, PubliktPris> }>>>();
function katalogfilen() {
  // Beskrivningen finns bara på filens språk: en fil per språk.
  const sprak = /^\/(sv|en|de|es)(\/|$)/.exec(window.location.pathname)?.[1] ?? "sv";
  let f = filer.get(sprak);
  if (!f) {
    f = tidsbegransad(async () => {
      const r = await fetch(`/katalog.json?sprak=${sprak}`);
      if (!r.ok) throw new Error(`katalog.json ${r.status}`);
      return lasKatalogfil(await r.json());
    }, KATALOG_TTL_MS);
    filer.set(sprak, f);
  }
  return f();
}

const katalogUrDatabasen = tidsbegransad(hamtaKatalog, KATALOG_TTL_MS);

export function loadCatalog(): Promise<ProductRow[]> {
  if (!iWebblasaren) return katalogUrDatabasen();
  // Går filen inte att läsa hämtas katalogen ur databasen som förut.
  return katalogfilen().then((f) => f.artiklar, () => katalogUrDatabasen());
}

// Priserna fem minuter: de ändras en gång per dag, och korgen läser alltid
// det aktuella priset.
const priserUrDatabasen = tidsbegransad(async () => {
  const skus = (await loadCatalog()).map((p) => p.sku);
  const delar: string[][] = [];
  // publika_priser tar högst 500 åt gången.
  for (let i = 0; i < skus.length; i += 500) delar.push(skus.slice(i, i + 500));
  return Object.assign({}, ...(await Promise.all(delar.map(hamtaPublikaPriser)))) as Record<string, PubliktPris>;
}, 5 * 60 * 1000);

/** Priset för varje artikel som har ett, per artikelnummer. */
export function loadPriser(): Promise<Record<string, PubliktPris>> {
  if (!iWebblasaren) return priserUrDatabasen();
  return katalogfilen().then((f) => f.priser, () => priserUrDatabasen());
}

async function hamtaKatalog(): Promise<ProductRow[]> {
  // Ett anrop i stället för 18 (migration 20261222210000). Funktionen läser med
  // anon-nyckelns rättigheter, så inköpspris och marginal kan inte följa med.
  try {
    const { data, error } = await (supabase as unknown as {
      rpc: (fn: string) => Promise<{ data: unknown; error: unknown }>;
    }).rpc("katalog_json");
    if (!error && Array.isArray(data) && data.length > 0) return data as ProductRow[];
  } catch { /* den gamla vägen nedan */ }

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
  katalogUrDatabasen.rensa();
  priserUrDatabasen.rensa();
  for (const f of filer.values()) f.rensa();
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
