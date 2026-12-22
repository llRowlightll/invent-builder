import { valueLabel as svenskEtikett, paramLabel as svenskRubrik } from "./catalog/labels-sv.ts";
import { type Fras, skapaFrasmotor } from "./frasmotor.ts";
import { EGENNAMN, RADER } from "./specvarden.ts";

/**
 * Konfiguratorns rubriker, val och tillbehör på fyra språk.
 *
 * `configurator_params.label` och `configurator_param_values.label` är EN
 * kolumn. Äldre familjer är skrivna på engelska, SMC-familjerna och DSBC på
 * svenska. Granskningen 2026-12-22: en tysk kund fick "Påbyggd klämenhet" och
 * en svensk fick "Foot mounting". labels-sv.ts har svenskan för de engelska;
 * resten översätts här, fras för fras (frasmotor.ts), och originalet står kvar
 * om inte hela texten går att översätta.
 *
 * En rad per fras: svenska|engelska|tyska|spanska. Ett led som börjar med
 * bindestreck hör ihop med siffran före ("3-tråd").
 */
/** Serienamn och protokoll som ser ut som ord men ska stå kvar. */
const SERIER = ["Powerslide", "Proline", "Slideline", "Clean", "Pro", "Ultra", "Helicoil", "UNITOP", "Uni", "Han", "Niro", "Cu", "Zn", "Ni", "CrNiS", "CrNiMo", "Rc", "Mbit", "QuickConnect", "POWERLINK", "Ethernet", "CompoNet", "LINTRA", "Plus", "SFI-plus", "NEMA", "SMx", "Nil", "MXS", "Profibus", "sub", "byte", "Tandem", "Delta", "run", "tee"];

