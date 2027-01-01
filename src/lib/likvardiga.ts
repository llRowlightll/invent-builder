/**
 * Likvärdiga cylindrar i andra fabrikat -- rutan "Jämför" på produktsidan.
 *
 * Varför egen logik: get_similar_products() tar samma kategori och borrning
 * inom ±10 %, och sidan skrev "Samma borrning och slaglängd" så fort båda
 * värdena FANNS -- inte när de var lika. En Festo DSNU Ø8 (ISO 6432) fick
 * därför SMC MXS, ett slidbord, som "samma borrning och slaglängd"
 * (granskning 2026-11-11). Ett slidbord är ingen rundcylinder, och en
 * konstruktör som ser det slutar lita på resten av sidan.
 *
 * Regeln här:
 *  1. Samma cylindergrupp (rund, profil, kompakt, kolvstångslös, styrd ...),
 *     läst ur standard, cylindertyp och namn. Okänd grupp = inga påståenden.
 *  2. Borrningen ska finnas hos kandidaten -- exakt, i dess lista eller inom
 *     dess intervall. Närliggande räcker inte: kraften skalar med diametern
 *     i kvadrat.
 *  3. Etiketten säger bara det som stämmer: samma standard bara när båda
 *     har den, "samma borrning" bara när den är lika, annars "finns i".
 *     Slaglängd nämns bara när båda är enskilda artiklar med samma slag --
 *     familjerader anger största slag, inte ett slag. Bland lika bra träffar i
 *     samma serie går närmaste slag först: den som byter en Ø32 × 100 vill se
 *     en Ø32 × 100, inte seriens första (2027-01-01).
 */
import { oversatt } from "./oversatt.ts";
import { arFamiljepost } from "./serie.ts";
import type { ProductRow } from "./types";

/** Samma text på sajtens fyra språk. */
type Sprak = Record<"sv" | "en" | "de" | "es", string>;
const SPRAK = ["sv", "en", "de", "es"] as const;

export type Cylindergrupp =
  | "rund" | "profil" | "kompakt" | "stanglos" | "styrd" | "slid"
  | "kortslag" | "stift" | "dubbel" | "ventil" | "platt" | "patron";

const GRUPPNAMN: Record<Cylindergrupp, [string, string]> = {
  rund: ["Rundcylinder", "Round cylinder"],
  profil: ["Profilcylinder", "Profile cylinder"],
  kompakt: ["Kompaktcylinder", "Compact cylinder"],
  stanglos: ["Kolvstångslös cylinder", "Rodless cylinder"],
  styrd: ["Styrd cylinder", "Guided cylinder"],
  slid: ["Släde", "Slide"],
  kortslag: ["Kortslagscylinder", "Short-stroke cylinder"],
  stift: ["Stiftcylinder", "Pin cylinder"],
  dubbel: ["Dubbelcylinder", "Twin cylinder"],
  ventil: ["Cylinder med ventil", "Cylinder with valve"],
  platt: ["Plattcylinder", "Flat cylinder"],
  patron: ["Patroncylinder", "Cartridge cylinder"],
};

export function gruppnamn(g: Cylindergrupp, locale: string): string {
  return oversatt(locale, ...GRUPPNAMN[g]);
}

/** ISO-standarden i ett fritt värde ("ISO 15552 / VDMA", "ISO 6432 (Ø8–25)"). */
export function cylinderstandard(v: string | undefined | null): string | null {
  const s = String(v ?? "");
  if (/6432/.test(s)) return "ISO 6432";
  if (/15552|6431|vdma/i.test(s)) return "ISO 15552";
  if (/21287/.test(s)) return "ISO 21287";
  return null;
}

