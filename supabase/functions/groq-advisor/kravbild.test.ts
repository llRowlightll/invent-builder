/// <reference lib="deno.ns" />
import { assert, assertEquals } from "jsr:@std/assert@^1";
import { delaSvar, hastighetensFormal, hastighetensObjekt, kravetsVarde, tolkaKravbild, type Kravbild } from "./kravbild.ts";

import { SORTERING } from "./fixtur-sortering.ts";

const hitta = (kb: Kravbild, objekt: string, egenskap: string) => kb.krav.filter((k) => k.objektId === objekt && k.egenskap === egenskap);
const ett = (kb: Kravbild, objekt: string, egenskap: string) => {
  const k = hitta(kb, objekt, egenskap);
  assertEquals(k.length, 1, `${objekt}.${egenskap}: ${JSON.stringify(k)}`);
  return k[0];
};

Deno.test("sortering: bandets hastighet är bandets, och utskjutarens är okänd", () => {
  const kb = tolkaKravbild(SORTERING);
  assertEquals(kb.tillampning, "sortering_utskjutning");
  const band = ett(kb, "transportband", "hastighet");
  assertEquals(band.varde, 0.25);
  assertEquals(band.enhet, "m/s");
  assertEquals(hitta(kb, "aktuator", "hastighet"), []);
  assert(kb.saknas.some((s) => s.id === "saknas-utskjutarhastighet"));
  // Ingen fråga om vilken del 0,25 m/s gäller: meningen säger det.
  assertEquals(kb.osakra.filter((o) => o.kravId.startsWith("krav-hastighet")), []);
});

Deno.test("sortering: massintervallet bevaras och maxvärdet är ett eget härlett lastfall", () => {
  const kb = tolkaKravbild(SORTERING);
  const massa = ett(kb, "produkt", "massa");
  assertEquals(massa.intervall, { min: 0.5, max: 3 });
  assertEquals(kravetsVarde(massa), "0,5–3 kg");
  const dim = ett(kb, "produkt", "dimensionerande_massa");
  assertEquals(dim.varde, 3);
  assertEquals(dim.ursprung, "berakning");
  assertEquals(dim.kalla.utdrag, massa.id);
});

Deno.test("sortering: hela den förväntade kravbilden finns, med enheter", () => {
  const kb = tolkaKravbild(SORTERING);
  assertEquals(kravetsVarde(ett(kb, "produkt", "matt")), "upp till 300 × 200 × 150 mm");
  const flode = ett(kb, "produkt", "flode");
  assertEquals([flode.varde, flode.enhet, flode.grans], [15, "st/min", "max"]);
  assertEquals(kravetsVarde(flode), "upp till 15 st/min");
  assertEquals(ett(kb, "produkt", "sidoforflyttning").varde, 350);
  assertEquals(hitta(kb, "aktuator", "slaglangd"), []);
  assertEquals(ett(kb, "produkt", "avstand").text, "Varierande");
  assertEquals(ett(kb, "kontrollstation", "signal").text, "Signal för utsortering");
  assertEquals(ett(kb, "produkt", "hantering").text, "Utan att välta eller skadas");
  assertEquals(ett(kb, "matning", "tryck").varde, 6);
  assertEquals(ett(kb, "matning", "spanning").text, "24 V DC");
  assertEquals(ett(kb, "styrsystem", "befintlig").text, "Befintligt styrsystem");
  assertEquals(ett(kb, "styrsystem", "io").text, "Digitala I/O");
  assertEquals([ett(kb, "maskin", "drifttid").varde, ett(kb, "maskin", "drifttid").enhet], [16, "h/dag"]);
  assertEquals(ett(kb, "maskin", "miljo").text, "torr, lätt damm");
  assert(kb.objekt.some((o) => o.typ === "mottagning"));
});

Deno.test("sortering: de okända uppgifterna listas och fylls inte med påhittade värden", () => {
  const kb = tolkaKravbild(SORTERING);
  const ids = kb.saknas.map((s) => s.id);
  for (const id of [
    "saknas-utskjutarhastighet", "saknas-rorelseprofil", "saknas-cykeltid", "saknas-minsta-avstand",
    "saknas-utsorteringar-i-foljd", "saknas-plc-modell", "saknas-signaladresser", "saknas-produktdetektering",
    "saknas-blockerad-mottagning",
  ]) assert(ids.includes(id), `saknas: ${id}`);
  // Inget krav för de okända storheterna.
  for (const [o, e] of [["aktuator", "hastighet"], ["aktuator", "cykeltid"], ["styrsystem", "modell"]]) {
    assertEquals(hitta(kb, o, e), [], `${o}.${e}`);
  }
  // Varje saknad uppgift säger varför den behövs.
  assert(kb.saknas.every((s) => s.varfor.sv.length > 20));
});

