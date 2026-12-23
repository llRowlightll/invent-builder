/// <reference lib="deno.ns" />
// Körs med: deno test tests/spec-etikett.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { ETIKETT } from "../src/lib/spec-etiketter.ts";
import { kallor, specEtikett, specVarde, synligaSpecar } from "../src/lib/spec-format.ts";

Deno.test("specifikationerna har tyska och spanska namn (var 'Bore'/'Stroke' på /de och /es)", () => {
  assertEquals(specEtikett("bore_mm", "de"), "Kolbendurchmesser");
  assertEquals(specEtikett("stroke_mm", "es"), "Carrera");
  assertEquals(specEtikett("bore_mm", "sv"), "Borrning");
  assertEquals(specEtikett("bore_mm", "en"), "Bore");
  // Visades rått på alla språk (granskning 2026-12-22).
  assertEquals(specEtikett("max_speed_mm_s", "sv"), "Max hastighet");
  assertEquals(specEtikett("max_speed_mm_s", "de"), "Max. Geschwindigkeit");
});

Deno.test("varje etikett finns på alla fyra språken", () => {
  for (const [nyckel, rad] of Object.entries(ETIKETT)) {
    assertEquals(rad.length, 4, nyckel);
    for (const text of rad) assert(text.trim().length > 0 && !text.includes("_"), `${nyckel}: "${text}"`);
  }
});

Deno.test("enhet ur nyckeln och decimalkomma på svenska, tyska och spanska", () => {
  const v = (value: string) => ({ value, unit: null });
  assertEquals(specVarde("max_speed_mm_s", v("400"), "sv"), "400 mm/s");
  assertEquals(specVarde("magnetic_holding_force_n", v("19.6"), "sv"), "19,6 N");
  assertEquals(specVarde("magnetic_holding_force_n", v("19.6"), "en"), "19.6 N");
  assertEquals(specVarde("collision_speed_m_s", v("0.05–5"), "de"), "0,05–5 m/s");
  assertEquals(specVarde("piston_rod_thread", v("M10x1.25"), "sv"), "M10x1.25");
});

Deno.test("en källanteckning är ingen egenskap, och kunden ser bara dokumentets namn", () => {
  const specs = {
    bore_mm: { value: "32", unit: "mm" },
    bore_mm_kalla: { value: "SMC ISO Cylinder CP96 Series (ISO 15552), SMC CP96 catalogue (catalogue pages 126–160): How to Order s. 129, standardslag och data s. 130. knowledge_chunks smc-kat-cp96.pdf", unit: null },
    temp_range: { value: "-20…+80", unit: "°C" },
    temp_range_kalla: { value: "Festo artikel 186101 och 190646, festo.com teknisk data 2026-10-02", unit: null },
    max_pressure_kalla: { value: "Festo artikel 186101 och 190646, festo.com teknisk data 2026-10-02", unit: null },
    weight_kalla: { value: "Uppmätt på lagret 2026-10-02", unit: null },
  };
  assertEquals(synligaSpecar(specs).map(([k]) => k), ["bore_mm", "temp_range"]);
  assertEquals(kallor(specs, "sv"), [
    { text: "SMC ISO Cylinder CP96 Series (ISO 15552), SMC CP96-katalog (katalogsidor 126–160)", egenskaper: ["Borrning"] },
    { text: "Festo artikel 186101 och 190646", egenskaper: ["Temperaturområde", "Max tryck"] },
  ]);
  assertEquals(kallor(specs, "de")[1].text, "Festo Artikel 186101 und 190646");
});

// Svepet 2026-12-23: våra egna noter stod i fältet "Katalog" på alla språk.
Deno.test("katalogfältet visar dokumentet och första sidan, inte våra noter", () => {
  const v = (value: string, l: string) => specVarde("catalogue", { value, unit: null }, l);
  const rq = "SMC RQ, How to Order sida 1039, data sida 1040, långslagstyp sida 1053-2";
  assertEquals(["sv", "en", "de", "es"].map((l) => v(rq, l)), ["SMC RQ, sida 1039", "SMC RQ, p. 1039", "SMC RQ, S. 1039", "SMC RQ, pág. 1039"]);
  assertEquals(v("SMC MHZ2, How to Order sida 496–498, data och kroppsalternativ sida 499", "sv"), "SMC MHZ2, sida 496–498");
  assertEquals(v("P-A4P017GB, OSP-E..BHD beställnyckel sida 25", "de"), "P-A4P017GB, S. 25");
});

Deno.test("hela meningar i ett specvärde står på besökarens språk", () => {
  const v = (value: string, l: string) => specVarde("note", { value, unit: null }, l);
  assertEquals(["sv", "en", "de", "es"].map((l) => v("integrated solenoid valve", l)), ["inbyggd magnetventil", "integrated solenoid valve", "integriertes Magnetventil", "electroválvula integrada"]);
  assertEquals(v("RQ (RDQB: med magnet, genomgående hål)", "de"), "RQ (RDQB: mit Magnet, Durchgangsbohrung)");
  assertEquals(v("RQ (RDQB: med magnet, genomgående hål)", "sv"), "RQ (RDQB: med magnet, genomgående hål)");
});

Deno.test("källradens egenskap heter Kraft, inte force", () => {
  const specs = { force_kalla: { value: "Parker katalog PA4P024GB, HMR linjäraxlar", unit: null } };
  assertEquals(kallor(specs, "sv")[0].egenskaper, ["Kraft"]);
  assertEquals(kallor(specs, "es")[0].egenskaper, ["Fuerza"]);
});

Deno.test("en lista med storlekar har mellanslag, så den inte läses som decimaltal", () => {
  assertEquals(specVarde("bore_mm", { value: "16,25,40", unit: "mm" }, "sv"), "16, 25, 40 mm");
  assertEquals(specVarde("thread", { value: "M10 x 1,0", unit: null }, "sv"), "M10 x 1,0");
});
