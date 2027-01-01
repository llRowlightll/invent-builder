/// <reference lib="deno.ns" />
// Körs med: deno test tests/sokord.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { matcharArtikel, matcharFraga, relevans, tolkaMatt } from "../src/lib/sokord.ts";

const SUGKOPP = "PFTM-30 Parker PFTM Ø30mm Flat Vacuum Cup Assembly NBR G1/8 Parker vacuum";
const VENTIL = "FE-MFH-5-1-8 Festo MFH-5-1/8-S Tiger Classic 5/2-ventil, G1/8 Festo valve Ventil";

Deno.test("svenska fackord hittar engelska benämningar", () => {
  assertEquals(matcharFraga(SUGKOPP, "vakuum sugkopp"), true);
  assertEquals(matcharFraga(SUGKOPP, "sugkopp Ø30"), true);
  assertEquals(matcharFraga(VENTIL, "magnetventil 5/2"), true);
});

Deno.test("varje ord måste finnas -- annars ingen träff", () => {
  assertEquals(matcharFraga(SUGKOPP, "sugkopp Ø40"), false);
  assertEquals(matcharFraga(VENTIL, "magnetventil 3/2"), false);
});

Deno.test("en sammanhängande fråga som förut fungerade fungerar fortfarande", () => {
  assertEquals(matcharFraga("MW-C15552-40 Metal Work ISO 15552 Cylinder Ø40", "cylinder Ø40"), true);
  assertEquals(matcharFraga("anything", ""), true);
});

Deno.test("det gamla namnet Rexroth hittar AVENTICS pneumatik", () => {
  const PRA = "0822121008 AVENTICS PRA Ø40 250mm ISO 15552 Cylinder AVENTICS";
  assertEquals(matcharFraga(PRA, "rexroth pra"), true);
  assertEquals(matcharFraga(PRA, "bosch rexroth pra Ø40"), true);
  assertEquals(matcharFraga(PRA, "rexroth pra Ø50"), false);
});

const harBorr = (v: string, d: number) => v.split(",").map(Number).includes(d);
const cyl = (namn: string, borr: string, slag: string, arSerie = false) =>
  ({ text: namn, p: { category: { slug: "cylinder" }, specs: { bore_mm: { value: borr }, stroke_mm: { value: slag } }, arSerie } });
const CP96 = cyl("CP96SDB32-100C SMC CP96 Ø32 ISO 15552-cylinder, 100 mm slag SMC cylinder Cylinder", "32", "100");
const P50 = cyl("0822122005 AVENTICS PRA Ø50 200 mm ISO 15552-cylinder AVENTICS cylinder Cylinder", "50", "200");
const SERIE = cyl("FESTO-DSBC DSBC – ISO 15552-cylinder Festo cylinder Cylinder", "32,40,50,63", "2800", true);
const hittar = (x: typeof CP96, f: string) => matcharArtikel(x.text, f, x.p, harBorr);

Deno.test("mått läses så som de skrivs", () => {
  const m = (f: string) => { const x = tolkaMatt(f); return x && [x.borr, x.slag, x.rest]; };
  assertEquals(m("luftcylinder 50 mm slag 200"), [50, 200, "luftcylinder"]);
  assertEquals(m("cp96 32 100"), [32, 100, "cp96"]);
  assertEquals(m("cylinder 32x100"), [32, 100, "cylinder"]);
  assertEquals(m("Ø50 × 200 mm cylinder"), [50, 200, "cylinder"]);
  assertEquals(m("festo cylinder ø32 slaglängd 100"), [32, 100, "festo cylinder"]);
  assertEquals(m("100 mm slag borrning 32"), [32, 100, ""]);
  assertEquals(m("kompaktcylinder 32 mm"), [32, null, "kompaktcylinder"]);
  assertEquals(m("cylinder 32 mm stroke 100"), [32, 100, "cylinder"]);
});

Deno.test("artikelnummer, gängor och slangmått är inga cylindermått", () => {
  for (const f of ["CP96SDB32-100C", "RB1006", "stötdämpare M10x1,25", "slang 4x0,75", "RA/8032/M/100", "ventil G1/8", "festo dsnu", "ISO-cylinder"]) {
    assertEquals(tolkaMatt(f), null, f);
  }
});

Deno.test("2027-01-01: luftcylinder 50 mm slag 200 gav 0 träffar", () => {
  assertEquals(hittar(P50, "luftcylinder 50 mm slag 200"), true);
  assertEquals(hittar(CP96, "luftcylinder 50 mm slag 200"), false);
  assertEquals(hittar(SERIE, "luftcylinder 50 mm slag 200"), true);
  assertEquals(hittar(SERIE, "cylinder 50x3000"), false); // slaget ryms inte
});

Deno.test("fabrikat och serie måste fortfarande stämma", () => {
  assertEquals(hittar(CP96, "smc cylinder 32x100"), true);
  assertEquals(hittar(CP96, "festo cylinder 32x100"), false);
  assertEquals(hittar(CP96, "cp96 32 125"), false);
  // Det exakta numret hittas som förut.
  assertEquals(hittar(CP96, "CP96SDB32-100C"), true);
});

Deno.test("en annan sorts artikel får aldrig träff på mått", () => {
  const slang = { category: { slug: "tubing" }, specs: {}, arSerie: false };
  assertEquals(matcharArtikel("TU0805BU-20 SMC polyuretanslang 8mm", "cylinder 8x20", slang, harBorr), false);
});

Deno.test("båda måtten ska stämma: cp96 32 100 är inte CP96SDB100-320C", () => {
  const fel = cyl("CP96SDB100-320C SMC CP96 Ø100 ISO 15552-cylinder, 320 mm slag SMC cylinder Cylinder", "100", "320");
  assertEquals(hittar(fel, "cp96 32 100"), false);
  assertEquals(hittar(CP96, "cp96 32 100"), true);
});

Deno.test("slang 6x4 och 6x1 är samma slang", () => {
  const p = { category: { slug: "tubing" }, specs: { tube_od_mm: { value: "6" }, inner_diameter_mm: { value: "4" } }, arSerie: false };
  const t = "TU0604BU-20 SMC TU polyuretanslang 6mm blå 20m SMC tubing Slang";
  for (const f of ["slang 6x4", "slang 6x1", "pu slang 6 x 4 mm"]) assertEquals(matcharArtikel(t, f.replace("pu ", ""), p, harBorr), true, f);
  assertEquals(matcharArtikel(t, "slang 8x5", p, harBorr), false);
});

Deno.test("köpord hindrar ingen träff", () => {
  assertEquals(hittar(CP96, "pneumatikcylinder pris"), true);
  assertEquals(hittar(CP96, "köpa cp96"), true);
  assertEquals(matcharFraga("anything", "pris"), false);
});

Deno.test("bäst träff först", () => {
  const r = (x: typeof CP96, f: string, sku: string) => relevans(x.text, f, { ...x.p, sku }, harBorr);
  assertEquals(r(CP96, "cp96sdb32-100c", "CP96SDB32-100C"), 0);
  assertEquals(r(CP96, "cylinder 32x100", "CP96SDB32-100C"), 1);
  assertEquals(r(SERIE, "cylinder 32x100", "FESTO-DSBC"), 2);
  assertEquals(r(CP96, "gripdon", "CP96SDB32-100C"), 3);
  assertEquals(r({ text: "SMC-RB1006 SMC RB1006 stötdämpare", p: { category: { slug: "shock-absorber" }, specs: {} as never, arSerie: false } }, "rb1006", "SMC-RB1006"), 0);
});
