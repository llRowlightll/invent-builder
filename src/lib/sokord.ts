/**
 * Fritextsökningen i katalogen: varje ord i frågan ska finnas, och svenska
 * fackord matchar även katalogens engelska benämningar.
 *
 * Hittat 2026-10-02: sökningen krävde att HELA frågan fanns som en
 * sammanhängande sträng. "cylinder Ø40" fungerade av en slump -- namnen
 * innehåller just den följden -- medan "vakuum sugkopp" gav 0 av 846 och
 * "magnetventil 5/2" gav 2. Alla åtta sugkoppar heter "Suction Pad" eller
 * "Vacuum Cup", och sajten ber kunden skriva på svenska.
 */

/** Svenskt fackord -> ord som räknas som träff. Allt i gemener. */
const SYNONYMER: Record<string, string[]> = {
  sugkopp: ["sugkopp", "suction", "vacuum cup", "vacuum pad", "suction cup", "suction pad"],
  sugkoppar: ["sugkopp", "suction", "vacuum cup", "vacuum pad"],
  vakuum: ["vakuum", "vacuum", "ejector", "ejektor"],
  ejektor: ["ejektor", "ejector"],
  ventil: ["ventil", "valve"],
  ventiler: ["ventil", "valve"],
  magnetventil: ["magnetventil", "solenoid", "valve", "ventil"],
  ventilterminal: ["ventilterminal", "ventilö", "valve terminal", "manifold"],
  ventilö: ["ventilö", "ventilterminal", "valve terminal", "manifold"],
  backventil: ["backventil", "backslagsventil", "check valve", "non-return"],
  backslagsventil: ["backslagsventil", "backventil", "check valve", "non-return", "load-holding"],
  strypbackventil: ["strypbackventil", "flow control", "one-way flow", "grla", "flödesreglering"],
  cylinder: ["cylinder", "cylindrar", "zylinder"],
  cylindrar: ["cylinder", "zylinder"],
  luftcylinder: ["cylinder", "zylinder"],
  luftcylindrar: ["cylinder", "zylinder"],
  tryckluftscylinder: ["cylinder", "zylinder"],
  tryckluftscylindrar: ["cylinder", "zylinder"],
  pneumatikcylinder: ["cylinder", "zylinder"],
  pneumatikcylindrar: ["cylinder", "zylinder"],
  kompaktcylindrar: ["kompaktcylinder", "compact cylinder", "compact"],
  rundcylindrar: ["rundcylinder", "round cylinder", "round body", "iso 6432"],
  minicylinder: ["minicylinder", "rundcylinder", "round cylinder", "iso 6432"],
  slid: ["släde", "slidbord", "slide"],
  slidbord: ["släde", "slidbord", "slide"],
  kompaktcylinder: ["kompaktcylinder", "compact cylinder", "compact"],
  rundcylinder: ["rundcylinder", "round cylinder", "round body", "iso 6432"],
  kolvstångslös: ["kolvstångslös", "rodless"],
  elcylinder: ["elcylinder", "electric cylinder", "electric actuator"],
  linjärmodul: ["linjärmodul", "linear module", "linear axis"],
  vridenhet: ["vridenhet", "rotary", "swivel"],
  vridcylinder: ["vridenhet", "vriddon", "rotary", "swivel"],
  vriddon: ["vriddon", "vridenhet", "rotary", "swivel"],
  gaffelhuvud: ["gaffelhuvud", "gaffel", "clevis"],
  gaffelfäste: ["gaffelfäste", "gaffel", "clevis"],
  gripdon: ["gripdon", "gripper", "gripklo"],
  gripklo: ["gripklo", "gripper", "gripdon"],
  slang: ["slang", "tube", "tubing", "hose"],
  luftslang: ["slang", "tube", "tubing", "hose"],
  tryckluftsslang: ["slang", "tube", "tubing", "hose"],
  pneumatikslang: ["slang", "tube", "tubing", "hose"],
  strypventil: ["strypventil", "strypbackventil", "frånluftsstrypning", "flow control", "speed controller", "grla"],
  magnetbrytare: ["givare", "sensor", "switch", "proximity"],
  reedgivare: ["reedgivare", "reed"],
  lägesgivare: ["givare", "sensor", "switch", "proximity"],
  filterregulator: ["filterregulator", "filter regulator", "filter-regulator"],
  vattenavskiljare: ["filter", "vattenavskiljare"],
  dimsmörjare: ["dimsmörjare", "smörjare", "lubricator"],
  koppling: ["koppling", "fitting", "push-in", "connector"],
  kopplingar: ["koppling", "fitting", "push-in"],
  snabbkoppling: ["snabbkoppling", "quick coupling", "push-in", "fitting"],
  ljuddämpare: ["ljuddämpare", "silencer", "muffler"],
  stötdämpare: ["stötdämpare", "shock absorber"],
  givare: ["givare", "sensor", "switch", "proximity"],
  cylindergivare: ["cylindergivare", "proximity", "sensor", "switch"],
  fäste: ["fäste", "mount", "bracket", "foot", "flange", "clevis"],
  tätningssats: ["tätningssats", "seal kit", "tätning"],
  regulator: ["regulator", "tryckregulator", "reducering", "pressure regulator"],
  tryckregulator: ["tryckregulator", "regulator", "pressure regulator"],
  filter: ["filter"],
  luftberedning: ["luftberedning", "frl", "air preparation", "filter", "regulator"],
  servomotor: ["servomotor", "servo motor"],
  servodrivare: ["servodrivare", "servo drive", "drive"],
  stångbroms: ["stångbroms", "rod lock", "clamping unit", "klämenhet"],
  // Rexroths pneumatik heter AVENTICS sedan 2014. Inköpare har det gamla
  // namnet i sina listor, och "Rexroth PRA" ska fortfarande hitta PRA.
  rexroth: ["rexroth", "aventics"],
  bosch: ["bosch", "aventics"],
};

