/// <reference lib="deno.ns" />
// Körs med: deno test tests/cylinderfakta.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { cylinderfakta } from "../src/lib/cylinderfakta.ts";

const cyl = (specs: Record<string, [string, string | null]>, mer: Record<string, unknown> = {}) => ({
  id: "1", sku: "CP96SDB32-100C", name: "SMC CP96 Ø32 ISO 15552-cylinder, 100 mm slag", description: null, family: "CP96",
  brand: { slug: "smc", name: "SMC" }, category: { slug: "cylinder", name: "Cylinder" },
  specs: Object.fromEntries(Object.entries(specs).map(([k, [value, unit]]) => [k, { value, unit }])), ...mer,
}) as never;

const CP96 = { bore_mm: ["32", "mm"], stroke_mm: ["100", "mm"], standard: ["ISO 15552", null], mode_of_operation: ["Double-acting", null], max_pressure: ["10", "bar"] } as Record<string, [string, string | null]>;

Deno.test("CP96 Ø32 × 100: samma tal som guiden och cylinderräknaren", () => {
  const f = cylinderfakta(cyl(CP96))!;
  assertEquals(f.rader.map((r) => r.bar), [4, 6, 8, 10]);
  const sex = f.rader.find((r) => r.bar === 6)!;
  assertEquals(Math.round(sex.utN), 483);
  assertEquals(Math.round(sex.inN!), 415); // kolvstång Ø12
  assertEquals(Math.round(sex.anvandbarUtN), 362);
  // (804 + 691 mm²) · 100 mm · 7,013 / 1,013 = 1,035 Nl.
  assertEquals(Math.round(f.nlPerDubbelslag! * 1000) / 1000, 1.035);
  assertEquals(Math.round(f.lodrattKg), 18);
});

Deno.test("maxtrycket begränsar raderna", () => {
  assertEquals(cylinderfakta(cyl({ ...CP96, max_pressure: ["7", "bar"] }))!.rader.map((r) => r.bar), [4, 6]);
  assertEquals(cylinderfakta(cyl({ ...CP96, max_pressure: ["0.7", "MPa"] }))!.rader.map((r) => r.bar), [4, 6]);
  // Okänt tryck: vi räknar aldrig över 6 bar.
  const { max_pressure: _, ...utan } = CP96;
  assertEquals(cylinderfakta(cyl(utan))!.rader.map((r) => r.bar), [4, 6]);
});

Deno.test("inget påstående när underlaget inte räcker", () => {
  assertEquals(cylinderfakta(cyl({ ...CP96, mode_of_operation: ["Single-acting, spring return", null] })), null);
  assertEquals(cylinderfakta(cyl({ ...CP96, mode_of_operation: ["Double-acting; Single-acting", null] })), null);
  assertEquals(cylinderfakta(cyl({ ...CP96, bore_mm: ["32,40,50", "mm"] })), null);
  const { mode_of_operation: _, ...utan } = CP96;
  assertEquals(cylinderfakta(cyl(utan)), null);
  // Släden har två kolvar: formeln för en kolv vore hälften.
  assertEquals(cylinderfakta(cyl({ bore_mm: ["12", "mm"], stroke_mm: ["50", "mm"], mode_of_operation: ["Double-acting", null], cylinder_type: ["Air slide table (guided)", null] }, { name: "MXS12-50" })), null);
});

Deno.test("katalogens eget värde vinner: skiljer det sig visas ingen tabell", () => {
  assert(cylinderfakta(cyl({ ...CP96, piston_force_6bar_N: ["483", "N"] })));
  assertEquals(cylinderfakta(cyl({ ...CP96, piston_force_6bar_N: ["507", "N"] })), null);
});

Deno.test("okänd kolvstång: ingen kraft in och ingen luftförbrukning", () => {
  const f = cylinderfakta(cyl({ bore_mm: ["32", "mm"], stroke_mm: ["50", "mm"], mode_of_operation: ["Double-acting", null], cylinder_type: ["Compact cylinder", null], max_pressure: ["10", "bar"] }, { name: "CDQ2B32-50DZ" }))!;
  assertEquals(f.rader[1].inN, null);
  assertEquals(f.nlPerDubbelslag, null);
});

Deno.test("kolvstångslös: samma kraft åt båda hållen", () => {
  const f = cylinderfakta(cyl({ bore_mm: ["20", "mm"], stroke_mm: ["300", "mm"], mode_of_operation: ["Double-acting", null], cylinder_type: ["Rodless cylinder, magnetically coupled", null], max_pressure: ["7", "bar"] }, { name: "CY1S20-300Z" }))!;
  assertEquals(f.rader[1].inN, f.rader[1].utN);
  assertEquals(f.kolvstangMm, null);
});
