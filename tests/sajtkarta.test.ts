/// <reference lib="deno.ns" />
// Körs med: deno test tests/sajtkarta.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { adresser, DELAR, delkarta, kartindex, lasDel, type Underlag } from "../src/lib/sajtkarta.ts";

const rad = (sku: string, harPris: boolean, mer: Partial<Underlag["artiklar"][number]> = {}) => ({
  sku, harPris, andrad: "2026-12-15", familj: "CP96", kategori: "cylinder", fabrikat: "smc", ...mer,
});
const U: Underlag = {
  artiklar: [
    rad("CP96SDB32-100C", true, { andrad: "2027-01-01" }), rad("CP96SDB32-25C", true), rad("CP96SDB32-50C", true),
    rad("RA/8032/M/100", false, { familj: "RA", fabrikat: "norgren", andrad: null }),
  ],
  serier: ["cp96", "serie 40k"], kategorier: ["cylinder", "tom-kategori"], motsvarigheter: ["CP96SDB32-100C"], guider: ["valja-ratt-ventil"],
};

Deno.test("varje artikel står i exakt en del", () => {
  const med = adresser("artiklar-med-pris", U), utan = adresser("artiklar", U);
  assertEquals(med.length + utan.length, U.artiklar.length);
  assertEquals(utan[0].sokvag, "/product/RA%2F8032%2FM%2F100");
});

Deno.test("seriesidan får artiklarnas senaste datum, och mellanslag kodas", () => {
  assertEquals(adresser("serier", U), [
    { sokvag: "/configurator/cp96", andrad: "2027-01-01" },
    { sokvag: "/configurator/serie%2040k", andrad: null },
  ]);
});

Deno.test("fabrikat i en kategori kommer med från tre artiklar, tomma kategorier aldrig", () => {
  const s = adresser("sidor", U).map((a) => a.sokvag);
  assert(s.includes("/products?category=cylinder&brand=smc"));
  assert(!s.includes("/products?category=cylinder&brand=norgren"));
  assert(s.includes("/products?brand=norgren"));
  assert(!s.some((x) => x.includes("tom-kategori")));
  assert(!s.some((x) => x.includes("compare")));
  assertEquals(new Set(s).size, s.length);
});

Deno.test("giltig XML: & kodas, alla fyra språken plus x-default", () => {
  const x = delkarta("de", "sidor", U);
  assert(x.includes("<loc>https://maskinval.se/de/products?category=cylinder&amp;brand=smc</loc>"));
  assert(!/&(?!amp;)/.test(x));
  assertEquals((x.match(/<url>/g) ?? []).length * 5, (x.match(/<xhtml:link /g) ?? []).length);
});

Deno.test("indexet pekar på delar som går att läsa, svenska först, och hoppar över tomma", () => {
  const namn = [...kartindex({ ...U, motsvarigheter: [] }).matchAll(/sitemaps\/([^<]+)</g)].map((m) => m[1]);
  assertEquals(namn.length, 4 * (DELAR.length - 1));
  assertEquals(namn[0], "sv-serier.xml");
  for (const n of namn) assert(lasDel(n), n);
});

Deno.test("okända delar finns inte", () => {
  for (const n of ["sv-serier", "fr-serier.xml", "sv-hemligt.xml", "../sv-serier.xml", ""]) assertEquals(lasDel(n), null, n);
  assertEquals(lasDel("sv-artiklar-med-pris.xml"), { sprak: "sv", del: "artiklar-med-pris" });
});
