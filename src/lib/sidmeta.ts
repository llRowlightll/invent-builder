import { SITE, hreflangLinks } from "./site.ts";

/**
 * Titel, beskrivning och delningstext för sidor utan eget innehåll i databasen.
 *
 * Fram till 2026-12-22 skrev varje sida sin egen `head`, och elva av dem hade
 * svensk titel på alla språk eller ärvde rotens engelska beskrivning. Här står
 * alla fyra språken bredvid varandra, och typen kräver att alla fyra finns.
 */
type Sprak = "sv" | "en" | "de" | "es";
type Text = Record<Sprak, readonly [titel: string, beskrivning: string]>;

const SIDOR = {
  chat: {
    sv: ["AI-ingenjören: beskriv behovet, få en komponent", "Beskriv vad komponenten ska göra med egna ord. AI-ingenjören räknar på kraft och slag och föreslår artiklar ur katalogen."],
    en: ["AI engineer: describe the need, get a component", "Describe what the component must do in your own words. The AI engineer calculates force and stroke and suggests items from the catalogue."],
    de: ["KI-Ingenieur: Bedarf beschreiben, Komponente erhalten", "Beschreiben Sie mit eigenen Worten, was die Komponente leisten soll. Der KI-Ingenieur berechnet Kraft und Hub und schlägt Artikel aus dem Katalog vor."],
    es: ["Ingeniero de IA: describa la necesidad y obtenga un componente", "Describa con sus palabras qué debe hacer el componente. El ingeniero de IA calcula fuerza y carrera y propone artículos del catálogo."],
  },
  advisor: {
    sv: ["Kontakt och produktrådgivning", "Fråga en ingenjör om val av cylinder, ventil eller gripdon, eller låt AI föreslå komponenter utifrån din applikation. Svar inom 1–2 arbetsdagar."],
    en: ["Contact and product advice", "Ask an engineer about choosing a cylinder, valve or gripper, or let AI suggest components for your application. Reply within 1–2 working days."],
    de: ["Kontakt und Produktberatung", "Fragen Sie einen Ingenieur zu Zylinder, Ventil oder Greifer, oder lassen Sie sich von der KI Komponenten für Ihre Anwendung vorschlagen. Antwort in 1–2 Arbeitstagen."],
    es: ["Contacto y asesoramiento", "Pregunte a un ingeniero cómo elegir un cilindro, una válvula o una pinza, o deje que la IA proponga componentes para su aplicación. Respuesta en 1–2 días laborables."],
  },
  compare: {
    sv: ["Jämför komponenter sida vid sida", "Jämför upp till fyra cylindrar, ventiler eller andra komponenter. Skillnader i mått, tryck, slag och kapslingsklass markeras."],
    en: ["Compare components side by side", "Compare up to four cylinders, valves or other components. Differences in dimensions, pressure, stroke and protection class are highlighted."],
    de: ["Komponenten direkt vergleichen", "Vergleichen Sie bis zu vier Zylinder, Ventile oder andere Komponenten. Unterschiede bei Maßen, Druck, Hub und Schutzart werden hervorgehoben."],
    es: ["Compare componentes en paralelo", "Compare hasta cuatro cilindros, válvulas u otros componentes. Se resaltan las diferencias de medidas, presión, carrera y grado de protección."],
  },
  "machine-builder": {
    sv: ["Bygg maskin: från beskrivning till stycklista", "Beskriv maskinen eller rörelsen. Du får en stycklista med cylinder, ventil, givare och slang, där varje rad prövas mot dina krav."],
    en: ["Build a machine: from description to bill of materials", "Describe the machine or the motion. You get a bill of materials with cylinder, valve, sensors and tubing, each line checked against your requirements."],
    de: ["Maschine bauen: von der Beschreibung zur Stückliste", "Beschreiben Sie die Maschine oder die Bewegung. Sie erhalten eine Stückliste mit Zylinder, Ventil, Sensoren und Schlauch, jede Position gegen Ihre Anforderungen geprüft."],
    es: ["Construir máquina: de la descripción a la lista de materiales", "Describa la máquina o el movimiento. Obtendrá una lista de materiales con cilindro, válvula, sensores y tubo, con cada línea comprobada frente a sus requisitos."],
  },
  plc: {
    sv: ["Styrning och PLC: programmeringsunderlag", "Signallista, sekvens, larm och testprotokoll för maskinens styrning, byggt på komponenterna du valt. Ett utkast att granska."],
    en: ["Control and PLC: programming documentation", "Signal list, sequence, alarms and test protocol for the machine's control, built on the components you chose. A draft to review."],
    de: ["Steuerung und SPS: Programmierunterlagen", "Signalliste, Ablauf, Alarme und Prüfprotokoll für die Maschinensteuerung, auf Basis der gewählten Komponenten. Ein Entwurf zur Prüfung."],
    es: ["Control y PLC: documentación de programación", "Lista de señales, secuencia, alarmas y protocolo de pruebas para el control de la máquina, a partir de los componentes elegidos. Un borrador para revisar."],
  },
  guider: {
    sv: ["Guider om pneumatik och automation", "Dimensionera cylinder för lodrät eller vågrät last, välj ventil och gripdon, räkna på luftförbrukning och välj mellan el och tryckluft."],
    en: ["Guides to pneumatics and automation", "Size a cylinder for vertical or horizontal loads, choose a valve and gripper, calculate air consumption and choose between electric and pneumatic."],
    de: ["Ratgeber zu Pneumatik und Automation", "Zylinder für senkrechte oder waagerechte Lasten auslegen, Ventil und Greifer wählen, Luftverbrauch berechnen und zwischen elektrisch und pneumatisch entscheiden."],
    es: ["Guías de neumática y automatización", "Dimensione un cilindro para cargas verticales u horizontales, elija válvula y pinza, calcule el consumo de aire y decida entre eléctrico y neumático."],
  },
  terms: {
    sv: ["Allmänna villkor", "Priser, frakt, leverans, betalning, returer och ansvar när du köper industrikomponenter av Maskinval."],
    en: ["Terms and conditions", "Prices, freight, delivery, payment, returns and liability when you buy industrial components from Maskinval."],
    de: ["Allgemeine Geschäftsbedingungen", "Preise, Fracht, Lieferung, Zahlung, Rückgabe und Haftung beim Kauf von Industriekomponenten bei Maskinval."],
    es: ["Condiciones generales", "Precios, transporte, entrega, pago, devoluciones y responsabilidad al comprar componentes industriales en Maskinval."],
  },
  kontakt: {
    sv: ["Kontakt och företagsuppgifter", "Mejla info@maskinval.se. Vi svarar inom 1–2 arbetsdagar."],
    en: ["Contact and company details", "Email info@maskinval.se. We reply within 1–2 working days."],
    de: ["Kontakt und Firmenangaben", "Schreiben Sie an info@maskinval.se. Wir antworten innerhalb von 1–2 Arbeitstagen."],
    es: ["Contacto y datos de la empresa", "Escriba a info@maskinval.se. Respondemos en 1–2 días laborables."],
  },
  talk: {
    sv: ["Prata med en ingenjör", "Ställ din fråga om komponentval, så svarar en ingenjör inom 1–2 arbetsdagar."],
    en: ["Talk to an engineer", "Ask your question about component selection and an engineer will reply within 1–2 working days."],
    de: ["Mit einem Ingenieur sprechen", "Stellen Sie Ihre Frage zur Komponentenauswahl. Ein Ingenieur antwortet innerhalb von 1–2 Arbeitstagen."],
    es: ["Hable con un ingeniero", "Plantee su pregunta sobre la elección de componentes y un ingeniero le responderá en 1–2 días laborables."],
  },
  "shopping-list": {
    sv: ["Din korg", "Artiklarna du valt, med pris, frakt och moms. Beställ eller begär offert."],
    en: ["Your cart", "The items you chose, with price, freight and VAT. Place an order or request a quote."],
    de: ["Ihr Warenkorb", "Ihre ausgewählten Artikel mit Preis, Fracht und MwSt. Bestellen oder Angebot anfragen."],
    es: ["Su carrito", "Los artículos elegidos, con precio, transporte e IVA. Haga el pedido o solicite una oferta."],
  },
  login: {
    sv: ["Logga in", "Logga in för att se dina offerter, ordrar och projekt."],
    en: ["Sign in", "Sign in to see your quotes, orders and projects."],
    de: ["Anmelden", "Melden Sie sich an, um Ihre Angebote, Aufträge und Projekte zu sehen."],
    es: ["Iniciar sesión", "Inicie sesión para ver sus ofertas, pedidos y proyectos."],
  },
  signup: {
    sv: ["Skapa konto", "Skapa ett konto för att spara projekt och följa offerter och ordrar."],
    en: ["Create an account", "Create an account to save projects and follow quotes and orders."],
    de: ["Konto erstellen", "Erstellen Sie ein Konto, um Projekte zu speichern und Angebote und Aufträge zu verfolgen."],
    es: ["Crear cuenta", "Cree una cuenta para guardar proyectos y seguir ofertas y pedidos."],
  },
  projects: {
    sv: ["Mina projekt", "Sparade maskiner och stycklistor."],
    en: ["My projects", "Saved machines and bills of materials."],
    de: ["Meine Projekte", "Gespeicherte Maschinen und Stücklisten."],
    es: ["Mis proyectos", "Máquinas y listas de materiales guardadas."],
  },
  orders: {
    sv: ["Mina ordrar", "Dina offertförfrågningar och ordrar."],
    en: ["My orders", "Your quote requests and orders."],
    de: ["Meine Aufträge", "Ihre Angebotsanfragen und Aufträge."],
    es: ["Mis pedidos", "Sus solicitudes de oferta y pedidos."],
  },
  order: {
    sv: ["Följ din order", "Se var din order är."],
    en: ["Track your order", "See where your order is."],
    de: ["Auftrag verfolgen", "Sehen Sie, wo Ihr Auftrag ist."],
    es: ["Siga su pedido", "Vea dónde está su pedido."],
  },
  claims: {
    sv: ["Reklamationer", "Anmäl fel på en levererad vara och följ ärendet."],
    en: ["Claims", "Report a fault on delivered goods and follow the case."],
    de: ["Reklamationen", "Melden Sie einen Mangel an gelieferter Ware und verfolgen Sie den Vorgang."],
    es: ["Reclamaciones", "Notifique un defecto en la mercancía entregada y siga el caso."],
  },
  offert: {
    sv: ["Din offert", "Se offerten, godkänn den och ange leveransadress."],
    en: ["Your quote", "View the quote, accept it and enter the delivery address."],
    de: ["Ihr Angebot", "Angebot ansehen, annehmen und Lieferadresse angeben."],
    es: ["Su oferta", "Consulte la oferta, acéptela e indique la dirección de entrega."],
  },
  oc: {
    sv: ["Orderbekräftelse", "Din orderbekräftelse med artiklar, priser och frakt."],
    en: ["Order confirmation", "Your order confirmation with items, prices and freight."],
    de: ["Auftragsbestätigung", "Ihre Auftragsbestätigung mit Artikeln, Preisen und Fracht."],
    es: ["Confirmación de pedido", "Su confirmación de pedido con artículos, precios y transporte."],
  },
  profile: {
    sv: ["Företagsprofil", "Företagsnamn, organisationsnummer och adresser för offerter och leveranser."],
    en: ["Company profile", "Company name, registration number and addresses for quotes and deliveries."],
    de: ["Firmenprofil", "Firmenname, Registernummer und Adressen für Angebote und Lieferungen."],
    es: ["Perfil de empresa", "Nombre de la empresa, número de registro y direcciones para ofertas y entregas."],
  },
  app: {
    sv: ["Översikt", "Dina verktyg, projekt och ordrar på ett ställe."],
    en: ["Overview", "Your tools, projects and orders in one place."],
    de: ["Übersicht", "Ihre Werkzeuge, Projekte und Aufträge an einem Ort."],
    es: ["Resumen", "Sus herramientas, proyectos y pedidos en un solo lugar."],
  },
  saknas: {
    sv: ["Sidan finns inte", "Länken kan vara gammal, eller så har sidan flyttats."],
    en: ["Page not found", "The link may be old, or the page has moved."],
    de: ["Seite nicht gefunden", "Der Link ist vielleicht veraltet, oder die Seite wurde verschoben."],
    es: ["Página no encontrada", "Puede que el enlace sea antiguo o que la página se haya movido."],
  },
} satisfies Record<string, Text>;

