/**
 * Resultatets sammanfattning, byggd ur data -- aldrig skriven av en modell.
 *
 * Till 2026-10-13 skrev språkmodellen titel och förklaring ("system type, key
 * specs, safety approach"). I lådsorteringstestet påstod texten en intern
 * linjär transducer och vridskydd som ingen rad i stycklistan hade, lovade
 * exakt 350 mm rörelse med en cylinder på 400 mm, och skrev att säkerheten
 * säkerställs. Texten var friare än underlaget den sammanfattade.
 *
 * Här beskrivs bara det som finns: kravbilden med sin bekräftelse, raderna,
 * deras kontroller, beräkningarna med sin status och det som saknas.
 * Säkerhet beskrivs aldrig som uppfylld; den hanteras av ansvariga personer.
 */
import type { BomRow } from "./bom-builder.ts";
import { EGENSKAPSNAMN, kravetsVarde, OBJEKTNAMN, type Krav, type Kravbild } from "./kravbild.ts";
import { gemen, kravnamn } from "./resultat-sprak.ts";
import { type Griporganskrav, type Kraftkrav, pick } from "./signals.ts";

export type Berakningsstatus = "ej_utford" | "preliminar" | "underlag_otillrackligt" | "utford" | "inaktuell";

export interface Berakning {
  id: string;
  namn: string;
  status: Berakningsstatus;
  resultat: string | null;
  metod: string;
  saknas: string[];
}

export interface Resultatstatus {
  /** Kravbilden har inga saknade uppgifter och inga öppna tolkningar. */
  underlagKomplett: boolean;
  /** Dimensioneringen bygger på angivna värden, inte en uppskattning. */
  dimensioneringUtford: boolean;
  /** Varje tillämplig kontroll kunde göras och höll. */
  kompatibilitetKontrollerad: boolean;
  /** Ingen platshållare och ingen familj som återstår att konfigurera. */
  bestallningskoderKompletta: boolean;
}

export interface Resultat {
  titel: string;
  princip: string;
  text: string;
  berakningar: Berakning[];
  oppnaPunkter: string[];
  konfiguration: Array<{ sku: string; roll: string; text: string }>;
  status: Resultatstatus;
}

export const SAKERHETSTEXT = {
  sv: "Förslaget omfattar komponent- och funktionsunderlag. Riskbedömning, säkerhetsfunktioner och validering hanteras separat av ansvariga personer.",
  en: "The proposal covers component and function documentation. Risk assessment, safety functions and validation are handled separately by the responsible persons.",
  de: "Der Vorschlag umfasst Unterlagen zu Komponenten und Funktion. Risikobeurteilung, Sicherheitsfunktionen und Validierung werden separat von den verantwortlichen Personen behandelt.",
  es: "La propuesta abarca documentación de componentes y funciones. La evaluación de riesgos, las funciones de seguridad y la validación las gestionan por separado las personas responsables.",
};

type Dom = {
  bestallningsklar: boolean;
  blockerande: Array<{ sku: string; role: string; skal: string }>;
  kontrollerat: {
    verifierade: number; blockerande: number; rader: number; underlag_saknas: number;
    stods_inte: number; ej_tillampligt: number; konfiguration: number; med_luckor: number;
  };
};

const VIKTIGA: Array<[string, string]> = [
  ["produkt", "massa"], ["produkt", "dimensionerande_massa"], ["produkt", "matt"], ["produkt", "flode"],
  ["produkt", "sidoforflyttning"], ["produkt", "avstand"], ["produkt", "hantering"],
  ["transportband", "hastighet"], ["aktuator", "hastighet"], ["aktuator", "slaglangd"], ["aktuator", "kraft"],
  ["aktuator", "noggrannhet"], ["aktuator", "takt"], ["kontrollstation", "signal"],
  ["matning", "tryck"], ["matning", "spanning"], ["styrsystem", "befintlig"], ["styrsystem", "io"],
  ["styrsystem", "modell"], ["maskin", "drifttid"], ["maskin", "miljo"],
  // Riktningen och säkerhetskraven ("personal under lasten") stod inte i
  // resultatets kravbild, fast de avgör lösningen (genomgången 2026-11-12).
  ["aktuator", "riktning"], ["maskin", "sakerhet"],
];

/** [svenska, engelska] ur kravbilden på besökarens språk. */
const paSprak = (par: readonly [string, string], locale: string) => locale === "sv" ? par[0] : kravnamn(par[1], locale) ?? par[1];

