/// <reference lib="deno.ns" />
// Körs med: deno test tests/katalogfil.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { lasKatalogfil, skrivKatalogfil, sorteraKatalog } from "../src/lib/katalogfil.ts";
import type { ProductRow } from "../src/lib/types.ts";
import type { PubliktPris } from "../src/lib/priser.ts";

const art = (over: Partial<ProductRow> = {}): ProductRow => ({
  id: "1", sku: "A1", name: "Cylinder", name_en: "Cylinder", description: "sv", description_en: "en", description_de: "de", description_es: "es",
  family: null, brand: { slug: "smc", name: "SMC" }, category: { slug: "cylinder", name: "Cylinder" }, lead_time_days: 7, availability: null,
  weight_kg: null, ip_rating: null, fieldbus: null, voltage: null, image_url: null, length_mm: null, width_mm: null, height_mm: null,
  specs: { bore_mm: { value: "50", unit: "mm" }, standard: { value: "ISO 15552", unit: null } }, ...over,
});
const pris = (sku: string, dagspris: boolean): PubliktPris => ({ sku, pris: 100, fran: false, prisdatum: "2026-12-04", dagspris, kontrollerad: "2026-12-22", forpackning: 1 });

Deno.test("filen läses tillbaka till samma artiklar, med sidans språk", () => {
  const { artiklar, priser } = lasKatalogfil(JSON.parse(skrivKatalogfil([art()], { A1: pris("A1", true) }, "sv")));
  assertEquals(artiklar, [art({ description_de: null, description_es: null })]);
  assertEquals(priser.A1, pris("A1", true));
  const de = lasKatalogfil(JSON.parse(skrivKatalogfil([art()], {}, "de"))).artiklar[0];
  assertEquals([de.description, de.description_en, de.description_de, de.description_es], ["sv", "en", "de", null]);
});

Deno.test("filen är klart mindre än raderna den ersätter", () => {
  const alla = Array.from({ length: 200 }, (_, i) => art({ id: String(i), sku: `A${i}` }));
  assert(skrivKatalogfil(alla, {}, "sv").length < JSON.stringify(alla).length * 0.7);
});

Deno.test("en trasig fil kastar, så att den gamla vägen används", () => {
  let kastade = false;
  try { lasKatalogfil({ fel: true }); } catch { kastade = true; }
  assert(kastade);
  kastade = false;
  try { lasKatalogfil({ v: 1, artiklar: [], priser: {} }); } catch { kastade = true; }
  assert(kastade, "en tom katalog är ett fel");
});

Deno.test("sorteringen: dagspris först, sedan övriga med pris, sedan resten, efter artikelnummer", () => {
  const k = ["U1", "P1", "D1", "U2", "D2"].map((sku) => art({ id: sku, sku }));
  const ut = sorteraKatalog(k, { P1: pris("P1", false), D1: pris("D1", true), D2: pris("D2", true) });
  assertEquals(ut.map((p) => p.sku), ["D1", "D2", "P1", "U1", "U2"]);
  assertEquals(k[0].sku, "U1"); // originalet orört
  const c = ["CP96SDB40-50C", "CP96SDB32-100C", "CP96SDB32-50C"].map((sku) => art({ id: sku, sku }));
  assertEquals(sorteraKatalog(c, {}).map((p) => p.sku), ["CP96SDB32-50C", "CP96SDB32-100C", "CP96SDB40-50C"]);
});
