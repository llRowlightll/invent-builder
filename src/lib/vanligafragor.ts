/**
 * Vanliga frågor på startsidan, på sajtens fyra språk. Texterna är också
 * FAQPage-datan i sidans HTML, så det som står här är det sökmotorer citerar.
 * Siffror: Ø50 mm vid 6 bar = 0,6 N/mm² × 1 963 mm² = 1 178 N.
 */
export interface Fraga { q: string; a: string }

const sv: Fraga[] = [
  { q: "Vad är en pneumatisk cylinder?", a: "En pneumatisk cylinder omvandlar tryckluft till en rak rörelse. Den används i maskiner för att lyfta, skjuta, klämma eller positionera detaljer. Vanliga standarder är ISO 15552 (profilcylinder) och ISO 6432 (rundcylinder)." },
  { q: "Hur väljer man rätt pneumatisk cylinder?", a: "Börja med kraften: tryck gånger kolvarea. En cylinder med 50 mm borrning ger teoretiskt 1 178 N vid 6 bar. Räkna med marginal för friktion och acceleration. Bestäm sedan slaglängd, infästning (ISO 15552 för standardmontage, ISO 6432 för trånga utrymmen) och miljö: kapslingsklass vid damm och vatten, ATEX i explosionsfarlig zon. I maskinbyggaren skriver du in kraven och ser vilka artiklar som klarar dem." },
  { q: "Vad är skillnaden mellan pneumatisk och elektrisk aktuator?", a: "Pneumatiska cylindrar är enkla och tåliga, men stannar normalt bara i två lägen: ute och inne. Elektriska aktuatorer kan stanna var som helst längs slaget. Repeterbarheten är ungefär 0,003–0,05 mm med kulskruv och 0,05–0,3 mm med kuggrem. Välj elektriskt när du behöver flera lägen eller hög precision, eller när tryckluft saknas." },
  { q: "Vilka märken finns hos Maskinval?", a: "Åtta fabrikat: Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work och Camozzi. De ligger i samma katalog, så att du kan jämföra specifikationerna sida vid sida." },
  { q: "Vad är ISO 15552?", a: "ISO 15552 (tidigare ISO 6431) är den internationella standarden för profilcylindrar med 32–320 mm borrning. Den anger infästningsmåtten, så att cylindrar från olika tillverkare passar på samma plats. Festo DSBC, SMC CP96, Parker P1D och Camozzi Serie 63 följer standarden." },
  { q: "Vad kostar det, och hur beställer jag?", a: "Många artiklar visar pris med och utan moms. Lägg dem i korgen och beställ, eller begär offert på allt på en gång. Frakten är 680 kr exklusive moms per order inom Sverige. Artiklar utan pris får du offert på inom 1–2 arbetsdagar." },
  { q: "Hur snabbt levereras komponenter?", a: "Artiklar med dagspris visar leveranstiden i katalogen. För övriga beror den på fabrikat och utförande, och står i offerten som du får inom 1–2 arbetsdagar." },
];

const en: Fraga[] = [
  { q: "What is a pneumatic cylinder?", a: "A pneumatic cylinder converts compressed air into straight-line motion. Machines use it to lift, push, clamp or position parts. Common standards are ISO 15552 (profile cylinder) and ISO 6432 (round cylinder)." },
  { q: "How do I choose the right pneumatic cylinder?", a: "Start with the force: pressure times piston area. A cylinder with a 50 mm bore gives a theoretical 1,178 N at 6 bar. Allow a margin for friction and acceleration. Then decide the stroke, the mounting (ISO 15552 for standard mounts, ISO 6432 for tight spaces) and the environment: protection class for dust and water, ATEX in explosive zones. In the machine builder you enter the requirements and see which items meet them." },
  { q: "What is the difference between a pneumatic and an electric actuator?", a: "Pneumatic cylinders are simple and robust, but normally stop in only two positions: extended and retracted. Electric actuators can stop anywhere along the stroke. Repeatability is roughly 0.003–0.05 mm with a ball screw and 0.05–0.3 mm with a toothed belt. Choose electric when you need several positions or high precision, or when there is no compressed air." },
  { q: "Which brands does Maskinval carry?", a: "Eight brands: Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work and Camozzi. They share one catalogue, so you can compare specifications side by side." },
  { q: "What is ISO 15552?", a: "ISO 15552 (formerly ISO 6431) is the international standard for profile cylinders with bores of 32–320 mm. It defines the mounting dimensions, so cylinders from different manufacturers fit in the same place. Festo DSBC, SMC CP96, Parker P1D and Camozzi Series 63 follow the standard." },
  { q: "What does it cost, and how do I order?", a: "Many items show a price with and without VAT. Put them in the cart and place an order, or request a quote for everything at once. Freight is SEK 680 excluding VAT per order within Sweden; for other countries it is stated in the quote. Items without a price are quoted within 1–2 working days." },
  { q: "How quickly are components delivered?", a: "Items with today's price show the delivery time in the catalogue. For the rest it depends on brand and version, and is stated in the quote you receive within 1–2 working days." },
];