/** Ord som inte säger vad artikeln är: köpord, småord och "pneumatisk", som nästan allt här är. */
const UTFYLLNAD = new Set([
  "mm", "med", "och", "till", "för", "av", "i", "en", "ett", "st",
  "pneumatisk", "pneumatiska", "pneumatiskt", "pneumatik", "tryckluft",
  "köp", "köpa", "pris", "priser", "beställ", "beställa", "billig", "billigt",
  "with", "and", "for", "buy", "price", "mit", "und", "für", "kaufen", "preis", "con", "para", "de", "comprar", "precio",
]);

export function matcharFraga(hostack: string, fraga: string): boolean {
  const text = hostack.toLowerCase();
  const alla = fraga.toLowerCase().split(/\s+/).filter(Boolean);
  // "pneumatikcylinder pris", "givare till cylinder".
  const utan = alla.filter((o) => !UTFYLLNAD.has(o));
  const ord = utan.length > 0 ? utan : alla;
  if (ord.length === 0) return true;
  return ord.every((o) => (SYNONYMER[o] ?? [o]).some((alt) => text.includes(alt)));
}

/** Borrningar enligt ISO 3320, de som ett löst tal kan vara. */
const BORRNINGAR = new Set([6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320]);
const SLAG = "slag(?:längd)?|stroke|hub|carrera";
const BORR = "borrning|borr|diameter|kolvdiameter|bore|kolben-?ø|diámetro";

export interface Matt { borr: number | null; slag: number | null; /** Frågan utan mått och utfyllnad. */ rest: string }

/**
 * Borrning och slag ur en cylinderfråga, så som de skrivs:
 * "32x100", "Ø50 slag 200", "50 mm slag 200", "cp96 32 100".
 *
 * 2027-01-01: "luftcylinder 50 mm slag 200" gav 0 av 1 145, fast katalogen har
 * sådana cylindrar -- varje tal krävdes som text i beskrivningen.
 */
