/**
 * Produktfilen till Google Merchant Center (RSS 2.0 med g:-fälten).
 *
 * Ägaren 2026-12-22: Merchant Center ska läsa en länk med våra produkter. En
 * felaktig post kan stänga hela kontot ("vilseledande uppgifter"), så filen tar
 * bara med det som håller mot Googles regler:
 *   - dagspris (kontrollerat inom 72 timmar): priset i filen är det kunden
 *     betalar, inklusive moms, och samma som produktsidan visar;
 *   - en artikel, inte en serie med från-pris;
 *   - ett riktigt foto. Ritningarna är SVG per kategori -- Google tar inte SVG
 *     och avvisar samma bild på olika produkter.
 * Frakten är standardfrakten per order, inklusive moms.
 *
 * Bara uppbyggnaden finns här, så att proven klarar sig utan Supabase; rutten
 * google-produkter.xml hämtar raderna.
 */
import { forpackningsText, I_LAGER_DAGAR, inklMoms, type PubliktPris } from "./priser.ts";

export interface FilRad {
  sku: string;
  namn: string;
  beskrivning: string | null;
  /** Absolut adress till ett foto, eller null. */
  bild: string | null;
  fabrikat: string;
  leveransdagar: number | null;
  pris: PubliktPris;
}

export interface FilVal {
  /** "https://maskinval.se" */
  bas: string;
  /** Standardfrakt exkl. moms. */
  frakt: number;
  /** ÅÅÅÅ-MM-DD, för restorderdatum. */
  idag: string;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function kr(n: number): string {
  return `${n.toFixed(2)} SEK`;
}

function plusDagar(datum: string, dagar: number): string {
  const d = new Date(`${datum}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dagar);
  return d.toISOString().slice(0, 10);
}

/** Tillverkarens artikelnummer: SKU:n utan vårt fabrikatsprefix ("SMC-KQ2H06-00A" → "KQ2H06-00A"). */
function mpn(sku: string, fabrikat: string): string {
  const prefix = `${fabrikat.toUpperCase()}-`;
  return sku.toUpperCase().startsWith(prefix) ? sku.slice(prefix.length) : sku;
}

export function kommerMed(r: FilRad): boolean {
  return r.pris.dagspris && !r.pris.fran && !!r.bild && /^https:\/\//.test(r.bild);
}

function post(r: FilRad, o: FilVal): string {
  // Priset gäller förpackningen, så titeln måste säga det.
  const forp = forpackningsText(r.pris.forpackning, "sv");
  const namn = r.namn.trim().slice(0, 150 - (forp ? forp.length + 2 : 0)) + (forp ? `, ${forp}` : "");
  const text = (r.beskrivning ?? "").replace(/\s+/g, " ").trim() || namn;
  const dagar = r.leveransdagar;
  const iLager = dagar != null && dagar <= I_LAGER_DAGAR;
  const falt = [
    ["g:id", r.sku],
    ["g:title", namn],
    ["g:description", text.slice(0, 5000)],
    ["g:link", `${o.bas}/sv/product/${encodeURIComponent(r.sku)}`],
    ["g:image_link", r.bild ?? ""],
    ["g:availability", iLager ? "in_stock" : "backorder"],
    ...(iLager || dagar == null ? [] : [["g:availability_date", `${plusDagar(o.idag, dagar)}T00:00+0100`]]),
    ["g:price", kr(inklMoms(r.pris.pris))],
    ["g:brand", r.fabrikat],
    ["g:mpn", mpn(r.sku, r.fabrikat)],
    ["g:condition", "new"],
  ];
  const frakt = `<g:shipping><g:country>SE</g:country><g:service>Standard</g:service><g:price>${kr(inklMoms(o.frakt))}</g:price></g:shipping>`;
  return `<item>${falt.map(([k, v]) => `<${k}>${esc(v)}</${k}>`).join("")}${frakt}</item>`;
}

export function produktfilXml(rader: FilRad[], o: FilVal): string {
  const poster = rader.filter(kommerMed).map((r) => post(r, o));
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    "<channel>",
    "<title>Maskinval</title>",
    `<link>${esc(o.bas)}</link>`,
    "<description>Pneumatik och automation med dagspris</description>",
    ...poster,
    "</channel>",
    "</rss>",
  ].join("\n");
}
