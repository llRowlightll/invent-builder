/**
 * Källanteckningen som kunden ser: dokumentets namn, inget annat.
 *
 * Anteckningarna i databasen är skrivna för oss ("… How to Order s. 129,
 * standardslag och data s. 130. knowledge_chunks smc-kat-cp96.pdf") och
 * visades ordagrant på alla språk (granskning 2026-12-22). Här plockas
 * tillverkarens dokument ut; interna filnamn, kontrolldatum, återförsäljare
 * och våra egna kommentarer visas inte. Hittas inget dokument: ingen källrad.
 */
const DOKUMENT =
  /\b(?:Metal Work (?:General Catalogue|katalog)|Camozzi (?:Short Form Catalogue|katalog)|Parker (?:katalog|Electromechanical|Automation|P1P)|Festo:? \d{5,}|Festos? (?:artikel|datablad|typkod|[A-Z]{3,}, modultabell|[A-Z-]+ datablad)|Festo: artikel|SMC |Norgren |Bosch Rexroth )/;

/** Slutar dokumentnamnet här? Det som följer är våra anteckningar. */
const SLUT = /:\s|;\s|, (?:How to|data och|tekniska data|kontrollerat|standardslag|beställningsdata|serieöversikt|avsnitt|typkod|plug|cable|cylinderstorlek)|(?<!\bs)\.\s+(?=[A-ZÅÄÖ])|\s(?:till|och) Norgrens/;

const ORD: [RegExp, en: string, de: string, es: string][] = [
  [/\bFestos typkod\b/g, "Festo type code", "Festo Typencode", "Código de tipo Festo"],
  [/\bFestos datablad\b/g, "Festo data sheet", "Festo Datenblatt", "Hoja de datos Festo"],
  [/\bmodultabell\b/g, "module table", "Modultabelle", "tabla de módulos"],
  [/\bmed magnetbrytare\b/g, "with auto switch", "mit Signalgeber", "con detector magnético"],
  [/\bdatablad\b/g, "data sheet", "Datenblatt", "hoja de datos"],
  [/\bartikel\b/g, "article", "Artikel", "artículo"],
  [/\ballmän katalog\b/g, "general catalogue", "Gesamtkatalog", "catálogo general"],
  [/\bkatalogsidor(?:na)?\b/g, "catalogue pages", "Katalogseiten", "páginas de catálogo"],
  [/\bkatalog\b/g, "catalogue", "Katalog", "catálogo"],
  [/\bbruksanvisning\b/g, "operation manual", "Betriebsanleitung", "manual de instrucciones"],
  [/\blinjäraxlar\b/g, "linear axes", "Linearachsen", "ejes lineales"],
  [/\benkelverkande\b/g, "single-acting", "einfachwirkend", "simple efecto"],
  [/\benligt\b/g, "to", "nach", "según"],
  [/\bsida\b|\bs\.(?= [A-Z]?\d)/g, "p.", "S.", "pág."],
  [/-serien\b/g, " series", "-Baureihe", ", serie"],
  [/ tekniska data\b/g, "", "", ""],
  [/\boch\b/g, "and", "und", "y"],
];

/**
 * Våra engelska katalogord i samma anteckningar. Tillverkarens titel före dem
 * ("SMC ISO Cylinder CP96 Series") är dokumentets namn och står kvar.
 */
const ENGELSKA: [RegExp, sv: string, de: string, es: string][] = [
  [/\b(SMC [A-Z0-9][\w/-]*) catalogue\b/g, "$1-katalog", "$1-Katalog", "catálogo $1"],
  [/\bcatalogue pages\b/g, "katalogsidor", "Katalogseiten", "páginas de catálogo"],
  [/\bcatalogue page\b/g, "katalogsida", "Katalogseite", "página de catálogo"],
  [/\bpages\b/g, "sidor", "Seiten", "páginas"],
];

export function kallnamn(anteckning: string, locale: string): string | null {
  const ren = anteckning
    .replace(/\s*knowledge_chunks\s+\S+/gi, "")
    .replace(/\s*(?:Kunskapsbasen|Knowledge base)\s+\d{4}-\d{2}-\d{2}\.?/gi, "")
    .replace(/\s*\([\w-]+\.pdf\)/gi, "")
    .replace(/,?\s*festo\.com teknisk data/gi, "")
    .replace(/\s*\(?(?:via )?(?:RS Online|återförsäljare)\)?/gi, "")
    .replace(/,?\s*\b20\d{2}-\d{2}-\d{2}\b/g, "")
    // Våra förklaringar inom parentes: "(G112 = G1 1/2, …)", "(för cylinderstorlek 10, 12, 16)".
    .replace(/\s*\((?:för |anslutning |[^()]* = )[^()]*\)/g, "");
  const start = ren.search(DOKUMENT);
  if (start < 0) return null;
  let namn = ren.slice(start).replace(/^(Festo): (?=artikel|\d)/, "$1 ").replace(/^(Festo) (?=\d)/, "$1 artikel ");
  namn = namn.replace(/^(Festo datablad): (?=\d)/, "$1 ").replace(/^(Festo datablad): artikel/, "$1, artikel");
  const slut = namn.search(SLUT);
  if (slut >= 0) namn = namn.slice(0, slut);
  namn = namn.replace(/[\s.,;:-]+$/, "").replace(/,? tekniska data$/, "").replace(/ och ISO 15552$/, "");
  if (namn.endsWith(")") && !namn.includes("(")) namn = namn.slice(0, -1);
  if (namn.length < 6) return null;
  if (locale !== "sv") {
    const i = locale === "de" ? 2 : locale === "es" ? 3 : 1;
    for (const rad of ORD) namn = namn.replace(rad[0], rad[i]);
  }
  if (locale !== "en") {
    const i = locale === "de" ? 2 : locale === "es" ? 3 : 1;
    for (const rad of ENGELSKA) namn = namn.replace(rad[0], rad[i] as string);
  }
  return namn.charAt(0).toUpperCase() + namn.slice(1);
}