export function tolkaMatt(fraga: string): Matt | null {
  let s = ` ${fraga.toLowerCase().replace(/,(?=\s|$)/g, " ").replace(/\s+/g, " ")} `;
  let borr: number | null = null, slag: number | null = null;
  const ta = (re: RegExp, f: (m: RegExpMatchArray) => void) => {
    const m = s.match(re);
    if (m) { f(m); s = s.replace(m[0], " "); }
  };
  // Gängor ("M10x1,25") och slangmått ("4x0,75") är inga cylindermått.
  ta(/(?<![\w.,/-])ø?\s?(\d{1,3})\s?(?:mm\s?)?[x×*]\s?(\d{1,4})(?:\s?mm)?(?![\w.,/-])/, (m) => { borr = Number(m[1]); slag = Number(m[2]); });
  if (slag === null) ta(new RegExp(`(?:${SLAG})\\s?(\\d{1,4})(?:\\s?mm)?(?![\\w.,/])`), (m) => { slag = Number(m[1]); });
  if (slag === null) ta(new RegExp(`(?<![\\w.,/-])(\\d{1,4})\\s?(?:mm\\s?)?(?:${SLAG})(?![\\wåäö])`), (m) => { slag = Number(m[1]); });
  if (borr === null) ta(new RegExp(`(?:ø|${BORR})\\s?(\\d{1,3})(?:\\s?mm)?(?![\\w.,/])`), (m) => { borr = Number(m[1]); });
  if (borr === null) ta(new RegExp(`(?<![\\w.,/-])(\\d{1,3})\\s?(?:mm\\s?)?(?:${BORR})(?![\\wåäö])`), (m) => { borr = Number(m[1]); });
  // Lösa tal: det första är borrningen om det är en, nästa slaget.
  const losa = [...s.matchAll(/(?<![\w.,/-])(\d{1,4})(?:\s?mm)?(?![\w.,/-])/g)];
  for (const m of losa) {
    const n = Number(m[1]);
    if (borr === null && BORRNINGAR.has(n)) borr = n;
    else if (slag === null && borr !== null) slag = n;
    else continue;
    s = s.replace(m[0], " ");
  }
  if (borr === null && slag === null) return null;
  const rest = s.split(/\s+/).filter((o) => o && !UTFYLLNAD.has(o)).join(" ");
  return { borr, slag, rest };
}

type Artikel = { category: { slug: string }; specs?: Record<string, { value: unknown } | undefined>; arSerie: boolean };

/**
 * Som matcharFraga, men för en cylinder räcker det att måtten stämmer mot
 * artikelns egna uppgifter. En serie räknas när storleken finns i den och
 * slaget ryms; en enskild artikel måste ha precis det slaget.
 */
export function matcharArtikel(hostack: string, fraga: string, p: Artikel, harBorrning: (v: string, d: number) => boolean): boolean {
  const m = tolkaMatt(fraga);
  // "slang 6x4": ytter- och innerdiameter, eller godstjockleken ("6x1").
  if (m && p.category.slug === "tubing" && m.borr !== null && m.slag !== null) {
    const ut = Number(p.specs?.tube_od_mm?.value ?? p.specs?.outer_diameter_mm?.value), inne = Number(p.specs?.inner_diameter_mm?.value);
    return ut === m.borr && (inne === m.slag || (ut - inne) / 2 === m.slag) && (m.rest === "" || matcharFraga(hostack, m.rest));
  }
  // Står både borrning och slag i frågan ska båda stämma: "cp96 32 100" är
  // inte CP96SDB100-320C, fast siffrorna finns i numret.
  const bada = p.category.slug === "cylinder" && m !== null && m.borr !== null && m.slag !== null;
  if (!bada && matcharFraga(hostack, fraga)) return true;
  if (p.category.slug !== "cylinder" || !m) return false;
  if (m.borr !== null && !harBorrning(String(p.specs?.bore_mm?.value ?? ""), m.borr)) return false;
  if (m.slag !== null) {
    const tal = (String(p.specs?.stroke_mm?.value ?? "").match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(",", ".")));
    if (tal.length === 0) return false;
    if (p.arSerie ? Math.max(...tal) < m.slag : !tal.includes(m.slag)) return false;
  }
  return m.rest === "" || matcharFraga(hostack, m.rest);
}

/**
 * Hur väl en träff svarar mot frågan, lägst först: artikelnumret självt, sedan
 * träff i namn och kategori, sedan serier som måttet ryms i, sist det som bara
 * nämner orden i beskrivningen. "slidbord" visade förut ett gripdon överst.
 */
export function relevans(huvud: string, fraga: string, p: Artikel & { sku: string }, harBorrning: (v: string, d: number) => boolean): number {
  const kod = fraga.trim().toUpperCase();
  if (p.sku.toUpperCase() === kod || p.sku.toUpperCase().replace(/^(SMC|FESTO|FE)-/, "") === kod) return 0;
  if (!matcharArtikel(huvud, fraga, p, harBorrning)) return 3;
  return p.arSerie && tolkaMatt(fraga) ? 2 : 1;
}
