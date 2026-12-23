/**
 * Samma uppgift ska läsas likadant på alla fyra språken.
 *
 * Hittat 2026-12-23: en tysk och en spansk beskrivning av samma utskjutare gav
 * olika lösningar. Orsaken var ord, inte logik: ett tjugotal detektorer kände
 * igen "dygnet runt", "ingen tryckluft" eller "livsmedel" men inte samma sak
 * på engelska, tyska eller spanska. Varje rad här är en uppgift på fyra språk;
 * allt motorn läser ur den ska bli detsamma.
 */
import { assertEquals } from "jsr:@std/assert@^1";
import { arHorisontellRorelse, detectCategories, detectHazards, lyftMedGriporgan, needsElectricAxis, needsMultiAxis } from "./signals.ts";
import { tolkaKravbild } from "./kravbild.ts";
import { alternativkategorier, arSortering, forfragningstyp, kandaVarden } from "./fragor.ts";
import { amnesbedomning } from "./amne.ts";

const SPRAK = ["sv", "en", "de", "es"] as const;

const UPPGIFTER: Record<string, [sv: string, en: string, de: string, es: string]> = {
  sidled: [
    "Skjuta kartonger på 12 kg 300 mm i sidled, 25 gånger per minut, dygnet runt, dammig miljö, 6 bar",
    "Push 12 kg cartons 300 mm sideways, 25 times per minute, around the clock, dusty environment, 6 bar",
    "Kartons von 12 kg 300 mm seitlich schieben, 25 mal pro Minute, rund um die Uhr, staubige Umgebung, 6 bar",
    "Empujar cajas de 12 kg 300 mm lateralmente, 25 veces por minuto, las 24 horas, ambiente polvoriento, 6 bar",
  ],
  lyft: [
    "Lyfta en last på 40 kg 400 mm lodrätt, personal arbetar under lasten, 6 bar, 24 V DC, ändlägesgivare",
    "Lift a 40 kg load 400 mm vertically, people work under the load, 6 bar, 24 V DC, end position sensors",
    "Eine Last von 40 kg 400 mm senkrecht heben, Personen arbeiten unter der Last, 6 bar, 24 V DC, Endlagensensoren",
    "Elevar una carga de 40 kg 400 mm en vertical, personas trabajan debajo de la carga, 6 bar, 24 V DC, sensores de fin de carrera",
  ],
  plock: [
    "Plocka kartong 2 kg med vakuum, X 500 mm, Z 200 mm, 20 cykler per minut",
    "Pick a 2 kg carton with vacuum, X 500 mm, Z 200 mm, 20 cycles per minute",
    "Karton 2 kg mit Vakuum greifen, X 500 mm, Z 200 mm, 20 Zyklen pro Minute",
    "Coger una caja de 2 kg con vacío, X 500 mm, Z 200 mm, 20 ciclos por minuto",
  ],
  slakteri: [
    "Cylinder för slakteri, högtryckstvätt varje dag, 100 mm slag, 500 N",
    "Cylinder for a slaughterhouse, high-pressure washdown every day, 100 mm stroke, 500 N",
    "Zylinder für Schlachthof, tägliche Hochdruckreinigung, 100 mm Hub, 500 N",
    "Cilindro para matadero, lavado a alta presión diario, carrera de 100 mm, 500 N",
  ],
  atex: [
    "Gripdon för 3 kg arbetsstycke i ATEX zon 1",
    "Gripper for a 3 kg workpiece in ATEX zone 1",
    "Greifer für 3 kg Werkstück in ATEX Zone 1",
    "Pinza para pieza de 3 kg en zona ATEX 1",
  ],
  precision: [
    "Positionera 5 kg med ±0,02 mm noggrannhet, 600 mm rörelse, flera lägen",
    "Position 5 kg with ±0.02 mm accuracy, 600 mm travel, several positions",
    "5 kg mit ±0,02 mm Genauigkeit positionieren, 600 mm Weg, mehrere Positionen",
    "Posicionar 5 kg con precisión de ±0,02 mm, recorrido de 600 mm, varias posiciones",
  ],
  press: [
    "Pressa in en bussning med 2000 N, 50 mm slag, 6 bar",
    "Press in a bushing with 2000 N, 50 mm stroke, 6 bar",
    "Eine Buchse mit 2000 N einpressen, 50 mm Hub, 6 bar",
    "Prensar un casquillo con 2000 N, carrera de 50 mm, 6 bar",
  ],
  ventilo: [
    "Ventilterminal för 8 cylindrar med PROFINET, 24 V DC",
    "Valve terminal for 8 cylinders with PROFINET, 24 V DC",
    "Ventilinsel für 8 Zylinder mit PROFINET, 24 V DC",
    "Terminal de válvulas para 8 cilindros con PROFINET, 24 V DC",
  ],
  vrida: [
    "Vrida en detalj på 4 kg 90 grader, 10 gånger per minut",
    "Rotate a 4 kg part 90 degrees, 10 times per minute",
    "Ein Teil von 4 kg um 90 Grad drehen, 10 mal pro Minute",
    "Girar una pieza de 4 kg 90 grados, 10 veces por minuto",
  ],
  kyla: [
    "Skjuta lådor på 8 kg vågrätt 250 mm i fryslager, -25 °C",
    "Push 8 kg boxes horizontally 250 mm in a freezer, -25 °C",
    "Kisten von 8 kg waagerecht 250 mm schieben im Tiefkühllager, -25 °C",
    "Empujar cajas de 8 kg en horizontal 250 mm en un congelador, -25 °C",
  ],
  klamma: [
    "Klämma fast en plåt med 800 N, 25 mm slag, ISO 21287",
    "Clamp a metal sheet with 800 N, 25 mm stroke, ISO 21287",
    "Ein Blech mit 800 N spannen, 25 mm Hub, ISO 21287",
    "Sujetar una chapa con 800 N, carrera de 25 mm, ISO 21287",
  ],
  xyz: [
    "Tvåaxligt portalsystem för 6 kg, 800 mm i X och 300 mm i Z, servomotor",
    "Two-axis gantry for 6 kg, 800 mm in X and 300 mm in Z, servo motor",
    "Zweiachsiges Portalsystem für 6 kg, 800 mm in X und 300 mm in Z, Servomotor",
    "Pórtico de dos ejes para 6 kg, 800 mm en X y 300 mm en Z, servomotor",
  ],
  utanluft: [
    "Flytta 10 kg vågrätt 500 mm, ingen tryckluft finns",
    "Move 10 kg horizontally 500 mm, no compressed air available",
    "10 kg waagerecht 500 mm bewegen, keine Druckluft vorhanden",
    "Mover 10 kg en horizontal 500 mm, no hay aire comprimido",
  ],
  lagen: [
    "Flytta 3 kg 400 mm och stanna i fem lägen",
    "Move 3 kg 400 mm and stop at 5 positions",
    "3 kg 400 mm bewegen und an 5 Positionen anhalten",
    "Mover 3 kg 400 mm y parar en 5 posiciones",
  ],
  billig: [
    "Billig cylinder, 32 mm borrning, 100 mm slag",
    "Cheap cylinder, 32 mm bore, 100 mm stroke",
    "Günstiger Zylinder, Kolbendurchmesser 32 mm, Hub 100 mm",
    "Cilindro económico, diámetro 32 mm, carrera 100 mm",
  ],
  olja: [
    "Cylinder i verkstad med olja och spån, 80 mm slag, 300 N",
    "Cylinder in a workshop with oil and chips, 80 mm stroke, 300 N",
    "Zylinder in einer Werkstatt mit Öl und Spänen, 80 mm Hub, 300 N",
    "Cilindro en un taller con aceite y virutas, carrera de 80 mm, 300 N",
  ],
  livs: [
    "Skjuta ostar på 2 kg 150 mm vågrätt i ett mejeri, daglig tvätt",
    "Push 2 kg cheeses 150 mm horizontally in a dairy, daily washdown",
    "Käse von 2 kg 150 mm waagerecht schieben in einer Molkerei, tägliche Reinigung",
    "Empujar quesos de 2 kg 150 mm en horizontal en una lechería, lavado diario",
  ],
  ugn: [
    "Cylinder nära ugn, 120 °C, 200 mm slag, 600 N",
    "Cylinder near an oven, 120 °C, 200 mm stroke, 600 N",
    "Zylinder nahe am Ofen, 120 °C, 200 mm Hub, 600 N",
    "Cilindro cerca de un horno, 120 °C, carrera de 200 mm, 600 N",
  ],
  styrd: [
    "Styrd cylinder som inte får rotera, 5 kg, 100 mm slag vågrätt",
    "Guided cylinder that must not rotate, 5 kg, 100 mm stroke horizontally",
    "Geführter Zylinder, verdrehgesichert, 5 kg, 100 mm Hub waagerecht",
    "Cilindro guiado sin giro, 5 kg, carrera de 100 mm en horizontal",
  ],
  snabb: [
    "Snabb rörelse 2 kg 200 mm på 0,3 s vågrätt",
    "Fast motion 2 kg 200 mm in 0.3 s horizontally",
    "Schnelle Bewegung 2 kg 200 mm in 0,3 s waagerecht",
    "Movimiento rápido de 2 kg 200 mm en 0,3 s en horizontal",
  ],
  kolvlos: [
    "Kolvstångslös cylinder, 1500 mm slag, 15 kg vågrätt",
    "Rodless cylinder, 1500 mm stroke, 15 kg horizontally",
    "Kolbenstangenloser Zylinder, 1500 mm Hub, 15 kg waagerecht",
    "Cilindro sin vástago, carrera de 1500 mm, 15 kg en horizontal",
  ],
  gripa: [
    "Parallellgripdon som greppar en metalldetalj på 1,5 kg",
    "Parallel gripper that grips a 1.5 kg metal part",
    "Parallelgreifer, der ein Metallteil von 1,5 kg greift",
    "Pinza paralela que agarra una pieza metálica de 1,5 kg",
  ],
  stopp: [
    "Stoppa pallar på 200 kg på en bana med 0,3 m/s, stötdämpare",
    "Stop 200 kg pallets on a conveyor at 0.3 m/s, shock absorber",
    "Paletten von 200 kg auf einer Rollenbahn mit 0,3 m/s stoppen, Stoßdämpfer",
    "Parar palés de 200 kg en un transportador a 0,3 m/s, amortiguador",
  ],
  frl: [
    "Luftberedning G1/2, 5 µm filter, 1500 l/min",
    "Air preparation unit G1/2, 5 µm filter, 1500 l/min",
    "Wartungseinheit G1/2, Filter 5 µm, 1500 l/min",
    "Unidad de mantenimiento G1/2, filtro de 5 µm, 1500 l/min",
  ],
  renrum: [
    "Cylinder för renrum i läkemedelsproduktion, 50 mm slag, 100 N",
    "Cylinder for a cleanroom in pharmaceutical production, 50 mm stroke, 100 N",
    "Zylinder für einen Reinraum in der Pharmaproduktion, 50 mm Hub, 100 N",
    "Cilindro para sala limpia en producción farmacéutica, carrera de 50 mm, 100 N",
  ],
  batteri: [
    "Hantera batterikomponenter i torrum, 1 kg, 100 mm slag",
    "Handle battery components in a dry room, 1 kg, 100 mm stroke",
    "Batteriekomponenten im Trockenraum handhaben, 1 kg, 100 mm Hub",
    "Manipular componentes de batería en sala seca, 1 kg, carrera de 100 mm",
  ],
  ute: [
    "Öppna en lucka på 30 kg utomhus, 250 mm slag, 6 bar",
    "Open a 30 kg hatch outdoors, 250 mm stroke, 6 bar",
    "Eine Klappe von 30 kg im Freien öffnen, 250 mm Hub, 6 bar",
    "Abrir una compuerta de 30 kg al aire libre, carrera de 250 mm, 6 bar",
  ],
  esd: [
    "Plocka kretskort 0,2 kg med sugkopp, ESD-skyddat",
    "Pick circuit boards 0.2 kg with suction cup, ESD-safe",
    "Leiterplatten 0,2 kg mit Sauger greifen, ESD-geschützt",
    "Coger placas de circuito de 0,2 kg con ventosa, protección ESD",
  ],
  atexd: [
    "Cylinder i silo med explosivt damm, ATEX zon 21, 160 mm slag, 700 N",
    "Cylinder in a silo with explosive dust, ATEX zone 21, 160 mm stroke, 700 N",
    "Zylinder in einem Silo mit explosivem Staub, ATEX Zone 21, 160 mm Hub, 700 N",
    "Cilindro en un silo con polvo explosivo, ATEX zona 21, carrera de 160 mm, 700 N",
  ],
  palletera: [
    "Palletera säckar på 25 kg, lyft 1200 mm och sidled 1500 mm, 8 cykler per minut",
    "Palletise 25 kg bags, lift 1200 mm and sideways 1500 mm, 8 cycles per minute",
    "Säcke von 25 kg palettieren, heben 1200 mm und seitlich 1500 mm, 8 Zyklen pro Minute",
    "Paletizar sacos de 25 kg, elevar 1200 mm y lateral 1500 mm, 8 ciclos por minuto",
  ],
  meter: [
    "Flytta 20 kg 2 m i sidled, 0,5 m/s, stanna i mellanlägen",
    "Move 20 kg 2 m sideways, 0.5 m/s, stop at intermediate positions",
    "20 kg 2 m seitlich bewegen, 0,5 m/s, in Zwischenpositionen anhalten",
    "Mover 20 kg 2 m lateralmente, 0,5 m/s, parar en posiciones intermedias",
  ],
  slang: [
    "Slang och kopplingar för 8 mm, 10 bar",
    "Tubing and fittings for 8 mm, 10 bar",
    "Schlauch und Verschraubungen für 8 mm, 10 bar",
    "Tubo y racores para 8 mm, 10 bar",
  ],
  givare: [
    "Givare till en ISO 15552-cylinder, 24 V DC, PNP",
    "Sensor for an ISO 15552 cylinder, 24 V DC, PNP",
    "Sensor für einen ISO 15552 Zylinder, 24 V DC, PNP",
    "Sensor para un cilindro ISO 15552, 24 V DC, PNP",
  ],
  ventil: [
    "Magnetventil 5/2 för en cylinder, G1/8, 24 V DC",
    "Solenoid valve 5/2 for a cylinder, G1/8, 24 V DC",
    "Magnetventil 5/2 für einen Zylinder, G1/8, 24 V DC",
    "Electroválvula 5/2 para un cilindro, G1/8, 24 V DC",
  ],
  vridbord: [
    "Vridbord för 15 kg, 180 grader, 6 lägen",
    "Rotary table for 15 kg, 180 degrees, 6 positions",
    "Drehtisch für 15 kg, 180 Grad, 6 Positionen",
    "Mesa giratoria para 15 kg, 180 grados, 6 posiciones",
  ],
  klampress: [
    "Klämma fast två plåtar med 1500 N, 40 mm slag, 24/7",
    "Clamp two metal sheets with 1500 N, 40 mm stroke, 24/7",
    "Zwei Bleche mit 1500 N klemmen, 40 mm Hub, 24/7",
    "Sujetar dos chapas con 1500 N, carrera de 40 mm, 24/7",
  ],
  vakuum: [
    "Lyfta glasskivor 8 kg med sugkoppar, känslig yta",
    "Lift 8 kg glass sheets with suction cups, sensitive surface",
    "Glasscheiben 8 kg mit Saugnäpfen heben, empfindliche Oberfläche",
    "Elevar láminas de vidrio de 8 kg con ventosas, superficie delicada",
  ],
  andlagesavkanning: [
    "Lyfta 40 kg 400 mm rakt upp, 10 gånger per minut, 6 bar, 24 V DC, ändlägesgivare, Siemens S7-1200",
    "Lift 40 kg 400 mm straight up, 10 times per minute, 6 bar, 24 V DC, end position sensing, Siemens S7-1200",
    "40 kg 400 mm senkrecht heben, 10 mal pro Minute, 6 bar, 24 V DC, Endlagenabfrage, Siemens S7-1200",
    "Elevar 40 kg 400 mm en vertical, 10 veces por minuto, 6 bar, 24 V DC, detección de fin de carrera, Siemens S7-1200",
  ],
  gransbrytare: [
    "Skjuta 5 kg 200 mm vågrätt, gränslägesbrytare i båda ändlägena",
    "Push 5 kg 200 mm horizontally, limit switches at both ends of stroke",
    "5 kg 200 mm waagerecht schieben, Näherungsschalter in beiden Endlagen",
    "Empujar 5 kg 200 mm en horizontal, finales de carrera en ambos extremos",
  ],
  stangbroms: [
    "Lyfta 60 kg 500 mm vertikalt med stångbroms, lasten får inte falla vid tryckbortfall",
    "Lift 60 kg 500 mm vertically with rod lock, the load must not fall if air pressure is lost",
    "60 kg 500 mm vertikal heben mit Klemmeinheit, die Last darf bei Druckausfall nicht fallen",
    "Elevar 60 kg 500 mm en vertical con bloqueo del vástago, la carga no debe caer si se pierde la presión",
  ],
  sort: [
    "Skjuta av kartonger på 5 kg från ett transportband, 200 mm slag, bandet går 0,4 m/s",
    "Push cartons of 5 kg off a conveyor, 200 mm stroke, the conveyor runs at 0.4 m/s",
    "Kartons von 5 kg von einem Förderband abschieben, 200 mm Hub, das Förderband läuft mit 0,4 m/s",
    "Expulsar cajas de 5 kg de una cinta transportadora, carrera de 200 mm, la cinta va a 0,4 m/s",
  ],
  kylrum: [
    "Cylinder för kylrum, +4 °C, fuktig miljö, 150 mm slag, 400 N",
    "Cylinder for a cold room, +4 °C, humid environment, 150 mm stroke, 400 N",
    "Zylinder für einen Kühlraum, +4 °C, feuchte Umgebung, 150 mm Hub, 400 N",
    "Cilindro para cámara frigorífica, +4 °C, ambiente húmedo, carrera de 150 mm, 400 N",
  ],
  // Uppgifter som ordlistan inte skrevs efter. Nio av tolv avslöjade nya fel.
  skjutdorr: [
    "Vi behöver öppna och stänga en skjutdörr på 45 kg, 900 mm, dygnet runt i ett bageri",
    "We need to open and close a 45 kg sliding door, 900 mm, round the clock in a bakery",
    "Wir müssen eine Schiebetür von 45 kg öffnen und schließen, 900 mm, rund um die Uhr in einer Bäckerei",
    "Necesitamos abrir y cerrar una puerta corredera de 45 kg, 900 mm, las 24 horas en una panadería",
  ],
  lyftbord: [
    "Lyftbord 120 kg 350 mm, 6 bar, 4 lyft per minut",
    "Lifting table 120 kg 350 mm, 6 bar, 4 lifts per minute",
    "Hubtisch 120 kg 350 mm, 6 bar, 4 Hübe pro Minute",
    "Mesa elevadora 120 kg 350 mm, 6 bar, 4 elevaciones por minuto",
  ],
  tryckaihop: [
    "Trycka ihop kartong med 300 N, slaglängd 80 mm, 30 slag per minut",
    "Compress cardboard with 300 N, stroke length 80 mm, 30 strokes per minute",
    "Karton mit 300 N zusammendrücken, Hublänge 80 mm, 30 Hübe pro Minute",
    "Comprimir cartón con 300 N, longitud de carrera 80 mm, 30 carreras por minuto",
  ],
  utbyte: [
    "Byt ut en trasig cylinder Ø50, slag 125 mm, ISO 15552",
    "Replace a broken cylinder Ø50, stroke 125 mm, ISO 15552",
    "Defekten Zylinder ersetzen Ø50, Hub 125 mm, ISO 15552",
    "Sustituir un cilindro averiado Ø50, carrera 125 mm, ISO 15552",
  ],
  vagn: [
    "Flytta en vagn på 80 kg 1,5 m på 2 sekunder med ±0,1 mm",
    "Move an 80 kg carriage 1.5 m in 2 seconds with ±0.1 mm",
    "Einen Wagen von 80 kg 1,5 m in 2 Sekunden mit ±0,1 mm bewegen",
    "Mover un carro de 80 kg 1,5 m en 2 segundos con ±0,1 mm",
  ],
  hallafast: [
    "Hålla fast ett rör med 600 N medan det svetsas, gnistor, 50 mm slag",
    "Hold a pipe with 600 N while it is welded, sparks, 50 mm stroke",
    "Ein Rohr mit 600 N halten, während es geschweißt wird, Funken, 50 mm Hub",
    "Sujetar un tubo con 600 N mientras se suelda, chispas, carrera de 50 mm",
  ],
  utsortering: [
    "Sortera ut felaktiga burkar från bandet, 0,5 kg, 100 mm",
    "Reject faulty cans from the conveyor, 0.5 kg, 100 mm",
    "Fehlerhafte Dosen vom Förderband ausschleusen, 0,5 kg, 100 mm",
    "Rechazar latas defectuosas de la cinta, 0,5 kg, 100 mm",
  ],
  vakuumgripare: [
    "Vakuumgripare för påsar på 1 kg, ojämn yta, 40 plock per minut",
    "Vacuum gripper for 1 kg bags, uneven surface, 40 picks per minute",
    "Vakuumgreifer für Beutel von 1 kg, unebene Oberfläche, 40 Picks pro Minute",
    "Pinza de vacío para bolsas de 1 kg, superficie irregular, 40 recogidas por minuto",
  ],
  tippa: [
    "Tippa en behållare på 25 kg 120 grader, utomhus vid havet",
    "Tilt a 25 kg container 120 degrees, outdoors by the sea",
    "Einen Behälter von 25 kg um 120 Grad kippen, im Freien am Meer",
    "Volcar un recipiente de 25 kg 120 grados, al aire libre junto al mar",
  ],
  placera: [
    "Vågrätt lägga detaljer på 0,3 kg i en kartong, 60 per minut, 250 mm",
    "Place 0.3 kg parts horizontally in a box, 60 per minute, 250 mm",
    "Teile von 0,3 kg waagerecht in einen Karton legen, 60 pro Minute, 250 mm",
    "Colocar piezas de 0,3 kg en horizontal en una caja, 60 por minuto, 250 mm",
  ],
  tryckregulator: [
    "Tryckregulator och filter för 8 bar, G1/4",
    "Pressure regulator and filter for 8 bar, G1/4",
    "Druckregler und Filter für 8 bar, G1/4",
    "Regulador de presión y filtro para 8 bar, G1/4",
  ],
  hiss: [
    "Kylrum, hiss för kött 30 kg 1200 mm, får inte läcka olja",
    "Cold room, meat lift 30 kg 1200 mm, must not leak oil",
    "Kühlraum, Fleischaufzug 30 kg 1200 mm, darf kein Öl verlieren",
    "Cámara frigorífica, elevador de carne 30 kg 1200 mm, no debe perder aceite",
  ],
};