const TEXT = `
utan dämpning|no cushioning|ohne Dämpfung|sin amortiguación
-läges dubbel 3-portsventil|-position dual 3-port valve|-Stellungs-Doppel-3-Wege-Ventil| posiciones, válvula doble de 3 vías
-läges enkel|-position single|-Stellungs-Einzelventil| posiciones simple
-läges|-position| Stellungen| posiciones
enkel kolvstång|single rod|einseitige Kolbenstange|vástago simple
fläns nema|NEMA flange|Flansch NEMA|brida NEMA
2 t-spår upptill|2 T-slots on top|2 T-Nuten oben|2 ranuras en T arriba
2 t-spår nedtill|2 T-slots at the bottom|2 T-Nuten unten|2 ranuras en T abajo
2 t-spår till vänster|2 T-slots on the left|2 T-Nuten links|2 ranuras en T a la izquierda
2 t-spår till höger|2 T-slots on the right|2 T-Nuten rechts|2 ranuras en T a la derecha
i/o-kabel|I/O cable|E/A-Kabel|cable de E/S
fast dämpning i en ände|fixed one end|einseitig fest|fija en un extremo
justerbar i båda ändar|adjustable both ends|beidseitig einstellbar|ajustable en ambos extremos
elastisk i båda ändar|elastic both ends|beidseitig elastisch|elástica en ambos extremos
avluftat mittläge|exhaust centre|Mittelstellung entlüftet|centro a escape
stängt mittläge|closed centre|Mittelstellung geschlossen|centro cerrado
trycksatt mittläge|pressure centre|Mittelstellung belüftet|centro a presión
slag|stroke|Hub|carrera
mm slag|mm stroke|mm Hub|mm de carrera
mm slagjustering på höger sida|mm stroke adjustment on the right|mm Hubeinstellung rechts|mm de ajuste de carrera a la derecha
mm slagjustering på vänster sida|mm stroke adjustment on the left|mm Hubeinstellung links|mm de ajuste de carrera a la izquierda
mm slagjustering på båda sidor|mm stroke adjustment on both sides|mm Hubeinstellung beidseitig|mm de ajuste de carrera en ambos lados
din-skena för|DIN rail for|DIN-Schiene für|carril DIN para
skena för|rail for|Schiene für|carril para
stationer|stations|Plätze|estaciones
platser|stations|Plätze|estaciones
längre än rampen|longer than the manifold|länger als der Ventilblock|más largo que el bloque
längre än standard|longer than standard|länger als Standard|más largo que el estándar
rak|straight|gerade|recto
vinklad|angled|gewinkelt|acodado
tvåfärgsindikering|two-colour indication|zweifarbige Anzeige|indicación de dos colores
-tråd|-wire|-adrig| hilos
-ledare|-wire|-adrig| hilos
fläns|flange|Flansch|brida
bara dc|DC only|nur DC|solo DC
bara ac|AC only|nur AC|solo AC
negativ common|negative common|gemeinsamer Minus|común negativo
positiv common|positive common|gemeinsamer Plus|común positivo
minuskommun|negative common|gemeinsamer Minus|común negativo
pluskommun|positive common|gemeinsamer Plus|común positivo
kräver si-enhet|requires SI unit|benötigt SI-Einheit|requiere unidad SI
vattentät|water-resistant|wasserfest|resistente al agua
tum|inch|Zoll|pulgadas
vinkelrät anslutning|perpendicular entry|senkrechter Kabelabgang|salida perpendicular
-kontakt| connector|-Stecker| conector
-kontakter| connectors|-Stecker| conectores
stigning|lead|Steigung|paso
hög stigning|high lead|große Steigung|paso largo
låg stigning|low lead|kleine Steigung|paso corto
mellanstigning|medium lead|mittlere Steigung|paso medio
reducering|reducer|Reduzierung|reductor
han|male|Außengewinde|macho
hon|female|Innengewinde|hembra
fria ledare|flying leads|offene Kabelenden|cables libres
utväxling|gear ratio|Übersetzung|relación de reducción
reed utan indikering|reed without indicator|Reed ohne Anzeige|Reed sin indicador
bara rund knapp|round button only|nur runder Knopf|solo botón redondo
standard är|standard:|Standard:|estándar:
borstlös motor med broms|brushless motor with brake|bürstenloser Motor mit Bremse|motor sin escobillas con freno
borstlös motor med broms och växellåda|brushless motor with brake and gearbox|bürstenloser Motor mit Bremse und Getriebe|motor sin escobillas con freno y reductor
borstlös motor med växellåda|brushless motor with gearbox|bürstenloser Motor mit Getriebe|motor sin escobillas con reductor
borstlös motor|brushless motor|bürstenloser Motor|motor sin escobillas
motor|motor|Motor|motor
levereras omonterade|supplied unmounted|lose beigelegt|se suministran sin montar
medföljer omonterat|supplied unmounted|lose beigelegt|se suministra sin montar
medföljer omonterad|supplied unmounted|lose beigelegt|se suministra sin montar
ventilplattan medföljer omonterad|valve plate supplied unmounted|Ventilplatte lose beigelegt|la placa de válvula se suministra sin montar
kopplingar medföljer lösa|fittings supplied loose|Verschraubungen lose beigelegt|racores suministrados sueltos
medföljer|included|im Lieferumfang|incluido
motor i standardläge|motor in standard position|Motor in Standardlage|motor en posición estándar
inte s-kit|not S kit|nicht S-Kit|no con kit S
inte l-kit|not L kit|nicht L-Kit|no con kit L
värmebeständig bälg|heat-resistant rod boot|hitzebeständiger Faltenbalg|fuelle resistente al calor
bälg i nylonduk|nylon tarpaulin rod boot|Faltenbalg aus Nylongewebe|fuelle de lona de nailon
bälg i nylon|nylon rod boot|Faltenbalg aus Nylon|fuelle de nailon
bälg på lagerlocket|bellows on the bearing cover|Faltenbalg am Lagerdeckel|fuelle en la tapa del cojinete
extern pilot|external pilot|externe Vorsteuerung|pilotaje externo
intern pilot|internal pilot|interne Vorsteuerung|pilotaje interno
extern pilotluft|external pilot air|externe Vorsteuerluft|aire de pilotaje externo
opolär|non-polar|unpolar|no polar
gänga|thread|Gewinde|rosca
-gänga| thread|-Gewinde| rosca
skena|rail|Schiene|carril
din-skena|DIN rail|DIN-Schiene|carril DIN
med|with|mit|con
utan|without|ohne|sin
och|and|und|y
eller|or|oder|o
för|for|für|para
bara|only|nur|solo
endast|only|nur|solo
inte|not|nicht|no
ej|not|nicht|no
på|on|an|en
vid|at|bei|en
max|max.|max.|máx.
ca|approx.|ca.|aprox.
-enheter| units|-Einheiten| unidades
-enhet| unit|-Einheit| unidad
bara specificerad layout|specified layout only|nur spezifiziertes Layout|solo disposición especificada
inbyggd magnet för givare|built-in magnet for sensors|eingebauter Magnet für Sensoren|imán integrado para detectores
inbyggd magnet|built-in magnet|eingebauter Magnet|imán integrado
låg hastighet|low speed|niedrige Geschwindigkeit|baja velocidad
mycket låg hastighet|very low speed|sehr niedrige Geschwindigkeit|velocidad muy baja
munstycke|nozzle|Düse|boquilla
kroppsportad|body ported|Anschlüsse im Gehäuse|conexiones en el cuerpo
basmonterad|base mounted|Grundplattenmontage|montaje en base
basmonterad med underplatta|base mounted with sub-plate|Grundplattenmontage mit Anschlussplatte|montaje en base con placa base
topportad|top ported|Anschlüsse oben|conexiones superiores
bottenportad|bottom ported|Anschlüsse unten|conexiones inferiores
sidoportad|side ported|Anschlüsse seitlich|conexiones laterales
bara topportad ventil|top ported valve only|nur Ventil mit Anschlüssen oben|solo válvula con conexiones superiores
kontakt|connector|Stecker|conector
rak kontakt|straight connector|gerader Stecker|conector recto
vinklad kontakt|angled connector|Winkelstecker|conector acodado
robotkabel|robotic cable|Roboterkabel|cable robótico
standardkabel|standard cable|Standardkabel|cable estándar
kabel|cable|Kabel|cable
växelfäste|gear mount|Getriebeaufnahme|montaje de reductor
motorfäste|motor mount|Motoraufnahme|montaje de motor
slang|tubing|Schlauch|tubo
-slang| tubing|-Schlauch| tubo
på andra sidan|on the other side|auf der anderen Seite|en el otro lado
integrerad växel|integrated gear|integriertes Getriebe|reductor integrado
stegmotor med broms och pulsgivare|stepper motor with brake and encoder|Schrittmotor mit Bremse und Encoder|motor paso a paso con freno y encoder
stegmotor med broms|stepper motor with brake|Schrittmotor mit Bremse|motor paso a paso con freno
stegmotor|stepper motor|Schrittmotor|motor paso a paso
batterilös absolut stegmotor|battery-less absolute stepper motor|batterieloser absoluter Schrittmotor|motor paso a paso absoluto sin batería
servomotor|servo motor|Servomotor|servomotor
reed|reed|Reed|Reed
tumslang|inch tubing|Zollschlauch|tubo en pulgadas
utvändig gänga|male thread|Außengewinde|rosca macho
invändig gänga|female thread|Innengewinde|rosca hembra
slangmått|tubing size|Schlauchgröße|medida del tubo
intern|internal|intern|interno
bara gummitätning|rubber seal only|nur Gummidichtung|solo junta de goma
bara metalltätning|metal seal only|nur Metalldichtung|solo junta metálica
metalltätning|metal seal|Metalldichtung|junta metálica
dubbelt gaffelfäste|double clevis|Gabelschwenkbefestigung|fijación oscilante hembra
enkelt gaffelfäste|single clevis|Schwenkbefestigung|fijación oscilante macho
gaffelfäste|clevis|Schwenkbefestigung|fijación oscilante
integrerat gaffelfäste|integrated clevis|integrierte Schwenkbefestigung|fijación oscilante integrada
dubbelt gaffelfäste med snabbsprint och t-fäste|double clevis with quick pin and T-bracket|Gabelschwenkbefestigung mit Schnellbolzen und T-Halterung|fijación oscilante hembra con pasador rápido y soporte en T
bara dubbelt gaffelfäste d och tappfäste t|double clevis D and trunnion T only|nur Gabelschwenkbefestigung D und Schwenkzapfen T|solo fijación oscilante hembra D y muñón T
rostfria skruvar|stainless screws|Edelstahlschrauben|tornillos de acero inoxidable
std skruvar|std. screws|Std.-Schrauben|tornillos est.
standardskruvar|standard screws|Standardschrauben|tornillos estándar
standard|standard|Standard|estándar
kolvstångskåpa|rod cover|Kolbenstangenabdeckung|cubierta del vástago
bistabil|bistable|bistabil|biestable
monostabil|monostable|monostabil|monoestable
vinkel nedåt|angled downwards|Winkel nach unten|acodado hacia abajo
vinkel uppåt|angled upwards|Winkel nach oben|acodado hacia arriba
vinkel|elbow|Winkel|codo
reducernippel till|reducer nipple to|Reduziernippel auf|manguito reductor a
reducernippel|reducer nipple|Reduziernippel|manguito reductor
profilbredd|profile width|Profilbreite|anchura del perfil
svetsfett|weld-resistant grease|Schweißfett|grasa para soldadura
mm/varv|mm/rev|mm/U|mm/vuelta
ljus och skyddsdiod|light and surge suppressor|LED und Schutzdiode|LED y supresor de picos
ljus och spärrdiod|light and surge suppressor|LED und Schutzdiode|LED y supresor de picos
ljus/spärrdiod|light/surge suppressor|LED/Schutzdiode|LED/supresor de picos
utan ljus/spärrdiod|without light/surge suppressor|ohne LED/Schutzdiode|sin LED ni supresor de picos
ljus/spärrdiod z|light/surge suppressor Z|LED/Schutzdiode Z|LED/supresor de picos Z
bara med ljus z eller nz|only with light Z or NZ|nur mit LED Z oder NZ|solo con LED Z o NZ
spärrdiod|surge suppressor|Schutzdiode|supresor de picos
skyddsdiod|surge suppressor|Schutzdiode|supresor de picos
stegdata|step data|Schrittdaten|datos de paso
ett par typ|one pair, type|ein Paar, Typ|un par, tipo
två par typ|two pairs, type|zwei Paar, Typ|dos pares, tipo
tre par typ|three pairs, type|drei Paar, Typ|tres pares, tipo
fyra par typ|four pairs, type|vier Paar, Typ|cuatro pares, tipo
ett par tapplagring en och svängfäste el|one pair of trunnion bearings EN and swivel mount EL|ein Paar Zapfenlagerungen EN und Schwenklager EL|un par de soportes de muñón EN y soporte oscilante EL
ett par tapplagring en|one pair of trunnion bearings EN|ein Paar Zapfenlagerungen EN|un par de soportes de muñón EN
ett fäste typ|one bracket, type|eine Halterung, Typ|un soporte, tipo
ett flänsfäste typ|one flange bracket, type|eine Flanschbefestigung, Typ|una brida de fijación, tipo
axel|shaft|Welle|eje
kuggremsdriven|timing belt driven|Zahnriemenantrieb|accionamiento por correa dentada
med vridningsskydd|with rotation protection|mit Verdrehsicherung|con antigiro
utan vridningsskydd|without rotation protection|ohne Verdrehsicherung|sin antigiro
med vridskydd|with rotation protection|mit Verdrehsicherung|con antigiro
vridskydd|rotation protection|Verdrehsicherung|antigiro
kraftig avstrykare|heavy-duty scraper|verstärkter Abstreifer|rascador reforzado
hård avstrykare|hard scraper|harter Abstreifer|rascador duro
std avstrykare|std. scraper|Std.-Abstreifer|rascador est.
fpm-avstrykare|FPM scraper|FPM-Abstreifer|rascador de FPM
hdpe-avstrykare|HDPE scraper|HDPE-Abstreifer|rascador de HDPE
metallavstrykare|metal scraper|Metallabstreifer|rascador metálico
spiralavstrykare|coil scraper|Spiralabstreifer|rascador espiral
svetsstänkskyddad spiralavstrykare|spatter-resistant coil scraper|Spiralabstreifer gegen Schweißspritzer|rascador espiral antiproyecciones
avstrykare|scraper|Abstreifer|rascador
avstrykare på stångkåpan|scraper on the rod cover|Abstreifer am Stangendeckel|rascador en la culata delantera
snabbkoppling|one-touch fitting|Steckverbindung|conexión instantánea
a-kodad|A-coded|A-codiert|codificación A
b-kodad matning|B-coded supply|B-codierte Versorgung|alimentación con codificación B
in/out stiftlayout|IN/OUT pin layout|IN/OUT-Pinbelegung|asignación de pines IN/OUT
ändrad kolvstångsände|modified rod end|geändertes Kolbenstangenende|extremo de vástago modificado
kolvstångsände|rod end|Kolbenstangenende|extremo del vástago
special kolvstångsände|special rod end|Sonder-Kolbenstangenende|extremo de vástago especial
härdad kolvstångsände|hardened rod end|gehärtetes Kolbenstangenende|extremo de vástago templado
med kolvstångsände|with rod end|mit Kolbenstangenende|con extremo de vástago
låsbar manöver|lockable override|verriegelbare Handhilfsbetätigung|accionamiento manual enclavable
skjutlåsbar manöver|slide-locking override|Handhilfsbetätigung mit Schiebeverriegelung|accionamiento manual con bloqueo deslizante
bara motorn parallellt|parallel motor only|nur Motor parallel|solo motor en paralelo
dubbelslag enkel kolvstång|double stroke, single rod|Doppelhub, einseitige Kolbenstange|doble carrera, vástago simple
dubbelslag|double stroke|Doppelhub|doble carrera
delad vagn|split carriage|geteilter Schlitten|carro partido
specifikationsblad|specification sheet|Spezifikationsblatt|hoja de especificaciones
anges på specifikationsbladet|stated on the specification sheet|auf dem Spezifikationsblatt angeben|se indica en la hoja de especificaciones
placering på specifikationsblad|position on specification sheet|Position auf dem Spezifikationsblatt|posición en la hoja de especificaciones
specialkoppling enligt specifikationsblad|special wiring as per specification sheet|Sonderverdrahtung laut Spezifikationsblatt|cableado especial según hoja de especificaciones
dubbel slätaxel|double plain shaft|beidseitig glatte Welle|eje liso doble
dubbel slät axel|double plain shaft|beidseitig glatte Welle|eje liso doble
enkel slätaxel|single plain shaft|einseitig glatte Welle|eje liso simple
slät axel|plain shaft|glatte Welle|eje liso
klämaxel med slät axel|clamping shaft with plain shaft|Klemmwelle mit glatter Welle|eje de sujeción con eje liso
klämaxel|clamping shaft|Klemmwelle|eje de sujeción
hålaxel med kilspår|hollow shaft with keyway|Hohlwelle mit Passfedernut|eje hueco con chavetero
hålaxel|hollow shaft|Hohlwelle|eje hueco
axel med kilspår|shaft with keyway|Welle mit Passfedernut|eje con chavetero
lång axel med kilspår|long shaft with keyway|lange Welle mit Passfedernut|eje largo con chavetero
rostfri axel|stainless shaft|Edelstahlwelle|eje de acero inoxidable
hårdförkromad axel|hard-chromed shaft|hartverchromte Welle|eje cromado duro
pneumatventil|air-operated valve|druckluftbetätigtes Ventil|válvula neumática
magnetventil|solenoid valve|Magnetventil|electroválvula
köldbeständig|cold-resistant|kältebeständig|resistente al frío
värmebeständig|heat-resistant|hitzebeständig|resistente al calor
värmebeständig givare|heat-resistant sensor|hitzebeständiger Sensor|detector resistente al calor
med värmebeständig reedgivare|with heat-resistant reed sensor|mit hitzebeständigem Reedschalter|con detector Reed resistente al calor
värmetåliga tätningar|heat-resistant seals|hitzebeständige Dichtungen|juntas resistentes al calor
smörjhållare|lube-retainer|Schmierstoffhalter|retenedor de lubricante
dammtålig med två smörjhållare|dust-resistant with two lube-retainers|staubgeschützt mit zwei Schmierstoffhaltern|resistente al polvo con dos retenedores de lubricante
dammtålig med smörjhållare och kraftig avstrykare|dust-resistant with lube-retainer and heavy-duty scraper|staubgeschützt mit Schmierstoffhalter und verstärktem Abstreifer|resistente al polvo con retenedor y rascador reforzado
dammtålig med kraftig avstrykare|dust-resistant with heavy-duty scraper|staubgeschützt mit verstärktem Abstreifer|resistente al polvo con rascador reforzado
endast storlek|only size|nur Baugröße|solo tamaño
bara storlek|only size|nur Baugröße|solo tamaño
storlek|size|Baugröße|tamaño
alla storlekar|all sizes|alle Baugrößen|todos los tamaños
blandade storlekar|mixed sizes|gemischte Größen|tamaños mixtos
blandade storlekar och portpluggar|mixed sizes and port plugs|gemischte Größen und Verschlussstopfen|tamaños mixtos y tapones
blandade tumstorlekar|mixed inch sizes|gemischte Zollgrößen|tamaños mixtos en pulgadas
blandade portar med tillval per station|mixed ports with options per station|gemischte Anschlüsse mit Optionen je Platz|conexiones mixtas con opciones por estación
a/b blandade storlekar|A/B mixed sizes|A/B gemischte Größen|A/B tamaños mixtos
direktkopplad|direct-coupled|direkt gekoppelt|acoplamiento directo
band|band|Band|banda
justerbart slag|adjustable stroke|einstellbarer Hub|carrera ajustable
justerbart utskjut|adjustable extension|einstellbares Ausfahren|extensión ajustable
justerbar retur|adjustable retraction|einstellbares Einfahren|retroceso ajustable
ändtapp|stud|Zapfen|espárrago
högtryck|high pressure|Hochdruck|alta presión
högtryckstyp|high-pressure type|Hochdruckausführung|tipo de alta presión
snabb respons|quick response|schnelles Ansprechen|respuesta rápida
motsvarar|equivalent to|entspricht|equivale a
med plantätning|with face seal|mit Flachdichtung|con junta plana
plantätning på r-gängan|face seal on the R thread|Flachdichtung am R-Gewinde|junta plana en la rosca R
face seal|face seal|Flachdichtung|junta plana
givarens kabellängd|sensor cable length|Kabellänge des Sensors|longitud del cable del detector
kabellängd|cable length|Kabellänge|longitud del cable
funktion|function|Funktion|función
specialutförande|special version|Sonderausführung|ejecución especial
si-enhet|SI unit|SI-Einheit|unidad SI
utan si-enhet|without SI unit|ohne SI-Einheit|sin unidad SI
tomt utan si-enhet|blank: without SI unit|leer: ohne SI-Einheit|vacío: sin unidad SI
hongänga|female thread|Innengewinde|rosca hembra
pivotfäste|pivot bracket|Schwenklager|soporte pivotante
pivotfäste medlevererat|pivot bracket included|Schwenklager im Lieferumfang|soporte pivotante incluido
gängtyp|thread type|Gewindeart|tipo de rosca
två|two|zwei|dos
tre|three|drei|tres
fyra|four|vier|cuatro
montering|mounting|Montage|montaje
montage|mounting|Montage|montaje
en givare|one sensor|ein Sensor|un detector
tre givare|three sensors|drei Sensoren|tres detectores
fyra givare|four sensors|vier Sensoren|cuatro detectores
två givare|two sensors|zwei Sensoren|dos detectores
givare|sensors|Sensoren|detectores
antal givare|number of sensors|Anzahl Sensoren|número de detectores
underplatta|sub-plate|Anschlussplatte|placa base
eller underplatta|or sub-plate|oder Anschlussplatte|o placa base
med eller utan underplatta|with or without sub-plate|mit oder ohne Anschlussplatte|con o sin placa base
typ|type|Typ|tipo
med gasket|with gasket|mit Dichtung|con junta
gasket|gasket|Dichtung|junta
växel|gear|Getriebe|reductor
utan växel|without gear|ohne Getriebe|sin reductor
reed tvåfärgsindikering|reed, two-colour indication|Reed, zweifarbige Anzeige|Reed, indicación de dos colores
reed med din-plint|reed with DIN terminal|Reed mit DIN-Klemme|Reed con terminal DIN
reed med plintanslutning|reed with terminal box|Reed mit Klemmenanschluss|Reed con caja de bornes
reed kontakt utan indikering|reed switch without indicator|Reedschalter ohne Anzeige|contacto Reed sin indicador
reed kontakt|reed switch|Reedschalter|contacto Reed
v utan indikering|V without indicator|V ohne Anzeige|V sin indicador
utan indikering|without indicator|ohne Anzeige|sin indicador
fast förlagd|fixed installation|feste Verlegung|instalación fija
nav på gaveln|boss on the head end|Nabe am Deckel|saliente en la culata
nav på kolvstångsänden|boss on the rod end|Nabe am Kolbenstangenende|saliente en el extremo del vástago
konkavt nav på gaveln|concave boss on the head end|konkave Nabe am Deckel|saliente cóncavo en la culata
utan nav|without boss|ohne Nabe|sin saliente
dubbel ände utan nav|double end without boss|beidseitig ohne Nabe|doble extremo sin saliente
nav|boss|Nabe|saliente
inte din-kontakt|not DIN connector|nicht DIN-Stecker|no con conector DIN
din-kontakt|DIN connector|DIN-Stecker|conector DIN
din-kontakt med kontaktdon|DIN connector with plug|DIN-Stecker mit Steckdose|conector DIN con enchufe
din-kontakt utan kontaktdon|DIN connector without plug|DIN-Stecker ohne Steckdose|conector DIN sin enchufe
egen kropp|separate body|eigenes Gehäuse|cuerpo propio
utan bälg och tillbehör|without rod boot and accessories|ohne Faltenbalg und Zubehör|sin fuelle ni accesorios
utan bälg|without rod boot|ohne Faltenbalg|sin fuelle
bälg|rod boot|Faltenbalg|fuelle
kolvstångsbälg|rod boot|Kolbenstangen-Faltenbalg|fuelle del vástago
magnetfältsokänslig|magnetic field resistant|magnetfeldfest|resistente a campos magnéticos
magnetfältstålig|magnetic field resistant|magnetfeldfest|resistente a campos magnéticos
hållfunktion|holding function|Haltefunktion|función de retención
höger|right|rechts|derecha
vänster|left|links|izquierda
höger standard|right, standard|rechts, Standard|derecha, estándar
vänster standard|left, standard|links, Standard|izquierda, estándar
kort|short|kurz|corto
lång|long|lang|largo
fläns vid kolvstången|rod end flange|Flansch stangenseitig|brida delantera
fläns vid kolvstång|rod end flange|Flansch stangenseitig|brida delantera
fläns vid gaveln|head end flange|Flansch deckelseitig|brida trasera
fläns vid gavel|head end flange|Flansch deckelseitig|brida trasera
skenan beställs separat|rail ordered separately|Schiene separat bestellen|el carril se pide por separado
långt slag|long stroke|Langhub|carrera larga
boss-cut|boss-cut|ohne Deckelnabe|sin saliente trasero
boss-cut/basgavel|boss-cut/basic head cover|ohne Deckelnabe/Basisdeckel|sin saliente/culata básica
p/e på båda sidor|P/E on both sides|P/E beidseitig|P/E en ambos lados
p/e på u-sidan|P/E on the U side|P/E auf der U-Seite|P/E en el lado U
p/e på d-sidan|P/E on the D side|P/E auf der D-Seite|P/E en el lado D
p/e-portar på båda sidor|P/E ports on both sides|P/E-Anschlüsse beidseitig|conexiones P/E en ambos lados
p/e-portar på u-sidan|P/E ports on the U side|P/E-Anschlüsse auf der U-Seite|conexiones P/E en el lado U
p/e-portar på d-sidan|P/E ports on the D side|P/E-Anschlüsse auf der D-Seite|conexiones P/E en el lado D
p/e-portar i tum|P/E ports in inches|P/E-Anschlüsse in Zoll|conexiones P/E en pulgadas
metriska p/e-portar|metric P/E ports|metrische P/E-Anschlüsse|conexiones P/E métricas
smal typ|slim type|schmale Ausführung|tipo estrecho
svivelvinkel|swivel elbow|schwenkbarer Winkel|codo orientable
gren-svivelvinkel|branch swivel elbow|schwenkbarer Abzweigwinkel|codo orientable con derivación
dubbel svivelvinkel|double swivel elbow|doppelter schwenkbarer Winkel|codo orientable doble
trippel svivelvinkel|triple swivel elbow|dreifacher schwenkbarer Winkel|codo orientable triple
dubbel gren-svivelvinkel|double branch swivel elbow|doppelter schwenkbarer Abzweigwinkel|codo orientable doble con derivación
trippel gren-svivelvinkel|triple branch swivel elbow|dreifacher schwenkbarer Abzweigwinkel|codo orientable triple con derivación
basutförande|basic version|Grundausführung|ejecución básica
basfingrar|basic fingers|Standardfinger|dedos básicos
bara enkelverkande|single-acting only|nur einfachwirkend|solo simple efecto
bara dubbelverkande|double-acting only|nur doppeltwirkend|solo doble efecto
dubbelverkande|double-acting|doppeltwirkend|doble efecto
enkelverkande|single-acting|einfachwirkend|simple efecto
ptfe-fett|PTFE grease|PTFE-Fett|grasa PTFE
fluorfett|fluorine grease|Fluorfett|grasa fluorada
vit vaselin|white petrolatum|weiße Vaseline|vaselina blanca
fett för livsmedelsindustrin|grease for the food industry|Fett für die Lebensmittelindustrie|grasa para la industria alimentaria
fett för livsmedelsutrustning|grease for food equipment|Fett für Lebensmittelanlagen|grasa para equipos alimentarios
fett för livsmedelsmaskiner och fluorfett|food machinery grease and fluorine grease|Fett für Lebensmittelmaschinen und Fluorfett|grasa para maquinaria alimentaria y grasa fluorada
fett för livsmedelsmaskiner|grease for food machinery|Fett für Lebensmittelmaschinen|grasa para maquinaria alimentaria
inbyggd ljuddämpare|built-in silencer|eingebauter Schalldämpfer|silenciador integrado
extern pilot med inbyggd ljuddämpare|external pilot with built-in silencer|externe Vorsteuerung mit eingebautem Schalldämpfer|pilotaje externo con silenciador integrado
intern pilot med inbyggd ljuddämpare|internal pilot with built-in silencer|interne Vorsteuerung mit eingebautem Schalldämpfer|pilotaje interno con silenciador integrado
intern pilot utan ljuddämpare|internal pilot without silencer|interne Vorsteuerung ohne Schalldämpfer|pilotaje interno sin silenciador
direkt avluftning med inbyggd ljuddämpare|direct exhaust with built-in silencer|direkte Entlüftung mit eingebautem Schalldämpfer|escape directo con silenciador integrado
boxtyp med inbyggd ljuddämpare|box type with built-in silencer|Boxbauart mit eingebautem Schalldämpfer|tipo caja con silenciador integrado
bara ljuddämpare|silencer only|nur Schalldämpfer|solo silenciador
och ljuddämpare|and silencer|und Schalldämpfer|y silenciador
ljuddämpare|silencer|Schalldämpfer|silenciador
fluorgummitätningar|fluororubber seals|Fluorkautschukdichtungen|juntas de caucho fluorado
fluorgummitätning|fluororubber seal|Fluorkautschukdichtung|junta de caucho fluorado
epdm-tätning och fluorfett|EPDM seal and fluorine grease|EPDM-Dichtung und Fluorfett|junta EPDM y grasa fluorada
huvudventil i fluorgummi|main valve in fluororubber|Hauptventil aus Fluorkautschuk|válvula principal de caucho fluorado
bandmontering|band mounting|Bandmontage|montaje por banda
skenmontering|rail mounting|Schienenmontage|montaje en carril
ce/ukca-märkt|CE/UKCA marked|CE/UKCA-gekennzeichnet|con marcado CE/UKCA
ce/ukca med alla anslutningar|CE/UKCA with all connections|CE/UKCA mit allen Anschlüssen|CE/UKCA con todas las conexiones
ce/ukca-märkning|CE/UKCA marking|CE/UKCA-Kennzeichnung|marcado CE/UKCA
eu-certifiering|EU certification|EU-Zertifizierung|certificación UE
samma mått|same dimensions|gleiche Maße|mismas medidas
samma totallängd som|same overall length as|gleiche Gesamtlänge wie|misma longitud total que
samma l-mått som|same L dimension as|gleiches L-Maß wie|misma cota L que
inbyggd backventil|built-in check valve|eingebautes Rückschlagventil|válvula antirretorno integrada
backventil mot mottryck på alla platser|back-pressure check valve at all stations|Rückschlagventil gegen Staudruck an allen Plätzen|válvula antirretorno de contrapresión en todas las estaciones
backventil|check valve|Rückschlagventil|válvula antirretorno
ingen|none|keine|ninguno
inga|none|keine|ninguno
nej|no|nein|no
manuell manöver|manual override|Handhilfsbetätigung|accionamiento manual
manuell|manual|manuell|manual
olåst tryckknapp|non-locking push button|nicht rastender Druckknopf|pulsador sin enclavamiento
tryckknapp utan lås|non-locking push button|nicht rastender Druckknopf|pulsador sin enclavamiento
tryck-vrid-lås med spak|push-turn locking lever|Druck-Dreh-Verriegelung mit Hebel|palanca de presión y giro con enclavamiento
tryck-vrid-lås|push-turn locking|Druck-Dreh-Verriegelung|presión y giro con enclavamiento
tryck och vrid|push and turn|drücken und drehen|presionar y girar
magnetgivare|magnetic sensor|Magnetsensor|detector magnético
slaglängd|stroke|Hub|carrera
styrning|guide|Führung|guía
pilot|pilot|Vorsteuerung|pilotaje
slagjustering|stroke adjustment|Hubeinstellung|ajuste de carrera
fäste|bracket|Halterung|soporte
utan fäste|without bracket|ohne Halterung|sin soporte
inget fäste|no bracket|keine Halterung|sin soporte
med fäste|with bracket|mit Halterung|con soporte
med fästen|with brackets|mit Halterungen|con soportes
bara fäste|only bracket|nur Halterung|solo soporte
bara med fäste|only with bracket|nur mit Halterung|solo con soporte
dämpning|cushioning|Dämpfung|amortiguación
kapsling|enclosure|Schutzart|protección
styrenhet|controller|Controller|controlador
utan styrenhet|without controller|ohne Controller|sin controlador
med styrenhet|with controller|mit Controller|con controlador
motorns placering|motor position|Motorlage|posición del motor
portgänga|port thread|Anschlussgewinde|rosca de conexión
kropp|body|Gehäuse|cuerpo
motortyp|motor type|Motortyp|tipo de motor
ejektorenhet|ejector unit|Ejektoreinheit|unidad eyectora
grenkabeln|the branch cable|das Zweigkabel|el cable de ramal
symmetriskt utförande|symmetric version|symmetrische Ausführung|ejecución simétrica
kombiskruv med rundat huvud|combination screw with round head|Kombischraube mit Linsenkopf|tornillo combinado de cabeza redonda
kombiskruv|combination screw|Kombischraube|tornillo combinado
insexskruv|hexagon socket screw|Innensechskantschraube|tornillo Allen
spårskruv|slotted screw|Schlitzschraube|tornillo ranurado
spårförsett|slotted|geschlitzt|ranurado
tillbehör|accessories|Zubehör|accesorios
utan tillbehör|without accessories|ohne Zubehör|sin accesorios
kräver tillbehör|requires accessory|benötigt Zubehör|requiere accesorio
namnskylt|name plate|Typenschild|placa de características
anslutning|connection|Anschluss|conexión
direktmontering med namnskylt och stationsnummer|direct mounting with name plate and station number|Direktmontage mit Typenschild und Platznummer|montaje directo con placa y número de estación
direktmontering med namnskylt|direct mounting with name plate|Direktmontage mit Typenschild|montaje directo con placa
direktmontering utan skyltar|direct mounting without plates|Direktmontage ohne Schilder|montaje directo sin placas
direktmontering|direct mounting|Direktmontage|montaje directo
bara direktmontering|direct mounting only|nur Direktmontage|solo montaje directo
din-skena med namnskylt och stationsnummer|DIN rail with name plate and station number|DIN-Schiene mit Typenschild und Platznummer|carril DIN con placa y número de estación
din-skena med namnskylt|DIN rail with name plate|DIN-Schiene mit Typenschild|carril DIN con placa
utan din-skena|without DIN rail|ohne DIN-Schiene|sin carril DIN
din-skenefästen utan skena|DIN rail brackets without rail|DIN-Schienenhalter ohne Schiene|soportes para carril DIN sin carril
din-fäste utan skena|DIN bracket without rail|DIN-Halterung ohne Schiene|soporte DIN sin carril
din-skenans tillval|DIN rail option|Option DIN-Schiene|opción de carril DIN
skena i standardlängd|rail of standard length|Schiene in Standardlänge|carril de longitud estándar
standardlängd|standard length|Standardlänge|longitud estándar
långslagstyp med gummibuffert|long-stroke type with rubber bumper|Langhubausführung mit Gummipuffer|tipo de carrera larga con tope elástico
enkelventil|single valve|Einzelventil|válvula individual
clean-serien|Clean series|Clean-Serie|serie Clean
verktyg|tool|Werkzeug|herramienta
lufthydraulisk|air-hydro|pneumohydraulisch|hidroneumático
luft-hydraulik|air-hydro|Pneumohydraulik|hidroneumática
ej lufthydraul|not air-hydro|nicht pneumohydraulisch|no hidroneumático
bara luft-hydraulik|air-hydro only|nur Pneumohydraulik|solo hidroneumática
hydraulisk|hydraulic|hydraulisch|hidráulico
en port per plåt|one port per plate|ein Anschluss je Platte|una conexión por placa
thread|thread|Gewinde|rosca
med lås|with brake|mit Bremse|con freno
med lås och motorkåpa|with brake and motor cover|mit Bremse und Motorabdeckung|con freno y cubierta del motor
med motorkåpa|with motor cover|mit Motorabdeckung|con cubierta del motor
med broms|with brake|mit Bremse|con freno
med kåpa|with cover|mit Abdeckung|con cubierta
broms|brake|Bremse|freno
omagnetiserande|non-magnetising|nicht magnetisierend|no magnetizante
omagnetisk kolv|non-magnetic piston|Kolben ohne Magnet|émbolo sin imán
magnetisk kolv|magnetic piston|Magnetkolben|émbolo magnético
utan inbyggd magnet|without built-in magnet|ohne eingebauten Magnet|sin imán integrado
magnet för givare|magnet for sensors|Magnet für Sensoren|imán para detectores
magneten är inbyggd|magnet built in|Magnet eingebaut|imán integrado
med magneter|with magnets|mit Magneten|con imanes
dubbel magnet|double magnet|Doppelmagnet|imán doble
enkel magnet|single magnet|Einfachmagnet|imán simple
utan magnet och givare|without magnet and sensors|ohne Magnet und Sensoren|sin imán ni detectores
kräver magnet|requires magnet|benötigt Magnet|requiere imán
kroppen har inbyggd magnet|the body has a built-in magnet|Gehäuse mit eingebautem Magnet|el cuerpo lleva imán integrado
ej magnetcylinder|not for magnetic cylinder|nicht für Zylinder mit Magnet|no para cilindro con imán
hög magnetisk hållkraft|high magnetic holding force|hohe magnetische Haltekraft|alta fuerza de retención magnética
låg magnetisk hållkraft|low magnetic holding force|niedrige magnetische Haltekraft|baja fuerza de retención magnética
magnetisk hållkraft|magnetic holding force|magnetische Haltekraft|fuerza de retención magnética
hållkraft|holding force|Haltekraft|fuerza de retención
hangängad kolvstångsände|male-threaded rod end|Kolbenstangenende mit Außengewinde|extremo de vástago con rosca macho
hangängad kolvstång|male-threaded rod|Kolbenstange mit Außengewinde|vástago con rosca macho
hongängad kolvstång|female-threaded rod|Kolbenstange mit Innengewinde|vástago con rosca hembra
utvändig kolvstångsgänga|male rod thread|Kolbenstange mit Außengewinde|rosca macho en el vástago
kräver gängad kolvstång|requires threaded rod|benötigt Kolbenstange mit Gewinde|requiere vástago roscado
kolvstång utan gänga|rod without thread|Kolbenstange ohne Gewinde|vástago sin rosca
utan gänga|without thread|ohne Gewinde|sin rosca
gängad|threaded|mit Gewinde|roscado
båda ändar gängade|both ends threaded|beide Enden mit Gewinde|ambos extremos roscados
gängade båda ändar|threaded at both ends|beidseitig mit Gewinde|roscado en ambos extremos
gängade ändar och gängad botten|threaded ends and threaded bottom|Enden und Boden mit Gewinde|extremos y base roscados
unitop-centrumavstånd|UNITOP hole pitch|UNITOP-Lochabstand|distancia entre centros UNITOP
iso-centrumavstånd|ISO hole pitch|ISO-Lochabstand|distancia entre centros ISO
dubbel knäled med fjädersprint|double knuckle joint with spring pin|Gabelgelenk mit Spannstift|horquilla hembra con pasador elástico
dubbel knäled på kolvstången|double knuckle joint on the rod|Gabelgelenk an der Kolbenstange|horquilla hembra en el vástago
enkel knäled på kolvstången|single knuckle joint on the rod|Augengelenk an der Kolbenstange|horquilla macho en el vástago
dubbel knäled|double knuckle joint|Gabelgelenk|horquilla hembra
enkel knäled|single knuckle joint|Augengelenk|horquilla macho
dubbelt knäled|double knuckle joint|Gabelgelenk|horquilla hembra
enkelt knäled|single knuckle joint|Augengelenk|horquilla macho
knäled|knuckle joint|Gelenkkopf|horquilla
-poliga|-pin|-polig| polos
-polig|-pin|-polig| polos
connector|connector|Stecker|conector
dragstänger|tie rods|Zugstangen|tirantes
två stift|two pins|zwei Stifte|dos patillas
fast strypning|fixed throttle|feste Drossel|estrangulación fija
fast|fixed|fest|fijo
mått anges vid beställning|dimensions stated when ordering|Maße bei Bestellung angeben|medidas a indicar en el pedido
xa-nummer anges vid beställning|XA number stated when ordering|XA-Nummer bei Bestellung angeben|indicar el número XA en el pedido
helicoil-gängor i sliden|Helicoil threads in the slide|Helicoil-Gewinde im Schlitten|roscas Helicoil en el carro
gängade monteringshål i plåtarna|threaded mounting holes in the plates|Gewindebohrungen in den Platten|agujeros de montaje roscados en las placas
gummidämpare|rubber bumper|elastische Dämpfung|amortiguación elástica
gummidämpning|rubber cushioning|elastische Dämpfung|amortiguación elástica
gummibuffert i båda ändar|rubber bumper at both ends|Gummipuffer beidseitig|tope elástico en ambos extremos
gummibuffert i stället för luftdämpning|rubber bumper instead of air cushion|Gummipuffer statt Luftdämpfung|tope elástico en lugar de amortiguación neumática
gummibuffert på plåt|rubber bumper on plate|Gummipuffer an Platte|tope elástico en la placa
gummibuffert|rubber bumper|Gummipuffer|tope elástico
respektive gummibuffert|or rubber bumper|bzw. Gummipuffer|o tope elástico respectivamente
i stället för gummibuffertar|instead of rubber bumpers|statt Gummipuffern|en lugar de topes elásticos
buffert|bumper|Puffer|tope
med buffert|with bumper|mit Puffer|con tope
grommet|grommet|eingegossenes Kabel|salida directa a cable
bara rc-utförandet|Rc version only|nur Rc-Ausführung|solo versión Rc
bara f/l-kit|F/L kit only|nur F/L-Kit|solo kit F/L
bara f- och l-kit|F and L kit only|nur F- und L-Kit|solo kit F y L
bara l-kit|L kit only|nur L-Kit|solo kit L
f- och p-kit|F and P kit|F- und P-Kit|kit F y P
l- och m-kit|L and M kit|L- und M-Kit|kit L y M
kit|kit|Kit|kit
förlängd slid|extended slide|verlängerter Schlitten|carro prolongado
standardslid|standard slide|Standardschlitten|carro estándar
slid|slide|Schlitten|carro
rostfritt utförande|stainless version|Edelstahlausführung|ejecución de acero inoxidable
rostfritt med hårdkromad kolvstång|stainless with hard-chromed rod|Edelstahl mit hartverchromter Kolbenstange|acero inoxidable con vástago cromado duro
rostfritt|stainless|Edelstahl|acero inoxidable
bara rostfritt g|stainless G only|nur Edelstahl G|solo acero inoxidable G
rostfri kolvstång och stångmutter|stainless rod and rod end nut|Kolbenstange und Mutter aus Edelstahl|vástago y tuerca de acero inoxidable
rostfri hårdkromad kolvstång och stångmutter|stainless hard-chromed rod and rod end nut|hartverchromte Edelstahl-Kolbenstange und Mutter|vástago inoxidable cromado duro y tuerca
hårdkromad rostfri kolvstång|hard-chromed stainless rod|hartverchromte Edelstahl-Kolbenstange|vástago inoxidable cromado duro
rostfri kolvstång|stainless rod|Edelstahl-Kolbenstange|vástago de acero inoxidable
rostfri stång|stainless rod|Edelstahlstange|vástago de acero inoxidable
kolvstång och mutter i rostfritt|stainless rod and nut|Kolbenstange und Mutter aus Edelstahl|vástago y tuerca de acero inoxidable
kolvstång i hårdförkromat|rod in hard-chromed|Kolbenstange aus hartverchromtem|vástago de acero cromado duro
hårdkromat cylinderrör|hard-chromed cylinder tube|hartverchromtes Zylinderrohr|tubo cromado duro
hårdförkromat rostfritt stål|hard-chromed stainless steel|hartverchromter Edelstahl|acero inoxidable cromado duro
hårdförkromat stål|hard-chromed steel|hartverchromter Stahl|acero cromado duro
syrafast stål|acid-resistant steel|säurebeständiger Stahl|acero resistente a ácidos
låsring och mutter i rostfritt|stainless snap ring and nut|Sicherungsring und Mutter aus Edelstahl|anillo de seguridad y tuerca de acero inoxidable
muttrar m.m. i rostfritt|nuts etc. in stainless|Muttern usw. aus Edelstahl|tuercas, etc. de acero inoxidable
dämpventil och muttrar i rostfritt stål|cushion valve and nuts in stainless steel|Dämpfungsventil und Muttern aus Edelstahl|válvula de amortiguación y tuercas de acero inoxidable
rostfria gaffelsprintar|stainless clevis pins|Edelstahl-Gabelbolzen|pasadores de horquilla de acero inoxidable
rostfria gaffel-/knäledssprintar|stainless clevis/knuckle pins|Edelstahlbolzen für Gabel/Gelenk|pasadores de horquilla/articulación de acero inoxidable
gaffelsprintar med planbricka|clevis pins with flat washer|Gabelbolzen mit Unterlegscheibe|pasadores de horquilla con arandela plana
gaffel-/knäledstapp i rostfritt|clevis/knuckle pin in stainless|Gabel-/Gelenkbolzen aus Edelstahl|pasador de horquilla/articulación de acero inoxidable
saxsprintar och brickor till gaffel-/knäledstapp|cotter pins and washers for clevis/knuckle pin|Splinte und Scheiben für Gabel-/Gelenkbolzen|pasadores de aletas y arandelas para pasador de horquilla/articulación
saxpinnar och planbrickor till gaffel-/knäledssprint|cotter pins and flat washers for clevis/knuckle pin|Splinte und Unterlegscheiben für Gabel-/Gelenkbolzen|pasadores de aletas y arandelas planas para pasador de horquilla/articulación
med sprint och saxpinne|with pin and cotter pin|mit Bolzen und Splint|con pasador y pasador de aletas
med gaffelsprint|with clevis pin|mit Gabelbolzen|con pasador de horquilla
sprint ingår inte|pin not included|Bolzen nicht enthalten|pasador no incluido
utan sprint|without pin|ohne Bolzen|sin pasador
höglastlager|high-load bearing|Hochlastlager|rodamiento de alta carga
osmord utsida|grease-free exterior|fettfreie Außenseite|exterior sin grasa
för osmord drift|for non-lubricated operation|für ölfreien Betrieb|para funcionamiento sin lubricación
bara osmord|non-lube only|nur ölfrei|solo sin lubricación
non-lube|non-lube|ölfrei|sin lubricación
smord|lubricated|gefettet|lubricado
pulsingång|pulse input|Impulseingang|entrada de pulsos
för stegmotorn|for the stepper motor|für den Schrittmotor|para el motor paso a paso
för servomotorn|for the servo motor|für den Servomotor|para el servomotor
enkanalig|single-channel|einkanalig|un canal
tvåkanalig|two-channel|zweikanalig|dos canales
kompensationskoppling för kolvstång|floating joint for piston rod|Ausgleichskupplung für Kolbenstange|junta flotante para vástago
kompensationskoppling|floating joint|Ausgleichskupplung|junta flotante
lång justerbult|long adjustment bolt|lange Einstellschraube|perno de ajuste largo
justerbult|adjustment bolt|Einstellschraube|perno de ajuste
mm justermån|mm adjustment range|mm Einstellbereich|mm de margen de ajuste
två nc|two NC|zwei NC|dos NC
två no|two NO|zwei NO|dos NO
en est-s|one EST-S|ein EST-S|un EST-S
två est-s|two EST-S|zwei EST-S|dos EST-S
tre est-s|three EST-S|drei EST-S|tres EST-S
en es-s|one ES-S|ein ES-S|un ES-S
två es-s|two ES-S|zwei ES-S|dos ES-S
tre es-s|three ES-S|drei ES-S|tres ES-S
en rst-s|one RST-S|ein RST-S|un RST-S
två rst-s|two RST-S|zwei RST-S|dos RST-S
en rst-k|one RST-K|ein RST-K|un RST-K
två rst-k|two RST-K|zwei RST-K|dos RST-K
två rs-k|two RS-K|zwei RS-K|dos RS-K
° ner|° down|° unten|° abajo
° upp|° up|° oben|° arriba
° fram|° forward|° vorne|° adelante
° bak|° back|° hinten|° atrás
nedåt|downwards|nach unten|hacia abajo
uppåt|upwards|nach oben|hacia arriba
diagnostikutgång|diagnostic output|Diagnoseausgang|salida de diagnóstico
med diagnosutgång|with diagnostic output|mit Diagnoseausgang|con salida de diagnóstico
led|LED|LED|LED
vinkelskarv|union elbow|Winkelverbinder|codo unión
t-skarv|union tee|T-Verbinder|unión en T
y-skarv|union Y|Y-Verbinder|unión en Y
korsskarv|union cross|Kreuzverbinder|unión en cruz
delta-skarv|delta union|Delta-Verbinder|unión en delta
reducerad korsskarv|reducing cross|reduzierter Kreuzverbinder|unión en cruz reductora
skarv|union|Verbinder|unión
eller skarv|or union|oder Verbinder|o unión
platt|flat|flach|plano
båda ändar|both ends|beide Enden|ambos extremos
i båda ändar|at both ends|beidseitig|en ambos extremos
båda sidor|both sides|beide Seiten|ambos lados
en ände|one end|ein Ende|un extremo
bara fjäderretur|spring return only|nur Federrückstellung|solo retorno por muelle
fjäderutskjut|spring extend|federnd ausfahrend|extensión por muelle
fjäderretur|spring return|Federrückstellung|retorno por muelle
fjäderassistans i öppningsriktningen|spring assist in the opening direction|Federunterstützung in Öffnungsrichtung|asistencia por muelle en apertura
fjäderassistans i stängningsriktningen|spring assist in the closing direction|Federunterstützung in Schließrichtung|asistencia por muelle en cierre
skyddad|protected|geschützt|protegido
dammskyddad|dust-protected|staubgeschützt|protegido contra el polvo
dammtät och spolsäker|dust-tight and jet-proof|staubdicht und strahlwassergeschützt|estanco al polvo y a chorros de agua
dammtät|dust-tight|staubdicht|estanco al polvo
med filtdammtätning|with felt dust seal|mit Filz-Staubdichtung|con junta antipolvo de fieltro
utan dammtätning|without dust seal|ohne Staubdichtung|sin junta antipolvo
axiellanslutning|axial port|axialer Anschluss|conexión axial
axiell anslutning|axial port|axialer Anschluss|conexión axial
axiell port med|axial port with|axialer Anschluss mit|conexión axial con
axiell port i gaveln|axial port in the head cover|axialer Anschluss im Deckel|conexión axial en la culata
axiell port|axial port|axialer Anschluss|conexión axial
axiella portar med|axial ports with|axiale Anschlüsse mit|conexiones axiales con
axiella portar|axial ports|axiale Anschlüsse|conexiones axiales
gavel med axiell anslutning|head cover with axial port|Deckel mit axialem Anschluss|culata con conexión axial
-koppling för koaxialslang| fitting for coaxial tubing|-Verschraubung für Koaxialschlauch| racor para tubo coaxial
-koppling| fitting|-Verschraubung| racor
sidoanslutning|side port|seitlicher Anschluss|conexión lateral
anslutning åt sidan|port to the side|Anschluss seitlich|conexión hacia el lado
anslutning uppåt|port upwards|Anschluss nach oben|conexión hacia arriba
toppanslutning|top port|Anschluss oben|conexión superior
insticksanslutning|push-in fitting|Steckanschluss|conexión instantánea
och dämpade utloppsstryp|and silenced exhaust throttles|und gedämpfte Abluftdrosseln|y reguladores de escape silenciados
rörgängeanslutning|pipe thread connection|Rohrgewindeanschluss|conexión roscada
svetssprutskydd|spatter protection|Schweißspritzerschutz|protección contra proyecciones
turbinolja|turbine oil|Turbinenöl|aceite de turbina
olja|oil|Öl|aceite
nippel|nipple|Nippel|manguito
nippel n med tumslang|nipple N with inch tubing|Nippel N mit Zollschlauch|manguito N con tubo en pulgadas
slangnippel för|hose nipple for|Schlauchtülle für|boquilla para tubo de
med slangnippel|with hose nipple|mit Schlauchtülle|con boquilla para tubo
slangnippel|hose nipple|Schlauchtülle|boquilla para tubo
slanglock|tube cap|Schlauchkappe|tapón para tubo
givarfäste för skena|sensor bracket for rail|Sensorhalter für Schiene|soporte de detector para carril
givarfäste för band|sensor bracket for band|Sensorhalter für Band|soporte de detector para banda
givarfäste|sensor bracket|Sensorhalter|soporte de detector
givare bara på band|sensors on band only|Sensoren nur am Band|detectores solo con banda
givarskenor på båda sidor|sensor rails on both sides|Sensorschienen beidseitig|carriles para detectores en ambos lados
givarspår på tre sidor|sensor grooves on three sides|Sensornuten auf drei Seiten|ranuras para detectores en tres lados
givarspår|sensor groove|Sensornut|ranura para detector
för givare|for sensors|für Sensoren|para detectores
för cylindergivare|for cylinder sensors|für Zylinderschalter|para detectores de cilindro
utan givarfunktion|without sensor function|ohne Sensorfunktion|sin función de detección
för korta slag med två givare|for short strokes with two sensors|für kurze Hübe mit zwei Sensoren|para carreras cortas con dos detectores
hemgivare|home sensor|Referenzsensor|sensor de origen
gränslägesgivarens läge|limit sensor position|Lage des Endschalters|posición del sensor de final de carrera
gränslägesgivare|limit sensor|Endschalter|sensor de final de carrera
sidomonterad givare|side-mounted sensor|seitlich montierter Sensor|detector montado lateralmente
tappsäkrad|drop-proof|verliersicher|imperdible
rund|round|rund|redondo
genomgående hål i öppnings-/stängningsriktningen|through-holes in the opening/closing direction|Durchgangsbohrungen in Öffnungs-/Schließrichtung|agujeros pasantes en el sentido de apertura/cierre
genomgående hål i långslagstypen|through-holes in the long-stroke type|Durchgangsbohrungen bei Langhub|agujeros pasantes en el tipo de carrera larga
genomgående hål|through-hole|Durchgangsbohrung|agujero pasante
genomgående|through|durchgehend|pasante
vinkelportar|elbow ports|Winkelanschlüsse|conexiones acodadas
raka portar|straight ports|gerade Anschlüsse|conexiones rectas
grenvinkel|branch elbow|Abzweigwinkel|codo con derivación
grenportar|branch ports|Abzweiganschlüsse|conexiones de derivación
hög temperatur|high temperature|hohe Temperatur|alta temperatura
låg temperatur|low temperature|niedrige Temperatur|baja temperatura
till|to|bis|a
tappfäste vid kolvstången|rod side trunnion|Schwenkzapfen stangenseitig|muñón delantero
tappfäste vid gaveln|head side trunnion|Schwenkzapfen deckelseitig|muñón trasero
centrerat tappfäste|centre trunnion|Mittelschwenkzapfen|muñón central
ställbart tappfäste|adjustable trunnion|einstellbarer Schwenkzapfen|muñón ajustable
tappfäste|trunnion|Schwenkzapfen|muñón
grov kolvstång|large-diameter rod|verstärkte Kolbenstange|vástago de gran diámetro
mjuka stötdämpare rj-serien|soft shock absorbers, RJ series|weiche Stoßdämpfer, Serie RJ|amortiguadores suaves, serie RJ
stötdämpare i båda ändlägen|shock absorbers at both end positions|Stoßdämpfer in beiden Endlagen|amortiguadores en ambos finales de carrera
stötdämpare i båda ändar|shock absorbers at both ends|Stoßdämpfer beidseitig|amortiguadores en ambos extremos
stötdämpare och justerbult i båda ändar|shock absorber and adjustment bolt at both ends|Stoßdämpfer und Einstellschraube beidseitig|amortiguador y perno de ajuste en ambos extremos
stötdämpare och justerbult på plåt|shock absorber and adjustment bolt on plate|Stoßdämpfer und Einstellschraube an Platte|amortiguador y perno de ajuste en la placa
stötdämpare i utskjutet ändläge|shock absorber at the extended end|Stoßdämpfer in ausgefahrener Endlage|amortiguador en el extremo extendido
stötdämpare i indraget ändläge|shock absorber at the retracted end|Stoßdämpfer in eingefahrener Endlage|amortiguador en el extremo retraído
stötdämpare utskjutet|shock absorber extended|Stoßdämpfer ausgefahren|amortiguador en extensión
stötdämpare indraget|shock absorber retracted|Stoßdämpfer eingefahren|amortiguador en retroceso
stötdämpare och stoppkragar|shock absorbers and stop collars|Stoßdämpfer und Anschlagringe|amortiguadores y collares de tope
stötdämpare på plåt a-sidan|shock absorber on plate, A side|Stoßdämpfer an Platte, Seite A|amortiguador en la placa, lado A
stötdämpare på portsidan|shock absorber on the port side|Stoßdämpfer auf der Anschlussseite|amortiguador en el lado de conexiones
stötdämpare|shock absorber|Stoßdämpfer|amortiguador
stoppkragar|stop collars|Anschlagringe|collares de tope
gummistopp i båda ändlägen|rubber stoppers at both end positions|Gummianschläge in beiden Endlagen|topes de goma en ambos finales de carrera
gummistopp i utskjutet ändläge|rubber stopper at the extended end|Gummianschlag in ausgefahrener Endlage|tope de goma en el extremo extendido
gummistopp i indraget ändläge|rubber stopper at the retracted end|Gummianschlag in eingefahrener Endlage|tope de goma en el extremo retraído
gummistopp utskjutet|rubber stopper extended|Gummianschlag ausgefahren|tope de goma en extensión
gummistopp indraget|rubber stopper retracted|Gummianschlag eingefahren|tope de goma en retroceso
speciell portplacering|special port location|Sonderlage der Anschlüsse|posición especial de las conexiones
special portläge|special port position|Sonderlage der Anschlüsse|posición especial de las conexiones
special|special|Sonder|especial
hankoppling|male connector|Einschraubverbindung|racor macho
eller hankoppling|or male connector|oder Einschraubverbindung|o racor macho
° hankoppling|° male connector|° Einschraubverbindung|° racor macho
rak hankoppling med insexfattning|straight male connector with hexagon socket|gerade Einschraubverbindung mit Innensechskant|racor macho recto con hexágono interior
rak honkoppling|straight female connector|gerade Aufschraubverbindung|racor hembra recto
vinkel honkoppling|female elbow|Winkel-Aufschraubverbindung|codo hembra
med insexfattning|with hexagon socket|mit Innensechskant|con hexágono interior
strömsparande krets|power-saving circuit|Energiesparschaltung|circuito de ahorro de energía
strömsparkrets|power-saving circuit|Energiesparschaltung|circuito de ahorro de energía
utan strömsparkrets|without power-saving circuit|ohne Energiesparschaltung|sin circuito de ahorro de energía
trådlös bas|wireless base|Funk-Basis|base inalámbrica
trådlös remote|wireless remote|Funk-Remote|remoto inalámbrico
inte ul-listad|not UL listed|nicht UL-gelistet|sin homologación UL
-tums matning| inch supply|-Zoll-Versorgung| pulgadas, alimentación
pneumatisk dämpning|pneumatic cushioning|pneumatische Dämpfung|amortiguación neumática
luftdämpning i båda ändar plus gummidämpning|air cushion at both ends plus rubber bumper|Luftdämpfung beidseitig plus elastische Dämpfung|amortiguación neumática en ambos extremos más tope elástico
luftdämpning|air cushion|Luftdämpfung|amortiguación neumática
dämpning i båda ändar|cushioning at both ends|Dämpfung beidseitig|amortiguación en ambos extremos
dämpning bara vid kolvstången|cushioning on the rod side only|Dämpfung nur stangenseitig|amortiguación solo en el lado del vástago
dämpning bara vid gaveln|cushioning on the head side only|Dämpfung nur deckelseitig|amortiguación solo en el lado de la culata
elastiska dämpringar i båda ändar|elastic cushioning rings at both ends|elastische Dämpfungsringe beidseitig|anillos elásticos en ambos extremos
dominerande signal|dominant signal|dominierendes Signal|señal dominante
exh som snabbkoppling|EXH as one-touch fitting|EXH als Steckverbindung|EXH con conexión instantánea
-vägs|-way|-Wege| vías
antal i/o-enheter|number of I/O units|Anzahl E/A-Einheiten|número de unidades de E/S
i/o-enheter|I/O units|E/A-Einheiten|unidades de E/S
i/o-enhet|I/O unit|E/A-Einheit|unidad de E/S
ventilfunktion|valve function|Ventilfunktion|función de la válvula
kolvdiameter|bore diameter|Kolbendurchmesser|diámetro del émbolo
borrning och slaglängd|bore and stroke|Kolbendurchmesser und Hub|diámetro y carrera
borrning|bore|Kolbendurchmesser|diámetro
profil|profile|Profil|perfil
profiltyp|profile type|Profiltyp|tipo de perfil
profilfäste|profile mounting|Profilbefestigung|fijación de perfil
utan profilfäste|without profile mounting|ohne Profilbefestigung|sin fijación de perfil
serie|series|Serie|serie
justering|adjustment|Einstellung|ajuste
cylinderutförande|cylinder version|Zylinderausführung|ejecución del cilindro
kolvstångstyp|piston rod type|Kolbenstangentyp|tipo de vástago
verkningssätt|action|Funktionsweise|funcionamiento
verkan|action|Funktionsweise|funcionamiento
drivaxel och motorläge|drive shaft and motor position|Antriebswelle und Motorlage|eje de accionamiento y posición del motor
drivaxel eller monteringssats|drive shaft or mounting kit|Antriebswelle oder Montagesatz|eje de accionamiento o kit de montaje
kolvstångsgänga|piston rod thread|Kolbenstangengewinde|rosca del vástago
kolv|piston|Kolben|émbolo
avstrykarvariant|scraper variant|Abstreifervariante|variante de rascador
styrenhetens tillbehör|controller accessories|Controller-Zubehör|accesorios del controlador
styrenhetens montering|controller mounting|Controller-Montage|montaje del controlador
klämenhet|clamping unit|Klemmeinheit|unidad de bloqueo
påbyggd klämenhet|attached clamping unit|angebaute Klemmeinheit|unidad de bloqueo incorporada
aktuatorhuvud|actuator head|Antriebskopf|cabezal del actuador
monteringssats för motor och växel|mounting kit for motor and gear|Montagesatz für Motor und Getriebe|kit de montaje para motor y reductor
monteringssats|mounting kit|Montagesatz|kit de montaje
utan monteringssats|without mounting kit|ohne Montagesatz|sin kit de montaje
portstorlek|port size|Anschlussgröße|tamaño de conexión
a/b-portarnas storlek|A/B port size|Größe der A/B-Anschlüsse|tamaño de las conexiones A/B
a/b-portar på ventilen|A/B ports on the valve|A/B-Anschlüsse am Ventil|conexiones A/B en la válvula
a/b-portar på basen|A/B ports on the base|A/B-Anschlüsse an der Basis|conexiones A/B en la base
a/b-portar på basens sida|A/B ports on the side of the base|A/B-Anschlüsse seitlich an der Basis|conexiones A/B en el lateral de la base
a/b-porten sitter på ventilen|the A/B port is on the valve|A/B-Anschluss am Ventil|la conexión A/B está en la válvula
inga a/b på basen|no A/B on the base|keine A/B an der Basis|sin A/B en la base
a/b-port|A/B port|A/B-Anschluss|conexión A/B
eller p/e-mått|or P/E size|oder P/E-Größe|o medida P/E
p/e-portarnas placering|P/E port location|Lage der P/E-Anschlüsse|posición de las conexiones P/E
p/e-portarnas läge|P/E port position|Lage der P/E-Anschlüsse|posición de las conexiones P/E
funktion och anslutning|function and connection|Funktion und Anschluss|función y conexión
märkspänning|rated voltage|Nennspannung|tensión nominal
spolspänning|coil voltage|Spulenspannung|tensión de la bobina
växelspänning|AC voltage|Wechselspannung|tensión alterna
in-/utgång|input/output|Ein-/Ausgang|entrada/salida
utförande|version|Ausführung|ejecución
b-utförande|B version|B-Ausführung|versión B
q-utförande|Q version|Q-Ausführung|versión Q
skruvmaterial|screw material|Schraubenmaterial|material del tornillo
gängmaterial|thread material|Gewindematerial|material de la rosca
rörmaterial|tube material|Rohrmaterial|material del tubo
kolvstångs- och tätningsmaterial|rod and seal material|Kolbenstangen- und Dichtungsmaterial|material del vástago y de las juntas
särskilda materialegenskaper|special material properties|besondere Materialeigenschaften|propiedades especiales del material
pilotluft|pilot air|Vorsteuerluft|aire de pilotaje
pilotventil|pilot valve|Vorsteuerventil|válvula piloto
pilotventilens avluftning separat|pilot valve exhaust separate|Entlüftung des Vorsteuerventils separat|escape del piloto separado
pilotavluftning med rörgänga|pilot exhaust with pipe thread|Vorsteuerabluft mit Rohrgewinde|escape de pilotaje con rosca
pilotavluftning|pilot exhaust|Vorsteuerabluft|escape de pilotaje
huvud- och pilotventil med gemensam avluftning|main and pilot valve with common exhaust|Haupt- und Vorsteuerventil mit gemeinsamer Abluft|válvula principal y piloto con escape común
pilottryck|pilot pressure|Vorsteuerdruck|presión de pilotaje
avluftning|exhaust|Entlüftung|escape
partikelskydd|particle protection|Partikelschutz|protección contra partículas
motortillval|motor option|Motoroption|opción de motor
manöverdon|actuator|Betätigung|accionamiento
manövertyp|override type|Art der Betätigung|tipo de accionamiento
yttre styrning|external guide|externe Führung|guía externa
utan yttre styrning|without external guide|ohne externe Führung|sin guía externa
extern styrning|external guide|externe Führung|guía externa
intern styrning|internal guide|interne Führung|guía interna
vagnmontage|carriage mounting|Schlittenmontage|montaje del carro
vagn|carriage|Schlitten|carro
standardvagn|standard carriage|Standardschlitten|carro estándar
tandemvagn|tandem carriage|Tandemschlitten|carro tándem
inverterad vagn|inverted carriage|invertierter Schlitten|carro invertido
utgående|discontinued|auslaufend|descatalogado
skruvstigning|screw lead|Spindelsteigung|paso del husillo
ändstopp|end stop|Endanschlag|tope final
frigöringsknapp|release button|Löseknopf|botón de liberación
vit frigöringsknapp|white release button|weißer Löseknopf|botón de liberación blanco
oval frigöringsknapp|oval release button|ovaler Löseknopf|botón de liberación ovalado
ljusgrå/orange knapp|light grey/orange button|hellgrauer/oranger Knopf|botón gris claro/naranja
svart kropp|black body|schwarzes Gehäuse|cuerpo negro
aktuator och styrenhet säljs som ett paket|actuator and controller sold as a package|Antrieb und Controller als Paket|actuador y controlador se venden en conjunto
undantag från tryckkärlslagen klass|exempt from the pressure vessel act, class|Ausnahme vom Druckbehältergesetz, Klasse|exento de la ley de recipientes a presión, clase
tryckkärlslagen|pressure vessel act|Druckbehältergesetz|ley de recipientes a presión
används inte i japan|not used in Japan|nicht in Japan verwendet|no se usa en Japón
japan|Japan|Japan|Japón
antal ventilstationer|number of valve stations|Anzahl Ventilplätze|número de estaciones
antal ventilplatser|number of valve stations|Anzahl Ventilplätze|número de estaciones
number of valve stations|number of valve stations|Anzahl Ventilplätze|número de estaciones
elektrisk anslutning|electrical connection|elektrischer Anschluss|conexión eléctrica
elanslutning|electrical connection|elektrischer Anschluss|conexión eléctrica
pneumatisk anslutning|pneumatic connection|pneumatischer Anschluss|conexión neumática
parallellt på ovansidan|parallel on top|parallel oben|en paralelo arriba
ovansidan|the top|Oberseite|parte superior
motorn parallellt på höger sida|motor parallel on the right|Motor parallel rechts|motor en paralelo a la derecha
motorn parallellt på vänster sida|motor parallel on the left|Motor parallel links|motor en paralelo a la izquierda
motorn parallellt med bordet|motor parallel to the table|Motor parallel zum Tisch|motor en paralelo a la mesa
motorn parallellt|motor parallel|Motor parallel|motor en paralelo
motorn i linje bakom cylindern|motor in line behind the cylinder|Motor in Reihe hinter dem Zylinder|motor en línea detrás del cilindro
motorn i linje bakom bordet|motor in line behind the table|Motor in Reihe hinter dem Tisch|motor en línea detrás de la mesa
spegelvänt|mirrored|gespiegelt|simétrico
kolvstångstillbehör|piston rod accessories|Kolbenstangenzubehör|accesorios del vástago
tillbehör på kolvstången|accessories on the piston rod|Zubehör an der Kolbenstange|accesorios en el vástago
rampens typ|manifold type|Ventilblocktyp|tipo de bloque
för ramp typ|for manifold type|für Ventilblock Typ|para bloque tipo
tryckutförande|pressure version|Druckausführung|ejecución de presión
kopplingstyp|coupling type|Kupplungstyp|tipo de acoplamiento
koppling|coupling|Kupplung|acoplamiento
dubbelkoppling|double fitting|Doppelverbindung|racor doble
positionsavkänning|position sensing|Positionserfassung|detección de posición
lägesavkänning|position sensing|Positionserfassung|detección de posición
funktionsoption|function option|Funktionsoption|opción de función
utan funktionsoptioner|without function options|ohne Funktionsoptionen|sin opciones de función
kroppsmodell|body model|Gehäusemodell|modelo de cuerpo
kroppstillval|body option|Gehäuseoption|opción de cuerpo
kroppsoption|body option|Gehäuseoption|opción de cuerpo
kroppsalternativ|body option|Gehäuseoption|opción de cuerpo
kroppstyp|body type|Gehäusetyp|tipo de cuerpo
kolvstångsförlängning|piston rod extension|Kolbenstangenverlängerung|prolongación del vástago
gängförlängning på kolvstång|piston rod thread extension|Gewindeverlängerung der Kolbenstange|prolongación de la rosca del vástago
portläge|port position|Lage der Anschlüsse|posición de las conexiones
portens läge i gaveln|port position in the head cover|Anschlusslage im Deckel|posición de la conexión en la culata
portarnas riktning|port direction|Richtung der Anschlüsse|orientación de las conexiones
ändlocksfäste|end cover mounting|Deckelbefestigung|fijación de la culata
utan ändlocksfäste|without end cover mounting|ohne Deckelbefestigung|sin fijación de la culata
cylinderportar|cylinder ports|Zylinderanschlüsse|conexiones del cilindro
muttrar|nuts|Muttern|tuercas
utan sexkantmuttrar|without hexagon nuts|ohne Sechskantmuttern|sin tuercas hexagonales
två sexkantmuttrar och en stoppmutter|two hexagon nuts and one stopper nut|zwei Sechskantmuttern und eine Anschlagmutter|dos tuercas hexagonales y una tuerca de tope
tre sexkantmuttrar och en stoppmutter|three hexagon nuts and one stopper nut|drei Sechskantmuttern und eine Anschlagmutter|tres tuercas hexagonales y una tuerca de tope
två sexkantmuttrar|two hexagon nuts|zwei Sechskantmuttern|dos tuercas hexagonales
tre sexkantmuttrar|three hexagon nuts|drei Sechskantmuttern|tres tuercas hexagonales
bara en stoppmutter|one stopper nut only|nur eine Anschlagmutter|solo una tuerca de tope
två fästmuttrar|two mounting nuts|zwei Befestigungsmuttern|dos tuercas de montaje
fästmutter med stoppskruv|mounting nut with set screw|Befestigungsmutter mit Gewindestift|tuerca de montaje con tornillo de fijación
fästmutter och packning|mounting nut and gasket|Befestigungsmutter und Dichtung|tuerca de montaje y junta
en stångändmutter medföljer|one rod end nut included|eine Kolbenstangenmutter liegt bei|se incluye una tuerca de vástago
tätning på r-gängan|seal on the R thread|Dichtung am R-Gewinde|sellado en la rosca R
tätningsmedel på r-gängan|sealant on the R thread|Dichtmittel am R-Gewinde|sellante en la rosca R
tätning|seal|Dichtung|junta
aktuatorkabel|actuator cable|Antriebskabel|cable del actuador
motorkabel|motor cable|Motorkabel|cable del motor
monteringsskruv|mounting screw|Befestigungsschraube|tornillo de montaje
fästbultar medlevererade|mounting bolts included|Befestigungsschrauben im Lieferumfang|pernos de montaje incluidos
fästbultar|mounting bolts|Befestigungsschrauben|pernos de montaje
skruvmontering|screw mounting|Schraubmontage|montaje por tornillos
kq-seriens effektiva area|effective area of the KQ series|effektiver Querschnitt der Serie KQ|sección efectiva de la serie KQ
kq-seriens area|area of the KQ series|Querschnitt der Serie KQ|sección de la serie KQ
drivning|drive|Antrieb|accionamiento
kolvhastighet|piston speed|Kolbengeschwindigkeit|velocidad del émbolo
spole|coil|Spule|bobina
styrningens läge|guide position|Lage der Führung|posición de la guía
styrning på standardsidan|guide on the standard side|Führung auf der Standardseite|guía en el lado estándar
styrningstyp|guide type|Führungstyp|tipo de guía
matningsport|supply port|Versorgungsanschluss|conexión de alimentación
fingeralternativ|finger option|Fingeroption|opción de dedos
fingerläge/-alternativ|finger position/option|Fingerlage/-option|posición/opción de dedos
ventiltyp|valve type|Ventiltyp|tipo de válvula
rörelseriktning|direction of movement|Bewegungsrichtung|sentido de movimiento
motriktad rörelse|opposed motion|gegenläufige Bewegung|movimiento opuesto
kolvstångsfäste|piston rod mounting|Kolbenstangenbefestigung|fijación del vástago
sup/exh-block|SUP/EXH block|SUP/EXH-Block|bloque SUP/EXH
ren design|clean design|Clean Design|diseño higiénico
regulatorenheter|regulator units|Reglereinheiten|unidades reguladoras
en regulatorenhet|one regulator unit|eine Reglereinheit|una unidad reguladora
två regulatorenheter|two regulator units|zwei Reglereinheiten|dos unidades reguladoras
tre regulatorenheter|three regulator units|drei Reglereinheiten|tres unidades reguladoras
temperaturområde|temperature range|Temperaturbereich|rango de temperatura
slangens ytterdiameter|tubing outer diameter|Schlauch-Außendurchmesser|diámetro exterior del tubo
si-enhetens polaritet och ändplatta|SI unit polarity and end plate|Polarität der SI-Einheit und Endplatte|polaridad de la unidad SI y placa final
port|port|Anschluss|conexión
skottgenomföring eller nippel|bulkhead union or nipple|Schottverschraubung oder Nippel|pasamuros o manguito
skottgenomföring med slang på båda sidor|bulkhead union with tubing on both sides|Schottverschraubung mit Schlauch auf beiden Seiten|pasamuros con tubo en ambos lados
skottgenomföring utbytbar mot kje|bulkhead union interchangeable with KJE|Schottverschraubung austauschbar mit KJE|pasamuros intercambiable con KJE
kje-utbytbar skottgenomföring|KJE-interchangeable bulkhead union|mit KJE austauschbare Schottverschraubung|pasamuros intercambiable con KJE
gängade kopplingar och skottgenomföringar|threaded fittings and bulkhead unions|Gewindeverschraubungen und Schottverschraubungen|racores roscados y pasamuros
växelmontage|gear mounting|Getriebemontage|montaje del reductor
enaxlig|single-axis|einachsig|un eje
tvåaxlig linjärstyrning|two-axis linear guide|zweiachsige Linearführung|guía lineal de dos ejes
slagreserv|stroke reserve|Hubreserve|reserva de carrera
r-portar|R ports|R-Anschlüsse|conexiones R
protokoll|protocol|Protokoll|protocolo
bussprotokoll|bus protocol|Busprotokoll|protocolo de bus
polaritet|polarity|Polarität|polaridad
vakuumport|vacuum port|Vakuumanschluss|conexión de vacío
vac och exh-port|VAC and EXH port|VAC- und EXH-Anschluss|conexión VAC y EXH
utblåsport|exhaust port|Abluftanschluss|conexión de escape
vakuumtyp|vacuum type|Vakuumtyp|tipo de vacío
vakuum/lågtryck|vacuum/low pressure|Vakuum/Niederdruck|vacío/baja presión
högt vakuum|high vacuum|Hochvakuum|alto vacío
lägre vakuum|lower vacuum|niedrigeres Vakuum|vacío menor
högre sugflöde|higher suction flow|höherer Saugstrom|mayor caudal de aspiración
lägre sugflöde|lower suction flow|niedrigerer Saugstrom|menor caudal de aspiración
gaveltyp|head cover type|Deckeltyp|tipo de culata
yttergänga och slag|outer thread and stroke|Außengewinde und Hub|rosca exterior y carrera
gateway-enheten|the gateway unit|die Gateway-Einheit|la unidad gateway
gateway-enhet|gateway unit|Gateway-Einheit|unidad gateway
ingångsenheten|the input unit|die Eingangseinheit|la unidad de entradas
ingångsenhet|input unit|Eingangseinheit|unidad de entradas
utgångsenhet för ventilrampen|output unit for the manifold|Ausgangseinheit für den Ventilblock|unidad de salidas para el bloque
grenkabel gw-enhet ↔ si-/ingångsenhet|branch cable GW unit ↔ SI/input unit|Zweigkabel GW-Einheit ↔ SI-/Eingangseinheit|cable de ramal unidad GW ↔ unidad SI/de entradas
ändlägeslåsning|end-position locking|Endlagenverriegelung|bloqueo de final de carrera
ändlägeslås|end lock|Endlagenverriegelung|bloqueo de final de carrera
gavelskruvar och avstrykare|head cover screws and scraper|Deckelschrauben und Abstreifer|tornillos de culata y rascador
gångegenskaper|running characteristics|Laufeigenschaften|características de marcha
anslutningssida|connection side|Anschlussseite|lado de conexión
lager och axel|bearing and shaft|Lager und Welle|rodamiento y eje
motorläge|motor position|Motorlage|posición del motor
kontakttyp|connector type|Steckertyp|tipo de conector
kontaktutförande|connector version|Steckerausführung|ejecución del conector
kontaktens riktning|connector direction|Richtung des Steckers|orientación del conector
bara gängade portar|threaded ports only|nur Gewindeanschlüsse|solo conexiones roscadas
fältbuss|fieldbus|Feldbus|bus de campo
mätsystem|measuring system|Messsystem|sistema de medición
med mätsystem|with measuring system|mit Messsystem|con sistema de medición
tillägg|addition|Zusatz|suplemento
bälg och dämpning|rod boot and cushioning|Faltenbalg und Dämpfung|fuelle y amortiguación
underplattans gänga|sub-plate thread|Gewinde der Anschlussplatte|rosca de la placa base
npt-gänga på underplattan|NPT thread on the sub-plate|NPT-Gewinde an der Anschlussplatte|rosca NPT en la placa base
nptf-gänga på underplattan|NPTF thread on the sub-plate|NPTF-Gewinde an der Anschlussplatte|rosca NPTF en la placa base
g-gänga på underplattan|G thread on the sub-plate|G-Gewinde an der Anschlussplatte|rosca G en la placa base
kåpa eller gummibuffert|cover or rubber bumper|Abdeckung oder Gummipuffer|cubierta o tope elástico
bastypen|the basic type|Grundtyp|tipo básico
standardtypen|the standard type|Standardtyp|tipo estándar
enhet|unit|Einheit|unidad
explosionsfarlig miljö|explosive atmosphere|explosionsgefährdeter Bereich|atmósfera explosiva
atex-zon|ATEX zone|ATEX-Zone|zona ATEX
kabelutgång|cable exit|Kabelabgang|salida del cable
parallell i/o|parallel I/O|parallele E/A|E/S paralela
ventilramp|manifold|Ventilblock|bloque de válvulas
möjlig|possible|möglich|posible
l-plugg utan kontakt|L-plug without connector|L-Stecker ohne Steckverbinder|enchufe en L sin conector
l-plugg utan kabel|L-plug without cable|L-Stecker ohne Kabel|enchufe en L sin cable
l-plugg med kabel|L-plug with cable|L-Stecker mit Kabel|enchufe en L con cable
m-plugg utan kontakt|M-plug without connector|M-Stecker ohne Steckverbinder|enchufe en M sin conector
m-plugg utan kabel|M-plug without cable|M-Stecker ohne Kabel|enchufe en M sin cable
m-plugg med kabel|M-plug with cable|M-Stecker mit Kabel|enchufe en M con cable
t-grenad kommunikationsplugg|T-branch communication plug|T-Kommunikationsstecker|conector de comunicación en T
rak kommunikationsplugg|straight communication plug|gerader Kommunikationsstecker|conector de comunicación recto
y-grenkontakt för separat ventilmatning till si-enheten|Y-branch connector for separate valve supply to the SI unit|Y-Stecker für separate Ventilversorgung der SI-Einheit|conector en Y para alimentación separada de válvulas a la unidad SI
rak hylsa och rak plugg|straight socket and straight plug|gerade Buchse und gerader Stecker|toma recta y enchufe recto
vinklad hylsa och vinklad plugg|angled socket and angled plug|Winkelbuchse und Winkelstecker|toma acodada y enchufe acodado
över största standardslaget upp till max|above the largest standard stroke up to max.|über dem größten Standardhub bis max.|por encima de la mayor carrera estándar hasta el máx.
mellanslag inom standardområdet|intermediate stroke within the standard range|Zwischenhub im Standardbereich|carrera intermedia dentro del rango estándar
mellanslag|intermediate stroke|Zwischenhub|carrera intermedia
mm eller mer|mm or more|mm oder mehr|mm o más
slag utöver standardområdet|stroke beyond the standard range|Hub außerhalb des Standardbereichs|carrera fuera del rango estándar
slag över standardtypens område|stroke beyond the standard type's range|Hub über dem Bereich des Standardtyps|carrera superior al rango del tipo estándar
bara slag som omfattas|only strokes covered|nur erfasste Hübe|solo carreras incluidas
utan standardfäste|without standard mounting|ohne Standardbefestigung|sin fijación estándar
standardfäste och ljuddämpare|standard bracket and silencer|Standardhalterung und Schalldämpfer|soporte estándar y silenciador
inbyggt montage|integrated mounting|integrierte Montage|montaje integrado
pe-port|PE port|PE-Anschluss|conexión PE
som dc|same as DC|wie DC|como DC
standardhuvud|standard head|Standardkopf|cabezal estándar
enkel|single|einfach|simple
dubbel|double|doppelt|doble
medlevererat|included|im Lieferumfang|incluido
t-fäste|T-bracket|T-Halterung|soporte en T
kolvstångsgaffel|rod clevis|Gabelkopf|horquilla de vástago
kolvstångsöga|rod eye|Gelenkauge|ojo de vástago
förstärkt profil med kullagrad styrning och|reinforced profile with ball bearing guide and|verstärktes Profil mit Kugellagerführung und|perfil reforzado con guía de rodamientos y
förstärkt profil med kullagrad styrning|reinforced profile with ball bearing guide|verstärktes Profil mit Kugellagerführung|perfil reforzado con guía de rodamientos
basprofil med kullagrad styrning och|basic profile with ball bearing guide and|Basisprofil mit Kugellagerführung und|perfil básico con guía de rodamientos y
basprofil med kullagrad styrning|basic profile with ball bearing guide|Basisprofil mit Kugellagerführung|perfil básico con guía de rodamientos
integrerad kullagrad styrning|integrated ball bearing guide|integrierte Kugellagerführung|guía de rodamientos integrada
integrerad rullstyrning|integrated roller guide|integrierte Rollenführung|guía de rodillos integrada
kullagrad styrning med två styrstänger|ball bearing guide with two guide rods|Kugellagerführung mit zwei Führungsstangen|guía de rodamientos con dos barras guía
precisionsrullstyrning|precision roller guide|Präzisionsrollenführung|guía de rodillos de precisión
-kåpa| cover|-Abdeckung| cubierta
kåpa|cover|Abdeckung|cubierta
normalt öppen eller stängd|normally open or closed|normal offen oder geschlossen|normalmente abierta o cerrada
normalt öppet|normally open|normal offen|normalmente abierto
normalt stängt|normally closed|normal geschlossen|normalmente cerrado
instick-reducering|plug-in reducer|Steckreduzierung|reductor enchufable
reducerad instick-y|reducing plug-in Y|reduziertes Steck-Y|Y enchufable reductora
dubbel instick-y|double plug-in Y|doppeltes Steck-Y|Y enchufable doble
instick-y|plug-in Y|Steck-Y|Y enchufable
instick|plug-in|Steckstutzen|enchufable
eller instick|or plug-in|oder Steckstutzen|o enchufable
rörände|tube end|Rohrende|extremo de tubo
utan pulsgivare|without encoder|ohne Encoder|sin encoder
pulsgivare|encoder|Encoder|encoder
yttre grepp|external grip|Außengriff|agarre exterior
ledfäste typ|articulated mount, type|Gelenkbefestigung, Typ|fijación articulada, tipo
standardcylinder|standard cylinder|Standardzylinder|cilindro estándar
tandemcylinder|tandem cylinder|Tandemzylinder|cilindro tándem
passar|fits|passt zu|compatible con
spak|lever|Hebel|palanca
ventilerna med r|the valves with R|Ventile mit R|las válvulas con R
högre frekvens|higher frequency|höhere Frequenz|mayor frecuencia
högre varvtal|higher speed|höhere Drehzahl|mayor velocidad de giro
justerare monterad på sidan|adjuster mounted on the side|seitlich montierte Einstellung|ajustador montado en el lateral
lågt glapp|low backlash|spielarm|bajo juego
fast start up|Fast Start Up|Fast Start Up|Fast Start Up
gsdml-fil|GSDML file|GSDML-Datei|archivo GSDML
eds-fil|EDS file|EDS-Datei|archivo EDS
webbserver|web server|Webserver|servidor web
inbyggda snabbkopplingar|built-in one-touch fittings|eingebaute Steckverbindungen|conexiones instantáneas integradas
anslutningarna samlade på vänster sida|all ports on the left|alle Anschlüsse links|todas las conexiones a la izquierda
anslutningarna samlade på höger sida|all ports on the right|alle Anschlüsse rechts|todas las conexiones a la derecha
centraliserad anslutning|centralised piping|zentraler Anschluss|conexión centralizada
bara kontaktgivarna|only switches|nur Schalter|solo los contactos
kontaktgivare|contact switch|Kontaktschalter|contacto
med dynamisk kolvstångslåsning|with dynamic rod lock|mit dynamischer Stangenklemmung|con bloqueo dinámico del vástago
med statisk kolvstångslåsning|with static rod lock|mit statischer Stangenklemmung|con bloqueo estático del vástago
axiellt fotfäste|axial foot|axiale Fußbefestigung|fijación por pies axial
enkelt fotfäste|single foot|einfache Fußbefestigung|fijación por pie simple
dubbelt fotfäste|double foot|doppelte Fußbefestigung|fijación por pies doble
fot- och flänsfäste|foot and flange mounting|Fuß- und Flanschbefestigung|fijación por pies y brida
pneumatiskt manövrerad|air-operated|pneumatisch betätigt|accionamiento neumático
t-spår upptill|T-slot on top|T-Nut oben|ranura en T arriba
t-spår nedtill|T-slot at the bottom|T-Nut unten|ranura en T abajo
t-spår till vänster|T-slot on the left|T-Nut links|ranura en T a la izquierda
t-spår till höger|T-slot on the right|T-Nut rechts|ranura en T a la derecha
bara gavel|only head cover|nur Deckel|solo culata
fingrar med genomgående hål i öppnings-/stängningsriktningen|fingers with through-holes in the opening/closing direction|Finger mit Durchgangsbohrungen in Öffnungs-/Schließrichtung|dedos con agujeros pasantes en el sentido de apertura/cierre
fingrar med sidogängad montering|fingers with side-tapped mounting|Finger mit seitlichem Gewinde|dedos con montaje roscado lateral
finger med genomgående fästhål|finger with through mounting hole|Finger mit Durchgangsbohrung|dedo con agujero de montaje pasante
finger med sidogängat fäste|finger with side-tapped mounting|Finger mit seitlichem Gewinde|dedo con montaje roscado lateral
sidogängat fingerfäste|side-tapped finger mounting|Fingermontage mit seitlichem Gewinde|montaje de dedo roscado lateral
platta fingrar kompatibla med|flat fingers compatible with|flache Finger, kompatibel mit|dedos planos compatibles con
platta fingrar|flat fingers|flache Finger|dedos planos
korrosionsskyddade fingrar och styrning|corrosion-protected fingers and guide|korrosionsgeschützte Finger und Führung|dedos y guía con protección anticorrosión
korrosionsskyddade fingrar|corrosion-protected fingers|korrosionsgeschützte Finger|dedos con protección anticorrosión
korrosionsskyddad styrning|corrosion-protected guide|korrosionsgeschützte Führung|guía con protección anticorrosión
högt korrosionsskydd|high corrosion protection|hoher Korrosionsschutz|alta protección anticorrosión
inbyggd strypskruv för fingerhastigheten|built-in speed adjustment for the fingers|eingebaute Drossel für die Fingergeschwindigkeit|regulador integrado de velocidad de los dedos
med utskjuten kolvstång|with rod extended|bei ausgefahrener Kolbenstange|con vástago extendido
med indragen kolvstång|with rod retracted|bei eingefahrener Kolbenstange|con vástago retraído
genomgående kolvstång|through piston rod|durchgehende Kolbenstange|vástago pasante
styrd kolvstång|guided piston rod|geführte Kolbenstange|vástago guiado
utskjut|extension|Ausfahren|extensión
retur|return|Rücklauf|retorno
eller adapter|or adapter|oder Adapter|o adaptador
plintlåda|terminal box|Klemmenkasten|caja de bornas
plug-in-kontakt|plug-in connector|Plug-in-Stecker|conector plug-in
utan stångfäste|without rod mounting|ohne Stangenbefestigung|sin fijación en el vástago
dubbelsidig gänghals|double-side bossed|beidseitiger Gewindehals|cuello roscado en ambos lados
bara dubbelsidig anslutning|double-sided connection only|nur beidseitiger Anschluss|solo conexión en ambos lados
ökad kemikalieresistens|increased chemical resistance|erhöhte Chemikalienbeständigkeit|mayor resistencia química
monterat på gavelns front|mounted on the front of the head cover|an der Deckelfront montiert|montado en el frente de la culata
monterat vid leverans|mounted on delivery|bei Lieferung montiert|se entrega montado
monterad på a-sidan vid leverans|mounted on the A side on delivery|bei Lieferung auf Seite A montiert|se entrega montado en el lado A
kabel per station|cable per station|Kabel je Platz|cable por estación
kemiskt förnicklad|electroless nickel-plated|chemisch vernickelt|niquelado químico
förnicklat|nickel-plated|vernickelt|niquelado
han-t i löpriktningen|male run tee|T-Einschraubverbindung längs|T macho en línea
han-t|male tee|T-Einschraubverbindung|T macho
han-y|male Y|Y-Einschraubverbindung|Y macho
han-delta|male delta|Delta-Einschraubverbindung|delta macho
eller reducerad t|or reducing tee|oder reduziertes T|o T reductora
eller reducerad vinkel|or reducing elbow|oder reduzierter Winkel|o codo reductor
eller reducerad y-skarv|or reducing Y|oder reduziertes Y|o Y reductora
eller reducerad rak|or reducing straight|oder reduziert gerade|o recto reductor
reducerad gren-y|reducing branch Y|reduziertes Abzweig-Y|Y de derivación reductora
eller delta-skarv|or delta union|oder Delta-Verbinder|o unión en delta
med io-link-enhet|with IO-Link unit|mit IO-Link-Einheit|con unidad IO-Link
kylvätsketålig|coolant-resistant|kühlmittelbeständig|resistente a refrigerantes
icke vattenlöslig skärolja|non-water-soluble cutting oil|nicht wasserlösliches Schneidöl|aceite de corte no soluble en agua
styrpinnar på sidomonteringsytan|locating pins on the side mounting surface|Passstifte an der seitlichen Montagefläche|pasadores de posicionamiento en la cara lateral de montaje
inte din eller|not DIN or|nicht DIN oder|no DIN ni
fråga smc om tillgänglighet|ask SMC about availability|Verfügbarkeit bei SMC erfragen|consulte la disponibilidad a SMC
honstång|female rod|Stange mit Innengewinde|vástago hembra
glidlås|slide lock|Schiebeverriegelung|bloqueo deslizante
nitril|nitrile|Nitril|nitrilo
fluorkarbon|fluorocarbon|Fluorkarbon|fluorocarbono
triac-utgång|TRIAC output|TRIAC-Ausgang|salida TRIAC
flatkabelkontakt|flat cable connector|Flachkabelstecker|conector de cable plano
kort typ|short type|kurze Ausführung|tipo corto
tillåten excentricitet|permissible eccentricity|zulässige Exzentrizität|excentricidad admisible
fäste d|bracket D|Halterung D|soporte D
uppfyller|complies with|erfüllt|cumple
luft på begäran|air on request|Luft auf Anforderung|aire bajo demanda
cylindern blir|the cylinder becomes|der Zylinder wird|el cilindro queda
mm längre|mm longer|mm länger|mm más largo
stång|rod|Stange|vástago
digitalt i/o-gränssnitt|digital I/O interface|digitale E/A-Schnittstelle|interfaz de E/S digital
basgavel med integrerat gaffelfäste|basic head cover with integrated clevis|Basisdeckel mit integrierter Schwenkbefestigung|culata básica con fijación oscilante integrada
jämn|even|gleichmäßig|uniforme
långsam rörelse|slow movement|langsame Bewegung|movimiento lento
renrumsblåst|cleanroom blown|reinraumgeblasen|soplado en sala limpia
dubbelförpackad|double-packed|doppelt verpackt|doble embalaje
renrumsutförande|cleanroom version|Reinraumausführung|versión para sala limpia
dubbel verktygsplatta|double tool plate|doppelte Werkzeugplatte|placa de herramienta doble
distans|spacer|Distanzstück|distanciador
seriell|serial|seriell|serie
gemensam|common|gemeinsam|común
krävs för|required for|erforderlich für|necesario para
portsidan|the port side|Anschlussseite|lado de conexiones
standard med påbyggd ventil|standard with mounted valve|Standard mit angebautem Ventil|estándar con válvula montada
ger|gives|ergibt|da
-teckenskod|-digit code|-stelliger Code| dígitos de código
ac bara med din-kontakt|AC only with DIN connector|AC nur mit DIN-Stecker|AC solo con conector DIN
med sidohållare|with side holders|mit seitlichen Haltern|con soportes laterales
bara d-typ|D type only|nur Typ D|solo tipo D
slang på båda sidor|tubing on both sides|Schlauch auf beiden Seiten|tubo en ambos lados
förlängd vinkel|extended elbow|verlängerter Winkel|codo prolongado
-kompatibel| compatible|-kompatibel| compatible
rekommenderad för tillverkning av litiumjonbatterier|recommended for lithium-ion battery production|empfohlen für die Lithium-Ionen-Batteriefertigung|recomendado para la fabricación de baterías de iones de litio
ventiler för|valves for|Ventile für|válvulas para
bara dc-ventiler|DC valves only|nur DC-Ventile|solo válvulas DC
filter|filter|Filter|filtro
packningar i ändkåporna|gaskets in the end covers|Dichtungen in den Enddeckeln|juntas en las culatas
avgörs av position|determined by position|durch Position bestimmt|determinado por la posición
kan inte eftermonteras|cannot be retrofitted|nicht nachrüstbar|no se puede instalar después
plåt på två sidoytor|plate on two sides|Platte auf zwei Seiten|placa en dos caras laterales
båda portarna på plåt|both ports on plate|beide Anschlüsse an Platte|ambas conexiones en la placa
stålrör där aluminiumrör är standard|steel tube where aluminium tube is standard|Stahlrohr, wo Aluminiumrohr Standard ist|tubo de acero donde el estándar es aluminio
portar upptill|ports on top|Anschlüsse oben|conexiones arriba
portar på sidan och upptill|ports on the side and top|Anschlüsse seitlich und oben|conexiones laterales y arriba
portar bak|ports at the rear|Anschlüsse hinten|conexiones traseras
topp pluggad|top plugged|oben verschlossen|parte superior taponada
sidofäste|side mounting|Seitenbefestigung|fijación lateral
kontinuerlig drift|continuous operation|Dauerbetrieb|funcionamiento continuo
plus-sidan|the plus side|Plusseite|lado positivo
minus-sidan|the minus side|Minusseite|lado negativo
låg friktion för balanserapplikationer|low friction for balancing applications|reibungsarm für Balancieranwendungen|baja fricción para aplicaciones de equilibrado
låg friktion|low friction|reibungsarm|baja fricción
alltid|always|immer|siempre
bara basmonterad|base mounted only|nur Grundplattenmontage|solo montaje en base
rundkontakt|circular connector|Rundstecker|conector circular
kroppsmonterad|body mounted|gehäusemontiert|montado en el cuerpo
bara kroppsmonterad|body mounted only|nur gehäusemontiert|solo montado en el cuerpo
låsring och fäste|snap ring and bracket|Sicherungsring und Halterung|anillo de seguridad y soporte
ej gaffel-/tappfäste|not clevis/trunnion|nicht Schwenk-/Zapfenbefestigung|no con fijación oscilante/muñón
st|pcs|St.|uds.
lägesavkänning|sensing|Positionserfassung|detección de posición
utan lägesavkänning|without sensing|ohne Positionserfassung|sin detección de posición
med lägesavkänning|with sensing|mit Positionserfassung|con detección de posición
tillval|options|Optionen|opciones
särskilda tillval|special options|Sonderoptionen|opciones especiales
slag per back|stroke per jaw|Hub je Backe|carrera por mordaza
spänning|voltage|Spannung|tensión
grepptyp|gripping type|Greifart|tipo de agarre
styrning|control|Steuerung|control
slaglängd|stroke length|Hub|carrera
filtergrad|filter grade|Filterfeinheit|grado de filtración
tryckområde|pressure range|Druckbereich|rango de presión
vridvinkel|rotation angle|Schwenkwinkel|ángulo de giro
infästning|mounting style|Befestigungsart|tipo de fijación
axelstorlek|axis size|Achsgröße|tamaño del eje
styrlagring|guide bearing|Führungslager|cojinete de guía
spindelstigning|spindle lead|Spindelsteigung|paso del husillo
motormontering|motor mounting|Motoranbau|montaje del motor
ändlägesdämpning|end cushioning|Endlagendämpfung|amortiguación final
drivtyp|drive type|Antriebsart|tipo de accionamiento
lägesgivare|position sensor|Positionssensor|sensor de posición
parallell|parallel|parallel|paralelo
rem|belt|Riemen|correa
kontinuerlig|continuous|kontinuierlich|continuo
kulskruv|ball screw|Kugelgewinde|husillo de bolas
trapetsskruv|lead screw|Trapezgewinde|husillo trapezoidal
precis|precise|präzise|preciso
precision|precision|Präzision|precisión
vinkel|angular|Winkel|angular
radiell|radial|radial|radial
centrerande|centric|zentrisch|céntrico
3-punkts|3-point|3-Punkt|3 puntos
med spår för cylindergivare|with proximity sensor slot|mit Nut für Zylinderschalter|con ranura para detector
med spår för cylindergivare|with proximity switch slots|mit Nuten für Zylinderschalter|con ranuras para detectores
stängt mittläge|mid-closed|Mittelstellung geschlossen|centro cerrado
trycksatt mittläge|mid-pressurized|Mittelstellung belüftet|centro a presión
multipol|multi-pin|Multipol|multipolo
utan buss|no bus|ohne Bus|sin bus
dubbelverkande med magnetkolv|double acting magnetic|doppeltwirkend mit Magnetkolben|doble efecto con émbolo magnético
enkelverkande med magnetkolv|single acting magnetic|einfachwirkend mit Magnetkolben|simple efecto con émbolo magnético
enkelverkande fjäderretur|single acting spring return|einfachwirkend mit Federrückstellung|simple efecto con retorno por muelle
rullstyrning|roller guide|Rollenführung|guía de rodillos
tätad|sealed|abgedichtet|estanco
filter-regulator med högt flöde|high-flow filter-regulator|Filterregler mit hohem Durchfluss|filtro regulador de alto caudal
filter-regulator-smörjare|filter-regulator-lubricator|Filter-Regler-Öler|filtro-regulador-lubricador
filter-regulator|filter-regulator|Filterregler|filtro regulador
smörjare|lubricator|Öler|lubricador
regulator|regulator|Regler|regulador
fyrkantig rostfri kolvstång|square stainless rod|quadratische Edelstahl-Kolbenstange|vástago cuadrado de acero inoxidable
rund rostfri kolvstång|round stainless rod|runde Edelstahl-Kolbenstange|vástago redondo de acero inoxidable
fyrkantig kolvstång|square piston rod|quadratische Kolbenstange|vástago cuadrado
vridsäker|anti-rotation|verdrehgesichert|antigiro
låg|low|niedrig|bajo
hög|high|hoch|alto
hög kraft|high force|hohe Kraft|alta fuerza
lågtryck|low pressure|Niederdruck|baja presión
livsmedelszon|food zone|Lebensmittelbereich|zona alimentaria
flänsinfästning|flange mount|Flanschbefestigung|fijación por brida
passiv styraxel|passive guide axis|passive Führungsachse|eje de guía pasivo
passiv|passive|passiv|pasivo
aktiv|active|aktiv|activo
förlängda dragstänger fram|extended tie rod front|verlängerte Zugstangen vorn|tirantes prolongados delante
batteritillverkning|battery production|Batteriefertigung|fabricación de baterías
i linje|in-line|in Reihe|en línea
direktdriven|direct|direkt|directo
magnetkolv|magnetic|Magnetkolben|émbolo magnético
koalescensfilter|coalescing|Koaleszenzfilter|filtro coalescente
kulomloppsstyrning|recirculating ball guide|Kugelumlaufführung|guía de bolas recirculantes
framfläns|front flange|Flansch vorn|brida delantera
bakfläns|rear flange|Flansch hinten|brida trasera
löpriktning|run tee|T längs|T en línea
laseretsad märkskylt|laser-etched rating plate|lasergeätztes Typenschild|placa grabada por láser
gängad från sidan|side tapped|seitlich mit Gewinde|roscado lateral
genomgående ihålig kolvstång|through hollow piston rod|durchgehende Hohlkolbenstange|vástago hueco pasante
jämn, långsam rörelse|constant slow motion|gleichmäßige, langsame Bewegung|movimiento lento y uniforme
förstärkt kolvstång|reinforced piston rod|verstärkte Kolbenstange|vástago reforzado
allmänt bruk|general|allgemein|uso general
finfilter|fine|fein|fino
snabbkoppling|quick connector|Schnellkupplung|conexión rápida
progressiv stötdämpare|progressive shock absorber|progressiver Stoßdämpfer|amortiguador progresivo
självjusterande stötdämpare|self-adjusting shock absorber|selbsteinstellender Stoßdämpfer|amortiguador autoajustable
dammskydd med avstrykare|dust protection with scraper|Staubschutz mit Abstreifer|protección contra el polvo con rascador
fyrbultsinfästning|four-bolt|Vierlochbefestigung|cuatro tornillos
utförande för högt flöde|high flow rate version|Ausführung für hohen Durchfluss|versión de alto caudal
vridsäker kolvstång med fyrkantigt tvärsnitt|non-rotating square cross-section rod|verdrehgesicherte Kolbenstange mit quadratischem Querschnitt|vástago antigiro de sección cuadrada
enkel elastisk dämpning|simple elastic cushioning|einfache elastische Dämpfung|amortiguación elástica simple
med magnetkolv för givare|with magnetic piston for sensing|mit Magnetkolben für Sensoren|con émbolo magnético para detección
för höga temperaturer|for elevated temperatures|für erhöhte Temperaturen|para temperaturas elevadas
utan ändlägesdämpning|without end cushioning|ohne Endlagendämpfung|sin amortiguación final
filter och regulator i ett|filter and regulator combined|Filter und Regler kombiniert|filtro y regulador combinados
för korrosiva miljöer|for corrosive environments|für korrosive Umgebungen|para entornos corrosivos
bara tryckregulator|pressure regulator only|nur Druckregler|solo regulador de presión
avskiljer olja och vatten|oil and water removal|Abscheidung von Öl und Wasser|eliminación de aceite y agua
standard, låg bygghöjd|standard low profile|Standard, flache Bauweise|estándar de perfil bajo
bara partikelfilter|particulate filter only|nur Partikelfilter|solo filtro de partículas
fast dämpning bara fram|fixed cushioning front only|feste Dämpfung nur vorn|amortiguación fija solo delante
kylförråd eller utomhus|cold storage or outdoor use|Kühllager oder Außeneinsatz|cámara frigorífica o uso exterior
standardfiltrering för allmänt bruk|standard filtration for general use|Standardfiltration für allgemeinen Einsatz|filtración estándar para uso general
finfiltrering, instrument och ventiler|fine filtration, instruments and valves|Feinfiltration, Instrumente und Ventile|filtración fina, instrumentos y válvulas
komplett frl-enhet|full frl unit|komplette Wartungseinheit|unidad FRL completa
bara dimsmörjare|oil mist lubricator only|nur Nebelöler|solo lubricador de niebla
justerbar pneumatisk dämpning|pneumatic adjustable cushioning|einstellbare pneumatische Dämpfung|amortiguación neumática ajustable
vridsäker kolvstång|anti-rotation piston rod|verdrehgesicherte Kolbenstange|vástago antigiro
rund rostfri standardstång|standard stainless round rod|runde Standard-Edelstahlstange|vástago redondo estándar de acero inoxidable
livsmedel|food|Lebensmittel|alimentación
svängfläns|swivel flange|Schwenkflansch|brida basculante
gaffelfot|clevis foot|Lagerbock|soporte de charnela
flerlägessats|multi-position kit|Mehrstellungsbausatz|kit multiposición
tappstöd|trunnion support|Lagerstück|soporte de muñón
tappflänssats|trunnion flange kit|Schwenkzapfen-Bausatz|kit de brida con muñón
tappfläns|trunnion flange|Zapfenflansch|brida con muñón
tappfästessats|trunnion mount kit|Schwenkzapfen-Satz|kit de muñón
tappsats|trunnion kit|Schwenkzapfen-Satz|kit de muñón
stångöga|rod eye|Gelenkkopf|rótula
stånggaffel|rod clevis|Gabelkopf|horquilla
självinställande stångkoppling|self-aligning rod coupler|Flexo-Kupplung|acoplamiento articulado
adapterset|adapter kit|Adaptersatz|kit adaptador
adapter|adapter|Adapter|adaptador
strypbackventil|one-way flow control valve|Drosselrückschlagventil|regulador de caudal unidireccional
cylindergivare|proximity switch|Zylinderschalter|detector de proximidad
elektronisk givare|electronic sensor|elektronischer Sensor|sensor electrónico
magnetisk reedgivare|magnetic reed sensor|magnetischer Reedsensor|sensor Reed magnético
reedgivare|reed switch|Reedschalter|detector Reed
högtemperaturgivare|high-temp sensor|Hochtemperatursensor|sensor de alta temperatura
vinkelgivare|angle sensor|Winkelsensor|sensor de ángulo
givarkabel|sensor cable|Sensorkabel|cable para sensor
spårlock|slot cover|Nutabdeckung|tapa de ranura
monteringssats för ventiler|mounting kit for valves|Befestigungssatz für Ventile|kit de montaje para válvulas
u-fäste, monteringssats|mounting kit u-bracket|Montagesatz U-Halterung|kit de montaje, soporte en U
styrenhet med glidlager|plain bearing guide unit|Führungseinheit mit Gleitlager|unidad de guía con cojinete deslizante
styrenhet med kulomlopp|recirculating ball bearing guide unit|Führungseinheit mit Kugelumlauf|unidad de guía con bolas recirculantes
styrningsenhet|guide unit|Führungseinheit|unidad de guía
ändlägesfäste|end-position bracket|Endlagenhalter|soporte de final de carrera
ventilterminaladapter|valve terminal adapter|Ventilinsel-Adapter|adaptador para terminal de válvulas
mittstöd|central support|Mittenstütze|apoyo central
justersats|adjusting kit|Justierbausatz|kit de ajuste
stötdämparhållare|shock absorber retainer|Stoßdämpferhalter|soporte de amortiguador
kopplingsnock|switch lug|Schaltfahne|leva de conmutación
drivaxeladapter|drive shaft adapter|Antriebswellen-Adapter|adaptador de eje de accionamiento
nödbuffert|emergency buffer|Notpuffer|tope de emergencia
spårmutter|slot nut|Nutenstein|tuerca para ranura
centreringsstift|centring pin|Zentrierstift|pasador de centrado
stödprofil|support profile|Stützprofil|perfil de apoyo
fotfästessats|foot mount kit|Fußbefestigungssatz|kit de fijación por pies
fotfäste|foot bracket|Fußbefestigung|escuadra
dämpningssats|damping cushion kit|Dämpfungssatz|kit de amortiguación
dämpningssats|cushion kit|Dämpfungssatz|kit de amortiguación
kolvstångsförlängning|rod extension|Kolbenstangenverlängerung|prolongación del vástago
styv koppling|rigid coupling|starre Kupplung|acoplamiento rígido
flänsfäste|flange mount|Flanschbefestigung|fijación por brida
flänsadapter|flange adapter|Flanschadapter|adaptador de brida
dragstångsfäste|tie rod bracket|Zugstangenhalter|soporte para tirante
smörjenhet|lubrication unit|Schmiereinheit|unidad de lubricación
smörjnippel|lubrication nipple|Schmiernippel|engrasador
reservtätning för kolv|spare piston seal|Ersatz-Kolbendichtung|junta de émbolo de recambio
reservtätning för kolvstång|spare rod seal|Ersatz-Stangendichtung|junta de vástago de recambio
tätningssats|seal kit|Dichtungssatz|juego de juntas
tillval|option|Option|opción
delta|delta|Delta|delta
hög, snabb|high (fast)|hoch (schnell)|alto (rápido)
option|option|Option|opción
kolvstångsände (rod end)|rod end|Kolbenstangenende|extremo del vástago
med kolvstångsände (rod end bracket)|with rod end bracket|mit Kolbenstangenende|con extremo de vástago
givarfäste för skena (rail)|sensor bracket for rail|Sensorhalter für Schiene|soporte de detector para carril
dubbelsidig gänghals (double-side bossed)|double-side bossed|beidseitiger Gewindehals|cuello roscado en ambos lados
han-t i löpriktningen (run tee)|male run tee|T-Einschraubverbindung längs|T macho en línea
mm längre än rampen|mm longer than the manifold|mm länger als der Ventilblock|mm más largo que el bloque
en rs-k|one RS-K|ein RS-K|un RS-K
kompakt fotfäste|compact foot bracket|kompakte Fußbefestigung|escuadra compacta
glidlagerstyrning|plain bearing guide|Gleitlagerführung|guía con cojinete deslizante
`;

