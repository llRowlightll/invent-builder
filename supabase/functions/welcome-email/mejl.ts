/**
 * Välkomstmejlet på fyra språk. Utan IO. Provas i groq-advisor/kundmejl.test.ts.
 *
 * Inget antal artiklar i texten (det stod "drygt 800" långt efter att katalogen
 * passerat 1 100) och inget personnamn: Maskinval är avsändaren.
 */
import { escapeHtml } from "../_shared/html.ts";
import { knapp, mejlram, SITE } from "../_shared/mejlram.ts";
import { halsning, type Sprak } from "../_shared/sprak.ts";

interface Texter {
  amne: string; rubrik: string; bekrafta: string; intro: string; vad: string;
  /** Emoji, rubrik, text. */
  delar: [string, string, string][];
  katalog: string; chatt: string; manniska: string; manniskaText: string; fraga: string; darfor: string;
}

const FABRIKAT = "Festo, SMC, AVENTICS, Parker, Camozzi, Metal Work, Norgren, Bosch Rexroth";

const TEXTER: Record<Sprak, Texter> = {
  sv: {
    amne: "Välkommen till Maskinval! 🎉", rubrik: "Välkommen till Maskinval! 👋",
    bekrafta: "Har du inte bekräftat din e-postadress än? Klicka först på länken i bekräftelsemejlet.",
    intro: `Maskinval samlar komponenter för industriell automation från åtta fabrikat (${FABRIKAT}). Du hittar rätt komponent, räknar fram rätt cylinderstorlek och bygger en stycklista på minuter i stället för timmar.`,
    vad: "Det här kan du göra",
    delar: [
      ["🔍", "AI-sökning", "Beskriv vad du behöver med egna ord. AI:n letar i katalogen och förklarar varför."],
      ["⚙️", "Dimensionering", "Ange last och tryck. Cylinderräknaren visar minsta borrning och vilka cylindrar som räcker."],
      ["📊", "Jämför produkter", "Ställ komponenter mot varandra när du väljer mellan fabrikat."],
      ["📋", "Stycklista och offert", "Bygg din inköpslista och skicka offertförfrågan direkt."],
    ],
    katalog: "Utforska katalogen", chatt: "✦ Testa AI-ingenjören", manniska: "👷 En människa svarar",
    manniskaText: "Bakom AI:n finns en människa som läser varje fråga om produktval, dimensionering och priser. Du får ett personligt svar inom 1–2 arbetsdagar.",
    fraga: "Skicka en fråga till oss", darfor: "Du får det här mejlet för att du registrerade ett konto på Maskinval.",
  },
  en: {
    amne: "Welcome to Maskinval! 🎉", rubrik: "Welcome to Maskinval! 👋",
    bekrafta: "Haven't confirmed your email address yet? Click the link in the confirmation email first.",
    intro: `Maskinval brings together industrial automation components from eight brands (${FABRIKAT}). Find the right component, size the right cylinder and build a bill of materials in minutes instead of hours.`,
    vad: "What you can do",
    delar: [
      ["🔍", "AI search", "Describe what you need in your own words. The AI searches the catalogue and explains why."],
      ["⚙️", "Sizing", "Enter load and pressure. The cylinder calculator shows the smallest bore and which cylinders are sufficient."],
      ["📊", "Compare products", "Put components side by side when you choose between brands."],
      ["📋", "Bill of materials and quote", "Build your shopping list and send a quote request straight away."],
    ],
    katalog: "Explore the catalogue", chatt: "✦ Try the AI engineer", manniska: "👷 A human answers",
    manniskaText: "Behind the AI there is a person who reads every question about product selection, sizing and prices. You get a personal reply within 1–2 working days.",
    fraga: "Send us a question", darfor: "You are receiving this email because you registered an account at Maskinval.",
  },
  de: {
    amne: "Willkommen bei Maskinval! 🎉", rubrik: "Willkommen bei Maskinval! 👋",
    bekrafta: "Haben Sie Ihre E-Mail-Adresse noch nicht bestätigt? Klicken Sie zuerst auf den Link in der Bestätigungsmail.",
    intro: `Maskinval vereint Komponenten der industriellen Automation von acht Herstellern (${FABRIKAT}). Sie finden die richtige Komponente, berechnen die passende Zylindergröße und erstellen eine Stückliste in Minuten statt Stunden.`,
    vad: "Das können Sie tun",
    delar: [
      ["🔍", "KI-Suche", "Beschreiben Sie in eigenen Worten, was Sie brauchen. Die KI durchsucht den Katalog und erklärt ihre Auswahl."],
      ["⚙️", "Auslegung", "Geben Sie Last und Druck ein. Der Zylinderrechner zeigt den kleinsten Kolbendurchmesser und welche Zylinder ausreichen."],
      ["📊", "Produkte vergleichen", "Stellen Sie Komponenten nebeneinander, wenn Sie zwischen Herstellern wählen."],
      ["📋", "Stückliste und Angebot", "Erstellen Sie Ihre Einkaufsliste und senden Sie direkt eine Angebotsanfrage."],
    ],
    katalog: "Katalog entdecken", chatt: "✦ KI-Ingenieur ausprobieren", manniska: "👷 Ein Mensch antwortet",
    manniskaText: "Hinter der KI steht ein Mensch, der jede Frage zu Produktauswahl, Auslegung und Preisen liest. Sie erhalten innerhalb von 1–2 Arbeitstagen eine persönliche Antwort.",
    fraga: "Frage senden", darfor: "Sie erhalten diese E-Mail, weil Sie ein Konto bei Maskinval registriert haben.",
  },
  es: {
    amne: "¡Le damos la bienvenida a Maskinval! 🎉", rubrik: "¡Le damos la bienvenida a Maskinval! 👋",
    bekrafta: "¿Aún no ha confirmado su dirección de correo? Haga clic primero en el enlace del correo de confirmación.",
    intro: `Maskinval reúne componentes de automatización industrial de ocho marcas (${FABRIKAT}). Encuentre el componente adecuado, calcule el tamaño del cilindro y prepare una lista de materiales en minutos en lugar de horas.`,
    vad: "Lo que puede hacer",
    delar: [
      ["🔍", "Búsqueda con IA", "Describa lo que necesita con sus propias palabras. La IA busca en el catálogo y explica por qué."],
      ["⚙️", "Dimensionado", "Introduzca la carga y la presión. La calculadora muestra el diámetro mínimo y qué cilindros son suficientes."],
      ["📊", "Comparar productos", "Compare componentes cuando elija entre marcas."],
      ["📋", "Lista de materiales y oferta", "Prepare su lista de compra y envíe directamente la solicitud de oferta."],
    ],
    katalog: "Explorar el catálogo", chatt: "✦ Probar el ingeniero de IA", manniska: "👷 Responde una persona",
    manniskaText: "Detrás de la IA hay una persona que lee cada pregunta sobre selección, dimensionado y precios. Recibirá una respuesta personal en 1–2 días laborables.",
    fraga: "Enviar una pregunta", darfor: "Recibe este correo porque ha registrado una cuenta en Maskinval.",
  },
};

