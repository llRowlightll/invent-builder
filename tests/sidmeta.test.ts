import { assert, assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { SIDNAMN, sidMeta, sidtext } from "../src/lib/sidmeta.ts";

Deno.test("sidmeta: varje sida har egen titel och beskrivning på alla fyra språk", () => {
  for (const s of SIDNAMN) {
    const titlar = ["sv", "en", "de", "es"].map((l) => sidtext(s, l)[0]);
    assert(titlar.every((t) => t.length > 0 && t.length <= 62), `${s}: ${titlar}`);
    assertEquals(new Set(["sv", "en", "de", "es"].map((l) => sidtext(s, l)[1])).size, 4, s);
    for (const l of ["sv", "en", "de", "es"]) assert(sidtext(s, l)[1].length <= 175, `${s} ${l} ${sidtext(s, l)[1].length}`);
  }
});

Deno.test("sidmeta: verktygssidor indexeras inte, innehållssidor får kanonisk adress", () => {
  const robots = (s: Parameters<typeof sidMeta>[0]) => sidMeta(s, "de").meta.find((m) => "name" in m && m.name === "robots");
  assert(robots("login")); assert(robots("shopping-list")); assert(robots("kontakt"));
  assertEquals(robots("terms"), undefined);
  assertEquals((sidMeta("terms", "de").links[0] as { href: string }).href, "https://maskinval.se/de/terms");
  assertEquals(sidMeta("login", "de").links.length, 0);
});