const EGNA: Fras[] = TEXT.trim().split("\n").map((r) => {
  const [sv, en, de, es] = r.split("|");
  return [en, sv, de, es];
});

const fraser = skapaFrasmotor([...EGNA, ...RADER], [...EGENNAMN, ...SERIER]);

/** 0,5 → 0.5 på engelska, och tvärtom på de andra språken. */
const decimaler = (t: string, locale: string) =>
  locale === "en" ? t.replace(/(\d),(\d)/g, "$1.$2") : t.replace(/(?<![\d.])(\d+)\.(\d+)(?![\d.])(?= ?(?:mm|bar|MPa|kPa|µm|m\b|W|N|–|-\d))/g, "$1,$2");

/** På spanska står typen efter ordet: "conector M8", inte "M8 conector". */
const ordfoljd = (t: string, locale: string) =>
  locale === "es" ? t.replace(/\b(M\d+|D-sub) (conector(?:es)?)\b/g, "$2 $1") : t;

function pa(text: string, locale: string): string {
  const t = text.trim();
  if (!/\p{L}{2}/u.test(t)) return decimaler(t, locale);
  // "(option)" står även i svenska etiketter.
  if (locale === "sv" && /\(option\)/.test(t)) return decimaler(t.replace("(option)", "(tillval)"), locale);
  const ny = fraser(t, locale, locale === "sv" ? "en" : locale === "en" ? "sv" : "bada");
  return decimaler(ordfoljd(ny ?? t, locale), locale);
}

export function konfigRubrik(etikett: string, locale: string): string {
  if (locale === "sv") { const s = svenskRubrik(etikett, "sv"); if (s !== etikett) return s; }
  return pa(etikett, locale);
}

export function konfigVal(etikett: string, locale: string): string {
  if (locale === "sv") { const s = svenskEtikett(etikett, "sv"); if (s !== etikett) return s; }
  return pa(etikett, locale);
}

/** Tillbehörens namn är engelska i databasen. */
export const tillbehorNamn = (namn: string, locale: string): string => pa(namn, locale);
