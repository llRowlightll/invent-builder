/**
 * Översätter korta katalogtexter fras för fras: "Festo DSNU-40 Round Cylinder"
 * → "Festo DSNU-40 rundcylinder".
 *
 * Regeln: översätt bara när HELA texten går att översätta. Varje ord ska vara
 * en känd fras, ett tal, en kod eller ett egennamn. Annars null, och
 * originalet visas. Ett halvsvenskt "Kulskruv (precision class 7)" är sämre
 * än engelska rakt igenom.
 */
export type Fras = readonly [en: string, sv: string, de: string, es: string];
export type Fraskalla = "en" | "sv" | "bada";

const ENHET = /^(?:mm|cm|µm|bar|kg|kr|rev|min|max|ca|din|npt|rc|vac|vdc|mpa|kpa|nm|hz|kva|kw|led)\.?$/i;
const KOLUMN: Record<string, 0 | 1 | 2 | 3> = { en: 0, sv: 1, de: 2, es: 3 };
const fly = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&").replace(/ /g, "[ -]");
const nyckel = (s: string) => s.toLowerCase().replace(/-/g, " ");

export function skapaFrasmotor(rader: readonly Fras[], egennamn: readonly string[] = []) {
  const namn = new Set(egennamn.map((n) => n.toLowerCase()));
  const bygg = (kolumner: (0 | 1)[]) => {
    const karta = new Map<string, Fras>();
    for (const k of kolumner) for (const r of rader) if (!karta.has(nyckel(r[k]))) karta.set(nyckel(r[k]), r);
    // Längst först, så att "rodless cylinder with linear guide" vinner över "cylinder".
    const monster = [...karta.keys()].sort((a, b) => b.length - a.length).map(fly).join("|");
    return { karta, re: new RegExp(`(?<![\\p{L}])(?:${monster})(?![\\p{L}])`, "giu") };
  };
  const byggda: Partial<Record<Fraskalla, ReturnType<typeof bygg>>> = {};
  const minne = new Map<string, string | null>();

  /** Ord som får stå kvar: koder, versaler, enheter, egennamn. */
  const okandaOrd = (rest: string): boolean =>
    (rest.match(/[\p{L}\d][\p{L}\d\-/.]*/gu) ?? []).some((ord) =>
      !/\d/.test(ord) && /\p{Ll}{2}/u.test(ord) &&
      // Del för del, så att "mm/s" och "EtherNet/IP" går igenom.
      !ord.split(/[-/]/).every((d) => !d || ENHET.test(d) || namn.has(d.toLowerCase()) || !/\p{Ll}{2}/u.test(d)));

  return function frasOversatt(text: string, locale: string, kalla: Fraskalla = "bada"): string | null {
    const mal = KOLUMN[locale];
    if (mal === undefined || !text) return null;
    const id = `${locale} ${kalla} ${text}`;
    const sparad = minne.get(id);
    if (sparad !== undefined) return sparad;
    const { karta, re } = (byggda[kalla] ??= bygg(kalla === "en" ? [0] : kalla === "sv" ? [1] : [0, 1]));
    let rest = "", ut = "", slut = 0, traffar = 0;
    for (const m of text.matchAll(re)) {
      const rad = karta.get(nyckel(m[0]));
      if (!rad) continue;
      // "NO" (normalt öppen) och "ST" är koder, inte orden "no" och "st".
      if (m[0].length <= 3 && m[0] !== m[0].toLowerCase() && m[0] === m[0].toUpperCase()) continue;
      traffar++;
      const mellan = text.slice(slut, m.index);
      rest += `${mellan}\u0001`;
      const ny = rad[mal];
      // Först i texten eller efter semikolon: följ originalets versal.
      const forst = /(?:^|;\s*)$/.test(ut + mellan) && /^\p{Lu}/u.test(m[0]);
      ut += mellan + (forst ? ny.charAt(0).toUpperCase() + ny.slice(1) : ny);
      slut = m.index + m[0].length;
    }
    rest += text.slice(slut);
    ut += text.slice(slut);
    const svar = traffar === 0 || okandaOrd(rest) || ut === text ? null : ut;
    if (minne.size > 4000) minne.clear();
    minne.set(id, svar);
    return svar;
  };
}
