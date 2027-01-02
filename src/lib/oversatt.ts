import { ORDLISTA as ALLA } from "./oversattningar.ts";

/** Engelsk text → [tyska, spanska]. */
export type Ordlista = Record<string, readonly [de: string, es: string]>;

/**
 * Hela listan på servern och i proven. I webbläsaren är den tom tills
 * laddaSprak (i18n.ts) fyllt den åt en tysk eller spansk besökare; svenska och
 * engelska behöver den aldrig. Bygget byter import.meta.env.SSR mot falskt i
 * webbläsarens skript och lämnar då listan utanför (24 kB, 2027-01-01).
 */
const ORDLISTA: Ordlista = (import.meta as { env?: { SSR?: boolean } }).env?.SSR === false ? {} : ALLA;
export const fyllOrdlista = (lista: Ordlista): void => { Object.assign(ORDLISTA, lista); };

/**
 * Text på besökarens språk för det som skrivs ut direkt i koden.
 *
 * Koden hade 450 ställen av typen `locale === "sv" ? "…" : "…"`, så tyska och
 * spanska besökare fick engelska mitt i en tysk eller spansk sida
 * (granskningen 2026-12-22). Nu slås tyska och spanska upp på den engelska
 * texten. Saknas en post visas engelska, och tests/oversatt.test.ts faller.
 *
 * Värden skrivs {0}, {1} … och skickas sist, så att ordföljden kan skilja
 * mellan språken.
 */
export function oversatt(
  locale: string,
  sv: string,
  en: string,
  varden?: readonly unknown[],
  ordlista: Ordlista = ORDLISTA,
): string {
  const mall = locale === "sv" ? sv : locale === "de" ? (ordlista[en]?.[0] ?? en) : locale === "es" ? (ordlista[en]?.[1] ?? en) : en;
  return varden ? mall.replace(/\{(\d+)\}/g, (_, i) => String(varden[Number(i)] ?? "")) : mall;
}

const TALSPRAK: Record<string, string> = { sv: "sv-SE", en: "en-GB", de: "de-DE", es: "es-ES" };
/** Språkkoden för datum och tal. */
export const talsprak = (locale: string): string => TALSPRAK[locale] ?? "en-GB";
