import { assertEquals } from "jsr:@std/assert@1";
import { kallnamn } from "../src/lib/kallnoter.ts";

// Svepet 2026-12-23: "SMC CP96 catalogue (catalogue pages 126–160)" stod på
// engelska på alla språk. Tillverkarens titel står kvar, våra ord översätts.
const NOT = "SMC ISO Cylinder CP96 Series (ISO 15552), SMC CP96 catalogue (catalogue pages 126–160)";

Deno.test("källans katalogord står på besökarens språk, titeln är tillverkarens", () => {
  assertEquals(kallnamn(NOT, "en"), NOT);
  assertEquals(kallnamn(NOT, "sv"), "SMC ISO Cylinder CP96 Series (ISO 15552), SMC CP96-katalog (katalogsidor 126–160)");
  assertEquals(kallnamn(NOT, "de"), "SMC ISO Cylinder CP96 Series (ISO 15552), SMC CP96-Katalog (Katalogseiten 126–160)");
  assertEquals(kallnamn(NOT, "es"), "SMC ISO Cylinder CP96 Series (ISO 15552), catálogo SMC CP96 (páginas de catálogo 126–160)");
  assertEquals(kallnamn("SMC Pin Cylinder CJP Series, SMC CJP catalogue (10 pages)", "de"), "SMC Pin Cylinder CJP Series, SMC CJP-Katalog (10 Seiten)");
});
