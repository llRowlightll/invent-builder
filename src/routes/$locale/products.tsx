import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { makeT, type Locale } from "@/lib/i18n";
import { loadCatalog } from "@/lib/catalog";
import { aiSearchProducts, type AiSearchResult } from "@/lib/ai.functions";
import type { ProductRow } from "@/lib/types";
import { getProductImage } from "@/lib/product-images";
import { addToShoppingList } from "@/lib/cart";
import { SITE, hreflangLinks } from "@/lib/site";
import { categoryName } from "@/lib/categories";
import { beskrivning, kallor, produktnamn, specEtikett, specVarde, synligaSpecar } from "@/lib/spec-format";
import { arEnskiltVarde, arFamiljepost, SERIE_TEXT, uppTill } from "@/lib/serie";
import { matcharFraga } from "@/lib/sokord";
import { cylinderstandard, harBorrning } from "@/lib/likvardiga";
import { logga } from "@/lib/matning";
import { FileText } from "lucide-react";
import { textParam } from "@/lib/sokparam";

type FilterKey = "brands" | "cats" | "grades";

/** Artiklar som server-renderas när inget filter är valt. */
const KATALOG_SSR = 48;
/** Artiklar som server-renderas i en kategori eller ett fabrikat. */
const KATALOG_SSR_FILTER = 60;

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
   * första KATALOG_SSR_FILTER (2026-12-15: 362 av 422 cylindrar fanns bara i
   * sitemapen). Försvinner när webbläsaren hämtat hela katalogen.
   */
  ovriga?: { sku: string; namn: string }[];
  category: string | null;
  brand: string | null;
};

