/**
 * Rubrik, titel, beskrivning och ingress för kategori- och fabrikatsidorna,
 * räknade ur katalogen.
 *
 * Fram till 2027-01-02 sa titeln "köp, jämför & beställ" och beskrivningen
 * "beställ direkt online" på varje sida, även ventilerna och gripdonen där
 * ingen artikel har pris. Nu lovas pris bara där det finns, med lägsta priset.
 * "Beställ direkt" står bara på svenska: andra länder får frakten i en offert.
 *
 * Används i sidans loader, så att texterna på alla språk inte följer med i
 * skriptet som varje besökare laddar.
 */
import { BESKRIVNING_MAX, kortaText, TITEL_MAX } from "./metatext.ts";
import { formatBelopp } from "./priser.ts";

type Sprak = "sv" | "en" | "de" | "es";
type Artikel = { sku: string; brand: { name: string }; category: { slug: string } };
type Pris = { pris: number; fran: boolean };

export type Listfakta = {
  antal: number;
  /** Artiklar med eget pris. Från-priset på en serie räknas inte. */
  medPris: number;
  /** Lägsta priset, hela kronor exkl. moms. */
  lagst: number | null;
  /** Fabrikat och kategorier (slug), flest artiklar först. */
  fabrikat: string[];
  kategorier: string[];
};

const flestForst = (varden: string[]): string[] => {
  const antal = new Map<string, number>();
  for (const v of varden) antal.set(v, (antal.get(v) ?? 0) + 1);
  return [...antal].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
};

export function listfakta(artiklar: readonly Artikel[], priser: Readonly<Record<string, Pris>>): Listfakta {
  const belopp = artiklar.map((a) => priser[a.sku]).filter((p) => p && !p.fran).map((p) => p.pris);
  return {
    antal: artiklar.length,
    medPris: belopp.length,
    lagst: belopp.length ? belopp.reduce((a, b) => Math.min(a, b)) : null,
    fabrikat: flestForst(artiklar.map((a) => a.brand.name)),
    kategorier: flestForst(artiklar.map((a) => a.category.slug)),
  };
}

/** Pris lovas när minst var tionde artikel har ett. En av 25 ventilöar räcker inte. */
const harPriser = (f: Listfakta): boolean => f.medPris > 0 && f.medPris * 10 >= f.antal;

const LOFTE: Record<Sprak, { pris: string; offert: string }> = {
  sv: { pris: "priser, mått & leveranstid", offert: "jämför mått & begär offert" },
  en: { pris: "prices, sizes & lead times", offert: "compare sizes & get a quote" },
  de: { pris: "Preise, Maße & Lieferzeit", offert: "Maße vergleichen & Angebot" },
  es: { pris: "precios, medidas y plazo", offert: "compare medidas y pida oferta" },
};

/** Ett fabrikat vars största kategori finns här säljer pneumatik; Bosch Rexroth (axlar och servo) gör det inte. */
const PNEUMATIK = new Set(["cylinder", "valve", "valve-terminal", "gripper", "frl", "vacuum", "fitting", "tubing", "flow-control", "rotary-actuator", "silencer", "check-valve"]);

const KOMPONENTER: Record<Sprak, string> = {
  sv: "komponenter för industriell automation",
  en: "industrial automation components",
  de: "Komponenten für die industrielle Automation",
  es: "componentes para automatización industrial",
};

const lista = (namn: string[], sprak: Sprak): string =>
  new Intl.ListFormat(sprak === "en" ? "en-GB" : sprak, { type: "conjunction" }).format(namn);
/** Högst fem fabrikat, och "m.fl." när det finns fler: listan ska inte se komplett ut när den inte är det. */
const fabrikatslista = (namn: string[], sprak: Sprak): string =>
  namn.length <= 5 ? lista(namn, sprak) : `${namn.slice(0, 5).join(", ")} ${{ sv: "m.fl.", en: "and more", de: "u. a.", es: "y más" }[sprak]}`;
const inne = (namn: string, sprak: Sprak): string => (sprak === "de" ? namn : namn[0].toLowerCase() + namn.slice(1));

/** Sidans rubrik: "Pneumatikcylindrar", "Ventiler från Festo" eller "Produkter från Festo". */
export function listrubrik(locale: string, kategori: { rubrik: string; sok: string } | null, fabrikat: string | null): string | null {
  const s = (locale in LOFTE ? locale : "en") as Sprak;
  if (!fabrikat) return kategori?.sok ?? null;
  const vad = kategori?.rubrik ?? { sv: "Produkter", en: "Products", de: "Produkte", es: "Productos" }[s];
  return s === "en" ? `${fabrikat} ${inne(vad, s)}` : `${vad} ${{ sv: "från", de: "von", es: "de" }[s]} ${fabrikat}`;
}

export type Listmeta = { titel: string; beskrivning: string; ingress: string };

/**
 * @param kategori rubrik ("Ventiler"), sok: orden kunder söker på
 *   ("Magnetventiler & pneumatikventiler"), text: kategorins inledning
 * @param kategorinamn slug → rubrik på sidans språk, för fabrikatens sidor
 */
