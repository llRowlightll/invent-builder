/// <reference lib="deno.ns" />
// Körs med: deno test tests/metatext.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { kortaText, produktTitel } from "../src/lib/metatext.ts";

// Bing Webmaster Tools 2026-12-15: "Title too long" på produktsidorna (92–106
// tecken) och "Meta Description too long" på start- och kategorisidorna
// (208–290 tecken). Sökresultaten visar ungefär 60–70 respektive 160 tecken.

Deno.test("kortaText: kort text lämnas orörd", () => {
  assertEquals(kortaText("Kort text.", 160), "Kort text.");
});

Deno.test("kortaText: kortas vid ett ord, med …", () => {
  const t = kortaText("Pneumatiska cylindrar för industriell automation och mycket annat", 40);
  assert(t.length <= 40, t);
  assert(t.endsWith("…"), t);
  assertEquals(t, "Pneumatiska cylindrar för industriell…");
});

Deno.test("kortaText: hellre vid en mening som ryms", () => {
  const t = kortaText("Första meningen är lång nog att bära. Andra meningen gör texten för lång för sökresultatet.", 60);
  assertEquals(t, "Första meningen är lång nog att bära.");
});

Deno.test("kortaText: inget kommatecken eller tankstreck före …", () => {
  const t = kortaText("Välj efter slaglängd (50–1000 mm), borr och fäste för maskinen", 36);
  assertEquals(t, "Välj efter slaglängd (50–1000 mm)…");
});

Deno.test("produktTitel: artikelnumret upprepas inte när namnet redan har det", () => {
  const t = produktTitel("SMC RB1006 Hydraulic Shock Absorber M10 x 1.0, stroke 6 mm", "SMC-RB1006", "köp & spec");
  assertEquals(t, "SMC RB1006 Hydraulic Shock Absorber M10 x 1.0, stroke 6 mm | Maskinval");
});

Deno.test("produktTitel: kort namn får hela titeln", () => {
  assertEquals(produktTitel("SMC AN500 Silencer R3/4", "SMC-AN500-06", "köp & spec"), "SMC AN500 Silencer R3/4 (SMC-AN500-06) — köp & spec | Maskinval");
});

Deno.test("produktTitel: långt namn tappar tillägget, sedan sajtnamnet, aldrig artikelnumret", () => {
  const t = produktTitel("SMC CQ2 Ø100 kompaktcylinder, 50 mm slag", "CDQ2B100-50DZ", "köp & spec");
  assertEquals(t, "SMC CQ2 Ø100 kompaktcylinder, 50 mm slag (CDQ2B100-50DZ) | Maskinval");
});

// Namnet kortas aldrig: slutet ("800 mm slag") är det som skiljer syskonen åt.
Deno.test("produktTitel: för långt namn står helt, med artikelnumret sist", () => {
  const namn = "SMC CY1H Ø32 kolvstångslös cylinder med linjärstyrning, 800 mm slag";
  assertEquals(produktTitel(namn, "CY1HT32-800", "köp & spec"), `${namn} (CY1HT32-800)`);
});

Deno.test("tillverkarens artikelnummer står först i titeln", () => {
  assertEquals(
    produktTitel("SMC CP96 Ø32 ISO 15552-cylinder, 100 mm slag", "CP96SDB32-100C", "köp & spec", "CP96SDB32-100C"),
    "CP96SDB32-100C – SMC CP96 Ø32 ISO 15552-cylinder, 100 mm slag",
  );
  // Redan i namnet: inte en gång till.
  assertEquals(
    produktTitel("SMC RB1006 stötdämpare", "SMC-RB1006", "köp & spec", "RB1006"),
    "SMC RB1006 stötdämpare — köp & spec | Maskinval",
  );
});

Deno.test("kortaText: en förkortning är inte slutet på en mening", () => {
  const t = "442 artiklar från SMC: cylindrar och kopplingar. 376 har pris från 98 kr exkl. moms och går att beställa direkt från oss.";
  assertEquals(kortaText(t, 80), "442 artiklar från SMC: cylindrar och kopplingar.");
  // Blir förkortningen sist faller den bort, i stället för "m/s, max.…".
  assertEquals(kortaText("SMC RB1006 stroke 6 mm, collision speed 0.05–5 m/s, max. drive force 245 N and more.", 58), "SMC RB1006 stroke 6 mm, collision speed 0.05–5 m/s…");
  assertEquals(kortaText("Zylinder und Ventile mit Preis ab 98 SEK zzgl. MwSt. Maße vergleichen und anfragen.", 60), "Zylinder und Ventile mit Preis ab 98 SEK zzgl. MwSt.");
});
