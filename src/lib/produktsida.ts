import { supabase } from "@/integrations/supabase/client";
import { noteraDatafel } from "./datafel";
import { hamtaAlla } from "./hamta-alla";
import { borrEtikett, likvardigaCylindrar } from "./likvardiga";
import { oversatt } from "./oversatt";
import { produktnamn } from "./produktnamn";
import { tidsbegransad } from "./tidscache";
import type { ProductRow } from "./types";

/**
 * Det som produktsidan visar om ANDRA artiklar: motsvarigheter, tillbehör och
 * seriens konfigurator.
 *
 * Förut hämtades det i webbläsaren efter att sidan visats, ur hela katalogen
 * (1,3 MB). Google såg en sida utan en enda länk till ett annat fabrikat, och
 * en besökare på mobil laddade hela katalogen för sex rader (2027-01-01). Nu
 * hämtas bara raderna som visas, på servern, och de står i sidans HTML.
 */

/** En länk till en annan artikel, med grunden för att den visas. */
export interface Artikellank { sku: string; namn: string; marke: string; grund: string | null }

type DbRad = {
  id: string; sku: string; name: string; name_en: string | null; description: string | null; family: string | null;
  brand: { slug: string; name: string } | null; category: { slug: string; name: string } | null;
  product_specs: { key: string; value: string; unit: string | null }[] | null;
};

const KOLUMNER = "id,sku,name,name_en,description,family,brand:brands(slug,name),category:categories!inner(slug,name),product_specs(key,value,unit)";

/** En ProductRow med bara det som urvalet och namnet läser. */
function tillRad(d: DbRad): ProductRow {
  return {
    id: d.id, sku: d.sku, name: d.name, name_en: d.name_en, description: d.description, description_en: null,
    family: d.family, brand: d.brand ?? { slug: "", name: "" }, category: d.category ?? { slug: "", name: "" },
    specs: Object.fromEntries((d.product_specs ?? []).map((s) => [s.key, { value: s.value, unit: s.unit }])),
  } as unknown as ProductRow;
}

// Cylindrarna med bara borrning, slag, standard och typ: det
// likvardigaCylindrar läser. Tio minuter per instans, som katalogen.
const cylinderindex = tidsbegransad(async (): Promise<ProductRow[]> => {
  const rader = await hamtaAlla((fran, till) => supabase
    .from("products")
    .select(KOLUMNER)
    .eq("status", "active")
    .eq("category.slug", "cylinder")
    .in("product_specs.key", ["bore_mm", "stroke_mm", "standard", "cylinder_type"])
    .order("id")
    .range(fran, till));
  return (rader as unknown as DbRad[]).map(tillRad);
}, 10 * 60 * 1000);

// Kopplingar och slangar har ingen borrning; deras storlek är gänga och
// slangdimension. Utan den kontrollen visade en G1/4-koppling för Ø10-slang
// sex "jämförbara" kopplingar, varav fem i andra storlekar (2026-10-02).
const MATT = ["thread", "tube_od_mm"] as const;
const normalt = (v: unknown) => String(v ?? "").toLowerCase().replace(/\s|mm$|^g(?=\d)/g, "");

/**
 * Likvärdiga artiklar i andra fabrikat, högst sex.
 *
 * Cylindrar: samma typ och en borrning som verkligen finns (likvardiga.ts).
 * Övriga: databasens urval på samma kategori, med en etikett som bara säger
 * "samma borrning" när den är lika -- en beräknad likhet är inte en
 * verifierad korsreferens.
 */
export async function hamtaAlternativ(product: ProductRow, locale: string): Promise<Artikellank[]> {
  const lank = (p: ProductRow, grund: string | null): Artikellank => ({ sku: p.sku, namn: produktnamn(p, locale), marke: p.brand.name, grund });
  try {
    if (product.category.slug === "cylinder") {
      const lika = likvardigaCylindrar(product, await cylinderindex());
      if (lika) return lika.map((x) => lank(x.p, x.etikett[locale as keyof typeof x.etikett] ?? x.etikett.en));
    }
    const { data: sim, error } = await supabase.rpc("get_similar_products", { p_sku: product.sku, p_limit: 24 });
    if (error) throw error;
    if (!sim?.length) return [];
    const { data, error: fel } = await supabase
      .from("products")
      .select(KOLUMNER)
      .eq("status", "active")
      .in("sku", sim.map((r) => r.sku))
      .in("product_specs.key", ["bore_mm", ...MATT]);
    if (fel) throw fel;
    const perSku = new Map((data as unknown as DbRad[]).map((d) => [d.sku, tillRad(d)]));
    const egna = MATT.filter((k) => product.specs[k]?.value);
    return sim
      .map((r) => ({ p: perSku.get(r.sku), basis: r.match_basis as string }))
      .filter((x): x is { p: ProductRow; basis: string } => !!x.p)
      .filter((x) => x.basis.startsWith("bore") || egna.length === 0 ||
        egna.every((k) => normalt(x.p.specs[k]?.value) === normalt(product.specs[k]?.value)))
      .slice(0, 6)
      .map((x) => lank(x.p,
        x.basis.startsWith("bore")
          ? borrEtikett(product, x.p, locale) ?? oversatt(locale, "Samma produkttyp — jämför specifikationerna", "Same product type — compare specs")
          : egna.length > 0
            ? oversatt(locale, "Samma gänga och slangdimension", "Same thread and tube size")
            : oversatt(locale, "Samma produkttyp — jämför specifikationerna", "Same product type — compare specs")));
  } catch (e) {
    console.error("alternativ", e);
    noteraDatafel();
    return [];
  }
}

/** Tillbehör och det som hör till artikeln (product_relations). */
export async function hamtaTillbehor(produktId: string, locale: string): Promise<Artikellank[]> {
  try {
    const { data: rel, error } = await supabase.from("product_relations").select("related_product_id").eq("product_id", produktId);
    if (error) throw error;
    if (!rel?.length) return [];
    const { data, error: fel } = await supabase
      .from("products")
      .select("sku,name,name_en,brand:brands(name)")
      .eq("status", "active")
      .in("id", [...new Set(rel.map((r) => r.related_product_id))])
      .order("sku");
    if (fel) throw fel;
    return (data as unknown as { sku: string; name: string; name_en: string | null; brand: { name: string } | null }[])
      .map((p) => ({ sku: p.sku, namn: produktnamn(p, locale), marke: p.brand?.name ?? "", grund: null }));
  } catch (e) {
    console.error("tillbehör", e);
    noteraDatafel();
    return [];
  }
}

/** Seriens konfigurator, om det finns en. */
export async function hamtaKonfigurator(family: string | null): Promise<string | null> {
  const slug = family?.toLowerCase().trim();
  if (!slug) return null;
  const { data, error } = await supabase.from("configurator_families").select("slug").eq("slug", slug).maybeSingle();
  if (error) { noteraDatafel(); return null; }
  return data?.slug ?? null;
}

/** Den aktiva artikel som har ett av numren, i den ordning de står. */
export async function forstaAktiva(nummer: string[]): Promise<string | null> {
  if (nummer.length === 0) return null;
  const { data } = await supabase.from("products").select("sku").eq("status", "active").in("sku", nummer);
  const finns = new Set((data ?? []).map((r) => r.sku));
  return nummer.find((n) => finns.has(n)) ?? null;
}
