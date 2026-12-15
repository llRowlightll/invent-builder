/// <reference lib="deno.ns" />
// Körs med: deno test tests/lankar.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { blandaKategorier, senasteDatum, serieGrannar } from "../src/lib/lankar.ts";

const serie = (prefix: string, n: number, family: string | null) =>
  Array.from({ length: n }, (_, i) => ({ sku: `${prefix}${String(i + 1).padStart(2, "0")}`, family }));

Deno.test("serieGrannar: samma serie först, närmast i artikelnummerordning, aldrig sig själv", () => {
  const kq2 = serie("KQ2H", 20, "KQ2");
  const andra = serie("AS12", 5, "AS");
  const ut = serieGrannar("KQ2H10", "KQ2", [...andra, ...kq2], 6);
  assertEquals(ut.length, 6);
  assert(!ut.includes("KQ2H10"));
  assert(ut.every((s) => s.startsWith("KQ2H")), `bara KQ2 när serien räcker: ${ut}`);
  // Tre före och tre efter.
  assertEquals(ut, ["KQ2H07", "KQ2H08", "KQ2H09", "KQ2H11", "KQ2H12", "KQ2H13"]);
});

Deno.test("serieGrannar: i slutet av serien fylls fönstret från andra hållet", () => {
  const ut = serieGrannar("KQ2H20", "KQ2", serie("KQ2H", 20, "KQ2"), 6);
  assertEquals(ut, ["KQ2H14", "KQ2H15", "KQ2H16", "KQ2H17", "KQ2H18", "KQ2H19"]);
});

Deno.test("serieGrannar: en liten serie fylls på med samma fabrikat och kategori", () => {
  const ut = serieGrannar("RB1006", "RB", [
    { sku: "RB0806", family: "RB" }, { sku: "RB1006", family: "RB" },
    { sku: "AS1201", family: "AS" }, { sku: "AS2201", family: "AS" },
  ], 6);
  assertEquals(ut, ["RB0806", "AS1201", "AS2201"]);
});

Deno.test("serieGrannar: siffror sorteras som tal (DSBC-32-50 före DSBC-32-100)", () => {
  const ut = serieGrannar("DSBC-32-25", "DSBC", [
    { sku: "DSBC-32-100", family: "DSBC" }, { sku: "DSBC-32-50", family: "DSBC" }, { sku: "DSBC-32-25", family: "DSBC" },
  ], 1);
  assertEquals(ut, ["DSBC-32-50"]);
});

Deno.test("serieGrannar: varje sida i en lång serie når alla andra via länkarna", () => {
  // Sökmotorn följer länkarna sida för sida. Pekar varje artikel bara på sina
  // närmaste grannar ska kedjan ändå nå hela serien -- annars blir artiklar i
  // mitten av en serie på 400 cylindrar föräldralösa.
  const alla = serie("CQ2B", 60, "CQ2");
  const lankar = new Map(alla.map((p) => [p.sku, serieGrannar(p.sku, "CQ2", alla, 8)]));
  const sett = new Set(["CQ2B01"]);
  const ko = ["CQ2B01"];
  while (ko.length) for (const n of lankar.get(ko.shift()!) ?? []) if (!sett.has(n)) { sett.add(n); ko.push(n); }
  assertEquals(sett.size, 60);
});

Deno.test("senasteDatum: det senaste av ändringsdatum och prisdatum, som ÅÅÅÅ-MM-DD", () => {
  assertEquals(senasteDatum("2026-10-06T08:00:00+00:00", "2026-12-04"), "2026-12-04");
  assertEquals(senasteDatum("2026-12-10T08:00:00+00:00", "2026-12-04"), "2026-12-10");
  assertEquals(senasteDatum(null, "2026-12-04"), "2026-12-04");
  assertEquals(senasteDatum(null, undefined), null);
  // Skräp är inget datum.
  assertEquals(senasteDatum("okänt", "2026-11-01"), "2026-11-01");
});

Deno.test("blandaKategorier: en per kategori i tur och ordning, högst max", () => {
  const rad = (sku: string, kat: string) => ({ sku, category: { slug: kat } });
  const ut = blandaKategorier([
    rad("K1", "fitting"), rad("K2", "fitting"), rad("K3", "fitting"),
    rad("S1", "shock-absorber"), rad("S2", "shock-absorber"),
    rad("T1", "tubing"),
  ], 5);
  assertEquals(ut.map((r) => r.sku), ["K1", "S1", "T1", "K2", "S2"]);
  assertEquals(blandaKategorier([], 4), []);
});
