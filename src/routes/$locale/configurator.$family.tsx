import { oversatt } from "@/lib/oversatt";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { makeT, type Locale } from "@/lib/i18n";
import { validate, type ConfigRule } from "@/lib/configurator-engine";
import { fillOrderCodeTemplate, isNoCode, stripLeadingCode } from "@/lib/catalog/order-code-template";
import { clearValue, hasValue, isSelected, toggleValue } from "@/lib/catalog/selection-state";
import { variantOf } from "@/lib/catalog/dsbc";
// configurator_params.label och .value-label är EN kolumn, skriven på
// engelska. 154 av 156 familjer visade därför "Bore diameter (mm)" och
// "Without sensing" mitt på den svenska sidan.
import { konfigRubrik, konfigVal, tillbehorNamn } from "@/lib/konfiguratortexter";
import { addToShoppingList } from "@/lib/cart";
import { valjSerieprodukt } from "@/lib/catalog/series-product";
import { dokumenttitel } from "@/lib/dokumenttitel";
import { familjetitel } from "@/lib/familjenamn";
import { SITE, hreflangLinks } from "@/lib/site";
import { FileText } from "lucide-react";

// Types
interface Family {
  id: string;
  slug: string;
  name: string;
  title: string;
  category_slug: string;
  order_code_template: string;
  description: string;
  standard: string;
  stroke_min_mm: number;
  stroke_max_mm: number;
  /** Pekar ut vilket regelset i config_rules som gäller för familjen. */
  rules_schema_id: string | null;
}
interface ParamValue {
  id: string;
  code: string;
  label: string;
  description: string;
  sort_order: number;
}
/**
 * Enheten för en numerisk parameter, ur nyckelns namn.
 *
 * Fältet skrev alltid "mm". Det stämmer för slag och förlängningar, men
 * DSBC:s kolvhastighet (speed_ms, 0–3 m/s) blev "0–3 mm", och antalet
 * ventilplatser i elva ventilterminaler fick också "mm" (granskning
 * 2026-10-02). Tabellen har ingen enhetskolumn, men nycklarna bär enheten.
 */
function enhetFor(nyckel: string): string {
  if (/_ms$/.test(nyckel)) return "m/s";
  if (nyckel === "stations") return "";
  return "mm";
}