export function valkomstmejl(namn: string, sprak: Sprak): { amne: string; html: string } {
  const t = TEXTER[sprak];
  const url = (sida: string) => `${SITE}/${sprak}/${sida}`;
  return {
    amne: t.amne,
    html: mejlram(`${namn.trim() ? `<p style="margin:0 0 6px;color:#64748b;">${escapeHtml(halsning(namn, sprak))}</p>` : ""}
      <h1 style="margin:0 0 10px;font-size:24px;">${t.rubrik}</h1>
      <p style="margin:0 0 16px;font-size:13px;color:#64748b;">${t.bekrafta}</p>
      <p style="margin:0 0 24px;">${t.intro}</p>
      <h2 style="margin:0 0 12px;font-size:16px;">${t.vad}</h2>
      <table cellpadding="0" cellspacing="0" width="100%" style="margin-bottom:16px;">${t.delar.map(([emoji, rubrik, text]) => `<tr>
        <td style="width:44px;padding:0 12px 14px 0;vertical-align:top;"><div style="width:40px;height:40px;background:#eff6ff;border-radius:10px;text-align:center;line-height:40px;font-size:18px;">${emoji}</div></td>
        <td style="padding-bottom:14px;vertical-align:top;font-size:14px;"><strong>${rubrik}</strong><br><span style="font-size:13px;color:#64748b;">${text}</span></td></tr>`).join("")}</table>
      <p style="margin:0 0 4px;">${knapp(url("products"), t.katalog)}</p>
      <p style="margin:0 0 20px;"><a href="${url("chat")}" style="color:#1d3a6e;font-size:14px;font-weight:600;text-decoration:none;">${t.chatt}</a></p>
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;padding:18px 20px;">
        <p style="margin:0 0 6px;font-weight:700;color:#065f46;">${t.manniska}</p>
        <p style="margin:0 0 12px;font-size:14px;">${t.manniskaText}</p>
        ${knapp(url("talk"), t.fraga, "#065f46")}
      </div>
      <p style="margin:18px 0 0;font-size:12px;color:#64748b;">${t.darfor}</p>`, sprak),
  };
}