// Ordningen spelar roll: "Rodless cylinder, ball rail guide" är kolvstångslös,
// inte styrd; "Guided Slide Table" (SMC MGP) är en styrd cylinder, inte en
// släde; "Linear Slide" (Metal Work S11) är en släde, inte en dubbelcylinder.
const REGLER: [RegExp, Cylindergrupp][] = [
  [/\bpin cylinder|stiftcylinder/i, "stift"],
  [/rodless|kolvstångslös|stånglös|band cylinder|linear drive|linjärenhet|magnetically coupled|strip seal|carriage/i, "stanglos"],
  [/guided|guide cylinder|guide rods|styrd/i, "styrd"],
  [/slide|släde|slid/i, "slid"],
  [/twin cylinder|dubbelcylinder/i, "dubbel"],
  [/short.?stroke|kortslag/i, "kortslag"],
  [/integrated valve|inbyggd .{0,30}ventil/i, "ventil"],
  [/compact|kompakt/i, "kompakt"],
  [/tie.?rod|dragstång|large bore|stor borrning/i, "profil"],
  [/\bround|\brund|mini cylinder/i, "rund"],
  [/\bflat\b|plattcylinder/i, "platt"],
  [/cartridge|patron/i, "patron"],
];

export function cylindergrupp(p: Pick<ProductRow, "name" | "name_en" | "description" | "specs">): {
  grupp: Cylindergrupp;
  standard: string | null;
} | null {
  const standard = cylinderstandard(p.specs?.standard?.value);
  if (standard === "ISO 6432") return { grupp: "rund", standard };
  if (standard === "ISO 15552") return { grupp: "profil", standard };
  if (standard === "ISO 21287") return { grupp: "kompakt", standard };
  // Namn och cylindertyp först; beskrivningens första mening bara som
  // reserv -- "mycket kompakt" längre ner i en text säger inget om typen.
  const huvud = [p.name, p.name_en, p.specs?.cylinder_type?.value].filter(Boolean).join(" ");
  const reserv = String(p.description ?? "").split(/[.!?]\s/)[0];
  for (const text of [huvud, reserv]) {
    for (const [re, g] of REGLER) if (re.test(text)) return { grupp: g, standard: null };
  }
  return null;
}

export interface Borrningar {
  enstaka: number[];
  intervall: [number, number][];
}

/** Läser "8", "8,10,12", "12–200", "8–25 (STD); 16–25 (TP twin-rod)". */
export function borrningar(v: string | undefined | null): Borrningar {
  // Parentesen förklarar ("round barrel from 160", "Series 3"): inga borrningar.
  const s = String(v ?? "").replace(/\([^)]*\)/g, "").replace(/ø|Ø/g, "");
  const ut: Borrningar = { enstaka: [], intervall: [] };
  const re = /(\d+(?:\.\d+)?)\s*(?:–|-|—|\.\.\.?|…)\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)/g;
  for (const m of s.matchAll(re)) {
    if (m[1] && m[2]) {
      const a = Number(m[1]), b = Number(m[2]);
      if (a < b) ut.intervall.push([a, b]);
      else ut.enstaka.push(a);
    } else if (m[3]) ut.enstaka.push(Number(m[3]));
  }
  return ut;
}

/** Finns borrningen d i värdet -- exakt, i listan eller inom intervallet? */
export function harBorrning(v: string | undefined | null, d: number): boolean {
  return rymmer(borrningar(v), d) !== null;
}

function antal(b: Borrningar) {
  return b.enstaka.length + b.intervall.length;
}

/** 0 = exakt samma enstaka borrning, 1 = i listan, 2 = inom intervallet, null = finns inte. */
function rymmer(kand: Borrningar, d: number): 0 | 1 | 2 | null {
  if (kand.enstaka.includes(d)) return kand.enstaka.length === 1 && kand.intervall.length === 0 ? 0 : 1;
  if (kand.intervall.some(([a, b]) => d >= a && d <= b)) return 2;
  return null;
}

function overlappar(a: Borrningar, b: Borrningar): boolean {
  const punkter = [...a.enstaka, ...a.intervall.flat()];
  if (punkter.some((d) => rymmer(b, d) !== null)) return true;
  return [...b.enstaka, ...b.intervall.flat()].some((d) => rymmer(a, d) !== null);
}

