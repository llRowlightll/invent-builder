import { oversatt, talsprak } from "@/lib/oversatt";
import { createFileRoute, Link, notFound, useNavigate, useParams } from "@tanstack/react-router";
import { harLogga } from "@/lib/brand-logos";
import { useEffect, useState } from "react";
import { makeT, type Locale } from "@/lib/i18n";
import { loadCatalog } from "@/lib/catalog";
import { supabase } from "@/integrations/supabase/client";
import type { ProductRow } from "@/lib/types";
import { getProductImage } from "@/lib/product-images";
import { ArticleNumber } from "@/components/ArticleNumber";
import { addToShoppingList } from "@/lib/cart";
import { arEnskiltVarde, arFamiljepost, SERIE_TEXT, uppTill } from "@/lib/serie";
import { SITE, hreflangLinks } from "@/lib/site";
import { categoryName } from "@/lib/categories";
import { beskrivning, kallor, produktnamn, specEtikett, specVarde, synligaSpecar } from "@/lib/spec-format";
import { ExternalLink, FileText, Settings } from "lucide-react";
import { tillverkarlank } from "@/lib/tillverkarlank";
import { borrEtikett, borrningar, cylinderstandard, likvardigaCylindrar } from "@/lib/likvardiga";
import { forpackningsText, formatBelopp, inklMoms, prisErbjudande, type PubliktPris } from "@/lib/priser";
import { tolkaFrakt } from "@/lib/korgpris";
import { hamtaPublikaPriser } from "@/lib/priser-hamta";
import { serieGrannar } from "@/lib/lankar";
import { BESKRIVNING_MAX, kortaText, produktTitel } from "@/lib/metatext";

/** En länk till en annan artikel i samma serie (server-renderad). */
type Granne = { sku: string; namn: string };


const META_ORD: Record<string, { suffix: string; erbjudande: string; komponent: string }> = {
  sv: { suffix: "köp & spec", erbjudande: "Jämför specifikationer och begär offert via Maskinval.", komponent: "industriell automationskomponent" },
  en: { suffix: "specs & order", erbjudande: "Compare specs and request a quote via Maskinval.", komponent: "industrial automation component" },
  de: { suffix: "Daten & Bestellung", erbjudande: "Technische Daten vergleichen und Angebot über Maskinval anfordern.", komponent: "Komponente für die Industrieautomation" },
  es: { suffix: "datos y pedido", erbjudande: "Compare especificaciones y solicite una oferta a través de Maskinval.", komponent: "componente de automatización industrial" },
};

