/**
 * Engelska, tyska och spanska ord med sin svenska motsvarighet.
 *
 * Motorns detektorer växte fram på svenska. När de andra språken kom till fick
 * varje detektor egna tillägg, och de hamnade i otakt: den 2026-12-23 gav samma
 * utskjutare en elaxel på tyska och en kolvstångslös cylinder på spanska.
 * Nu läggs det svenska ordet till EN gång här, och detektorer som bara frågar
 * om ett ord finns läser texten genom medSvenskaOrd().
 *
 * Gäller inte detektorer som läser ett tal intill ordet (slag, precision,
 * borrning): där spelar platsen roll, och orden står i det egna mönstret.
 *
 * fyra-sprak.test.ts läser samma uppgifter på fyra språk och ska ge samma svar.
 */

// \b ser inte åäöüßñ som bokstäver: "Öl" och "ánodo" behöver egna gränser.
const FORE = String.raw`(?<![a-zåäöüßáéíóúñ])`;
const EFTER = String.raw`(?![a-zåäöüßáéíóúñ])`;
const ord = (monster: string) => new RegExp(`${FORE}(?:${monster})${EFTER}`, "i");
const B = "[a-zåäöüßáéíóúñ]*";
const TYSKA_ORD = String.raw`${FORE}(?:und|mit|für|der|die|das|im|von|bei|eine[nmrs]?|kein)${EFTER}`;
const TYSKA = String.raw`^(?=[\s\S]*${TYSKA_ORD})`;
const EJ_TYSKA = String.raw`^(?![\s\S]*${TYSKA_ORD})`;

