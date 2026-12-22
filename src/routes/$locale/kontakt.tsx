import { createFileRoute, Link } from "@tanstack/react-router";
import { fetchCompanySettings, visningsnamn, type CompanySettings } from "@/lib/company-settings";
import type { Locale } from "@/lib/i18n";

/**
 * Kontakt och företagsuppgifter: det enda stället på sajten med adress,
 * telefon, organisations- och momsnummer.
 *
 * Ägaren 2026-12-22: adressen och telefonnumret ska finnas på sajten men inte
 * gå att söka fram tillsammans med Maskinval. Därför:
 *   - sidan har noindex (sökmotorerna läser den men tar inte med den), och den
 *     står inte i sitemapen;
 *   - uppgifterna har data-nosnippet;
 *   - ingen annan sida skriver ut dem. Sidfoten, om-oss, villkoren,
 *     integritetspolicyn, rådgivaren och samtalssidan länkar hit i stället.
 * Lagen om elektronisk handel (8 §) och Google Merchant Center kräver att
 * uppgifterna är lätta att nå; länken "Kontakt" står i sidfoten på varje sida.
 *
 * Uppgifterna kommer från admin → Inställningar (site_content) och hämtas i
 * loadern, så att de står i sidans HTML -- inget av det står i koden.
 */
type Text = {
  titel: string; ingress: string; epost: string; telefon: string; adress: string;
  bolag: string; org: string; moms: string; fraga: string; villkor: string;
};

const TEXT: Record<string, Text> = {
  sv: {
    titel: "Kontakt",
    ingress: "Skriv eller ring. Frågor om en artikel, en offert eller en order går lika bra.",
    epost: "E-post", telefon: "Telefon", adress: "Adress",
    bolag: "Företagsuppgifter", org: "Organisationsnummer", moms: "Momsregistreringsnummer",
    fraga: "Ställ en fråga till rådgivaren", villkor: "Allmänna villkor",
  },
  en: {
    titel: "Contact",
    ingress: "Write or call. Questions about an item, a quote or an order are all welcome.",
    epost: "Email", telefon: "Phone", adress: "Address",
    bolag: "Company details", org: "Registration number", moms: "VAT number",
    fraga: "Ask the advisor", villkor: "Terms and conditions",
  },
  de: {
    titel: "Kontakt",
    ingress: "Schreiben Sie uns oder rufen Sie an – zu Artikeln, Angeboten oder Bestellungen.",
    epost: "E-Mail", telefon: "Telefon", adress: "Adresse",
    bolag: "Firmenangaben", org: "Registernummer", moms: "USt-IdNr.",
    fraga: "Frage an den Berater", villkor: "AGB",
  },
  es: {
    titel: "Contacto",
    ingress: "Escríbanos o llámenos sobre un artículo, una oferta o un pedido.",
    epost: "Correo", telefon: "Teléfono", adress: "Dirección",
    bolag: "Datos de la empresa", org: "Número de registro", moms: "Número de IVA",
    fraga: "Preguntar al asesor", villkor: "Condiciones generales",
  },
};

export const Route = createFileRoute("/$locale/kontakt")({
  head: ({ params }) => {
    const x = TEXT[params.locale] ?? TEXT.en;
    return {
      meta: [
        { title: `${x.titel} — Maskinval` },
        { name: "robots", content: "noindex, follow" },
      ],
    };
  },
  loader: async (): Promise<{ bolag: CompanySettings | null }> => {
    try {
      return { bolag: await fetchCompanySettings() };
    } catch {
      return { bolag: null };
    }
  },
  component: Kontakt,
});

function Kontakt() {
  const { locale } = Route.useParams() as { locale: Locale };
  const { bolag } = Route.useLoaderData() as { bolag: CompanySettings | null };
  const x = TEXT[locale] ?? TEXT.en;
  const epost = bolag?.email || "info@maskinval.se";
  const adress = [bolag?.address, bolag?.postal].filter((s) => s?.trim()).join(", ");

  const Rad = ({ k, children }: { k: string; children: React.ReactNode }) => (
    <div className="grid grid-cols-[10rem_1fr] gap-3 py-2 border-b border-border last:border-0">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-foreground">{children}</dd>
    </div>
  );

  return (
    <div className="container-page py-12 max-w-3xl">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">{x.titel}</h1>
      <p className="mt-3 text-base text-foreground/80">{x.ingress}</p>

      <dl className="mt-8 kort px-4 text-sm" data-nosnippet="">
        <Rad k={x.epost}>
          <a href={`mailto:${epost}`} className="text-info hover:underline">{epost}</a>
        </Rad>
        {bolag?.phone && (
          <Rad k={x.telefon}>
            <a href={`tel:${bolag.phone.replace(/[^\d+]/g, "")}`} className="text-info hover:underline">{bolag.phone}</a>
          </Rad>
        )}
        {adress && <Rad k={x.adress}>{visningsnamn(bolag)}, {adress}</Rad>}
      </dl>

      {(bolag?.org || bolag?.vat) && (
        <>
          <h2 className="mt-10 text-lg font-semibold">{x.bolag}</h2>
          <dl className="mt-3 kort px-4 text-sm" data-nosnippet="">
            <Rad k={x.bolag}>{visningsnamn(bolag)}</Rad>
            {bolag?.org && <Rad k={x.org}>{bolag.org}</Rad>}
            {bolag?.vat && <Rad k={x.moms}>{bolag.vat}</Rad>}
          </dl>
        </>
      )}

      <div className="mt-8 flex flex-wrap gap-4 text-sm">
        <Link to="/$locale/advisor" params={{ locale }} search={{ q: undefined } as never} className="text-info hover:underline">
          {x.fraga}
        </Link>
        <Link to="/$locale/terms" params={{ locale }} className="text-info hover:underline">{x.villkor}</Link>
      </div>
    </div>
  );
}
