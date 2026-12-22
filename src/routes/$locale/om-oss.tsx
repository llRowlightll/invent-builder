import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchCompanySettings, type CompanySettings } from "@/lib/company-settings";
import { SITE, hreflangLinks } from "@/lib/site";
import type { Locale } from "@/lib/i18n";

/**
 * Om oss. Bara det som stämmer i dag: vad sajten gör, hur den arbetar och de
 * bolagsuppgifter som faktiskt är ifyllda i Admin → Inställningar. Namn och
 * bild på personerna bakom läggs till när de finns -- hellre ingen sektion än
 * en påhittad.
 */
type Text = {
  titel: string; ingress: string; gorTitel: string; gor: string[];
  arbetarTitel: string; arbetar: string[]; vemTitel: string; vem: string; kontaktTitel: string; kontaktLank: string; meta: string;
};

const TEXT: Record<string, Text> = {
  sv: {
    titel: "Om Maskinval",
    ingress: "Maskinval hjälper maskinbyggare, konstruktörer och underhållsingenjörer att hitta rätt pneumatik- och automationskomponenter – från åtta fabrikat i en sökning.",
    gorTitel: "Det här kan du göra",
    gor: [
      "Söka bland artiklar från Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work och Camozzi – och jämföra dem sida vid sida.",
      "Ersätta en komponent: skriv artikelnumret eller fota typskylten, och få samma artikel eller en motsvarighet med samma ISO-standard från ett annat fabrikat.",
      "Beskriva vad maskinen ska göra: maskinbyggaren ställer följdfrågor, prövar komponenterna mot kraven och ger en stycklista med artikelnummer.",
      "Konfigurera själv: välj borrning, slag och tillval och få en komplett beställningskod.",
    ],
    arbetarTitel: "Så arbetar vi",
    arbetar: [
      "Uppgifterna kommer från tillverkarnas kataloger och datablad. När ett värde har en källa står den på produktsidan, och när underlaget inte räcker säger vi det i stället för att gissa.",
      "AI:n föreslår, en människa bekräftar. Offertförfrågningar besvaras inom 1–2 arbetsdagar. Artiklar med dagspris beställer du direkt, till priset som visas.",
      "Fabrikaten jämförs på samma villkor, med skillnaderna utskrivna.",
    ],
    vemTitel: "Människa och AI",
    vem: "Maskinval är en människa och en kraftfull AI som arbetar tillsammans. AI-motorn har läst tillverkarnas kataloger och datablad för åtta fabrikat, tolkar vad maskinen ska göra, räknar på kraft, slag och tryck och prövar komponenterna mot kraven – på sekunder. Grundaren, som arbetat med industriell automation i tre år på ett bolag med automation som specialitet, granskar förslaget och svarar själv. Ingen kundtjänst emellan, och ingen offert eller beställning går vidare utan en människa.",
    kontaktTitel: "Kontakt",
    kontaktLank: "Skicka en fråga",
    meta: "Maskinval hjälper maskinbyggare och underhållsingenjörer att hitta rätt pneumatik- och automationskomponenter från åtta fabrikat.",
  },
  en: {
    titel: "About Maskinval",
    ingress: "Maskinval helps machine builders, designers and maintenance engineers find the right pneumatic and automation components – from eight brands in one search.",
    gorTitel: "What you can do here",
    gor: [
      "Search parts from Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work and Camozzi – and compare them side by side.",
      "Replace a component: type the part number or photograph the nameplate, and get the same part or an equivalent with the same ISO standard from another brand.",
      "Describe what the machine needs to do: the machine builder asks follow-up questions, checks the components against the requirements and returns a bill of materials with part numbers.",
      "Configure it yourself: choose bore, stroke and options and get a complete order code.",
    ],
    arbetarTitel: "How we work",
    arbetar: [
      "The data comes from the manufacturers' catalogues and datasheets. When a value has a source, it is shown on the product page, and when the data is not enough we say so instead of guessing.",
      "The AI suggests, a person confirms. Quote requests are answered within 1–2 working days. Parts with today's price can be ordered directly at the price shown.",
      "The brands are compared on equal terms, with the differences spelled out.",
    ],
    vemTitel: "A person and an AI",
    vem: "Maskinval is a person and a powerful AI working together. The AI engine has read the manufacturers' catalogues and datasheets for eight brands, interprets what the machine has to do, calculates force, stroke and pressure and checks the components against the requirements – in seconds. The founder, who has worked with industrial automation for three years at a company that specialises in automation, reviews the proposal and replies personally. No call centre in between, and no quote or order goes out without a person.",
    kontaktTitel: "Contact",
    kontaktLank: "Send a question",
    meta: "Maskinval helps machine builders and maintenance engineers find the right pneumatic and automation components from eight brands.",
  },
  de: {
    titel: "Über Maskinval",
    ingress: "Maskinval hilft Maschinenbauern, Konstrukteuren und Instandhaltern, die richtigen Pneumatik- und Automatisierungskomponenten zu finden: acht Marken in einer Suche.",
    gorTitel: "Das können Sie hier tun",
    gor: [
      "Artikel von Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work und Camozzi suchen und nebeneinander vergleichen.",
      "Eine Komponente ersetzen: Artikelnummer eingeben oder Typenschild fotografieren und denselben Artikel oder ein Gegenstück nach derselben ISO-Norm von einer anderen Marke erhalten.",
      "Beschreiben, was die Maschine tun soll: Der Maschinenbaukasten stellt Rückfragen, prüft die Komponenten gegen die Anforderungen und erstellt eine Stückliste mit Artikelnummern.",
      "Selbst konfigurieren: Kolbendurchmesser, Hub und Optionen wählen und einen vollständigen Bestellcode erhalten.",
    ],
    arbetarTitel: "So arbeiten wir",
    arbetar: [
      "Die Daten stammen aus den Katalogen und Datenblättern der Hersteller. Hat ein Wert eine Quelle, steht sie auf der Produktseite. Reichen die Unterlagen nicht aus, sagen wir das, statt zu raten.",
      "Die KI schlägt vor, ein Mensch bestätigt. Angebotsanfragen beantworten wir innerhalb von 1–2 Arbeitstagen. Artikel mit Tagespreis bestellen Sie direkt zum angezeigten Preis.",
      "Die Marken werden nach denselben Maßstäben verglichen, mit ausgeschriebenen Unterschieden.",
    ],
    vemTitel: "Mensch und KI",
    vem: "Maskinval ist ein Mensch und eine leistungsfähige KI, die zusammenarbeiten. Die KI hat die Kataloge und Datenblätter von acht Marken gelesen, wertet aus, was die Maschine tun soll, berechnet Kraft, Hub und Druck und prüft die Komponenten gegen die Anforderungen, in Sekunden. Dahinter stehen drei Jahre Erfahrung mit industrieller Automatisierung in einem spezialisierten Unternehmen: Der Vorschlag wird von einem Menschen geprüft und persönlich beantwortet. Kein Callcenter dazwischen, und kein Angebot und keine Bestellung geht ohne einen Menschen hinaus.",
    kontaktTitel: "Kontakt",
    kontaktLank: "Frage senden",
    meta: "Maskinval hilft Maschinenbauern und Instandhaltern, die richtigen Pneumatik- und Automatisierungskomponenten von acht Marken zu finden.",
  },
  es: {
    titel: "Sobre Maskinval",
    ingress: "Maskinval ayuda a fabricantes de máquinas, diseñadores e ingenieros de mantenimiento a encontrar los componentes neumáticos y de automatización adecuados: ocho marcas en una sola búsqueda.",
    gorTitel: "Lo que puede hacer aquí",
    gor: [
      "Buscar artículos de Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work y Camozzi, y compararlos lado a lado.",
      "Sustituir un componente: escriba la referencia o fotografíe la placa y obtenga el mismo artículo o un equivalente con la misma norma ISO de otra marca.",
      "Describir lo que debe hacer la máquina: el constructor de máquinas hace preguntas, comprueba los componentes frente a los requisitos y entrega una lista de materiales con referencias.",
      "Configurar usted mismo: elija diámetro, carrera y opciones, y obtenga un código de pedido completo.",
    ],
    arbetarTitel: "Cómo trabajamos",
    arbetar: [
      "Los datos proceden de los catálogos y fichas técnicas de los fabricantes. Cuando un valor tiene fuente, figura en la página del producto; cuando la información no basta, lo decimos en lugar de adivinar.",
      "La IA propone, una persona confirma. Respondemos a las solicitudes de oferta en 1–2 días laborables. Los artículos con precio del día se piden directamente al precio mostrado.",
      "Las marcas se comparan con los mismos criterios y con las diferencias por escrito.",
    ],
    vemTitel: "Una persona y una IA",
    vem: "Maskinval es una persona y una IA potente que trabajan juntas. La IA ha leído los catálogos y fichas técnicas de ocho marcas, interpreta lo que debe hacer la máquina, calcula fuerza, carrera y presión, y comprueba los componentes frente a los requisitos en segundos. Detrás hay tres años de experiencia en automatización industrial en una empresa especializada: una persona revisa la propuesta y responde personalmente. Sin centro de llamadas de por medio, y ninguna oferta ni pedido sale sin que lo vea una persona.",
    kontaktTitel: "Contacto",
    kontaktLank: "Enviar una pregunta",
    meta: "Maskinval ayuda a fabricantes de máquinas e ingenieros de mantenimiento a encontrar componentes neumáticos y de automatización de ocho marcas.",
  },
};

