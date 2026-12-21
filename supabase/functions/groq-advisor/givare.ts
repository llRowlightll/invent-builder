/**
 * Ändlägesgivare som passar cylindern.
 *
 * Fram till 2026-12-21 valdes givaren som den första sensorn av cylinderns
 * fabrikat (bom-builder.ts, brandSorted). För en SMC CP96 blev det D-A72H: en
 * reedgivare för 200 V AC ur A7-serien, som varken passar CP96:s givarspår
 * eller en PLC-ingång på 24 V DC. SMC:s egna manualer listar vilka givare som
 * passar; de står här med källa. För en familj utan lista väljs den första
 * givaren som klarar 24 V DC (en okänd spänning stoppar inte), aldrig en
 * vakuum- eller tryckvakt.
 */
import type { CatalogProduct } from "./scoring.ts";

interface Givarlista {
  /** Familjen, sökt i cylinderns namn och artikelnummer. */
  familj: RegExp;
  /** Passande givare i SMC:s ordning; elektroniska (D-M9) före reed (D-A9). */
  monster: RegExp[];
  /** Listan som den skrivs för kunden. */
  namn: string;
  kalla: string;
}

const LISTOR: Givarlista[] = [
  {
    familj: /\bCP96|CP96[A-Z]/,
    monster: [/^D-M9[NPB]/, /^D-A9[036]/],
    namn: "D-M9N/P/B, D-M9□W, D-M9□A, D-A90/A93/A96",
    kalla: "SMC CP96 Operation Manual OM0197Q och OM0002Q, Applicable auto switches",
  },
  {
    familj: /\bC?D?Q2B?\d|\bCQ2\b|^CD?Q2/,
    monster: [/^D-M9/],
    namn: "D-M9",
    kalla: "SMC CQ2 Operation Manual OM0288Q, tabell 3 (Appropriate mounting position of auto switch)",
  },
];

const VAKT = /vakuumvakt|vacuum switch|vacuum sensor|vakuumgivare|tryckvakt|pressure switch|\bZSE|\bPSE|\bISE|\bSDE|\bSPAB/i;
const GIVARE = /\bSME\b|\bSMT\b|\bgivare\b|\breed.switch\b|\bproximity\b|\bend.pos/i;

/** Artikelnumret utan fabrikatsprefix: "SMC-D-M9B" -> "D-M9B". */
const karna = (sku: string) => sku.toUpperCase().replace(/^SMC-/, "");

/** SMC:s lista över passande givare för cylindern, eller null när ingen lista finns. */
export function passandeGivare(cylinder: string): { namn: string; kalla: string; monster: RegExp[] } | null {
  const text = String(cylinder ?? "").toUpperCase();
  const lista = LISTOR.find((l) => l.familj.test(text));
  return lista ? { namn: lista.namn, kalla: lista.kalla, monster: lista.monster } : null;
}

function arAndlagesgivare(p: CatalogProduct): boolean {
  const text = `${p.name} ${p.sku}`;
  if (VAKT.test(text)) return false;
  return p.category === "sensor" || GIVARE.test(text);
}

/** Klarar givaren 24 V DC? En okänd spänning räknas som ja. */
function klarar24VDC(p: CatalogProduct): boolean {
  const v = String(p.key_specs?.voltage ?? p.key_specs?.solenoid_voltage ?? "").toUpperCase();
  if (!v.trim()) return true;
  return /24\s*V?\s*DC|24\s*VDC/.test(v.replace(/\s+/g, " "));
}

/**
 * Ändlägesgivaren för cylindern, ur kandidaterna i den ordning de kommer
 * (cylinderns eget fabrikat först). null när ingen passande finns.
 */
export function valjAndlagesgivare(kandidater: CatalogProduct[], cylinder: string): CatalogProduct | null {
  const givare = kandidater.filter(arAndlagesgivare);
  const lista = passandeGivare(cylinder);
  if (lista) {
    for (const m of lista.monster) {
      const traff = givare.find((p) => m.test(karna(p.sku)));
      if (traff) return traff;
    }
    return null;
  }
  return givare.find(klarar24VDC) ?? null;
}
