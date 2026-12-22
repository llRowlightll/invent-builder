/// <reference lib="deno.ns" />
// Körs med: deno test tests/korgpris.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { momsSumma, summeraKorg, tolkaFrakt } from "../src/lib/korgpris.ts";
import type { PubliktPris } from "../src/lib/priser.ts";

const pris = (sku: string, kr: number, fran = false): PubliktPris => ({ sku, pris: kr, fran, prisdatum: "2026-12-04", dagspris: true, kontrollerad: "2026-12-22", forpackning: 1 });

const PRISER: Record<string, PubliktPris> = {
  "SMC-KQ2H04-M5A": pris("SMC-KQ2H04-M5A", 158),
  "SMC-CP96SDB50-100C": pris("SMC-CP96SDB50-100C", 1472),
  "FESTO-DSNU": pris("FESTO-DSNU", 410, true),
};

Deno.test("radpris = styckpris × antal, och varorna summeras", () => {
  const s = summeraKorg([
    { sku: "SMC-KQ2H04-M5A", qty: 4 },
    { sku: "SMC-CP96SDB50-100C", qty: 2 },
  ], PRISER);
  assertEquals(s.rader.map((r) => r.radpris), [632, 2944]);
  assertEquals(s.varor, 3576);
  assertEquals(s.allaHarPris, true);
  assertEquals(s.utanPris, 0);
});

Deno.test("en rad utan pris: varorna gäller bara de prissatta, och alla har inte pris", () => {
  const s = summeraKorg([
    { sku: "SMC-KQ2H04-M5A", qty: 1 },
    { sku: "PARKER-P1D-32", qty: 1 },
  ], PRISER);
  assertEquals(s.rader.map((r) => r.styck), [158, null]);
  assertEquals(s.varor, 158);
  assertEquals(s.allaHarPris, false);
  assertEquals(s.utanPris, 1);
});

Deno.test("ett från-pris för en serie är inget pris att beställa på", () => {
  const s = summeraKorg([{ sku: "FESTO-DSNU", qty: 1 }], PRISER);
  assertEquals(s.rader[0].styck, null);
  assertEquals(s.allaHarPris, false);
});

Deno.test("en konfigurerad orderkod har inte seriens pris", () => {
  const s = summeraKorg([{ sku: "SMC-CP96SDB50-100C", qty: 1, order_code: "CP96SDB50-125C" }], PRISER);
  assertEquals(s.rader[0].styck, null);
});

Deno.test("en orderkod som är samma artikel som SKU:n behåller priset", () => {
  const s = summeraKorg([{ sku: "SMC-KQ2H04-M5A", qty: 2, order_code: "smc-kq2h04-m5a" }], PRISER);
  assertEquals(s.rader[0].radpris, 316);
});

Deno.test("antal räknas som heltal, minst 1", () => {
  const s = summeraKorg([
    { sku: "SMC-KQ2H04-M5A", qty: 0 },
    { sku: "SMC-KQ2H04-M5A", qty: 2.7 },
    { sku: "SMC-KQ2H04-M5A", qty: Number.NaN },
  ], PRISER);
  assertEquals(s.rader.map((r) => r.radpris), [158, 316, 158]);
});

Deno.test("en tom lista har inte pris på alla rader", () => {
  const s = summeraKorg([], PRISER);
  assertEquals(s.varor, 0);
  assertEquals(s.allaHarPris, false);
});

Deno.test("standardfrakten läses som hela kronor; tomt eller trasigt ger ingen frakt", () => {
  assertEquals(tolkaFrakt("680"), 680);
  assertEquals(tolkaFrakt(" 680 "), 680);
  assertEquals(tolkaFrakt("249,50"), 249.5);
  assertEquals(tolkaFrakt(""), null);
  assertEquals(tolkaFrakt(null), null);
  assertEquals(tolkaFrakt("0"), null);
  assertEquals(tolkaFrakt("-50"), null);
  assertEquals(tolkaFrakt("680 kr"), null);
  assertEquals(tolkaFrakt("1e3"), null);
});

Deno.test("moms på varor och frakt: 25 %, i hela kronor, och summan går jämnt ut", () => {
  // En CP96 Ø32×200 (1 119 kr) och standardfrakten 680 kr, båda exkl. moms.
  assertEquals(momsSumma(1119 + 680), { exkl: 1799, moms: 450, inkl: 2249 });
  // Samma som produktsidans pris inkl. moms (1 399) plus frakten inkl. moms (850).
  assertEquals(momsSumma(0), { exkl: 0, moms: 0, inkl: 0 });
});
