import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Search } from "lucide-react";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { familjetitel } from "@/lib/familjenamn";
import { SITE, hreflangLinks } from "@/lib/site";

interface Family {
  id: string;
  slug: string;
  name: string;
  title: string;
  category_slug: string;
  standard: string | null;
  stroke_min_mm: number | null;
  stroke_max_mm: number | null;
}

type Sprak = "sv" | "en" | "de" | "es";
const sprak = (locale: string): Sprak => (["sv", "en", "de", "es"].includes(locale) ? locale : "en") as Sprak;

/**
 * Sidans texter på fyra språk. Kritikerrundan 2026-11-18: sidan var svensk på
 * alla språk, hade engelsk standardtitel och ingen beskrivning, och servern
 * skickade bara en laddningssnurra -- för Google var den tom.
 */
const TEXT: Record<Sprak, {
  titel: string; beskrivning: (n: number) => string; h1: string; intro: string;
  alla: string; slag: string; sok: string; visaAlla: (n: number) => string; visaFarre: string;
  tomt: (q: string) => string; fraga: string;
}> = {
  sv: {
    titel: "Produktkonfigurator — cylindrar, ventiler och gripdon",
    beskrivning: (n) => `Konfigurera ${n} produktfamiljer steg för steg: välj mått och tillval och få artikelnumret direkt. Pris och leveranstid får du i offerten inom 1–2 arbetsdagar.`,
    h1: "Produktkonfigurator",
    intro: "Välj en produktfamilj och konfigurera din artikel steg för steg — få din orderkod direkt.",
    alla: "Alla", slag: "Slag", sok: "Sök serie, t.ex. DSBC eller CP96",
    visaAlla: (n) => `Visa alla ${n}`, visaFarre: "Visa färre",
    tomt: (q) => `Ingen serie matchar ”${q}”.`, fraga: "Fråga AI-ingenjören",
  },
  en: {
    titel: "Product configurator — cylinders, valves and grippers",
    beskrivning: (n) => `Configure ${n} product families step by step: choose dimensions and options and get the part number instantly. Price and lead time come in the quote within 1–2 working days.`,
    h1: "Product configurator",
    intro: "Choose a product family and configure your item step by step — get your order code instantly.",
    alla: "All", slag: "Stroke", sok: "Search series, e.g. DSBC or CP96",
    visaAlla: (n) => `Show all ${n}`, visaFarre: "Show fewer",
    tomt: (q) => `No series matches “${q}”.`, fraga: "Ask the AI engineer",
  },
  de: {
    titel: "Produktkonfigurator — Zylinder, Ventile und Greifer",
    beskrivning: (n) => `${n} Produktfamilien Schritt für Schritt konfigurieren: Abmessungen und Optionen wählen und sofort die Bestellnummer erhalten. Preis und Lieferzeit erhalten Sie im Angebot innerhalb von 1–2 Arbeitstagen.`,
    h1: "Produktkonfigurator",
    intro: "Wählen Sie eine Produktfamilie und konfigurieren Sie Ihren Artikel Schritt für Schritt — die Bestellnummer erhalten Sie sofort.",
    alla: "Alle", slag: "Hub", sok: "Serie suchen, z. B. DSBC oder CP96",
    visaAlla: (n) => `Alle ${n} anzeigen`, visaFarre: "Weniger anzeigen",
    tomt: (q) => `Keine Serie passt zu „${q}“.`, fraga: "KI-Ingenieur fragen",
  },
  es: {
    titel: "Configurador de productos — cilindros, válvulas y pinzas",
    beskrivning: (n) => `Configure ${n} familias de productos paso a paso: elija dimensiones y opciones y obtenga la referencia al instante. El precio y el plazo de entrega llegan en la oferta en 1–2 días laborables.`,
    h1: "Configurador de productos",
    intro: "Elija una familia de productos y configure su artículo paso a paso — obtenga su código de pedido al instante.",
    alla: "Todos", slag: "Carrera", sok: "Buscar serie, p. ej. DSBC o CP96",
    visaAlla: (n) => `Mostrar los ${n}`, visaFarre: "Mostrar menos",
    tomt: (q) => `Ninguna serie coincide con «${q}».`, fraga: "Preguntar al ingeniero de IA",
  },
};

