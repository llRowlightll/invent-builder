/// <reference lib="deno.ns" />
// Körs med: deno test tests/prissatta.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { prissattaAv } from "../src/lib/prissatta-urval.ts";

const art = (sku: string, kat: string) => ({ sku, category: { slug: kat } });
const pris = (sku: string, fran = false) => ({ sku, pris: 100, fran, prisdatum: "2026-12-04" });

Deno.test("prissattaAv: alla artiklar med pris, även efter de första 1 000", () => {
  // 2026-12-15: skulistan hämtades med .limit(5000), men API:t lämnar ut högst
  // 1 000 rader. Med 1 144 aktiva artiklar räknade startsidan 232 med pris i
  // stället för 376.
  const katalog = Array.from({ length: 1200 }, (_, i) => art(`A${i}`, "cylinder"));
  const priser = Object.fromEntries(katalog.filter((_, i) => i % 3 === 0).map((a) => [a.sku, pris(a.sku)]));
  assertEquals(prissattaAv(katalog, priser).length, 400);
});

Deno.test("prissattaAv: från-priser räknas inte", () => {
  const katalog = [art("K1", "fitting"), art("SERIE", "fitting")];
  const priser = { K1: pris("K1"), SERIE: pris("SERIE", true) };
  assertEquals(prissattaAv(katalog, priser).map((p) => p.sku), ["K1"]);
});

Deno.test("prissattaAv: sorterat på kategori, sedan artikelnummer i talordning", () => {
  const katalog = [art("T-10", "tubing"), art("C-100", "cylinder"), art("C-20", "cylinder")];
  const priser = Object.fromEntries(katalog.map((a) => [a.sku, pris(a.sku)]));
  assertEquals(prissattaAv(katalog, priser).map((p) => p.sku), ["C-20", "C-100", "T-10"]);
});

Deno.test("prissattaAv: priset följer med artikeln", () => {
  const r = prissattaAv([art("K1", "fitting")], { K1: pris("K1") });
  assertEquals(r[0].pris.pris, 100);
});