Deno.test("sortering: 350 mm är en osäker tolkning som användaren avgör", () => {
  const kb = tolkaKravbild(SORTERING);
  const t = kb.osakra.find((o) => o.kravId === "krav-produkt-sidoforflyttning");
  assert(t, JSON.stringify(kb.osakra));
  assertEquals(t.forval, "sidoforflyttning");
  assertEquals(t.alternativ.map((a) => a.id), ["sidoforflyttning", "slaglangd"]);
  // Användaren säger att det är slaglängden.
  const kb2 = tolkaKravbild(SORTERING, {}, { "tolkning-krav-produkt-sidoforflyttning": "slaglangd" });
  assertEquals(hitta(kb2, "produkt", "sidoforflyttning"), []);
  assertEquals(ett(kb2, "aktuator", "slaglangd").bekraftelse, "bekraftat");
  assertEquals(kb2.osakra.filter((o) => o.kravId === "krav-produkt-sidoforflyttning"), []);
});

Deno.test("tolkningen är systemets: ej bekräftad tills användaren bekräftar", () => {
  const kb = tolkaKravbild(SORTERING);
  assert(kb.krav.every((k) => k.bekraftelse === "ej_bekraftat"));
  assert(kb.krav.filter((k) => k.kalla.typ === "beskrivning").every((k) => k.ursprung === "anvandare"));
  const alla = tolkaKravbild(SORTERING, {}, { alla: "bekraftat" });
  assert(alla.krav.every((k) => k.bekraftelse === "bekraftat"));
  const avvisad = tolkaKravbild(SORTERING, {}, { "krav-maskin-miljo": "avvisat" });
  assertEquals(ett(avvisad, "maskin", "miljo").bekraftelse, "avvisat");
});

Deno.test("hastigheten knyts till föremålet närmast före talet i meningen", () => {
  // Regressionssvitens T1: ordet transportband finns, men 400 mm/s hör till slaget.
  const t1 = "Horisontell cylinder knuffar 12kg kartonger på transportband, stroke 200mm, 400mm/s, 6 bar";
  assertEquals(hastighetensFormal(t1, t1.indexOf("400mm/s")), "aktuator");
  const kb1 = tolkaKravbild(t1);
  assertEquals(ett(kb1, "aktuator", "hastighet").varde, 0.4);
  assertEquals(ett(kb1, "aktuator", "slaglangd").varde, 200);
  // Geminis fall: "minst 1 m/s" efter slaglängden.
  const gemini = "Horisontell förflyttning av en last på 80 kg, slaglängd 2000 mm, minst 1 m/s, noggrannhet ±0,1 mm.";
  const kb2 = tolkaKravbild(gemini);
  const v = ett(kb2, "aktuator", "hastighet");
  assertEquals([v.varde, v.grans], [1, "minst"]);
  assertEquals(ett(kb2, "aktuator", "noggrannhet").varde, 0.1);
  // Bandet efter talet.
  const efter = "Lådorna kommer i 0,3 m/s på bandet.";
  assertEquals(hastighetensFormal(efter, efter.indexOf("0,3")), "produkt");
});

Deno.test("en hastighet utan föremål blir en fråga, inte en tyst tilldelning", () => {
  const kb = tolkaKravbild("Vi behöver 0,8 m/s.");
  const t = kb.osakra.find((o) => o.kravId.startsWith("krav-hastighet"));
  assert(t);
  assertEquals(t.alternativ.map((a) => a.id), ["aktuator", "transportband"]);
  // Användaren avgör: det är bandet.
  const kb2 = tolkaKravbild("Vi behöver 0,8 m/s.", {}, { [t.id]: "transportband" });
  assertEquals(kb2.osakra, []);
  assertEquals(ett(kb2, "transportband", "hastighet").varde, 0.8);
  assertEquals(hitta(kb2, "aktuator", "hastighet"), []);
});

Deno.test("svaren följer med med frågans id som källa; 'Vet inte' blir en lucka", () => {
  const kb = tolkaKravbild("Lyfta lådor", { last_kg: "12", slaglangd_mm: "300", styrning: "Ventilterminal", hastighet: "Vet inte" });
  const massa = ett(kb, "produkt", "massa");
  assertEquals([massa.varde, massa.kalla.typ, massa.kalla.svarId], [12, "svar", "last_kg"]);
  assertEquals(ett(kb, "aktuator", "slaglangd").varde, 300);
  assertEquals(kb.krav.find((k) => k.kalla.svarId === "styrning")?.text, "Ventilterminal");
  assertEquals(hitta(kb, "aktuator", "hastighet"), []);
  const intervall = tolkaKravbild("Lyfta lådor", { last_kg: "5–20" });
  assertEquals(ett(intervall, "produkt", "massa").intervall, { min: 5, max: 20 });
});

