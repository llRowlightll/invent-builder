/**
 * Bromsen som måste till när lasten inte får falla, på varje förslag.
 *
 * Granskningen 2026-12-04: med personal under lasten stod varningen överst i
 * svaret, men kortet under den sade "Bästa valet" om en cylinder utan broms.
 * Den som bara läser kortet beställer fel. Raden säger att bromsen inte ingår
 * och att den kommer som egen rad i stycklistan (samma villkor som rad 3b i
 * bom-builder.ts).
 */
import { pick } from "./signals.ts";

export interface Bromsunderlag {
  kategori: string;
  namn: string;
  cylindertyp: string;
  elektrisk: boolean;
  /** Borrningen alternativet visas i; 0 när den är okänd. */
  borrningMm: number;
}

export interface Bromsrad { krav: string; utfall: "tillkommer"; text: string }

/** Samma mönster som stycklistan använder för kolvstångslösa cylindrar. */
export const KOLVSTANGSLOS = /rodless|kolvstångslös|stånglös|band cylinder/i;

export function bromsrad(u: Bromsunderlag, locale: string): Bromsrad | null {
  if (!["cylinder", "electric-actuator", "linear-module"].includes(u.kategori)) return null;
  const krav = pick(locale, {
    sv: "mekanisk broms som håller lasten",
    en: "mechanical brake that holds the load",
    de: "mechanische Bremse, die die Last hält",
    es: "freno mecánico que sujeta la carga",
  });
  const rad = (text: string): Bromsrad => ({ krav, utfall: "tillkommer", text });

  if (u.elektrisk) {
    return rad(pick(locale, {
      sv: "Axeln måste beställas med hållbroms som håller lasten utan ström. Den ingår inte i standardutförandet.",
      en: "The axis must be ordered with a holding brake that holds the load without power. It is not part of the standard version.",
      de: "Die Achse muss mit Haltebremse bestellt werden, die die Last ohne Strom hält. Sie gehört nicht zur Standardausführung.",
      es: "El eje debe pedirse con un freno de retención que sujete la carga sin corriente. No forma parte de la versión estándar.",
    }));
  }
  if (KOLVSTANGSLOS.test(`${u.namn} ${u.cylindertyp}`)) {
    return rad(pick(locale, {
      sv: "Cylindern har ingen kolvstång att låsa. En broms för vagnen läggs som egen rad i stycklistan och väljs i offerten.",
      en: "The cylinder has no piston rod to lock. A brake for the carriage is added as its own row in the bill of materials and chosen in the quote.",
      de: "Der Zylinder hat keine Kolbenstange zum Verriegeln. Eine Bremse für den Schlitten wird als eigene Zeile in die Stückliste aufgenommen und im Angebot ausgewählt.",
      es: "El cilindro no tiene vástago que bloquear. Un freno para el carro se añade como fila propia en la lista de materiales y se elige en la oferta.",
    }));
  }
  const storlek = u.borrningMm > 0
    ? `Ø${u.borrningMm}`
    : pick(locale, { sv: "cylinderns borrning", en: "the cylinder's bore", de: "der Zylinderbohrung", es: "el diámetro del cilindro" });
  return rad(pick(locale, {
    sv: `Stångbroms i ${storlek} ingår inte i artikeln. Den läggs som egen rad i stycklistan och väljs i offerten.`,
    en: `A rod lock in ${storlek} is not included in the item. It is added as its own row in the bill of materials and chosen in the quote.`,
    de: `Eine Kolbenstangenbremse in ${storlek} ist im Artikel nicht enthalten. Sie wird als eigene Zeile in die Stückliste aufgenommen und im Angebot ausgewählt.`,
    es: `El bloqueo de vástago en ${storlek} no está incluido en el artículo. Se añade como fila propia en la lista de materiales y se elige en la oferta.`,
  }));
}
