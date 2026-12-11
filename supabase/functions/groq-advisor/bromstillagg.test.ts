import { assertEquals, assertMatch } from "jsr:@std/assert@^1";
import { bromsrad } from "./bromstillagg.ts";

const cylinder = { kategori: "cylinder", namn: "Festo DSBC ISO 15552", cylindertyp: "ISO profile", elektrisk: false, borrningMm: 50 };

Deno.test("en cylinder får stångbromsen som egen rad, i sin borrning", () => {
  const r = bromsrad(cylinder, "sv")!;
  assertEquals(r.utfall, "tillkommer");
  assertMatch(r.krav, /broms/);
  assertMatch(r.text, /Stångbroms i Ø50 ingår inte/);
  assertMatch(r.text, /egen rad i stycklistan/);
});

Deno.test("okänd borrning ger ingen påhittad storlek", () => {
  const r = bromsrad({ ...cylinder, borrningMm: 0 }, "sv")!;
  assertEquals(/Ø/.test(r.text), false);
  assertMatch(r.text, /cylinderns borrning/);
});

Deno.test("en kolvstångslös cylinder har ingen stång att låsa", () => {
  const r = bromsrad({ ...cylinder, namn: "Parker OSP-P Rodless Cylinder", cylindertyp: "rodless", borrningMm: 40 }, "sv")!;
  assertMatch(r.text, /vagnen/);
  assertEquals(/Stångbroms i/.test(r.text), false);
});

Deno.test("en elektrisk axel får hållbroms, aldrig stångbroms", () => {
  for (const kategori of ["electric-actuator", "linear-module"]) {
    const r = bromsrad({ kategori, namn: "SMC LEY", cylindertyp: "", elektrisk: true, borrningMm: 0 }, "sv")!;
    assertMatch(r.text, /hållbroms/);
    assertEquals(/[Ss]tångbroms/.test(r.text), false);
  }
});

Deno.test("gripdon, vakuum och ventiler får ingen bromsrad", () => {
  for (const kategori of ["gripper", "vacuum", "valve", "valve-terminal", ""]) {
    assertEquals(bromsrad({ ...cylinder, kategori }, "sv"), null, kategori);
  }
});

Deno.test("raden finns på alla fyra språken", () => {
  assertMatch(bromsrad(cylinder, "en")!.text, /rod lock in Ø50 is not included/i);
  assertMatch(bromsrad(cylinder, "de")!.text, /Kolbenstangenbremse in Ø50/);
  assertMatch(bromsrad(cylinder, "es")!.text, /bloqueo de vástago en Ø50/i);
});
