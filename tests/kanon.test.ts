/// <reference lib="deno.ns" />
// Körs med: deno test tests/kanon.test.ts
import { assertEquals } from "jsr:@std/assert@^1";
import { kanoniskSokvag } from "../src/lib/kanon.ts";

Deno.test("startsidan och språksidorna får en enda adress", () => {
  assertEquals(kanoniskSokvag("/"), "/sv");
  assertEquals(kanoniskSokvag("/sv/"), "/sv");
  assertEquals(kanoniskSokvag("/en/"), "/en");
  assertEquals(kanoniskSokvag("/SV"), "/sv");
  assertEquals(kanoniskSokvag("/sv"), null);
});

Deno.test("rutter som Google läst ur skripten går till startsidan", () => {
  assertEquals(kanoniskSokvag("/$locale"), "/sv");
  assertEquals(kanoniskSokvag("/%24locale"), "/sv");
  assertEquals(kanoniskSokvag("/%24locale/"), "/sv");
  assertEquals(kanoniskSokvag("/$locale/products"), "/sv/products");
  assertEquals(kanoniskSokvag("/$locale/product/$sku"), "/sv");
});

Deno.test("avslutande snedstreck tas bort på alla sidor", () => {
  assertEquals(kanoniskSokvag("/sv/products/"), "/sv/products");
  assertEquals(kanoniskSokvag("/de/guider/valja-ratt-ventil//"), "/de/guider/valja-ratt-ventil");
});

Deno.test("artikelnummer med snedstreck kodas, redan kodade lämnas", () => {
  assertEquals(kanoniskSokvag("/de/product/KD3-1/4-A"), "/de/product/KD3-1%2F4-A");
  assertEquals(kanoniskSokvag("/sv/product/RA/8032/M/100"), "/sv/product/RA%2F8032%2FM%2F100");
  assertEquals(kanoniskSokvag("/de/product/KD3-1%2F4-A"), null);
  assertEquals(kanoniskSokvag("/sv/product/CP96SDB32-100C/"), "/sv/product/CP96SDB32-100C");
  assertEquals(kanoniskSokvag("/sv/motsvarighet/RM/28010/M/25"), "/sv/motsvarighet/RM%2F28010%2FM%2F25");
});

Deno.test("vanliga adresser rörs inte, och resultatet är alltid en fast punkt", () => {
  for (const p of ["/sv/products", "/en/product/SMC-RB1006", "/robots.txt", "/katalog.json", "/sitemap.xml", "/auth/callback", "/sv/configurator/serie%2040k"]) {
    assertEquals(kanoniskSokvag(p), null, p);
  }
  for (const p of ["/", "/sv/", "/$locale/x/$y", "/SV/PRODUCTS/", "/de/product/KD3-1/4-A/"]) {
    const en = kanoniskSokvag(p)!;
    assertEquals(kanoniskSokvag(en), null, `${p} -> ${en}`);
  }
});
