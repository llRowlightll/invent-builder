/// <reference lib="deno.ns" />
// Körs med: deno test tests/serieoversikt.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { serieoversikt } from "../src/lib/serieoversikt.ts";

const rad = (sku: string, borr: string, slag: string, port = "G1/8") => ({
  id: sku, sku, name: sku, description: null, family: "CP96", lead_time_days: 7,
  brand: { slug: "smc", name: "SMC" }, category: { slug: "cylinder", name: "Cylinder" },
  specs: Object.fromEntries(Object.entries({ bore_mm: borr, stroke_mm: slag, port, standard: "ISO 15552", mode_of_operation: "Double-acting", max_pressure: "10 bar" }).map(([k, value]) => [k, { value, unit: null }])),
}) as never;
const pris = (n: number, dagspris = true) => ({ pris: n, fran: false, prisdatum: "2027-01-01", kontrollerad: "2027-01-01", dagspris, forpackning: 1 }) as never;

Deno.test("storlekar och artiklar i ordning, seriens egen rad är ingen artikel", () => {
  const o = serieoversikt(
    [rad("CP96SDB40-25C", "40", "25", "G1/4"), rad("CP96SDB32-100C", "32", "100"), rad("CP96SDB32-25C", "32", "25"), rad("SMC-CP96", "32,40,50", "2000")],
    { "CP96SDB32-100C": pris(1058), "CP96SDB32-25C": pris(1015, false) }, (p) => p.name,
  );
  assertEquals(o.artiklar.map((a) => a.kod), ["CP96SDB32-25C", "CP96SDB32-100C", "CP96SDB40-25C"]);
  assertEquals(o.storlekar.map((s) => [s.borr, Math.round(s.kraftN!), s.anslutning, s.slag, s.fran]), [[32, 483, "G1/8", [25, 100], 1015], [40, 754, "G1/4", [25], null]]);
  assertEquals([o.antalPris, o.dagspris, o.fran, o.standard], [2, 1, 1015, "ISO 15552"]);
});

Deno.test("olika anslutningar i samma storlek skrivs inte ut", () => {
  const o = serieoversikt([rad("A32-1", "32", "10", "G1/8"), rad("A32-2", "32", "20", "G1/4")], {}, (p) => p.name);
  assertEquals(o.storlekar[0].anslutning, null);
});

Deno.test("en serie utan enskilda artiklar ger tomma tabeller", () => {
  const o = serieoversikt([rad("FESTO-DSBC", "32,40,50", "2800")], {}, (p) => p.name);
  assertEquals([o.artiklar.length, o.storlekar.length, o.fran], [0, 0, null]);
});
