import { talsprak } from "@/lib/oversatt";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { makeT, type Locale } from "@/lib/i18n";
import { loadCatalog, loadPriser } from "@/lib/catalog";
import { sorteraKatalog } from "@/lib/katalogfil";
import { noteraDatafel } from "@/lib/datafel";
import { fabrikatI, kategoriRubrik, kategoriText } from "@/lib/kategoritexter";
import { Prisrad } from "@/components/Prisrad";
import type { PubliktPris } from "@/lib/priser";
import { aiSearchProducts, type AiSearchResult } from "@/lib/ai.functions";
import type { ProductRow } from "@/lib/types";
import { getProductImage } from "@/lib/product-images";
import { addToShoppingList } from "@/lib/cart";
import { SITE, hreflangLinks } from "@/lib/site";
import { categoryName } from "@/lib/categories";
import { beskrivning } from "@/lib/beskrivning";
import { produktnamn } from "@/lib/produktnamn";
import { specEtikett, specVarde, synligaSpecar } from "@/lib/spec-format";
import { arEnskiltVarde, arFamiljepost, SERIE_TEXT, uppTill } from "@/lib/serie";
import { matcharArtikel, relevans } from "@/lib/sokord";
import { cylinderstandard, harBorrning } from "@/lib/likvardiga";
import { logga } from "@/lib/matning";
import { FileText } from "lucide-react";
import { textparametrar } from "@/lib/sokparam";
import { BESKRIVNING_MAX, kortaText } from "@/lib/metatext";

type FilterKey = "brands" | "cats" | "grades";

/**
 * Artiklar som visas åt gången, och som server-renderas. Resten kommer med
 * "Visa fler". Alla 701 cylindrar på en gång blev 36 500 pixlar att skrolla
 * på telefon (2026-12-22).
 */
const PER_OMGANG = 30;

/**
 * En rad som den server-renderade sidan behöver: beskrivningen bara på sidans
 * språk (i `description`, där beskrivning() hittar den). Alla fyra språken
 * följde med varje artikel, så cylindersidan blev 1,6 MB (2026-11-18).
 */
function sidrad(p: ProductRow, locale: string): ProductRow {
  return { ...p, description: beskrivning(p, locale), description_en: null, description_de: null, description_es: null };
}

type KatalogData = {
  items: ProductRow[] | null;
  /** Antal aktiva artiklar i hela katalogen. */
  totalt: number;
  /** Sant när items är hela katalogen; annars hämtar webbläsaren resten. */
  komplett: boolean;
  /** Antal artiklar i kategorin/fabrikatet, även de som inte skickades med. */
  traffar: number;
  /**
   * Resten av kategorins/fabrikatets artiklar, bara namn och artikelnummer:
   * vanliga länkar i sidans HTML, så att en sökmotor når alla och inte bara de
   * första PER_OMGANG (2026-12-15: 362 av 422 cylindrar fanns bara i
   * sitemapen). Ligger hopfälld under korten.
   */
  ovriga?: [sku: string, namn: string][];
  /** Priset för artiklarna i items. */
  priser: Record<string, PubliktPris>;
  category: string | null;
  brand: string | null;
  /** Kategorins rubrik och text på sidans språk, för titel och beskrivning. */
  kategori?: { rubrik: string | null; text: string | null } | null;
};

// Utanför rutten: skriven på plats tappar TypeScript parametrarnas namn.
const lasAdressen = textparametrar("q", "category", "brand", "ai", "borr", "std");

