/// <reference lib="deno.ns" />
// Körs med: deno test tests/hamta-alla.test.ts
import { assertEquals, assertRejects } from "jsr:@std/assert@^1";
import { hamtaAlla } from "../src/lib/hamta-alla.ts";

// En tabell som, som API:t, lämnar ut högst 1 000 rader per anrop.
function tabell(antal: number) {
  const rader = Array.from({ length: antal }, (_, i) => i);
  const anrop: Array<[number, number]> = [];
  const fraga = (fran: number, till: number) => {
    anrop.push([fran, till]);
    return Promise.resolve({ data: rader.slice(fran, Math.min(till + 1, fran + 1000)), error: null });
  };
  return { fraga, anrop };
}

Deno.test("hamtaAlla: alla rader, även efter de första 1 000", async () => {
  // 2026-12-15: 1 144 aktiva artiklar, och sökningen på artikelnummer
  // (.limit(2000)) såg bara 1 000 av dem.
  const t = tabell(1144);
  assertEquals((await hamtaAlla(t.fraga)).length, 1144);
  assertEquals(t.anrop, [[0, 999], [1000, 1999]]);
});

Deno.test("hamtaAlla: jämnt antal sidor slutar med en tom sida", async () => {
  const t = tabell(2000);
  assertEquals((await hamtaAlla(t.fraga)).length, 2000);
  assertEquals(t.anrop.length, 3);
});

Deno.test("hamtaAlla: ett fel kastas, inga halva listor", async () => {
  const fraga = (fran: number) =>
    Promise.resolve(fran === 0 ? { data: Array(1000).fill(0), error: null } : { data: null, error: new Error("nät") });
  await assertRejects(() => hamtaAlla(fraga), Error, "nät");
});