/** Allt motorn läser ur beskrivningen, utom texter på besökarens språk. */
function lasning(text: string, locale: string): Record<string, unknown> {
  const { conflicts: _k, kraftkrav, dynamics: _d, ...flaggor } = detectHazards(text, {}, locale);
  return {
    ...flaggor,
    kraft: { n: kraftkrav?.forceN, metod: kraftkrav?.metod, saknas: kraftkrav?.saknas?.length },
    elaxel: needsElectricAxis(text),
    horisontell: arHorisontellRorelse(text),
    typ: forfragningstyp(text),
    sortering: arSortering(text),
    // Det alternativen hämtas ur. Övriga träffar ("sensor", "ventil") styr inget val.
    kategorier: alternativkategorier(forfragningstyp(text), detectCategories(text), null).sort(),
    amne: amnesbedomning(text),
    griporgan: lyftMedGriporgan(text, text),
    flerax: needsMultiAxis(text),
    kanda: kandaVarden(text),
    krav: tolkaKravbild(text).krav
      // Miljön och hanteringen visas med besökarens egna ord.
      .map((k) => `${k.objektId}.${k.egenskap}` + (k.varde !== undefined ? `=${k.varde}` : ""))
      .sort(),
  };
}

for (const [namn, texter] of Object.entries(UPPGIFTER)) {
  Deno.test(`fyra språk läses lika: ${namn}`, () => {
    const svensk = lasning(texter[0], "sv");
    for (const [i, locale] of SPRAK.entries()) {
      assertEquals(lasning(texter[i], locale), svensk, `${locale}: ${texter[i]}`);
    }
  });
}

