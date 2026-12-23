/// <reference lib="deno.ns" />
// Körs med: deno test tests/produktnamn.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { produktnamn, medVisatNamn } from "../src/lib/produktnamn.ts";

const namn = (name: string, locale: string, name_en?: string) => produktnamn({ name, name_en }, locale);

Deno.test("engelska katalognamn blir svenska, tyska och spanska", () => {
  assertEquals(namn("Festo DSNU-40 Round Cylinder", "sv"), "Festo DSNU-40 rundcylinder");
  assertEquals(namn("Festo DSNU-40 Round Cylinder", "de"), "Festo DSNU-40 Rundzylinder");
  assertEquals(namn("Festo DSNU-40 Round Cylinder", "es"), "Festo DSNU-40 cilindro redondo");
  assertEquals(namn("Festo DSNU-40 Round Cylinder", "en"), "Festo DSNU-40 Round Cylinder");
  assertEquals(namn("AVENTICS PRA Ø63 250mm ISO 15552 Cylinder", "sv"), "AVENTICS PRA Ø63 250 mm ISO 15552-cylinder");
  assertEquals(namn("Solenoid valve", "sv"), "Magnetventil");
});

Deno.test("ett svenskt namn står kvar, ett blandat rättas", () => {
  const c85 = ["SMC C85 Ø10 ISO 6432-cylinder, 25 mm slag", "SMC C85 Ø10 ISO 6432 cylinder, 25 mm stroke"] as const;
  assertEquals(namn(c85[0], "sv", c85[1]), c85[0]);
  assertEquals(namn(c85[0], "en", c85[1]), c85[1]);
  assertEquals(namn(c85[0], "de", c85[1]), "SMC C85 Ø10 Zylinder ISO 6432, 25 mm Hub");
  assertEquals(namn("Serie 63 – ISO 15552 Cylinder Ø32×50", "sv", "Series 63 – ISO 15552 Cylinder Ø32×50"), "Serie 63 – ISO 15552-cylinder Ø32×50");
});

Deno.test("ett okänt ord: hela originalet visas, aldrig ett halvt översatt namn", () => {
  assertEquals(namn("Festo Quantum Round Cylinder", "sv"), "Festo Quantum Round Cylinder");
  assertEquals(namn("Bosch Rexroth IndraDrive Cs (HCS01)", "de"), "Bosch Rexroth IndraDrive Cs (HCS01)");
});

Deno.test("produktens namn i motorns texter byts mot besökarens språk", () => {
  const p = { name: "AVENTICS RTC-HD Ø16 kolvstångslös cylinder, 500 mm slag", name_en: "AVENTICS RTC-HD Ø16 rodless cylinder, 500 mm stroke" };
  const text = `Hauptkomponente: R480148820 (${p.name}).`;
  assertEquals(medVisatNamn(text, p, "de"), `Hauptkomponente: R480148820 (${produktnamn(p, "de")}).`);
  assertEquals(medVisatNamn(text, p, "de").includes("kolvstångslös"), false);
  assertEquals(medVisatNamn(text, p, "sv"), text);
  assertEquals(medVisatNamn("Utan namn", null, "de"), "Utan namn");
});

Deno.test("DSBF-C heter inte halvt på engelska på tyska och spanska", () => {
  const p = { name: "DSBF-C – ISO 15552 Cylinder, Clean Design", name_en: null };
  assertEquals(produktnamn(p, "de"), "DSBF-C – Zylinder ISO 15552, reinigungsfreundlich");
  assertEquals(produktnamn(p, "es"), "DSBF-C – cilindro ISO 15552, diseño higiénico");
});