export const Route = createFileRoute("/$locale/configure")({
  // Familjerna hämtas på servern, så att listan finns i HTML:en.
  loader: async (): Promise<{ families: Family[] }> => {
    const { data } = await supabase
      .from("configurator_families")
      .select("id,slug,name,title,category_slug,standard,stroke_min_mm,stroke_max_mm")
      .order("category_slug");
    return { families: (data ?? []) as unknown as Family[] };
  },
  head: ({ params, loaderData }) => {
    const tx = TEXT[sprak(params.locale)];
    const n = (loaderData as { families: Family[] } | undefined)?.families.length ?? 0;
    const canonical = `${SITE}/${params.locale}/configure`;
    const desc = tx.beskrivning(n);
    return {
      meta: [
        { title: `${tx.titel} | Maskinval` },
        { name: "description", content: desc },
        { property: "og:title", content: `${tx.titel} | Maskinval` },
        { property: "og:description", content: desc },
        { property: "og:url", content: canonical },
      ],
      links: [{ rel: "canonical", href: canonical }, ...hreflangLinks("configure")],
    };
  },
  component: ConfigureIndexPage,
});

const CATEGORY_META: Record<string, { label: Record<Sprak, string>; icon: string }> = {
  cylinder: {
    label: { sv: "Cylindrar", en: "Cylinders", de: "Zylinder", es: "Cilindros" },
    icon: "⚙️",
  },
  "linear-module": {
    label: { sv: "Linjärmoduler", en: "Linear modules", de: "Linearmodule", es: "Módulos lineales" },
    icon: "↔️",
  },
  valve: {
    label: { sv: "Ventiler", en: "Valves", de: "Ventile", es: "Válvulas" },
    icon: "🔧",
  },
  "valve-terminal": {
    label: { sv: "Ventilterminaler", en: "Valve terminals", de: "Ventilinseln", es: "Terminales de válvulas" },
    icon: "▦",
  },
  "electric-actuator": {
    label: { sv: "Elektriska ställdon", en: "Electric actuators", de: "Elektrische Antriebe", es: "Actuadores eléctricos" },
    icon: "⚡",
  },
  gripper: {
    label: { sv: "Gripdon", en: "Grippers", de: "Greifer", es: "Pinzas" },
    icon: "🤏",
  },
  "rotary-actuator": {
    label: { sv: "Vridenheter", en: "Rotary actuators", de: "Schwenkantriebe", es: "Actuadores giratorios" },
    icon: "🔄",
  },
  vacuum: {
    label: { sv: "Vakuum", en: "Vacuum", de: "Vakuum", es: "Vacío" },
    icon: "🌀",
  },
  "shock-absorber": {
    label: { sv: "Stötdämpare", en: "Shock absorbers", de: "Stoßdämpfer", es: "Amortiguadores" },
    icon: "🛡️",
  },
  // Saknades: familjen Parker FRL visades under det råa namnet "air-preparation".
  "air-preparation": {
    label: { sv: "Luftberedning", en: "Air preparation", de: "Druckluftaufbereitung", es: "Tratamiento de aire" },
    icon: "≋",
  },
  fitting: {
    label: { sv: "Kopplingar", en: "Fittings", de: "Steckverbindungen", es: "Racores" },
    icon: "⊕",
  },
};

/** Ordningen besökaren letar i: det vanligaste först, tillbehören sist. */
const ORDNING = Object.keys(CATEGORY_META);
/** Seriernas ordning i en grupp: de vanligaste ersättningarna först, resten efter namn. */
const VANLIGAST = [
  "dsbc", "cp96", "adn", "c85", "dsnu", "cq2", "p1f", "p1d", "cj2", "cm2", "mb",
  "egc", "elga", "osp-p", "lintra-plus", "egsk", "dgc",
  "vuvg", "sy3000", "vuvs", "vq1000", "vf3000", "jmfh",
  "mpa", "vtsa", "cpv", "sy", "ex500", "eb 80",
  "mhz2", "dhps", "hgpl", "mhc2", "hgrt", "jmhz2",
  "ley", "lesh", "eth", "drvs", "dsm", "daps",
];
const plats = (slug: string) => (VANLIGAST.indexOf(slug) + 1 || VANLIGAST.length + 1);

/** Så många serier per grupp syns direkt; resten finns i HTML:en bakom "Visa alla". */
const FORSTA = 6;

/**
 * Grupperad per kategori sedan granskningen 2026-12-22: sidan var 169 lika
 * stora kort med varsin "Konfigurera"-knapp, över 40 000 bildpunkter hög i
 * mobilen, och gick inte att söka i. Alla länkar ligger kvar i HTML:en.
 */
