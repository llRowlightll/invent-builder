/**
 * Artiklarna med ett publikt pris, ur hela katalogen (se prissatta.ts).
 * Ren funktion, så att den går att testa utan databas.
 *
 * Ett från-pris (en serie) räknas inte: det är inget pris för en artikel.
 */
type MedPris = { sku: string; fran: boolean };

export function prissattaAv<A extends { sku: string; category: { slug: string } }, P extends MedPris>(
  katalog: A[],
  priser: Record<string, P>,
): (A & { pris: P })[] {
  return katalog
    .filter((a) => priser[a.sku] && !priser[a.sku].fran)
    .map((a) => ({ ...a, pris: priser[a.sku] }))
    .sort((a, b) =>
      a.category.slug.localeCompare(b.category.slug) ||
      a.sku.localeCompare(b.sku, "sv", { numeric: true })
    );
}
