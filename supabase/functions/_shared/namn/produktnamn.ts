import { skapaFrasmotor, type Fras } from "./frasmotor.ts";

/**
 * Produktnamnet på sidans språk.
 *
 * `name` är katalognamnet som motorn och sökningen matchar på: ibland svenskt,
 * ibland engelskt. Datan rörs inte. Granskningen 2026-12-22: 392 av 1 145
 * artiklar hette något engelskt på den svenska sidan ("Festo DSNU-40 Round
 * Cylinder"), och tyska och spanska besökare fick engelska namn på alla.
 */
const RADER: readonly Fras[] = [
  // Cylindrar
  ["compact cylinder with air cushion", "kompaktcylinder med luftdämpning", "Kompaktzylinder mit Luftdämpfung", "cilindro compacto con amortiguación neumática"],
  ["compact tandem cylinder", "kompakt tandemcylinder", "Kompakt-Tandemzylinder", "cilindro tándem compacto"],
  ["compact stainless cylinder", "kompakt rostfri cylinder", "kompakter Edelstahlzylinder", "cilindro compacto de acero inoxidable"],
  ["compact iso cylinder", "kompakt ISO-cylinder", "Kompakt-ISO-Zylinder", "cilindro ISO compacto"],
  ["low profile compact cylinder", "lågbyggd kompaktcylinder", "flacher Kompaktzylinder", "cilindro compacto de perfil bajo"],
  ["short-stroke compact cylinder", "kompakt kortslagscylinder", "Kompakt-Kurzhubzylinder", "cilindro compacto de carrera corta"],
  ["compact cylinders", "kompaktcylindrar", "Kompaktzylinder", "cilindros compactos"],
  ["compact cylinder", "kompaktcylinder", "Kompaktzylinder", "cilindro compacto"],
  ["iso cylinder", "ISO-cylinder", "ISO-Zylinder", "cilindro ISO"],
  ["rodless cylinder with linear guide", "kolvstångslös cylinder med linjärstyrning", "kolbenstangenloser Zylinder mit Linearführung", "cilindro sin vástago con guía lineal"],
  ["magnetically coupled rodless cylinder", "magnetkopplad kolvstångslös cylinder", "magnetisch gekoppelter kolbenstangenloser Zylinder", "cilindro sin vástago de acoplamiento magnético"],
  ["external-guide rodless cylinder", "kolvstångslös cylinder med yttre styrning", "kolbenstangenloser Zylinder mit Außenführung", "cilindro sin vástago con guía externa"],
  ["rodless cylinder", "kolvstångslös cylinder", "kolbenstangenloser Zylinder", "cilindro sin vástago"],
  ["slider type", "slidtyp", "Schlittenausführung", "tipo carro"],
  ["magnetic slide", "magnetisk slid", "Magnetschlitten", "carro magnético"],
  ["single-acting roundline cylinder", "enkelverkande rundcylinder", "einfachwirkender Rundzylinder", "cilindro redondo de simple efecto"],
  ["non-rotating roundline", "vridsäker rundcylinder", "verdrehgesicherter Rundzylinder", "cilindro redondo antigiro"],
  ["non-rotating stainless cylinder", "vridsäker rostfri cylinder", "verdrehgesicherter Edelstahlzylinder", "cilindro antigiro de acero inoxidable"],
  ["stainless round body cylinder", "rostfri rundcylinder", "Edelstahl-Rundzylinder", "cilindro redondo de acero inoxidable"],
  ["roundline cylinder", "rundcylinder", "Rundzylinder", "cilindro redondo"],
  ["round body cylinder", "rundcylinder", "Rundzylinder", "cilindro redondo"],
  ["round cylinders", "rundcylindrar", "Rundzylinder", "cilindros redondos"],
  ["round cylinder", "rundcylinder", "Rundzylinder", "cilindro redondo"],
  ["pin cylinder", "stiftcylinder", "Stiftzylinder", "cilindro de aguja"],
  ["mini electric cylinder", "elektrisk minicylinder", "elektrischer Minizylinder", "minicilindro eléctrico"],
  ["mini-cylinder", "minicylinder", "Minizylinder", "minicilindro"],
  ["air cylinder", "pneumatikcylinder", "Druckluftzylinder", "cilindro neumático"],
  ["corrosion-resistant cylinder", "korrosionsbeständig cylinder", "korrosionsbeständiger Zylinder", "cilindro resistente a la corrosión"],
  ["corrosion-resistant", "korrosionsbeständigt", "korrosionsbeständig", "resistente a la corrosión"],
  ["stainless steel cylinder", "rostfri cylinder", "Edelstahlzylinder", "cilindro de acero inoxidable"],
  ["guided twin-rod cylinder", "styrd cylinder med dubbla stänger", "geführter Zylinder mit zwei Stangen", "cilindro guiado de doble barra"],
  ["guided cylinder", "styrd cylinder", "geführter Zylinder", "cilindro guiado"],
  ["guide cylinder", "styrd cylinder", "geführter Zylinder", "cilindro guiado"],
  ["guided drive with guide rods", "styrd drivenhet med styrstänger", "geführter Antrieb mit Führungsstangen", "actuador guiado con barras guía"],
  ["guided drive", "styrd drivenhet", "geführter Antrieb", "actuador guiado"],
  ["large bore cylinder", "cylinder med stor borrning", "Großzylinder", "cilindro de gran diámetro"],
  ["short-stroke cylinders", "kortslagscylindrar", "Kurzhubzylinder", "cilindros de carrera corta"],
  ["short-stroke cylinder", "kortslagscylinder", "Kurzhubzylinder", "cilindro de carrera corta"],
  ["twin cylinder", "dubbelcylinder", "Zwillingszylinder", "cilindro doble"],
  ["tie-rod cylinder", "dragstångscylinder", "Zugstangenzylinder", "cilindro de tirantes"],
  ["cartridge cylinder", "patroncylinder", "Patronenzylinder", "cilindro de cartucho"],
  ["flat cylinder", "plattcylinder", "Flachzylinder", "cilindro plano"],
  ["cylinder with integrated valve", "cylinder med inbyggd ventil", "Zylinder mit integriertem Ventil", "cilindro con válvula integrada"],
  ["cylinder with end lock", "cylinder med ändlägeslås", "Zylinder mit Endlagenverriegelung", "cilindro con bloqueo de final de carrera"],
  ["standards-based cylinders", "standardcylindrar", "Normzylinder", "cilindros normalizados"],
  ["standard cylinder", "standardcylinder", "Normzylinder", "cilindro normalizado"],
  ["profile cylinder", "profilcylinder", "Profilzylinder", "cilindro perfilado"],
  ["clean design", "rengöringsvänlig", "reinigungsfreundlich", "diseño higiénico"],
  ["high force electro thrust cylinder", "elcylinder med hög kraft", "Hochkraft-Elektrozylinder", "cilindro eléctrico de alta fuerza"],
  ["electric cylinder unit", "elcylinderenhet", "Elektrozylindereinheit", "unidad de cilindro eléctrico"],
  ["electric cylinder", "elcylinder", "Elektrozylinder", "cilindro eléctrico"],
  ["electromechanical cylinder", "elcylinder", "elektromechanischer Zylinder", "cilindro electromecánico"],
  ["double acting", "dubbelverkande", "doppeltwirkend", "de doble efecto"],
  ["single acting", "enkelverkande", "einfachwirkend", "de simple efecto"],
  ["with spring return", "med fjäderretur", "mit Federrückstellung", "con retorno por muelle"],
  ["spring return", "fjäderretur", "Federrückstellung", "retorno por muelle"],
  ["cylinder", "cylinder", "Zylinder", "cilindro"],
  // Slidar, gripdon, vridenheter
  ["compact guided slide table", "kompakt styrt slidbord", "kompakte geführte Schlitteneinheit", "mesa lineal guiada compacta"],
  ["long stroke guided slide table", "styrt slidbord med långt slag", "geführte Schlitteneinheit mit langem Hub", "mesa lineal guiada de carrera larga"],
  ["electric slide table", "elektriskt slidbord", "elektrische Schlitteneinheit", "mesa lineal eléctrica"],
  ["air slide table", "slidbord", "pneumatische Schlitteneinheit", "mesa lineal neumática"],
  ["slide table", "slidbord", "Schlitteneinheit", "mesa lineal"],
  ["electric mini slide", "elektrisk minislid", "elektrischer Mini-Schlitten", "minicarro eléctrico"],
  ["mini slide", "minislid", "Mini-Schlitten", "minicarro"],
  ["electric slide", "elektrisk slid", "elektrischer Schlitten", "carro eléctrico"],
  ["electrical slide", "elektrisk slid", "elektrischer Schlitten", "carro eléctrico"],
  ["linear slide", "linjärslid", "Linearschlitten", "carro lineal"],
  ["miniature vane-driven parallel gripper", "vingdrivet parallellgripdon i miniatyr", "Miniatur-Parallelgreifer mit Drehflügelantrieb", "minipinza paralela accionada por paletas"],
  ["parallel gripper with t-guide", "parallellgripdon med T-styrning", "Parallelgreifer mit T-Führung", "pinza paralela con guía en T"],
  ["long stroke parallel gripper", "parallellgripdon med långt slag", "Parallelgreifer mit langem Hub", "pinza paralela de carrera larga"],
  ["heavy-duty parallel gripper", "kraftigt parallellgripdon", "robuster Parallelgreifer", "pinza paralela robusta"],
  ["high-force parallel gripper", "parallellgripdon med hög kraft", "Hochkraft-Parallelgreifer", "pinza paralela de alta fuerza"],
  ["compact parallel gripper", "kompakt parallellgripdon", "kompakter Parallelgreifer", "pinza paralela compacta"],
  ["small parallel gripper", "litet parallellgripdon", "kleiner Parallelgreifer", "pinza paralela pequeña"],
  ["2-jaw parallel gripper", "parallellgripdon med två backar", "Zweibacken-Parallelgreifer", "pinza paralela de dos mordazas"],
  ["parallel gripper", "parallellgripdon", "Parallelgreifer", "pinza paralela"],
  ["angular gripper", "vinkelgripdon", "Winkelgreifer", "pinza angular"],
  ["angle gripper", "vinkelgripdon", "Winkelgreifer", "pinza angular"],
  ["heavy-duty radial gripper", "kraftigt radialgripdon", "robuster Radialgreifer", "pinza radial robusta"],
  ["radial gripper", "radialgripdon", "Radialgreifer", "pinza radial"],
  ["gripper", "gripdon", "Greifer", "pinza"],
  ["rotary actuator", "vridcylinder", "Schwenkantrieb", "actuador giratorio"],
  ["semi-rotary drive", "vridenhet", "Schwenkantrieb", "actuador giratorio"],
  ["part-turn actuator", "vridmanöverdon", "Schwenkantrieb", "actuador de giro parcial"],
  ["quarter turn actuator", "vridmanöverdon 90°", "Schwenkantrieb 90°", "actuador de cuarto de vuelta"],
  ["swivel module with angular displacement encoder", "vridmodul med vinkelgivare", "Schwenkmodul mit Drehwinkelgeber", "módulo giratorio con encóder angular"],
  ["swing clamp", "svängklämma", "Schwenkspanner", "brida giratoria"],
  // Elektriska axlar och drivningar
  ["belt actuator with integrated ball bearing guide", "remdriven aktuator med integrerad kullagrad styrning", "Zahnriemenantrieb mit integrierter Kugellagerführung", "actuador de correa con guía de rodamientos integrada"],
  ["belt actuator with internal plain bearing guide", "remdriven aktuator med inre glidstyrning", "Zahnriemenantrieb mit innerer Gleitlagerführung", "actuador de correa con guía deslizante interna"],
  ["trapezoidal screw actuator with internal plain bearing guide", "trapetsskruvsaktuator med inre glidstyrning", "Trapezgewindeantrieb mit innerer Gleitlagerführung", "actuador de husillo trapezoidal con guía deslizante interna"],
  ["ball screw actuator with internal plain bearing guide", "kulskruvsaktuator med inre glidstyrning", "Kugelgewindeantrieb mit innerer Gleitlagerführung", "actuador de husillo de bolas con guía deslizante interna"],
  ["linear actuator with plastic-sheathed rollers", "linjäraktuator med plastbelagda rullar", "Linearantrieb mit kunststoffummantelten Rollen", "actuador lineal con rodillos revestidos de plástico"],
  ["ball screw electromechanical linear axis", "elektromekanisk linjäraxel med kulskruv", "elektromechanische Linearachse mit Kugelgewindetrieb", "eje lineal electromecánico con husillo de bolas"],
  ["belt electromechanical linear axis", "elektromekanisk linjäraxel med rem", "elektromechanische Linearachse mit Zahnriemen", "eje lineal electromecánico con correa"],
  ["high load rodless linear actuator", "kolvstångslös linjäraktuator för hög last", "kolbenstangenloser Linearantrieb für hohe Lasten", "actuador lineal sin vástago para cargas elevadas"],
  ["linear drive with displacement encoder", "linjärdrivenhet med lägesgivare", "Linearantrieb mit Wegmesssystem", "actuador lineal con sistema de medición"],
  ["rodless linear drives", "kolvstångslösa linjärdrivenheter", "kolbenstangenlose Linearantriebe", "actuadores lineales sin vástago"],
  ["rodless linear drive", "kolvstångslös linjärdrivenhet", "kolbenstangenloser Linearantrieb", "actuador lineal sin vástago"],
  ["linear drive", "linjärdrivenhet", "Linearantrieb", "actuador lineal"],
  ["electric linear axis", "elektrisk linjäraxel", "elektrische Linearachse", "eje lineal eléctrico"],
  ["linear axis", "linjäraxel", "Linearachse", "eje lineal"],
  ["electromechanical axis", "elektromekanisk axel", "elektromechanische Achse", "eje electromecánico"],
  ["toothed belt axes", "kuggremsaxlar", "Zahnriemenachsen", "ejes de correa dentada"],
  ["toothed belt axis", "kuggremsaxel", "Zahnriemenachse", "eje de correa dentada"],
  ["ball screw axes", "kulskruvsaxlar", "Spindelachsen", "ejes de husillo de bolas"],
  ["ball screw axis", "kulskruvsaxel", "Spindelachse", "eje de husillo de bolas"],
  ["toothed belt", "kuggrem", "Zahnriemen", "correa dentada"],
  ["ball screw", "kulskruv", "Kugelgewindetrieb", "husillo de bolas"],
  ["guide axis", "styraxel", "Führungsachse", "eje de guía"],
  ["without drive", "utan drivning", "ohne Antrieb", "sin accionamiento"],
  ["covered", "inkapslad", "abgedeckt", "cubierto"],
  ["linear module", "linjärmodul", "Linearmodul", "módulo lineal"],
  ["motor controller for servo motors", "motorstyrning för servomotorer", "Motorcontroller für Servomotoren", "controlador para servomotores"],
  ["servo motor controller", "servomotorstyrning", "Servomotor-Controller", "controlador de servomotor"],
  ["servo motor", "servomotor", "Servomotor", "servomotor"],
  ["servomotor", "servomotor", "Servomotor", "servomotor"],
  ["brushless synchronous", "borstlös synkron", "bürstenlos, synchron", "síncrono sin escobillas"],
  ["servo drive", "servodrivare", "Servoantriebsregler", "servoaccionamiento"],
  ["stepper motor drive", "stegmotordrivare", "Schrittmotorregler", "driver de motor paso a paso"],
  ["step motor driver", "stegmotordrivare", "Schrittmotorregler", "driver de motor paso a paso"],
  ["step motor controller", "stegmotorstyrning", "Schrittmotor-Controller", "controlador de motor paso a paso"],
  ["stepper motor", "stegmotor", "Schrittmotor", "motor paso a paso"],
  ["pulse input", "pulsingång", "Impulseingang", "entrada de pulsos"],
  ["programmable", "programmerbar", "programmierbar", "programable"],
  ["servo", "servo", "Servo", "servo"],
  ["phase, up to", "fas, upp till", "phasig, bis", "fases, hasta"],
  ["automation system", "automationssystem", "Automatisierungssystem", "sistema de automatización"],
  // Ventiler
  ["compact performance valve terminal", "kompakt ventilterminal", "kompakte Ventilinsel", "terminal de válvulas compacto"],
  ["modular valve terminal", "modulär ventilterminal", "modulare Ventilinsel", "terminal de válvulas modular"],
  ["valve terminal", "ventilterminal", "Ventilinsel", "terminal de válvulas"],
  ["valve island", "ventilterminal", "Ventilinsel", "terminal de válvulas"],
  ["valve manifold", "ventilramp", "Ventilblock", "bloque de válvulas"],
  ["base without si unit", "bas utan SI-enhet", "Grundplatte ohne SI-Einheit", "base sin unidad SI"],
  ["gateway unit", "gateway-enhet", "Gateway-Einheit", "unidad gateway"],
  ["stations", "stationer", "Stationen", "estaciones"],
  ["station with", "stationer med", "Stationen mit", "estaciones con"],
  ["station", "stationer", "Stationen", "estaciones"],
  ["compact solenoid valves", "kompakta magnetventiler", "kompakte Magnetventile", "electroválvulas compactas"],
  ["monostable solenoid valve", "monostabil magnetventil", "monostabiles Magnetventil", "electroválvula monoestable"],
  ["solenoid valve", "magnetventil", "Magnetventil", "electroválvula"],
  ["solenoid coil", "magnetspole", "Magnetspule", "bobina"],
  ["mini valve", "miniventil", "Miniventil", "miniválvula"],
  ["side port", "sidoanslutning", "seitlicher Anschluss", "conexión lateral"],
  ["axial port", "axiell anslutning", "axialer Anschluss", "conexión axial"],
  ["monostable", "monostabil", "monostabil", "monoestable"],
  ["bistable", "bistabil", "bistabil", "biestable"],
  ["closed mid-position", "stängt mittläge", "Mittelstellung geschlossen", "posición central cerrada"],
  ["mid-position pressurised", "mittläge trycksatt", "Mittelstellung belüftet", "posición central a presión"],
  ["external pilot air", "extern pilotluft", "externe Steuerluft", "aire de pilotaje externo"],
  ["sub-plate", "underplatta", "Anschlussplatte", "placa base"],
  ["rubber seal", "gummitätning", "Gummidichtung", "junta de goma"],
  ["plug-in", "plug-in", "Plug-in", "plug-in"],
  ["d-sub connector", "D-sub-kontakt", "D-Sub-Stecker", "conector D-sub"],
  ["on/off valve", "avstängningsventil", "Absperrventil", "válvula de cierre"],
  ["one-way flow control valve", "strypbackventil", "Drosselrückschlagventil", "válvula reguladora de caudal unidireccional"],
  ["supply air flow control", "tilluftsstrypning", "Zuluftdrosselung", "regulación del aire de alimentación"],
  ["exhaust air flow control", "frånluftsstrypning", "Abluftdrosselung", "regulación del aire de escape"],
  ["supply air", "tilluft", "Zuluft", "aire de alimentación"],
  ["speed controller", "strypbackventil", "Drosselrückschlagventil", "regulador de velocidad"],
  ["banjo flow controller", "strypventil med banjoanslutning", "Drosselventil mit Hohlschraube", "regulador de caudal tipo banjo"],
  ["flow control valve", "strypventil", "Drosselventil", "válvula reguladora de caudal"],
  ["flow regulator", "flödesregulator", "Durchflussregler", "regulador de caudal"],
  ["high flow", "högt flöde", "hoher Durchfluss", "alto caudal"],
  ["pilot-operated check valve", "pilotstyrd backventil", "entsperrbares Rückschlagventil", "válvula antirretorno pilotada"],
  ["check valve", "backventil", "Rückschlagventil", "válvula antirretorno"],
  ["angle seat valve", "vinkelsätesventil", "Schrägsitzventil", "válvula de asiento inclinado"],
  ["ball valve", "kulventil", "Kugelhahn", "válvula de bola"],
  ["quick exhaust valve", "snabbavluftningsventil", "Schnellentlüftungsventil", "válvula de escape rápido"],
  ["safety exhaust valve", "säkerhetsavluftningsventil", "Sicherheits-Entlüftungsventil", "válvula de escape de seguridad"],
  ["lockable pressure relief valve", "låsbar avluftningsventil", "abschließbares Entlüftungsventil", "válvula de descarga con bloqueo"],
  ["valve", "ventil", "Ventil", "válvula"],
  // Luftberedning och vakuum
  ["filter regulator + lubricator", "filterregulator + dimsmörjare", "Filterregler + Öler", "filtro regulador + lubricador"],
  ["filter regulator lubricator", "filter, regulator och dimsmörjare", "Filter, Regler und Öler", "filtro, regulador y lubricador"],
  ["filter regulator combination", "filterregulator", "Filterregler-Kombination", "combinación filtro-regulador"],
  ["modular filter-regulator", "modulär filterregulator", "modularer Filterregler", "filtro regulador modular"],
  ["filter regulator", "filterregulator", "Filterregler", "filtro regulador"],
  ["stainless steel regulator", "rostfri regulator", "Edelstahlregler", "regulador de acero inoxidable"],
  ["pressure regulator", "tryckregulator", "Druckregler", "regulador de presión"],
  ["filter", "filter", "Filter", "filtro"],
  ["regulator", "regulator", "Regler", "regulador"],
  ["modular frl unit", "modulär FRL-enhet", "modulare FRL-Einheit", "unidad FRL modular"],
  ["modular frl", "modulär FRL", "modulare FRL", "FRL modular"],
  ["frl unit", "FRL-enhet", "FRL-Einheit", "unidad FRL"],
  ["modular service unit", "modulär luftberedningsenhet", "modulare Wartungseinheit", "unidad de mantenimiento modular"],
  ["pressure switch", "tryckvakt", "Druckschalter", "presostato"],
  ["digital vacuum switch", "digital vakuumvakt", "digitaler Vakuumschalter", "vacuostato digital"],
  ["bulk liquid separator", "vätskeavskiljare", "Flüssigkeitsabscheider", "separador de líquidos"],
  ["silencer", "ljuddämpare", "Schalldämpfer", "silenciador"],
  ["inline vacuum ejector", "inline-vakuumejektor", "Inline-Vakuumejektor", "eyector de vacío en línea"],
  ["vacuum ejector", "vakuumejektor", "Vakuumejektor", "eyector de vacío"],
  ["basic venturi ejector", "venturiejektor", "Venturi-Ejektor", "eyector Venturi básico"],
  ["compact ejector", "kompaktejektor", "Kompaktejektor", "eyector compacto"],
  ["vacuum generator", "vakuumgenerator", "Vakuumerzeuger", "generador de vacío"],
  ["flat round suction pad", "platt rund sugkopp", "flacher Rundsauger", "ventosa redonda plana"],
  ["bellows suction pad", "bälgsugkopp", "Balgsauger", "ventosa de fuelle"],
  ["flat vacuum cup assembly", "platt sugkopp, komplett", "Flachsauger, komplett", "ventosa plana, completa"],
  ["suction cups", "sugkoppar", "Saugnäpfe", "ventosas"],
  ["fold", "veck", "Falten", "pliegues"],
  ["silicon", "silikon", "Silikon", "silicona"],
  // Tillbehör
  ["hydraulic shock absorber", "hydraulisk stötdämpare", "hydraulischer Stoßdämpfer", "amortiguador hidráulico"],
  ["adjustable shock absorber", "justerbar stötdämpare", "einstellbarer Stoßdämpfer", "amortiguador ajustable"],
  ["shock absorber", "stötdämpare", "Stoßdämpfer", "amortiguador"],
  ["foot mounting", "fotfäste", "Fußbefestigung", "fijación por pies"],
  ["flange mounting", "flänsfäste", "Flanschbefestigung", "fijación por brida"],
  ["swivel flange", "svängfläns", "Schwenkflansch", "brida basculante"],
  ["mounting bracket", "monteringsfäste", "Befestigungswinkel", "escuadra de fijación"],
  ["blue polyamide tubing", "blå polyamidslang", "Polyamidschlauch blau", "tubo de poliamida azul"],
  ["black polyamide tubing", "svart polyamidslang", "Polyamidschlauch schwarz", "tubo de poliamida negro"],
  ["blue pu tubing", "blå PU-slang", "PU-Schlauch blau", "tubo de PU azul"],
  ["polyurethane tubing", "polyuretanslang", "Polyurethanschlauch", "tubo de poliuretano"],
  ["plastic tubing", "plastslang", "Kunststoffschlauch", "tubo de plástico"],
  ["pipe and tubing cutter", "rör- och slangkapare", "Rohr- und Schlauchschneider", "cortatubos"],
  ["black", "svart", "schwarz", "negro"],
  ["blue", "blå", "blau", "azul"],
  ["brass push-in fitting", "instickskoppling i mässing", "Messing-Steckverschraubung", "racor rápido de latón"],
  ["technopolymer push-in", "instickskoppling i teknopolymer", "Technopolymer-Steckverschraubung", "racor rápido de tecnopolímero"],
  ["push-in fitting self-sealing", "självtätande instickskoppling", "selbstabsperrende Steckverschraubung", "racor rápido autosellante"],
  ["push-in bulkhead connector", "skottgenomföring", "Schott-Steckverschraubung", "racor rápido pasamuros"],
  ["bulkhead connector", "skottgenomföring", "Schott-Steckverschraubung", "racor rápido pasamuros"],
  ["push-in t-fitting", "T-koppling", "T-Steckverschraubung", "racor rápido en T"],
  ["push-in l-fitting", "L-koppling", "L-Steckverschraubung", "racor rápido en L"],
  ["push-in y-fitting", "Y-koppling", "Y-Steckverschraubung", "racor rápido en Y"],
  ["t-fitting", "T-koppling", "T-Steckverschraubung", "racor en T"],
  ["l-fitting", "L-koppling", "L-Steckverschraubung", "racor en L"],
  ["y-fitting", "Y-koppling", "Y-Steckverschraubung", "racor en Y"],
  ["push-in fittings", "instickskopplingar", "Steckverschraubungen", "racores rápidos"],
  ["push-in fitting", "instickskoppling", "Steckverschraubung", "racor rápido"],
  ["push-in", "instickskoppling", "Steckverschraubung", "racor rápido"],
  ["male connector", "rak hankoppling", "gerade Einschraubverschraubung", "racor recto macho"],
  ["male elbow", "vinkelkoppling, han", "Winkel-Einschraubverschraubung", "codo macho"],
  ["straight union", "rak skarv", "gerade Steckverbindung", "unión recta"],
  ["union tee", "T-skarv", "T-Steckverbindung", "unión en T"],
  ["with sealant", "med tätningsmedel", "mit Dichtmittel", "con sellador"],
  ["brass", "mässing", "Messing", "latón"],
  ["quick coupling socket", "snabbkopplingshona", "Schnellkupplungsdose", "enchufe rápido"],
  ["female thread", "invändig gänga", "Innengewinde", "rosca interior"],
  ["male thread", "utvändig gänga", "Außengewinde", "rosca exterior"],
  ["double nipple", "dubbelnippel", "Doppelnippel", "racor doble"],
  ["plug screw", "blindplugg", "Verschlussschraube", "tapón roscado"],
  ["plug socket", "kontaktdon", "Steckdose", "conector hembra"],
  ["connecting cable", "anslutningskabel", "Verbindungsleitung", "cable de conexión"],
  ["cable", "kabel", "Kabel", "cable"],
  ["pin", "polig", "polig", "pines"],
  ["wire", "ledare", "Leiter", "hilos"],
  ["proximity sensor", "närhetsgivare", "Näherungsschalter", "sensor de proximidad"],
  ["reed sensor", "reedgivare", "Reed-Sensor", "sensor Reed"],
  ["reed auto switch", "reedgivare", "Reed-Signalgeber", "detector Reed"],
  ["solid state auto switch", "elektronisk givare", "elektronischer Signalgeber", "detector de estado sólido"],
  ["t-slot", "T-spår", "T-Nut", "ranura en T"],
  ["connector", "kontakt", "Stecker", "conector"],
  ["flow sensor", "flödesgivare", "Durchflusssensor", "sensor de caudal"],
  ["switch module", "brytarmodul", "Schaltermodul", "módulo de conmutación"],
  ["remote i/o system", "decentralt I/O-system", "dezentrales I/O-System", "sistema de E/S remotas"],
  // Mått och småord
  ["stroke", "slag", "Hub", "de carrera"],
  ["bore", "borrning", "Kolben", "de diámetro"],
  ["size", "storlek", "Größe", "tamaño"],
  ["series", "serie", "Serie", "serie"],
  ["tube", "slang", "Schlauch", "tubo"],
  ["mm/rev", "mm/varv", "mm/U", "mm/rev"],
  ["compact", "kompakt", "kompakt", "compacto"],
  ["magnetic", "magnetisk", "magnetisch", "magnético"],
  ["terminal", "terminal", "Terminal", "terminal"],
  ["with", "med", "mit", "con"],
];