interface Param {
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
interface FamilyDoc {
  source_file: string;
  doc_title: string | null;
  chunks: number;
}
interface Accessory {
  id: string;
  accessory_code: string;
  name: string;
  description: string;
  accessory_category: string;
  sort_order: number;
}

type FamSeo = {
  name: string;
  category_slug: string;
  standard: string | null;
  stroke_min_mm: number | null;
  stroke_max_mm: number | null;
};

// "ett" för neutrum (gripdon, vriddon), annars "en".
// Tyska och spanska sedan kritikerrundan 2026-11-18 (de fick förut engelska).
const CAT_NOUN: Record<string, { sv: string; en: string; de: string; es: string; ett?: boolean }> = {
  cylinder: { sv: "pneumatikcylinder", en: "pneumatic cylinder", de: "Pneumatikzylinder", es: "cilindro neumático" },
  "electric-actuator": { sv: "elektrisk aktuator", en: "electric actuator", de: "elektrischer Antrieb", es: "actuador eléctrico" },
  "linear-module": { sv: "linjärmodul", en: "linear module", de: "Linearmodul", es: "módulo lineal" },
  gripper: { sv: "gripdon", en: "gripper", de: "Greifer", es: "pinza", ett: true },
  valve: { sv: "ventil", en: "valve", de: "Ventil", es: "válvula" },
  "rotary-actuator": { sv: "vriddon", en: "rotary actuator", de: "Schwenkantrieb", es: "actuador giratorio", ett: true },
  "valve-terminal": { sv: "ventilterminal", en: "valve terminal", de: "Ventilinsel", es: "terminal de válvulas" },
  vacuum: { sv: "vakuumkomponent", en: "vacuum component", de: "Vakuumkomponente", es: "componente de vacío" },
  "shock-absorber": { sv: "stötdämpare", en: "shock absorber", de: "Stoßdämpfer", es: "amortiguador" },
  fitting: { sv: "snabbkoppling", en: "push-in fitting", de: "Steckverbindung", es: "racor instantáneo" },
};
const KOMPONENT: Record<string, string> = { sv: "komponent", en: "component", de: "Komponente", es: "componente" };

function catNoun(slug: string | null | undefined, locale: string): string {
  const n = slug ? CAT_NOUN[slug] : undefined;
  const l = (["sv", "en", "de", "es"].includes(locale) ? locale : "en") as "sv" | "en" | "de" | "es";
  return n ? n[l] : KOMPONENT[l];
}

/** Substantivet med obestämd artikel: "en pneumatikcylinder", "ett gripdon", "a gripper". */
function catNounWithArticle(slug: string | null | undefined, locale: string): string {
  const noun = catNoun(slug, locale);
  if (locale === "sv") return `${slug && CAT_NOUN[slug]?.ett ? "ett" : "en"} ${noun}`;
  return `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
}

// Unique, data-driven intro per configurator family — used for the SSR meta
// description (head) and the visible on-page text. Long-tail SEO across 159 pages.
//
// Löftet: artikelnumret direkt, pris och leveranstid i offerten inom 1–2
// arbetsdagar. Texten lovade förut "en offert direkt", vilket resten av
// sajten inte säger (kritikerrundan 2026-11-18).
const OFFERT: Record<string, string> = {
  sv: "Välj mått och tillval och få artikelnumret direkt. Pris och leveranstid får du i offerten inom 1–2 arbetsdagar.",
  en: "Choose dimensions and options and get the part number instantly. Price and lead time come in the quote within 1–2 working days.",
  de: "Abmessungen und Optionen wählen und sofort die Bestellnummer erhalten. Preis und Lieferzeit erhalten Sie im Angebot innerhalb von 1–2 Arbeitstagen.",
  es: "Elija dimensiones y opciones y obtenga la referencia al instante. El precio y el plazo de entrega llegan en la oferta en 1–2 días laborables.",
};

function configuratorIntro(fam: FamSeo | null, locale: string): string {
  const sv = locale === "sv";
  const offert = OFFERT[locale] ?? OFFERT.en;
  if (!fam) {
    const inled: Record<string, string> = {
      sv: "Konfigurera din komponent efter dina mått.", en: "Configure your component to your dimensions.",
      de: "Konfigurieren Sie Ihre Komponente nach Ihren Maßen.", es: "Configure su componente según sus dimensiones.",
    };
    return `${inled[locale] ?? inled.en} ${offert}`;
  }
  if (locale === "de" || locale === "es") {
    const noun = catNoun(fam.category_slug, locale);
    const de = locale === "de";
    const std = fam.standard ? (de ? ` nach ${fam.standard}` : ` según ${fam.standard}`) : "";
    const harSlag = (fam.stroke_max_mm ?? 0) > (fam.stroke_min_mm ?? 0);
    const slag = harSlag ? (de ? ` mit Hub ${fam.stroke_min_mm}–${fam.stroke_max_mm} mm` : ` con carrera de ${fam.stroke_min_mm}–${fam.stroke_max_mm} mm`) : "";
    return de
      ? `${fam.name} konfigurieren — ${noun}${std}${slag}. ${offert}`
      : `Configure ${fam.name} — ${noun}${std}${slag}. ${offert}`;
  }
  const noun = catNounWithArticle(fam.category_slug, locale);
  const std = fam.standard ? (oversatt(locale, " enligt {0}", " to {0}", [fam.standard])) : "";
  const hasStroke = (fam.stroke_max_mm ?? 0) > (fam.stroke_min_mm ?? 0);
  const stroke = hasStroke
    ? oversatt(locale, " med slaglängd {0}–{1} mm", " with stroke {0}–{1} mm", [fam.stroke_min_mm, fam.stroke_max_mm])
    : "";
  return oversatt(locale, "Konfigurera din {0} — {1}{2}{3}. {4}", "Configure your {0} — {1}{2}{3}. {4}", [fam.name, noun, std, stroke, offert]);
}

const KONFIGURERA: Record<string, string> = { sv: "Konfigurera", en: "Configure", de: "Konfigurieren", es: "Configurar" };

/** Sidans fasta texter på fyra språk. */
const UI: Record<string, Record<"sv" | "en" | "de" | "es", string>> = {
  slag: { sv: "Slag", en: "Stroke", de: "Hub", es: "Carrera" },
  konfigurator: { sv: "Konfigurator", en: "Configurator", de: "Konfigurator", es: "Configurador" },
  ejHittad: { sv: "Produktfamilj ej hittad", en: "Product family not found", de: "Produktfamilie nicht gefunden", es: "Familia de productos no encontrada" },
  tillbaka: { sv: "Tillbaka till alla produkter", en: "Back to all products", de: "Zurück zu allen Produkten", es: "Volver a todos los productos" },
  taBort: { sv: " — klicka igen för att ta bort valet", en: " — click again to remove", de: " — erneut klicken zum Entfernen", es: " — haga clic de nuevo para quitar" },
  blockerad: { sv: "Kombinationen går inte att beställa", en: "This combination cannot be ordered", de: "Diese Kombination ist nicht bestellbar", es: "Esta combinación no se puede pedir" },
  orderkod: { sv: "Orderkod", en: "Order code", de: "Bestellcode", es: "Código de pedido" },
  klar: { sv: "Klar att beställa", en: "Ready to order", de: "Bestellbereit", es: "Lista para pedir" },
  fyllI: { sv: "Fyll i alla obligatoriska val", en: "Complete all required options", de: "Alle Pflichtoptionen ausfüllen", es: "Complete todas las opciones obligatorias" },
  antal: { sv: "Antal", en: "Quantity", de: "Menge", es: "Cantidad" },
  tillagd: { sv: "✓ Tillagd i listan", en: "✓ Added to the cart", de: "✓ In den Warenkorb gelegt", es: "✓ Añadido al carrito" },
  laggTill: { sv: "Lägg till i inköpslistan", en: "Add to cart", de: "In den Warenkorb", es: "Añadir al carrito" },
  tillListan: { sv: "Gå till inköpslistan — begär offert eller beställ →", en: "Go to the cart — request a quote or order →", de: "Zum Warenkorb — Angebot anfordern oder bestellen →", es: "Ir al carrito — solicitar oferta o pedir →" },
  underlag: { sv: "Underlag", en: "Source documents", de: "Unterlagen", es: "Documentación" },
  kalla: { sv: "Beställnyckel och villkor är hämtade ur tillverkarens katalog.", en: "Ordering key and conditions are taken from the manufacturer's catalogue.", de: "Bestellschlüssel und Bedingungen stammen aus dem Katalog des Herstellers.", es: "La clave de pedido y las condiciones proceden del catálogo del fabricante." },
};
const ui = (key: keyof typeof UI, locale: string) => UI[key][(["sv", "en", "de", "es"].includes(locale) ? locale : "en") as "sv" | "en" | "de" | "es"];

export const Route = createFileRoute("/$locale/configurator/$family")({
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("configurator_families")
      .select("name, category_slug, standard, stroke_min_mm, stroke_max_mm")
      .eq("slug", params.family)
      .maybeSingle();
    // En familj som inte finns svarar 404 (se product.$sku.tsx).
    if (!error && !data) throw notFound();
    return { fam: (data as FamSeo | null) ?? null };
  },
  head: ({ params, loaderData }) => {
    const sv = params.locale === "sv";
    const fam = (loaderData as { fam: FamSeo | null } | undefined)?.fam ?? null;
    const name = fam?.name ?? params.family.toUpperCase();
    const noun = catNoun(fam?.category_slug, params.locale);
    const kundanpassad = fam?.category_slug && CAT_NOUN[fam.category_slug]?.ett ? "kundanpassat" : "kundanpassad";
    return {
      meta: [
        {
          title: sv
            ? `Konfigurera ${name} – ${kundanpassad} ${noun} | Maskinval`
            : params.locale === "de"
              ? `${name} konfigurieren – ${noun} | Maskinval`
              : params.locale === "es"
                ? `Configurar ${name} – ${noun} | Maskinval`
                : `Configure ${name} – custom ${noun} | Maskinval`,
        },
        { name: "description", content: configuratorIntro(fam, params.locale) },
      ],
      links: [
        { rel: "canonical", href: `${SITE}/${params.locale}/configurator/${params.family}` },
        ...hreflangLinks(`configurator/${params.family}`),
      ],
    };
  },
  component: ConfiguratorPage,
});

function ConfiguratorPage() {
  const { locale, family: familySlug } = Route.useParams();
  const t = makeT(locale as Locale);
  const { fam: seo } = Route.useLoaderData();
  const [family, setFamily] = useState<Family | null>(null);
  const [params, setParams] = useState<Param[]>([]);
  const [accessories, setAccessories] = useState<Accessory[]>([]);
  const [selections, setSelections] = useState<
    Record<string, string | string[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [tillagdILista, setTillagdILista] = useState(false);
  const [qty, setQty] = useState(1);
  /**
   * Seriens katalogpost, när den finns.
   *
   * Den konfigurerade artikeln ÄR inte en katalogpost -- katalogen har serien
   * ("FESTO-DSNU"), konfiguratorn bygger varianten ("DSNU-32-100-PPS-A"). Id:t
   * följer ändå med på raden så offerten kan visa märke och leveranstid, och
   * så administratören ser vilken serie det gäller. 15 av 169 familjer saknar
   * katalogpost helt; då blir det null och raden bär bara koden.
   */
  const [seriesProduct, setSeriesProduct] = useState<{ id: string; sku: string; name: string } | null>(null);
  // Katalogens villkor för familjen. Utan dem kunde konfiguratorn bygga
  // orderkoder tillverkaren inte kan leverera -- den byggde koden med ren
  // strängersättning och kontrollerade ingenting.
  const [rules, setRules] = useState<ConfigRule[]>([]);
  // Tillverkarens underlag för familjen. Dokumenten har legat inlästa i
  // knowledge_chunks hela tiden men gick inte att nå per familj: chunkarna
  // taggades med kategori ("cylinder"), inte familj ("dsbc").
  const [docs, setDocs] = useState<FamilyDoc[]>([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setSelections({});
      setTillagdILista(false);
      setQty(1);
      setSeriesProduct(null);

      const { data: fam } = await supabase
        .from("configurator_families")
        .select("*")
        .eq("slug", familySlug)
        .single();

      if (!fam) {
        setLoading(false);
        return;
      }
      setFamily(fam as unknown as Family);

      // Seriens katalogpost. products.family bär familjens slug för 154 av 169
      // familjer; resten har ingen och raden bär då bara orderkoden.
      //
      // ALLA rader i familjen hämtas, inte `limit 1`: DSNU har tolv, och en
      // godtycklig av dem satte namnet "Festo DSNU-40 Round Cylinder" på en
      // 32-konfiguration. valjSerieprodukt() väljer bestämt, och namnet tas
      // inte härifrån alls.
      supabase
        .from("products")
        .select("id, sku, name")
        .eq("status", "active")
        .ilike("family", fam.slug)
        .then(({ data }) => setSeriesProduct(valjSerieprodukt(fam.slug, data ?? [])));

      const { data: paramRows } = await supabase
        .from("configurator_params")
        .select("*")
        .eq("family_id", fam.id)
        .order("sort_order");

      const paramIds = (paramRows || []).map((p: Record<string, unknown>) => p.id as string);

      const { data: valueRows } = paramIds.length
        ? await supabase
            .from("configurator_param_values")
            .select("*")
            .in("param_id", paramIds)
            .order("sort_order")
        : { data: [] };

      const enriched = (paramRows || []).map(
        (p: Record<string, unknown>) => ({
          ...p,
          values: (valueRows || []).filter(
            (v: Record<string, unknown>) => v.param_id === p.id
          ),
        })
      );
      setParams(enriched as unknown as Param[]);

      // Reglerna ligger i config_rules, som configurator-engine redan kan köra.
      // Familjespåret läste dem bara aldrig.
      const schemaId = (fam as Record<string, unknown>).rules_schema_id as string | null;
      if (schemaId) {
        const { data: ruleRows } = await supabase
          .from("config_rules")
          .select("severity, if_json, message_sv, message_en, goto_step")
          .eq("schema_id", schemaId);
        setRules((ruleRows || []) as unknown as ConfigRule[]);
      } else {
        setRules([]);
      }

      const { data: docRows } = await supabase.rpc("get_family_documents", {
        p_family_slug: familySlug,
      });
      setDocs((docRows ?? []) as FamilyDoc[]);

      const { data: acc } = await supabase
        .from("product_accessories")
        .select("*")
        .eq("family_id", fam.id)
        .order("sort_order");
      setAccessories((acc || []) as unknown as Accessory[]);

      setLoading(false);
    }
    load();
  }, [familySlug]);

  const orderCode = useMemo(() => {
    if (!family) return "";
    return fillOrderCodeTemplate(
      family.order_code_template || family.name,
      selections,
      new Set(params.filter((p) => p.required).map((p) => p.param_key)),
    );
  }, [family, selections, params]);

  /**
   * Kör katalogens villkor mot valen. Numeriska fält kommer in som strängar
   * från formuläret, men reglerna jämför tal (t.ex. slag > 1500), så de
   * konverteras först -- annars blir "600" > 500 en strängjämförelse.
   */
  const validation = useMemo(() => {
    if (rules.length === 0) return [];
    const ctx: Record<string, unknown> = {};
    for (const p of params) {
      const raw = selections[p.param_key];
      const v = Array.isArray(raw) ? raw.join(" ") : (raw ?? "");
      ctx[p.param_key] = p.param_type === "number" ? Number(v || 0) : v;
    }
    // Beställnyckeln kan ha flera utföranden med olika gränser och tillval --
    // DSBC har fyra tabeller där t.ex. klämenhet går till 2000 mm medan basen
    // går till 2800. Vilken som gäller framgår av valen själva, och reglerna
    // vaktas på det här fältet i stället för att upprepa villkoret i var och
    // en av dem.
    //
    // BEGRÄNSNING: variantOf() känner bara DSBC:s fyra tabeller. För övriga
    // 158 familjer returnerar den "base", vilket är ofarligt (deras regler
    // vaktas inte på variant) men inte generellt. När nästa familj visar sig
    // ha flera beställtabeller hör mappningen hemma i configurator_families,
    // inte i en importerad funktion -- den här raden är då platsen att ändra.
    ctx.variant = variantOf(ctx as Record<string, string | number>).id;
    return validate(rules, ctx, locale);
  }, [rules, params, selections, locale]);

  const blocking = validation.filter((m) => m.level === "error");

  const allRequiredChosen = params
    .filter((p) => p.required)
    .every((p) => {
      const val = selections[p.param_key];
      if (val === undefined || val === "") return false;
      return true;
    });

  // En kod som bryter mot katalogen är inte beställbar, hur ifylld den än är.
  const isComplete = allRequiredChosen && blocking.length === 0;

  // Klick på ett redan valt värde TAR BORT valet (se selection-state.ts).
  // Konfiguratorn gick tidigare bara att trycka på, så ett felklick kunde bara
  // ångras genom att välja något annat eller börja om med "Rensa alla val".
  function select(key: string, value: string, type: string) {
    setSelections((prev) => toggleValue(prev, key, value, type));
  }

  // SSR-visible content from the loader (the family loads client-side, but the
  // loader gives us name/category/standard/stroke so Googlebot sees a real,
  // unique page instead of a bare spinner — avoids soft 404).
  if (loading)
    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        {seo && (
          <header className="mb-8">
            <h1 className="text-3xl font-bold text-foreground">{locale === "de" ? `${seo.name} konfigurieren` : `${KONFIGURERA[locale] ?? KONFIGURERA.en} ${seo.name}`}<span className="font-normal text-muted-foreground"> – {catNoun(seo.category_slug, locale)}</span></h1>
            <p className="text-sm text-muted-foreground mt-3 leading-relaxed max-w-2xl">{configuratorIntro(seo, locale)}</p>
            <div className="flex items-center gap-3 mt-3">
              {seo.standard && (
                <span className="inline-block px-2 py-1 text-xs bg-info/10 text-info rounded font-medium">{seo.standard}</span>
              )}
              {seo.stroke_min_mm != null && seo.stroke_max_mm != null && seo.stroke_max_mm > 0 && (
                <span className="inline-block px-2 py-1 text-xs bg-muted text-muted-foreground rounded">
                  {ui("slag", locale)}: {seo.stroke_min_mm}–{seo.stroke_max_mm} mm
                </span>
              )}
            </div>
          </header>
        )}
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin h-8 w-8 border-4 border-info border-t-transparent rounded-full" />
        </div>
      </div>
    );

  if (!family)
    return (
      <div className="p-8 text-center text-muted-foreground">
        <p className="text-lg font-medium mb-2">{ui("ejHittad", locale)}</p>
        <Link
          to={"/$locale/configure" as never}
          params={{ locale } as never}
          className="text-info hover:underline text-sm"
        >
          {ui("tillbaka", locale)}
        </Link>
      </div>
    );

  const etiketter: Record<string, [string, string, string, string]> = {
    cylinder: ["Cylindrar", "Cylinders", "Zylinder", "Cilindros"],
    "electric-actuator": ["Elektriska ställdon", "Electric actuators", "Elektrische Antriebe", "Actuadores eléctricos"],
    "linear-module": ["Linjärmoduler", "Linear modules", "Linearmodule", "Módulos lineales"],
    gripper: ["Gripdon", "Grippers", "Greifer", "Pinzas"],
    "rotary-actuator": ["Vridenheter", "Rotary actuators", "Schwenkantriebe", "Actuadores giratorios"],
    valve: ["Ventiler", "Valves", "Ventile", "Válvulas"],
    "valve-terminal": ["Ventilterminaler", "Valve terminals", "Ventilinseln", "Terminales de válvulas"],
    vacuum: ["Vakuum", "Vacuum", "Vakuum", "Vacío"],
    "shock-absorber": ["Stötdämpare", "Shock absorbers", "Stoßdämpfer", "Amortiguadores"],
    fitting: ["Kopplingar", "Fittings", "Steckverbindungen", "Racores"],
  };
  const lIndex = ["sv", "en", "de", "es"].indexOf(locale);
  const sprakIndex = lIndex === -1 ? 1 : lIndex;
  const categoryLabels: Record<string, string> = Object.fromEntries(
    Object.entries(etiketter).map(([k, v]) => [k, v[sprakIndex]]),
  );

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-6">
        <Link to={"/$locale/configure" as never} params={{ locale } as never} className="hover:text-info">
          {ui("konfigurator", locale)}
        </Link>
        <span>›</span>
        <span className="text-muted-foreground">
          {categoryLabels[family.category_slug] || family.category_slug}
        </span>
        <span>›</span>
        <span className="text-foreground font-medium">{family.name}</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        {/* Rubriken säger vad sidan gör, inte bara seriens kod (SEO-granskningen
            2026-11-17: rubriken var "ADN"). */}
        <h1 className="text-3xl font-bold text-foreground">{locale === "de" ? `${family.name} konfigurieren` : `${KONFIGURERA[locale] ?? KONFIGURERA.en} ${family.name}`}<span className="font-normal text-muted-foreground"> – {catNoun(family.category_slug, locale)}</span></h1>
        <p className="text-muted-foreground mt-1 text-lg">{familjetitel(family, locale)}</p>
        <p className="text-sm text-muted-foreground mt-3 leading-relaxed max-w-2xl">
          {configuratorIntro(
            {
              name: family.name,
              category_slug: family.category_slug,
              standard: family.standard,
              stroke_min_mm: family.stroke_min_mm,
              stroke_max_mm: family.stroke_max_mm,
            },
            locale
          )}
        </p>
        <div className="flex items-center gap-3 mt-3">
          {family.standard && (
            <span className="inline-block px-2 py-1 text-xs bg-info/10 text-info rounded font-medium">
              {family.standard}
            </span>
          )}
          {family.stroke_min_mm != null && family.stroke_max_mm != null && (
            <span className="inline-block px-2 py-1 text-xs bg-muted text-muted-foreground rounded">
              {ui("slag", locale)}: {family.stroke_min_mm}–{family.stroke_max_mm} mm
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: configuration steps */}
        <div className="lg:col-span-2 space-y-4">
          {params.map((param, idx) => (
            <div
              key={param.id}
              className="bg-white border border-border rounded-xl p-5 shadow-sm"
            >
              <div className="flex items-center gap-3 mb-4">
                <span className="w-7 h-7 flex items-center justify-center rounded-full bg-primary text-primary-foreground text-sm font-bold flex-shrink-0">
                  {idx + 1}
                </span>
                <h3 className="font-semibold text-foreground">{konfigRubrik(param.label, locale)}</h3>
                {!param.required && (
                  <span className="text-xs text-muted-foreground ml-auto bg-muted px-2 py-0.5 rounded">
                    {oversatt(locale, "Valfritt", "Optional")}
                  </span>
                )}
                {hasValue(selections, param.param_key) && (
                  <span className="ml-auto flex items-center gap-2">
                    <span className="text-xs text-green-600 font-medium flex items-center gap-1">
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                      {oversatt(locale, "Valt", "Selected")}
                    </span>
                    {/* Ett steg i taget, utan att slå ut resten av konfigurationen. */}
                    <button
                      type="button"
                      onClick={() =>
                        setSelections((prev) => clearValue(prev, param.param_key))
                      }
                      className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
                    >
                      {oversatt(locale, "Rensa", "Clear")}
                    </button>
                  </span>
                )}
              </div>

              {param.param_type === "number" && (() => {
                // Varje numerisk position har sitt eget spann. Tidigare ärvde
                // alla slaglängdens, så kolvstångsförlängningen (max 500) och
                // gängförlängningen (max 70) bjöd in till 2800 mm.
                const lo = param.min_value ?? family.stroke_min_mm ?? 1;
                const hi = param.max_value ?? family.stroke_max_mm ?? 99999;
                return (
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    aria-label={konfigRubrik(param.label, locale)}
                    min={lo}
                    max={hi}
                    placeholder={`${lo}–${hi}`}
                    value={(selections[param.param_key] as string) || ""}
                    onChange={(e) =>
                      setSelections((prev) => ({
                        ...prev,
                        [param.param_key]: e.target.value,
                      }))
                    }
                    className="w-36 border border-border rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-cta/40 focus:border-transparent"
                  />
                  <span className="text-sm text-muted-foreground">{enhetFor(param.param_key)}</span>
                  <span className="text-xs text-muted-foreground">
                    ({lo}–{hi}{enhetFor(param.param_key) ? ` ${enhetFor(param.param_key)}` : ""})
                  </span>
                </div>
                );
              })()}

              {(param.param_type === "select" ||
                param.param_type === "multiselect") && (
                <div className="flex flex-wrap gap-2">
                  {param.values.map((val) => {
                    const selected = isSelected(selections, param.param_key, val.code);
                    return (
                      <button
                        key={val.id}
                        onClick={() =>
                          select(param.param_key, val.code, param.param_type)
                        }
                        aria-pressed={selected}
                        title={
                          (val.description || konfigVal(val.label, locale)) +
                          (selected ? ui("taBort", locale) : "")
                        }
                        className={`px-3 py-2 rounded-lg border text-sm font-medium transition-all text-left ${
                          selected
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-white text-foreground border-border hover:border-cta/40 hover:bg-cta/5"
                        }`}
                      >
                        {/* Bortvalet har ingen kod att visa -- "none" är en
                            sentinel, inte något kunden skriver i beställningen. */}
                        {param.show_code !== false && !isNoCode(val.code) && (
                          <span className="block font-semibold">{val.code}</span>
                        )}
                        <span
                          className={`block text-xs mt-0.5 ${selected ? "text-primary-foreground/80" : "text-muted-foreground"}`}
                        >
                          {stripLeadingCode(konfigVal(val.label, locale), val.code)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Right: sticky order code panel */}
        <div className="space-y-4">
          {/* Live order code */}
          <div className="bg-primary text-primary-foreground rounded-xl p-5 sticky top-20">
            <p className="text-xs text-primary-foreground/75 uppercase tracking-wider mb-2">
              {ui("orderkod", locale)}
            </p>
            <p className="font-mono text-base font-bold break-all leading-tight min-h-[2.5rem]">
              {orderCode || family.name + "-..."}
            </p>

            {validation.length > 0 && (
              <ul className="mt-4 space-y-2">
                {validation.map((m, i) => (
                  <li
                    key={i}
                    className={`text-xs leading-snug rounded-md px-2.5 py-2 ${
                      m.level === "error"
                        ? "bg-red-500/15 text-red-200 border border-red-500/30"
                        : m.level === "warn"
                          ? "bg-amber-500/15 text-amber-200 border border-amber-500/30"
                          : "bg-sky-500/10 text-sky-200 border border-sky-500/25"
                    }`}
                  >
                    {m.message}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 pt-4 border-t border-primary-foreground/20">
              <div className="flex items-center gap-2 mb-3">
                <div
                  className={`w-2 h-2 rounded-full ${
                    blocking.length > 0
                      ? "bg-red-400"
                      : isComplete
                        ? "bg-green-400"
                        : "bg-yellow-400"
                  }`}
                />
                <span className="text-xs text-primary-foreground/85">
                  {blocking.length > 0
                    ? ui("blockerad", locale)
                    : isComplete
                      ? ui("klar", locale)
                      : ui("fyllI", locale)}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="konf-antal">{ui("antal", locale)}</label>
                <input
                  id="konf-antal"
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => {
                    setQty(Math.max(1, Math.floor(Number(e.target.value) || 1)));
                    setTillagdILista(false);
                  }}
                  className="w-16 py-2.5 rounded-lg bg-primary-foreground/10 border border-primary-foreground/30 text-center text-sm text-primary-foreground"
                />
                <button
                  disabled={!isComplete}
                  onClick={() => {
                    // Knappen satte förut bara en boolean: den bytte text till
                    // "✓ Tillagd" och skrev ingenting någonstans.
                    addToShoppingList(
                      {
                        id: seriesProduct?.id ?? null,
                        sku: orderCode,
                        // Familjens eget namn, ALDRIG en katalogvariants:
                        // "Festo DSNU-40 Round Cylinder" på en rad vars kod
                        // säger 32 är värre än inget namn alls.
                        name: family.title ? `${family.name} — ${familjetitel(family, locale)}` : family.name,
                        order_code: orderCode,
                      },
                      qty,
                    );
                    setTillagdILista(true);
                  }}
                  className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all ${
                    isComplete
                      ? tillagdILista
                        ? "bg-success-deep text-white"
                        : "bg-cta text-cta-foreground hover:bg-cta-hover"
                      : "bg-primary-foreground/10 text-primary-foreground/70 cursor-not-allowed"
                  }`}
                >
                  {tillagdILista ? ui("tillagd", locale) : ui("laggTill", locale)}
                </button>
              </div>
              {tillagdILista && (
                <Link
                  to="/$locale/shopping-list"
                  params={{ locale }}
                  className="mt-3 block text-center text-xs text-primary-foreground/85 hover:text-primary-foreground underline"
                >
                  {ui("tillListan", locale)}
                </Link>
              )}
            </div>
          </div>