export type Sidnamn = keyof typeof SIDOR;
export const SIDNAMN = Object.keys(SIDOR) as Sidnamn[];

/** Sidor som sökmotorer ska visa. Övriga är verktyg, konton eller kombinationer. */
const INDEXERAS: readonly Sidnamn[] = ["chat", "advisor", "machine-builder", "guider", "terms"];

export function sidtext(sida: Sidnamn, locale: string): readonly [string, string] {
  const t: Text = SIDOR[sida];
  return t[locale as Sprak] ?? t.en;
}

/** Titel och delningstext för delade länkar; utan dem ärvs rotens engelska. */
export function delningsmeta(titel: string, beskrivning: string, adress?: string) {
  return [
    { title: titel },
    { name: "description", content: beskrivning },
    { property: "og:title", content: titel },
    { property: "og:description", content: beskrivning },
    ...(adress ? [{ property: "og:url", content: adress }] : []),
  ];
}

export function sidMeta(sida: Sidnamn, locale: string) {
  const [titel, beskrivning] = sidtext(sida, locale);
  const adress = `${SITE}/${locale}/${sida}`;
  const synlig = INDEXERAS.includes(sida);
  return {
    meta: [
      ...delningsmeta(`${titel} — Maskinval`, beskrivning, synlig ? adress : undefined),
      ...(synlig ? [] : [{ name: "robots", content: "noindex, follow" }]),
    ],
    links: synlig ? [{ rel: "canonical", href: adress }, ...hreflangLinks(sida)] : [],
  };
}