export const Route = createFileRoute("/$locale/products")({
  // borr är kommaseparerade borrningar ("8,10"), std cylinderstandarden ("ISO 6432").
  validateSearch: lasAdressen,
  // Surface the active category/brand filters to head() so the page gets a
  // unique, filter-specific <title> + meta description (better CTR), and fetch
  // the catalog server-side so the grid itself SSRs instead of starting empty
  // (a non-JS crawler used to see nothing here at all).
  loaderDeps: ({ search }) => ({ category: search.category ?? null, brand: search.brand ?? null }),
  // Lättare sidor 2026-11-13: hela katalogen (800 artiklar med specifikationer)
  // följde med i varje sidas HTML, ~1 MB inline-skript även på en kategori med
  // 15 artiklar och 2,7 MB på /products. Under kundgranskningens last gav det
  // Cloudflare 503 "error code: 1102" (Workers resursgräns) gång på gång.
  // Servern skickar nu bara de första PER_OMGANG artiklarna; webbläsaren hämtar resten direkt från databasen
  // efter laddningen (loadCatalog körs med anon-nyckeln, se catalog.ts).
  //
  // 2026-11-18: cylinderkategorin (422 artiklar) gav ändå 1,6 MB HTML, med
  // alla fyra språkens beskrivningar för varje artikel. Servern skickar nu
  // högst PER_OMGANG artiklar även med filter, med beskrivningen bara
  // på sidans språk. Webbläsaren hämtar alltid hela katalogen efteråt.
  loader: async ({ deps, params }): Promise<KatalogData> => {
    try {
      // Kategoritexterna hämtas här och inte i head(): då följer de inte med i
      // filen som varje besökare laddar.
      const [katalog, allaPriser, texter] = await Promise.all([
        loadCatalog(), loadPriser(), deps.category ? import("@/lib/kategoritexter") : null,
      ]);
      const kategori = deps.category && texter
        ? { rubrik: texter.kategoriRubrik(deps.category, params.locale), text: texter.kategoriText(deps.category, params.locale, texter.fabrikatI(katalog, deps.category)) }
        : null;
      // Det som går att köpa nu först (sorteraKatalog).
      const alla = sorteraKatalog(katalog, allaPriser);
      let traff = alla;
      if (deps.category) traff = traff.filter((p) => p.category.slug === deps.category);
      if (deps.brand) traff = traff.filter((p) => p.brand.slug === deps.brand);
      const items = traff.slice(0, PER_OMGANG).map((p) => sidrad(p, params.locale));
      const ovriga = deps.category || deps.brand
        ? traff.slice(PER_OMGANG).map((p): [string, string] => [p.sku, produktnamn(p, params.locale)])
        : [];
      const priser = Object.fromEntries(items.filter((p) => allaPriser[p.sku]).map((p) => [p.sku, allaPriser[p.sku]]));
      return { items, priser, totalt: alla.length, komplett: false, traffar: traff.length, category: deps.category, brand: deps.brand, ovriga, kategori };
    } catch {
      noteraDatafel();
      return { items: null, priser: {}, totalt: 0, komplett: false, traffar: 0, category: deps.category, brand: deps.brand };
    }
  },
  head: ({ params, loaderData }) => {
    const t = makeT(params.locale as Locale);
    const locale = params.locale;
    // Titlar och beskrivningar på alla fyra språk; tyska och spanska fick
    // förut den engelska texten ("Zylinder — buy, compare & order").
    const L = (o: { sv: string; en: string; de: string; es: string }) => o[locale as "sv" | "en" | "de" | "es"] ?? o.en;
    const ld = loaderData as KatalogData | undefined;
    const cat = ld?.category ?? null;
    const brandSlug = ld?.brand ?? null;
    const catText = ld?.kategori?.text ?? null;
    const catName = ld?.kategori?.rubrik ?? null;
    // Brand names are proper nouns (Festo, SMC, ...) -- no translation data
    // structure needed; resolve from the already-fetched items, free of cost.
    const brandName = brandSlug ? ld?.items?.find((p) => p.brand.slug === brandSlug)?.brand.name ?? null : null;

    if (catName && brandName) {
      const canonical = `${SITE}/${locale}/products?category=${cat}&brand=${brandSlug}`;
      const title = L({
        sv: `${brandName} ${catName} — köp, jämför & beställ`,
        en: `${brandName} ${catName} — buy, compare & order`,
        de: `${brandName} ${catName} — kaufen, vergleichen & bestellen`,
        es: `${brandName} ${catName} — comprar, comparar y pedir`,
      }) + ` | ${t("common.appName")}`;
      const desc = L({
        sv: `${brandName} ${catName.toLowerCase()} hos Maskinval — jämför specifikationer, kontrollera leveranstid och beställ direkt online.`,
        en: `${brandName} ${catName.toLowerCase()} at Maskinval — compare specifications, check lead time and order directly online.`,
        de: `${brandName} ${catName} bei Maskinval — Spezifikationen vergleichen, Lieferzeit prüfen und direkt online bestellen.`,
        es: `${brandName} ${catName.toLowerCase()} en Maskinval — compare especificaciones, consulte el plazo de entrega y haga su pedido en línea.`,
      });
      return {
        meta: [
          { title },
          { name: "description", content: kortaText(desc, BESKRIVNING_MAX) },
          { property: "og:title", content: `${brandName} ${catName} | ${t("common.appName")}` },
          { property: "og:url", content: canonical },
          { property: "og:description", content: kortaText(desc, BESKRIVNING_MAX) },
        ],
        links: [{ rel: "canonical", href: canonical }, ...hreflangLinks(`products?category=${cat}&brand=${brandSlug}`)],
      };
    }

    if (brandName) {
      const canonical = `${SITE}/${locale}/products?brand=${brandSlug}`;
      const title = L({
        sv: `${brandName} — komponenter för industriell automation`,
        en: `${brandName} — industrial automation components`,
        de: `${brandName} — Komponenten für die industrielle Automation`,
        es: `${brandName} — componentes para automatización industrial`,
      }) + ` | ${t("common.appName")}`;
      const desc = L({
        sv: `Bläddra i Maskinvals sortiment av ${brandName}-komponenter för industriell automation och pneumatik. Jämför specifikationer, leveranstid och beställ direkt.`,
        en: `Browse Maskinval's range of ${brandName} components for industrial automation and pneumatics. Compare specs, lead time and order directly.`,
        de: `${brandName}-Komponenten für industrielle Automation und Pneumatik bei Maskinval. Spezifikationen und Lieferzeit vergleichen und direkt bestellen.`,
        es: `Componentes ${brandName} para automatización industrial y neumática en Maskinval. Compare especificaciones y plazo de entrega y haga su pedido directamente.`,
      });
      return {
        meta: [
          { title },
          { name: "description", content: kortaText(desc, BESKRIVNING_MAX) },
          { property: "og:title", content: `${brandName} | ${t("common.appName")}` },
          { property: "og:url", content: canonical },
          { property: "og:description", content: kortaText(desc, BESKRIVNING_MAX) },
        ],
        links: [{ rel: "canonical", href: canonical }, ...hreflangLinks(`products?brand=${brandSlug}`)],
      };
    }

    if (catName && catText) {
      const desc = catText;
      const canonical = `${SITE}/${locale}/products?category=${cat}`;
      return {
        meta: [
          {
            title: L({
              sv: `${catName} — köp, jämför & beställ`,
              en: `${catName} — buy, compare & order`,
              de: `${catName} — kaufen, vergleichen & bestellen`,
              es: `${catName} — comprar, comparar y pedir`,
            }) + ` | ${t("common.appName")}`,
          },
          { name: "description", content: kortaText(desc, BESKRIVNING_MAX) },
          { property: "og:title", content: `${catName} | ${t("common.appName")}` },
          { property: "og:url", content: canonical },
          { property: "og:description", content: kortaText(desc, BESKRIVNING_MAX) },
        ],
        links: [{ rel: "canonical", href: canonical }, ...hreflangLinks(`products?category=${cat}`)],
      };
    }

    const canonical = `${SITE}/${locale}/products`;
    return {
      meta: [
        { title: L({ sv: "Produktkatalog — Pneumatik & automation", en: "Product catalogue — Pneumatics & automation", de: "Produktkatalog — Pneumatik & Automation", es: "Catálogo de productos — Neumática y automatización" }) + ` | ${t("common.appName")}` },
        { name: "description", content: L({
          sv: "Cylindrar, ventiler, gripdon, vakuum och kopplingar från Festo, SMC, Parker, AVENTICS, Bosch Rexroth m.fl. Filtrera, jämför och beställ.",
          en: "Cylinders, valves, grippers, vacuum and fittings from Festo, SMC, Parker, AVENTICS, Bosch Rexroth and more. Filter, compare and order.",
          de: "Zylinder, Ventile, Greifer, Vakuum und Verbindungen von Festo, SMC, Parker, AVENTICS, Bosch Rexroth u. a. Filtern, vergleichen und bestellen.",
          es: "Cilindros, válvulas, pinzas, vacío y racores de Festo, SMC, Parker, AVENTICS, Bosch Rexroth y más. Filtre, compare y haga su pedido.",
        }) },
        { property: "og:title", content: L({ sv: "Produktkatalog", en: "Product catalogue", de: "Produktkatalog", es: "Catálogo de productos" }) + ` — ${t("common.appName")}` },
        { property: "og:url", content: canonical },
      ],
      links: [
        { rel: "canonical", href: canonical },
        ...hreflangLinks("products"),
      ],
    };
  },
  component: ProductsPage,
});