const ORDLISTA: ReadonlyArray<readonly [RegExp, string]> = [
  // Drift
  [ord(String.raw`(?:a)?round the clock|rund um die uhr|dauerbetrieb|durchgehender betrieb|las 24 horas(?: del día)?|24 horas al día|24 hours a day|24 stunden (?:am|pro) tag|día y noche|funcionamiento continuo`), "dygnet runt"],
  [ord(String.raw`(?:3|three|drei|tres)[\s-]?(?:shifts?|schicht${B}|turnos)`), "3-skift"],
  [ord(`(?:kosten|preis)?günstig${B}|preiswert${B}|inexpensive|affordable|económic${B}|barat${B}|bajo cost[eo]`), "billig"],
  // Smuts. "Ölfrei", "staubfrei" och "sin polvo" är motsatsen.
  [ord(`dust(?!-?\\s?free)${B}|staub(?!frei|saug)${B}|(?<!sin |libre de |libres de )polv${B}`), "damm"],
  [ord(`dirty?|schmutz${B}|verschmutz${B}|suci[oa]s?|suciedad`), "smuts"],
  [ord(`(?<!no |without )oil(?![\\s-]?free)|ölnebel|(?<!sin |libre de )aceite`), "olja"],
  // "Öl" är olja på tyska och en dryck på svenska: meningens småord avgör.
  [new RegExp(`${TYSKA}[\\s\\S]*${FORE}öl${EFTER}`, "i"), "olja"],
  [new RegExp(`${EJ_TYSKA}[\\s\\S]*${FORE}(?:öl|ölburk${B}|ölflask${B})${EFTER}`, "i"), "livsmedel"],
  [ord(`späne[n]?|metallspäne[n]?|virutas?|chips|swarf|shavings`), "spån"],
  [ord(`coolant|cutting fluid|kühlmittel|kühlschmierstoff${B}|taladrina|líquido refrigerante`), "kylvätska"],
  // Miljö och bransch
  [ord(`outdoors?|im freien|außenbereich|al aire libre|intemperie`), "utomhus"],
  [ord(`feucht${B}|humid${B}|moist${B}|húmed${B}|humedad`), "fukt"],
  [ord(`wash-?\\s?down${B}|${B}reinigung|abspritz${B}|abwasch${B}|lavad${B}|limpieza${B}`), "tvätt"],
  [ord(`(?:schlacht|metzger|fleisch|lebensmittel|molkerei|käse|milch|geflügel|bäckerei|brauerei|getränke?|schokolade|süßwaren|wurst|gemüse|kartoffel|hähnchen)${B}|obst|kaffee|matadero|alimentos?|alimentari${B}|carnes?|cárnic${B}|láct${B}|lechería|quesos?|leche|panadería|cervecería|bebidas?|chocolates?|frutas?|verduras?|patatas?|café|huevos?|pollos?|salchichas?|pescados?|slaughter${B}|abattoir|butcher${B}|sausages?|vegetables?|fruits?|milk|bread|chicken|eggs?|coffee`), "livsmedel"],
  [ord(`pharma${B}|arzneimittel${B}|farmac[eé]utic${B}`), "läkemedel"],
  [ord(`reinr[aä]um${B}|clean\\s?rooms?|salas? (?:limpias?|blancas?)`), "renrum"],
  [ord(`trockenr[aä]um${B}|dry\\s?rooms?|salas? secas?`), "torrum"],
  [ord(`esd[\\s-]?(?:geschützt|schutz|sicher|gerecht|protected|protection)${B}|protección esd|protegid[oa] contra esd`), "ESD-säker"],
  [ord(`corros${B}|korros${B}|rostfrei${B}|stainless|acero inoxidable`), "korrosion"],
  [ord(`chemi(?:cal|kal|sch)${B}|químic${B}`), "kemikalie"],
  [ord(`end[\\s-]?position (?:sens|detect)${B}|limit (?:sensors?|switch(?:es)?)|(?:endlagen|positions)(?:sensor|schalter|abfrage|erkennung|erfassung|überwachung|meldung|rückmeldung)${B}|näherungsschalter${B}|finales de carrera|(?:sensor(?:es)?|detector(?:es)?|detección|detectar|señal) (?:de |del |el )?(?:fin(?:al)? de carrera|posición(?: final)?|proximidad)|gränslägesbrytare|gränslägen?`), "ändlägesgivare"],
  // Drivning
  [ord(`druckluft${B}|compressed air|aire comprimido|pneumatisch${B}|pneumatics?|neumátic${B}`), "tryckluft"],
  [ord(`(?:keine?n?|ohne|fehlende) druckluft|(?:no hay|sin|no tenemos|falta de) aire comprimido`), "ingen tryckluft"],
  [ord(`elektrozylinder${B}|elektrisch${B} (?:zylinder|achse|linear${B}|antrieb|aktuator)${B}|linearachse${B}|kugelgewinde${B}|schrittmotor${B}|zahnriemen${B}|(?:cilindro|eje|actuador|accionamiento) eléctrico|husillo de bolas|correa dentada|motor paso a paso`), "elaxel"],
  [ord(`(?:several|multiple|intermediate|programmable) (?:stop )?positions?|mehreren? (?:halte)?positionen|zwischenposition${B}|(?:varias|múltiples) (?:posiciones|paradas)|posici(?:ón|ones) intermedias?`), "flera lägen"],
  [ord(`(?:three|four|five|six|seven|eight|ten|[3-9]|[1-9]\\d) (?:stop )?(?:positions|stops)|(?:drei|vier|fünf|sechs|sieben|acht|zehn|[3-9]|[1-9]\\d) (?:halte)?(?:positionen|punkten?)|(?:tres|cuatro|cinco|seis|siete|ocho|diez|[3-9]|[1-9]\\d) (?:posiciones|paradas)`), "flera lägen"],
  // Rörelser och delar
  [ord(`${B}zylinder${B}|cilindros?`), "cylinder"],
  [ord(`(?:an|hoch)?heb(?:en|t)|lift(?:s|ing|ed)?|elev(?:a|an|ar)|levant(?:a|an|ar)|elevador${B}|mesa elevadora|hub(?:tisch|zylinder|einheit|werk)${B}|${B}aufzug${B}|hoist${B}`), "lyfta"],
  [ord(`(?:ein|ver)?press(?:en|t)|prensa(?:r|n)?`), "pressa"],
  [ord(`clamp(?:s|ed|ing)?(?! unit)|klemm(?:en|t)|(?:ein|fest)?spann(?:en|t)|sujetar?|apretar`), "klämma"],
  [ord(`must not (?:fall|drop)|may not fall|darf[^.]{0,40}nicht[^.]{0,15}(?:fallen|absinken|herunterfallen)|no (?:debe|puede) caer(?:se)?`), "får inte falla"],
  [ord(`rod (?:lock|clamp|brake)|klemmeinheit|stangenklemmung|bloqueo del vástago|freno de vástago`), "stångbroms"],
  [ord(`dreh(?:en|t|tisch${B}|antrieb${B})|schwenk${B}|gir(?:a|ar|an|atori[oa]s?)|rotary|turntable|mesa giratoria`), "vridning"],
  [ord(`${B}greifer${B}|pinzas?`), "gripper"],
  [ord(`(?:er)?greif(?:en|t)|agarran?|agarrar|coger|recoger|picks?|picking`), "greppa"],
  // Från ett band
  [ord(`conveyors?|förderband${B}|förderbänder${B}|rollenbahn${B}|cintas?(?: transportadoras?)?|transportador(?:es)?`), "transportband"],
  [ord(`push(?:es|ed|ing)?\\s[^.]{0,40}\\soff|(?:ab|aus)(?:zu)?schieb${B}|expuls${B}`), "skjuta av"],
  [ord(`ausschleus${B}|aussortier${B}|desviar|rechaz${B}`), "sortera ut"],
  [ord(`${B}saug(?:er|ern|greifer|napf|näpfe[n]?)|ventosas?|vacío|suction cups?`), "sugkopp"],
  [ord(`glasscheiben?|vidrios?|cristal(?:es)?`), "glas"],
  [ord(`leiterplatten?|placas? de circuitos?|circuit boards?`), "kretskort"],
  [ord(`${B}genauigkeit|präzis${B}|exactitud|repetibilidad`), "noggrannhet"],
  [ord(`stoßdämpfer${B}|amortiguador(?:es)?`), "stötdämpare"],
  [ord(`druckregler|druckminderer|pressure regulators?|reguladore?s? de presión`), "tryckregulator"],
  [ord(`electroválvulas?|solenoid valves?`), "magnetventil"],
  [ord(`air preparation${B}|air treatment|wartungseinheit${B}|druckluftaufbereitung|unidad(?:es)? de mantenimiento|(?:preparación|tratamiento) del aire`), "luftberedning"],
  [ord(`schl[aä]uch${B}|verschraubung${B}|manguer${B}|tubos?|racor(?:es)?|tubing|hoses?`), "slang"],
  [ord(`geführte[nrms]? (?:zylinder|antrieb)|verdrehgesichert${B}|guided|(?:cilindro|actuador) guiado|sin giro`), "vridskydd"],
];

let senaste: { text: string; ut: string } | null = null;

/** Texten med de svenska orden för det som står på engelska, tyska eller spanska. */
export function medSvenskaOrd(text: string): string {
  if (senaste?.text === text) return senaste.ut;
  const tillagg = new Set<string>();
  for (const [re, svenska] of ORDLISTA) if (re.test(text)) tillagg.add(svenska);
  // Punkt emellan: mönster som läser inom en sats ska inte se två tillagda ord som en fras.
  const ut = tillagg.size ? `${text}\n. ${[...tillagg].join(" . ")} .` : text;
  senaste = { text, ut };
  return ut;
}