Deno.test("delaSvar håller tolkningsbesluten borta från detektorernas text", () => {
  const { svar, tolkning } = delaSvar({ last_kg: "3", "tolkning:tolkning-krav-hastighet-0_8": "transportband", "tolkning:alla": "bekraftat" });
  assertEquals(svar, { last_kg: "3" });
  assertEquals(tolkning, { "tolkning-krav-hastighet-0_8": "transportband", alla: "bekraftat" });
});

Deno.test("mått, flöde och slaglängd blandas inte ihop", () => {
  const kb = tolkaKravbild("Cylinder 150mm stroke, hastighet 1200mm/s, 30 cykler per minut, detaljen är 100 x 50 mm.");
  assertEquals(ett(kb, "aktuator", "slaglangd").varde, 150);
  assertEquals(ett(kb, "aktuator", "hastighet").varde, 1.2);
  assertEquals(ett(kb, "aktuator", "takt").varde, 30);
  assertEquals(ett(kb, "produkt", "matt").text, "100 × 50");
});

Deno.test("sorteringsfrågornas svar fyller kravbilden och tar bort luckorna", () => {
  const kb = tolkaKravbild(SORTERING, {
    band_vid_utskjutning: "Bandet går hela tiden", utskjutningstid_s: "1,2", minsta_avstand_mm: "150",
    utsorteringar_i_foljd: "Ja, två i följd", rorlig_massa_kg: "Vet inte",
  });
  assertEquals(ett(kb, "transportband", "vid_utskjutning").text, "Bandet går hela tiden");
  assertEquals(ett(kb, "aktuator", "cykeltid").varde, 1.2);
  assertEquals(ett(kb, "produkt", "minsta_avstand").varde, 150);
  assertEquals(ett(kb, "produkt", "utsorteringar_i_foljd").text, "Ja, två i följd");
  assertEquals(hitta(kb, "aktuator", "rorlig_massa"), []);
  const ids = kb.saknas.map((s) => s.id);
  for (const borta of ["saknas-utskjutarhastighet", "saknas-cykeltid", "saknas-minsta-avstand", "saknas-utsorteringar-i-foljd"]) {
    assert(!ids.includes(borta), borta);
  }
  // Programfrågorna står kvar som luckor för PLC-delen.
  for (const kvar of ["saknas-produktdetektering", "saknas-blockerad-mottagning", "saknas-plc-modell"]) assert(ids.includes(kvar), kvar);
});

Deno.test("riktning, säkerhetskrav, temperatur, cykeltid och sammansatt damm läses", () => {
  const kb = tolkaKravbild("Lyfta lådor 12 kg, cykeltid 4 s, upp till 60 °C. Nödstopp krävs. Miljö med aluminiumdamm.");
  assertEquals(ett(kb, "aktuator", "riktning").text, "Lodrät (lyft)");
  assertEquals(ett(kb, "maskin", "sakerhet").text, "Säkerhetsfunktion nämnd");
  assertEquals([ett(kb, "maskin", "temperatur").varde, ett(kb, "maskin", "temperatur").enhet], [60, "°C"]);
  assertEquals(ett(kb, "aktuator", "cykeltid").varde, 4);
  assertEquals(ett(kb, "maskin", "miljo").text, "aluminiumdamm");
  assertEquals(ett(tolkaKravbild("Krav PLd på lyftet."), "maskin", "sakerhet").text, "PL d");
  assertEquals(ett(tolkaKravbild("Säkerhetsfunktionen ska klara SIL 2."), "maskin", "sakerhet").text, "SIL 2");
  // "PLC" är ett styrsystem, inget säkerhetskrav (lådsorteringen: "befintlig PLC").
  assertEquals(hitta(tolkaKravbild("Vi har en befintlig PLC med digitala I/O."), "maskin", "sakerhet"), []);
  assertEquals(hitta(tolkaKravbild(SORTERING), "maskin", "sakerhet"), []);
  assertEquals(hitta(tolkaKravbild("Dammfri miljö."), "maskin", "miljo"), []);
  // Sorteringen är vågrät.
  assertEquals(ett(tolkaKravbild(SORTERING), "aktuator", "riktning").text, "Vågrät");
  assertEquals(kravetsVarde(ett(tolkaKravbild("Noggrannhet ±0,1 mm."), "aktuator", "noggrannhet")), "±0,1 mm");
});

