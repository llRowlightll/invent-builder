/**
 * Specvärden som är hela meningar, på sajtens fyra språk. Ordlistan i
 * specvarden.ts översätter bara när varje ord är känt; de här förekommer en
 * eller ett par gånger var och är lättare att läsa hela.
 * Nyckeln är värdet exakt som det står i product_specs.
 */
export const HELA: Record<string, readonly [sv: string, en: string, de: string, es: string]> = {
  "integrated solenoid valve": ["inbyggd magnetventil", "integrated solenoid valve", "integriertes Magnetventil", "electroválvula integrada"],
  "RQ (RDQB: med magnet, genomgående hål)": [
    "RQ (RDQB: med magnet, genomgående hål)", "RQ (RDQB: with magnet, through-holes)",
    "RQ (RDQB: mit Magnet, Durchgangsbohrung)", "RQ (RDQB: con imán, taladros pasantes)",
  ],
  "12 (utan motor) / 16 (med motor)": [
    "12 (utan motor) / 16 (med motor)", "12 (without motor) / 16 (with motor)", "12 (ohne Motor) / 16 (mit Motor)", "12 (sin motor) / 16 (con motor)",
  ],
  "-10 to +70 (med givare +60)": ["-10…+70 (med givare +60)", "-10…+70 (with sensor +60)", "-10…+70 (mit Sensor +60)", "-10…+70 (con detector +60)"],
  "Compact 69×64 mm cross-section; max load 3847 N; 50 m/s² acceleration; stainless steel cover strip standard; double-axis capable": [
    "Kompakt tvärsnitt 69×64 mm; max last 3847 N; acceleration 50 m/s²; täckband i rostfritt stål som standard; kan byggas som dubbelaxel",
    "Compact 69×64 mm cross-section; max load 3847 N; 50 m/s² acceleration; stainless steel cover strip standard; double-axis capable",
    "Kompakter Querschnitt 69×64 mm; max. Last 3847 N; Beschleunigung 50 m/s²; Abdeckband aus Edelstahl serienmäßig; als Doppelachse ausführbar",
    "Sección compacta de 69×64 mm; carga máx. 3847 N; aceleración 50 m/s²; banda de cubierta de acero inoxidable de serie; apto para doble eje",
  ],
  "Very long travel up to 20 m with extensions; payload up to 1600 kg; steel strip cover option (IP30); no lubrication required": [
    "Mycket långt slag, upp till 20 m med förlängningar; last upp till 1600 kg; täckband i stål som tillval (IP30); ingen smörjning krävs",
    "Very long travel up to 20 m with extensions; payload up to 1600 kg; steel strip cover option (IP30); no lubrication required",
    "Sehr lange Verfahrwege bis 20 m mit Verlängerungen; Nutzlast bis 1600 kg; Stahlabdeckband als Option (IP30); keine Schmierung erforderlich",
    "Recorrido muy largo, hasta 20 m con extensiones; carga útil hasta 1600 kg; banda de cubierta de acero opcional (IP30); no requiere lubricación",
  ],
  "Fast positioning 5 m/s, 50 m/s² acceleration; sizes 85–240 mm; 4 motor mounting positions; basic or reinforced profile": [
    "Snabb positionering 5 m/s, acceleration 50 m/s²; storlekar 85–240 mm; 4 monteringslägen för motorn; basprofil eller förstärkt profil",
    "Fast positioning 5 m/s, 50 m/s² acceleration; sizes 85–240 mm; 4 motor mounting positions; basic or reinforced profile",
    "Schnelles Positionieren 5 m/s, Beschleunigung 50 m/s²; Größen 85–240 mm; 4 Motor-Anbaupositionen; Basisprofil oder verstärktes Profil",
    "Posicionamiento rápido 5 m/s, aceleración 50 m/s²; tamaños 85–240 mm; 4 posiciones de montaje del motor; perfil básico o reforzado",
  ],
  "High precision ±20 µm; sizes 85–240 mm; basic or reinforced profile; tandem carriage option; integrated shock absorbers; central lubrication": [
    "Hög precision ±20 µm; storlekar 85–240 mm; basprofil eller förstärkt profil; tandemvagn som tillval; inbyggda stötdämpare; centralsmörjning",
    "High precision ±20 µm; sizes 85–240 mm; basic or reinforced profile; tandem carriage option; integrated shock absorbers; central lubrication",
    "Hohe Präzision ±20 µm; Größen 85–240 mm; Basisprofil oder verstärktes Profil; Tandemschlitten als Option; integrierte Stoßdämpfer; Zentralschmierung",
    "Alta precisión ±20 µm; tamaños 85–240 mm; perfil básico o reforzado; carro tándem opcional; amortiguadores integrados; lubricación central",
  ],
  "With or without magnet; single or through-rod; pneumatic cushioning on request (aluminium); stainless steel version AISI 304/316": [
    "Med eller utan magnet; enkel eller genomgående kolvstång; pneumatisk dämpning på begäran (aluminium); rostfritt utförande AISI 304/316",
    "With or without magnet; single or through-rod; pneumatic cushioning on request (aluminium); stainless steel version AISI 304/316",
    "Mit oder ohne Magnet; einseitige oder durchgehende Kolbenstange; pneumatische Dämpfung auf Anfrage (Aluminium); Edelstahlausführung AISI 304/316",
    "Con o sin imán; vástago simple o pasante; amortiguación neumática bajo pedido (aluminio); versión de acero inoxidable AISI 304/316",
  ],
  "C 3.3 dm³/(s·bar) 1→4/2 (SY5000 type 10, 2-position rubber seal valve)": [
    "C 3,3 dm³/(s·bar) 1→4/2 (SY5000 typ 10, 2-lägesventil med gummitätning)",
    "C 3.3 dm³/(s·bar) 1→4/2 (SY5000 type 10, 2-position rubber seal valve)",
    "C 3,3 dm³/(s·bar) 1→4/2 (SY5000 Typ 10, Ventil mit 2 Schaltstellungen, weichdichtend)",
    "C 3,3 dm³/(s·bar) 1→4/2 (SY5000 tipo 10, válvula de 2 posiciones con junta elástica)",
  ],
  "0.70–0.85 dm³/(s·bar) per valve (2-position single, metal/rubber seal)": [
    "0,70–0,85 dm³/(s·bar) per ventil (2 lägen, enkelspole, metall-/gummitätning)",
    "0.70–0.85 dm³/(s·bar) per valve (2-position single, metal/rubber seal)",
    "0,70–0,85 dm³/(s·bar) je Ventil (2 Schaltstellungen, monostabil, metallisch/weich dichtend)",
    "0,70–0,85 dm³/(s·bar) por válvula (2 posiciones, monoestable, junta metálica/elástica)",
  ],
  "Manifold for 5-port plug-in valves VQ1000 (VQ1100-51 etc.)": [
    "Ventilramp för 5-ports plug-in-ventiler VQ1000 (VQ1100-51 m.fl.)", "Manifold for 5-port plug-in valves VQ1000 (VQ1100-51 etc.)",
    "Ventilinsel für 5-Wege-Plug-in-Ventile VQ1000 (VQ1100-51 usw.)", "Bloque para válvulas plug-in de 5 vías VQ1000 (VQ1100-51, etc.)",
  ],
  "Type 10 side ported, plug-in connector connecting base": [
    "Typ 10, portar på sidan, bas med plug-in-kontakt", "Type 10 side ported, plug-in connector connecting base",
    "Typ 10, seitliche Anschlüsse, Grundplatte mit Plug-in-Steckverbinder", "Tipo 10, conexiones laterales, base con conector plug-in",
  ],
  "Plug-in i ventilramp VV5Q11 (kit F/P/T/L/S/M); cylinderportar på rampen C3/C4/C6/M5": [
    "Plug-in i ventilramp VV5Q11 (kit F/P/T/L/S/M); cylinderportar på rampen C3/C4/C6/M5",
    "Plug-in on manifold VV5Q11 (kit F/P/T/L/S/M); cylinder ports on the manifold C3/C4/C6/M5",
    "Plug-in auf Ventilinsel VV5Q11 (Kit F/P/T/L/S/M); Zylinderanschlüsse an der Ventilinsel C3/C4/C6/M5",
    "Plug-in en bloque VV5Q11 (kit F/P/T/L/S/M); conexiones de cilindro en el bloque C3/C4/C6/M5",
  ],
  "Magnetkopplad kolvstångslös, dubbelverkande, slidtyp med glidlager": [
    "Magnetkopplad kolvstångslös, dubbelverkande, slidtyp med glidlager", "Magnetically coupled rodless, double-acting, slider type with slide bearing",
    "Magnetisch gekoppelt, kolbenstangenlos, doppeltwirkend, Schlittenausführung mit Gleitlager", "Sin vástago con acoplamiento magnético, doble efecto, tipo carro con cojinete de deslizamiento",
  ],
  "ZH05DS-06-06-06 är den äldre koden; katalogens nya kod är ZH05DSA-06-06-06 (sida 745)": [
    "ZH05DS-06-06-06 är den äldre koden; katalogens nya kod är ZH05DSA-06-06-06", "ZH05DS-06-06-06 is the older code; the new code in the catalogue is ZH05DSA-06-06-06",
    "ZH05DS-06-06-06 ist der ältere Code; der neue Code im Katalog lautet ZH05DSA-06-06-06", "ZH05DS-06-06-06 es el código antiguo; el código nuevo del catálogo es ZH05DSA-06-06-06",
  ],
};
