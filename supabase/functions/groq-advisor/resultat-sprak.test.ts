/// <reference lib="deno.ns" />
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { bedomLosning, type BomRow } from "./bom-builder.ts";
import { reservsammanfattning } from "./fragor.ts";
import { EGENSKAPSNAMN, OBJEKTNAMN, tolkaKravbild } from "./kravbild.ts";
import { byggResultat } from "./resultat.ts";
import { kravnamn } from "./resultat-sprak.ts";
import { griporgansKrav, detectHazards } from "./signals.ts";

const rad = (r: Partial<BomRow> & Pick<BomRow, "sku" | "kind">): BomRow => ({ quantity: 1, role: r.sku, reason: "", ...r });
const RADER = [
  rad({ sku: "CYL", kind: "actuator", verifiering: "verifierad", kontroller: [{ krav: "x", utfall: "uppfyllt", text: "" }] }),
  rad({ sku: "VENTIL", kind: "valve", verifiering: "underlag_saknas", kontroller: [{ krav: "x", utfall: "underlag_saknas", text: "" }] }),
  rad({ sku: "FRL", kind: "frl", verifiering: "ej_tillampligt" }),
  rad({ sku: "SPECIFY", kind: "sensor", verifiering: "kraver_verifiering" }),
];

type Extra = Partial<Parameters<typeof byggResultat>[0]>;
function resultat(text: string, locale: string, extra: Extra = {}, rader = RADER) {
  const h = detectHazards(text, {}, locale);
  const g = extra.primaryCategory === "gripper" || extra.primaryCategory === "vacuum" ? griporgansKrav(extra.primaryCategory, h) : undefined;
  return byggResultat({
    locale, kravbild: tolkaKravbild(text), rows: rader, primarySku: "CYL", isElectric: false,
    kraftkrav: h.kraftkrav, griporgan: g, dom: bedomLosning(rader), ...extra,
  });
}

const ENGELSKA = /(?<![\w-])(the|and|with|from|for|not|of|is|are|required|requires|rows|checks|force|stroke|pressure|motion|grip|missing|open|stated|load|mass|speed|cylinder|valve|rule|machine|product|supply|actuator|environment|air)(?![\w-])/i;
const SVENSKA = /[åÅ]|(?<![\wäöüáéíóúñ])(och|är|inte|för|med|som|ej|saknas|krav|rader|slag|tryck|rörelse|maskinen|angiven)(?![\wäöüáéíóúñ])/i;
// Kundens egna ord och artikelnamn är undantagna: ingen av texterna innehåller dem.
const TEXTER: Record<"de" | "es", string[]> = {
  de: [
    "Kartons 12 kg 300 mm seitlich schieben, 25 mal pro Minute, rund um die Uhr, staubige Umgebung, 6 bar, vorhandene Steuerung Siemens S7-1200",
    "Heben einer 40 kg Last 400 mm senkrecht, Personen darunter, 6 bar, 24 V DC",
    "Zylinder, 100 mm Hub, 500 N",
    "Etwas soll sich bewegen",
  ],
  es: [
    "Empujar cajas de 12 kg 300 mm lateralmente, 25 veces por minuto, 24 horas al día, ambiente polvoriento, 6 bar, PLC Siemens S7-1200",
    "Elevar una carga de 40 kg 400 mm en vertical, personas debajo, 6 bar, 24 V DC",
    "Cilindro, carrera 100 mm, 500 N",
    "Algo debe moverse",
  ],
};
const VARIANTER: Extra[] = [
  {}, { isElectric: true }, { primaryCategory: "gripper" }, { primaryCategory: "gripper", primaryName: "Electric Gripper" },
  { primaryCategory: "vacuum" }, { primaryCategory: "vacuum", primaryName: "Ejector" }, { primaryCategory: "shock-absorber" },
];

Deno.test("lösningsförklaringen är helt på tyska respektive spanska", () => {
  for (const locale of ["de", "es"] as const) {
    for (const text of TEXTER[locale]) for (const extra of VARIANTER) {
      const r = resultat(text, locale, extra);
      const allt = [r.titel, r.princip, r.text, ...r.oppnaPunkter, ...r.berakningar.flatMap((b) => [b.namn, b.metod, ...b.saknas])]
        .join("\n").replace(/\((?:Electric Gripper|Ejector)\)/g, "");
      assert(!ENGELSKA.test(allt), `${locale} engelska "${allt.match(ENGELSKA)?.[0]}": ${allt}`);
      assert(!SVENSKA.test(allt), `${locale} svenska "${allt.match(SVENSKA)?.[0]}": ${allt}`);
    }
  }
});

Deno.test("sorteringens cykeltid och luckor finns på tyska och spanska", async () => {
  const { SORTERING } = await import("./fixtur-sortering.ts");
  for (const locale of ["de", "es"]) {
    const r = resultat(SORTERING, locale);
    for (const t of [r.titel, ...r.berakningar.flatMap((b) => [b.namn, ...b.saknas]), ...r.oppnaPunkter]) {
      assert(!ENGELSKA.test(t) && !SVENSKA.test(t), `${locale}: ${t}`);
    }
  }
});

Deno.test("förkortningar och modellnamn behåller sina versaler på alla språk", () => {
  const fall: Array<[string, RegExp, RegExp]> = [
    ["Lyft 10 kg 200 mm med Siemens S7-1200", /S7-1200/, /s7-1200|plc[- ]mod/],
    ["ATEX-miljö, tryck 3 kg 50 mm", /ATEX/, /aTEX/],
    ["Tryck 100 mm, 500 N, säkerhetsfunktion PL d", /PL d/, /pL d/],
  ];
  for (const locale of ["sv", "en", "de", "es"]) for (const [text, ska, inte] of fall) {
    const t = resultat(text, locale).text;
    assert(ska.test(t), `${locale}: ${t}`);
    assert(!inte.test(t), `${locale}: ${t}`);
  }
});

Deno.test("tyska adjektiv ur beskrivningen visas i grundform", () => {
  for (const [text, ska] of [["Schieben 5 kg, staubige Umgebung", "staubig"], ["Schieben 5 kg in feuchter Umgebung", "feucht"], ["Schieben 5 kg in trockenem Raum", "trocken"]]) {
    assertEquals(tolkaKravbild(text).krav.find((k) => k.egenskap === "miljo")?.text, ska);
  }
});

Deno.test("varje kravnamn och lucka har tyska och spanska", () => {
  for (const [, en] of [...Object.values(EGENSKAPSNAMN), ...Object.values(OBJEKTNAMN)]) {
    for (const l of ["de", "es"]) assert(kravnamn(en, l) !== undefined, `${l}: ${en}`);
  }
});

Deno.test("ingressen till följdfrågorna följer sidans språk", () => {
  for (const t of ["Zylinder 500 N", "Magnetventil 5/2", "Sensor M8", "Schlauch 8 mm", "Wartungseinheit G1/4", "Elektrische Achse 500 mm", "Schwenkantrieb 90 Grad"]) {
    for (const l of ["de", "es"]) assert(!ENGELSKA.test(reservsammanfattning(t, l)) && !/questions/.test(reservsammanfattning(t, l)), reservsammanfattning(t, l));
  }
});