          {/* Current selections summary */}
          {Object.keys(selections).some((k) => {
            const v = selections[k];
            return v !== "" && !(Array.isArray(v) && v.length === 0);
          }) && (
            <div className="bg-white border border-border rounded-xl p-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                {oversatt(locale, "Dina val", "Your selections")}
              </p>
              <div className="space-y-2">
                {params.map((p) => {
                  const val = selections[p.param_key];
                  if (!val || (Array.isArray(val) && val.length === 0))
                    return null;
                  const display = Array.isArray(val)
                    ? val.join(", ")
                    : val;
                  return (
                    <div key={p.id} className="flex justify-between text-sm gap-2">
                      <span className="text-muted-foreground shrink-0">{konfigRubrik(p.label, locale)}</span>
                      <span className="font-medium text-foreground text-right">
                        {display}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => setSelections({})}
                className="mt-3 text-xs text-muted-foreground hover:text-red-500 transition-colors"
              >
                {oversatt(locale, "Rensa alla val", "Reset selections")}
              </button>
            </div>
          )}

          {/* Tillverkarens underlag — visar VAD valen bygger på. Utan den här
              raden är konfiguratorn ett påstående; med den går den att spåra. */}
          {docs.length > 0 && (
            <div className="bg-white border border-border rounded-xl p-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                {ui("underlag", locale)}
              </p>
              <ul className="space-y-1.5">
                {docs.map((d) => (
                  <li key={d.source_file} className="text-xs text-muted-foreground leading-snug">
                    <FileText className="size-3.5 inline -mt-0.5 mr-1.5 text-muted-foreground" aria-hidden />
                    {dokumenttitel(d.doc_title ?? d.source_file, locale)}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground leading-snug">
                {ui("kalla", locale)}
              </p>
            </div>
          )}

          {/* Accessories */}
          {accessories.length > 0 && (
            <div className="bg-white border border-border rounded-xl p-4">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                {oversatt(locale, "Tillbehör och tillval", "Accessories and options")}
              </p>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {accessories.map((acc) => (
                  <div key={acc.id} className="flex items-start gap-2 py-1">
                    <span className="text-xs font-mono bg-muted text-foreground px-1.5 py-0.5 rounded mt-0.5 whitespace-nowrap flex-shrink-0">
                      {acc.accessory_code}
                    </span>
                    <span className="text-sm text-foreground leading-tight">
                      {tillbehorNamn(acc.name.replace(acc.accessory_code + " ", ""), locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
