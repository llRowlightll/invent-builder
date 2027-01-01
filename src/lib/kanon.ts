/**
 * En adress per sida: reglerna för permanenta omdirigeringar (server.ts).
 *
 * Search Console 2027-01-01: Google hämtade /sv/, /en/ och /de/ (med snedstreck)
 * och den bokstavliga rutten /$locale, som den läst ur skriptens text. Alla
 * svarade med en TILLFÄLLIG omdirigering, så de hämtades igen och igen. En
 * permanent omdirigering säger att adressen inte behöver besökas mer.
 *
 * Här finns bara reglerna, utan Cloudflare, så att de går att prova.
 */
const SPRAK = /^\/(sv|en|de|es)(?=\/|$)/i;

/** Den rätta sökvägen, eller null när adressen redan är rätt. */
export function kanoniskSokvag(sokvag: string): string | null {
  let p = sokvag;
  if (p === "/") return "/sv";

  // /$locale/... ur skriptens rutter. Ingen sida; svenska är standardspråket.
  p = p.replace(/^\/(?:\$|%24)locale(?=\/|$)/i, "/sv");
  // En hel sådan rutt (/$locale/product/$sku) finns inte heller.
  if (/^\/sv\/.*(?:\$|%24)[a-z]/i.test(p)) p = "/sv";

  // /SV, /En -> gemener.
  p = p.replace(SPRAK, (m) => m.toLowerCase());

  // Artikelnummer med snedstreck (43 st, t.ex. RA/8032/M/100) gav 404 när de
  // länkades okodade: /sv/product/MC-FRL-1/4 i stället för MC-FRL-1%2F4.
  const okodad = p.match(/^\/(sv|en|de|es)\/(product|motsvarighet)\/(.+\/.+)$/);
  if (okodad) {
    try {
      const kod = decodeURIComponent(okodad[3]).replace(/\/+$/, "");
      p = `/${okodad[1]}/${okodad[2]}/${encodeURIComponent(kod)}`;
    } catch {
      // Trasig %-kodning: låt sidan svara som vanligt (404).
    }
  }

  // Avslutande snedstreck.
  if (p.length > 1) p = p.replace(/\/+$/, "") || "/sv";
  return p === sokvag ? null : p;
}