Deno.test("en hastighet vid ett produktord är aktuatorns när meningen inte nämner bandet", () => {
  // Sajtkritikens fynd 2026-10-13: Fas A gjorde de här till bandets, och motorn tappade dem.
  const fall: Array<[string, string, string]> = [
    ["Skjuta paket 5 kg 300 mm med 0,8 m/s", "0,8", "aktuator"],
    ["cylindern ska skjuta 25 kilos lådor 0,5m sidledes med 0.3m/s", "0.3", "aktuator"],
    ["Pick and place 0.2 kg parts, 3 positions, 1.5 m/s, cleanroom", "1.5", "aktuator"],
    ["Lådorna kommer i 0,3 m/s på bandet. En cylinder skjuter ut dem.", "0,3", "transportband"],
    // Bandet nämns i en annan mening och meningen saknar rörelseord: bandets.
    ["Ett transportband matar fram detaljerna. Detaljerna 0,2 m/s.", "0,2", "transportband"],
  ];
  for (const [text, tal, vantat] of fall) {
    assertEquals(hastighetensObjekt(text, text.indexOf(tal)), vantat, text);
    const kb = tolkaKravbild(text);
    assertEquals(kb.krav.find((k) => k.egenskap === "hastighet")?.objektId, vantat, text);
    // Fortfarande en fråga: systemet gissar, användaren avgör.
    assertEquals(kb.osakra.find((o) => o.kravId.startsWith("krav-hastighet"))?.forval, vantat, text);
  }
});

// ── Lyft, personal och enheter (sajtkritiken 2026-11-11) ────────────────────
import { langderITexten, personalUnderLasten, slagKravId } from "./kravbild.ts";
import { extractLoadKg, extractMinStroke } from "./signals.ts";

Deno.test("lyfthöjden syns som slaglängd, och motorn räknar med samma tal", () => {
  const fall: Array<[string, number]> = [
    ["Lyfta lådor 40 kg vertikalt 400 mm", 400],
    ["Cylindern ska lyfta en lucka 250 mm uppåt", 250],
    ["Höja bordet 30 mm", 30],
    ["Sänka plattan 120 mm, 6 bar", 120],
    ["Lift a 20 kg part 300 mm vertically", 300],
    ["Lyftet är 40 cm", 400],
    ["Lyfta 0,5 m", 500],
    ["Slaglängden är ca 200 mm", 200],
    // Nattestet 2026-11-19: "högre" lästes som lådans höjd.
    ["Lyfta lådor på 25 kg från ett transportband upp till en hylla 600 mm högre", 600],
  ];
  for (const [text, mm] of fall) {
    const kb = tolkaKravbild(text);
    const slag = ett(kb, "aktuator", "slaglangd");
    assertEquals(slag.varde, mm, text);
    assertEquals(extractMinStroke({}, text), mm, text);
    assertEquals(kb.osakra.filter((o) => o.kravId.startsWith("krav-slag")), [], text);
  }
});

Deno.test("mått och avstånd blir aldrig en slaglängd", () => {
  const fall: Array<[string, number]> = [
    ["Lådor 400 mm långa ska lyftas 200 mm", 200],
    ["Avstånd 150 mm mellan lådorna, skjuta 300 mm i sidled", 300],
    ["Paketen har en bredd av 350 mm och ska lyftas 120 mm", 120],
    ["Ø63 mm cylinder, slag 160 mm", 160],
    ["Lådorna är 600 mm höga, slag 250 mm", 250],
  ];
  for (const [text, mm] of fall) {
    assertEquals(extractMinStroke({}, text), mm, text);
    const kb = tolkaKravbild(text);
    // Sidled är produktens förflyttning (en fråga om slaget), annars slaget.
    const k = hitta(kb, "aktuator", "slaglangd").concat(hitta(kb, "produkt", "sidoforflyttning"));
    assertEquals(k.map((x) => x.varde), [mm], text);
  }
  // "Lucka" är också en dörr som lyfts.
  assertEquals(extractMinStroke({}, "Cylindern ska lyfta en lucka 250 mm uppåt"), 250);
  const kb = tolkaKravbild("Minsta avstånd 150 mm mellan lådorna");
  assertEquals(ett(kb, "produkt", "minsta_avstand").varde, 150);
  assertEquals(hitta(kb, "aktuator", "slaglangd"), []);
  assertEquals(extractMinStroke({}, "Minsta avstånd 150 mm mellan lådorna"), 0);
  // En borrning är varken produktens mått eller ett slag.
  assertEquals(langderITexten("Ø50 mm"), []);
});

