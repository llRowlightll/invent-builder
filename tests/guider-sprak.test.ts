import { assertEquals } from "jsr:@std/assert@1";
import { GUIDES, guidetext } from "../src/lib/guides.ts";
import { ORDLISTA_GUIDER } from "../src/lib/oversattningar-guider.ts";

const engelska = (v: unknown): string[] =>
  Array.isArray(v) ? v.flatMap(engelska)
  : v && typeof v === "object"
    ? (typeof (v as { en?: unknown }).en === "string" ? [(v as { en: string }).en] : Object.values(v).flatMap(engelska))
    : [];

// 1,180 (en), 1.180 (de), 1180 (es) och 0.39/0,39 ska räknas som samma tal.
const siffror = (t: string) => (t.replace(/(\d)[.,](?=\d)/g, "$1").match(/\d+/g) ?? []).sort();

Deno.test("guiderna: varje text finns på tyska och spanska", () => {
  assertEquals(engelska(GUIDES).filter((t) => !(t in ORDLISTA_GUIDER)), []);
});

Deno.test("guiderna: inga poster för texter som inte längre finns", () => {
  const finns = new Set(engelska(GUIDES));
  assertEquals(Object.keys(ORDLISTA_GUIDER).filter((t) => !finns.has(t)), []);
});

Deno.test("guiderna: samma tal på tyska och spanska som på engelska", () => {
  for (const [en, [de, es]] of Object.entries(ORDLISTA_GUIDER)) {
    assertEquals(siffror(de), siffror(en), de);
    assertEquals(siffror(es), siffror(en), es);
  }
});

Deno.test("guiderna: titeln ryms i Googles träfflista på alla språk", () => {
  for (const g of GUIDES) for (const l of ["sv", "en", "de", "es"]) {
    const titel = `${guidetext(l, g.title)} — Maskinval`;
    assertEquals(titel.length <= 62, true, `${titel.length}: ${titel}`);
  }
});