/** SMC:s kopplingar säljs i förpackning; priset och antalet i korgen gäller den. */
const FORPACKNING_TEXT: Record<string, string> = {
  sv: "Säljs i förpackning om {n} st. Priset gäller hela förpackningen, {s} per styck exkl. moms. Antalet i korgen är antal förpackningar.",
  en: "Sold in packs of {n}. The price is for the whole pack, {s} each excl. VAT. The quantity in the cart is the number of packs.",
  de: "Verkauf in Packungen à {n} Stück. Der Preis gilt für die ganze Packung, {s} pro Stück zzgl. MwSt. Die Menge im Warenkorb ist die Anzahl der Packungen.",
  es: "Se vende en paquetes de {n} unidades. El precio es por paquete completo, {s} por unidad sin IVA. La cantidad del carrito es el número de paquetes.",
};
function styckpris(p: PubliktPris, locale: Locale): string {
  const tal = (p.pris / p.forpackning).toLocaleString(talsprak(locale), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return oversatt(locale, "{0} kr", "{0} SEK", [tal]);
}

export const Route = createFileRoute("/$locale/product/$sku")({
  head: ({ params, loaderData }) => {
    const t = makeT(params.locale as Locale);
    const { locale, sku } = params;
    const canonical = `${SITE}/${locale}/product/${encodeURIComponent(sku)}`;
    // Titel och beskrivning på sidans eget språk (SEO-granskningen 2026-11-17:
    // de/es hade engelska bitar på alla 800 produktsidor).
    const ord = META_ORD[locale] ?? META_ORD.en;
    const product = (loaderData as { product: ProductRow | null } | undefined)?.product ?? null;
    const pris = (loaderData as { pris: PubliktPris | null } | undefined)?.pris ?? null;

    let title: string, ogTitle: string, desc: string;
    if (product) {
      // Catalog names already lead with the brand (e.g. "Festo DSBC ISO-cylinder
      // 50x200") — a naive `${brand} ${name}` prefix would duplicate it.
      const namn = produktnamn(product, locale);
      const displayName = namn.toLowerCase().startsWith(product.brand.name.toLowerCase())
        ? namn
        : `${product.brand.name} ${namn}`;
      // Högst ~70 tecken (Bing 2026-12-15: 92–106 tecken var "för långt");
      // artikelnumret bara en gång.
      title = produktTitel(displayName, sku, ord.suffix);
      ogTitle = `${displayName} | Maskinval`;
      // Artikelns egen beskrivning först (det som skiljer sidan från de andra
      // 799), sedan erbjudandet. Kortas vid ett ord, inte mitt i.
      // Bara på svenska och engelska: tyska och spanska har ännu ingen egen
      // text, och engelsk text i en tysk beskrivning blandar språken.
      const harEgen = locale === "sv" || locale === "en" || (locale === "de" && product.description_de) || (locale === "es" && product.description_es);
      const egen = harEgen ? (beskrivning(product, locale) ?? "").replace(/\s+/g, " ").trim() : "";
      // Högst 160 tecken, så att sökresultatet inte klipps mitt i ett ord.
      // Priset först när det finns: det är det en inköpare letar efter. Blir
      // det för långt kortas slutet (erbjudandet först, sedan texten).
      // Priset inklusive moms, samma som sidan och Googles produktfil visar.
      const prisRad = pris && !pris.fran
        ? t("productPage.priceIncVat").replace("{p}", formatBelopp(inklMoms(pris.pris), locale as Locale))
          + (pris.forpackning > 1 ? ` (${forpackningsText(pris.forpackning, locale as Locale)})` : "")
        : "";
      const prisText = prisRad && !prisRad.endsWith(".") ? `${prisRad}.` : prisRad;
      const bas = egen || `${displayName} (${sku}) — ${categoryName(product.category.slug, locale, product.category.name)}.`;
      desc = kortaText([prisText, bas, ord.erbjudande].filter(Boolean).join(" "), BESKRIVNING_MAX);
    } else {
      // Artikeln finns inte (sidan svarar 404): titeln säger det, i stället
      // för "FINNS-INTE — köp & spec" som om den fanns.
      const saknas = (SAKNAS[locale] ?? SAKNAS.en).rubrik;
      title = `${saknas}: ${sku} | Maskinval`;
      ogTitle = `${sku} | Maskinval`;
      desc = `${sku} — ${ord.komponent}. ${ord.erbjudande}`;
    }
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        // En artikel som inte finns ska inte indexeras (sidan svarar 200).
        ...(product ? [] : [{ name: "robots", content: "noindex,follow" }]),
        { property: "og:title", content: ogTitle },
        { property: "og:type", content: "product" },
        { property: "og:url", content: canonical },
        { property: "og:description", content: desc },
      ],
      links: [
        { rel: "canonical", href: canonical },
        ...hreflangLinks(`product/${encodeURIComponent(sku)}`),
      ],
    };
  },
  // Fetch the product server-side (same column set as loadCatalog(), scoped to one
  // SKU) so the page SSRs real content AND the JSON-LD below — a crawler that
  // doesn't execute JS used to see neither. related/alternatives still load
  // client-side; "Fler i serien" hämtas här, så att sidan länkar vidare i
  // sidans HTML (2026-12-15: produktsidorna länkade inte till en enda annan
  // artikel, och Google hittade dem bara via sitemapen).
  loader: async ({ params }): Promise<{ product: ProductRow | null; pris: PubliktPris | null; serie: Granne[]; frakt: number | null }> => {
    // Priset hämtas samtidigt; det är tomt tills ägaren slagit på "Visa priser".
    const prisLofte = hamtaPublikaPriser([params.sku]);
    // Standardfrakten per order (admin → Inställningar). Visas på sidan och i
    // Offer.shippingDetails; utan den står "Anges i offerten" som förut.
    const fraktLofte = Promise.resolve(
      supabase.from("site_content").select("value").eq("key", "frakt.standard").maybeSingle(),
    ).then(({ data }) => tolkaFrakt(data?.value ?? null)).catch(() => null);
    const { data, error } = await supabase
      .from("products")
      .select(
        "id,sku,name,name_en,description,description_en,description_de,description_es,family,lead_time_days,availability,ip_rating,fieldbus,voltage,image_url,weight_kg,length_mm,width_mm,height_mm,brand_id,category_id,brand:brands(slug,name),category:categories(slug,name),product_specs(key,value,unit)",
      )
      .eq("sku", params.sku)
      .eq("status", "active")
      .maybeSingle();
    // En artikel som inte finns (eller inte är aktiv) ska svara 404, inte
    // 200 med en tom sida -- en "mjuk 404" som Google kan indexera
    // (kritikerrundan 2026-11-18). Ett databasfel är inte en saknad artikel.
    if (!error && !data) throw notFound();
    if (error || !data) return { product: null, pris: null, serie: [], frakt: null };
    const d = data as unknown as {
      brand_id: string | null; category_id: string | null;
      id: string; sku: string; name: string; name_en: string | null; description: string | null; description_en: string | null; description_de: string | null; description_es: string | null; family: string | null;
      lead_time_days: number | null; availability: string | null; ip_rating: string | null;
      fieldbus: string | null; voltage: string | null; image_url: string | null;
      weight_kg: number | null; length_mm: number | null; width_mm: number | null; height_mm: number | null;
      brand: { slug: string; name: string } | null;
      category: { slug: string; name: string } | null;
      product_specs: { key: string; value: string; unit: string | null }[] | null;
    };
    const specs: ProductRow["specs"] = {};
    for (const s of d.product_specs ?? []) specs[s.key] = { value: s.value, unit: s.unit };
    const product: ProductRow = {
      id: d.id, sku: d.sku, name: d.name, name_en: d.name_en, description: d.description, description_en: d.description_en, description_de: d.description_de ?? null, description_es: d.description_es ?? null, family: d.family,
      brand: d.brand ?? { slug: "", name: "" },
      category: d.category ?? { slug: "", name: "" },
      lead_time_days: d.lead_time_days, availability: d.availability,
      weight_kg: d.weight_kg, ip_rating: d.ip_rating, fieldbus: d.fieldbus, voltage: d.voltage,
      image_url: d.image_url, length_mm: d.length_mm, width_mm: d.width_mm, height_mm: d.height_mm,
      specs,
    };
    // Grannarna i samma serie, annars samma fabrikat och kategori. Ett fel
    // här ska inte fälla sidan -- den visas då utan avsnittet.
    let serie: Granne[] = [];
    if (d.brand_id && d.category_id) {
      const { data: kand } = await supabase
        .from("products")
        .select("sku,name,name_en,family")
        .eq("status", "active")
        .eq("brand_id", d.brand_id)
        .eq("category_id", d.category_id)
        .order("sku")
        .limit(500);
      const rader = (kand ?? []) as unknown as { sku: string; name: string; name_en: string | null; family: string | null }[];
      const perSku = new Map(rader.map((r) => [r.sku, r]));
      serie = serieGrannar(d.sku, d.family, rader, 12)
        .map((s) => perSku.get(s))
        .filter((r): r is NonNullable<typeof r> => !!r)
        .map((r) => ({ sku: r.sku, namn: produktnamn(r, params.locale) }));
    }
    const pris = (await prisLofte)[d.sku] ?? null;
    const frakt = await fraktLofte;
    return { product, pris, serie, frakt };
  },
  component: ProductDetail,
  notFoundComponent: ArtikelSaknas,
});