/** "Om Maskinval" bär redan namnet. */
const sidtitel = (t: string) => (t.includes("Maskinval") ? t : `${t} — Maskinval`);

export const Route = createFileRoute("/$locale/om-oss")({
  head: ({ params }) => {
    const x = TEXT[params.locale] ?? TEXT.en;
    return {
      meta: [
        { title: sidtitel(x.titel) },
        { name: "description", content: x.meta },
        { property: "og:title", content: sidtitel(x.titel) },
        { property: "og:description", content: x.meta },
        { property: "og:url", content: `${SITE}/${params.locale}/om-oss` },
      ],
      links: [{ rel: "canonical", href: `${SITE}/${params.locale}/om-oss` }, ...hreflangLinks("om-oss")],
    };
  },
  component: OmOss,
});

function OmOss() {
  const { locale } = Route.useParams() as { locale: Locale };
  const x = TEXT[locale] ?? TEXT.en;
  const [bolag, setBolag] = useState<CompanySettings | null>(null);
  useEffect(() => { fetchCompanySettings().then(setBolag).catch(() => setBolag(null)); }, []);
  // Adress, telefon och organisationsnummer står bara på kontaktsidan
  // (noindex, ägaren 2026-12-22); här e-posten och en länk dit.
  const tillKontakt = locale === "sv" ? "Telefon, adress och företagsuppgifter" : locale === "de" ? "Telefon, Adresse und Firmenangaben" : locale === "es" ? "Teléfono, dirección y datos de la empresa" : "Phone, address and company details";

  return (
    <div className="container-page py-10 max-w-3xl">
      <h1 className="text-3xl font-semibold tracking-tight">{x.titel}</h1>
      <p className="mt-3 text-base text-foreground/80 leading-relaxed">{x.ingress}</p>

      <h2 className="mt-10 text-lg font-semibold">{x.gorTitel}</h2>
      <ul className="mt-3 space-y-2 text-sm text-foreground/80 leading-relaxed list-disc pl-5">
        {x.gor.map((g) => <li key={g}>{g}</li>)}
      </ul>

      <h2 className="mt-10 text-lg font-semibold">{x.arbetarTitel}</h2>
      <ul className="mt-3 space-y-2 text-sm text-foreground/80 leading-relaxed list-disc pl-5">
        {x.arbetar.map((g) => <li key={g}>{g}</li>)}
      </ul>

      {/* Kundgranskningen 2026-11-13: "riktiga ingenjörer" utan ett enda namn
          väckte misstro. Ägaren: tre års erfarenhet av automation. */}
      <h2 className="mt-10 text-lg font-semibold">{x.vemTitel}</h2>
      <p className="mt-3 text-sm text-foreground/80 leading-relaxed">{x.vem}</p>

      <h2 className="mt-10 text-lg font-semibold">{x.kontaktTitel}</h2>
      <div className="mt-3 space-y-1 text-sm text-foreground/80">
        <div><a href={`mailto:${bolag?.email || "info@maskinval.se"}`} className="text-info hover:underline">{bolag?.email || "info@maskinval.se"}</a></div>
        <div><Link to="/$locale/kontakt" params={{ locale }} className="text-info hover:underline">{tillKontakt}</Link></div>
      </div>
      <Link to="/$locale/advisor" params={{ locale }} search={{ q: undefined } as never}
        className="mt-4 inline-block rounded-md bg-info px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
        {x.kontaktLank}
      </Link>
    </div>
  );
}
