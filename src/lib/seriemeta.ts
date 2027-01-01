import { formatBelopp, inklMoms } from "./priser.ts";
import { BESKRIVNING_MAX, kortaText, TITEL_MAX } from "./metatext.ts";

/**
 * Seriesidans rubrik, titel och beskrivning.
 *
 * Sidan hette "Konfigurera CP96 – kundanpassad pneumatikcylinder": inget
 * fabrikat, och ett ord ingen söker på (2027-01-01). Nu står fabrikat och
 * serie först, och beskrivningen säger vad som finns: storlekar, pris, kod.
 */
type Sprak = "sv" | "en" | "de" | "es";
export interface Seriefakta {
  marke: string | null; serie: string; substantiv: string; standard: string | null;
  borrMin: number | null; borrMax: number | null; slagMin: number | null; slagMax: number | null;
  antalPris: number; fran: number | null; arCylinder: boolean;
}

const INNEHALL: Record<Sprak, { pris: string; storlekar: string; utforanden: string; kod: string; och: string }> = {
  sv: { pris: "pris", storlekar: "storlekar", utforanden: "utföranden", kod: "beställningskod", och: "och" },
  en: { pris: "price", storlekar: "sizes", utforanden: "versions", kod: "ordering code", och: "and" },
  de: { pris: "Preis", storlekar: "Größen", utforanden: "Ausführungen", kod: "Bestellcode", och: "und" },
  es: { pris: "precio", storlekar: "tamaños", utforanden: "versiones", kod: "código de pedido", och: "y" },
};
const TEXT: Record<Sprak, { pris: string; utanPris: string; slag: string }> = {
  sv: { pris: "{0} artiklar med pris, från {1} inkl. moms.", utanPris: "Offert inom 1–2 arbetsdagar.", slag: "slag" },
  en: { pris: "{0} articles with price, from {1} incl. VAT.", utanPris: "Quote within 1–2 working days.", slag: "stroke" },
  de: { pris: "{0} Artikel mit Preis, ab {1} inkl. MwSt.", utanPris: "Angebot in 1–2 Arbeitstagen.", slag: "Hub" },
  es: { pris: "{0} artículos con precio, desde {1} con IVA.", utanPris: "Oferta en 1–2 días laborables.", slag: "carrera" },
};
/** Den längsta som ryms väljs. */
const SLUT: Record<Sprak, readonly string[]> = {
  sv: ["Se storlekar och motsvarigheter i andra fabrikat och bygg beställningskoden.", "Se motsvarigheter och bygg beställningskoden.", "Bygg beställningskoden."],
  en: ["See sizes and equivalents from other brands and build the ordering code.", "See equivalents and build the ordering code.", "Build the ordering code."],
  de: ["Größen und Alternativen anderer Hersteller ansehen und den Bestellcode erstellen.", "Alternativen ansehen, Bestellcode erstellen.", "Bestellcode erstellen."],
  es: ["Vea tamaños y equivalentes de otras marcas y cree el código de pedido.", "Vea equivalentes y cree el código de pedido.", "Cree el código de pedido."],
};

const spann = (a: number | null, b: number | null) => (a === null || b === null ? null : a === b ? `${a}` : `${a}–${b}`);

export function serieMeta(f: Seriefakta, locale: string): { rubrik: string; titel: string; beskrivning: string } {
  const l = (["sv", "en", "de", "es"].includes(locale) ? locale : "en") as Sprak;
  const namn = f.marke && !f.serie.toLowerCase().startsWith(f.marke.toLowerCase()) ? `${f.marke} ${f.serie}` : f.serie;
  const typ = f.standard ? `${f.substantiv} ${f.standard}` : f.substantiv;
  const rubrik = `${namn} – ${typ}`;

  const o = INNEHALL[l];
  const delar = [...(f.antalPris > 0 ? [o.pris] : []), f.arCylinder ? o.storlekar : o.utforanden];
  const innehall = `${delar.join(", ")} ${o.och} ${o.kod}`;
  const titel = [`${rubrik}: ${innehall} | Maskinval`, `${rubrik}: ${innehall}`, `${rubrik} | Maskinval`].find((t) => t.length <= TITEL_MAX) ?? rubrik;

  const x = TEXT[l];
  const borr = spann(f.borrMin, f.borrMax), slag = spann(f.slagMin, f.slagMax);
  const matt = [borr ? `Ø${borr}` : null, slag ? `${x.slag} ${slag} mm` : null].filter(Boolean).join(", ");
  const pris = f.antalPris > 0 && f.fran !== null
    ? x.pris.replace("{0}", String(f.antalPris)).replace("{1}", formatBelopp(inklMoms(f.fran), l))
    : x.utanPris;
  const bas = `${rubrik}${matt ? `, ${matt}` : ""}. ${pris}`;
  const slut = SLUT[l].find((s) => bas.length + 1 + s.length <= BESKRIVNING_MAX);
  const beskrivning = kortaText(slut ? `${bas} ${slut}` : bas, BESKRIVNING_MAX);
  return { rubrik, titel, beskrivning };
}
