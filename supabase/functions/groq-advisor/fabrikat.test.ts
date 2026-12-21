import { assertEquals } from "jsr:@std/assert@1";
import { endastFabrikat, FABRIKAT, tolkaFabrikat } from "./fabrikat.ts";

Deno.test("tolkaFabrikat: slug, namn och skiftläge ger samma slug", () => {
  assertEquals(tolkaFabrikat("smc"), "smc");
  assertEquals(tolkaFabrikat("SMC"), "smc");
  assertEquals(tolkaFabrikat("Bosch Rexroth"), "bosch-rexroth");
  assertEquals(tolkaFabrikat("metal work"), "metal-work");
  assertEquals(tolkaFabrikat(" Festo "), "festo");
});

Deno.test("tolkaFabrikat: tomt, 'alla' och okända fabrikat låser ingenting", () => {
  assertEquals(tolkaFabrikat(""), null);
  assertEquals(tolkaFabrikat("alla"), null);
  assertEquals(tolkaFabrikat("Siemens"), null);
  assertEquals(tolkaFabrikat(undefined), null);
  assertEquals(tolkaFabrikat(42), null);
});

Deno.test("endastFabrikat: bara det valda fabrikatet blir kvar, oavsett om brand är slug eller namn", () => {
  const lista = [
    { sku: "CP96SDB32-200C", brand: "smc" },
    { sku: "P1D-S032MS-0200", brand: "parker" },
    { sku: "D-M9B", brand: "SMC" },
    { sku: "0822121007", brand: "aventics" },
  ];
  assertEquals(endastFabrikat(lista, "smc").map((p) => p.sku), ["CP96SDB32-200C", "D-M9B"]);
});

Deno.test("endastFabrikat: utan lås är listan orörd", () => {
  const lista = [{ sku: "A", brand: "smc" }, { sku: "B", brand: "" }];
  assertEquals(endastFabrikat(lista, null), lista);
});

Deno.test("endastFabrikat: en artikel utan känt fabrikat kan inte garanteras och tas bort under lås", () => {
  const lista = [{ sku: "A", brand: "" }, { sku: "B" }, { sku: "C", brand: "festo" }];
  assertEquals(endastFabrikat(lista, "festo").map((p) => p.sku), ["C"]);
});

Deno.test("FABRIKAT: alla åtta fabrikat i katalogen, i bokstavsordning", () => {
  assertEquals(FABRIKAT.map((f) => f.slug), [
    "aventics", "bosch-rexroth", "camozzi", "festo", "metal-work", "norgren", "parker", "smc",
  ]);
});