const EGENNAMN = [
  "Festo", "Parker", "Bosch", "Rexroth", "Norgren", "Metal", "Work", "Camozzi", "Aventics", "Lintra", "Plus", "Mach", "Tiger", "Classic",
  "IndraDrive", "Cs", "Compax", "Elektro", "EtherNet", "IP", "IO", "Link", "Raccordi", "Gateway", "Decentralized", "System", "Motion", "Controller",
  "Origa", "Tandem", "Mini",
];
const fraser = skapaFrasmotor(RADER, EGENNAMN);

/** "ISO 15552 Cylinder" skrivs ihop på svenska och tyska och vänds på spanska. */
function isoOrd(text: string, locale: string): string {
  return text.replace(/\bISO (\d{4,5})(?: (standard|profile|large bore))? cylinders?\b/gi, (_, nr: string, slag?: string) => {
    const s = slag?.toLowerCase();
    if (locale === "sv") return s === "large bore" ? `\u0002ISO ${nr}-cylinder med stor borrning\u0002` : `\u0002ISO ${nr}-cylinder\u0002`;
    if (locale === "de") return s === "large bore" ? `\u0002Großzylinder ISO ${nr}\u0002` : `\u0002Zylinder ISO ${nr}\u0002`;
    return s === "large bore" ? `\u0002cilindro de gran diámetro ISO ${nr}\u0002` : `\u0002cilindro ISO ${nr}\u0002`;
  });
}