export function borrText(b: Borrningar): string {
  // En lång storlekslista blir ett spann: "Ø12–125", inte elva tal.
  if (b.enstaka.length > 4 && b.intervall.length === 0) {
    return `Ø${Math.min(...b.enstaka)}–${Math.max(...b.enstaka)}`;
  }
  const delar = [
    // Ett spann som ryms i ett annat säger inget nytt: "32–320, 32–125" är 32–320.
    ...b.intervall
      .filter(([x, y], i) => !b.intervall.some(([v, w], j) => j !== i && v <= x && w >= y && (w - v > y - x || j < i)))
      .map(([x, y]) => `${x}–${y}`),
    ...(b.enstaka.length ? [b.enstaka.join(", ")] : []),
  ];
  return `Ø${delar.join(", ")}`;
}

export interface Likvardig {
  p: ProductRow;
  etikett: Sprak;
}

/** Artikelns eget slag i mm, eller null för en serie eller ett oklart värde. */
function egetSlag(p: ProductRow): number | null {
  const v = String(p.specs?.stroke_mm?.value ?? "").trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(v) && !arFamiljepost(p) ? Number(v) : null;
}

/**
 * Likvärdiga cylindrar i andra fabrikat, bäst först, högst två per fabrikat
 * och en per familj.
 * null = produkten är ingen cylinder vi kan typa -- anroparen får då visa
 * sina övriga alternativ utan typpåstående.
 */
export function likvardigaCylindrar(produkt: ProductRow, katalog: ProductRow[], max = 6): Likvardig[] | null {
  if (produkt.category?.slug !== "cylinder") return null;
  const egen = cylindergrupp(produkt);
  if (!egen) return null;
  const egnaBorr = borrningar(produkt.specs?.bore_mm?.value);
  const enBorrning = egnaBorr.enstaka.length === 1 && egnaBorr.intervall.length === 0 ? egnaBorr.enstaka[0] : null;

  const slag = egetSlag(produkt);
  const traffar: { p: ProductRow; poang: number; slagavstand: number; etikett: Sprak }[] = [];
  for (const k of katalog) {
    if (k.id === produkt.id || k.category?.slug !== "cylinder") continue;
    if (k.brand?.slug === produkt.brand?.slug) continue;
    const g = cylindergrupp(k);
    if (!g || g.grupp !== egen.grupp) continue;
    const kb = borrningar(k.specs?.bore_mm?.value);

    let borrPoang = 3;
    let borr: Sprak | null = null;
    if (antal(egnaBorr) > 0) {
      if (antal(kb) === 0) continue; // kan inte påstå något om storleken
      if (enBorrning !== null) {
        const r = rymmer(kb, enBorrning);
        if (r === null) continue;
        borrPoang = r;
        borr = r === 0
          ? { sv: `samma borrning Ø${enBorrning}`, en: `same bore Ø${enBorrning}`, de: `gleicher Kolbendurchmesser Ø${enBorrning}`, es: `mismo diámetro Ø${enBorrning}` }
          : { sv: `finns i Ø${enBorrning}`, en: `available in Ø${enBorrning}`, de: `erhältlich in Ø${enBorrning}`, es: `disponible en Ø${enBorrning}` };
      } else {
        if (!overlappar(egnaBorr, kb)) continue;
        // En familj jämförs helst med en familj, inte med en enstaka storlek.
        borrPoang = antal(kb) > 1 || kb.intervall.length > 0 ? 3 : 4;
        const t = borrText(kb);
        borr = { sv: `storlekar ${t}`, en: `sizes ${t}`, de: `Größen ${t}`, es: `tamaños ${t}` };
      }
    }

    const sammaStd = !!egen.standard && egen.standard === g.standard;
    const std = egen.standard;
    const typ: Sprak = sammaStd
      ? { sv: `Samma standard (${std})`, en: `Same standard (${std})`, de: `Gleiche Norm (${std})`, es: `Misma norma (${std})` }
      : Object.fromEntries(SPRAK.map((l) => [l, gruppnamn(egen.grupp, l)])) as Sprak;
    const ks = slag === null ? null : egetSlag(k);
    const sammaSlag: Sprak | null = slag !== null && ks === slag && borr
      ? { sv: `samma slag ${slag} mm`, en: `same stroke ${slag} mm`, de: `gleicher Hub ${slag} mm`, es: `misma carrera ${slag} mm` }
      : null;
    traffar.push({
      p: k,
      poang: (sammaStd ? 0 : 10) + borrPoang,
      slagavstand: slag === null || ks === null ? 0 : Math.abs(ks - slag),
      etikett: Object.fromEntries(SPRAK.map((l) => [l, [typ[l], borr?.[l], sammaSlag?.[l]].filter(Boolean).join(", ")])) as Sprak,
    });
  }

  traffar.sort((a, b) => a.poang - b.poang || a.slagavstand - b.slagavstand || a.p.sku.localeCompare(b.p.sku));
  const perFabrikat = new Map<string, number>();
  const sedda = new Set<string>();
  const ut: Likvardig[] = [];
  for (const t of traffar) {
    // En rad per familj: 93 KPZ-rader skiljer sig bara i slag.
    const familj = `${t.p.brand.slug}|${(t.p.family ?? t.p.sku).toLowerCase()}`;
    if (sedda.has(familj)) continue;
    const n = perFabrikat.get(t.p.brand.slug) ?? 0;
    if (n >= 2) continue;
    sedda.add(familj);
    perFabrikat.set(t.p.brand.slug, n + 1);
    ut.push({ p: t.p, etikett: t.etikett });
    if (ut.length >= max) break;
  }
  return ut;
}

