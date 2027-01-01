/// <reference lib="deno.ns" />
// Körs med: deno test tests/seriemeta.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { serieMeta } from "../src/lib/seriemeta.ts";

const CP96 = { marke: "SMC", serie: "CP96", substantiv: "pneumatikcylinder", standard: "ISO 15552", borrMin: 32, borrMax: 100, slagMin: 25, slagMax: 800, antalPris: 74, fran: 1015, arCylinder: true };

Deno.test("fabrikat, serie och innehåll i titeln, som ryms i sökresultatet", () => {
  const m = serieMeta(CP96, "sv");
  assertEquals(m.rubrik, "SMC CP96 – pneumatikcylinder ISO 15552");
  assert(m.titel.startsWith("SMC CP96 – pneumatikcylinder ISO 15552"));
  assert(m.titel.length <= 70, m.titel);
  assert(m.beskrivning.startsWith("SMC CP96 – pneumatikcylinder ISO 15552, Ø32–100, slag 25–800 mm. 74 artiklar med pris, från"), m.beskrivning);
  assert(m.beskrivning.length <= 160);
  assert(m.beskrivning.endsWith("bygg beställningskoden."), m.beskrivning);
});

Deno.test("utan pris lovas inget pris", () => {
  for (const l of ["sv", "en", "de", "es"]) {
    const m = serieMeta({ ...CP96, marke: "Festo", serie: "DSBC", antalPris: 0, fran: null }, l);
    assert(!/\bpris\b|\bprice\b|Preis|precio/.test(m.titel + m.beskrivning), m.beskrivning);
  }
});

Deno.test("fabrikatet upprepas inte, och en serie utan fabrikat fungerar", () => {
  assertEquals(serieMeta({ ...CP96, marke: "Norgren", serie: "Norgren NR", standard: null }, "en").rubrik, "Norgren NR – pneumatikcylinder");
  assertEquals(serieMeta({ ...CP96, marke: null, serie: "Serie E", standard: null }, "sv").rubrik, "Serie E – pneumatikcylinder");
});
