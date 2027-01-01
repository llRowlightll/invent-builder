/**
 * Kraft och luftförbrukning för en cylinder, räknat ur katalogens egna mått.
 *
 * Det är den uppräkning en konstruktör annars gör själv innan hon beställer:
 * räcker Ø32 vid 6 bar, och vad drar den i luft? Samma modell som
 * cylinderräknaren och maskinbyggaren (cylinderkalkyl.ts).
 *
 * Visas bara när underlaget räcker. Kontrollerat mot tillverkarnas egna
 * katalogvärden 2027-01-01: kvoten är 1,00 mot SMC (CQ2, CJ1) och inom 3 % för
 * alla dubbelverkande cylindrar med en kolv. Därför INTE för
 *   - enkelverkande (fjädern tar en del av kraften),
 *   - släden och dubbelcylindrar (MXS har två kolvar: dubbla kraften),
 *   - serier med flera borrningar,
 *   - en artikel vars eget katalogvärde säger något annat än formeln.
 */
import { rakna, standardKolvstang } from "./cylinderkalkyl.ts";
import { borrningar, cylindergrupp } from "./likvardiga.ts";
import type { ProductRow } from "./types";

export interface Kraftrad { bar: number; utN: number; inN: number | null; anvandbarUtN: number }

export interface Cylinderfakta {
  borrMm: number;
  slagMm: number | null;
  kolvstangMm: number | null;
  rader: Kraftrad[];
  /** Normalliter per dubbelslag vid 6 bar, null utan eget slag. */
  nlPerDubbelslag: number | null;
  /** Last som användbar kraft ut klarar lodrätt vid 6 bar, med säkerhetsfaktor 2. */
  lodrattKg: number;
}

const TRYCK = [4, 6, 8, 10];
const TILLATNA = new Set(["rund", "profil", "kompakt", "kortslag", "stanglos", "stift"]);

function tal(v: unknown): number | null {
  const s = String(v ?? "").trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** Högsta tryck i bar, eller null när värdet inte går att läsa säkert. */
function maxtryck(p: ProductRow): number | null {
  const s = p.specs?.max_pressure;
  if (!s) return null;
  const v = String(s.value).replace(",", ".");
  const t = tal(v) ?? tal(v.replace(/\s*bar$/i, ""));
  if (t === null) return null;
  const enhet = `${s.unit ?? ""} ${v}`.toLowerCase();
  if (enhet.includes("mpa")) return t * 10;
  return enhet.includes("bar") || !s.unit ? t : null;
}

export function cylinderfakta(p: ProductRow): Cylinderfakta | null {
  if (p.category?.slug !== "cylinder") return null;
  const verkan = String(p.specs?.mode_of_operation?.value ?? "").toLowerCase();
  const dubbel = /double-acting|dubbelverkande/.test(verkan);
  if (!dubbel || /single|enkel|tandem/.test(verkan)) return null;

  const g = cylindergrupp(p);
  if (!g || !TILLATNA.has(g.grupp)) return null;

  const b = borrningar(p.specs?.bore_mm?.value);
  if (b.enstaka.length !== 1 || b.intervall.length > 0) return null;
  const borrMm = b.enstaka[0];

  const teoretisk6 = Math.PI / 4 * borrMm * borrMm * 0.6;
  const egen6 = tal(p.specs?.piston_force_6bar_N?.value);
  if (egen6 !== null && Math.abs(egen6 / teoretisk6 - 1) > 0.03) return null;

  // Kolvstången bara där standarden bestämmer den. En kolvstångslös har samma
  // area åt båda hållen.
  const stanglos = g.grupp === "stanglos";
  const kolvstangMm = stanglos ? 0 : g.standard === "ISO 6432" || g.standard === "ISO 15552" ? standardKolvstang(borrMm) : null;

  const slagMm = tal(p.specs?.stroke_mm?.value);
  const max = maxtryck(p);
  const bar = TRYCK.filter((t) => max === null ? t <= 6 : t <= max);
  if (bar.length === 0) return null;

  const vid = (t: number, slag: number) => rakna({
    borrMm, tryckBar: t, slagMm: slag, cyklerPerMin: 0, lastKg: 0, kolvstangMm: kolvstangMm ?? 0,
  });
  const vid6 = vid(6, slagMm ?? 0);
  return {
    borrMm, slagMm,
    kolvstangMm: stanglos ? null : kolvstangMm,
    rader: bar.map((t) => {
      const r = vid(t, 0);
      return { bar: t, utN: r.teoretiskUtN, inN: kolvstangMm === null ? null : r.teoretiskInN, anvandbarUtN: r.anvandbarUtN };
    }),
    nlPerDubbelslag: slagMm && kolvstangMm !== null ? vid6.nlPerCykel : null,
    lodrattKg: vid6.anvandbarUtN / (9.81 * 2),
  };
}
