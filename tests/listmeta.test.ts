// Kategori- och fabrikatsidorna får inte lova pris eller direkt beställning där
// ingen artikel har pris (2027-01-02: "beställ direkt online" stod på alla).
import { assert, assertEquals } from "jsr:@std/assert@1";
import { kategoriRubrik, kategoriSok, kategoriText } from "../src/lib/kategoritexter.ts";
import { listfakta, listmeta, listrubrik } from "../src/lib/listmeta.ts";
import { BESKRIVNING_MAX, TITEL_MAX } from "../src/lib/metatext.ts";

const SPRAK = ["sv", "en", "de", "es"];
const art = (sku: string, brand: string, slug: string) => ({ sku, brand: { name: brand }, category: { slug } });
const KATALOG = [
  ...Array.from({ length: 6 }, (_, i) => art(`C${i}`, "SMC", "cylinder")), art("C9", "Festo", "cylinder"),
  art("V1", "Festo", "valve"), art("V2", "Festo", "valve"), art("V3", "SMC", "valve"),
];
const PRIS = { C0: { pris: 1564, fran: false }, C1: { pris: 285, fran: false }, C2: { pris: 90, fran: true } };
const kat = (slug: string, l: string) => ({ rubrik: kategoriRubrik(slug, l)!, sok: kategoriSok(slug, l)!, text: kategoriText(slug, l)! });
const meta = (l: string, slug: string | null, fabrikat: string | null) => listmeta(
  l, slug ? kat(slug, l) : null, fabrikat,
  listfakta(KATALOG.filter((a) => (!slug || a.category.slug === slug) && (!fabrikat || a.brand.name === fabrikat)), PRIS),
  (k) => kategoriRubrik(k, l),
);

Deno.test("listfakta: från-pris på en serie räknas inte, flest artiklar först", () => {
  assertEquals(listfakta(KATALOG, PRIS), { antal: 10, medPris: 2, lagst: 285, fabrikat: ["SMC", "Festo"], kategorier: ["cylinder", "valve"] });
  assertEquals(listfakta([], PRIS), { antal: 0, medPris: 0, lagst: null, fabrikat: [], kategorier: [] });
});

Deno.test("listmeta: med pris", () => {
  const c = meta("sv", "cylinder", null);
  assertEquals(c.titel, "Pneumatikcylindrar — priser, mått & leveranstid | Maskinval");
  assert(c.beskrivning.startsWith("7 artiklar från SMC och Festo, 2 med pris från 285 kr exkl. moms."), c.beskrivning);
  const s = meta("sv", "cylinder", "SMC");
  assertEquals(s.titel, "SMC cylindrar — priser, mått & leveranstid | Maskinval");
  assertEquals(s.beskrivning, "6 cylindrar från SMC, 2 med pris från 285 kr exkl. moms. Jämför mått och leveranstid och beställ direkt.");
});

Deno.test("listmeta: utan pris lovas offert, aldrig köp eller beställning", () => {
  const ord = /beställ|\bköp\b|order direct|\bbuy\b|kaufen|bestellen|comprar|pedido|\bpris från|prices from|Preis ab|precio desde/i;
  for (const l of SPRAK) for (const [slug, fabrikat] of [["valve", null], ["valve", "Festo"], [null, "Festo"]] as const) {
    const m = meta(l, slug, fabrikat);
    for (const t of [m.titel, m.beskrivning, m.ingress]) assert(!ord.test(t), `${l} ${slug} ${fabrikat}: ${t}`);
  }
  assertEquals(meta("sv", "valve", "Festo").beskrivning, "2 ventiler från Festo. Jämför mått och data och få pris i offert inom 1–2 arbetsdagar.");
  assertEquals(meta("sv", null, "Festo").ingress, "3 artiklar från Festo: ventiler och cylindrar. Jämför mått och data och få pris i offert inom 1–2 arbetsdagar.");
});