function kravrad(k: Krav, locale: string): string {
  const varde = kravetsVarde(k, locale === "sv" || locale === "de" || locale === "es" ? locale : "en");
  // "Styrsystemet: befintligt styrsystem" -- egenskapens namn upprepar bara föremålet.
  if (k.egenskap === "befintlig") return gemen(varde, locale);
  const par = EGENSKAPSNAMN[k.egenskap];
  const namn = par ? paSprak(par, locale) : k.egenskap;
  // Modellen är ett egennamn: "Siemens S7-1200".
  const text = k.text && !k.enhet && k.egenskap !== "modell" ? gemen(varde, locale) : varde;
  // "signal signal för utsortering": värdet säger redan vad det är.
  if (text.toLowerCase().includes(namn.toLowerCase())) return text;
  return `${gemen(namn, locale)} ${text}`;
}

export function byggResultat(o: {
  locale: string;
  kravbild: Kravbild;
  rows: BomRow[];
  primarySku: string;
  primaryName?: string;
  isElectric: boolean;
  kraftkrav?: Kraftkrav;
  dom: Dom;
  /** Primärens kategori (slug). Ett gripdon eller en sugkopp som primär är
   *  ingen cylinder, och principen ska inte kalla den det. */
  primaryCategory?: string;
  /** Primärens specifikationer: en ejektor eller ett elgripdon är något annat. */
  primarySpecs?: Record<string, unknown>;
  /** Kraften griporganet prövas mot (griporgansKrav). Med ett griporgan som
   *  primär är det den, inte lyftkraften, som är lösningens beräkning. */
  griporgan?: Griporganskrav;
}): Resultat {
  const sv = o.locale === "sv";
  const p = <T>(svenska: T, engelska: T, tyska: T, spanska: T): T => pick(o.locale, { sv: svenska, en: engelska, de: tyska, es: spanska });
  /** Decimalkomma på alla språk utom engelska. */
  const tal = (x: number) => p(String(x).replace(".", ","), String(x), String(x).replace(".", ","), String(x).replace(".", ","));
  const kb = o.kravbild;
  const komponenter = o.rows.filter((r) => r.kind !== "warning");
  const harVentil = komponenter.some((r) => r.kind === "valve" || r.kind === "valve_terminal");
  const harBeredning = komponenter.some((r) => r.kind === "frl");
  const sortering = kb.tillampning === "sortering_utskjutning";
  const greppPrimar = o.primaryCategory === "gripper" ? "gripper" : o.primaryCategory === "vacuum" ? "vacuum" : null;

  const tillbehor = p(
    `${harVentil ? " med styrventil" : ""}${harBeredning ? " och luftberedning" : ""}`,
    `${harVentil ? " with control valve" : ""}${harBeredning ? " and air preparation" : ""}`,
    `${harVentil ? " mit Steuerventil" : ""}${harBeredning ? " und Druckluftaufbereitung" : ""}`,
    `${harVentil ? " con válvula de control" : ""}${harBeredning ? " y preparación del aire" : ""}`,
  );
  // En ejektor i vakuumkategorin är ingen sugkopp, och ett gripdon med
  // spänning är elektriskt (granskningen 2026-10-14).
  const namnOchTyp = `${o.primaryName ?? ""} ${o.primarySpecs?.type ?? ""} ${o.primarySpecs?.gripper_type ?? ""}`.toLowerCase();
  const ejektor = greppPrimar === "vacuum" && /eject|ejektor|venturi/.test(namnOchTyp);
  // Bara namnet eller typen avgör: en givarspänning gör inget gripdon elektriskt.
  const elgripdon = greppPrimar === "gripper" && /\belectric|elektrisk|\behps\b|\blehf/.test(namnOchTyp);
  // En stötdämpare är ingen cylinder: pallstoppet hette "Pneumatisk cylinder
  // med styrventil" och räknades på lyftkraft (15 696 N) i stället för
  // rörelseenergi (Groq-provet 2026-11-19).
  const dampare = o.primaryCategory === "shock-absorber";
  const stoppcylinder = dampare && komponenter.some((r) => /stoppcylinder|stop cylinder|Stoppzylinder|cilindro de tope/i.test(r.role ?? ""));
  const princip = dampare
    ? p(
      `Stötdämpare som bromsar lasten${stoppcylinder ? ", och en cylinder som fäller upp och ned stoppet" : ""}`,
      `Shock absorber that decelerates the load${stoppcylinder ? ", and a cylinder that raises and lowers the stop" : ""}`,
      `Stoßdämpfer, der die Last abbremst${stoppcylinder ? ", und ein Zylinder, der den Anschlag hebt und senkt" : ""}`,
      `Amortiguador que frena la carga${stoppcylinder ? " y un cilindro que sube y baja el tope" : ""}`,
    )
    : greppPrimar === "gripper"
    ? (elgripdon
      ? p("Elektriskt gripdon", "Electric gripper", "Elektrischer Greifer", "Pinza eléctrica")
      : p("Pneumatiskt gripdon", "Pneumatic gripper", "Pneumatischer Greifer", "Pinza neumática") + tillbehor)
    : greppPrimar === "vacuum"
    ? (ejektor
      ? p("Vakuumalstring med ejektor", "Vacuum generation with an ejector", "Vakuumerzeugung mit Ejektor", "Generación de vacío con eyector")
      : p("Vakuumgrepp med sugkoppar", "Vacuum grip with suction cups", "Vakuumgriff mit Saugern", "Agarre por vacío con ventosas"))
    : o.isElectric
    ? p("Elektrisk axel med drivsteg och motor", "Electric axis with drive and motor", "Elektrische Achse mit Regler und Motor", "Eje eléctrico con regulador y motor")
    : p("Pneumatisk cylinder", "Pneumatic cylinder", "Pneumatikzylinder", "Cilindro neumático") + tillbehor;
  const rubrik = dampare
    ? p("Stopp med stötdämpare", "Stop with shock absorber", "Anschlag mit Stoßdämpfer", "Tope con amortiguador")
    : greppPrimar === "vacuum"
    ? p("Vakuumgrepp", "Vacuum grip", "Vakuumgriff", "Agarre por vacío")
    : greppPrimar === "gripper"
    ? (elgripdon
      ? p("Elektriskt grepp", "Electric grip", "Elektrischer Griff", "Agarre eléctrico")
      : p("Pneumatiskt grepp", "Pneumatic grip", "Pneumatischer Griff", "Agarre neumático"))
    : sortering
    ? (o.isElectric
      ? p("Elektrisk utskjutare för utsortering", "Electric reject pusher", "Elektrischer Ausschieber", "Expulsor eléctrico")
      : p("Pneumatisk utskjutare för utsortering", "Pneumatic reject pusher", "Pneumatischer Ausschieber", "Expulsor neumático"))
    : (o.isElectric
      ? p("Elektrisk rörelse", "Electric motion", "Elektrische Bewegung", "Movimiento eléctrico")
      : p("Pneumatisk rörelse", "Pneumatic motion", "Pneumatische Bewegung", "Movimiento neumático"));
  const titel = `${rubrik} — ${o.primarySku}`;

  // Kravbilden, per föremål, med bekräftelsen utskriven.
  const perObjekt = new Map<string, string[]>();
  for (const [obj, eg] of VIKTIGA) {
    for (const k of kb.krav.filter((x) => x.objektId === obj && x.egenskap === eg && x.bekraftelse !== "avvisat")) {
      const lista = perObjekt.get(obj) ?? [];
      lista.push(kravrad(k, o.locale));
      perObjekt.set(obj, lista);
    }
  }
  const allaBekraftade = kb.krav.length > 0 && kb.krav.every((k) => k.bekraftelse === "bekraftat" || k.bekraftelse === "avvisat");
  const kravtext = [...perObjekt.entries()]
    .map(([obj, lista]) => {
      const par = OBJEKTNAMN[obj as keyof typeof OBJEKTNAMN];
      return `${par ? paSprak(par, o.locale) : obj}: ${lista.join("; ")}`;
    })
    .join(". ");

  // Beräkningar.
  const berakningar: Berakning[] = [];
  const kk = o.kraftkrav;
  const g = o.griporgan;
  if (greppPrimar && g) {
    // Ett griporgan räknas på gripkraften. Lyftkraften stod här förut, och
    // "Kraft: 981 N" visades bredvid en gripdonsrad som krävde ≈ 5000 N
    // (granskningen 2026-10-14). Lyftet ingår inte i griporganets lösning.
    const namn = greppPrimar === "gripper" ? p("Gripkraft", "Grip force", "Greifkraft", "Fuerza de agarre") : p("Håll-kraft", "Holding force", "Haltekraft", "Fuerza de sujeción");
    berakningar.push(g.n > 0
      ? {
          id: "berakning-gripkraft", namn,
          status: g.angiven ? "utford" : "preliminar",
          resultat: `${g.n} N`,
          metod: g.angiven
            ? p("Angiven kraft, används som den är.", "Stated force, used as is.", "Angegebene Kraft, unverändert übernommen.", "Fuerza indicada, se usa tal cual.")
            : greppPrimar === "gripper"
            ? p("Tumregel: lastens massa × 100 N vid friktionsgrepp med två backar.", "Rule of thumb: load mass × 100 N for a two-jaw friction grip.", "Faustregel: Masse der Last × 100 N bei Reibgriff mit zwei Backen.", "Regla práctica: masa de la carga × 100 N con agarre por rozamiento de dos mordazas.")
            : p("Lastens tyngd × 2 i säkerhet.", "Load weight × 2 for safety.", "Gewichtskraft der Last × 2 als Sicherheit.", "Peso de la carga × 2 por seguridad."),
          saknas: [],
        }
      : {
          id: "berakning-gripkraft", namn, status: "underlag_otillrackligt", resultat: null,
          metod: p("Varken lastens massa eller kraften är angiven.", "Neither the load's mass nor the force is stated.", "Weder die Masse der Last noch die Kraft ist angegeben.", "No se indica ni la masa de la carga ni la fuerza."),
          saknas: [p("lastens massa eller gripkraften", "load mass or grip force", "Masse der Last oder Greifkraft", "masa de la carga o fuerza de agarre")],
        });
  } else if (dampare) {
    // Dämparen väljs efter energin per slag: ½ · m · v².
    const massKrav = kb.krav.find((k) => k.objektId === "produkt" && k.egenskap === "dimensionerande_massa" && typeof k.varde === "number")
      ?? kb.krav.find((k) => k.egenskap === "massa" && (typeof k.varde === "number" || k.intervall));
    const m = typeof massKrav?.varde === "number" ? massKrav.varde : (massKrav?.intervall?.max ?? 0);
    const vKrav = kb.krav.find((k) => k.egenskap === "hastighet" && k.enhet === "m/s" && typeof k.varde === "number");
    const v = typeof vKrav?.varde === "number" ? vKrav.varde : 0;
    const namn = p("Rörelseenergi per slag", "Kinetic energy per stroke", "Bewegungsenergie pro Hub", "Energía cinética por carrera");
    if (m > 0 && v > 0) {
      const e = Math.round(0.5 * m * v * v * 10) / 10;
      berakningar.push({
        id: "berakning-energi", namn, status: "preliminar", resultat: `${tal(e)} J`,
        metod: `½ · m · v² = ½ · ${tal(m)} kg · (${tal(v)} m/s)². ` + p(
          "Driver banan lasten vidare under inbromsningen tillkommer drivkraften × dämparens slag.",
          "If the conveyor keeps driving the load during deceleration, add drive force × damper stroke.",
          "Treibt die Bahn die Last beim Abbremsen weiter an, kommt Antriebskraft × Dämpferhub hinzu.",
          "Si la cinta sigue empujando la carga durante el frenado, sume la fuerza de accionamiento × la carrera del amortiguador.",
        ),
        saknas: [],
      });
    } else {
      berakningar.push({
        id: "berakning-energi", namn, status: "underlag_otillrackligt", resultat: null,
        metod: p("Kräver lastens massa och hastighet vid anslaget.", "Requires the load's mass and its speed at impact.", "Benötigt die Masse der Last und ihre Aufprallgeschwindigkeit.", "Requiere la masa de la carga y su velocidad de impacto."),
        saknas: [...(m > 0 ? [] : [p("lastens massa", "load mass", "Masse der Last", "masa de la carga")]), ...(v > 0 ? [] : [p("hastighet vid anslaget", "speed at impact", "Aufprallgeschwindigkeit", "velocidad de impacto")])],
      });
    }
  } else if (kk && kk.metod !== "ingen" && kk.forceN > 0) {
    berakningar.push({
      id: "berakning-kraft",
      namn: p("Kraft", "Force", "Kraft", "Fuerza"),
      status: kk.metod === "angiven" ? "utford" : "preliminar",
      resultat: `${kk.forceN} N`,
      metod: kk.forklaring,
      saknas: kk.saknas ?? [],
    });
  } else {
    berakningar.push({
      id: "berakning-kraft", namn: p("Kraft", "Force", "Kraft", "Fuerza"), status: "underlag_otillrackligt", resultat: null,
      metod: p("Ingen last eller kraft angiven.", "No load or force stated.", "Weder Last noch Kraft angegeben.", "No se indica ni la carga ni la fuerza."), saknas: [p("lastens massa eller kraften", "load mass or force", "Masse der Last oder Kraft", "masa de la carga o fuerza")],
    });
  }
  if (sortering) {
    berakningar.push({
      id: "berakning-cykeltid", namn: p("Cykeltid för utskjutning och återgång", "Push and return cycle time", "Zykluszeit für Ausschub und Rückhub", "Tiempo de ciclo de empuje y retorno"),
      status: "underlag_otillrackligt", resultat: null,
      metod: p("Kräver minsta produktavstånd, bandhastighet och tillgänglig tid.", "Requires minimum gap, conveyor speed and available time.", "Benötigt Mindestabstand, Bandgeschwindigkeit und verfügbare Zeit.", "Requiere la distancia mínima, la velocidad de la cinta y el tiempo disponible."),
      saknas: kb.saknas.filter((s) => /avstand|cykeltid|utskjutarhastighet|i-foljd/.test(s.id)).map((s) => paSprak([s.sv, s.en], o.locale)),
    });
  }

  // Konfiguration och avvikelser som är öppna.
  const konfiguration = komponenter
    .filter((r) => r.verifiering === "avvikelse" || r.verifiering === "kraver_konfiguration")
    .map((r) => ({ sku: r.sku, roll: r.role, text: r.verifieringsskal ?? "" }));
  const platshallare = komponenter.filter((r) => r.sku === "SPECIFY");

  const k = o.dom.kontrollerat;
  // Prövades ingenting alls sägs det, i stället för "0 av N rader höll", som
  // läses som att varje rad föll (tredje granskningen 2026-10-14).
  const ingetProvat = k.verifierade === 0 && k.blockerande === 0 && k.med_luckor === 0 && k.konfiguration === 0;
  const medDelar = (borjan: string, luckor: string, utanKrav: string, stopp: string) =>
    `${borjan}${k.med_luckor ? `, ${k.med_luckor} ${luckor}` : ""}${k.ej_tillampligt ? `, ${k.ej_tillampligt} ${utanKrav}` : ""}${k.blockerande ? `, ${k.blockerande} ${stopp}` : ""}.`;
  const kontrolltext = ingetProvat
    ? p(
      `Kontroller: inget angivet krav gällde någon av de ${k.rader} raderna, så ingenting har prövats.`,
      `Checks: no stated requirement applied to any of the ${k.rader} rows, so nothing was checked.`,
      `Prüfungen: Keine angegebene Anforderung betraf eine der ${k.rader} Zeilen, daher wurde nichts geprüft.`,
      `Comprobaciones: ningún requisito indicado afectaba a las ${k.rader} líneas, así que no se comprobó nada.`,
    )
    : p(
      medDelar(`Kontroller: ${k.verifierade} av ${k.rader} rader höll mot angivna krav`, "med krav som inte kunde prövas (underlag saknas eller automatisk kontroll stöds inte)", "där inget angivet krav gäller", "som måste åtgärdas före beställning"),
      medDelar(`Checks: ${k.verifierade} of ${k.rader} rows passed against stated requirements`, "with requirements that could not be checked (data missing or no automatic check)", "where no stated requirement applies", "that must be resolved before ordering"),
      medDelar(`Prüfungen: ${k.verifierade} von ${k.rader} Zeilen erfüllen die angegebenen Anforderungen`, "mit Anforderungen, die nicht geprüft werden konnten (Daten fehlen oder keine automatische Prüfung)", "ohne zutreffende Anforderung", "vor der Bestellung zu klären"),
      medDelar(`Comprobaciones: ${k.verifierade} de ${k.rader} líneas cumplen los requisitos indicados`, "con requisitos que no se pudieron comprobar (faltan datos o no hay comprobación automática)", "sin ningún requisito aplicable", "que deben resolverse antes de pedir"),
    );

  const oppnaPunkter = [
    ...kb.osakra.map((t) => pick(o.locale, t.fraga)),
    ...kb.saknas.map((s) => paSprak([s.sv, s.en], o.locale)),
  ];

  const stycken: string[] = [];
  stycken.push(`${p("Lösningsprincip", "Solution principle", "Lösungsprinzip", "Principio de la solución")}: ${princip}. ${p("Primär komponent", "Primary component", "Hauptkomponente", "Componente principal")}: ${o.primarySku}${o.primaryName ? ` (${o.primaryName})` : ""}.`);
  if (kravtext) {
    stycken.push(`${allaBekraftade
      ? p("Kravbild (bekräftad)", "Requirements (confirmed)", "Anforderungen (bestätigt)", "Requisitos (confirmados)")
      : p("Kravbild (tolkad ur beskrivningen, ej bekräftad)", "Requirements (interpreted from the description, not confirmed)", "Anforderungen (aus der Beschreibung gelesen, nicht bestätigt)", "Requisitos (interpretados a partir de la descripción, sin confirmar)")} — ${kravtext}.`);
  }
  for (const b of berakningar) {
    const status = b.status === "preliminar" ? p("preliminär uppskattning", "preliminary estimate", "vorläufige Schätzung", "estimación preliminar")
      : b.status === "utford" ? p("angiven", "stated", "angegeben", "indicada")
      : p("underlag otillräckligt", "insufficient data", "Daten unzureichend", "datos insuficientes");
    stycken.push(`${b.namn}: ${b.resultat ?? "—"} (${status}).${b.saknas.length ? ` ${p("Saknas", "Missing", "Es fehlt", "Falta")}: ${b.saknas.join(", ")}.` : ""}`);
  }
  if (konfiguration.length) {
    stycken.push(`${p("Öppen konfiguration", "Open configuration", "Offene Konfiguration", "Configuración pendiente")}: ${konfiguration.map((x) => `${x.roll} — ${x.text}`).join(" ")}`);
  }
  if (platshallare.length) {
    stycken.push(`${p("Platshållare utan artikel", "Placeholders without an item", "Platzhalter ohne Artikel", "Posiciones sin artículo")}: ${platshallare.map((r) => r.role).join("; ")}.`);
  }
  stycken.push(kontrolltext);
  if (oppnaPunkter.length) {
    stycken.push(`${p("Öppna frågor", "Open questions", "Offene Fragen", "Preguntas abiertas")}: ${oppnaPunkter.join("; ")}.`);
  }
  stycken.push(pick(o.locale, SAKERHETSTEXT));

  const status: Resultatstatus = {
    underlagKomplett: kb.saknas.length === 0 && kb.osakra.length === 0,
    dimensioneringUtford: berakningar.every((b) => b.status === "utford"),
    kompatibilitetKontrollerad: k.med_luckor === 0 && k.blockerande === 0 && k.underlag_saknas === 0 && k.verifierade > 0,
    bestallningskoderKompletta: platshallare.length === 0 && !komponenter.some((r) => r.verifiering === "kraver_konfiguration"),
  };

  return { titel, princip, text: stycken.join("\n\n"), berakningar, oppnaPunkter, konfiguration, status };
}

