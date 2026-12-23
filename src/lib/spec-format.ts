/**
 * Hur en specifikation visas för kunden: etikett, värde och källa.
 *
 * Granskningen 2026-10-02 hittade råa databasnycklar överallt i gränssnittet:
 * "temp range", "piston force retract 6bar N: 1837" (utan enhet), "Tube Od
 * (mm)", "2000 mm mm" (enheten två gånger) -- och "Temp Range Kalla: Festo
 * artikel 186101 …", en intern källanteckning som såg ut som en egenskap.
 * Det här är den enda platsen som bestämmer hur en spec ser ut, så att
 * produktsida, jämförelse och katalogkort säger samma sak.
 */
import { kallnamn } from "./kallnoter.ts";
import { ETIKETT } from "./spec-etiketter.ts";
import { HELA } from "./specvarden-hela.ts";
import { oversattVarde } from "./specvarden.ts";

/** Det som syns först på ett katalogkort: det en konstruktör sorterar på. */
const PRIORITET = [
  "bore_mm", "stroke_mm", "max_pressure", "temp_range", "piston_force_6bar_N", "force_n",
  "torque", "rotation_angle", "port", "thread", "tube_od_mm", "valve_function", "ip_rating",
];

const ENHET_UR_NYCKEL: [RegExp, string][] = [
  [/_mm_s$|_mms$/i, "mm/s"], [/_m_s$/i, "m/s"], [/_l_?min$/i, "l/min"], [/_hz$/i, "Hz"], [/_j$/i, "J"], [/_w$/i, "W"],
  [/_n$/i, "N"], [/_mm$/i, "mm"], [/_m$/i, "m"], [/_g$/i, "g"], [/_kg$/i, "kg"],
  [/_mpa$/i, "MPa"], [/_kpa$/i, "kPa"], [/_bar$/i, "bar"],
];

/** Källanteckningar (t.ex. temp_range_kalla) är inga egenskaper. */
export function arKalla(key: string): boolean {
  return /_kalla$/i.test(key);
}

export function specEtikett(key: string, locale: string): string {
  const rad = ETIKETT[key];
  if (rad) return rad[plats(locale)];
  // Okänd nyckel: läsbar text i stället för snake_case, utan enhetssuffix.
  const ord = key.replace(/_+/g, " ").replace(/\b(n|mm|m|g|kg|mpa|kpa|bar)$/i, "").trim();
  return ord.charAt(0).toUpperCase() + ord.slice(1);
}

const plats = (locale: string) => (locale === "sv" ? 0 : locale === "de" ? 2 : locale === "es" ? 3 : 1);

/** "SMC RQ, How to Order sida 1039, data sida 1040, …" är vår not; kunden behöver dokumentet och sidan. */
function kataloghanvisning(txt: string, locale: string): string {
  const m = /^([^,]+), .*?\bsida (\d+(?:[–-]\d+)?)/.exec(txt);
  return m ? `${m[1]}, ${["sida", "p.", "S.", "pág."][plats(locale)]} ${m[2]}` : txt;
}

/**
 * Värde med enhet -- en gång. Saknas enheten tas den ur nyckelnamnet.
 * Orden översätts till sidans språk när hela värdet går att översätta
 * (specvarden.ts); annars visas originalet.
 */
export function specVarde(key: string, v: { value: unknown; unit: string | null }, locale?: string): string {
  let txt = String(v.value ?? "").trim();
  if (locale && key === "catalogue") return kataloghanvisning(txt, locale);
  if (locale) txt = HELA[txt]?.[plats(locale)] ?? oversattVarde(txt, locale) ?? txt;
  // "19.6" skrivs "19,6" på svenska, tyska och spanska. Bara rena tal och intervall: koder rörs inte.
  if (locale && locale !== "en" && /^[±≤≥]?\d+(\.\d+)?([–…]\d+(\.\d+)?)?$/.test(txt)) txt = txt.replace(/\./g, ",");
  // "16,25,40" är tre storlekar, inte ett decimaltal.
  if (/^\d+(,\d+){2,}$/.test(txt)) txt = txt.replace(/,/g, ", ");
  const enhet = v.unit ?? ENHET_UR_NYCKEL.find(([m]) => m.test(key))?.[1] ?? null;
  if (enhet && /\d$/.test(txt) && !txt.toLowerCase().endsWith(enhet.toLowerCase())) txt += " " + enhet;
  return txt;
}

type Spec = { value: string; unit: string | null };

/** Synliga specar, de viktigaste först. Källanteckningar tas bort. */
export function synligaSpecar(specs: Record<string, Spec>): [string, Spec][] {
  const poster = Object.entries(specs).filter(([k]) => !arKalla(k));
  const rang = (k: string) => { const i = PRIORITET.indexOf(k); return i < 0 ? PRIORITET.length : i; };
  return poster.sort((a, b) => rang(a[0]) - rang(b[0]));
}

/** Dokumenten bakom värdena, ett per rad, med egenskaperna de gäller. */
export function kallor(specs: Record<string, Spec>, locale: string): { text: string; egenskaper: string[] }[] {
  const perDokument = new Map<string, string[]>();
  for (const [k, v] of Object.entries(specs)) {
    if (!arKalla(k)) continue;
    const text = kallnamn(String(v.value), locale);
    if (!text) continue;
    const egenskap = specEtikett(k.replace(/_kalla$/i, ""), locale);
    const lista = perDokument.get(text) ?? [];
    if (!lista.includes(egenskap)) lista.push(egenskap);
    perDokument.set(text, lista);
  }
  return [...perDokument].map(([text, egenskaper]) => ({ text, egenskaper }));
}
