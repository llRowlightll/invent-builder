/**
 * Sajtkartan, uppdelad på språk och sidtyp (bara uppbyggnaden; rutterna
 * sitemap.xml och sitemaps/<del>.xml hämtar raderna).
 *
 * 2027-01-01 låg alla 6 408 adresser i en fil, och Search Console kunde bara
 * säga "3 indexerade". Med en karta per del visar Google hur många sidor som
 * indexeras av seriesidorna, av artiklarna med pris och så vidare, så att det
 * syns vad som fungerar. Inget är borttaget: Bing och de andra läser kartan som
 * hela förteckningen.
 */
export const SPRAK = ["sv", "en", "de", "es"] as const;
export type Sprak = (typeof SPRAK)[number];

/** I den ordning de står i indexet: det viktigaste först. */
export const DELAR = ["serier", "sidor", "artiklar-med-pris", "artiklar", "motsvarigheter"] as const;
export type Del = (typeof DELAR)[number];

export interface Artikelrad { sku: string; andrad: string | null; harPris: boolean; familj: string | null; kategori: string | null; fabrikat: string | null }
export interface Underlag {
  artiklar: Artikelrad[];
  /** Konfiguratorns familjer = seriesidorna. */
  serier: string[];
  kategorier: string[];
  motsvarigheter: string[];
  guider: string[];
}
interface Adress { sokvag: string; andrad: string | null }

const BAS = "https://maskinval.se";
/** Så många artiklar krävs för att ett fabrikat i en kategori ska få en egen rad. */
const MINST = 3;
// /compare är noindex (jämförelser är oändliga kombinationer, 2026-11-17).
const FASTA = ["", "/products", "/configure", "/guider", "/verktyg/cylinderkraft", "/machine-builder", "/chat", "/advisor", "/replace"];

function senast(rader: Artikelrad[]): string | null {
  return rader.reduce<string | null>((a, r) => (r.andrad && (!a || r.andrad > a) ? r.andrad : a), null);
}

function grupperade(rader: Artikelrad[], nyckel: (r: Artikelrad) => string | null): Map<string, Artikelrad[]> {
  const m = new Map<string, Artikelrad[]>();
  for (const r of rader) {
    const k = nyckel(r);
    if (k) m.set(k, [...(m.get(k) ?? []), r]);
  }
  return m;
}

export function adresser(del: Del, u: Underlag): Adress[] {
  const sku = (r: Artikelrad): Adress => ({ sokvag: `/product/${encodeURIComponent(r.sku)}`, andrad: r.andrad });
  switch (del) {
    case "artiklar-med-pris": return u.artiklar.filter((r) => r.harPris).map(sku);
    case "artiklar": return u.artiklar.filter((r) => !r.harPris).map(sku);
    case "motsvarigheter": {
      const datum = new Map(u.artiklar.map((r) => [r.sku, r.andrad]));
      return u.motsvarigheter.map((s) => ({ sokvag: `/motsvarighet/${encodeURIComponent(s)}`, andrad: datum.get(s) ?? null }));
    }
    case "serier": {
      const perFamilj = grupperade(u.artiklar, (r) => r.familj?.toLowerCase().trim() || null);
      return u.serier.map((slug) => ({ sokvag: `/configurator/${encodeURIComponent(slug)}`, andrad: senast(perFamilj.get(slug) ?? []) }));
    }
    case "sidor": {
      const perKategori = grupperade(u.artiklar, (r) => r.kategori);
      const perFabrikat = grupperade(u.artiklar, (r) => r.fabrikat);
      const par = grupperade(u.artiklar, (r) => (r.kategori && r.fabrikat ? `category=${r.kategori}&brand=${r.fabrikat}` : null));
      return [
        ...FASTA.map((sokvag) => ({ sokvag, andrad: null })),
        ...u.kategorier.filter((k) => perKategori.has(k)).map((k) => ({ sokvag: `/products?category=${k}`, andrad: senast(perKategori.get(k)!) })),
        ...[...perFabrikat].map(([f, r]) => ({ sokvag: `/products?brand=${f}`, andrad: senast(r) })),
        ...[...par].filter(([, r]) => r.length >= MINST).map(([k, r]) => ({ sokvag: `/products?${k}`, andrad: senast(r) })),
        ...u.guider.map((g) => ({ sokvag: `/guider/${g}`, andrad: null })),
      ];
    }
  }
}

const esc = (s: string) => s.replace(/&/g, "&amp;");

export function delkarta(sprak: Sprak, del: Del, u: Underlag): string {
  const rader = adresser(del, u).map(({ sokvag, andrad }) => [
    "<url>",
    `<loc>${esc(`${BAS}/${sprak}${sokvag}`)}</loc>`,
    ...(andrad ? [`<lastmod>${andrad}</lastmod>`] : []),
    ...SPRAK.map((l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${esc(`${BAS}/${l}${sokvag}`)}"/>`),
    `<xhtml:link rel="alternate" hreflang="x-default" href="${esc(`${BAS}/sv${sokvag}`)}"/>`,
    "</url>",
  ].join("\n"));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rader.join("\n")}
</urlset>`;
}

export function kartindex(u: Underlag): string {
  const delar = SPRAK.flatMap((sprak) => DELAR.map((del) => ({ sprak, del, rader: adresser(del, u) }))).filter((d) => d.rader.length > 0);
  const poster = delar.map(({ sprak, del, rader }) => {
    const andrad = rader.reduce<string | null>((a, r) => (r.andrad && (!a || r.andrad > a) ? r.andrad : a), null);
    return `<sitemap>\n<loc>${BAS}/sitemaps/${sprak}-${del}.xml</loc>${andrad ? `\n<lastmod>${andrad}</lastmod>` : ""}\n</sitemap>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${poster.join("\n")}
</sitemapindex>`;
}

/** "sv-artiklar-med-pris.xml" → { sprak: "sv", del: "artiklar-med-pris" }. */
export function lasDel(namn: string): { sprak: Sprak; del: Del } | null {
  const m = namn.match(/^(sv|en|de|es)-([a-z-]+)\.xml$/);
  return m && (DELAR as readonly string[]).includes(m[2]) ? { sprak: m[1] as Sprak, del: m[2] as Del } : null;
}
