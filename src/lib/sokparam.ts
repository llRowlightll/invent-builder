/**
 * Textparameter i adressfältet.
 *
 * TanStack Router tolkar sökparametrar som JSON när det går: ?q=153305 blir
 * talet 153305 och ?borr=50 talet 50. Med z.string() gav det serverfel 500
 * ("Expected string, received number") för alla numeriska artikelnummer --
 * hittat av en kundgranskning 2026-11-12 (/sv/products?q=153305,
 * /sv/replace?kod=1376659). Tal och sanningsvärden blir här text igen, och
 * allt annat (listor, objekt) släpps: en konstig adress ska visa sidan, inte
 * ett fel.
 *
 * Utan zod sedan 2026-12-22: biblioteket (53 kB) låg i filen som varje
 * besökare laddar, bara för de här raderna.
 */
export function somText(v: unknown): unknown {
  return typeof v === "number" || typeof v === "boolean" || typeof v === "bigint" ? String(v) : v;
}

/** Läser de namngivna textparametrarna och struntar i resten. */
export function textparametrar<const N extends readonly string[]>(...namn: N) {
  return (sok: Record<string, unknown>): Partial<Record<N[number], string>> => {
    const ut: Partial<Record<string, string>> = {};
    for (const n of namn) {
      const v = somText(sok[n]);
      if (typeof v === "string") ut[n] = v;
    }
    return ut as Partial<Record<N[number], string>>;
  };
}
