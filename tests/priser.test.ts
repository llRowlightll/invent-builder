/// <reference lib="deno.ns" />
// Körs med: deno test tests/priser.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { formatBelopp, inklMoms, prisErbjudande, tolkaPrisrad, type PubliktPris } from "../src/lib/priser.ts";

Deno.test("en rad ur publika_priser tolkas; numeric kommer som text", () => {
  const p = tolkaPrisrad({ sku: "DSBC-50-200-PPVA-N3", pris_exkl_moms: "1558", fran: false, prisdatum: "2026-11-20" });
  assertEquals(p, { sku: "DSBC-50-200-PPVA-N3", pris: 1558, fran: false, prisdatum: "2026-11-20", dagspris: false, kontrollerad: null });
});

Deno.test("trasiga rader ger inget pris", () => {
  assertEquals(tolkaPrisrad(null), null);
  assertEquals(tolkaPrisrad({ sku: "X1", pris_exkl_moms: null }), null);
  assertEquals(tolkaPrisrad({ sku: "X1", pris_exkl_moms: "0" }), null);
  assertEquals(tolkaPrisrad({ sku: "", pris_exkl_moms: "100" }), null);
  assertEquals(tolkaPrisrad({ sku: "X1", pris_exkl_moms: "100", prisdatum: "igår" })?.prisdatum, null);
});

Deno.test("belopp per språk", () => {
  // sv-SE grupperar med hårt mellanslag
  assertEquals(formatBelopp(1558, "sv").replace(/\s/g, " "), "1 558 kr");
  assertEquals(formatBelopp(1558, "en"), "SEK 1,558");
  assertEquals(formatBelopp(1558, "de"), "1.558 SEK");
  assert(formatBelopp(12500, "es").endsWith(" SEK"));
});

const DAG: PubliktPris = { sku: "X1", pris: 1119, fran: false, prisdatum: "2026-12-04", dagspris: true, kontrollerad: "2026-12-22" };

Deno.test("dagspriset följer med raden: kontrollerat datum och om det gäller", () => {
  const p = tolkaPrisrad({ sku: "X1", pris_exkl_moms: "1119", fran: false, prisdatum: "2026-12-04", kontrollerad: "2026-12-22T15:04:11.5+00:00", dagspris: true });
  assertEquals(p?.dagspris, true);
  assertEquals(p?.kontrollerad, "2026-12-22");
  // En äldre databas utan kolumnerna: inget dagspris.
  assertEquals(tolkaPrisrad({ sku: "X1", pris_exkl_moms: "1119" })?.dagspris, false);
  assertEquals(tolkaPrisrad({ sku: "X1", pris_exkl_moms: "1119", dagspris: "true" })?.dagspris, false);
});

Deno.test("pris inklusive 25 % moms, i hela kronor", () => {
  assertEquals(inklMoms(1119), 1399); // 1 398,75
  assertEquals(inklMoms(680), 850);
  assertEquals(inklMoms(158), 198); // 197,5 avrundas uppåt
});

Deno.test("Offer: priset inklusive moms, som Google kräver för Sverige", () => {
  const url = "https://maskinval.se/sv/product/X1";
  const o = prisErbjudande(DAG, url);
  assertEquals(o?.price, 1399);
  assertEquals(o?.priceCurrency, "SEK");
  assertEquals((o?.priceSpecification as Record<string, unknown>).valueAddedTaxIncluded, true);
  assertEquals((o?.priceSpecification as Record<string, unknown>).price, 1399);
});

Deno.test("Offer bara med dagspris, och aldrig för en serie med från-pris", () => {
  const url = "https://maskinval.se/sv/product/X1";
  assertEquals(prisErbjudande({ ...DAG, dagspris: false }, url), null);
  assertEquals(prisErbjudande({ ...DAG, fran: true }, url), null);
  assertEquals(prisErbjudande(null, url), null);
});

Deno.test("Offer: i lager inom tio dagar, annars restorder; frakten inklusive moms", () => {
  const url = "https://maskinval.se/sv/product/X1";
  const lager = prisErbjudande(DAG, url, { dagar: 7, frakt: 680 });
  assertEquals(lager?.availability, "https://schema.org/InStock");
  const frakt = lager?.shippingDetails as Record<string, Record<string, unknown>>;
  assertEquals(frakt.shippingRate.value, 850);
  assertEquals(frakt.shippingRate.currency, "SEK");
  assertEquals(frakt.shippingDestination.addressCountry, "SE");
  assertEquals(prisErbjudande(DAG, url, { dagar: 45, frakt: 680 })?.availability, "https://schema.org/BackOrder");
  // Okänd ledtid och ingen standardfrakt: inget påstående om någondera.
  const okand = prisErbjudande(DAG, url, { dagar: null, frakt: null });
  assert(okand && !("availability" in okand) && !("shippingDetails" in okand));
});
