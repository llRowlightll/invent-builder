/// <reference lib="deno.ns" />
// Körs med: deno test tests/sokparam.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { textparametrar } from "../src/lib/sokparam.ts";

const las = textparametrar("q");

Deno.test("numeriskt artikelnummer i adressen blir text (var serverfel 500)", () => {
  assertEquals(las({ q: 153305 }), { q: "153305" });
});

Deno.test("text och saknad parameter är oförändrade", () => {
  assertEquals(las({ q: "DSBC-50-200" }), { q: "DSBC-50-200" });
  assertEquals(las({}), {});
});

Deno.test("artikelnummer med inledande nolla är redan text", () => {
  // JSON.parse godtar inte inledande nollor, så routern lämnar 0822391005
  // som text; bara rena tal som 153305 behöver göras om.
  assertEquals(las({ q: "0822391005" }), { q: "0822391005" });
});

Deno.test("okända parametrar och listor släpps i stället för att fälla sidan", () => {
  assertEquals(las({ q: ["a"], utm_source: "x" }), {});
  assertEquals(las({ q: { a: 1 } }), {});
});
