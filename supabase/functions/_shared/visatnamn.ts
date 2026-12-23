/**
 * Produktnamnet som kunden ser det på sajten. namn/ är en kopia av sajtens
 * översättare; tests/mejlnamn.test.ts håller den lika med originalet.
 */
import { produktnamn } from "./namn/produktnamn.ts";
import type { Sprak } from "./sprak.ts";

export interface Produktnamn { name: string; name_en: string | null }

/** Radens namn, översatt när det är katalogens. Ett eget namn på raden lämnas som det är. */
export function visatNamn(radnamn: string | null | undefined, produkt: Produktnamn | null | undefined, sprak: Sprak): string {
  if (produkt && (!radnamn || radnamn === produkt.name)) return produktnamn(produkt, sprak);
  return radnamn ?? "";
}