Deno.test("ett mått utan rörelseord är en synlig gissning som användaren avgör", () => {
  const text = "Kartong 400 mm, 5 kg";
  const kb = tolkaKravbild(text);
  const slag = ett(kb, "aktuator", "slaglangd");
  assertEquals([slag.varde, slag.ursprung, slag.id], [400, "antagande", slagKravId(400)]);
  assert(kb.osakra.some((o) => o.kravId === slagKravId(400)));
  assertEquals(extractMinStroke({}, text), 400);
  // "Nej, ett mått": motorn släpper talet och panelen stryker det.
  const beslut = { [`tolkning-${slagKravId(400)}`]: "inte_slag" };
  assertEquals(extractMinStroke({}, text, beslut), 0);
  assertEquals(ett(tolkaKravbild(text, {}, beslut), "aktuator", "slaglangd").bekraftelse, "avvisat");
  // Ett svar på slagfrågan gäller i stället för gissningen.
  const medSvar = tolkaKravbild(text, { slaglangd_mm: "150" });
  assertEquals(hitta(medSvar, "aktuator", "slaglangd").map((k) => k.varde), [150]);
});

Deno.test("personal under lasten står som säkerhetskrav", () => {
  for (const text of [
    "Lyfta lådor 50 kg med gripdon, personal arbetar under lasten",
    "Operatören står ibland under lyftet",
    "People work underneath the load",
    "Under lasten går personal",
    "Vertikal lyft av 40 kg, 300 mm slag, personal arbetar ibland under lasten.",
    "Mitarbeiter stehen manchmal unter der Last",
    "Hay operarios trabajando debajo de la carga",
  ]) {
    assert(personalUnderLasten(text), text);
    const kb = tolkaKravbild(text);
    assert(hitta(kb, "maskin", "sakerhet").some((k) => k.text === "Personal under lasten: lasten får inte falla"), text);
  }
  for (const text of ["Personalen lastar lådorna", "Under drift ska ingen personal vara i cellen", "Lasten under 5 kg", "Personal belädt die Maschine unter 5 kg", "Las personas cargan menos de 5 kg"]) {
    assert(!personalUnderLasten(text), text);
  }
});

Deno.test("kilo, ton och tryckintervall läses", () => {
  assertEquals(ett(tolkaKravbild("Skjuta 25 kilos lådor"), "produkt", "massa").varde, 25);
  assertEquals(ett(tolkaKravbild("Lyfta 1,5 ton"), "produkt", "massa").varde, 1500);
  assertEquals(ett(tolkaKravbild("Detaljer 500 gram"), "produkt", "massa").varde, 0.5);
  assertEquals(ett(tolkaKravbild("Lådor 2–5 kilo"), "produkt", "massa").intervall, { min: 2, max: 5 });
  assertEquals(extractLoadKg("cylindern ska skjuta 25 kilos lådor", {}), 25);
  assertEquals(extractLoadKg("lyfta 1,5 ton", {}), 1500);
  assertEquals(extractLoadKg("gripkraft 50 kgf", {}), 0);
  const tryck = ett(tolkaKravbild("Nätet håller 6–8 bar"), "matning", "tryck");
  assertEquals([tryck.intervall, tryck.varde], [{ min: 6, max: 8 }, 6]);
  assertEquals(kravetsVarde(tryck), "6–8 bar");
  assertEquals(ett(tolkaKravbild("Tryck 6 bar"), "matning", "tryck").varde, 6);
});

Deno.test("med ett uttryckligt lyft är ett mått utan rörelseord bara ett mått", () => {
  const text = "Lyfta lådor 40 kilo vertikalt 400 mm. Kartong 350 mm.";
  const kb = tolkaKravbild(text);
  assertEquals(hitta(kb, "aktuator", "slaglangd").map((k) => k.varde), [400]);
  assertEquals(ett(kb, "produkt", "matt").varde, 350);
  assertEquals(kb.osakra.filter((o) => o.kravId.startsWith("krav-slag")), []);
  assertEquals(extractMinStroke({}, text), 400);
});

