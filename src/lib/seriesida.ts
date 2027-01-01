import { supabase } from "@/integrations/supabase/client";
import { noteraDatafel } from "./datafel";
import { hamtaPublikaPriser } from "./priser-hamta";
import { hamtaAlternativ, type Artikellank } from "./produktsida";
import { produktnamn } from "./produktnamn";
import { serieoversikt, type Oversikt } from "./serieoversikt";
import type { ProductRow } from "./types";

export interface Seriesida extends Oversikt {
  marke: { slug: string; namn: string } | null;
  motsvarigheter: Artikellank[];
  /** Artikeln motsvarigheterna bygger på, för länken till tabellen. */
  representant: string | null;
}

const TOM: Seriesida = { marke: null, artiklar: [], storlekar: [], antalPris: 0, dagspris: 0, fran: null, standard: null, motsvarigheter: [], representant: null };

type DbRad = Omit<ProductRow, "specs"> & { product_specs: { key: string; value: string; unit: string | null }[] | null };

/** Seriens artiklar, priser och motsvarigheter. Ett fel ger en tom översikt, aldrig en trasig sida. */
export async function hamtaSeriesida(slug: string, locale: string): Promise<Seriesida> {
  try {
    const { data, error } = await supabase
      .from("products")
      .select("id,sku,name,name_en,description,description_en,family,lead_time_days,brand:brands(slug,name),category:categories(slug,name),product_specs(key,value,unit)")
      .eq("status", "active")
      .ilike("family", slug)
      .in("product_specs.key", ["bore_mm", "stroke_mm", "port", "standard", "cylinder_type", "mode_of_operation", "max_pressure", "piston_force_6bar_N"])
      .order("sku")
      .limit(1000);
    if (error) throw error;
    const rader = (data as unknown as DbRad[]).map(({ product_specs, ...p }) => ({
      ...p,
      specs: Object.fromEntries((product_specs ?? []).map((s) => [s.key, { value: s.value, unit: s.unit }])),
    })) as ProductRow[];
    if (rader.length === 0) return TOM;

    const priser = await hamtaPublikaPriser(rader.map((p) => p.sku));
    const o = serieoversikt(rader, priser, (p) => produktnamn(p, locale));
    // Serien som helhet jämförs med serier; finns bara enskilda artiklar tas en i mitten.
    const egen = rader.find((p) => p.sku.toLowerCase().endsWith(`-${slug.toLowerCase()}`));
    const rep = egen ?? rader.find((p) => p.sku === o.artiklar[Math.floor(o.artiklar.length / 2)]?.sku) ?? rader[0];
    return {
      ...o,
      marke: rader[0].brand ? { slug: rader[0].brand.slug, namn: rader[0].brand.name } : null,
      motsvarigheter: rep.category?.slug === "cylinder" ? await hamtaAlternativ(rep, locale) : [],
      representant: rep.sku,
    };
  } catch (e) {
    console.error("seriesida", e);
    noteraDatafel();
    return TOM;
  }
}
