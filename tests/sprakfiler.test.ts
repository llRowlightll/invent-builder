// Webbläsaren hämtar bara besökarens språk (src/lib/i18n.ts). Saknas en text där
// finns ingen engelska att falla tillbaka på, så alla fyra måste vara kompletta.
import { assertEquals } from "jsr:@std/assert@1";

type Gren = { [nyckel: string]: string | Gren };
const platt = (o: Gren, fore = ""): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => typeof v === "string" ? [[fore + k, v] as [string, string]] : platt(v, `${fore}${k}.`));
const las = (sprak: string) => new Map(platt(JSON.parse(Deno.readTextFileSync(new URL(`../src/locales/${sprak}.json`, import.meta.url)))));

Deno.test("språkfilerna: samma nycklar på alla språk och inga tomma texter", () => {
  const en = las("en");
  for (const sprak of ["sv", "de", "es"]) {
    const filen = las(sprak);
    assertEquals([...en.keys()].filter((k) => !filen.has(k)), [], `saknas i ${sprak}`);
    assertEquals([...filen.keys()].filter((k) => !en.has(k)), [], `bara i ${sprak}`);
    assertEquals([...filen].filter(([, v]) => !v.trim()).map(([k]) => k), [], `tomma i ${sprak}`);
  }
});

Deno.test("språkfilerna: samma {platshållare} på alla språk", () => {
  const hal = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();
  const en = las("en");
  for (const sprak of ["sv", "de", "es"]) {
    assertEquals([...las(sprak)].filter(([k, v]) => hal(v) !== hal(en.get(k) ?? "")).map(([k]) => k), [], sprak);
  }
});