type Grade = "HIGH" | "MEDIUM" | "LOW";
/** Borrningar enligt ISO 3320 -- de storlekar filtret erbjuder. */
const ISO_BORRNINGAR = [2.5, 4, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320];

function gradeOf(p: ProductRow): Grade {
  const lt = p.lead_time_days ?? 99;
  if (p.availability === "stock" || lt <= 7) return "HIGH";
  if (lt <= 21) return "MEDIUM";
  return "LOW";
}

function ProductsPage() {
  const { locale } = Route.useParams();
  const search = Route.useSearch();
  const t = makeT(locale as Locale);
  const aiSearch = useServerFn(aiSearchProducts);

  const ld = Route.useLoaderData() as KatalogData;
  const [items, setItems] = useState<ProductRow[] | null>(ld.items);
  const [priser, setPriser] = useState<Record<string, PubliktPris>>(ld.priser);
  const [visa, setVisa] = useState(PER_OMGANG);
  // Servern skickade bara en del av katalogen (se loadern); resten hämtas här,
  // så att filter, sökning och fabrikatslistor gäller hela sortimentet.
  useEffect(() => {
    if (ld.komplett) return;
    let avbruten = false;
    Promise.all([loadCatalog(), loadPriser()]).then(([alla, pris]) => {
      if (avbruten) return;
      setItems(sorteraKatalog(alla, pris));
      setPriser(pris);
    }).catch(() => {});
    return () => { avbruten = true; };
  }, [ld.komplett]);
  const totalt = Math.max(items?.length ?? 0, ld.totalt ?? 0);
  const [q, setQ] = useState(search.q ?? search.ai ?? "");
  const [brands, setBrands] = useState<Set<string>>(new Set(search.brand ? [search.brand] : []));
  const [cats, setCats] = useState<Set<string>>(new Set(search.category ? [search.category] : []));
  const lasBorr = (v?: string) => new Set((v ?? "").split(",").map(Number).filter((n) => Number.isFinite(n) && n > 0));
  const [borr, setBorr] = useState<Set<number>>(lasBorr(search.borr));
  const [stds, setStds] = useState<Set<string>>(new Set(search.std ? [search.std] : []));
  const [grades, setGrades] = useState<Set<Grade>>(new Set());
  const [aiMode, setAiMode] = useState(!!search.ai);
  const [aiResult, setAiResult] = useState<AiSearchResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [addedSku, setAddedSku] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function quickAddToList(p: ProductRow) {
    addToShoppingList({ id: p.id, sku: p.sku, name: produktnamn(p, locale) });
    setAddedSku(p.sku);
    setTimeout(() => setAddedSku(null), 1800);
  }

  useEffect(() => {
    // Auto-run AI search if arrived with ?ai= param
    if (search.ai) {
      runAiSearch(search.ai);
    }
  }, []);

  // Adressen kan ändras utan att sidan laddas om -- sökrutan i sidhuvudet och
  // "Hitta liknande" navigerar hit med nya parametrar. Utan detta låg den gamla
  // sökningen kvar. Första renderingen läser parametrarna i useState ovan.
  const forstaRendering = useRef(true);
  useEffect(() => {
    if (forstaRendering.current) { forstaRendering.current = false; return; }
    setAiResult(null);
    setQ(search.q ?? search.ai ?? "");
    setBrands(new Set(search.brand ? [search.brand] : []));
    setCats(new Set(search.category ? [search.category] : []));
    setBorr(lasBorr(search.borr));
    setStds(new Set(search.std ? [search.std] : []));
    if (search.ai) runAiSearch(search.ai);
  }, [search.q, search.ai, search.brand, search.category, search.borr, search.std]);

  async function runAiSearch(query: string) {
    if (!query.trim()) return;
    setAiLoading(true);
    setAiResult(null);
    try {
      const result = await aiSearch({ data: { query, locale } });
      setAiResult(result);
      logga("sok", { q: query.trim().slice(0, 80), kategori: result.category_slug ?? null });
      // Apply AI filters to manual filter state
      if (result.category_slug) setCats(new Set([result.category_slug]));
      if (result.brand_slug) setBrands(new Set([result.brand_slug]));
    } catch (e) {
      console.error("AI search failed", e);
    } finally {
      setAiLoading(false);
    }
  }

  function handleAiSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    runAiSearch(q);
  }

  function clearAi() {
    setAiResult(null);
    setAiMode(false);
    setBrands(new Set());
    setCats(new Set());
    setBorr(new Set());
    setStds(new Set());
    setQ("");
    inputRef.current?.focus();
  }

  const allBrands = useMemo(() => {
    const m = new Map<string, string>();
    items?.forEach((p) => m.set(p.brand.slug, p.brand.name));
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [items]);

  const allCats = useMemo(() => {
    const m = new Map<string, string>();
    items?.forEach((p) => m.set(p.category.slug, categoryName(p.category.slug, locale, p.category.name)));
    return Array.from(m.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [items, locale]);

  /**
   * Familjeprefixet ur en orderkod. "DSBC-50-100-PPSA-N3" → "dsbc".
   * Null när texten inte ser ut som en orderkod.
   */
  function familjeprefix(term: string): string | null {
    const forsta = term.split(/[-/\s]/)[0]?.trim();
    if (!forsta || forsta.length < 2 || forsta === term) return null;
    return /^[a-z]{2,}\d*$/i.test(forsta) ? forsta.toLowerCase() : null;
  }

  const traffar = (p: ProductRow, haystack: string, fraga: string) =>
    matcharArtikel(haystack, fraga, { category: p.category, specs: p.specs, arSerie: arFamiljepost(p) }, harBorrning);

  const { rader: filtered, familjefall, borrFacett, stdFacett } = useMemo(() => {
    if (!items) return { rader: [] as ProductRow[], familjefall: null as string | null, borrFacett: [] as [number, number][], stdFacett: [] as [string, number][] };

    const filtrera = (ql: string, utan?: "borr" | "std") => items.filter((p) => {
      if (brands.size && !brands.has(p.brand.slug)) return false;
      // Borrning: en serie räknas när storleken finns i den (lista eller intervall).
      if (utan !== "borr" && borr.size && ![...borr].some((d) => harBorrning(p.specs?.bore_mm?.value, d))) return false;
      if (utan !== "std" && stds.size && !stds.has(cylinderstandard(p.specs?.standard?.value) ?? "")) return false;
      if (cats.size && !cats.has(p.category.slug)) return false;
      if (grades.size && !grades.has(gradeOf(p))) return false;

      // AI spec filters
      if (aiResult?.spec_filters?.length) {
        for (const f of aiResult.spec_filters) {
          const specVal = p.specs[f.key]?.value;
          if (specVal == null) continue;
          const num = Number(specVal);
          if (!Number.isFinite(num)) {
            if (f.exact && specVal !== f.exact) return false;
            continue;
          }
          if (f.min != null && num < f.min) return false;
          if (f.max != null && num > f.max) return false;
        }
      }

      // Keyword search (from AI keywords or manual q)
      const searchTerms = aiResult?.keywords?.length
        ? aiResult.keywords
        : ql
        ? [ql]
        : [];

      if (searchTerms.length > 0 && !aiResult?.category_slug && !aiResult?.brand_slug) {
        const haystack = [p.sku, p.name, p.name_en ?? "", p.brand.name, p.category.name, categoryName(p.category.slug, "sv", p.category.name), p.description ?? "", p.description_en ?? ""]
          .join(" ");
        // Varje ord ska finnas (med svenska synonymer) -- se sokord.ts.
        const matches = searchTerms.some((term) => traffar(p, haystack, term));
        if (!matches) return false;
      }

      // Manual text search (non-AI mode). Varje ord ska finnas, och svenska
      // fackord matchar katalogens engelska namn -- se sokord.ts.
      if (!aiResult && ql) {
        const haystack = [p.sku, p.name, p.name_en ?? "", p.brand.name, p.category.name, categoryName(p.category.slug, "sv", p.category.name), p.description ?? "", p.description_en ?? ""]
          .join(" ");
        if (!traffar(p, haystack, ql)) return false;
      }

      return true;
    });

    const ql = q.toLowerCase();
    let base = filtrera(ql);
    let familjefall: string | null = null;

    // Katalogen lagrar FAMILJER, inte varje variant: "FESTO-DSBC" finns,
    // "DSBC-50-100-PPSA-N3" gör det inte. En kund som klistrar in sin
    // fullständiga orderkod -- den vanligaste sökningen från någon som redan
    // vet vad hen vill ha -- fick därför "0 av 846" och en återvändsgränd.
    //
    // Faller sökningen helt tillbaka vi till familjen och säger det rakt ut.
    // Att tyst visa något annat än det som söktes vore värre än noll träffar.
    if (base.length === 0 && ql && !aiResult) {
      const familj = familjeprefix(ql);
      if (familj) {
        const forsok = filtrera(familj);
        if (forsok.length > 0) { base = forsok; familjefall = familj; }
      }
    }

    // Antal per värde, som Festo och RS visar. Varje facett räknas utan sitt
    // eget filter, så att Ø10 inte visar 0 bara för att Ø8 är valt.
    const sokt = familjefall ?? ql;
    const forBorr = filtrera(sokt, "borr");
    const borrFacett = ISO_BORRNINGAR
      .map((d) => [d, forBorr.filter((p) => harBorrning(p.specs?.bore_mm?.value, d)).length] as [number, number])
      .filter(([, n]) => n > 0);
    const forStd = filtrera(sokt, "std");
    const stdFacett = (["ISO 6432", "ISO 15552", "ISO 21287"] as const)
      .map((s) => [s, forStd.filter((p) => cylinderstandard(p.specs?.standard?.value) === s).length] as [string, number])
      .filter(([, n]) => n > 0);

    // When AI returned ranked SKUs, sort those to the top
    if (aiResult?.ranked_skus?.length) {
      const rankMap = new Map(aiResult.ranked_skus.map((sku, i) => [sku, i]));
      return {
        rader: [...base].sort((a, b) => (rankMap.get(a.sku) ?? 9999) - (rankMap.get(b.sku) ?? 9999)),
        familjefall, borrFacett, stdFacett,
      };
    }
    if (sokt && !aiResult) {
      // Bäst träff först; inom samma nivå står ordningen kvar (det som går att köpa nu).
      const niva = new Map(base.map((p) => [p.sku, relevans(
        [p.sku, p.name, p.name_en ?? "", p.brand.name, p.category.name, categoryName(p.category.slug, "sv", p.category.name)].join(" "),
        sokt, { sku: p.sku, category: p.category, specs: p.specs, arSerie: arFamiljepost(p) }, harBorrning)]));
      base = [...base].sort((a, b) => niva.get(a.sku)! - niva.get(b.sku)!);
    }
    return { rader: base, familjefall, borrFacett, stdFacett };
  }, [items, q, brands, cats, grades, borr, stds, aiResult]);
  // Ett nytt filter börjar om från början av listan.
  useEffect(() => { setVisa(PER_OMGANG); }, [q, brands, cats, grades, borr, stds, aiResult]);

  function toggleSet<T>(set: Set<T>, val: T, setter: (s: Set<T>) => void) {
    const n = new Set(set);
    n.has(val) ? n.delete(val) : n.add(val);
    setter(n);
  }
  const activeCatSlug = cats.size === 1 ? [...cats][0] : search.category ?? null;
  // Servern har räknat fabrikaten på hela katalogen; listan här kan vara de första artiklarna.
  const catSeoText = !activeCatSlug ? null
    : ld.category === activeCatSlug && ld.kategori?.text ? ld.kategori.text
    : kategoriText(activeCatSlug, locale, fabrikatI(items ?? [], activeCatSlug));
  const rubrik = activeCatSlug ? kategoriRubrik(activeCatSlug, locale) ?? categoryName(activeCatSlug, locale) : t("nav.products");

  // While the catalog loads client-side, still SSR the category heading + intro so
  // Googlebot sees real, unique content (avoids soft 404) instead of a bare spinner.
  if (!items) return (
    <div className="container-page py-8">
      {activeCatSlug && (
        <h1 className="text-xl md:text-2xl font-semibold tracking-tight mb-2">{rubrik}</h1>
      )}
      {catSeoText && (
        <p className="text-sm text-muted-foreground mb-6 leading-relaxed max-w-2xl">{catSeoText}</p>
      )}
      <div className="text-sm text-muted-foreground flex items-center gap-2">
        <span className="inline-block size-3 rounded-full bg-info animate-pulse" />
        {t("common.loading")}
      </div>
    </div>
  );

  const activeFilterCount = brands.size + cats.size + grades.size + borr.size + stds.size;
  // Tills webbläsaren har hämtat hela katalogen finns bara serverns första
  // artiklar; antalet gäller ändå hela kategorin eller fabrikatet.
  const antalTraffar = items.length >= totalt ? filtered.length : Math.max(filtered.length, ld.traffar ?? 0);

  return (
    <div className="container-page py-6 md:py-8">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
        <div>
          {/* Kategorins namn som rubrik när en kategori är vald (SEO-granskningen
              2026-11-17: ventilsidan hade rubriken "Produkter"). */}
          <h1 className="text-2xl font-semibold tracking-tight text-primary">{rubrik}</h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            {antalTraffar.toLocaleString(talsprak(locale))} {t("products.of")} {totalt.toLocaleString(talsprak(locale))} {t("products.count")}
            {familjefall && (
              <span className="ml-2 text-warning-deep">
                {(FAMILJEFALL[locale] ?? FAMILJEFALL.en)} <strong>{familjefall.toUpperCase()}</strong>
              </span>
            )}
          </p>
        </div>
        <Link
          to="/$locale/compare"
          params={{ locale }}
          className="text-sm px-3 py-1.5 rounded-lg border border-border bg-surface text-foreground/80 shadow-xs hover:border-cta/40 hover:text-foreground transition-colors"
        >
          ⟷ {t("nav.compare")}
        </Link>
        {/* Kategorins text: synlig på sidan och beskrivning i sökresultat. */}
        {catSeoText && <div className="basis-full"><p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">{catSeoText}</p></div>}
      </div>

      {/* AI search bar */}
      <div className="arbetsyta p-4 mb-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xs font-semibold text-foreground">{t("productsPage.aiSearchLabel")}</span>
          <span className="text-xs text-muted-foreground">{t("productsPage.aiSearchDesc")}</span>
        </div>
        <form onSubmit={handleAiSubmit} className="flex gap-2">
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setAiMode(true)}
            placeholder={t("productsPage.aiSearchPlaceholder")}
            aria-label={t("productsPage.aiSearchPlaceholder")}
            className="flex-1 min-w-0 h-11 px-3 rounded-lg border border-input bg-surface text-sm focus:outline-none focus:ring-2 focus:ring-cta/40"
          />
          <button
            type="submit"
            disabled={aiLoading}
            className="h-11 px-4 rounded-lg bg-cta text-cta-foreground text-sm font-semibold shadow-xs hover:bg-cta-hover active:translate-y-px disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none flex items-center gap-1.5 transition-[background-color,transform]"
          >
            {aiLoading ? (
              <><span className="size-3 rounded-full border-2 border-primary-foreground/40 border-t-primary-foreground animate-spin" />{t("productsPage.analyzing")}</>
            ) : <>✦ {t("common.search")}</>}
          </button>
          {(aiResult || activeFilterCount > 0) && (
            <button type="button" onClick={clearAi}
              className="h-11 px-3 rounded-lg border border-border bg-surface text-sm text-muted-foreground hover:border-cta/40 hover:text-foreground">
              {t("products.clearFilters")}
            </button>
          )}
        </form>

        {aiResult && (
          <div className={`mt-3 rounded-md px-3 py-2.5 text-sm flex items-start gap-2 ${
            aiResult.source === "ai" ? "bg-info/8 border border-info/20" : "bg-surface-alt border border-border"
          }`}>
            <span className="text-info mt-0.5 shrink-0">{aiResult.source === "ai" ? "✦" : "◎"}</span>
            <div>
              <span className="text-foreground">{aiResult.explanation}</span>
              {aiResult.followup && <p className="mt-1 text-muted-foreground text-xs italic">{aiResult.followup}</p>}
              {aiResult.source === "ai" && (aiResult.category_slug || aiResult.brand_slug || aiResult.spec_filters?.length > 0) && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {aiResult.category_slug && <span className="text-[11px] bg-info/10 text-info px-2 py-0.5 rounded-full">{t("productsPage.filterCategory")} {aiResult.category_slug}</span>}
                  {aiResult.brand_slug && <span className="text-[11px] bg-info/10 text-info px-2 py-0.5 rounded-full">{t("productsPage.filterBrand")} {aiResult.brand_slug}</span>}
                  {aiResult.spec_filters?.map((f, i) => (
                    <span key={i} className="text-[11px] bg-surface-alt text-muted-foreground px-2 py-0.5 rounded-full">
                      {f.key}: {f.min != null && f.max != null ? `${f.min}–${f.max}` : f.min != null ? `≥${f.min}` : `≤${f.max}`}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {!aiResult && !q && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(EXEMPEL[locale] ?? EXEMPEL.en).map((ex) => (
              <button key={ex} type="button" onClick={() => { setQ(ex); setAiMode(true); }}
                className="text-xs px-2.5 py-1 rounded-full border border-border text-muted-foreground hover:border-info hover:text-info transition">
                {ex}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Top collapsible filter dropdowns */}
      <div className="flex flex-wrap gap-2 mb-5">
        <AccordionFilter
          label={t("products.brand")}
          count={brands.size}
        >
          <div className="space-y-1.5 p-3">
            {allBrands.map(([slug, name]) => (
              <Check key={slug} label={name} checked={brands.has(slug)} onChange={() => toggleSet(brands, slug, setBrands)} />
            ))}
          </div>
        </AccordionFilter>

        <AccordionFilter
          label={t("products.category")}
          count={cats.size}
        >
          <div className="space-y-1.5 p-3 max-h-64 overflow-y-auto">
            {allCats.map(([slug, name]) => (
              <Check key={slug} label={name} checked={cats.has(slug)} onChange={() => toggleSet(cats, slug, setCats)} />
            ))}
          </div>
        </AccordionFilter>

        <AccordionFilter
          label={t("products.availability")}
          count={grades.size}
        >
          <div className="space-y-1.5 p-3">
            {(["HIGH", "MEDIUM", "LOW"] as Grade[]).map((g) => (
              <Check
                key={g}
                label={g === "HIGH" ? t("products.inStock") : g === "MEDIUM" ? t("products.standard") : t("products.onOrder")}
                checked={grades.has(g)}
                onChange={() => toggleSet(grades, g, setGrades)}
              />
            ))}
            {/* Filtret sorterar på lead_time_days, som till 40 % är samma
                ifyllda 21 dagar tvärs alla åtta fabrikat. Kunden ska veta att
                det är en uppskattning innan hen filtrerar på den. */}
            <p className="pt-2 text-xs leading-snug text-muted-foreground">
              {t("products.leadEstimateNote")}
            </p>
          </div>
        </AccordionFilter>

        {borrFacett.length >= 2 && (
          <AccordionFilter label={t("productsPage.filterBore")} count={borr.size}>
            <div className="grid grid-cols-3 gap-x-3 gap-y-1.5 p-3 min-w-[15rem]">
              {borrFacett.map(([d, n]) => (
                <Check key={d} label={`Ø${d}  (${n})`} checked={borr.has(d)} onChange={() => toggleSet(borr, d, setBorr)} />
              ))}
            </div>
            <p className="px-3 pb-3 text-xs leading-snug text-muted-foreground max-w-[16rem]">{t("productsPage.filterBoreNote")}</p>
          </AccordionFilter>
        )}

        {stdFacett.length >= 1 && (
          <AccordionFilter label={t("productsPage.filterStd")} count={stds.size}>
            <div className="space-y-1.5 p-3">
              {stdFacett.map(([sd, n]) => (
                <Check key={sd} label={`${sd}  (${n})`} checked={stds.has(sd)} onChange={() => toggleSet(stds, sd, setStds)} />
              ))}
            </div>
          </AccordionFilter>
        )}

        {/* Active filter chips */}
        {[...borr].sort((a, b) => a - b).map((d) => (
          <button key={`b${d}`} onClick={() => toggleSet(borr, d, setBorr)}
            className="text-xs px-3 py-1.5 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1">
            Ø{d} ×
          </button>
        ))}
        {[...stds].map((sd) => (
          <button key={sd} onClick={() => toggleSet(stds, sd, setStds)}
            className="text-xs px-3 py-1.5 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1">
            {sd} ×
          </button>
        ))}
        {brands.size > 0 && Array.from(brands).map((b) => {
          const name = allBrands.find(([s]) => s === b)?.[1] ?? b;
          return (
            <button key={b} onClick={() => toggleSet(brands, b, setBrands)}
              className="text-xs px-3 py-1.5 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1">
              {name} ×
            </button>
          );
        })}
        {cats.size > 0 && Array.from(cats).map((c) => {
          const name = allCats.find(([s]) => s === c)?.[1] ?? c;
          return (
            <button key={c} onClick={() => toggleSet(cats, c, setCats)}
              className="text-xs px-3 py-1.5 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1">
              {name} ×
            </button>
          );
        })}
        {grades.size > 0 && Array.from(grades).map((g) => (
          <button key={g} onClick={() => toggleSet(grades, g, setGrades)}
            className="text-xs px-3 py-1.5 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-1">
            {g === "HIGH" ? t("products.inStock") : g === "MEDIUM" ? t("products.standard") : t("products.onOrder")} ×
          </button>
        ))}
      </div>

      {/* Product grid */}
      <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.slice(0, visa).map((p) => (
              <li
                key={p.id}
                className="kort group flex flex-row sm:flex-col overflow-hidden transition-shadow hover:shadow-md"
              >
                {/* Liggande kort på telefon: en liten ritning bredvid texten.
                    Det stående kortet fyllde nästan hela skärmhöjden, så 842
                    artiklar blev lika många skärmar att skrolla. */}
                <div className="relative w-28 shrink-0 sm:w-auto aspect-[4/3] sm:aspect-auto sm:h-32 overflow-hidden bg-[#f8f9fb] flex items-center justify-center sm:px-8">
                  <img
                    src={getProductImage(p)}
                    alt={categoryName(p.category.slug, locale, p.category.name)}
                    className="w-full h-full object-contain"
                    loading="lazy"
                  />
                </div>
                <div className="p-3 sm:p-4 flex flex-col flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <Link
                    to="/$locale/product/$sku"
                    params={{ locale, sku: p.sku }}
                    className="font-semibold text-foreground hover:text-info line-clamp-2 transition-colors"
                  >
                    {produktnamn(p, locale)}
                  </Link>
                </div>

                <div className="mt-2 flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-medium text-gold-deep">{p.brand.name}</span>
                  <span className="text-xs text-muted-foreground">·</span>
                  <span className="text-xs text-muted-foreground">{categoryName(p.category.slug, locale, p.category.name)}</span>
                </div>

                {/* Key specs preview */}
                {Object.keys(p.specs).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {synligaSpecar(p.specs).slice(0, 3).map(([k, v]) => (
                      <span
                        key={k}
                        className="text-xs bg-muted px-1.5 py-0.5 rounded-md text-muted-foreground"
                      >
                        {specEtikett(k, locale)}: {k === "stroke_mm" && arFamiljepost(p) && arEnskiltVarde(v.value) ? `${uppTill(locale)} ${specVarde(k, v, locale)}` : specVarde(k, v, locale)}
                      </span>
                    ))}
                  </div>
                )}

                {beskrivning(p, locale) && (
                  <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{beskrivning(p, locale)}</p>
                )}

                <div className="mt-2 font-mono text-xs text-muted-foreground break-all">{p.sku}</div>

                <div className="mt-auto pt-3">
                  <div className="border-t border-line pt-3">
                    <Prisrad pris={priser[p.sku]} leveransdagar={p.lead_time_days} locale={locale as Locale} />
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {arFamiljepost(p) ? (
                        // En serie läggs inte i korgen härifrån: utförandet väljs på produktsidan.
                        <Link
                          to="/$locale/product/$sku"
                          params={{ locale, sku: p.sku }}
                          className="inline-flex h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm font-medium text-foreground hover:border-cta/40 transition-colors"
                        >
                          {(SERIE_TEXT[locale] ?? SERIE_TEXT.en).valj}
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => quickAddToList(p)}
                          className={`inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold transition-colors ${
                            addedSku === p.sku
                              ? "bg-success/15 text-success-deep"
                              : priser[p.sku] && !priser[p.sku].fran
                                ? "bg-cta text-cta-foreground hover:bg-cta-hover"
                                : "border border-border bg-surface text-foreground hover:border-cta/40"
                          }`}
                        >
                          {addedSku === p.sku ? "✓ " + t("productsPage.added") : t("productsPage.addToList")}
                        </button>
                      )}
                      <Link
                        to="/$locale/compare"
                        params={{ locale }}
                        search={{ skus: p.sku }}
                        className="ml-auto inline-flex h-9 items-center text-sm text-muted-foreground hover:text-info transition"
                      >
                        {t("productsPage.compareLink")}
                      </Link>
                    </div>
                  </div>
                </div>
                </div>
              </li>
          ))}
          {filtered.length === 0 && items.length < totalt && (
            <li className="col-span-full text-center py-16 text-sm text-muted-foreground">
              {locale === "sv" ? "Hämtar hela katalogen …" : locale === "de" ? "Gesamter Katalog wird geladen …" : locale === "es" ? "Cargando el catálogo completo …" : "Loading the full catalogue …"}
            </li>
          )}
          {filtered.length === 0 && items.length >= totalt && (
            <li className="col-span-full text-center py-16 text-sm text-muted-foreground">
              <div className="text-2xl mb-3">◎</div>
              <p className="mb-3">
                {aiResult
                  ? t("productsPage.noResultsAi")
                  : t("productsPage.noResultsManual")}
              </p>
              <Link
                to="/$locale/advisor"
                params={{ locale } as never}
                search={{ q: undefined }}
                className="inline-flex items-center gap-1.5 text-xs px-4 py-2 rounded-md border border-border hover:border-info hover:text-info transition"
              >
                <FileText className="size-4 inline -mt-0.5 mr-1" aria-hidden />{t("productPage.requestQuote")}
              </Link>
            </li>
          )}
        </ul>

        {filtered.length > visa && (
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setVisa((n) => n + PER_OMGANG)}
              className="inline-flex h-11 items-center rounded-lg border border-border bg-surface px-6 text-sm font-semibold text-foreground shadow-xs hover:border-cta/40 transition-colors"
            >
              {(VISA_FLER[locale] ?? VISA_FLER.en)
                .replace("{n}", String(Math.min(PER_OMGANG, filtered.length - visa)))
                .replace("{kvar}", String(filtered.length - visa))}
            </button>
          </div>
        )}

        {/* Länkar till resten av kategorin i sidans HTML, så att sökmotorer når
            varje artikel. Vanliga <a> utan egna klasser: 700 rader väger. */}
        {(ld.ovriga?.length ?? 0) > 0 && (
          <details className="mt-6 rounded-xl border border-border bg-card px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold text-foreground">
              {(FLER_ARTIKLAR[locale] ?? FLER_ARTIKLAR.en).replace("{n}", String(ld.ovriga!.length))}
            </summary>
            <ul className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2 xl:grid-cols-3 [&_a]:text-info [&_a:hover]:underline [&_li]:truncate">
              {ld.ovriga!.map(([sku, namn]) => (
                <li key={sku}><a href={`/${locale}/product/${encodeURIComponent(sku)}`}>{namn}</a></li>
              ))}
            </ul>
          </details>
        )}
    </div>
  );
}

const VISA_FLER: Record<string, string> = {
  sv: "Visa {n} till ({kvar} kvar)",
  en: "Show {n} more ({kvar} left)",
  de: "{n} weitere anzeigen (noch {kvar})",
  es: "Mostrar {n} más (quedan {kvar})",
};

const FAMILJEFALL: Record<string, string> = {
  sv: "Inga träffar på hela koden; visar familjen",
  en: "No match for the full code; showing the family",
  de: "Kein Treffer für den vollständigen Code; angezeigt wird die Familie",
  es: "Sin resultados para el código completo; se muestra la familia",
};

const EXEMPEL: Record<string, string[]> = {
  sv: ["Festo cylinder 50 mm", "SMC kompakt", "vakuumgrepp glas", "PROFINET ventil", "Parker pneumatisk"],
  en: ["Festo cylinder 50 mm", "SMC compact", "vacuum gripping glass", "PROFINET valve", "Parker pneumatic"],
  de: ["Festo Zylinder 50 mm", "SMC kompakt", "Vakuumgreifen Glas", "PROFINET Ventil", "Parker pneumatisch"],
  es: ["cilindro Festo 50 mm", "SMC compacto", "ventosa para vidrio", "válvula PROFINET", "Parker neumático"],
};

const FLER_ARTIKLAR: Record<string, string> = {
  sv: "{n} fler artiklar som lista",
  en: "{n} more items as a list",
  de: "{n} weitere Artikel als Liste",
  es: "{n} artículos más en lista",
};

function AccordionFilter({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition ${
          open || count > 0
            ? "border-info bg-info/8 text-info"
            : "border-border bg-card text-foreground hover:border-info hover:text-info"
        }`}
      >
        {label}
        {count > 0 && (
          <span className="inline-flex items-center justify-center size-5 rounded-full bg-info text-primary-foreground text-[11px] font-bold">
            {count}
          </span>
        )}
        <span className="text-xs opacity-60">{open ? "▴" : "▾"}</span>
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 z-30 bg-card border border-border rounded-lg shadow-lg min-w-[180px]">
          {children}
        </div>
      )}
    </div>
  );
}


function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer hover:text-info group">
      <input type="checkbox" checked={checked} onChange={onChange} className="accent-[var(--info)]" />
      <span className="capitalize group-hover:text-info transition">{label}</span>
    </label>
  );
}