// Kundgranskningen 2026-11-13: personornas egna ord som tolkningen missade.
Deno.test("massa per styck, talord och gram nära 'väger' läses", () => {
  const massa = (t: string) => tolkaKravbild(t).krav.filter((k) => k.objektId === "produkt" && k.egenskap === "massa").map((k) => k.varde);
  assertEquals(massa("flaskor 1kg/st från bandet"), [1]);
  assertEquals(massa("ca 1 kg/flaska, 30 st/min"), [1]);
  assertEquals(massa("flaskorna väger ett kilo"), [1]);
  assertEquals(massa("lådan väger en halv kilo"), [0.5]);
  assertEquals(massa("flaskorna väger 800g"), [0.8]);
  // Oförändrat: kg/m är ingen massa, och G1/4 är en gänga.
  assertEquals(massa("profilen väger 5 kg/m"), []);
  assertEquals(massa("anslutning G1/4, 6 bar"), []);
});

Deno.test("takt med vilket ord som helst före /min läses, men inte en fart", () => {
  const flode = (t: string) => tolkaKravbild(t).krav.filter((k) => k.egenskap === "flode" || k.egenskap === "takt").map((k) => `${k.varde} ${k.enhet}`);
  assertEquals(flode("30 flaskor/min"), ["30 st/min"]);
  assertEquals(flode("30 flaskor per minut"), ["30 st/min"]);
  assertEquals(flode("typ 30 st i minuten"), ["30 st/min"]);
  assertEquals(flode("30 pcs/min"), ["30 st/min"]);
  assertEquals(flode("30 bottles per minute"), ["30 st/min"]);
  assertEquals(flode("40 cykler/min"), ["40 cykler/min"]);
  assertEquals(flode("bandet går 12 m/min"), []);
});

Deno.test("slag utan enhet och Ø<borrning>×<slag> ger slaglängden", () => {
  const slag = (t: string) => langderITexten(t).filter((l) => l.typ === "slag").map((l) => l.mm);
  assertEquals(slag("Ø50 slag 200"), [200]);
  assertEquals(slag("behöver DSBC Ø50×200"), [200]);
  assertEquals(slag("ø32x100 mm, 6 bar"), [100]);
  assertEquals(slag("slaglängd 150 mm"), [150]);
  // Inte en takt eller ett tryck.
  assertEquals(slag("30 slag/min"), []);
  assertEquals(slag("slag 30/min"), []);
});

Deno.test("kapslingsklassen står kvar i kravbilden (kundgranskning 2026-11-13)", () => {
  const kb = tolkaKravbild("6 rostfria cylindrar Ø32 slag 100 och en ventilö för tvättzonen, IP69K, livsmedelsgodkänt fett");
  assertEquals(kb.krav.find((k) => k.egenskap === "kapslingsklass")?.text, "IP69K");
});

Deno.test("borrning/slag utan Ø läses intill ett cylinderord, men inte datum, mått eller spänning (kundgranskningen 2026-11-13)", () => {
  const slag = (t: string) => langderITexten(t).filter((l) => l.typ === "slag").map((l) => l.mm);
  assertEquals(slag("50/200 cylinder"), [200]);
  assertEquals(slag("cylinder 32x100"), [100]);
  assertEquals(slag("DSBC 40/160"), [160]);
  assertEquals(slag("cylinder 50/200 mm"), [200]);
  assertEquals(slag("Ø50/200"), [200]);
  assertEquals(slag("levereras 13/11, cylinder"), []);
  assertEquals(slag("10/2026 cylinderbyte"), []);
  assertEquals(slag("motor 3x400 V cylinder"), []);
  assertEquals(slag("låda 250x200 mm, cylinder skjuter"), []);
  assertEquals(slag("transportband 400x600"), []);
});

Deno.test("ett komma efter slagtalet är ett skiljetecken, inte en decimal (driftprovet 2026-11-16)", () => {
  const slag = (t: string) => langderITexten(t).filter((l) => l.typ === "slag").map((l) => l.mm);
  assertEquals(slag("Cylinder ISO 15552 Ø50 slag 200, 6 bar"), [200]);
  assertEquals(slag("behöver Ø50×200, 6 bar"), [200]);
  assertEquals(slag("cylinder 50/200, rostfri"), [200]);
  assertEquals(slag("slag 200."), [200]);
  assertEquals(slag("slag 12,5 mm"), [12.5]);
  assertEquals(slag("Ø32×12,5"), [12.5]);
});

// Provkörning mot drift 2026-11-17: "pres med 2 ton kraft" fick frågan om
// kraft igen och en Ø40. En massa intill ett kraftord är en kraft (massa × g).
import { kraftIMassaN } from "./kravbild.ts";
import { extractStatedForceN } from "./signals.ts";
import { kandaVarden } from "./fragor.ts";

