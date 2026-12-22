/// <reference lib="deno.ns" />
// Körs med: deno test tests/produktfil.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { produktfilXml, type FilRad } from "../src/lib/produktfil.ts";

const rad = (over: Partial<FilRad> = {}): FilRad => ({
  sku: "SMC-KQ2H06-00A",
  namn: "SMC KQ2H06-00A rak koppling Ø6",
  beskrivning: "Rak instickskoppling för slang Ø6 mm.",
  bild: "https://buqfbcztspswezwyafxo.supabase.co/storage/v1/object/public/product-images/kq2h06-00a.jpg",
  fabrikat: "SMC",
  leveransdagar: 7,
  pris: { sku: "SMC-KQ2H06-00A", pris: 158, fran: false, prisdatum: "2026-12-04", dagspris: true, kontrollerad: "2026-12-22", forpackning: 1 },
  ...over,
});
const OPT = { bas: "https://maskinval.se", frakt: 680, idag: "2026-12-22" };
const poster = (xml: string): string[] => xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];

Deno.test("en artikel med dagspris och foto blir en post med pris och frakt inklusive moms", () => {
  const xml = produktfilXml([rad()], OPT);
  assert(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert(xml.includes('xmlns:g="http://base.google.com/ns/1.0"'));
  const p = poster(xml)[0] ?? "";
  assert(p.includes("<g:id>SMC-KQ2H06-00A</g:id>"));
  assert(p.includes("<g:price>198.00 SEK</g:price>"));
  assert(p.includes("<g:link>https://maskinval.se/sv/product/SMC-KQ2H06-00A</g:link>"));
  assert(p.includes("<g:brand>SMC</g:brand>"));
  assert(p.includes("<g:mpn>KQ2H06-00A</g:mpn>"));
  assert(p.includes("<g:condition>new</g:condition>"));
  assert(p.includes("<g:availability>in_stock</g:availability>"));
  assert(p.includes("<g:shipping><g:country>SE</g:country><g:service>Standard</g:service><g:price>850.00 SEK</g:price></g:shipping>"));
});

Deno.test("bara dagspris, bara en artikel (inte en serie) och bara med riktigt foto", () => {
  const xml = produktfilXml([
    rad({ sku: "A1" }),
    rad({ sku: "B2", pris: { ...rad().pris, dagspris: false } }),
    rad({ sku: "C3", pris: { ...rad().pris, fran: true } }),
    rad({ sku: "D4", bild: null }),
    rad({ sku: "E5", bild: "/ritningar/cylinder.svg" }),
  ], OPT);
  assertEquals(poster(xml).length, 1);
  assert(xml.includes("<g:id>A1</g:id>"));
});

Deno.test("lång ledtid är restorder med datum, inte i lager", () => {
  const p = poster(produktfilXml([rad({ leveransdagar: 45 })], OPT))[0] ?? "";
  assert(p.includes("<g:availability>backorder</g:availability>"));
  assert(p.includes("<g:availability_date>2027-02-05T00:00+0100</g:availability_date>"));
});

Deno.test("text escapas och tomma beskrivningar får namnet", () => {
  const p = poster(produktfilXml([rad({ namn: "Slang <PU> & koppling", beskrivning: "" })], OPT))[0] ?? "";
  assert(p.includes("<g:title>Slang &lt;PU&gt; &amp; koppling</g:title>"));
  assert(p.includes("<g:description>Slang &lt;PU&gt; &amp; koppling</g:description>"));
});

Deno.test("en förpackning står i titeln, så att priset inte läses som ett styckpris", () => {
  const xml = produktfilXml([rad({ pris: { ...rad().pris, forpackning: 10 } })], OPT);
  assert(/<g:title>[^<]*, förpackning om 10 st<\/g:title>/.test(xml), xml);
});
