/**
 * Hämtar ALLA rader, i sidor. API:t lämnar ut högst 1 000 rader per anrop.
 *
 * Hittat 2026-10-02: specarna hämtades med .limit(5000) utan sortering, men
 * tabellen har drygt 7 000 rader. Tusentals specrader föll bort på måfå, och
 * de produkter det drabbade såg ut att sakna data: jämförelsen visade "—" för
 * tre av fyra ISO 15552-cylindrar som har 6–12 specrader var i databasen, och
 * chattens slagfilter släppte igenom en cylinder med 10 mm slag mot ett krav
 * på 50 mm, eftersom slaget var "okänt". Sorteringen på id gör sidorna
 * stabila: ingen rad hoppas över och ingen kommer två gånger.
 *
 * Samma tak 2026-12-15: med 1 144 aktiva artiklar såg sökningen på
 * artikelnummer (.limit(2000)) och startsidans prislista bara 1 000.
 */
const SIDA = 1000;
export async function hamtaAlla<T>(
  fraga: (fran: number, till: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const alla: T[] = [];
  for (let fran = 0; ; fran += SIDA) {
    const { data, error } = await fraga(fran, fran + SIDA - 1);
    if (error) throw error;
    alla.push(...(data ?? []));
    if (!data || data.length < SIDA) return alla;
  }
}