/**
 * Meningar i modellskriven prosa som påstår säkerhet. Modellen skriver
 * fortfarande alternativens motivering; ett påstående om att säkerheten är
 * säkerställd får aldrig nå kunden (manualens punkt 5.5).
 */
const SAKERHETSPASTAENDE = /säkerhet\w*\s+(?:säkerställ|garanter|uppfyll)\w*|säkerställ\w*\s+(?:säkerhet|säker drift)|garanter\w*\s+(?:säkerhet|säker)|\bsafety\s+is\s+(?:ensured|guaranteed)|ensur\w*\s+safety|guarantee\w*\s+safety|\bsafe\s+operation\s+is\s+ensured/i;

// Lämplighet för säkerhet som underlaget inte bär (kundgranskningen
// 2026-11-13): "uppfyller PL d", "lämplig för säkerhetskritiska
// tillämpningar", "säker för operatören", "montering med hög säkerhet".
// Ingen komponent i en stycklista uppfyller en prestandanivå -- det gör
// säkerhetsfunktionen, efter riskbedömning och validering.
const LAMPLIGHETSPASTAENDE = new RegExp([
  String.raw`\b(?:uppfyller|klarar|motsvarar|meets|complies\s+with|compliant\s+with|achieves|erfüllt|erreicht|cumple)\s+(?:kraven\s+(?:för|på|i)\s+|the\s+requirements\s+of\s+|die\s+anforderungen\s+(?:von|der)\s+)?(?:PL\s?[a-e]\b|SIL\s?\d|kategori\s?[B1-4]\b|category\s?[B1-4]\b|kategorie\s?[B1-4]\b|(?:EN\s?)?ISO\s?13849|IEC\s?6(?:2061|1508))`,
  String.raw`(?:lämplig\w*|passar|godkänd|suitable|approved|geeignet|zugelassen|adecuad\w*|apt[oa]s?)\s+(?:för|for|für|para)\s+(?:\w+\s+){0,2}(?:säkerhetskritisk|säkerhetsfunktion|personsäkerhet|personskydd|safety[- ]critical|safety\s+functions?|personnel\s+safety|sicherheitskritisch|sicherheitsfunktion|seguridad\s+crítica|funciones\s+de\s+seguridad)`,
  String.raw`\bsäker\w*\s+för\s+(?:personal|operatör\w*|människor|personer)|\bsafe\s+for\s+(?:operators?|personnel|people|workers)|\bsicher\s+für\s+(?:bediener|personal|menschen)|\bsegur[oa]\s+para\s+(?:operarios|personal|personas)`,
  String.raw`\bhög\s+säkerhet|\bhigh\s+(?:level\s+of\s+)?safety\b|\bhohe[rn]?\s+sicherheit|\balta\s+seguridad`,
].join("|"), "i");

