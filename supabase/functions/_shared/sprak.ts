/**
 * Kundens språk i mejlen.
 *
 * Språket sparas på raden (rfqs.locale, claims.locale) när kunden skickar in
 * den, eftersom de flesta mejlen utlöses långt senare av databasen eller av
 * ägaren i admin, och de vet inte vilket språk kunden läste sajten på.
 */
export const SPRAK = ["sv", "en", "de", "es"] as const;
export type Sprak = typeof SPRAK[number];

const TALSPRAK: Record<Sprak, string> = { sv: "sv-SE", en: "en-GB", de: "de-DE", es: "es-ES" };

/** Första giltiga språket; svenska när inget är känt (ordrar som ägaren lagt själv). */
export function valjSprak(...kandidater: unknown[]): Sprak {
  return kandidater.find((k): k is Sprak => (SPRAK as readonly unknown[]).includes(k)) ?? "sv";
}

/** "fredag 20 november", på kundens språk. Mitt på dagen UTC, så att datumet inte byter dygn. */
export function datumText(d: string | null | undefined, sprak: Sprak): string {
  if (!d) return "";
  const dt = new Date(`${d.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString(TALSPRAK[sprak], { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Stockholm" });
}

export function pengar(n: number, valuta: string | null | undefined, sprak: Sprak): string {
  const decimaler = Number.isInteger(n) ? 0 : 2;
  const tal = { minimumFractionDigits: decimaler, maximumFractionDigits: decimaler };
  try {
    return n.toLocaleString(TALSPRAK[sprak], { style: "currency", currency: valuta || "SEK", ...tal });
  } catch {
    return `${n.toLocaleString(TALSPRAK[sprak], tal)} ${valuta}`;
  }
}

/** Så hälsar man på respektive språk: förnamn på svenska och engelska, hela namnet på tyska och spanska. */
export function halsning(namn: string, sprak: Sprak): string {
  const hela = namn.trim();
  const visat = sprak === "sv" || sprak === "en" ? hela.split(/\s+/)[0] : hela;
  const ord = { sv: "Hej", en: "Hello", de: "Guten Tag", es: "Hola" }[sprak];
  return visat ? `${ord} ${visat},` : `${ord},`;
}
