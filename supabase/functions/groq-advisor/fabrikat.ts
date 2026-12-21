/**
 * Ett fabrikat för hela maskinen.
 *
 * Kunden kan välja "bara SMC", "bara Festo" osv. i maskinbyggarens första steg.
 * Låset gäller då varje artikel motorn föreslår -- aktuatorn i alternativen och
 * varje rad i stycklistan -- eftersom det tillämpas där produkterna hämtas, inte
 * där de rangordnas. Saknas en del i det fabrikatets sortiment hos oss blir
 * raden en specificeringsrad i stället för ett annat märke. Ett önskemål i
 * texten ("vi vill använda SMC") är bara en preferens och läses som förut
 * (signals.ts detectRequestedBrands); låset är kundens uttryckliga val.
 *
 * Används både av edge-funktionen och av sidan (en lista, ett ställe).
 */

export const FABRIKAT = [
  { slug: "aventics", namn: "AVENTICS" },
  { slug: "bosch-rexroth", namn: "Bosch Rexroth" },
  { slug: "camozzi", namn: "Camozzi" },
  { slug: "festo", namn: "Festo" },
  { slug: "metal-work", namn: "Metal Work" },
  { slug: "norgren", namn: "Norgren" },
  { slug: "parker", namn: "Parker" },
  { slug: "smc", namn: "SMC" },
] as const;

/** Fabrikatets slug ur en slug eller ett namn i valfritt skiftläge ("Metal Work" -> "metal-work"). */
export function fabrikatsSlug(v: unknown): string {
  return String(v ?? "").trim().toLowerCase().replace(/\s+/g, "-");
}

/** Det låsta fabrikatets slug, eller null när inget (känt) fabrikat valts. */
export function tolkaFabrikat(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const slug = fabrikatsSlug(v);
  return FABRIKAT.some((f) => f.slug === slug) ? slug : null;
}

/** Fabrikatets visningsnamn ("smc" -> "SMC"). */
export function fabrikatsnamnAv(slug: string): string {
  return FABRIKAT.find((f) => f.slug === slug)?.namn ?? slug;
}

/**
 * Bara artiklar av det låsta fabrikatet. Utan lås orörd lista. En artikel utan
 * känt fabrikat tas bort under lås: den kan inte garanteras vara rätt märke.
 */
export function endastFabrikat<T extends { brand?: string | null }>(produkter: T[], fabrikat: string | null): T[] {
  if (!fabrikat) return produkter;
  return produkter.filter((p) => fabrikatsSlug(p.brand) === fabrikat);
}
