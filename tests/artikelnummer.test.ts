/// <reference lib="deno.ns" />
// Körs med: deno test tests/artikelnummer.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { andraSkrivsatt, tillverkarensNummer } from "../src/lib/artikelnummer.ts";

Deno.test("tillverkarens nummer: prefixet bort, egna beteckningar aldrig", () => {
  assertEquals(tillverkarensNummer({ sku: "SMC-RB1006" }), "RB1006");
  assertEquals(tillverkarensNummer({ sku: "CP96SDB32-100C" }), "CP96SDB32-100C");
  assertEquals(tillverkarensNummer({ sku: "SMC-D-M9B" }), "D-M9B");
  assertEquals(tillverkarensNummer({ sku: "FESTO-163302" }), "163302");
  assertEquals(tillverkarensNummer({ sku: "RA/8032/M/100" }), "RA/8032/M/100");
  assertEquals(tillverkarensNummer({ sku: "MW-RNDC-32" }), null);
  assertEquals(tillverkarensNummer({ sku: "FE-MFH-5-1-8" }), null);
});

Deno.test("en serie har inget artikelnummer", () => {
  assertEquals(tillverkarensNummer({ sku: "FESTO-DSBC" }), null);
  assertEquals(tillverkarensNummer({ sku: "SMC-CP96", specs: { bore_mm: { value: "32,40,50" } } }), null);
});

Deno.test("typskyltens kod hittar vårt nummer", () => {
  assert(andraSkrivsatt("RB1006").includes("SMC-RB1006"));
  assert(andraSkrivsatt("smc-rb1006").includes("SMC-RB1006"));
  assert(andraSkrivsatt("cp96sdb32-100c").includes("CP96SDB32-100C"));
  assert(andraSkrivsatt("SMC-CP96SDB32-100C").includes("CP96SDB32-100C"));
  assert(andraSkrivsatt("FESTO-TU0604BU-20").includes("TU0604BU-20"));
});

Deno.test("en utgången dubblett leder till den som är kvar", () => {
  assertEquals(andraSkrivsatt("FE-GRLA-14-QS-8-D")[0], "GRLA-1/4-QS-8-D");
});

Deno.test("skräp ger ingen fråga till databasen", () => {
  for (const s of ["", "ab", "FINNSINTE", "1 or 1=1;--", "%_%1", "a".repeat(80) + "1", "x(1)"]) assertEquals(andraSkrivsatt(s), [], s);
});