function ConfigureIndexPage() {
  const { locale } = Route.useParams();
  const sp = sprak(locale);
  const tx = TEXT[sp];
  const { families } = Route.useLoaderData();
  const [kategori, setKategori] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [oppna, setOppna] = useState<ReadonlySet<string>>(new Set());
  const etikett = (cat: string) => CATEGORY_META[cat]?.label[sp] ?? cat;

  const rang = (c: string) => (ORDNING.indexOf(c) + 1 || ORDNING.length + 1);
  const kategorier = [...new Set(families.map((f) => f.category_slug))].sort((a, b) => rang(a) - rang(b));
  const serier = families
    .map((f) => ({ ...f, undertitel: familjetitel(f, locale) }))
    .sort((a, b) => plats(a.slug) - plats(b.slug) || a.name.localeCompare(b.name, "sv", { numeric: true }));
  const sokt = q.trim().toLowerCase();
  const traffar = serier.filter((f) =>
    (!kategori || f.category_slug === kategori) &&
    (!sokt || `${f.name} ${f.slug} ${f.undertitel} ${f.standard ?? ""}`.toLowerCase().includes(sokt)));
  const chip = (aktiv: boolean) =>
    `min-h-10 px-3.5 py-2 rounded-full text-sm font-medium border transition-colors ${
      aktiv ? "bg-primary text-primary-foreground border-primary" : "bg-surface text-foreground/80 border-border hover:border-cta/40"
    }`;

  return (
    <div className="container-page py-6 md:py-8">
      <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-primary">{tx.h1}</h1>
      <p className="mt-2 max-w-2xl text-sm md:text-base text-muted-foreground leading-relaxed">{tx.intro}</p>

      <div className="relative mt-5 max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={tx.sok}
          aria-label={tx.sok}
          className="h-11 w-full rounded-lg border border-input bg-surface pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-cta/40"
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setKategori(null)} aria-pressed={kategori === null} className={chip(kategori === null)}>
          {tx.alla} ({families.length})
        </button>
        {kategorier.map((cat) => (
          <button key={cat} type="button" onClick={() => setKategori(kategori === cat ? null : cat)} aria-pressed={kategori === cat} className={chip(kategori === cat)}>
            {etikett(cat)} ({families.filter((f) => f.category_slug === cat).length})
          </button>
        ))}
      </div>

      {kategorier.map((cat) => {
        const grupp = traffar.filter((f) => f.category_slug === cat);
        if (grupp.length === 0) return null;
        const visaAllt = oppna.has(cat) || kategori === cat || !!sokt;
        return (
          <section key={cat} className="mt-9" aria-labelledby={`grupp-${cat}`}>
            <h2 id={`grupp-${cat}`} className="text-lg font-semibold text-foreground">
              <span aria-hidden className="mr-1.5">{CATEGORY_META[cat]?.icon ?? "📦"}</span>
              {etikett(cat)} <span className="font-normal text-muted-foreground">({grupp.length})</span>
            </h2>
            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {grupp.map((f, i) => (
                <li key={f.id} className={!visaAllt && i >= FORSTA ? "hidden" : undefined}>
                  <Link
                    to={"/$locale/configurator/$family" as never}
                    params={{ locale, family: f.slug } as never}
                    className="kort group flex h-full items-center justify-between gap-3 p-4 transition-colors hover:border-cta/40"
                  >
                    <span className="min-w-0">
                      <span className="block font-semibold text-foreground">{f.name}</span>
                      <span className="mt-0.5 block text-sm leading-snug text-muted-foreground line-clamp-2">{f.undertitel}</span>
                      {(f.standard || (f.stroke_max_mm ?? 0) > (f.stroke_min_mm ?? 0)) && (
                        <span className="mt-1.5 block text-xs text-foreground/80">
                          {[
                            f.standard,
                            (f.stroke_max_mm ?? 0) > (f.stroke_min_mm ?? 0) ? `${tx.slag} ${f.stroke_min_mm}–${f.stroke_max_mm} mm` : null,
                          ].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            {!kategori && !sokt && grupp.length > FORSTA && (
              <button
                type="button"
                aria-expanded={visaAllt}
                onClick={() => setOppna((o) => { const n = new Set(o); if (!n.delete(cat)) n.add(cat); return n; })}
                className="mt-3 min-h-10 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground hover:border-cta/40 transition-colors"
              >
                {visaAllt ? tx.visaFarre : tx.visaAlla(grupp.length)}
              </button>
            )}
          </section>
        );
      })}

      {traffar.length === 0 && (
        <p className="mt-10 text-sm text-muted-foreground">
          {tx.tomt(q.trim())}{" "}
          <Link to="/$locale/chat" params={{ locale }} search={{ q: q.trim() } as never} className="font-medium text-info hover:underline">{tx.fraga} →</Link>
        </p>
      )}
    </div>
  );
}
