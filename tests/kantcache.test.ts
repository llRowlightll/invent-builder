/// <reference lib="deno.ns" />
// Körs med: deno test tests/kantcache.test.ts
import { assertEquals, assertNotEquals } from "jsr:@std/assert@^1";
import { cacheLage, cacheNyckel } from "../src/lib/kantcache.ts";

const n = (u: string, bygge = "abc") => cacheNyckel(new URL(u, "https://maskinval.se"), bygge);

Deno.test("publika sidor får en nyckel på alla fyra språk", () => {
  for (const s of ["/sv", "/en/products", "/de/product/CP96SDB50-100C", "/es/guider/valja-cylinder", "/sv/product/MC-FRL-1%2F4", "/sv/configure"]) {
    assertEquals(typeof n(s), "string", s);
  }
});

Deno.test("annonsmärkning ändrar inte sidan: samma nyckel", () => {
  assertEquals(n("/sv?utm_source=linkedin&gclid=x&srsltid=y"), n("/sv"));
  assertEquals(n("/sv/products?gclid=1&category=cylinder"), n("/sv/products?category=cylinder"));
});

Deno.test("filtren ingår i nyckeln, i valfri ordning", () => {
  assertNotEquals(n("/sv/products?category=cylinder"), n("/sv/products"));
  assertEquals(n("/sv/products?category=cylinder&brand=smc"), n("/sv/products?brand=smc&category=cylinder"));
});

Deno.test("fritext, konto, admin och funktionsanrop sparas aldrig", () => {
  for (const s of ["/sv/products?q=festo", "/sv/products?ai=cylinder", "/sv/admin", "/sv/admin/orders", "/sv/account", "/sv/orders", "/sv/rfq/123", "/sv/projects", "/_serverFn/abc", "/api/x", "/sv/okand-sida", "/fr", "/sv/shopping-list?x=1"]) {
    assertEquals(n(s), null, s);
  }
});

Deno.test("ett nytt bygge läser aldrig det gamlas sidor", () => {
  assertNotEquals(n("/sv", "a"), n("/sv", "b"));
});

Deno.test("katalogfilen sparas per språk", () => {
  assertNotEquals(n("/katalog.json?sprak=sv"), n("/katalog.json?sprak=en"));
  assertEquals(n("/katalog.json?sprak=fr"), null);
});

Deno.test("färsk i fem minuter, gammal men användbar i en timme", () => {
  assertEquals(cacheLage(0), "farsk");
  assertEquals(cacheLage(299), "farsk");
  assertEquals(cacheLage(301), "gammal");
  assertEquals(cacheLage(3601), "utgangen");
  assertEquals(cacheLage(Number.NaN), "utgangen");
  assertEquals(cacheLage(-5), "utgangen");
});
