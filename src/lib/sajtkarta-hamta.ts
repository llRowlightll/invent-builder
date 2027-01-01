import { createClient } from "@supabase/supabase-js";
import { GUIDES } from "./guides";
import { loadCatalog } from "./catalog";
import { hamtaAlla } from "./hamta-alla";
import { senasteDatum } from "./lankar";
import { likvardigaCylindrar, motsvarighetsrepresentant } from "./likvardiga";
import { hamtaPublikaPriser } from "./priser-hamta";
import type { Artikelrad, Underlag } from "./sajtkarta";
import { tidsbegransad } from "./tidscache";

type DbRad = { sku: string; updated_at: string | null; family: string | null; brand: { slug: string } | null; category: { slug: string } | null };

/**
 * Underlaget för alla delkartor, en timme per Worker-instans.
 * Motsvarigheterna jämför varje cylinder med hela katalogen; under
 * kundgranskningens last 2026-11-12 gav den gamla sajtkartan 503 "error code:
 * 1102" i 4 av 6 anrop. Ett databasfel sparas aldrig (tidscache.ts).
 */
export const hamtaUnderlag = tidsbegransad(async (): Promise<Underlag> => {
  const sb = createClient(process.env.SUPABASE_URL ?? "", process.env.SUPABASE_PUBLISHABLE_KEY ?? "");
  const [produkter, kategorier, familjer] = await Promise.all([
    // Alla aktiva, sida för sida: utan range gav API:t bara de 1 000 första.
    hamtaAlla<DbRad>((fran, till) =>
      sb.from("products").select("sku,updated_at,family,brand:brands(slug),category:categories(slug)")
        .eq("status", "active").order("id").range(fran, till) as never),
    sb.from("categories").select("slug").order("slug"),
    sb.from("configurator_families").select("slug").order("slug"),
  ]);
  if (produkter.length === 0 || kategorier.error || familjer.error) throw new Error("sajtkarta: underlaget är ofullständigt");

  // Ett pris som syns på sidan är en ändring: datumet är det senaste av
  // artikelns updated_at och prisdatumet (2026-12-15).
  const priser: Record<string, { prisdatum: string | null }> = {};
  const skus = produkter.map((p) => p.sku);
  for (let i = 0; i < skus.length; i += 500) Object.assign(priser, await hamtaPublikaPriser(skus.slice(i, i + 500)));

  const artiklar = produkter.map((p): Artikelrad => ({
    sku: p.sku,
    andrad: senasteDatum(p.updated_at, priser[p.sku]?.prisdatum),
    harPris: !!priser[p.sku],
    familj: p.family,
    kategori: p.category?.slug ?? null,
    fabrikat: p.brand?.slug ?? null,
  }));

  // Motsvarighetssidor: bara cylindrar som har minst en motsvarighet av samma
  // typ och storlek, och en sida per familj och storlek (representanten).
  let motsvarigheter: string[] = [];
  try {
    const katalog = await loadCatalog();
    motsvarigheter = [...new Set(katalog
      .filter((p) => p.category?.slug === "cylinder" && (likvardigaCylindrar(p, katalog, 1)?.length ?? 0) > 0)
      .map((p) => motsvarighetsrepresentant(p, katalog).sku))];
  } catch (e) {
    console.error("sajtkarta: motsvarigheter", e);
  }
  return {
    artiklar, motsvarigheter,
    serier: (familjer.data ?? []).map((f) => f.slug),
    kategorier: (kategorier.data ?? []).map((c) => c.slug),
    guider: GUIDES.map((g) => g.slug),
  };
}, 60 * 60 * 1000);

export function xmlSvar(xml: string): Response {
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

/** Sökmotorn ska försöka igen, inte tro att kartan är tom. */
export function kartfel(e: unknown): Response {
  console.error("sajtkarta", e);
  return new Response("sajtkartan kan inte byggas just nu", { status: 503, headers: { "Retry-After": "600" } });
}
