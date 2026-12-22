import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { computePhysics } from "../src/lib/physics.ts";

// Hittat 2026-12-22: chatten läste kraften men använde den inte, så en Ø16
// (omkring 120 N) visades bland träffarna för "900 N".
Deno.test("en angiven kraft ger en minsta borrning, utan säkerhetsfaktor", () => {
  const r = computePhysics({ force_n: 900, distance_mm: 80 }, "de");
  assertEquals(r.minBore_mm, 63);
  assert(r.reasoning.some((x) => x.includes("900 N")), r.reasoning.join(" | "));
});

Deno.test("vikten går före kraften, och angiven borrning före båda", () => {
  const vikt = computePhysics({ mass_kg: 50 }, "sv").minBore_mm;
  assertEquals(computePhysics({ mass_kg: 50, force_n: 100 }, "sv").minBore_mm, vikt);
  assertEquals(computePhysics({ force_n: 900, bore_hint_mm: 63 }, "sv").minBore_mm, 63);
});

Deno.test("gripkraft och hållkraft dimensionerar ingen cylinder", () => {
  assertEquals(computePhysics({ force_n: 900, application: "gripping" }, "sv").minBore_mm, null);
  assertEquals(computePhysics({ force_n: 900, application: "vacuum_grip" }, "sv").minBore_mm, null);
});