// Skydd mot fall eller tryckförlust som tillskrivs något annat än en broms
// (kritikerrundan 2026-11-18): "ISO 15552-cylinder med pålitlig tätning för
// kontrollerad vertikal lyftning och skydd vid tryckförlust", fast kunden
// skrivit att personal arbetar under lasten. En cylinder, en tätning eller en
// backventil håller inte lasten vid slangbrott eller nödstopp. En mening om
// vad en broms gör står kvar ("Stångbromsen håller lasten vid tryckfall").
const FALLSKYDDSPASTAENDE = new RegExp([
  String.raw`\bskydd\w*\s+(?:vid|mot)\s+(?:tryck\w*|luft\w*|fall\w*|ras\b)`,
  String.raw`\bförhindra\w*\s+(?:att\s+(?:lasten|den)\s+(?:faller|sjunker|rasar)|fall\b|ras\b)`,
  String.raw`\bprotect\w*\s+(?:against|on|from|in\s+case\s+of)\s+(?:a\s+)?(?:pressure|air|falling|drop)`,
  String.raw`\bprevent\w*\s+(?:the\s+load\s+from\s+)?(?:falling|dropping)`,
  String.raw`\bschutz\s+(?:bei|gegen|vor)\s+(?:druck\w*|luft\w*|absturz\w*|herabfallen)`,
  String.raw`\bverhinder\w*\s+(?:das\s+|ein\s+)?(?:absinken|herabfallen|abstürzen|abstürzen\s+der\s+last)`,
  String.raw`\bprotecci\S*\s+(?:ante|contra|en\s+caso\s+de)\s+(?:la\s+|una\s+)?(?:pérdida|caída|fallo)`,
  String.raw`\bevita\w*\s+(?:la\s+caída|que\s+la\s+carga\s+caiga)`,
  // Nattestet 2026-11-19: "kan lyfta 40 kg vertikalt och hålla lasten vid
  // tryckförlust" om en vanlig dubbelverkande cylinder.
  String.raw`\bhåll\w*\s+(?:kvar\s+)?(?:lasten|den)\s+(?:kvar\s+)?(?:vid|under|om)\s+(?:tryck\w*|luft\w*|ström\w*)`,
  String.raw`\bhold\w*\s+(?:the\s+)?load\s+(?:on|when|during|if|in\s+case\s+of)\s+(?:a\s+)?(?:pressure|air|power)`,
  String.raw`\bhält\s+die\s+Last\s+(?:auch\s+)?(?:bei|während)\s+(?:Druck\w*|Luft\w*|Strom\w*)`,
  String.raw`\b(?:sujeta|mantiene|retiene)\w*\s+la\s+carga\s+(?:ante|en\s+caso\s+de|durante)\s+(?:la\s+|una\s+)?(?:pérdida|caída|fallo)`,
].join("|"), "i");
const BROMS = /broms|rod.?lock|brake|bremse|freno|bloqueo\s+de\s+vástago/i;

