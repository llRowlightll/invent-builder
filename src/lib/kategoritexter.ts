/**
 * Kategorisidornas rubrik (plural) och inledande text på alla fyra språk.
 * Texten är synlig på sidan och används som sidans beskrivning i sökresultat.
 *
 * Fram till 2026-12-22 var rubriken i singular ("Cylinder") och tyska och
 * spanska besökare fick den engelska texten.
 */
type Fyra = { sv: string; en: string; de: string; es: string };

const KATEGORIER: Record<string, { rubrik: Fyra; text: Fyra }> = {
  "cylinder": {
    rubrik: { sv: "Cylindrar", en: "Cylinders", de: "Zylinder", es: "Cilindros" },
    text: {
      sv: "Pneumatiska cylindrar för industriell automation — ISO 15552 profilcylindrar, ISO 6432 rundcylindrar, kolvstångslösa cylindrar och guidade cylindrar. Välj efter slaglängd (50–1000 mm), borr (16–320 mm) och miljöklass. Märken: Festo, SMC, Parker, Bosch Rexroth, Norgren, Metal Work, Camozzi.",
      en: "Pneumatic cylinders for industrial automation — ISO 15552 profile cylinders, ISO 6432 round cylinders, rodless and guided cylinders. Select by stroke (50–1000 mm), bore (16–320 mm) and environment rating. Brands: Festo, SMC, Parker, Bosch Rexroth, Norgren, Metal Work, Camozzi.",
      de: "Pneumatikzylinder für die industrielle Automation: Profilzylinder nach ISO 15552, Rundzylinder nach ISO 6432, kolbenstangenlose und geführte Zylinder. Auswahl nach Hub (50–1000 mm), Kolbendurchmesser (16–320 mm) und Umgebung. Marken: Festo, SMC, Parker, Bosch Rexroth, Norgren, Metal Work, Camozzi.",
      es: "Cilindros neumáticos para automatización industrial: cilindros perfilados ISO 15552, cilindros redondos ISO 6432, cilindros sin vástago y guiados. Elija por carrera (50–1000 mm), diámetro (16–320 mm) y entorno. Marcas: Festo, SMC, Parker, Bosch Rexroth, Norgren, Metal Work, Camozzi.",
    },
  },
  "electric-actuator": {
    rubrik: { sv: "Elektriska aktuatorer", en: "Electric actuators", de: "Elektrische Aktuatoren", es: "Actuadores eléctricos" },
    text: {
      sv: "Elektriska aktuatorer och servo-axlar för precision och positionskontroll. Kulskruvsaxlar (repeterbarhet ungefär 0,003–0,05 mm), kuggremsdrivna axlar (hastighet upp till 3 m/s), elektrocylindrar som ersätter pneumatik. Märken: Festo EGSK/ELGA, SMC LEY/LESH, Parker ETH, Camozzi 6E.",
      en: "Electric actuators and servo axes for precision positioning. Ball-screw axes (repeatability roughly 0.003–0.05 mm), belt-driven axes (up to 3 m/s), electromechanical cylinders replacing pneumatics. Brands: Festo EGSK/ELGA, SMC LEY/LESH, Parker ETH, Camozzi 6E.",
      de: "Elektrische Aktuatoren und Servoachsen für genaues Positionieren: Kugelgewindeachsen (Wiederholgenauigkeit etwa 0,003–0,05 mm), Zahnriemenachsen (bis 3 m/s) und Elektrozylinder als Ersatz für Pneumatik. Marken: Festo EGSK/ELGA, SMC LEY/LESH, Parker ETH, Camozzi 6E.",
      es: "Actuadores eléctricos y ejes servo para posicionamiento preciso: ejes de husillo a bolas (repetibilidad de unos 0,003–0,05 mm), ejes de correa dentada (hasta 3 m/s) y cilindros eléctricos que sustituyen a la neumática. Marcas: Festo EGSK/ELGA, SMC LEY/LESH, Parker ETH, Camozzi 6E.",
    },
  },
  "valve": {
    rubrik: { sv: "Ventiler", en: "Valves", de: "Ventile", es: "Válvulas" },
    text: {
      sv: "Magnetventiler och riktningsventiler för pneumatiska cylindrar. 5/2-vägs, 3/2-vägs, NAMUR-montage och inlinjemontage. Spänning 24 V DC, anslutning G1/8–G3/4. Märken: Festo, SMC, Metal Work, Camozzi.",
      en: "Solenoid valves and directional control valves for pneumatic cylinders. 5/2-way, 3/2-way, NAMUR and inline mounting. 24 V DC, G1/8–G3/4 ports. Brands: Festo, SMC, Metal Work, Camozzi.",
      de: "Magnetventile und Wegeventile für Pneumatikzylinder: 5/2-Wege, 3/2-Wege, NAMUR- und Inline-Montage. 24 V DC, Anschlüsse G1/8–G3/4. Marken: Festo, SMC, Metal Work, Camozzi.",
      es: "Electroválvulas y válvulas direccionales para cilindros neumáticos: 5/2 vías, 3/2 vías, montaje NAMUR y en línea. 24 V DC, conexiones G1/8–G3/4. Marcas: Festo, SMC, Metal Work, Camozzi.",
    },
  },
  "valve-terminal": {
    rubrik: { sv: "Ventilöar", en: "Valve terminals", de: "Ventilinseln", es: "Terminales de válvulas" },
    text: {
      sv: "Ventilramplar och ventilterminaler för PROFINET, EtherCAT och DeviceNet. Centralisera ventilstyrning och minska kabelkostnad. Festo VTSA/CPV/MPA, SMC VFS/EX, Metal Work EB80.",
      en: "Valve terminals and manifolds for PROFINET, EtherCAT, DeviceNet. Centralize valve control and reduce wiring cost. Festo VTSA/CPV/MPA, SMC VFS/EX, Metal Work EB80.",
      de: "Ventilinseln für PROFINET, EtherCAT und DeviceNet: Ventile zentral ansteuern und Verdrahtung sparen. Festo VTSA/CPV/MPA, SMC VFS/EX, Metal Work EB80.",
      es: "Terminales de válvulas para PROFINET, EtherCAT y DeviceNet: control centralizado y menos cableado. Festo VTSA/CPV/MPA, SMC VFS/EX, Metal Work EB80.",
    },
  },
  "linear-module": {
    rubrik: { sv: "Linjärmoduler", en: "Linear modules", de: "Linearmodule", es: "Módulos lineales" },
    text: {
      sv: "Linjärmoduler och elektriska axlar för pick-and-place, XYZ-portaler och kartesiska robotar. Guidade profil-axlar med servomotor eller stegmotor. Festo EGC/ELGC, Parker OSPE.",
      en: "Linear modules and electric axes for pick-and-place, XYZ gantry and Cartesian robot systems. Profile rail axes with servo or stepper motor. Festo EGC/ELGC, Parker OSPE.",
      de: "Linearmodule und elektrische Achsen für Pick-and-Place, XYZ-Portale und kartesische Roboter. Achsen mit Profilschienenführung und Servo- oder Schrittmotor. Festo EGC/ELGC, Parker OSPE.",
      es: "Módulos lineales y ejes eléctricos para pick-and-place, pórticos XYZ y robots cartesianos. Ejes con guía de perfil y servomotor o motor paso a paso. Festo EGC/ELGC, Parker OSPE.",
    },
  },
  "gripper": {
    rubrik: { sv: "Gripdon", en: "Grippers", de: "Greifer", es: "Pinzas" },
    text: {
      sv: "Pneumatiska grippers och gripdon för detalj- och ämneshållning. Parallellgrippers, vinkelgrippers och 3-fingersgrippers. Festo DHPS/HGPL, SMC MHZ2, Metal Work.",
      en: "Pneumatic grippers for part handling and workholding. Parallel, angular, and 3-finger grippers. Festo DHPS/HGPL, SMC MHZ2, Metal Work.",
      de: "Pneumatische Greifer zum Halten von Teilen und Werkstücken: Parallelgreifer, Winkelgreifer und 3-Finger-Greifer. Festo DHPS/HGPL, SMC MHZ2, Metal Work.",
      es: "Pinzas neumáticas para sujetar piezas: pinzas paralelas, angulares y de 3 dedos. Festo DHPS/HGPL, SMC MHZ2, Metal Work.",
    },
  },
  "frl": {
    rubrik: { sv: "Luftberedning (FRL)", en: "Air preparation (FRL)", de: "Druckluftaufbereitung (FRL)", es: "Tratamiento de aire (FRL)" },
    text: {
      sv: "FRL-enheter (Filter-Regulator-Smörjare) och luftberedning för pneumatiska system. Säkerställer rätt arbetstryck, filtrerad luft och tätningssmörjning. Festo MS4/MS6, SMC AC/AW, Metal Work.",
      en: "FRL units (Filter-Regulator-Lubricator) and air preparation for pneumatic systems. Ensures correct working pressure, filtered air and seal lubrication. Festo MS4/MS6, SMC AC/AW, Metal Work.",
      de: "Wartungseinheiten (Filter, Regler, Öler) und Druckluftaufbereitung für pneumatische Anlagen: richtiger Betriebsdruck, saubere Luft und geschmierte Dichtungen. Festo MS4/MS6, SMC AC/AW, Metal Work.",
      es: "Unidades FRL (filtro, regulador, lubricador) y tratamiento de aire para sistemas neumáticos: presión correcta, aire filtrado y juntas lubricadas. Festo MS4/MS6, SMC AC/AW, Metal Work.",
    },
  },
  "vacuum": {
    rubrik: { sv: "Vakuum", en: "Vacuum", de: "Vakuum", es: "Vacío" },
    text: {
      sv: "Vakuumsystem, sugkoppar och ejektorer för vakuumgrepp av plana och krökta ytor. Festo VADM/VN, SMC ZP/ZR, Metal Work.",
      en: "Vacuum systems, suction cups and ejectors for vacuum gripping of flat and curved surfaces. Festo VADM/VN, SMC ZP/ZR, Metal Work.",
      de: "Vakuumsysteme, Sauggreifer und Ejektoren zum Greifen ebener und gewölbter Flächen. Festo VADM/VN, SMC ZP/ZR, Metal Work.",
      es: "Sistemas de vacío, ventosas y eyectores para sujetar superficies planas y curvas. Festo VADM/VN, SMC ZP/ZR, Metal Work.",
    },
  },
  "fitting": {
    rubrik: { sv: "Kopplingar och anslutningar", en: "Fittings and connectors", de: "Verschraubungen und Anschlüsse", es: "Racores y conectores" },
    text: {
      sv: "Snabbkopplingar och anslutningar för pneumatikslang — push-in-kopplingar, L-, T- och Y-kopplingar samt gänganslutningar. Välj efter slangdiameter (Ø4–Ø12 mm) och gänga (M5, G1/8–G1/2). Märken: Festo QS, SMC KQ2, Camozzi 6000/7000.",
      en: "Push-in fittings and connectors for pneumatic tubing — straight, elbow, tee and Y push-in fittings plus threaded adapters. Select by tube diameter (Ø4–Ø12 mm) and thread (M5, G1/8–G1/2). Brands: Festo QS, SMC KQ2, Camozzi 6000/7000.",
      de: "Steckverschraubungen und Anschlüsse für Pneumatikschlauch: gerade, L-, T- und Y-Form sowie Gewindeadapter. Auswahl nach Schlauchdurchmesser (Ø4–Ø12 mm) und Gewinde (M5, G1/8–G1/2). Marken: Festo QS, SMC KQ2, Camozzi 6000/7000.",
      es: "Racores instantáneos y conexiones para tubo neumático: rectos, en L, en T y en Y, además de adaptadores roscados. Elija por diámetro del tubo (Ø4–Ø12 mm) y rosca (M5, G1/8–G1/2). Marcas: Festo QS, SMC KQ2, Camozzi 6000/7000.",
    },
  },
  "tubing": {
    rubrik: { sv: "Slang", en: "Tubing", de: "Schläuche", es: "Tubos" },
    text: {
      sv: "Pneumatikslang och tryckluftsrör i polyuretan (PU) och polyamid (PA). Välj efter ytterdiameter (Ø4–Ø12 mm), arbetstryck och temperatur — flexibel PU för rörliga delar, styvare PA för fasta dragningar. Märken: Festo PUN/PAN, SMC TU.",
      en: "Pneumatic tubing and hose in polyurethane (PU) and polyamide (PA). Select by outer diameter (Ø4–Ø12 mm), working pressure and temperature — flexible PU for moving parts, stiffer PA for fixed runs. Brands: Festo PUN/PAN, SMC TU.",
      de: "Pneumatikschläuche aus Polyurethan (PU) und Polyamid (PA). Auswahl nach Außendurchmesser (Ø4–Ø12 mm), Betriebsdruck und Temperatur: flexibles PU für bewegte Teile, steiferes PA für feste Leitungen. Marken: Festo PUN/PAN, SMC TU.",
      es: "Tubo neumático de poliuretano (PU) y poliamida (PA). Elija por diámetro exterior (Ø4–Ø12 mm), presión de trabajo y temperatura: PU flexible para partes móviles, PA más rígido para tramos fijos. Marcas: Festo PUN/PAN, SMC TU.",
    },
  },
  "flow-control": {
    rubrik: { sv: "Strypventiler", en: "Flow control valves", de: "Drosselventile", es: "Reguladores de caudal" },
    text: {
      sv: "Flödesreglerventiler och strypventiler för hastighetsstyrning av pneumatiska cylindrar. Strypbackventiler för avlufts- eller tilluftsstrypning som monteras direkt i cylinderns port. Festo GRLA/GRLZ, SMC AS, Camozzi.",
      en: "Flow control and throttle valves for speed control of pneumatic cylinders. One-way (meter-out / meter-in) throttle check valves that mount directly in the cylinder port. Festo GRLA/GRLZ, SMC AS, Camozzi.",
      de: "Drosselventile zur Geschwindigkeitsregelung von Pneumatikzylindern. Drosselrückschlagventile für Abluft- oder Zuluftdrosselung, direkt im Zylinderanschluss montiert. Festo GRLA/GRLZ, SMC AS, Camozzi.",
      es: "Reguladores de caudal para ajustar la velocidad de cilindros neumáticos. Reguladores unidireccionales a la salida o a la entrada, montados directamente en la conexión del cilindro. Festo GRLA/GRLZ, SMC AS, Camozzi.",
    },
  },
  "rotary-actuator": {
    rubrik: { sv: "Vriddon", en: "Rotary actuators", de: "Schwenkantriebe", es: "Actuadores rotativos" },
    text: {
      sv: "Pneumatiska vriddon och svängcylindrar för vridrörelse — kuggstångsdrivna (rack & pinion) och vinglamelltyp. Välj efter vridmoment, vinkel (90°, 180°, 270°) och storlek. Festo DRRD/DSM, SMC CRB, Metal Work.",
      en: "Pneumatic rotary actuators for rotary motion — rack-and-pinion and vane types. Select by torque, rotation angle (90°, 180°, 270°) and size. Festo DRRD/DSM, SMC CRB, Metal Work.",
      de: "Pneumatische Schwenkantriebe für Drehbewegungen: Zahnstangen- und Flügelausführung. Auswahl nach Drehmoment, Schwenkwinkel (90°, 180°, 270°) und Größe. Festo DRRD/DSM, SMC CRB, Metal Work.",
      es: "Actuadores rotativos neumáticos de piñón y cremallera o de paleta. Elija por par, ángulo de giro (90°, 180°, 270°) y tamaño. Festo DRRD/DSM, SMC CRB, Metal Work.",
    },
  },
  "sensor": {
    rubrik: { sv: "Givare", en: "Sensors", de: "Sensoren", es: "Sensores" },
    text: {
      sv: "Givare och sensorer för pneumatik och automation — cylindergivare (reed/magnetoresistiva), tryckvakter och närvarogivare. Monteras i cylinderns T-spår för ändlägesavkänning. Festo SME/SDAT, SMC D-M9.",
      en: "Sensors for pneumatics and automation — cylinder position sensors (reed / magnetoresistive), pressure switches and proximity sensors. Mount in the cylinder T-slot for end-position sensing. Festo SME/SDAT, SMC D-M9.",
      de: "Sensoren für Pneumatik und Automation: Zylinderschalter (Reed/magnetoresistiv), Druckschalter und Näherungsschalter. Montage in der T-Nut des Zylinders zur Endlagenabfrage. Festo SME/SDAT, SMC D-M9.",
      es: "Sensores para neumática y automatización: detectores de posición para cilindros (reed o magnetorresistivos), presostatos y detectores de proximidad. Se montan en la ranura en T del cilindro. Festo SME/SDAT, SMC D-M9.",
    },
  },
  "mounting": {
    rubrik: { sv: "Fästen och montage", en: "Mountings and brackets", de: "Befestigungen", es: "Fijaciones y montaje" },
    text: {
      sv: "Fästen och monteringstillbehör för pneumatiska cylindrar — svängtapps-, fläns-, fot- och gaffelinfästningar enligt ISO 15552 och ISO 6432. Välj efter cylinderstandard och borr. Festo, SMC, Metal Work.",
      en: "Mounting brackets and accessories for pneumatic cylinders — clevis, flange, foot and rod-eye mounts to ISO 15552 and ISO 6432. Select by cylinder standard and bore. Festo, SMC, Metal Work.",
      de: "Befestigungen und Zubehör für Pneumatikzylinder: Schwenk-, Flansch-, Fuß- und Gabelbefestigungen nach ISO 15552 und ISO 6432. Auswahl nach Zylindernorm und Kolbendurchmesser. Festo, SMC, Metal Work.",
      es: "Fijaciones y accesorios de montaje para cilindros neumáticos: charnela, brida, pies y horquilla según ISO 15552 e ISO 6432. Elija por norma y diámetro del cilindro. Festo, SMC, Metal Work.",
    },
  },
  "silencer": {
    rubrik: { sv: "Ljuddämpare", en: "Silencers", de: "Schalldämpfer", es: "Silenciadores" },
    text: {
      sv: "Ljuddämpare för pneumatisk frånluft som sänker bullernivån vid ventilers och cylindrars avluftning. Sintrade brons- eller plastdämpare med gänga M5–G1/2. Festo U/UC, SMC AN, Camozzi.",
      en: "Pneumatic exhaust silencers that cut noise from valve and cylinder exhaust air. Sintered bronze or plastic mufflers with M5–G1/2 threads. Festo U/UC, SMC AN, Camozzi.",
      de: "Schalldämpfer für pneumatische Abluft, die den Lärm beim Entlüften von Ventilen und Zylindern senken. Sinterbronze oder Kunststoff, Gewinde M5–G1/2. Festo U/UC, SMC AN, Camozzi.",
      es: "Silenciadores de escape neumático que reducen el ruido de válvulas y cilindros. De bronce sinterizado o plástico, con rosca M5–G1/2. Festo U/UC, SMC AN, Camozzi.",
    },
  },
  "servo-drive": {
    rubrik: { sv: "Servodrivare", en: "Servo drives", de: "Servoantriebe", es: "Servoaccionamientos" },
    text: {
      sv: "Servodrivare och motorstyrningar för elektriska axlar och servomotorer. Styr position, hastighet och vridmoment med fältbuss (PROFINET, EtherCAT). Festo CMMT-AS/CMMP-AS, Parker Compax3/PSD, SMC LECP/LECA, Bosch Rexroth IndraDrive.",
      en: "Servo drives and motor controllers for electric axes and servo motors. Control position, speed and torque over fieldbus (PROFINET, EtherCAT). Festo CMMT-AS/CMMP-AS, Parker Compax3/PSD, SMC LECP/LECA, Bosch Rexroth IndraDrive.",
      de: "Servoantriebe und Motorregler für elektrische Achsen und Servomotoren. Position, Geschwindigkeit und Drehmoment über Feldbus (PROFINET, EtherCAT). Festo CMMT-AS/CMMP-AS, Parker Compax3/PSD, SMC LECP/LECA, Bosch Rexroth IndraDrive.",
      es: "Servoaccionamientos y controladores de motor para ejes eléctricos y servomotores. Controlan posición, velocidad y par por bus de campo (PROFINET, EtherCAT). Festo CMMT-AS/CMMP-AS, Parker Compax3/PSD, SMC LECP/LECA, Bosch Rexroth IndraDrive.",
    },
  },
  "shock-absorber": {
    rubrik: { sv: "Stötdämpare", en: "Shock absorbers", de: "Stoßdämpfer", es: "Amortiguadores" },
    text: {
      sv: "Industristötdämpare som bromsar rörliga massor mjukt vid ändläge och skyddar mekaniken. Välj efter energiupptagning (Nm/slag), slaglängd och gänga — självinställande eller justerbara. Festo YSR/DYSR, SMC RB, Camozzi.",
      en: "Industrial shock absorbers that decelerate moving loads smoothly at end positions and protect the mechanics. Select by energy capacity (Nm/cycle), stroke and thread — self-compensating or adjustable. Festo YSR/DYSR, SMC RB, Camozzi.",
      de: "Industriestoßdämpfer, die bewegte Massen in der Endlage sanft abbremsen und die Mechanik schützen. Auswahl nach Energieaufnahme (Nm/Hub), Hub und Gewinde, selbsteinstellend oder einstellbar. Festo YSR/DYSR, SMC RB, Camozzi.",
      es: "Amortiguadores industriales que frenan suavemente las masas en movimiento y protegen la mecánica. Elija por energía absorbida (Nm/ciclo), carrera y rosca, autocompensados o ajustables. Festo YSR/DYSR, SMC RB, Camozzi.",
    },
  },
  "servo-motor": {
    rubrik: { sv: "Servomotorer", en: "Servo motors", de: "Servomotoren", es: "Servomotores" },
    text: {
      sv: "Servomotorer och stegmotorer för elektriska axlar och precisionspositionering — borstlösa synkronmotorer med absolutgivare. Välj efter vridmoment, varvtal och flänsstorlek. Festo EMMT-AS/EMME-AS, Parker MPP/SMH, Bosch Rexroth MSK/MS2N, Camozzi.",
      en: "Servo and stepper motors for electric axes and precision positioning — brushless synchronous motors with absolute encoders. Select by torque, speed and flange size. Festo EMMT-AS/EMME-AS, Parker MPP/SMH, Bosch Rexroth MSK/MS2N, Camozzi.",
      de: "Servo- und Schrittmotoren für elektrische Achsen und genaues Positionieren: bürstenlose Synchronmotoren mit Absolutwertgeber. Auswahl nach Drehmoment, Drehzahl und Flanschgröße. Festo EMMT-AS/EMME-AS, Parker MPP/SMH, Bosch Rexroth MSK/MS2N, Camozzi.",
      es: "Servomotores y motores paso a paso para ejes eléctricos y posicionamiento preciso: motores síncronos sin escobillas con encoder absoluto. Elija por par, velocidad y tamaño de brida. Festo EMMT-AS/EMME-AS, Parker MPP/SMH, Bosch Rexroth MSK/MS2N, Camozzi.",
    },
  },
  "cable": {
    rubrik: { sv: "Kablar och kontakter", en: "Cables and connectors", de: "Kabel und Steckverbinder", es: "Cables y conectores" },
    text: {
      sv: "Anslutningskablar och kontakter för givare, ventiler och servomotorer — M8- och M12-kontakter samt motor- och encoderkablar. Välj efter poltal, längd och kapslingsklass (IP65/IP67). Festo NEBL/NEBU.",
      en: "Connection cables and connectors for sensors, valves and servo motors — M8 and M12 connectors plus motor and encoder cables. Select by number of poles, length and protection class (IP65/IP67). Festo NEBL/NEBU.",
      de: "Anschlussleitungen und Steckverbinder für Sensoren, Ventile und Servomotoren: M8- und M12-Stecker sowie Motor- und Geberleitungen. Auswahl nach Polzahl, Länge und Schutzart (IP65/IP67). Festo NEBL/NEBU.",
      es: "Cables de conexión y conectores para sensores, válvulas y servomotores: conectores M8 y M12, cables de motor y de encoder. Elija por número de polos, longitud y grado de protección (IP65/IP67). Festo NEBL/NEBU.",
    },
  },
  "check-valve": {
    rubrik: { sv: "Backventiler", en: "Check valves", de: "Rückschlagventile", es: "Válvulas antirretorno" },
    text: {
      sv: "Backventiler som släpper igenom luft i en riktning och spärrar i den motsatta — för tryckhållning, nödsänkningsskydd och säker frånluft. Festo H/HA, SMC AK, Camozzi.",
      en: "Check valves that pass airflow in one direction and block the reverse — for pressure holding, emergency-drop prevention and safe exhaust. Festo H/HA, SMC AK, Camozzi.",
      de: "Rückschlagventile, die Luft in eine Richtung durchlassen und in der anderen sperren: für Druckhaltung, Absenkschutz und sichere Entlüftung. Festo H/HA, SMC AK, Camozzi.",
      es: "Válvulas antirretorno que dejan pasar el aire en un sentido y lo bloquean en el contrario: para mantener la presión, evitar caídas de carga y evacuar con seguridad. Festo H/HA, SMC AK, Camozzi.",
    },
  },
  "seal-kit": {
    rubrik: { sv: "Tätningssatser", en: "Seal kits", de: "Dichtungssätze", es: "Juegos de juntas" },
    text: {
      sv: "Tätningssatser och reservdelar för renovering av pneumatiska cylindrar — O-ringar samt kolv- och stångtätningar matchade mot cylinderns borr och serie. Förläng livslängden i stället för att byta hela cylindern.",
      en: "Seal kits and spare parts for reconditioning pneumatic cylinders — O-rings plus piston and rod seals matched to the cylinder bore and series. Extend service life instead of replacing the whole cylinder.",
      de: "Dichtungssätze und Ersatzteile zur Überholung von Pneumatikzylindern: O-Ringe sowie Kolben- und Stangendichtungen passend zu Kolbendurchmesser und Serie. Verlängern die Lebensdauer, ohne den ganzen Zylinder zu tauschen.",
      es: "Juegos de juntas y recambios para reacondicionar cilindros neumáticos: juntas tóricas, de émbolo y de vástago según diámetro y serie. Alargan la vida útil sin cambiar todo el cilindro.",
    },
  },
  "rod-lock": {
    rubrik: { sv: "Stångbromsar", en: "Rod locks", de: "Kolbenstangenklemmungen", es: "Bloqueos de vástago" },
    text: {
      sv: "Stångbromsar och låsenheter som mekaniskt låser cylinderns kolvstång i läge vid tryckbortfall — för säkerhet vid vertikala laster och nödstopp. Monteras på cylinderns framgavel. Festo, SMC.",
      en: "Rod locks and clamping units that mechanically lock the cylinder piston rod in place on pressure loss — for safety with vertical loads and emergency stops. Mounts on the cylinder front cap. Festo, SMC.",
      de: "Kolbenstangenklemmungen, die die Kolbenstange bei Druckausfall mechanisch halten: für Sicherheit bei senkrechten Lasten und Not-Halt. Montage am vorderen Zylinderdeckel. Festo, SMC.",
      es: "Unidades de bloqueo que sujetan mecánicamente el vástago si cae la presión: para seguridad con cargas verticales y paradas de emergencia. Se montan en la culata delantera. Festo, SMC.",
    },
  },
  "controller": {
    rubrik: { sv: "Styrsystem", en: "Controllers", de: "Steuerungen", es: "Controladores" },
    text: {
      sv: "Styrsystem och motion controllers för automation — programmerbar rörelsestyrning, multiaxelkoordinering och fältbussintegration. Festo CPX-E för styrning av elektriska axlar och ventilterminaler.",
      en: "Controllers and motion controllers for automation — programmable motion control, multi-axis coordination and fieldbus integration. Festo CPX-E for controlling electric axes and valve terminals.",
      de: "Steuerungen und Motion Controller für die Automation: programmierbare Bewegungssteuerung, Mehrachskoordination und Feldbusanbindung. Festo CPX-E für elektrische Achsen und Ventilinseln.",
      es: "Controladores y motion controllers para automatización: control de movimiento programable, coordinación multieje e integración de bus de campo. Festo CPX-E para ejes eléctricos y terminales de válvulas.",
    },
  },
};

const pa = (f: Fyra | undefined, locale: string): string | null => f ? f[locale as keyof Fyra] ?? f.en : null;

/** "Cylindrar", eller null för en kategori utan egen text. */
export const kategoriRubrik = (slug: string, locale: string): string | null => pa(KATEGORIER[slug]?.rubrik, locale);

export const kategoriText = (slug: string, locale: string): string | null => pa(KATEGORIER[slug]?.text, locale);
