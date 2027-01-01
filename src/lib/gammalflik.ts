/**
 * En flik som stått öppen över en driftsättning ber om filer som inte längre
 * finns. TanStack laddar själv om när en sidas komponent saknas, men inte när
 * en hämtning i `loader` faller (guiderna och kategoritexterna). Då visades
 * "Sidan kunde inte visas", fast en omladdning räcker.
 */
const SAKNAD_FIL = /^(?:Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|Språkfilen saknas)/i;
const VANTETID_MS = 60_000;

/** Sant högst en gång per sida och minut, så att en fil som verkligen saknas aldrig ger en slinga. */
export function skaLaddaOm(
  meddelande: string | undefined, sida: string, lagring: Pick<Storage, "getItem" | "setItem">, nu: number,
): boolean {
  if (!meddelande || !SAKNAD_FIL.test(meddelande)) return false;
  try {
    const nyckel = `mv_omladdad:${sida}`;
    if (nu - Number(lagring.getItem(nyckel) ?? -VANTETID_MS) < VANTETID_MS) return false;
    lagring.setItem(nyckel, String(nu));
    return true;
  } catch {
    return false; // Blockerad lagring: hellre felsidan än en slinga.
  }
}