/**
 * Etikett för alternativ som inte är cylindrar (gripdon m.fl. från
 * get_similar_products): "samma borrning" bara när den är lika.
 */
export function borrEtikett(produkt: ProductRow, kand: ProductRow, locale: string): string | null {
  const a = borrningar(produkt.specs?.bore_mm?.value);
  const b = borrningar(kand.specs?.bore_mm?.value);
  if (a.enstaka.length !== 1 || antal(a) !== 1 || antal(b) === 0) return null;
  const d = a.enstaka[0];
  const r = rymmer(b, d);
  if (r === 0) return oversatt(locale, "Samma borrning Ø{0}", "Same bore Ø{0}", [d]);
  if (r !== null) return oversatt(locale, "Finns i Ø{0}", "Available in Ø{0}", [d]);
  return oversatt(locale, "Närliggande storlek {0} — jämför", "Nearby size {0} — compare", [borrText(b)]);
}

/**
 * Raden som står för sin familj och storlek på motsvarighetssidorna. 93
 * KPZ-rader skiljer sig bara i slag och har samma motsvarigheter; utan en
 * representant blir det 93 likadana sidor. Seriens egen rad (sku:n slutar
 * på familjenamnet) går först, annars den lägsta sku:n.
 */
export function motsvarighetsrepresentant(produkt: ProductRow, katalog: ProductRow[]): ProductRow {
  const b = borrningar(produkt.specs?.bore_mm?.value);
  const borr = b.enstaka.length === 1 && b.intervall.length === 0 ? String(b.enstaka[0]) : (produkt.specs?.bore_mm?.value ?? "");
  const familj = (produkt.family ?? "").toLowerCase();
  if (!familj) return produkt;
  const nyckel = (p: ProductRow) => {
    const pb = borrningar(p.specs?.bore_mm?.value);
    const d = pb.enstaka.length === 1 && pb.intervall.length === 0 ? String(pb.enstaka[0]) : (p.specs?.bore_mm?.value ?? "");
    return `${p.brand?.slug}|${(p.family ?? "").toLowerCase()}|${d}`;
  };
  const egen = `${produkt.brand?.slug}|${familj}|${borr}`;
  const syskon = katalog.filter((p) => p.category?.slug === "cylinder" && nyckel(p) === egen);
  if (syskon.length <= 1) return produkt;
  // "FESTO-DSNU", inte "FESTO-DSNU-10" (en storlek) eller "0822390000".
  const serie = syskon.find((p) => p.sku.toLowerCase() === familj || p.sku.toLowerCase().endsWith(`-${familj}`));
  return serie ?? syskon.reduce((a, c) => (c.sku.localeCompare(a.sku) < 0 ? c : a));
}
