/**
 * Nyckeln en besökare räknas under i rate_limits.
 *
 * Adressen sparas aldrig i klartext: tabellen behöver bara kunna skilja
 * besökare åt. Den hashas med en hemlighet som bara finns på servern, annars
 * går alla IPv4-adresser att räkna fram på några sekunder.
 */

/**
 * IPv6 räknas per /64. Ett vanligt abonnemang eller en hyrd server får minst
 * 18 miljarder miljarder adresser i samma /64; räknades varje adress för sig
 * vore gränsen borta för den som byter avsändaradress.
 */
export function adressomrade(ip: string): string {
  const s = ip.trim().toLowerCase();
  const inbaddadV4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s);
  if (inbaddadV4) return inbaddadV4[1];
  if (!s.includes(":")) return s;
  const [fore, efter = ""] = s.split("::");
  const a = fore ? fore.split(":") : [];
  const b = efter ? efter.split(":") : [];
  const nollor = s.includes("::") ? Math.max(0, 8 - a.length - b.length) : 0;
  const grupper = [...a, ...Array(nollor).fill("0"), ...b].map((g) => g.replace(/^0+(?=.)/, ""));
  return `${grupper.slice(0, 4).join(":")}::/64`;
}

export async function besoksnyckel(funktion: string, ip: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}|${adressomrade(ip)}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return `${funktion}:${Array.from(hash.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("")}`;
}