Deno.test("öl är olja på tyska och en dryck på svenska", () => {
  const de = detectHazards("Zylinder in einer Werkstatt mit Öl, 80 mm Hub", {}, "de");
  assertEquals([de.isDirtyEnv, de.isFoodGrade], [true, false]);
  const sv = detectHazards("Skjuta burkar med öl på 0,5 kg från bandet, 100 mm", {}, "sv");
  assertEquals([sv.isDirtyEnv, sv.isFoodGrade], [false, true]);
});

Deno.test("rund um die Uhr och um 90 Grad är ingen precision", () => {
  // Motorn läste "um" som µm, och varje sådan tysk beskrivning gav en elaxel.
  assertEquals(detectCategories("Kartons schieben, rund um die Uhr").includes("electric-actuator"), false);
  assertEquals(detectCategories("Positioniergenauigkeit 20 um").includes("electric-actuator"), true);
});

Deno.test("ett befintligt lyft känns igen på alla fyra språken", () => {
  for (const t of [
    "Gripdon till en befintlig Z-axel, 3 kg, 200 mm vågrätt",
    "Gripper for an existing Z axis, 3 kg, 200 mm horizontally",
    "Greifer für eine vorhandene Z-Achse, 3 kg, 200 mm waagerecht",
    "Pinza para un eje Z existente, 3 kg, 200 mm en horizontal",
  ]) assertEquals(lyftMedGriporgan(t, t), null, t);
});
