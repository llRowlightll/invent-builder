/**
 * Länkar mellan sidorna, så att en sökmotor hittar varje artikel.
 *
 * Search Console 2026-12-15: 5 sidor indexerade, 3 588 kända men aldrig
 * hämtade. Produktsidorna länkade inte till en enda annan produkt (liknande
 * artiklar hämtades först i webbläsaren), och cylinderkategorin skickade
 * bara 60 av 422 artiklar i sidans HTML. Sidorna fanns bara i sitemapen.
 */

const jamfor = (a: string, b: string) => a.localeCompare(b, "sv", { numeric: true, sensitivity: "base" });

/** Upp till `max` ur en sorterad lista, så nära `egen` som möjligt: hälften före, hälften efter. */
function fonster(sorterad: string[], egen: string, max: number): string[] {
  if (max <= 0) return [];
  const pos = sorterad.filter((s) => jamfor(s, egen) < 0).length;
  const fore = sorterad.slice(0, pos);
  const efter = sorterad.slice(pos);
  let villFore = Math.floor(max / 2);
  let villEfter = max - villFore;
  if (efter.length < villEfter) villFore += villEfter - efter.length;
  if (fore.length < villFore) villEfter += villFore - fore.length;
  return [...fore.slice(Math.max(0, fore.length - villFore)), ...efter.slice(0, villEfter)].slice(0, max);
}

/**
 * Artiklarna som en produktsida länkar till: samma serie först, de närmaste i
 * artikelnummerordning (hälften före, hälften efter), sedan samma fabrikat och
 * kategori. Grannarna gör att kedjan når hela serien även när varje sida bara
 * länkar till ett fåtal.
 *
 * `kandidater` ska redan vara samma fabrikat och kategori.
 */
export function serieGrannar(
  egenSku: string,
  egenFamilj: string | null,
  kandidater: { sku: string; family: string | null }[],
  max = 12,
): string[] {
  const familj = (egenFamilj ?? "").trim().toLowerCase();
  const unika = [...new Map(kandidater.filter((k) => k.sku !== egenSku).map((k) => [k.sku, k])).values()];
  const iSerien = familj ? unika.filter((k) => (k.family ?? "").trim().toLowerCase() === familj) : [];
  const serieSkus = iSerien.map((k) => k.sku).sort(jamfor);
  const valda = fonster(serieSkus, egenSku, max);
  if (valda.length >= max) return valda;
  const tagna = new Set(valda);
  const ovriga = unika.map((k) => k.sku).filter((s) => !tagna.has(s)).sort(jamfor);
  return [...valda, ...fonster(ovriga, egenSku, max - valda.length)];
}

/** Det senaste av flera datum (ISO-strängar), som ÅÅÅÅ-MM-DD; null om inget går att läsa. */
export function senasteDatum(...datum: (string | null | undefined)[]): string | null {
  const giltiga = datum
    .filter((d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d))
    .map((d) => d.slice(0, 10))
    .sort();
  return giltiga.length ? giltiga[giltiga.length - 1] : null;
}

/** En artikel per kategori i tur och ordning, så att startsidan inte visar åtta kopplingar. */
export function blandaKategorier<T extends { category: { slug: string } }>(rader: T[], max: number): T[] {
  const grupper = new Map<string, T[]>();
  for (const r of rader) {
    const g = grupper.get(r.category.slug) ?? [];
    g.push(r);
    grupper.set(r.category.slug, g);
  }
  const ut: T[] = [];
  for (let varv = 0; ut.length < max; varv++) {
    let fick = false;
    for (const g of grupper.values()) {
      if (varv < g.length && ut.length < max) { ut.push(g[varv]); fick = true; }
    }
    if (!fick) break;
  }
  return ut;
}