export function listmeta(
  locale: string,
  kategori: { rubrik: string; sok: string; text: string } | null,
  fabrikat: string | null,
  f: Listfakta,
  kategorinamn: (slug: string) => string | null,
): Listmeta {
  const s = (locale in LOFTE ? locale : "en") as Sprak;
  const pris = harPriser(f);
  const fran = f.lagst === null ? "" : formatBelopp(f.lagst, s);

  const pneumatik = PNEUMATIK.has(f.kategorier[0]);
  const namn = !kategori
    ? !pneumatik ? fabrikat ?? "" : s === "es" ? `Neumática ${fabrikat}` : `${fabrikat} ${{ sv: "pneumatik", en: "pneumatics", de: "Pneumatik" }[s]}`
    : !fabrikat ? kategori.sok
    : s === "es" ? `${kategori.rubrik} ${fabrikat}` : `${fabrikat} ${inne(kategori.rubrik, s)}`;
  const lofte = kategori || pneumatik ? LOFTE[s][pris ? "pris" : "offert"] : KOMPONENTER[s];
  const titel = [`${namn} — ${lofte} | Maskinval`, `${namn} — ${lofte}`, `${namn} | Maskinval`]
    .find((t) => t.length <= TITEL_MAX) ?? namn;

  let text: string, beskrivning: string | null = null;
  if (kategori && fabrikat) {
    const vad = `${f.antal} ${inne(kategori.rubrik, s)}`;
    text = {
      sv: pris ? `${vad} från ${fabrikat}, ${f.medPris} med pris från ${fran} exkl. moms. Jämför mått och leveranstid och beställ direkt.`
        : `${vad} från ${fabrikat}. Jämför mått och data och få pris i offert inom 1–2 arbetsdagar.`,
      en: pris ? `${f.antal} ${fabrikat} ${inne(kategori.rubrik, s)}, ${f.medPris} with prices from ${fran} excl. VAT. Compare sizes, prices and lead times.`
        : `${f.antal} ${fabrikat} ${inne(kategori.rubrik, s)}. Compare sizes and data and get a quote within 1–2 working days.`,
      de: pris ? `${vad} von ${fabrikat}, ${f.medPris} mit Preis ab ${fran} zzgl. MwSt. Maße, Preise und Lieferzeit vergleichen.`
        : `${vad} von ${fabrikat}. Maße und Daten vergleichen, Angebot innerhalb von 1–2 Werktagen.`,
      es: pris ? `${vad} de ${fabrikat}, ${f.medPris} con precio desde ${fran} sin IVA. Compare medidas, precios y plazo de entrega.`
        : `${vad} de ${fabrikat}. Compare medidas y datos y reciba una oferta en 1–2 días laborables.`,
    }[s];
  } else if (kategori) {
    const fab = fabrikatslista(f.fabrikat, s);
    const antal = { sv: `${f.antal} artiklar från ${fab}`, en: `${f.antal} articles from ${fab}`, de: `${f.antal} Artikel von ${fab}`, es: `${f.antal} artículos de ${fab}` }[s];
    const resten = {
      sv: pris ? `${f.medPris} med pris från ${fran} exkl. moms` : "pris i offert inom 1–2 arbetsdagar",
      en: pris ? `${f.medPris} with prices from ${fran} excl. VAT` : "quoted within 1–2 working days",
      de: pris ? `${f.medPris} mit Preis ab ${fran} zzgl. MwSt.` : "Angebot innerhalb von 1–2 Werktagen",
      es: pris ? `${f.medPris} con precio desde ${fran} sin IVA` : "oferta en 1–2 días laborables",
    }[s].replace(/\.$/, "");
    const fakta = `${antal}, ${resten}.`;
    text = `${fakta} ${kategori.text}`;
    // Siffrorna hela, sedan så mycket av kategorins text som ryms.
    const plats = BESKRIVNING_MAX - fakta.length - 1;
    beskrivning = plats >= 30 ? `${fakta} ${kortaText(kategori.text, plats)}` : fakta;
  } else {
    const kat = lista(f.kategorier.slice(0, 4).map((k) => inne(kategorinamn(k) ?? k, s)), s);
    text = {
      sv: pris ? `${f.antal} artiklar från ${fabrikat}: ${kat}. ${f.medPris} har pris från ${fran} exkl. moms och går att beställa direkt. Övriga får du pris på i offert inom 1–2 arbetsdagar.`
        : `${f.antal} artiklar från ${fabrikat}: ${kat}. Jämför mått och data och få pris i offert inom 1–2 arbetsdagar.`,
      en: pris ? `${f.antal} ${fabrikat} articles: ${kat}. ${f.medPris} have prices from ${fran} excl. VAT. The rest are quoted within 1–2 working days.`
        : `${f.antal} ${fabrikat} articles: ${kat}. Compare sizes and data and get a quote within 1–2 working days.`,
      de: pris ? `${f.antal} Artikel von ${fabrikat}: ${kat}. ${f.medPris} mit Preis ab ${fran} zzgl. MwSt. Für die übrigen erhalten Sie innerhalb von 1–2 Werktagen ein Angebot.`
        : `${f.antal} Artikel von ${fabrikat}: ${kat}. Maße und Daten vergleichen, Angebot innerhalb von 1–2 Werktagen.`,
      es: pris ? `${f.antal} artículos de ${fabrikat}: ${kat}. ${f.medPris} con precio desde ${fran} sin IVA. Para el resto enviamos una oferta en 1–2 días laborables.`
        : `${f.antal} artículos de ${fabrikat}: ${kat}. Compare medidas y datos y reciba una oferta en 1–2 días laborables.`,
    }[s];
  }
  return { titel, beskrivning: kortaText(beskrivning ?? text, BESKRIVNING_MAX), ingress: text };
}