export const Route = createFileRoute("/$locale/products")({
  validateSearch: z.object({
    q: textParam(),
    category: textParam(),
    brand: textParam(),
    ai: textParam(),
    /** Borrningar, kommaseparerade: "8,10". */
    borr: textParam(),
    /** Cylinderstandard: "ISO 6432". */
    std: textParam(),
  }),
  // Surface the active category/brand filters to head() so the page gets a
  // unique, filter-specific <title> + meta description (better CTR), and fetch
  // the catalog server-side so the grid itself SSRs instead of starting empty
  // (a non-JS crawler used to see nothing here at all).
  loaderDeps: ({ search }) => ({ category: search.category ?? null, brand: search.brand ?? null }),
  // Lättare sidor 2026-11-13: hela katalogen (800 artiklar med specifikationer)
  // följde med i varje sidas HTML, ~1 MB inline-skript även på en kategori med
  // 15 artiklar och 2,7 MB på /products. Under kundgranskningens last gav det
  // Cloudflare 503 "error code: 1102" (Workers resursgräns) gång på gång.
  // Servern skickar nu bara kategorins/fabrikatets artiklar, eller de första
  // KATALOG_SSR utan filter; webbläsaren hämtar resten direkt från databasen
  // efter laddningen (loadCatalog körs med anon-nyckeln, se catalog.ts).
  //
  // 2026-11-18: cylinderkategorin (422 artiklar) gav ändå 1,6 MB HTML, med
  // alla fyra språkens beskrivningar för varje artikel. Servern skickar nu
  // högst KATALOG_SSR_FILTER artiklar även med filter, med beskrivningen bara
  // på sidans språk. Webbläsaren hämtar alltid hela katalogen efteråt.
  loader: async ({ deps, params }): Promise<KatalogData> => {
    try {
      const alla = await loadCatalog();
      let traff = alla;
      if (deps.category) traff = traff.filter((p) => p.category.slug === deps.category);
      if (deps.brand) traff = traff.filter((p) => p.brand.slug === deps.brand);
      const tak = deps.category || deps.brand ? KATALOG_SSR_FILTER : KATALOG_SSR;
      const items = traff.slice(0, tak).map((p) => sidrad(p, params.locale));
      const ovriga = deps.category || deps.brand
        ? traff.slice(tak).map((p) => ({ sku: p.sku, namn: produktnamn(p, params.locale) }))
        : [];
      return { items, totalt: alla.length, komplett: false, traffar: traff.length, category: deps.category, brand: deps.brand, ovriga };
    } catch {
      return { items: null, totalt: 0, komplett: false, traffar: 0, category: deps.category, brand: deps.brand };
    }
  },
  head: ({ params, loaderData }) => {
    const t = makeT(params.locale as Locale);
    const locale = params.locale;
    const sv = locale === "sv";
    // Titlar och beskrivningar på alla fyra språk; tyska och spanska fick
    // förut den engelska texten ("Zylinder — buy, compare & order").
    const L = (o: { sv: string; en: string; de: string; es: string }) => o[locale as "sv" | "en" | "de" | "es"] ?? o.en;
    const ld = loaderData as KatalogData | undefined;
    const cat = ld?.category ?? null;
    const brandSlug = ld?.brand ?? null;
    const catSeo = cat ? CATEGORY_SEO[cat] : null;
    const catName = cat && catSeo ? categoryName(cat, locale) : null;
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
          { name: "description", content: desc },
          { property: "og:title", content: `${brandName} ${catName} | ${t("common.appName")}` },
          { property: "og:url", content: canonical },
          { property: "og:description", content: desc },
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
          { name: "description", content: desc },
          { property: "og:title", content: `${brandName} | ${t("common.appName")}` },
          { property: "og:url", content: canonical },
          { property: "og:description", content: desc },
        ],
        links: [{ rel: "canonical", href: canonical }, ...hreflangLinks(`products?brand=${brandSlug}`)],
      };
    }

    if (catName && catSeo) {
      const desc = sv ? catSeo.sv : catSeo.en;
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
          { name: "description", content: desc },
          { property: "og:title", content: `${catName} | ${t("common.appName")}` },
          { property: "og:url", content: canonical },
          { property: "og:description", content: desc },
        ],
        links: [{ rel: "canonical", href: canonical }, ...hreflangLinks(`products?category=${cat}`)],
      };
    }

    const canonical = `${SITE}/${locale}/products`;
    return {
      meta: [
        { title: L({ sv: "Produktkatalog — Pneumatik & automation", en: "Product catalogue — Pneumatics & automation", de: "Produktkatalog — Pneumatik & Automation", es: "Catálogo de productos — Neumática y automatización" }) + ` | ${t("common.appName")}` },
        { name: "description", content: L({
          sv: "Komplett katalog: pneumatiska cylindrar, elektriska aktuatorer, ventiler, gripdon, vakuum och mer från Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work och Camozzi. Filtrera, jämför och beställ.",
          en: "Complete catalogue: pneumatic cylinders, electric actuators, valves, grippers, vacuum and more from Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work and Camozzi. Filter, compare and order.",
          de: "Kompletter Katalog: Pneumatikzylinder, elektrische Antriebe, Ventile, Greifer, Vakuumtechnik und mehr von Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work und Camozzi. Filtern, vergleichen und bestellen.",
          es: "Catálogo completo: cilindros neumáticos, actuadores eléctricos, válvulas, pinzas, vacío y más de Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work y Camozzi. Filtre, compare y haga su pedido.",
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

// SEO: category descriptions shown when a category filter is active
const CATEGORY_SEO: Record<string, { sv: string; en: string }> = {
  cylinder: {
    sv: "Pneumatiska cylindrar för industriell automation — ISO 15552 profilcylindrar, ISO 6432 rundcylindrar, kolvstångslösa cylindrar och guidade cylindrar. Välj efter slaglängd (50–1000 mm), borr (16–320 mm) och miljöklass. Märken: Festo, SMC, Parker, Bosch Rexroth, Norgren, Metal Work, Camozzi.",
    en: "Pneumatic cylinders for industrial automation — ISO 15552 profile cylinders, ISO 6432 round cylinders, rodless and guided cylinders. Select by stroke (50–1000 mm), bore (16–320 mm) and environment rating. Brands: Festo, SMC, Parker, Bosch Rexroth, Norgren, Metal Work, Camozzi.",
  },
  "electric-actuator": {
    sv: "Elektriska aktuatorer och servo-axlar för precision och positionskontroll. Kulskruvsaxlar (repeterbarhet ungefär 0,003–0,05 mm), kuggremsdrivna axlar (hastighet upp till 3 m/s), elektrocylindrar som ersätter pneumatik. Märken: Festo EGSK/ELGA, SMC LEY/LESH, Parker ETH, Camozzi 6E.",
    en: "Electric actuators and servo axes for precision positioning. Ball-screw axes (repeatability roughly 0.003–0.05 mm), belt-driven axes (up to 3 m/s), electromechanical cylinders replacing pneumatics. Brands: Festo EGSK/ELGA, SMC LEY/LESH, Parker ETH, Camozzi 6E.",
  },
  valve: {
    sv: "Magnetventiler och riktningsventiler för pneumatiska cylindrar. 5/2-vägs, 3/2-vägs, NAMUR-montage och inlinjemontage. Spänning 24 V DC, anslutning G1/8–G3/4. Märken: Festo, SMC, Metal Work, Camozzi.",
    en: "Solenoid valves and directional control valves for pneumatic cylinders. 5/2-way, 3/2-way, NAMUR and inline mounting. 24 V DC, G1/8–G3/4 ports. Brands: Festo, SMC, Metal Work, Camozzi.",
  },
  "valve-terminal": {
    sv: "Ventilramplar och ventilterminaler för PROFINET, EtherCAT och DeviceNet. Centralisera ventilstyrning och minska kabelkostnad. Festo VTSA/CPV/MPA, SMC VFS/EX, Metal Work EB80.",
    en: "Valve terminals and manifolds for PROFINET, EtherCAT, DeviceNet. Centralize valve control and reduce wiring cost. Festo VTSA/CPV/MPA, SMC VFS/EX, Metal Work EB80.",
  },
  "linear-module": {
    sv: "Linjärmoduler och elektriska axlar för pick-and-place, XYZ-portaler och kartesiska robotar. Guidade profil-axlar med servomotor eller stegmotor. Festo EGC/ELGC, Parker OSPE.",
    en: "Linear modules and electric axes for pick-and-place, XYZ gantry and Cartesian robot systems. Profile rail axes with servo or stepper motor. Festo EGC/ELGC, Parker OSPE.",
  },
  gripper: {
    sv: "Pneumatiska grippers och gripdon för detalj- och ämneshållning. Parallellgrippers, vinkelgrippers och 3-fingersgrippers. Festo DHPS/HGPL, SMC MHZ2, Metal Work.",
    en: "Pneumatic grippers for part handling and workholding. Parallel, angular, and 3-finger grippers. Festo DHPS/HGPL, SMC MHZ2, Metal Work.",
  },
  frl: {
    sv: "FRL-enheter (Filter-Regulator-Smörjare) och luftberedning för pneumatiska system. Säkerställer rätt arbetstryck, filtrerad luft och tätningssmörjning. Festo MS4/MS6, SMC AC/AW, Metal Work.",
    en: "FRL units (Filter-Regulator-Lubricator) and air preparation for pneumatic systems. Ensures correct working pressure, filtered air and seal lubrication. Festo MS4/MS6, SMC AC/AW, Metal Work.",
  },
  vacuum: {
    sv: "Vakuumsystem, sugkoppar och ejektorer för vakuumgrepp av plana och krökta ytor. Festo VADM/VN, SMC ZP/ZR, Metal Work.",
    en: "Vacuum systems, suction cups and ejectors for vacuum gripping of flat and curved surfaces. Festo VADM/VN, SMC ZP/ZR, Metal Work.",
  },
  fitting: {
    sv: "Snabbkopplingar och anslutningar för pneumatikslang — push-in-kopplingar, L-, T- och Y-kopplingar samt gänganslutningar. Välj efter slangdiameter (Ø4–Ø12 mm) och gänga (M5, G1/8–G1/2). Märken: Festo QS, SMC KQ2, Camozzi 6000/7000.",
    en: "Push-in fittings and connectors for pneumatic tubing — straight, elbow, tee and Y push-in fittings plus threaded adapters. Select by tube diameter (Ø4–Ø12 mm) and thread (M5, G1/8–G1/2). Brands: Festo QS, SMC KQ2, Camozzi 6000/7000.",
  },
  tubing: {
    sv: "Pneumatikslang och tryckluftsrör i polyuretan (PU) och polyamid (PA). Välj efter ytterdiameter (Ø4–Ø12 mm), arbetstryck och temperatur — flexibel PU för rörliga delar, styvare PA för fasta dragningar. Märken: Festo PUN/PAN, SMC TU.",
    en: "Pneumatic tubing and hose in polyurethane (PU) and polyamide (PA). Select by outer diameter (Ø4–Ø12 mm), working pressure and temperature — flexible PU for moving parts, stiffer PA for fixed runs. Brands: Festo PUN/PAN, SMC TU.",
  },
  "flow-control": {
    sv: "Flödesreglerventiler och strypventiler för hastighetsstyrning av pneumatiska cylindrar. Strypbackventiler för avlufts- eller tilluftsstrypning som monteras direkt i cylinderns port. Festo GRLA/GRLZ, SMC AS, Camozzi.",
    en: "Flow control and throttle valves for speed control of pneumatic cylinders. One-way (meter-out / meter-in) throttle check valves that mount directly in the cylinder port. Festo GRLA/GRLZ, SMC AS, Camozzi.",
  },
  "rotary-actuator": {
    sv: "Pneumatiska vriddon och svängcylindrar för vridrörelse — kuggstångsdrivna (rack & pinion) och vinglamelltyp. Välj efter vridmoment, vinkel (90°, 180°, 270°) och storlek. Festo DRRD/DSM, SMC CRB, Metal Work.",
    en: "Pneumatic rotary actuators for rotary motion — rack-and-pinion and vane types. Select by torque, rotation angle (90°, 180°, 270°) and size. Festo DRRD/DSM, SMC CRB, Metal Work.",
  },
  sensor: {
    sv: "Givare och sensorer för pneumatik och automation — cylindergivare (reed/magnetoresistiva), tryckvakter och närvarogivare. Monteras i cylinderns T-spår för ändlägesavkänning. Festo SME/SDAT, SMC D-M9.",
    en: "Sensors for pneumatics and automation — cylinder position sensors (reed / magnetoresistive), pressure switches and proximity sensors. Mount in the cylinder T-slot for end-position sensing. Festo SME/SDAT, SMC D-M9.",
  },
  mounting: {
    sv: "Fästen och monteringstillbehör för pneumatiska cylindrar — svängtapps-, fläns-, fot- och gaffelinfästningar enligt ISO 15552 och ISO 6432. Välj efter cylinderstandard och borr. Festo, SMC, Metal Work.",
    en: "Mounting brackets and accessories for pneumatic cylinders — clevis, flange, foot and rod-eye mounts to ISO 15552 and ISO 6432. Select by cylinder standard and bore. Festo, SMC, Metal Work.",
  },
  silencer: {
    sv: "Ljuddämpare för pneumatisk frånluft som sänker bullernivån vid ventilers och cylindrars avluftning. Sintrade brons- eller plastdämpare med gänga M5–G1/2. Festo U/UC, SMC AN, Camozzi.",
    en: "Pneumatic exhaust silencers that cut noise from valve and cylinder exhaust air. Sintered bronze or plastic mufflers with M5–G1/2 threads. Festo U/UC, SMC AN, Camozzi.",
  },
  "servo-drive": {
    sv: "Servodrivare och motorstyrningar för elektriska axlar och servomotorer. Styr position, hastighet och vridmoment med fältbuss (PROFINET, EtherCAT). Festo CMMT-AS/CMMP-AS, Parker Compax3/PSD, SMC LECP/LECA, Bosch Rexroth IndraDrive.",
    en: "Servo drives and motor controllers for electric axes and servo motors. Control position, speed and torque over fieldbus (PROFINET, EtherCAT). Festo CMMT-AS/CMMP-AS, Parker Compax3/PSD, SMC LECP/LECA, Bosch Rexroth IndraDrive.",
  },
  "shock-absorber": {
    sv: "Industristötdämpare som bromsar rörliga massor mjukt vid ändläge och skyddar mekaniken. Välj efter energiupptagning (Nm/slag), slaglängd och gänga — självinställande eller justerbara. Festo YSR/DYSR, SMC RB, Camozzi.",
    en: "Industrial shock absorbers that decelerate moving loads smoothly at end positions and protect the mechanics. Select by energy capacity (Nm/cycle), stroke and thread — self-compensating or adjustable. Festo YSR/DYSR, SMC RB, Camozzi.",
  },
  "servo-motor": {
    sv: "Servomotorer och stegmotorer för elektriska axlar och precisionspositionering — borstlösa synkronmotorer med absolutgivare. Välj efter vridmoment, varvtal och flänsstorlek. Festo EMMT-AS/EMME-AS, Parker MPP/SMH, Bosch Rexroth MSK/MS2N, Camozzi.",
    en: "Servo and stepper motors for electric axes and precision positioning — brushless synchronous motors with absolute encoders. Select by torque, speed and flange size. Festo EMMT-AS/EMME-AS, Parker MPP/SMH, Bosch Rexroth MSK/MS2N, Camozzi.",
  },
  cable: {
    sv: "Anslutningskablar och kontakter för givare, ventiler och servomotorer — M8- och M12-kontakter samt motor- och encoderkablar. Välj efter poltal, längd och kapslingsklass (IP65/IP67). Festo NEBL/NEBU.",
    en: "Connection cables and connectors for sensors, valves and servo motors — M8 and M12 connectors plus motor and encoder cables. Select by number of poles, length and protection class (IP65/IP67). Festo NEBL/NEBU.",
  },
  "check-valve": {
    sv: "Backventiler som släpper igenom luft i en riktning och spärrar i den motsatta — för tryckhållning, nödsänkningsskydd och säker frånluft. Festo H/HA, SMC AK, Camozzi.",
    en: "Check valves that pass airflow in one direction and block the reverse — for pressure holding, emergency-drop prevention and safe exhaust. Festo H/HA, SMC AK, Camozzi.",
  },
  "seal-kit": {
    sv: "Tätningssatser och reservdelar för renovering av pneumatiska cylindrar — O-ringar samt kolv- och stångtätningar matchade mot cylinderns borr och serie. Förläng livslängden i stället för att byta hela cylindern.",
    en: "Seal kits and spare parts for reconditioning pneumatic cylinders — O-rings plus piston and rod seals matched to the cylinder bore and series. Extend service life instead of replacing the whole cylinder.",
  },
  "rod-lock": {
    sv: "Stångbromsar och låsenheter som mekaniskt låser cylinderns kolvstång i läge vid tryckbortfall — för säkerhet vid vertikala laster och nödstopp. Monteras på cylinderns framgavel. Festo, SMC.",
    en: "Rod locks and clamping units that mechanically lock the cylinder piston rod in place on pressure loss — for safety with vertical loads and emergency stops. Mounts on the cylinder front cap. Festo, SMC.",
  },
  controller: {
    sv: "Styrsystem och motion controllers för automation — programmerbar rörelsestyrning, multiaxelkoordinering och fältbussintegration. Festo CPX-E för styrning av elektriska axlar och ventilterminaler.",
    en: "Controllers and motion controllers for automation — programmable motion control, multi-axis coordination and fieldbus integration. Festo CPX-E for controlling electric axes and valve terminals.",
  },
};

type Grade = "HIGH" | "MEDIUM" | "LOW";
/** Borrningar enligt ISO 3320 -- de storlekar filtret erbjuder. */
const ISO_BORRNINGAR = [2.5, 4, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320];

function gradeOf(p: ProductRow): Grade {
  const lt = p.lead_time_days ?? 99;
  if (p.availability === "stock" || lt <= 7) return "HIGH";
  if (lt <= 21) return "MEDIUM";
  return "LOW";
}
const GRADE_STYLE: Record<Grade, string> = {
  HIGH: "bg-success-surface text-success-deep",
  MEDIUM: "bg-warning-surface text-warning-deep",
  LOW: "bg-muted text-muted-foreground",
};

function ProductsPage() {
  const { locale } = Route.useParams();
  const search = Route.useSearch();
  const t = makeT(locale as Locale);
  const aiSearch = useServerFn(aiSearchProducts);

  const ld = Route.useLoaderData() as KatalogData;
  const [items, setItems] = useState<ProductRow[] | null>(ld.items);
  // Servern skickade bara en del av katalogen (se loadern); resten hämtas här,
  // så att filter, sökning och fabrikatslistor gäller hela sortimentet.
  useEffect(() => {
    if (ld.komplett) return;
    let avbruten = false;
    loadCatalog().then((alla) => { if (!avbruten) setItems(alla); }).catch(() => {});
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
        const matches = searchTerms.some((term) => matcharFraga(haystack, term));
        if (!matches) return false;
      }

      // Manual text search (non-AI mode). Varje ord ska finnas, och svenska
      // fackord matchar katalogens engelska namn -- se sokord.ts.
      if (!aiResult && ql) {
        const haystack = [p.sku, p.name, p.name_en ?? "", p.brand.name, p.category.name, categoryName(p.category.slug, "sv", p.category.name), p.description ?? "", p.description_en ?? ""]
          .join(" ");
        if (!matcharFraga(haystack, ql)) return false;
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
    return { rader: base, familjefall, borrFacett, stdFacett };
  }, [items, q, brands, cats, grades, borr, stds, aiResult]);

  function toggleSet<T>(set: Set<T>, val: T, setter: (s: Set<T>) => void) {
    const n = new Set(set);
    n.has(val) ? n.delete(val) : n.add(val);
    setter(n);
  }
  const activeCatSlug = cats.size === 1 ? [...cats][0] : search.category ?? null;
  const catSeo = activeCatSlug ? CATEGORY_SEO[activeCatSlug] : null;
  const catSeoText = catSeo ? (locale === "sv" ? catSeo.sv : catSeo.en) : null;

  // While the catalog loads client-side, still SSR the category heading + intro so
  // Googlebot sees real, unique content (avoids soft 404) instead of a bare spinner.
  if (!items) return (
    <div className="container-page py-8">
      {activeCatSlug && (
        <h1 className="text-xl md:text-2xl font-semibold tracking-tight mb-2">{categoryName(activeCatSlug, locale)}</h1>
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
      {/* SEO: category description — visible text for Google */}
      {catSeoText && (
        <p className="text-xs text-muted-foreground mb-4 leading-relaxed max-w-2xl">{catSeoText}</p>
      )}

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
        <div>
          {/* Kategorins namn som rubrik när en kategori är vald (SEO-granskningen
              2026-11-17: ventilsidan hade rubriken "Produkter"). */}
          <h1 className="text-2xl font-semibold tracking-tight text-primary">{activeCatSlug ? categoryName(activeCatSlug, locale) : t("nav.products")}</h1>
          <p className="text-xs md:text-sm text-muted-foreground mt-0.5">
            {antalTraffar} {t("products.of")} {totalt} {t("products.count")}
            {familjefall && (
              <span className="ml-2 text-warning-deep">
                Inga träffar på hela koden; visar familjen <strong>{familjefall.toUpperCase()}</strong>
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
                  {aiResult.category_slug && <span className="text-[10px] bg-info/10 text-info px-2 py-0.5 rounded-full">{t("productsPage.filterCategory")} {aiResult.category_slug}</span>}
                  {aiResult.brand_slug && <span className="text-[10px] bg-info/10 text-info px-2 py-0.5 rounded-full">{t("productsPage.filterBrand")} {aiResult.brand_slug}</span>}
                  {aiResult.spec_filters?.map((f, i) => (
                    <span key={i} className="text-[10px] bg-surface-alt text-muted-foreground px-2 py-0.5 rounded-full">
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
            {["Festo cylinder 50mm", "SMC kompakt", "vakuumgrepp glas", "PROFINET ventil", "Parker pneumatisk"].map((ex) => (
              <button key={ex} type="button" onClick={() => { setQ(ex); setAiMode(true); }}
                className="text-[11px] px-2.5 py-1 rounded-full border border-border text-muted-foreground hover:border-info hover:text-info transition">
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
            <p className="pt-2 text-[11px] leading-snug text-muted-foreground">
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
            <p className="px-3 pb-3 text-[11px] leading-snug text-muted-foreground max-w-[16rem]">{t("productsPage.filterBoreNote")}</p>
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
          {filtered.map((p) => {
            const g = gradeOf(p);
            return (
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
                        className="text-[11px] bg-muted px-1.5 py-0.5 rounded-md text-muted-foreground"
                      >
                        {specEtikett(k, locale)}: {k === "stroke_mm" && arFamiljepost(p) && arEnskiltVarde(v.value) ? `${uppTill(locale)} ${specVarde(k, v, locale)}` : specVarde(k, v, locale)}
                      </span>
                    ))}
                  </div>
                )}

                {beskrivning(p, locale) && (
                  <p className="mt-2 text-xs text-muted-foreground line-clamp-2">{beskrivning(p, locale)}</p>
                )}

                <div className="mt-3 font-mono text-[11px] text-muted-foreground">{p.sku}</div>

                <div className="mt-auto pt-3 border-t border-line">
                  <div className="flex items-center gap-3 mt-0">
                    <Link
                      to="/$locale/product/$sku"
                      params={{ locale, sku: p.sku }}
                      className="text-xs text-info hover:underline font-medium"
                    >
                      {t("productsPage.datasheet")}
                    </Link>
                    {arFamiljepost(p) ? (
                      // En serie läggs inte i korgen härifrån: utförandet väljs på produktsidan.
                      <Link
                        to="/$locale/product/$sku"
                        params={{ locale, sku: p.sku }}
                        className="text-[11px] font-medium px-2 py-0.5 rounded text-muted-foreground hover:text-info transition"
                      >
                        {(SERIE_TEXT[locale] ?? SERIE_TEXT.en).valj}
                      </Link>
                    ) : (
                    <button
                      onClick={() => quickAddToList(p)}
                      className={`text-[11px] transition font-medium px-2 py-0.5 rounded ${
                        addedSku === p.sku
                          ? "text-success bg-success/10"
                          : "text-muted-foreground hover:text-info"
                      }`}
                      title={t("productsPage.addToList")}
                    >
                      {addedSku === p.sku ? "✓ " + t("productsPage.added") : "+ " + t("productsPage.addToList")}
                    </button>
                    )}
                    <Link
                      to="/$locale/compare"
                      params={{ locale }}
                      search={{ skus: p.sku }}
                      className="text-[11px] text-muted-foreground hover:text-info transition ml-auto"
                    >
                      ⟷ {t("productsPage.compareLink")}
                    </Link>
                  </div>
                </div>
                </div>
              </li>
            );
          })}
          {(ld.ovriga?.length ?? 0) > 0 && items.length < totalt && (
            <li className="col-span-full mt-2">
              <h2 className="text-sm font-semibold text-foreground mb-2">
                {(FLER_ARTIKLAR[locale] ?? FLER_ARTIKLAR.en).replace("{n}", String(ld.ovriga!.length))}
              </h2>
              <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-4 gap-y-1 text-sm">
                {ld.ovriga!.map((o) => (
                  <li key={o.sku} className="truncate">
                    <Link to="/$locale/product/$sku" params={{ locale, sku: o.sku } as never} className="text-info hover:underline">
                      {o.namn}
                    </Link>
                    <span className="ml-1.5 font-mono text-[11px] text-muted-foreground">{o.sku}</span>
                  </li>
                ))}
              </ul>
            </li>
          )}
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
    </div>
  );
}

const FLER_ARTIKLAR: Record<string, string> = {
  sv: "Fler artiklar ({n})",
  en: "More items ({n})",
  de: "Weitere Artikel ({n})",
  es: "Más artículos ({n})",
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
          <span className="inline-flex items-center justify-center size-5 rounded-full bg-info text-primary-foreground text-[10px] font-bold">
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