Deno.test("kraft angiven som massa: läses som massa × g, och bara intill ett kraftord", () => {
  const press = "pres med 2 ton kraft för att pressa in kullager, slaglängd 50mm";
  assertEquals(kraftIMassaN(press), 19620);
  assertEquals(extractStatedForceN(press, {}), 19620);
  assertEquals(extractLoadKg(press, {}), 0, "2 ton kraft är ingen last");
  assert(kandaVarden(press).kraft, "frågan om kraft ska inte ställas igen");
  assertEquals(extractStatedForceN("pressa in bussningar med 500 kg presskraft", {}), 4905);
  assertEquals(extractStatedForceN("pressa med 2 ton, slag 30 mm", {}), 19620);
  assertEquals(extractStatedForceN("presskraft 3 ton", {}), 29430);
  assertEquals(extractLoadKg("pressa med 2 ton, slag 30 mm", {}), 0);
  // Inte en kraft: en last, och ett griporgans kraft.
  assertEquals(kraftIMassaN("lyfta 2 ton vertikalt 300 mm"), 0);
  assertEquals(extractLoadKg("lyfta 2 ton vertikalt 300 mm", {}), 2000);
  assertEquals(kraftIMassaN("gripdon med 2 kg gripkraft"), 0);
  // Panelen visar kraften, inte en massa.
  const kb = tolkaKravbild(press);
  assert(kb.krav.some((k) => k.egenskap === "kraft" && k.varde === 19620), JSON.stringify(kb.krav.map((k) => [k.egenskap, k.varde])));
  assert(!kb.krav.some((k) => k.egenskap === "massa"), "ingen massa ur \"2 ton kraft\"");
});

Deno.test("slaget på spanska: carrera och recorrido", () => {
  const es = "Necesitamos un cilindro para empujar cajas de 5 kg fuera de una cinta, carrera 200 mm";
  assert(langderITexten(es).some((l) => l.typ === "slag" && l.mm === 200), JSON.stringify(langderITexten(es)));
  assert(kandaVarden(es).slag, "frågan om slaglängd ska inte ställas");
  assert(langderITexten("recorrido de 150 mm").some((l) => l.typ === "slag" && l.mm === 150));
});

// Granskningen 2026-12-23: tolkningen läste bara svenska och delvis engelska,
// och "24 horas al día" blev 24 stycken per sekund.
const takt = (t: string) => tolkaKravbild(t).krav.filter((k) => k.egenskap === "flode" || k.egenskap === "takt").map((k) => `${k.varde} ${k.enhet}`);
const drift = (t: string) => tolkaKravbild(t).krav.filter((k) => k.egenskap === "drifttid").map((k) => k.text ?? `${k.varde} ${k.enhet}`);

Deno.test("takt läses på tyska och spanska", () => {
  assertEquals(takt("25 mal pro Minute"), ["25 cykler/min"]);
  assertEquals(takt("25 Hübe pro Minute"), ["25 cykler/min"]);
  assertEquals(takt("30 Flaschen pro Minute"), ["30 st/min"]);
  assertEquals(takt("30 Kartons/min"), ["30 st/min"]);
  assertEquals(takt("600 Teile pro Stunde"), ["600 st/h"]);
  assertEquals(takt("25 veces por minuto"), ["25 cykler/min"]);
  assertEquals(takt("25 ciclos por minuto"), ["25 cykler/min"]);
  assertEquals(takt("30 botellas por minuto"), ["30 st/min"]);
  assertEquals(takt("600 piezas por hora"), ["600 st/h"]);
  assertEquals(takt("25 gånger i minuten"), ["25 cykler/min"]);
  assertEquals(takt("25 times a minute"), ["25 cykler/min"]);
  // En fart eller ett luftflöde är ingen takt, på något språk.
  assertEquals(takt("Förderband mit 12 m pro Minute, 200 l/min"), []);
});

Deno.test("drifttid är aldrig en takt", () => {
  for (const t of ["24 horas al día", "las 24 horas", "rund um die Uhr", "24 Stunden am Tag", "24 timmar om dygnet", "24 hours a day", "dygnet runt", "24/7"]) {
    assertEquals(takt(t), [], t);
    assertEquals(drift(t), ["Dygnet runt (24/7)"], t);
  }
  for (const t of ["16 timmar per dag", "16 Stunden pro Tag", "16 horas al día", "16 hours a day", "16 h/dag"]) {
    assertEquals(takt(t), [], t);
    assertEquals(drift(t), ["16 h/dag"], t);
  }
  for (const t of ["2-skift", "Zweischichtbetrieb, 2 Schichten", "2 turnos", "2 shifts"]) assertEquals(drift(t), ["2-skift"], t);
});

