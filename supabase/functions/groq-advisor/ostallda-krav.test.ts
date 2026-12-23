/// <reference lib="deno.ns" />
// Granskningen 2026-12-23, riktig fråga i drift: "Verpackungsmaschine für
// Lebensmittel, 80 mm Hub, etwa 900 N bei 6 bar". Svaret sa att "die geforderte
// IP69K-Bewertung" saknades, fast kunden aldrig bett om någon IP-klass, och en
// cylinder med 200 mm slag kallades bästa valet.
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { needsSpolmiljo, needsWashdown } from "./signals.ts";
import { tvattkravForPrompt, utanOstalltIpKrav } from "./prosavakt.ts";
import { type CatalogProduct, rankActuators, type ScoringCtx } from "./scoring.ts";

Deno.test("spolning läses på tyska och spanska", () => {
  for (const t of [
    "wird täglich mit Hochdruckreiniger gereinigt", "Hochdruckreinigung nach jeder Schicht", "die Maschine wird abgewaschen",
    "Schaumreinigung", "Schlachthof", "Molkerei", "limpieza a alta presión", "se lava con manguera cada día", "matadero", "industria láctea",
  ]) {
    assert(needsSpolmiljo(t), t);
    assert(needsWashdown(t), t);
  }
  for (const t of ["Verpackungsmaschine für Lebensmittel", "envasadora de alimentos", "livsmedelsförpackning", "Waschmaschinenmontage", "Edelstahl"]) {
    assert(!needsSpolmiljo(t), t);
  }
});

Deno.test("modellen får veta att ingen IP-klass är angiven", () => {
  assertEquals(tvattkravForPrompt(false, false, false), "");
  assertEquals(tvattkravForPrompt(true, true, false), "Washdown/IP69K");
  const utan = tvattkravForPrompt(true, false, false);
  assert(/corrosion-resistant/.test(utan) && /NOT stated an IP/.test(utan), utan);
  // Har kunden själv skrivit en klass står den i beskrivningen.
  assert(!/NOT stated/.test(tvattkravForPrompt(true, false, true)));
});

Deno.test("påhittat IP69K-krav stryks ur prosan, fakta om produkten står kvar", () => {
  const t = "Beide liefern mehr als 900 N. Keiner der beiden weist jedoch die geforderte IP69K‑Bewertung auf.";
  assertEquals(utanOstalltIpKrav(t), "Beide liefern mehr als 900 N.");
  assertEquals(utanOstalltIpKrav("Kraften räcker. IP-klassen IP67 uppfyller inte kravet på IP69K."), "Kraften räcker.");
  assertEquals(utanOstalltIpKrav("No cumple la clasificación IP69K exigida."), "");
  assertEquals(utanOstalltIpKrav("Cylindern är klassad IP69K."), "Cylindern är klassad IP69K.");
  assertEquals(utanOstalltIpKrav("Slaget räcker inte. Välj Ø63."), "Slaget räcker inte. Välj Ø63.");
});

const ctx = (x: Partial<ScoringCtx>): ScoringCtx => ({
  requiredStroke: 0, minBoreMm: 0, isHighPrecision: false, isHighSpeed: false, isVertical: false, isWashdown: false, isAtex: false, ...x,
} as ScoringCtx);
const cyl = (sku: string, ks: Record<string, unknown>): CatalogProduct => ({ sku, name: sku, brand: "x", category: "cylinder", key_specs: ks });

Deno.test("en lagerartikel med mer än dubbla slaget hamnar efter serien som beställs i rätt slag", () => {
  const fast200 = cyl("FAST-200", { stroke_mm: "200", bore_mm: "63", force_n: "1870" });
  const fast100 = cyl("FAST-100", { stroke_mm: "100", bore_mm: "63", force_n: "1870" });
  const serie = cyl("SERIE", { stroke_mm: "2800", bore_mm: "63", force_n: "1870", is_family: true });
  assertEquals(rankActuators([fast200, serie], ctx({ requiredStroke: 80, requiredForceN: 900 })).map((p) => p.sku), ["SERIE", "FAST-200"]);
  // Nära slag: lagerartikeln är fortfarande först.
  assertEquals(rankActuators([serie, fast100], ctx({ requiredStroke: 80, requiredForceN: 900 }))[0].sku, "FAST-100");
  // Utan serie är den långa cylindern fortfarande ett alternativ, och den går före en för kort.
  const kort = cyl("KORT", { stroke_mm: "50", bore_mm: "63", force_n: "1870" });
  assertEquals(rankActuators([kort, fast200], ctx({ requiredStroke: 80 }))[0].sku, "FAST-200");
});