/** Ett engelskt katalognamn på svenska, tyska eller spanska; null när något ord saknas. */
export function oversattNamn(namn: string, locale: string): string | null {
  if (locale === "en") return null;
  // ISO-uttrycken är redan översatta: byt mot koder medan resten översätts.
  const klara: string[] = [];
  const mall = isoOrd(namn, locale).replace(/\u0002([^\u0002]*)\u0002/g, (_, t: string) => `§${klara.push(t) - 1}§`);
  const oversatt = fraser(mall, locale, "en") ?? (klara.length && !/\p{Ll}{3}/u.test(mall.replace(/\p{L}+/gu, (o) => (EGENNAMN.includes(o) ? "" : o))) ? mall : null);
  if (oversatt === null) return null;
  const text = oversatt
    .replace(/§(\d+)§/g, (_, i: string) => klara[Number(i)])
    .replace(/(\d)[ -]polig\b/g, "$1-polig")
    .replace(/(\d)[- ](stationer|Stationen|estaciones)\b/g, "$1 $2")
    .replace(/(\d)mm\b/g, "$1 mm");
  const forst = text.charAt(0).toUpperCase() + text.slice(1);
  return forst === namn ? null : forst;
}

export function produktnamn(p: { name: string; name_en?: string | null }, locale: string): string {
  const engelskt = p.name_en ?? p.name;
  if (locale === "en") return engelskt;
  if (locale !== "sv") return oversattNamn(engelskt, locale) ?? engelskt;
  // Svenska: ett namn som redan är svenskt står kvar som det är.
  const redanSvenskt = !!p.name_en && (oversattNamn(p.name, "sv") ?? p.name).toLowerCase() === p.name.toLowerCase() && !/[a-z]/i.test(engelskaOrd(p.name));
  return redanSvenskt ? p.name : oversattNamn(engelskt, "sv") ?? p.name;
}

/**
 * En text från motorn med produktens katalognamn bytt mot det namn besökaren
 * ser. Motorn känner bara katalogens namn, som ofta är svenskt.
 */
export function medVisatNamn(text: string, p: { name: string; name_en?: string | null } | null | undefined, locale: string): string {
  return p?.name ? text.split(p.name).join(produktnamn(p, locale)) : text;
}

/** Engelska ord som avslöjar ett blandat namn ("Serie 63 – ISO 15552 Cylinder"). */
function engelskaOrd(namn: string): string {
  return (namn.match(/\b(?:round|gripper|valve|fitting|unit|suction|pad|electric|slide|with|guided|rodless|stainless|steel|brass|push-in|check|flow|bore|size|short-stroke|lock|compact|proximity|modular|basic|stations|mini-cylinder|ISO \d+ cylinder|minitryckventil)\b/gi) ?? []).join(" ");
}