function ProductDetail() {
  const { locale, sku } = Route.useParams();
  // Cast: TanStack's deep generic inference returns `undefined` for this route's
  // loaderData type (head + loader + notFoundComponent), but the loader does run.
  const { product, pris, serie, frakt } = Route.useLoaderData() as unknown as { product: ProductRow | null; pris: PubliktPris | null; serie: Granne[] | undefined; frakt: number | null | undefined };
  const t = makeT(locale as Locale);
  const [related, setRelated] = useState<ProductRow[]>([]);
  const [alternatives, setAlternatives] = useState<ProductRow[]>([]);
  /** Vad varje alternativ-träff vilar på, per SKU, som färdig text. Visas för kunden -- en
   *  beräknad likhet är inte en verifierad korsreferens, och att presentera
   *  det ena som det andra är inte hederligt mot en ingenjör. */
  const [altBasis, setAltBasis] = useState<Record<string, string>>({});
  const isSv = locale === "sv";
  const navigate = useNavigate();
  const [addedToCart, setAddedToCart] = useState(false);
  const [configSlug, setConfigSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!product) return;
    (async () => {
      const cat = await loadCatalog();
      const { data: rels } = await supabase
        .from("product_relations")
        .select("related_product_id,relation_type")
        .eq("product_id", product.id);
      const relIds = new Set((rels ?? []).map((r) => r.related_product_id));
      setRelated(cat.filter((p) => relIds.has(p.id)));
      // Alternativ via get_similar_products(): samma kategori, annat fabrikat,
      // borrning inom ±10 %, rangordnat på borrnings- och slaglängdsavstånd.
      //
      // Ersätter 2026-09-09 en filtrering som tog de sex FÖRSTA i katalogordning
      // utan någon storlekskontroll alls. Med 325 cylindrar i katalogen blev
      // resultatet slumpmässigt: för en Norgren Ø80 visades Ø12, Ø25, Ø32, Ø40,
      // Ø50 och Ø63 som "alternativ". En Ø12 har en fyrtiofjärdedel av kraften
      // -- arean skalar med diametern i kvadrat. Filtret "annat fabrikat" gav
      // inte heller något i praktiken, eftersom katalogordningen grupperar per
      // fabrikat och alla sex därför blev samma märke.
      const { data: sim } = await supabase.rpc("get_similar_products", {
        p_sku: product.sku,
        p_limit: 24,
      });
      const bySku = new Map(cat.map((p) => [p.sku, p]));
      // Kopplingar och slangar har ingen borrning; deras storlek är gänga och
      // slangdimension. Utan den kontrollen visade en G1/4-koppling för Ø10-
      // slang sex "jämförbara" kopplingar, varav fem i andra storlekar
      // (granskning 2026-10-02). Där produkten har måtten krävs samma mått;
      // de som återstår har då en verklig grund och märks efter den.
      const MATT = ["thread", "tube_od_mm"] as const;
      const normalt = (v: unknown) => String(v ?? "").toLowerCase().replace(/\s|mm$|^g(?=\d)/g, "");
      const egnaMatt = MATT.filter((k) => product.specs[k]?.value);
      const traffar = (sim ?? [])
        .map((r) => ({ p: bySku.get(r.sku), basis: r.match_basis as string }))
        .filter((x): x is { p: ProductRow; basis: string } => !!x.p)
        .filter((x) => x.basis.startsWith("bore") || egnaMatt.length === 0 ||
          egnaMatt.every((k) => normalt(x.p.specs[k]?.value) === normalt(product.specs[k]?.value)))
        .map((x) => (!x.basis.startsWith("bore") && egnaMatt.length > 0 ? { ...x, basis: "dimension" } : x))
        .slice(0, 6);
      // Cylindrar: samma typ och en borrning som verkligen finns (se
      // likvardiga.ts). Övriga: serverns ordning, med en etikett som bara
      // säger "samma borrning" när den är lika.
      const cylindrar = likvardigaCylindrar(product, cat);
      if (cylindrar) {
        setAlternatives(cylindrar.map((x) => x.p));
        setAltBasis(Object.fromEntries(cylindrar.map((x) => [x.p.sku, oversatt(locale, x.etikett.sv, x.etikett.en)])));
      } else {
        setAlternatives(traffar.map((x) => x.p));
        setAltBasis(Object.fromEntries(traffar.map((x) => [x.p.sku,
          x.basis === "dimension"
            ? (oversatt(locale, "Samma gänga och slangdimension", "Same thread and tube size"))
            : (x.basis.startsWith("bore") && borrEtikett(product, x.p, locale))
              || (oversatt(locale, "Samma produkttyp — jämför specifikationerna", "Same product type — compare specs")),
        ])));
      }
      // Show a "Configure" button when this product's family has a configurator.
      const fam = product.family?.toLowerCase().trim();
      if (fam) {
        const { data: cf } = await supabase
          .from("configurator_families")
          .select("slug")
          .eq("slug", fam)
          .maybeSingle();
        if (cf?.slug) setConfigSlug(cf.slug);
      }
    })();
  }, [sku, product]);

  if (!product) throw notFound();

  const productImageUrl = getProductImage(product);
  // Serie, inte artikel: max-slaget visas som "upp till" och knappen säger
  // vad som händer (se serie.ts).
  const familj = arFamiljepost(product);
  const serieText = SERIE_TEXT[locale] ?? SERIE_TEXT.en;
  const visaSpec = (k: string, v: { value: string; unit: string | null }) =>
    familj && k === "stroke_mm" && arEnskiltVarde(v.value) ? `${uppTill(locale)} ${specVarde(k, v, locale)}` : specVarde(k, v, locale);
  const canonicalUrl = `${SITE}/${locale}/product/${encodeURIComponent(sku)}`;

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Maskinval", item: `${SITE}/${locale}` },
      { "@type": "ListItem", position: 2, name: categoryName(product.category.slug, locale, product.category.name), item: `${SITE}/${locale}/products?category=${product.category.slug}` },
      { "@type": "ListItem", position: 3, name: produktnamn(product, locale), item: canonicalUrl },
    ],
  };
  const erbjudande = prisErbjudande(pris, canonicalUrl, { dagar: product.lead_time_days, frakt: frakt ?? null });
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: produktnamn(product, locale),
    sku: product.sku,
    description: beskrivning(product, locale) ?? `${produktnamn(product, locale)} — ${product.brand.name} ${categoryName(product.category.slug, locale, product.category.name)}`,
    brand: { "@type": "Brand", name: product.brand.name },
    category: categoryName(product.category.slug, locale, product.category.name),
    url: canonicalUrl,
    image: productImageUrl?.startsWith("http") ? productImageUrl : `${SITE}${productImageUrl}`,
    // `offers` bara med ett riktigt pris: Google behandlar ett Offer utan
    // price som ett FEL (GSC: "Ange antingen price eller
    // priceSpecification.price"). Priset är säljpriset ur publika_priser
    // (aldrig inköpspriset) och finns först när ägaren slagit på "Visa
    // priser"; en serie med från-pris får inget Offer, och bara ett dagspris
    // får ett -- Google läser Offer.price som priset kunden betalar, inklusive
    // moms (se priser.ts).
    ...(erbjudande && { offers: erbjudande }),
    ...(Object.keys(product.specs).length > 0 && {
      additionalProperty: synligaSpecar(product.specs).map(([k, v]) => ({
        "@type": "PropertyValue",
        name: specEtikett(k, locale),
        value: visaSpec(k, v),
      })),
    }),
  };

  return (
    <div className="container-page py-8 max-w-5xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }} />
      <nav aria-label={BRODSMULA[locale] ?? BRODSMULA.en} className="text-xs text-muted-foreground">
        <Link to="/$locale/products" params={{ locale }} className="hover:text-info">
          ← {t("nav.products")}
        </Link>
        {product.category.slug && (
          <>
            <span aria-hidden className="mx-1.5">/</span>
            <Link to="/$locale/products" params={{ locale }} search={{ category: product.category.slug } as never} className="hover:text-info">
              {categoryName(product.category.slug, locale, product.category.name)}
            </Link>
          </>
        )}
      </nav>

      <div className="mt-4 grid md:grid-cols-[1fr_260px] gap-4 md:gap-6">
        <div>
          <div className="kort overflow-hidden mb-5 aspect-[16/7] bg-[#f8f9fb] flex items-center justify-center px-6">
            <img
              src={getProductImage(product)}
              alt={categoryName(product.category.slug, locale, product.category.name)}
              className="w-full h-full object-contain"
            />
          </div>
          <BrandBadge slug={product.brand.slug} name={product.brand.name} />
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-primary">{produktnamn(product, locale)}</h1>
          <div className="mt-2.5">
            <ArticleNumber value={product.sku} copyable locale={locale} />
          </div>
          {beskrivning(product, locale) && <p className="mt-4 text-sm text-foreground/80 leading-relaxed">{beskrivning(product, locale)}</p>}
        </div>
        <aside className="kort p-4 space-y-3 text-sm md:sticky md:top-20 md:self-start">
          <Row k={t("productPage.category")} v={categoryName(product.category.slug, locale, product.category.name)} />
          {product.ip_rating && <Row k="IP" v={product.ip_rating} />}
          {product.fieldbus && <Row k={t("productPage.fieldbus")} v={product.fieldbus} />}
          {product.voltage && <Row k={t("productPage.voltage")} v={product.voltage} />}
          {familj && <p className="text-xs text-foreground/80 leading-relaxed">{serieText.rad}</p>}
          <button
            type="button"
            onClick={() => {
              addToShoppingList({ id: product.id, sku: product.sku, name: produktnamn(product, locale) });
              setAddedToCart(true);
              setTimeout(() => setAddedToCart(false), 2000);
            }}
            className={`block w-full text-center mt-2 px-3 py-2.5 rounded-lg text-sm font-semibold transition-[background-color,transform] ${
              addedToCart
                ? "bg-success/15 text-success-deep"
                : "bg-cta text-cta-foreground shadow-xs hover:bg-cta-hover active:translate-y-px"
            }`}
          >
            {addedToCart ? t("productPage.addedToCart") : familj ? serieText.knapp : t("productPage.addToCart")}
          </button>
          {configSlug && (
            <Link
              to="/$locale/configurator/$family"
              params={{ locale, family: configSlug }}
              className="flex items-center justify-center gap-2 w-full text-center mt-2 px-3 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
              <Settings className="size-4" aria-hidden /> {t("common.configure")}
            </Link>
          )}
          <Link
            to="/$locale/compare"
            params={{ locale }}
            search={{ skus: product.sku }}
            className="block text-center mt-2 px-3 py-2 rounded-lg border border-border bg-surface text-foreground/80 text-sm hover:border-cta/40 hover:text-foreground transition-colors"
          >
            {t("common.compare")}
          </Link>
          {/* Tillverkarens CAD och datablad -- bara fabrikat med provat länkmönster. */}
          {(() => {
            const lank = tillverkarlank(product, locale);
            return lank ? (
              <a
                href={lank.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 w-full text-center mt-2 px-3 py-2 rounded-lg border border-border bg-surface text-sm text-foreground hover:border-cta/40 transition-colors"
              >
                <ExternalLink className="size-4" aria-hidden /> {lank.text}
              </a>
            ) : null;
          })()}

          <div className="border-t border-border pt-3 mt-1 space-y-2">
            {/* Availability */}
            <div className="flex items-center gap-2 text-xs">
              <span className="size-2 rounded-full bg-info shrink-0" />
              <span className="text-foreground font-medium">{t("productPage.orderAvailable")}</span>
            </div>

            {/* RFQ — add to list and go straight to shopping list */}
            <button
              type="button"
              onClick={() => {
                addToShoppingList({ id: product.id, sku: product.sku, name: produktnamn(product, locale) });
                navigate({ to: "/$locale/shopping-list", params: { locale } });
              }}
              className="flex items-center justify-center gap-2 w-full px-3 py-2 rounded-lg border border-border bg-surface text-sm text-foreground hover:border-cta/40 transition-colors"
            >
              <FileText className="size-4" aria-hidden /> {t("productPage.requestQuote")}
            </button>

            {/* AI shortcut */}
            <Link
              to="/$locale/chat" params={{ locale }} search={{} as never}
              className="flex items-center gap-2 w-full px-3 py-2 rounded-md bg-surface-alt text-xs text-muted-foreground hover:text-info transition"
            >
              <span className="text-info">✦</span>
              <span>{t("productPage.askAi")}</span>
            </Link>
          </div>
        </aside>
      </div>

      <section className="mt-6 kort p-4 sm:p-5 space-y-2 text-sm">
        <h2 className="text-sm font-semibold text-foreground mb-3">{t("productPage.priceSection")}</h2>
        {/* Visade "Kontakta oss" även när en uppskattning fanns. Nu visas
            uppskattningen där den finns, märkt som en sådan -- 40 % av
            katalogen delar samma 21 dagar, så siffran är inte bekräftad. */}
        {/* Utan publikt pris (ingen prislista, eller "Visa priser" av) säger
            raden att priset lämnas i offerten (2026-11-11). Med pris: priset
            inklusive moms störst -- Google kräver det för Sverige, och det är
            samma belopp som i produktfilen -- och exkl. moms under, för
            företagskunden. Ett dagspris (kontrollerat inom 72 h) är priset
            kunden betalar; ett äldre är indikativt (villkoren avsnitt 3). */}
        {pris ? (
          <>
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">{t("productPage.priceRow")}</span>
            <span className="text-right">
              <span className="block text-base font-semibold text-foreground">
                {t(pris.fran ? "productPage.priceFromIncVat" : "productPage.priceIncVat").replace("{p}", formatBelopp(inklMoms(pris.pris), locale as Locale))}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t(pris.fran ? "productPage.priceFromExVat" : "productPage.priceExVat").replace("{p}", formatBelopp(pris.pris, locale as Locale))}
              </span>
            </span>
          </div>
          {pris.forpackning > 1 && (
            <p className="rounded-md bg-surface-alt px-3 py-2 text-xs text-foreground">
              {(FORPACKNING_TEXT[locale] ?? FORPACKNING_TEXT.en)
                .replaceAll("{n}", String(pris.forpackning))
                .replace("{s}", styckpris(pris, locale as Locale))}
            </p>
          )}
          </>
        ) : (
          <Row k={t("productPage.priceRow")} v={t("productPage.priceOnQuote")} />
        )}
        {pris && (
          <p className={pris.dagspris && !pris.fran ? "text-xs text-foreground" : "text-xs text-muted-foreground"}>
            {pris.dagspris && !pris.fran && pris.kontrollerad
              ? t("productPage.priceDaily").replace("{d}", pris.kontrollerad)
              : pris.prisdatum
                ? t(pris.fran ? "productPage.priceFromIndicative" : "productPage.priceIndicative").replace("{d}", pris.prisdatum)
                : t("productPage.priceIndicativeNoDate")}
          </p>
        )}
        <Row
          k={t("productPage.estimatedDelivery")}
          v={product.lead_time_days != null
            ? t("productPage.leadEstConfirm").replace("{d}", String(product.lead_time_days))
            : t("productPage.contactForDelivery")}
        />
        {/* Frakt och betalning (ägaren 2026-11-16): samma som villkoren avsnitt 3 och 6.
            Frakten är standardfrakten per order (ägaren 2026-12-22). */}
        <Row
          k={t("productPage.freightRow")}
          v={frakt
            ? t("productPage.freightPerOrder")
                .replace("{p}", formatBelopp(frakt, locale as Locale))
                .replace("{q}", formatBelopp(inklMoms(frakt), locale as Locale))
            : t("productPage.freightValue")}
        />
        <Row k={t("productPage.paymentRow")} v={t("productPage.paymentValue")} />
      </section>

      {Object.keys(product.specs).length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {t("productPage.specification")}
          </h2>
          <table className="mt-3 w-full text-sm border border-border rounded-md overflow-hidden">
            <tbody>
              {synligaSpecar(product.specs).map(([k, v]) => (
                <tr key={k} className="border-b border-border last:border-0 odd:bg-surface-alt/50">
                  <td className="p-3 text-muted-foreground w-1/2">{specEtikett(k, locale)}</td>
                  <td className="p-3 font-medium">{visaSpec(k, v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* Källan för ett värde är ingen egenskap -- den hör hemma som not. */}
          {kallor(product.specs, locale).map((kl) => (
            <p key={kl.egenskap} className="mt-2 text-xs text-muted-foreground">
              {oversatt(locale, "Källa", "Source")}, {kl.egenskap.toLowerCase()}: {kl.text.replace(/\s*(?:Kunskapsbasen|Knowledge base)\s+\d{4}-\d{2}-\d{2}\.?\s*$/i, "")}
            </p>
          ))}
          <HittaLiknande product={product} locale={locale as Locale} />
        </section>
      )}

      {(serie?.length ?? 0) > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-3">
            {product.family
              ? `${(FLER_I_SERIEN[locale] ?? FLER_I_SERIEN.en)} ${product.brand.name} ${product.family.toUpperCase()}`
              : `${(FLER_FRAN[locale] ?? FLER_FRAN.en)} ${product.brand.name}: ${categoryName(product.category.slug, locale, product.category.name).toLowerCase()}`}
          </h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {serie!.map((g) => (
              <li key={g.sku}>
                <Link
                  to="/$locale/product/$sku"
                  params={{ locale, sku: g.sku } as never}
                  className="block rounded-md border border-border bg-card px-3 py-2 hover:border-info transition"
                >
                  <span className="block text-sm text-foreground line-clamp-1">{g.namn}</span>
                  <span className="block font-mono text-[11px] text-muted-foreground">{g.sku}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-3">
            {t("productPage.accessoriesRelated")}
          </h2>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {related.map((r) => <ProductMini key={r.id} p={r} locale={locale} />)}
          </ul>
        </section>
      )}

      {alternatives.length > 0 && (
        <section className="mt-10">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {t("nav.compare")} — {categoryName(product.category.slug, locale, product.category.name)}
            </h2>
            <div className="flex flex-wrap justify-end gap-2">
              {product.category.slug === "cylinder" && (
                <Link
                  to="/$locale/motsvarighet/$sku"
                  params={{ locale, sku: product.sku }}
                  className="text-xs px-3 py-1.5 rounded-md border border-border text-muted-foreground hover:border-info hover:text-info transition"
                >
                  {t("productPage.motsvarighetTabell")}
                </Link>
              )}
              <Link
                to="/$locale/compare"
                params={{ locale }}
                search={{ skus: [product.sku, ...alternatives.slice(0, 3).map((a) => a.sku)].join(",") }}
                className="text-xs px-3 py-1.5 rounded-md border border-border text-muted-foreground hover:border-info hover:text-info transition"
              >
                {t("productPage.compareAll")}
              </Link>
            </div>
          </div>
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {alternatives.map((r) => (
              <li key={r.id} className="contents">
                <div>
                  <ProductMini p={r} locale={locale} as="div" />
                  {altBasis[r.sku] && (
                    <div className="mt-1 text-[11px] text-muted-foreground">{altBasis[r.sku]}</div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{k}</span>
      <span className="font-medium text-right">{v}</span>
    </div>
  );
}
/**
 * `as` finns för att kortet används i två lägen. Under "Tillbehör och
 * relaterat" ligger det direkt i sin <ul> och ska då vara ett <li>. Under
 * "Alternativ" ligger det inuti ett <li className="contents"> som bär
 * jämförelsenoten bredvid -- och ett <li> inuti ett <li> är ogiltig HTML som
 * gav hydreringsfel i konsolen på varje produktsida.
 */
const BRODSMULA: Record<string, string> = { sv: "Sökväg", en: "Breadcrumb", de: "Brotkrümelnavigation", es: "Ruta de navegación" };
const FLER_I_SERIEN: Record<string, string> = { sv: "Fler i serien", en: "More in the series", de: "Mehr aus der Serie", es: "Más de la serie" };
const FLER_FRAN: Record<string, string> = { sv: "Fler från", en: "More from", de: "Mehr von", es: "Más de" };

function ProductMini({ p, locale, as: El = "li" }: { p: ProductRow; locale: string; as?: "li" | "div" }) {
  return (
    <El className="rounded-md border border-border bg-card p-3 hover:border-info">
      <Link to="/$locale/product/$sku" params={{ locale, sku: p.sku } as never} className="block">
        <div className="text-xs text-muted-foreground">{p.brand.name}</div>
        <div className="font-medium text-foreground text-sm mt-0.5 line-clamp-2">{produktnamn(p, locale)}</div>
        <div className="mt-1"><ArticleNumber value={p.sku} variant="compact" /></div>
      </Link>
    </El>
  );
}

function BrandBadge({ slug, name }: { slug: string; name: string }) {
  return harLogga(slug) ? (
    <div className="mb-1">
      <img src={`/brands/${slug}.svg`} alt={name} className="h-7 object-contain" loading="eager" />
    </div>
  ) : (
    <div className="text-sm font-bold tracking-tight text-foreground">{name}</div>
  );
}

/**
 * "Hitta liknande" (som RS): samma borrning och standard i alla fabrikat, i
 * katalogen med filtren redan satta. Bara när produkten har en enda borrning
 * -- en serie med tolv storlekar har ingen "samma storlek".
 */
function HittaLiknande({ product, locale }: { product: ProductRow; locale: Locale }) {
  const t = makeT(locale);
  const b = borrningar(product.specs?.bore_mm?.value);
  const d = b.enstaka.length === 1 && b.intervall.length === 0 ? b.enstaka[0] : null;
  const std = cylinderstandard(product.specs?.standard?.value);
  if (d === null && !std) return null;
  const vad = [d !== null ? `Ø${d}` : null, std].filter(Boolean).join(" · ");
  return (
    <Link
      to="/$locale/products"
      params={{ locale }}
      search={{ category: product.category.slug, ...(d !== null ? { borr: String(d) } : {}), ...(std ? { std } : {}) } as never}
      className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-info hover:underline"
    >
      {t("productPage.hittaLiknande").replace("{vad}", vad)} →
    </Link>
  );
}

/**
 * En artikel som inte finns (utgången, eller ett nummer vi inte har). Sidan
 * sa "Product not found." på engelska på alla språk och lämnade besökaren där.
 * Nu: vad som hänt, och tre vägar vidare -- sök, motsvarighet, fråga.
 */
const SAKNAS: Record<string, { rubrik: string; text: (sku: string) => string; sok: (sku: string) => string; ersatt: string; fraga: string }> = {
  sv: { rubrik: "Artikeln finns inte i katalogen", text: (s) => `Vi hittar ingen aktiv artikel med numret ${s}. Den kan ha utgått, eller heta något annat hos oss.`, sok: (s) => `Sök efter ${s} i katalogen`, ersatt: "Hitta en motsvarighet med Ersätt en komponent", fraga: "Fråga oss" },
  en: { rubrik: "This article is not in the catalogue", text: (s) => `We can't find an active article numbered ${s}. It may be discontinued, or listed under another number.`, sok: (s) => `Search for ${s} in the catalogue`, ersatt: "Find an equivalent with Replace a component", fraga: "Ask us" },
  de: { rubrik: "Dieser Artikel ist nicht im Katalog", text: (s) => `Wir finden keinen aktiven Artikel mit der Nummer ${s}. Er ist eventuell ausgelaufen oder unter einer anderen Nummer geführt.`, sok: (s) => `Nach ${s} im Katalog suchen`, ersatt: "Alternative mit „Komponente ersetzen“ finden", fraga: "Fragen Sie uns" },
  es: { rubrik: "Este artículo no está en el catálogo", text: (s) => `No encontramos ningún artículo activo con el número ${s}. Puede estar descatalogado o figurar con otro número.`, sok: (s) => `Buscar ${s} en el catálogo`, ersatt: "Encontrar un equivalente con Sustituir un componente", fraga: "Pregúntenos" },
};

function ArtikelSaknas() {
  const params = useParams({ strict: false }) as { locale?: string; sku?: string };
  const locale = (params.locale ?? "sv") as Locale;
  const sku = params.sku ?? "";
  const x = SAKNAS[locale] ?? SAKNAS.en;
  const lank = "inline-flex rounded-md border border-border px-3 py-1.5 text-sm hover:border-info hover:text-info";
  return (
    <div className="container-page py-16 max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">{x.rubrik}</h1>
      <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{x.text(sku)}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/$locale/products" params={{ locale }} search={{ q: sku } as never} className={lank}>{x.sok(sku)}</Link>
        <Link to="/$locale/replace" params={{ locale }} search={{ kod: sku }} className={lank}>{x.ersatt}</Link>
        <Link to="/$locale/talk" params={{ locale }} className={lank}>{x.fraga}</Link>
      </div>
    </div>
  );
}

