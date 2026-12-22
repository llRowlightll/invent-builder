import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { konfigRubrik, konfigVal, tillbehorNamn } from "../src/lib/konfiguratortexter.ts";
import { dokumenttexter } from "../src/lib/dokumenttexter.ts";

/** Riktiga etiketter ur configurator_param_values, en per mönster. */
const SVENSKA = [
  "Påbyggd klämenhet",
  "Ett par typ A3 (storlek 25, 32) / C3 (storlek 50)",
  "DIN-skena för 13 stationer (längre än rampen; kräver SI-enhet)",
  "DIN-skena (ca 30 mm längre än rampen)",
  "D-M9NW, 3-tråd NPN, tvåfärgsindikering",
  "Två RST-S NC, M8-kontakt, med magneter (option)",
  "4-läges dubbel 3-portsventil, NC/NO (bara gummitätning)",
  "Pro Clean, 2 T-spår nedtill",
  "-XC11 Dubbelslag, enkel kolvstång",
  "-XB6 Värmebeständig –10…150 °C (utan magnet och givare; 50–500 mm/s)",
  "Slang ø5/32\" på andra sidan (reducering, tum)",
  "PROFIBUS DP, 32 utgångar, negativ common, D-sub (EX260-SPR5)",
  "Stegmotor med broms och pulsgivare, fläns NEMA 34, 2,2–3 Nm",
  "Kolvstångsände (rod end)",
];
const SVENSKT = /[åäö]|\b(?:med|utan|och|eller|för|bara|inte|kräver|på|en|två|ett|storlek|kabel|givare|slang|fläns)\b/i;

Deno.test("svenska valtexter blir engelska utan svenska rester", () => {
  for (const t of SVENSKA) {
    const en = konfigVal(t, "en");
    assert(!SVENSKT.test(en), `${t} → ${en}`);
  }
});

Deno.test("svenska och engelska valtexter översätts till tyska och spanska", () => {
  const eng = ["Without end cushioning", "Filter and regulator combined", "Square stainless rod", "Multi-pin (no bus)", "PPV — Adjustable both ends", "N — No cushioning"];
  for (const l of ["de", "es"]) {
    for (const t of [...SVENSKA, ...eng]) assert(konfigVal(t, l) !== t, `${l}: ${t} blev oöversatt`);
  }
  assertEquals(konfigVal("N — No cushioning", "de"), "N — ohne Dämpfung");
  assertEquals(konfigVal("Reed, NO, M8-kontakt, 0,3 m kabel", "de"), "Reed, NO, M8-Stecker, 0,3 m Kabel");
  assertEquals(konfigVal("Reed, NO, M8-kontakt, 0,3 m kabel", "es"), "Reed, NO, conector M8, 0,3 m cable");
  assertEquals(konfigVal("Reed, NO, M8-kontakt, 0,3 m kabel", "en"), "Reed, NO, M8 connector, 0.3 m cable");
});

Deno.test("koden NO är inte ordet no", () => {
  assertEquals(konfigVal("3/2 NO, sidoanslutning Ø4", "de"), "3/2 NO, seitlicher Anschluss Ø4");
});

Deno.test("svenska sidan får svenska rubriker, val och tillbehör", () => {
  assertEquals(konfigRubrik("Spindle lead", "sv"), "Spindelstigning");
  assertEquals(tillbehorNamn("Foot mounting", "sv"), "Fotfäste");
  assertEquals(tillbehorNamn("Clevis foot LBG", "sv"), "Gaffelfot LBG");
  assertEquals(konfigVal("Påbyggd klämenhet", "sv"), "Påbyggd klämenhet");
});

Deno.test("en okänd text står kvar orörd, aldrig halvöversatt", () => {
  assertEquals(konfigVal("Flurbig kolvstång", "de"), "Flurbig kolvstång");
});

Deno.test("dokumenttexterna har samma platshållare på alla språk", () => {
  const hal = (v: unknown) => [...JSON.stringify(v).matchAll(/\{\w+\}/g)].map((m) => m[0]).sort().join();
  const sv = dokumenttexter("sv");
  for (const l of ["en", "de", "es"]) {
    const x = dokumenttexter(l);
    for (const k of Object.keys(sv) as (keyof typeof sv)[]) assertEquals(hal(x[k]), hal(sv[k]), `${l}.${k}`);
  }
});
