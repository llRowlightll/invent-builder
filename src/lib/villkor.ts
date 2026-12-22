/**
 * Allmänna villkoren: version och offertens giltighetstid på ett ställe, så
 * att villkorssidan, offerten, orderbekräftelsen och beställningssteget säger
 * samma sak.
 */
export const VILLKOR_VERSION = "1.7";
export const VILLKOR_DATUM: Record<string, string> = { sv: "22 december 2026", en: "22 December 2026" };

/**
 * Villkoren avsnitt 7, returer (ägaren 2026-12-22: "ta exakt samma som festo
 * eller smc har"). Samma gränser som Festo Sveriges försäljningsvillkor
 * (festo.com/se, Terms and Conditions of Sale, "Return regulations"), med egna
 * ord. SMC Sveriges returvillkor hittades inte publicerade.
 */
export const RETUR = {
  /** Reklamationsrätt från fakturadatum. */
  reklamationManader: 12,
  /** Saknade eller fel artiklar mot order/följesedel, från mottagandet. */
  saknasDagar: 30,
  /** Felfri vara: lägsta värde per orderrad, kronor exkl. moms. */
  minstPerRad: 2000,
  /** Felfri vara: returavgift i procent av varuvärdet. */
  avgiftProcent: 25,
  /** Felfri vara: högsta tid från fakturadatum till retur. */
  manader: 6,
} as const;

/**
 * Villkoren avsnitt 6 (ägaren 2026-12-12): kredit på 30 dagar netto beror på
 * kunden och dess ekonomi (kreditprövning); annars förskott -- Maskinval
 * beställer hos leverantören när betalningen kommit in. Konstanterna nedan är
 * förslag i offert- och orderverktyget: förskott för en kund utan tidigare
 * levererad, fakturerad eller betald order med samma e-post, annars 30 dagar.
 * Ägaren ändrar fältet efter kreditprövningen.
 */
export const BETALVILLKOR_NY = "Förskott: betalas innan vi beställer hos leverantören";
export const BETALVILLKOR_KAND = "30 dagar netto";
export const AVSLUTADE_ORDERSTATUS = ["delivered", "invoiced", "paid"];

/** Villkoren avsnitt 3: en offert gäller i 30 dagar från offertdatum. */
export const OFFERT_GILTIG_DAGAR = 30;

export function offertGiltigTill(offertdatum: string | Date): Date {
  const d = new Date(offertdatum);
  d.setDate(d.getDate() + OFFERT_GILTIG_DAGAR);
  return d;
}
