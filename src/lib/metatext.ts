/**
 * Titlar och beskrivningar som ryms i sökresultatet.
 *
 * Bing Webmaster Tools 2026-12-15: "Title too long" på produktsidorna (92–106
 * tecken: namnet, artikelnumret en gång till och "köp & spec | Maskinval") och
 * "Meta Description too long" på start- och kategorisidorna (208–290 tecken).
 * Sökresultaten visar ungefär 60–70 tecken titel och 160 tecken beskrivning;
 * resten klipps där sökmotorn vill, ofta mitt i ett ord.
 */

export const TITEL_MAX = 70;
export const BESKRIVNING_MAX = 160;

/**
 * Kortar en text till högst `max` tecken. Hellre vid slutet av en mening (om
 * den meningen är minst halva längden), annars vid ett helt ord, med "…".
 */
export function kortaText(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  let mening = -1;
  for (const m of t.matchAll(/[.!?](?=\s)/g)) {
    if (m.index! + 1 <= max) mening = m.index! + 1;
  }
  if (mening >= max * 0.5) return t.slice(0, mening);
  let del = t.slice(0, max - 1);
  // Bryt vid ett helt ord: nästa tecken är ett mellanslag, annars bort med det halva ordet.
  if (!/\s/.test(t[max - 1])) del = del.replace(/\s+\S*$/, "");
  return del.replace(/[\s,;:—–-]+$/, "") + "…";
}

/** Artikelnumret utan fabrikatsprefix ("SMC-RB1006" → "RB1006"). */
function karna(sku: string): string {
  const k = sku.replace(/^[A-Za-z]+-(?=.*\d)/, "");
  return k.length >= 4 ? k : sku;
}

/**
 * Produktsidans titel: namnet först, artikelnumret om namnet inte redan har
 * det. Blir den för lång faller först tillägget ("köp & spec"), sedan
 * sajtnamnet. Namnet och artikelnumret står alltid kvar.
 */
export function produktTitel(namn: string, sku: string, tillagg: string, max = TITEL_MAX): string {
  const norm = (s: string) => s.toUpperCase().replace(/\s+/g, "");
  const skuDel = norm(namn).includes(norm(karna(sku))) ? "" : ` (${sku})`;
  for (const t of [`${namn}${skuDel} — ${tillagg} | Maskinval`, `${namn}${skuDel} | Maskinval`]) {
    if (t.length <= max) return t;
  }
  // Namnet kortas aldrig: slutet (slaglängd, storlek) skiljer syskonen åt, och
  // en för lång titel klipps bara i visningen, inte i sökningen.
  return `${namn}${skuDel}`;
}
