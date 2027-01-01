/**
 * Tillverkarens artikelnummer och våra egna.
 *
 * Katalogen skriver SMC-RB1006, typskylten och inköparen skriver RB1006.
 * /sv/product/RB1006 gav 404 (2027-01-01), och Googles produktdata hade bara
 * vårt nummer, inte tillverkarens (mpn) -- det är mpn plus fabrikat som Google
 * parar ihop en produkt med.
 */
import { arFamiljepost } from "./serie.ts";

type Rad = Parameters<typeof arFamiljepost>[0];

/** Fabrikatsprefix där resten ÄR tillverkarens nummer. */
const AKTA = /^(SMC|FESTO)-(?=.*\d)/;
/** Våra egna beteckningar: "MW-RNDC-32", "FE-MFH-5-1-8" finns inte hos tillverkaren. */
const EGNA = /^(MW|FE|PARKER|NORGREN|NOR|CAMOZZI|CAM|BR|BOSCH|AVENTICS)-/;

/** Tillverkarens artikelnummer, eller null när raden är en serie eller har vårt eget nummer. */
export function tillverkarensNummer(p: Rad): string | null {
  const sku = p.sku.trim();
  if (EGNA.test(sku) || !/\d/.test(sku) || arFamiljepost(p)) return null;
  return sku.replace(AKTA, "");
}

/** Dubbletter som utgått: samma vara fanns under två nummer (2027-01-01). */
const ERSATTA: Record<string, string> = {
  "FE-GRLA-14-QS-8-D": "GRLA-1/4-QS-8-D",
  "FE-GRLA-18-QS-6-D": "GRLA-1/8-QS-6-D",
};

/**
 * Andra sätt som en kod kan stå på hos oss, i den ordning de ska prövas.
 * Tom lista när koden inte ser ut som ett artikelnummer.
 */
export function andraSkrivsatt(kod: string): string[] {
  const k = kod.trim().toUpperCase().replace(/\s+/g, "");
  // Bara tecken som finns i artikelnumren; annars ingen fråga till databasen.
  if (k.length < 3 || k.length > 60 || !/\d/.test(k) || !/^[A-Z0-9ÅÄÖ./+,\-]+$/.test(k)) return [];
  const utan = k.replace(/^(SMC|FESTO|FE)-/, "");
  return [...new Set([...(ERSATTA[k] ? [ERSATTA[k]] : []), k, utan, `SMC-${utan}`, `FESTO-${utan}`, `FE-${utan}`])].filter((x) => x !== kod);
}