const de: Fraga[] = [
  { q: "Was ist ein Pneumatikzylinder?", a: "Ein Pneumatikzylinder wandelt Druckluft in eine geradlinige Bewegung um. Maschinen heben, schieben, klemmen oder positionieren damit Teile. Gängige Normen sind ISO 15552 (Profilzylinder) und ISO 6432 (Rundzylinder)." },
  { q: "Wie wähle ich den richtigen Pneumatikzylinder?", a: "Beginnen Sie mit der Kraft: Druck mal Kolbenfläche. Ein Zylinder mit 50 mm Kolbendurchmesser liefert bei 6 bar theoretisch 1.178 N. Planen Sie Reserve für Reibung und Beschleunigung ein. Legen Sie dann Hub, Befestigung (ISO 15552 für Standardmontage, ISO 6432 für enge Bauräume) und Umgebung fest: Schutzart bei Staub und Wasser, ATEX in explosionsgefährdeten Zonen. Im Maschinenbaukasten geben Sie die Anforderungen ein und sehen, welche Artikel sie erfüllen." },
  { q: "Was ist der Unterschied zwischen pneumatischen und elektrischen Aktuatoren?", a: "Pneumatikzylinder sind einfach und robust, halten aber normalerweise nur in zwei Stellungen: ausgefahren und eingefahren. Elektrische Aktuatoren können an jeder Stelle des Hubs anhalten. Die Wiederholgenauigkeit liegt bei etwa 0,003–0,05 mm mit Kugelgewindetrieb und 0,05–0,3 mm mit Zahnriemen. Wählen Sie elektrisch, wenn Sie mehrere Positionen oder hohe Präzision brauchen oder keine Druckluft vorhanden ist." },
  { q: "Welche Marken führt Maskinval?", a: "Acht Marken: Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work und Camozzi. Sie stehen in einem gemeinsamen Katalog, sodass Sie die Daten direkt vergleichen können." },
  { q: "Was ist ISO 15552?", a: "ISO 15552 (früher ISO 6431) ist die internationale Norm für Profilzylinder mit 32–320 mm Kolbendurchmesser. Sie legt die Befestigungsmaße fest, sodass Zylinder verschiedener Hersteller an dieselbe Stelle passen. Festo DSBC, SMC CP96, Parker P1D und Camozzi Serie 63 folgen der Norm." },
  { q: "Was kostet es, und wie bestelle ich?", a: "Viele Artikel zeigen einen Preis mit und ohne MwSt. in schwedischen Kronen. Legen Sie alles in den Warenkorb und fragen Sie ein Angebot an; darin nennen wir auch die Fracht in Ihr Land. Artikel ohne Preis bieten wir innerhalb von 1–2 Arbeitstagen an." },
  { q: "Wie schnell werden Komponenten geliefert?", a: "Artikel mit Tagespreis zeigen die Lieferzeit im Katalog. Bei den übrigen hängt sie von Marke und Ausführung ab und steht im Angebot, das Sie innerhalb von 1–2 Arbeitstagen erhalten." },
];

const es: Fraga[] = [
  { q: "¿Qué es un cilindro neumático?", a: "Un cilindro neumático convierte el aire comprimido en un movimiento lineal. Las máquinas lo usan para elevar, empujar, sujetar o posicionar piezas. Las normas habituales son ISO 15552 (cilindro perfilado) e ISO 6432 (cilindro redondo)." },
  { q: "¿Cómo elijo el cilindro neumático adecuado?", a: "Empiece por la fuerza: presión por superficie del émbolo. Un cilindro de 50 mm de diámetro da en teoría 1.178 N a 6 bar. Deje margen para el rozamiento y la aceleración. Después defina la carrera, la fijación (ISO 15552 para montaje estándar, ISO 6432 para espacios reducidos) y el entorno: grado de protección frente a polvo y agua, ATEX en zonas explosivas. En el constructor de máquinas introduce los requisitos y ve qué artículos los cumplen." },
  { q: "¿Qué diferencia hay entre un actuador neumático y uno eléctrico?", a: "Los cilindros neumáticos son sencillos y robustos, pero normalmente solo paran en dos posiciones: extendido y retraído. Los actuadores eléctricos pueden parar en cualquier punto de la carrera. La repetibilidad es de unos 0,003–0,05 mm con husillo de bolas y de 0,05–0,3 mm con correa dentada. Elija eléctrico si necesita varias posiciones o alta precisión, o si no hay aire comprimido." },
  { q: "¿Qué marcas ofrece Maskinval?", a: "Ocho marcas: Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work y Camozzi. Están en un mismo catálogo, para que pueda comparar las especificaciones en paralelo." },
  { q: "¿Qué es ISO 15552?", a: "ISO 15552 (antes ISO 6431) es la norma internacional para cilindros perfilados de 32–320 mm de diámetro. Define las medidas de fijación, de modo que cilindros de distintos fabricantes encajan en el mismo lugar. Festo DSBC, SMC CP96, Parker P1D y Camozzi Serie 63 siguen la norma." },
  { q: "¿Cuánto cuesta y cómo hago un pedido?", a: "Muchos artículos muestran el precio con y sin IVA en coronas suecas. Añádalos al carrito y solicite una oferta; en ella indicamos también el transporte a su país. Los artículos sin precio se ofertan en 1–2 días laborables." },
  { q: "¿Con qué rapidez se entregan los componentes?", a: "Los artículos con precio del día muestran el plazo de entrega en el catálogo. En los demás depende de la marca y la versión, y se indica en la oferta que recibirá en 1–2 días laborables." },
];

const ALLA: Record<string, Fraga[]> = { sv, en, de, es };
export const vanligaFragor = (locale: string): Fraga[] => ALLA[locale] ?? en;
