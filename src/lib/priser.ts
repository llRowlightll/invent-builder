/**
 * Publika priser på produktsidan.
 *
 * Säljpriset kommer ur databasfunktionen publika_priser (migration
 * 20261112140000, dagspriset i 20261222160000): hela kronor exkl. moms, bara
 * för aktiva artiklar med inköpspris, en marginal på 1–95 % och ett prisdatum
 * inom 365 dagar -- och bara när ägaren slagit på "Visa priser" i admin.
 * Inköpspris och marginal lämnar aldrig databasen. Här finns bara tolkning och
 * text; hämtningen ligger i priser-hamta.ts så att proven inte behöver
 * Supabase-klienten.
 *
 * Dagspris (ägaren 2026-12-22): leverantörspriset kontrolleras varje dag kl. 16
 * och är då priset kunden betalar. Ett pris som inte kontrollerats på 72 timmar
 * är indikativt igen och bekräftas i orderbekräftelsen (villkoren avsnitt 3).
 *
 * Moms: Google kräver att priset för Sverige visas och anges inklusive moms
 * (Merchant Center, "Pris [price]"). Databasen räknar exkl. moms -- momsen är
 * ingen kostnad för ett momsregistrerat företag och rör inte marginalen.
 */
// Samma värden som Locale i i18n.ts; därifrån importeras inte, eftersom
// i18n.ts läser JSON-filerna och proven (Deno) då inte kan ladda modulen.
type Locale = "sv" | "en" | "de" | "es";

export interface PubliktPris {
  sku: string;
  /** Hela kronor exkl. moms. */
  pris: number;
  /** En serie utan artikelnummer: priset är ett "från"-pris. */
  fran: boolean;
  /** ÅÅÅÅ-MM-DD, när inköpspriset sattes. */
  prisdatum: string | null;
  /** Leverantörspriset kontrollerat inom 72 timmar: priset gäller vid beställning. */
  dagspris: boolean;
  /** ÅÅÅÅ-MM-DD, när leverantörspriset senast kontrollerades. */
  kontrollerad: string | null;
  /**
   * Hur många stycken priset gäller: 1 för de flesta, 5 eller 10 för SMC:s
   * kopplingar som bara säljs i förpackning. Antalet i korgen och på ordern är
   * antal förpackningar.
   */
  forpackning: number;
}

/** Svensk moms. */
export const MOMS = 0.25;

/** Hela kronor inklusive moms. */
export function inklMoms(kr: number): number {
  return Math.round(kr * (1 + MOMS));
}

const DATUM = /^\d{4}-\d{2}-\d{2}/;

/** En rad ur publika_priser, eller null om den inte går att lita på. */
export function tolkaPrisrad(r: unknown): PubliktPris | null {
  if (!r || typeof r !== "object") return null;
  const rad = r as Record<string, unknown>;
  const sku = typeof rad.sku === "string" ? rad.sku : "";
  const pris = Number(rad.pris_exkl_moms);
  if (!sku || !Number.isFinite(pris) || pris <= 0) return null;
  const antal = Number(rad.forpackning);
  const datum = (v: unknown) => (typeof v === "string" && DATUM.test(v) ? v.slice(0, 10) : null);
  return {
    sku,
    pris: Math.round(pris),
    fran: rad.fran === true,
    prisdatum: datum(rad.prisdatum),
    dagspris: rad.dagspris === true,
    kontrollerad: datum(rad.kontrollerad),
    forpackning: Number.isInteger(antal) && antal > 1 ? antal : 1,
  };
}

const FORPACKNING: Record<Locale, (n: number) => string> = {
  sv: (n) => `förpackning om ${n} st`,
  en: (n) => `pack of ${n}`,
  de: (n) => `Packung à ${n} Stück`,
  es: (n) => `paquete de ${n} uds.`,
};

/** "förpackning om 10 st", eller tomt när priset gäller ett stycke. */
export function forpackningsText(n: number, locale: Locale): string {
  return n > 1 ? (FORPACKNING[locale] ?? FORPACKNING.sv)(n) : "";
}

/** En stycklista räknar stycken; korgen räknar förpackningar. Alltid uppåt. */
export function antalForpackningar(stycken: number, forpackning: number): number {
  return Math.max(1, Math.ceil((Number.isFinite(stycken) ? stycken : 1) / Math.max(1, forpackning)));
}

const TAL: Record<Locale, string> = { sv: "sv-SE", en: "en-GB", de: "de-DE", es: "es-ES" };

/** "1 558 kr" på svenska, "SEK 1,558" på engelska, "1.558 SEK" på tyska. */
export function formatBelopp(kr: number, locale: Locale): string {
  const tal = new Intl.NumberFormat(TAL[locale] ?? "sv-SE", { maximumFractionDigits: 0 }).format(kr);
  if (locale === "sv") return `${tal} kr`;
  if (locale === "en") return `SEK ${tal}`;
  return `${tal} SEK`;
}

/** Det produktsidan vet om leveransen: ledtid i dagar och standardfrakt exkl. moms. */
export interface Leverans {
  dagar: number | null;
  frakt: number | null;
}

/** Ledtid upp till så här många dagar räknas som i lager (RS lager: 7 dagar). */
export const I_LAGER_DAGAR = 10;

/**
 * schema.org-erbjudandet för ett pris, inklusive moms. Bara ett dagspris får
 * ett: Google läser Offer.price som det kunden betalar, och ett indikativt pris
 * är inte det. En serie ("från") får heller inget -- ett från-pris är inte
 * priset för just den artikeln.
 */
export function prisErbjudande(p: PubliktPris | null, url: string, lev?: Leverans): Record<string, unknown> | null {
  if (!p || p.fran || !p.dagspris) return null;
  const pris = inklMoms(p.pris);
  const dagar = lev?.dagar ?? null;
  const frakt = lev?.frakt ?? null;
  return {
    "@type": "Offer",
    price: pris,
    priceCurrency: "SEK",
    url,
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: pris,
      priceCurrency: "SEK",
      valueAddedTaxIncluded: true,
      // Priset gäller hela förpackningen (C62 = styck).
      ...(p.forpackning > 1 && {
        referenceQuantity: { "@type": "QuantitativeValue", value: p.forpackning, unitCode: "C62" },
      }),
    },
    itemCondition: "https://schema.org/NewCondition",
    ...(dagar != null && {
      availability: dagar <= I_LAGER_DAGAR ? "https://schema.org/InStock" : "https://schema.org/BackOrder",
    }),
    ...(frakt != null && {
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: inklMoms(frakt), currency: "SEK" },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "SE" },
        ...(dagar != null && {
          deliveryTime: {
            "@type": "ShippingDeliveryTime",
            handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 2, unitCode: "DAY" },
            transitTime: { "@type": "QuantitativeValue", minValue: 1, maxValue: Math.max(1, dagar - 2), unitCode: "DAY" },
          },
        }),
      },
    }),
    seller: { "@type": "Organization", name: "Maskinval" },
  };
}