Deno.test("listmeta: bara svenska säger beställ direkt -- andra länder får frakten i en offert", () => {
  for (const l of ["en", "de", "es"]) for (const f of ["SMC", null]) {
    assert(!/order direct|direkt bestell|haga su pedido/i.test(meta(l, "cylinder", f).beskrivning));
  }
});

Deno.test("listmeta: fabrikatens sidor", () => {
  assertEquals(SPRAK.map((l) => meta(l, null, "Festo").titel), [
    "Festo pneumatik — jämför mått & begär offert | Maskinval", "Festo pneumatics — compare sizes & get a quote | Maskinval",
    "Festo Pneumatik — Maße vergleichen & Angebot | Maskinval", "Neumática Festo — compare medidas y pida oferta | Maskinval",
  ]);
  const servo = listmeta("sv", null, "Bosch Rexroth", listfakta([art("M1", "Bosch Rexroth", "servo-motor")], {}), (k) => kategoriRubrik(k, "sv"));
  assertEquals(servo.titel, "Bosch Rexroth — komponenter för industriell automation | Maskinval");
});

Deno.test("listmeta: fler än fem fabrikat får m.fl.", () => {
  const sju = ["A", "B", "C", "D", "E", "F", "G"].map((b) => art(`X${b}`, b, "cylinder"));
  const m = (l: string) => listmeta(l, kat("cylinder", l), null, listfakta(sju, {}), () => null).beskrivning;
  assert(m("sv").startsWith("7 artiklar från A, B, C, D, E m.fl., pris i offert"), m("sv"));
  assert(m("en").startsWith("7 articles from A, B, C, D, E and more, quoted"), m("en"));
});

Deno.test("listmeta: ett pris bland många räcker inte för att lova priser", () => {
  const manga = Array.from({ length: 25 }, (_, i) => art(`T${i}`, "SMC", "valve-terminal"));
  const m = listmeta("sv", kat("valve-terminal", "sv"), null, listfakta(manga, { T0: { pris: 9000, fran: false } }), () => null);
  assertEquals(m.titel, "Ventilöar & ventilramper — jämför mått & begär offert | Maskinval");
  assert(m.beskrivning.startsWith("25 artiklar från SMC, pris i offert inom 1–2 arbetsdagar."), m.beskrivning);
});

Deno.test("listmeta: ryms i sökresultatet för alla kategorier på alla språk", () => {
  for (const l of SPRAK) for (const slug of ["cylinder", "valve", "fitting", "frl", "sensor", "electric-actuator", "flow-control", "shock-absorber", "servo-drive", "controller"]) {
    const fall: Record<string, { pris: number; fran: boolean }>[] = [{}, { X0: { pris: 285, fran: false } }];
    for (const priser of fall) for (const f of [null, "Bosch Rexroth"]) {
      const m = listmeta(l, kat(slug, l), f, listfakta([art("X0", "Bosch Rexroth", slug), art("X1", "Metal Work", slug)], priser), () => null);
      assert(m.titel.length <= TITEL_MAX, `${m.titel.length}: ${m.titel}`);
      assert(m.beskrivning.length <= BESKRIVNING_MAX, m.beskrivning);
    }
  }
});

Deno.test("listrubrik: fabrikatet syns i rubriken", () => {
  const r = (l: string, slug: string | null, f: string | null) => listrubrik(l, slug ? kat(slug, l) : null, f);
  assertEquals(SPRAK.map((l) => r(l, "valve", "Festo")), ["Ventiler från Festo", "Festo valves", "Ventile von Festo", "Válvulas de Festo"]);
  assertEquals(SPRAK.map((l) => r(l, null, "SMC")), ["Produkter från SMC", "SMC products", "Produkte von SMC", "Productos de SMC"]);
  assertEquals([r("sv", "cylinder", null), r("sv", null, null)], ["Pneumatikcylindrar", null]);
});
