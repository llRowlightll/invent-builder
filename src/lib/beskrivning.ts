// Egen fil: sidornas head() använder den, och då hamnar hela modulen i filen
// som varje besökare laddar. Specordlistorna i spec-format ska inte följa med.
/**
 * Beskrivningen på sidans språk. description är svensk; där en engelsk
 * originaltext fanns sparas den i description_en (2026-10-06) och visas på
 * de andra språken.
 */
export function beskrivning(
  p: { description: string | null; description_en?: string | null; description_de?: string | null; description_es?: string | null },
  locale: string,
): string | null {
  // Tyska och spanska sedan 2026-11-17; saknas de visas engelskan som förut.
  if (locale === "de" && p.description_de) return p.description_de;
  if (locale === "es" && p.description_es) return p.description_es;
  return locale !== "sv" && p.description_en ? p.description_en : p.description;
}
