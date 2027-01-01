import { supabase } from "@/integrations/supabase/client";
import { valjSerieprodukt } from "@/lib/catalog/series-product";
import type { ConfigRule } from "@/lib/configurator-engine";

/**
 * Allt konfiguratorn behöver för en familj, hämtat på servern.
 *
 * Förut hämtade sidan detta i webbläsaren i sju anrop efter varandra. Google
 * och den som väntade såg 38 ord och en snurra (2027-01-01: 34 av 34 hämtade
 * konfiguratorsidor bortvalda ur indexet).
 */
export interface Family {
  id: string;
  slug: string;
  name: string;
  title: string;
  category_slug: string;
  order_code_template: string;
  description: string;
  standard: string | null;
  stroke_min_mm: number | null;
  stroke_max_mm: number | null;
  /** Pekar ut vilket regelset i config_rules som gäller för familjen. */
  rules_schema_id: string | null;
}
export interface ParamValue { id: string; code: string; label: string; description: string | null; sort_order: number }
export interface Param {
  id: string;
  param_key: string;
  label: string;
  param_type: string;
  sort_order: number;
  required: boolean;
  /** Eget spann för numeriska positioner; faller tillbaka på familjens slag. */
  min_value: number | null;
  max_value: number | null;
  /**
   * Ska kodens tecken visas ovanför etiketten?
   *
   * För DSBC och P1D är koden det kunden ska ANGE vid beställning -- "PPV",
   * "D3", "S" -- och etiketten ensam räcker inte ("mm" betyder ingenting utan
   * sin siffra). För KPZ är koden ett INDEX i AVENTICS beställtabell: kunden
   * skulle se "009" ovanför "80 mm", vilket inte säger någonting.
   *
   * En flagga, inte en gissningsregel. Varje innehållsbaserad heuristik jag
   * prövade föll på någon av de tre familjerna.
   */
  show_code: boolean | null;
  values: ParamValue[];
}
export interface FamilyDoc { source_file: string; doc_title: string | null; chunks: number }
export interface Accessory {
  id: string; accessory_code: string; name: string; description: string | null; accessory_category: string | null; sort_order: number;
}
export interface Konfiguration {
  family: Family;
  params: Param[];
  rules: ConfigRule[];
  docs: FamilyDoc[];
  accessories: Accessory[];
  /** Seriens katalogpost, när den finns (valjSerieprodukt). */
  seriesProduct: { id: string; sku: string; name: string } | null;
}

/** Familjens konfigurator, eller null när familjen inte finns. Ett databasfel kastas. */
export async function hamtaKonfiguration(slug: string): Promise<Konfiguration | null> {
  const { data: fam, error } = await supabase
    .from("configurator_families")
    .select("id,slug,name,title,category_slug,order_code_template,description,standard,stroke_min_mm,stroke_max_mm,rules_schema_id")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!fam) return null;
  const family = fam as unknown as Family;

  const [params, rules, docs, accessories, produkter] = await Promise.all([
    supabase
      .from("configurator_params")
      .select("id,param_key,label,param_type,sort_order,required,min_value,max_value,show_code,values:configurator_param_values(id,code,label,description,sort_order)")
      .eq("family_id", family.id)
      .order("sort_order"),
    // Katalogens villkor för familjen. Utan dem kunde konfiguratorn bygga
    // orderkoder tillverkaren inte kan leverera.
    family.rules_schema_id
      ? supabase.from("config_rules").select("severity, if_json, message_sv, message_en, goto_step").eq("schema_id", family.rules_schema_id)
      : Promise.resolve({ data: [], error: null }),
    supabase.rpc("get_family_documents", { p_family_slug: slug }),
    supabase.from("product_accessories").select("id,accessory_code,name,description,accessory_category,sort_order").eq("family_id", family.id).order("sort_order"),
    // ALLA rader i familjen, inte `limit 1`: DSNU har tolv, och en godtycklig
    // av dem satte namnet "Festo DSNU-40 Round Cylinder" på en 32-konfiguration.
    supabase.from("products").select("id,sku,name").eq("status", "active").ilike("family", slug),
  ]);
  // Utan valen eller villkoren går det att bygga en kod som inte finns.
  if (params.error) throw params.error;
  if (rules.error) throw rules.error;

  return {
    family,
    params: ((params.data ?? []) as unknown as Param[]).map((p) => ({
      ...p, values: [...(p.values ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    })),
    rules: (rules.data ?? []) as unknown as ConfigRule[],
    docs: (docs.data ?? []) as FamilyDoc[],
    accessories: (accessories.data ?? []) as unknown as Accessory[],
    seriesProduct: valjSerieprodukt(family.slug, produkter.data ?? []),
  };
}
