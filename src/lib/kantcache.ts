/**
 * Färdiga sidor sparade i Cloudflares nät (Cache API), 2026-12-22.
 *
 * Varje sidvisning byggdes från grunden: 0,5–2,9 sekunder till första svaret,
 * och hela kostnaden en gång till för nästa besökare. Under kundgranskningens
 * last gav det 503 "error code: 1102". Sidorna är desamma för alla: inloggningen
 * ligger i webbläsarens localStorage och servern läser inga kakor, så det
 * server-renderade är alltid den utloggade sidan.
 *
 * Här finns bara reglerna, utan Cloudflare, så att de går att prova. Själva
 * lagringen ligger i server.ts.
 */

/** Så länge används den sparade sidan utan att något hämtas. */
export const FARSK_S = 5 * 60;
/** Så länge visas den medan en ny byggs i bakgrunden. */
export const SPARAS_S = 60 * 60;

/** Märkning från annonser och utskick. Den ändrar inte vad sidan visar. */
const MARKNING = /^(utm_.+|gclid|gbraid|wbraid|gad_source|gad_campaignid|fbclid|msclkid|srsltid|li_fat_id|ttclid|mc_cid|mc_eid|_gl)$/i;

/** Sidor som är lika för alla. Allt annat byggs vid varje besök. */
const SIDA = /^\/(sv|en|de|es)(\/(products|product\/[^/]+|motsvarighet\/[^/]+|guider|guider\/[^/]+|configure|configurator|configurator\/[^/]+|verktyg\/cylinderkraft|om-oss|terms|privacy|kontakt|machine-builder|advisor|chat|compare|replace|convert|plc|wizard|shopping-list|login|signup))?$/;

const FILTER = new Set(["category", "brand", "borr", "std"]);

/** Cachenyckeln, eller null när svaret inte får sparas. */
export function cacheNyckel(url: URL, bygge: string): string | null {
  const kvar = [...url.searchParams.entries()].filter(([k]) => !MARKNING.test(k));
  if (url.pathname === "/katalog.json") {
    if (kvar.length !== 1 || kvar[0][0] !== "sprak" || !/^(sv|en|de|es)$/.test(kvar[0][1])) return null;
  } else {
    if (!SIDA.test(url.pathname)) return null;
    const produktlista = /^\/[a-z]{2}\/products$/.test(url.pathname);
    if (kvar.some(([k]) => !produktlista || !FILTER.has(k))) return null;
  }
  const sok = new URLSearchParams(kvar.sort(([a], [b]) => a.localeCompare(b))).toString();
  // Bygget ingår: en sida från förra bygget pekar på skript som inte finns kvar.
  return `${url.origin}/__kant/${encodeURIComponent(bygge)}${url.pathname}${sok ? `?${sok}` : ""}`;
}

export function cacheLage(alderS: number): "farsk" | "gammal" | "utgangen" {
  if (!(alderS >= 0) || alderS > SPARAS_S) return "utgangen";
  return alderS <= FARSK_S ? "farsk" : "gammal";
}