export function utanSakerhetspastaenden(text: string): string {
  if (!text) return text;
  const meningar = text.match(/[^.!?]+[.!?]*/g) ?? [text];
  return meningar
    .filter((m) => !SAKERHETSPASTAENDE.test(m) && !LAMPLIGHETSPASTAENDE.test(m))
    .filter((m) => !(FALLSKYDDSPASTAENDE.test(m) && !BROMS.test(m)))
    .join("").trim();
}

/**
 * Säkerhetsrutan överst i svaret vid vertikal last (kritikerrundan
 * 2026-11-18). Kravet på broms stod förut bara i stycklistan och i det
 * fjärde kortet, medan modellens sammanfattning lovade skydd. Med personal
 * under lasten räcker ingen backventil: lasten ska hållas mekaniskt, och
 * säkerhetsnivån bestäms i maskinens riskbedömning, inte av en komponent.
 */
export function fallsakerhetstext(locale: string, personalUnder: boolean): string {
  const t: Record<string, [string, string]> = {
    sv: [
      "⚠️ Personal under lasten. En cylinder håller inte lasten när trycket faller, en slang går sönder eller nödstoppet löser ut. Det krävs en mekanisk broms som håller lasten utan luft och ström: stångbroms på en cylinder, hållbroms på en elektrisk axel. En backventil räcker inte ensam. Säkerhetsnivån (PL) och hur säkerhetsfunktionen byggs och valideras bestäms i maskinens riskbedömning.",
      "⚠️ Vertikal last. En cylinder håller inte lasten när trycket faller. En pilotstyrd backventil håller kvar trycket men inte lasten vid slangbrott eller nödstopp. Får lasten aldrig falla krävs en mekanisk broms: stångbroms på en cylinder, hållbroms på en elektrisk axel.",
    ],
    en: [
      "⚠️ People under the load. A cylinder does not hold the load when pressure drops, a hose bursts or the emergency stop trips. A mechanical brake that holds the load without air or power is required: a rod lock on a cylinder, a holding brake on an electric axis. A check valve alone is not enough. The safety level (PL) and how the safety function is built and validated are set by the machine's risk assessment.",
      "⚠️ Vertical load. A cylinder does not hold the load when pressure drops. A pilot-operated check valve traps the pressure but does not hold the load through a hose rupture or an emergency stop. If the load must never fall, a mechanical brake is required: a rod lock on a cylinder, a holding brake on an electric axis.",
    ],
    de: [
      "⚠️ Personen unter der Last. Ein Zylinder hält die Last nicht, wenn der Druck abfällt, ein Schlauch platzt oder der Not-Halt auslöst. Erforderlich ist eine mechanische Bremse, die die Last ohne Luft und Strom hält: eine Kolbenstangenbremse am Zylinder, eine Haltebremse an der elektrischen Achse. Ein Rückschlagventil allein reicht nicht. Das Sicherheitsniveau (PL) sowie Aufbau und Validierung der Sicherheitsfunktion ergeben sich aus der Risikobeurteilung der Maschine.",
      "⚠️ Vertikale Last. Ein Zylinder hält die Last nicht, wenn der Druck abfällt. Ein entsperrbares Rückschlagventil hält den Druck, aber nicht die Last bei Schlauchbruch oder Not-Halt. Darf die Last nie fallen, ist eine mechanische Bremse erforderlich: eine Kolbenstangenbremse am Zylinder, eine Haltebremse an der elektrischen Achse.",
    ],
    es: [
      "⚠️ Personas bajo la carga. Un cilindro no sujeta la carga cuando cae la presión, revienta una manguera o se activa la parada de emergencia. Se requiere un freno mecánico que sujete la carga sin aire ni corriente: un bloqueo de vástago en un cilindro, un freno de mantenimiento en un eje eléctrico. Una válvula antirretorno sola no basta. El nivel de seguridad (PL) y cómo se construye y valida la función de seguridad los determina la evaluación de riesgos de la máquina.",
      "⚠️ Carga vertical. Un cilindro no sujeta la carga cuando cae la presión. Una válvula antirretorno pilotada retiene la presión, pero no sujeta la carga ante una rotura de manguera o una parada de emergencia. Si la carga nunca debe caer, se requiere un freno mecánico: un bloqueo de vástago en un cilindro, un freno de mantenimiento en un eje eléctrico.",
    ],
  };
  const [personal, vertikal] = t[locale] ?? t.en;
  return personalUnder ? personal : vertikal;
}