Deno.test("miljön läses på alla fyra språken", () => {
  const miljo = (t: string) => tolkaKravbild(t).krav.filter((k) => k.egenskap === "miljo").map((k) => k.text);
  assertEquals(miljo("staubige Umgebung"), ["staubig"]);
  assertEquals(miljo("ambiente polvoriento"), ["polvoriento"]);
  assertEquals(miljo("dusty environment"), ["dusty"]);
  assertEquals(miljo("Verpackungsmaschine für Lebensmittel"), ["Lebensmittel"]);
  assertEquals(miljo("dammig miljö"), ["dammig"]);
  assertEquals(miljo("staubfrei"), []);
  assertEquals(miljo("dammfri lokal"), []);
});

Deno.test("kravets värde visas på kundens språk, aldrig på svenska", () => {
  const visa = (t: string, l: string) => tolkaKravbild(t).krav.map((k) => kravetsVarde(k, l));
  const de = "Kartons seitlich schieben, 25 mal pro Minute, 30 Flaschen pro Minute, rund um die Uhr, nödstopp, max 20 mm";
  assertEquals(visa("vertical lift", "de"), ["Senkrecht (Heben)"]);
  assertEquals(visa("vertical lift", "es"), ["Vertical (elevación)"]);
  assertEquals(visa("vertical lift", "en"), ["Vertical (lift)"]);
  assertEquals(visa("vertical lift", "sv"), ["Lodrät (lyft)"]);
  assertEquals(visa("2-skift", "de"), ["2-Schicht-Betrieb"]);
  assertEquals(visa("16 h/dag", "es"), ["16 h/día"]);
  assertEquals(visa("40 cykler/min", "de"), ["40 Zyklen/min"]);
  for (const l of ["en", "de", "es"]) {
    const rad = visa(de, l).join(" | ");
    assert(!/[åäÅÄ]g|Dygnet|Vågrät|cykler|\bst\/|upp till|nämnd|minst/.test(rad), `${l}: ${rad}`);
  }
  assert(visa("±0,5 mm", "de").join().includes("0,5"), "tysk decimal är komma");
});

Deno.test("öppna tolkningar ställs på alla fyra språken", () => {
  for (const t of ["12 kg Kartons 300 mm seitlich schieben", "Zylinder, 300 mm"]) {
    const [o] = tolkaKravbild(t).osakra;
    assert(o, t);
    for (const l of ["sv", "en", "de", "es"] as const) assert(o.fraga[l].includes("300 mm"), `${l}: ${t}`);
    assert(/Hub/.test(o.fraga.de) && /carrera/.test(o.fraga.es));
  }
});

// Nattestet 2026-12-17 -- 2027-01-01: "Cylinder pressar 45kg detaljer i form"
// lästes som en presskraft på 441 N. Lasten tappade då säkerhetsfaktorn och
// gav Ø40, fast samma last med "skjuter" ger Ø50. En massa som följs av det
// den väger är en last; i tvekan är den en last, för då blir cylindern
// större, aldrig för klen.
Deno.test("pressar 45 kg detaljer: vikten är detaljernas, inte presskraften", () => {
  for (const [text, kg] of [
    ["Cylinder pressar 45kg detaljer i form", 45],
    ["pressar 90 kg tunga detaljer i form", 90],
    ["press 45 kg parts into a mould", 45],
    ["en cylinder som pressar 1,5 ton gods framåt", 1500],
  ] as const) {
    assertEquals(kraftIMassaN(text), 0, text);
    assertEquals(extractStatedForceN(text, {}), 0, text);
    assertEquals(extractLoadKg(text, {}), kg, text);
    const krav = tolkaKravbild(text).krav;
    assert(!krav.some((k) => k.egenskap === "kraft"), `${text}: panelen ska inte visa en kraft`);
    assert(krav.some((k) => k.egenskap === "massa" && k.varde === kg), `${text}: panelen ska visa vikten`);
  }
});

Deno.test("pressa med 2 ton, pressar 500 kg mot ett anslag: fortfarande en kraft", () => {
  for (const [text, n] of [
    ["pressa med 2 ton, slag 30 mm", 19620],
    ["pressar 500 kg", 4905],
    ["pressar 500 kg mot ett anslag", 4905],
    ["pressar 500 kg i 3 sekunder", 4905],
    ["pressa 2 ton vertikalt", 19620],
    ["press 500 kg against a stop", 4905],
    ["pressa med 500 kg detaljen på plats", 4905],
    ["pressar 500 kg presskraft", 4905],
    ["presskraft 3 ton verktyg Ø50", 29430],
  ] as const) {
    assertEquals(kraftIMassaN(text), n, text);
    assertEquals(extractLoadKg(text, {}), 0, text);
  }
});
