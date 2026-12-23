// ─────────────────────────────────────────────────────────────────────────────
// scoring.ts — product classification, scoring and ranking (pure, no I/O).
//
// Extracted from index.ts so the deterministic ranking logic can be unit-tested
// (see scoring.test.ts) without starting the Deno.serve HTTP entrypoint.
// Nothing here performs network or env access — keep it that way.
//
// v51 — Stroke-qualification hardening:
//   • isAccessory(): distinguishes genuine accessories (sensors/fittings/valves)
//     from STROKELESS ACTUATOR FAMILIES (a cylinder/electric series sold across a
//     stroke RANGE). The old code treated "no parseable stroke" as "harmless
//     accessory", which let a strokeless cylinder family bypass the precision /
//     pneumatic / washdown gates and silently qualify for ANY required stroke.
//   • rankActuators(): tiers candidates so a configurable family NEVER outranks a
//     concrete-stroke product that meets the requirement; families are surfaced
//     but clearly below concrete matches (labelled "configure stroke at order" by
//     the caller).
// ─────────────────────────────────────────────────────────────────────────────

export interface CatalogProduct {
  sku: string; name: string; category: string; brand: string;
  key_specs: Record<string, unknown>; purchase_price?: number;
}

export interface ScoringCtx {
  requiredStroke: number;
  minBoreMm: number;       // minimum bore from load calculation (0 = unknown)
  // Force the load actually demands, incl. safety factor (0 = unknown). The
  // bore check below only works for pneumatics -- an electric actuator has no
  // bore, so before this existed nothing checked an electric candidate's force
  // against the load at all. See the fallback in scoreProduct().
  requiredForceN?: number;
  isHighPrecision: boolean;
  isHighSpeed: boolean;
  // Precisionskravet i mm och farten i m/s, 0 = okänt. Med dem jämförs en
  // axels egen repeterbarhet mot kravet i stället för en regel per drivtyp.
  precisionMm?: number;
  speedMs?: number;
  isVertical: boolean;
  isWashdown: boolean;
  isAtex: boolean;
  // Brand names the customer explicitly asked for (already lowercased), e.g.
  // ["festo", "smc"] from "jag vill ha exempel för festo och smc". A soft
  // preference, not a filter — a customer's stated brand is a commercial
  // choice, not a physical/safety requirement, so it must never be able to
  // push out the only product that actually fits (unlike e.g. isAtex, which
  // hard-excludes). Absent/empty = no preference, scoring unaffected.
  preferredBrands?: string[];
  // Borrningen kunden skrev (Ø32) eller som en orderkod gav, 0 = ingen. En
  // familj poängsätts i den storlek den skulle beställas i -- inte i spannets
  // max, som normalizeKeySpecs lägger i bore_mm för urvalet.
  explicitBoreMm?: number;
  // Livsmedel: en rad med uttryckligt stöd i datan (FDA, NSF H1, EHEDG,
  // hygienisk konstruktion) ska gå före en som bara är korrosionsbeständig.
  isFood?: boolean;
  // Cylinderstandarden kunden bad om ("ISO 15552"), null = ingen. Ett krav,
  // inte en smakfråga: infästning och mått följer standarden, och en styrd
  // enhet byggd på en ISO-cylinder passar inte i en ISO 15552-infästning.
  begardStandard?: string | null;
  // Kunden bad själv om en styrd enhet, släde eller kolvstångslös -- då är
  // enhetstypen ingen avvikelse, bara standardnumret jämförs.
  enhetBegard?: boolean;
  // Familjen i en uppslagen orderkod ("DSNU" ur DSNU-25-100-PPV-A). Samma
  // familj går före en annan: "Ersatz für DSNU-25" gav CRDSNU först
  // (nattestet 2026-11-19).
  kodFamilj?: string | null;
}

/** Catalog categories whose products ARE primary linear/rotary actuators.
 *  Anything else (sensor, fitting, valve, frl, cable, mounting, vacuum, gripper,
 *  shock-absorber, check-valve, valve-terminal …) is a support item. */
const ACTUATOR_CATEGORIES = new Set([
  "cylinder", "electric-actuator", "linear-module", "rotary-actuator",
]);

/**
 * True for non-actuator catalog items (sensors, fittings, valves, FRL, cables,
 * mountings, grippers, vacuum). These legitimately have no stroke and must
 * bypass actuator-suitability filters (precision / pneumatic / washdown).
 *
 * IMPORTANT: a strokeless CYLINDER / actuator-category product is NOT an
 * accessory — it is a configurable product FAMILY and must still be gated.
 */
export function isAccessory(p: CatalogProduct): boolean {
  return !ACTUATOR_CATEGORIES.has(p.category);
}

/**
 * v38: Normalize raw key_specs from the RPC into consistent keys:
 *   stroke_mm (numeric string), bore_mm (numeric string), force_n (numeric string).
 * Also computes force_n from bore_mm × 6 bar if missing.
 * Sets is_family=true when product covers a range (stroke_range) rather than a fixed value.
 */
export function normalizeKeySpecs(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };

  // ── Stroke ─────────────────────────────────────────────────────────────────
  // Canonical output key: stroke_mm (max value as "NNN mm")
  if (!out.stroke_mm) {
    for (const k of ["stroke_max", "max_stroke_mm", "max_stroke"]) {
      if (raw[k] != null) { out.stroke_mm = raw[k]; delete out[k]; break; }
    }
  }
  if (!out.stroke_mm && raw.stroke_range) {
    const m = String(raw.stroke_range).match(/(\d+(?:[.,]\d+)?)[–—\-](\d+(?:[.,]\d+)?)/);
    if (m) {
      out.stroke_mm = m[2] + " mm"; // use max of range
      out.is_family = true;         // family product — not a single orderable SKU
    } else {
      const single = parseFloat(String(raw.stroke_range));
      if (!isNaN(single)) out.stroke_mm = single + " mm";
    }
  }
  // Strip " mm" suffix so parseFloat works cleanly downstream
  if (typeof out.stroke_mm === "string") {
    // Ett spann i stroke_mm ("25–300 mm (standard); tillverkas 5–1000 mm")
    // lästes av parseFloat som 25: SMC-CM2 räknades som för kort för 100 mm.
    // Första ledet är standardspannet; dess max räknas, som för stroke_range.
    const huvud = out.stroke_mm.split(/[;(]/)[0];
    const spann = huvud.match(/(\d+(?:[.,]\d+)?)\s*[–—-]\s*(\d+(?:[.,]\d+)?)/);
    if (spann) {
      out.stroke_mm = parseFloat(spann[2].replace(",", ".")) + " mm";
      out.is_family = true;
    } else {
      const n = parseFloat(out.stroke_mm);
      if (!isNaN(n)) out.stroke_mm = n + " mm";
    }
  }

  // ── Bore ──────────────────────────────────────────────────────────────────
  // Canonical output key: bore_mm. For a FAMILY (comma list or range), use the MAX
  // bore for adequacy — the series can be ordered at any bore up to its max, so a
  // big-bore family (e.g. stainless DSBF Ø32–125) must qualify for high-load jobs.
  // Mirrors how stroke uses the max of its range; taking the min wrongly excluded
  // big-bore families from loads they can actually carry.
  if (!out.bore_mm) {
    for (const k of ["bore_diameter_mm", "bore_diameter"]) {
      if (raw[k] != null) { out.bore_mm = raw[k]; delete out[k]; break; }
    }
  }
  if (!out.bore_mm && raw.bore_range) { out.bore_mm = raw.bore_range; }
  if (typeof out.bore_mm === "string") {
    const nums = borrningstal(out.bore_mm);
    if (nums.length > 1) {
      // Spannet sparas. Maxvärdet nedan är till för URVALET -- räcker familjen
      // alls? -- och får aldrig visas som radens borrning. Den storlek raden
      // ska beställas i väljs av familjeborrning().
      if (out.bore_range == null) out.bore_range = out.bore_mm;
      out.bore_mm = Math.max(...nums) + " mm"; out.is_family = true;
    }
    else if (nums.length === 1) { out.bore_mm = nums[0] + " mm"; }
  }

  // ── Force ─────────────────────────────────────────────────────────────────
  // Canonical output key: force_n
  if (!out.force_n) {
    for (const k of ["piston_force_6bar_N", "thrust_force", "clamping_force", "gripping_force_N"]) {
      // Gripdonens gripkraft står kvar under sin egen nyckel: gripkraften läses
      // därifrån (gripkraftsnyckel i bom-builder.ts), aldrig ur force_n. Förut
      // försvann clamping_force (19 gripdon) och gripdonen fick "Gripkraft ej
      // angiven" och kunde aldrig väljas (2026-11-12).
      if (raw[k] != null) { out.force_n = raw[k]; if (k !== "clamping_force" && k !== "gripping_force_N") delete out[k]; break; }
    }
  }
  // Calculate from bore if still missing
  if (!out.force_n && out.bore_mm) {
    const bore = parseFloat(String(out.bore_mm));
    if (!isNaN(bore) && bore > 0) {
      const force = Math.round(Math.PI / 4 * bore * bore * 6 * 0.1); // 6 bar in N/mm²=0.6 MPa, area mm²
      out.force_n = force + " N";
    }
  }

  return out;
}

/**
 * Talen i ett borrningsvärde: "50 mm", "8–63", "12,16,20,25" eller
 * "32–320 (STD); 32–125 (Type A/3/MCR)".
 *
 * Hittat 2026-10-02: listor utan mellanslag lästes med kommat som
 * decimaltecken. "12,16,20,25,32,40,50,63" blev 12,16 · 20,25 · 32,4 · 50,63,
 * så familjens största borrning blev 50,63 i stället för 63 -- och kraften
 * räknades på en borrning som inte finns. Ett komma är ett decimaltecken bara
 * när det är ensamt och följs av en enda siffra ("2,5").
 *
 * Bara första ledet läses: efter ";" eller "(" kommer undantag för särskilda
 * utföranden, och "Type A/3" är ingen borrning.
 */
export function borrningstal(v: unknown): number[] {
  const huvud = String(v ?? "").split(/[;(]/)[0];
  const ettDecimaltal = /^\D*\d+,\d(?!\d)\D*$/.test(huvud);
  const t = ettDecimaltal ? huvud.replace(",", ".") : huvud;
  return (t.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((n) => n > 0);
}

/** Om ett borrningsvärde avser flera storlekar, alltså en familj. */
export function arBorrningsspann(v: unknown): boolean {
  return borrningstal(v).length > 1;
}

/** Standardborrningar (ISO 15552, 6432, 21287) -- storlekarna cylinderfamiljer byggs i. */
export const STANDARDBORRNINGAR: readonly number[] = [2.5, 4, 6, 8, 10, 12, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250, 320];

/**
 * Den borrning en FAMILJ ska beställas i: minsta storlek i familjen som är
 * minst minBoreMm. 0 betyder okänd -- inget krav, ingen familj, eller ett
 * krav familjen inte når -- och då ska ingen borrning påstås.
 *
 * Hittat 2026-10-02 vid inspelningen av sajttrailern: FESTO-193986 har
 * bore_mm "8–63". Alternativkortet visade Ø63 och 1 870 N (spannets max, som
 * urvalet använder) medan stycklistans stångbroms skulle beställas i Ø8
 * (spannets första tal) -- samma rad, samma sida. Lasten var 45 kg och
 * krävde Ø50. Ingen av de två siffrorna var den storlek som skulle köpas.
 *
 * Ett spann ("8–63") läses som standardstegen inom spannet plus
 * ändpunkterna (DGC och DGPL börjar på 18). En lista läses som just de
 * storlekar den räknar upp.
 */
export function familjeborrning(spann: unknown, minBoreMm: number): number {
  const tal = borrningstal(spann);
  if (tal.length < 2 || !(minBoreMm > 0)) return 0;
  const huvud = String(spann ?? "").split(/[;(]/)[0];
  const lag = Math.min(...tal), hog = Math.max(...tal);
  const storlekar = tal.length === 2 && /\d\s*[–—-]\s*\d/.test(huvud)
    ? [lag, ...STANDARDBORRNINGAR.filter((d) => d > lag && d < hog), hog]
    : [...new Set(tal)].sort((a, b) => a - b);
  return storlekar.find((d) => d >= minBoreMm) ?? 0;
}

/**
 * Kan raden beställas i borrningen d? En rad med fast borrning: bara om den
 * är just d. En familj: om spannet har den storleken.
 *
 * Hittat 2026-10-05: urvalet för en uttryckligen angiven borrning jämförde
 * bore_mm, som för en familj är spannets MAX (DSBF "32–125" → 125). Varje
 * familj som kan beställas i Ø32 föll bort, och i en livsmedelsfråga om Ø32
 * blev en enda rad kvar -- en vanlig ISO-cylinder.
 */
export function erbjuderBorrning(p: CatalogProduct, d: number): boolean {
  if (!(d > 0)) return false;
  const spann = [p.key_specs?.bore_range, p.key_specs?.bore_mm].find(arBorrningsspann);
  if (spann != null) return familjeborrning(spann, d) === d;
  return parseFloat(String(p.key_specs?.bore_mm ?? "0")) === d;
}

/** Borrningen en familj skulle beställas i för kravet, annars radens egen. */
function poangBorrning(p: CatalogProduct, kravMm: number): number {
  const spann = [p.key_specs?.bore_range, p.key_specs?.bore_mm].find(arBorrningsspann);
  const bestall = spann != null && kravMm > 0 ? familjeborrning(spann, kravMm) : 0;
  return bestall > 0 ? bestall : parseFloat(String(p.key_specs?.bore_mm ?? "0"));
}

/** Uttryckligt stöd för livsmedel i radens data -- inte bara "rostfri". */
export function harLivsmedelsstod(p: CatalogProduct): boolean {
  const t = `${p.name} ${JSON.stringify(p.key_specs ?? {})}`.toLowerCase();
  return /\bfda\b|nsf[\s-]?h1|ehedg|hygien|clean[\s-]?design|food|livsmedel/.test(t);
}

/** Teoretisk kraft vid 6 bar för en borrning, avrundad -- samma tal som
 *  normalizeKeySpecs räknar fram när katalogen saknar en kraftuppgift. */
export function kraftVid6Bar(boreMm: number): number {
  return Math.round(Math.PI / 4 * boreMm * boreMm * 6 * 0.1);
}

/** Returns true for "family" products — product families covering a range, not a specific orderable SKU. */
export function isFamilyProduct(p: CatalogProduct): boolean {
  if (p.key_specs?.is_family) return true;
  // SKU pattern: FESTO-*, SMC-*, PARKER-*, NORGREN-* (family placeholders)
  // MW-* tillkom 2026-10-05. Metal Works rader är storleksrader ("ISO 15552
  // HCR Ø32") med seriens maxslag som värde -- ingen av dem har ett slag i
  // namnet. Som konkret artikel blev MW-HCR-32 "Bästa valet" i en
  // livsmedelsfråga, med "500 mm mot 100 mm, begränsa rörelsen mekaniskt".
  if (/^(FESTO|SMC|PARKER|NORGREN|CAMOZZI|METAL[-_]WORK|MW|BOSCH)-/i.test(p.sku)) return true;
  return false;
}

export function parseStrokeFromSpecs(specs: Record<string, unknown>): number {
  for (const key of ["stroke_mm", "stroke_max", "max_stroke_mm", "max_stroke"]) {
    const v = specs[key];
    if (v != null) { const n = parseFloat(String(v)); if (!isNaN(n) && n > 0) return n; }
  }
  const rangeStr = specs["stroke_range"];
  if (rangeStr) {
    const m = String(rangeStr).match(/(\d+)[–—\-](\d+)/);
    if (m) return parseInt(m[2]);
    const single = parseFloat(String(rangeStr));
    if (!isNaN(single) && single > 0) return single;
  }
  return 0;
}

/** Returns true if a product is ball-screw driven (not belt or direct linear motor). */
export function isBallScrewProduct(p: CatalogProduct): boolean {
  const s = (p.name + " " + p.sku + " " + JSON.stringify(p.key_specs ?? {})).toLowerCase();
  return /\begsk\b|\bkulskruv\b|\bball\s*screw\b|\bspindel\b|\bspindle\b|\blead\s*screw\b|\bleadscrew\b/i.test(s);
}

/**
 * Returns true if a product is belt-driven (not ball screw, not pneumatic).
 * "Toothed belt" kändes inte igen före 2026-10-11, så Festo EGC-TB, ELGA-TB
 * och Parker HMR med rem räknades varken som rem eller kulskruv.
 */
export function isBeltDrivenProduct(p: CatalogProduct): boolean {
  const s = (p.name + " " + p.sku + " " + JSON.stringify(p.key_specs ?? {})).toLowerCase();
  return /\bkuggrem\w*|\btandrem\w*|\btoothed[\s-]?belt\b|\btiming[\s-]?belt\b|\bsynchronous[\s-]?belt\b|\b(?:elgc|egc|elga|elgr)[-.]?tb\b|\begsc\b|\bhmrb\b|\belt[-\s]driv/i.test(s);
}

/** Axelns repeterbarhet i mm ur katalogen ("±0.08", "±0,05 mm"), 0 när den saknas. */
export function repeterbarhetMm(p: CatalogProduct): number {
  const v = p.key_specs?.repeatability_mm;
  if (v == null) return 0;
  const m = String(v).replace(",", ".").match(/\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : 0;
}

/** Returns true if a product is a pneumatic cylinder (actuator) — NOT an electric axis. */
export function isPneumaticActuatorProduct(p: CatalogProduct): boolean {
  // Genuine accessories (sensors/fittings) are neither pneumatic nor electric actuators.
  // A strokeless cylinder FAMILY, however, IS a pneumatic actuator and must be gated.
  if (isAccessory(p)) return false;
  return !isElectricActuator(p);
}

/**
 * PRECISION RULE (ALL AXES): if the stated precision is ≤ 0.5 mm, belt drives
 * and pneumatics are physically excluded regardless of axis orientation.
 * • Pneumatic repeatability: ±0.1–0.5 mm → cannot hold ≤0.5 mm with any margin
 * • Belt backlash:           0.05–0.3 mm → eats the whole ≤0.5 mm budget
 * • Ball screw / spindle:    0.003–0.05 mm → an order of magnitude of headroom
 *
 * v34 set the trigger at ≤0.1 mm; widened to ≤0.5 mm on 2026-09-08 after a
 * user-reported bad answer (see signals.ts, isHighPrecision). A requirement AT
 * 0.5 mm sits at the very worst edge of pneumatic capability per the figures
 * above — zero margin — and you do not spec a component at 100% of its best
 * case. The trigger lives in signals.ts; this function only decides which
 * products survive once it fires.
 *
 * Returns true if product is ALLOWED for high-precision application.
 */
export function isAllowedForHighPrecision(p: CatalogProduct, kravMm = 0): boolean {
  if (isAccessory(p)) return true; // sensors/fittings always included
  if (!isElectricActuator(p)) return false; // no pneumatics (repeatability too poor)
  // Axelns egen repeterbarhet avgör när den finns. Förut uteslöts all rem vid
  // ±0,5 mm eller bättre, fast Festo EGC-TB klarar ±0,08 och Parker HMR med
  // rem ±0,05 -- kvar blev kulskruv, även vid 2 m och 1 m/s där kulskruvens
  // varvtal sätter gränsen (Geminis testfall 2026-10-11).
  const r = repeterbarhetMm(p);
  if (kravMm > 0 && r > 0) return r <= kravMm;
  if (isBeltDrivenProduct(p)) return false; // utan data: remmens glapp för osäkert
  return true;
}

/**
 * Alias kept for backward compat — same logic, used for vertical+precision specifically.
 */
export function isAllowedForPrecisionVertical(p: CatalogProduct): boolean {
  return isAllowedForHighPrecision(p);
}

/**
 * HIGH-SPEED RULE (v34): if speed > 0.8 m/s AND no precision constraint,
 * ball-screw drives are excluded (vibration, wear, resonance above ~800 mm/s).
 * Only applies when precision is NOT the limiting factor (if precision ≤ 0.1mm,
 * ball screw may still be needed despite high speed).
 * Returns true if product is ALLOWED for high-speed, low-precision application.
 */
export function isAllowedForHighSpeed(p: CatalogProduct): boolean {
  if (isAccessory(p)) return true;
  if (!isElectricActuator(p)) return true; // pneumatic at high speed = fine (add cushions)
  if (isBallScrewProduct(p)) return false; // ball screw resonates / wears above 800 mm/s
  return true; // belt drive, linear motor = ideal for high speed
}

/** Returns true if a product is an electric actuator/motor/drive — forbidden in ATEX zones. */
export function isElectricActuator(p: CatalogProduct): boolean {
  const name = (p.name + " " + p.brand).toLowerCase();
  return (
    p.category === "electric-actuator" ||
    p.category === "linear-module" ||
    /\begsk\b|\belgc\b|\belga\b|\blesh\b|\blefs\b|\bosp[-.]?e\b|\bhmr\b|\blbb\b|\bhlr\b/i.test(name) ||
    /servo|stepper|ball.screw|kuggrem|electric.*axis|linjärmodul.*el|eldriven/i.test(name)
  );
}

/**
 * Detects whether a product has a documented ATEX-rated variant. Found
 * 2026-09-03 (adversarial test): a Zone 1 ATEX request was ranking ANY
 * pneumatic product (not excluded for being electric) as "Bästa valet",
 * with the ATEX mismatch buried in a small cons bullet -- the general
 * options path's own comment claims ATEX is a hard physical/material
 * filter (same tier as washdown/precision/bore), but the actual filter
 * only ever excluded electric actuators, never checked ATEX certification
 * at all. Checked directly against the DB before fixing (not assumed):
 * the catalog is NOT entirely ATEX-blank -- FESTO-DSBF and PARKER-ETH both
 * carry "ATEX variant"/"ATEX available" in special_features, unlike every
 * other product. Matches on that field (and the name, for consistency with
 * isWashdownProduct's pattern) rather than hard-excluding the whole catalog
 * the way isPureRotary does for its category, which currently has zero
 * ATEX-capable products at all.
 */
export function isAtexCapableProduct(p: CatalogProduct): boolean {
  const blob = `${p.key_specs?.special_features ?? ""} ${p.name}`.toLowerCase();
  return /\batex\b|\biecex\b/.test(blob);
}

/**
 * Detects whether a product is suitable for washdown environments.
 * These applications require IP67/IP69K and stainless or food-grade plastic —
 * standard aluminum cylinders will corrode immediately.
 */
export function isWashdownProduct(p: CatalogProduct): boolean {
  const ip = String(p.key_specs?.ip_rating ?? "").toLowerCase();
  const name = (p.name + " " + p.brand).toLowerCase();
  // Genuine support items (sensors, fittings) are included regardless of stroke.
  if (isAccessory(p)) return true;
  return (
    ip.includes("ip67") || ip.includes("ip69") ||
    name.includes("stainless") || name.includes("rostfri") ||
    name.includes("corrosion") || name.includes("crdsnu") ||
    name.includes("clean design") || name.includes("cleandesign") ||
    name.includes("serie 90") || name.includes("washdown") ||
    name.includes("food grade") || name.includes("hygienic")
  );
}

/**
 * v40: Score a catalog product 0–100 for ranking (deterministic, no LLM).
 * Higher = better match for the application requirements.
 */
export function scoreProduct(p: CatalogProduct, ctx: ScoringCtx): number {
  if (ctx.isAtex && isElectricActuator(p)) return -9999;

  let score = 50;
  const maxStroke = parseStrokeFromSpecs(p.key_specs ?? {});

  // ── Stroke fit (±30 points) ───────────────────────────────────────
  if (ctx.requiredStroke > 0 && maxStroke > 0) {
    if (maxStroke >= ctx.requiredStroke) {
      // En familj beställs i det slag som krävs; dess maxslag är ingen
      // överdimensionering. Tieringen i rankActuators håller den ändå under
      // en konkret artikel som klarar kravet.
      const overshoot = isFamilyProduct(p) ? 0 : (maxStroke - ctx.requiredStroke) / ctx.requiredStroke;
      score += Math.max(0, 25 - overshoot * 50); // 25 at 0% overshoot, 0 at 50%+
    } else {
      score -= 30; // below requirement
    }
  } else if (maxStroke === 0) {
    score -= 5; // no stroke spec = accessory/family
  }

  // ── Vertikal last: kolvstångslös sist ─────────────────────────────
  // Nattestet 2026-11-19: lyft med personal under lasten fick en kolvstångslös
  // cylinder som bästa val, och stycklistan bad ändå om en stångbroms. En
  // kolvstångslös har ingen kolvstång att låsa, och en magnetkopplad kan
  // släppa vagnen vid stöt. Bad kunden själv om en kolvstångslös gäller det.
  if (ctx.isVertical && !ctx.enhetBegard && p.category === "cylinder" &&
      /rodless|kolvstångslös|stånglös|band cylinder|magnetkopplad|magnetically coupled/i.test(`${p.name} ${p.key_specs?.cylinder_type ?? ""}`)) {
    score -= 20;
  }

  // ── Technology match (±25 points) ────────────────────────────────
  const isBallScrew = isBallScrewProduct(p);
  const isBelt     = isBeltDrivenProduct(p);
  const isPneu     = isPneumaticActuatorProduct(p);
  const krav = ctx.precisionMm ?? 0;
  const rep = repeterbarhetMm(p);
  if (ctx.isHighPrecision) {
    if (isPneu) score -= 25;
    else if (krav > 0 && rep > 0) score += rep <= krav ? 20 : -25;   // datan avgör
    else if (isBallScrew)  score += 25;
    else if (isBelt)       score -= 25;
  }
  if (ctx.isHighSpeed && !ctx.isHighPrecision) {
    if (isBelt)       score += 20;
    else if (isBallScrew) score -= 15;
  }
  // Långt och snabbt: kulskruvens tillåtna fart sjunker med längden (kritiskt
  // varvtal), remmen klarar flera m/s över hela slaget.
  if ((ctx.speedMs ?? 0) >= 1 && ctx.requiredStroke >= 1500) {
    if (isBelt) score += 15;
    else if (isBallScrew) score -= 20;
  }

  // ── Washdown fit (±15 points) ─────────────────────────────────────
  if (ctx.isWashdown) {
    if (isWashdownProduct(p)) score += 15;
    else if (maxStroke > 0)   score -= 20;
  }
  // IP67 räcker för isWashdownProduct, men i en livsmedelsfråga ska en rad
  // med FDA-tätningar och NSF H1-fett gå före en som bara tål korrosion.
  if (ctx.isFood && harLivsmedelsstod(p)) score += 10;

  // ── Bore adequacy (±40 points) — HARD physical requirement ──────
  if (ctx.minBoreMm > 0) {
    const boreMm = poangBorrning(p, Math.max(ctx.minBoreMm, ctx.explicitBoreMm ?? 0));
    if (boreMm > 0) {
      if (boreMm >= ctx.minBoreMm) {
        // Prefer closest adequate bore (avoid wildly oversized)
        const oversize = (boreMm - ctx.minBoreMm) / ctx.minBoreMm;
        score += Math.max(0, 20 - oversize * 30); // 20pts at exact, 0 at 67%+
      } else {
        score -= 40; // bore too small for load — hard penalty
      }
    } else if ((ctx.requiredForceN ?? 0) > 0) {
      // No bore ⇒ electric actuator. Found 2026-09-08 live-verifying the
      // pallet-stacker fix: with pneumatics correctly excluded, the top pick
      // became a ball-screw family whose own justification read "ingen angiven
      // kraft så den kan inte garanteras leverera de 687 N som krävs" -- ranked
      // ABOVE two axes that state 3000 N and 1500 N and do meet it. The bore
      // check never fires for electric, so nothing weighed force at all.
      // Deliberately in the else-branch: normalizeKeySpecs() derives force_n
      // from bore for pneumatics, so running both would double-weight the same
      // physical check there and make the two paths incomparable.
      const forceN = parseFloat(String(p.key_specs?.force_n ?? "0"));
      if (forceN > 0) {
        score += forceN >= (ctx.requiredForceN ?? 0) ? 20 : -40;
      } else {
        // Force unknown: cannot be presented as meeting a stated load, but it
        // is not disqualified either -- a smaller penalty than a known miss.
        score -= 10;
      }
    }
  } else {
    // No load info: nothing anchors the bore, and on tie-noise a Ø200 "large
    // bore" can become "Bästa valet" for a dosing nozzle (chemical-line test).
    // Mild preference peaking at Ø40 — typical unspecified applications live in
    // Ø20–63 — weak enough that any real signal (washdown, stroke) overrides it.
    const boreMm = poangBorrning(p, (ctx.explicitBoreMm ?? 0) > 0 ? ctx.explicitBoreMm! : 40);
    if (boreMm > 0) score += Math.max(0, 10 - Math.abs(boreMm - 40) * 0.15);
  }

  // ── Requested brand (+18 points) — soft preference, never a filter ──
  // Found 2026-08-18: a customer asked the machine-builder for "examples
  // from Festo and SMC" and got a different brand back — nothing in the
  // ranking had ever looked at brand at all. +18 is enough to move a
  // requested-brand product ahead of a same-tier non-requested one on
  // ordinary stroke/bore ties, but not enough to override a real physical
  // mismatch (stroke-below-requirement is -30, bore-too-small is -40) —
  // a requested brand that doesn't fit still loses to one that does.
  if (ctx.preferredBrands?.length && ctx.preferredBrands.includes(p.brand.toLowerCase())) {
    score += 18;
  }
  if (ctx.kodFamilj) {
    const fam = ctx.kodFamilj.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (fam.length >= 2 && new RegExp(`(?<![A-Z0-9])${fam}`).test(`${p.sku} ${p.name}`.toUpperCase().replace(/[^A-Z0-9 ]/g, " "))) score += 15;
  }

  // ── Penalties ────────────────────────────────────────────────────
  if (isFamilyProduct(p))    score -= 5;
  const price = p.purchase_price ?? 9999;
  if (price < 150) score += 4;
  else if (price < 400) score += 2;

  return score;
}

/**
 * Tier a candidate for the options list (lower = shown first):
 *   0  concrete stroke that MEETS the requirement        → the ideal pick
 *   1  configurable family that can cover the requirement → "configure stroke at order"
 *   2  configurable family, requirement unconfirmed (no stroke at all)
 *   3  concrete stroke BELOW the requirement              → closest fallback
 *
 * A product is "configurable" when it has no concrete stroke OR is flagged a family.
 */
export function actuatorTier(p: CatalogProduct, requiredStroke: number): number {
  const stroke = parseStrokeFromSpecs(p.key_specs ?? {});
  const configurable = stroke === 0 || isFamilyProduct(p);
  const meets = requiredStroke === 0 || (stroke > 0 && stroke >= requiredStroke);
  if (meets && !configurable) return 0;
  if (meets && configurable)  return 1;
  if (configurable)           return 2;
  return 3;
}

/**
 * Rank actuator candidates for the options list.
 *
 * The tiering is the guardrail that stops a configurable "family" product (a
 * series sold across a stroke RANGE, with no single concrete stroke) from
 * silently outranking a real, orderable product. Within a tier, scoreProduct()
 * decides the order.
 *
 * Invariant (regression-tested in scoring.test.ts): a strokeless/family product
 * NEVER outranks a concrete-stroke product that meets the requirement.
 *
 * Note: products with no concrete stroke are only eligible when there is no
 * stroke requirement (requiredStroke === 0); when a stroke is required they are
 * filtered out so they can never be presented as a confirmed match.
 */
/**
 * En lagerartikel med tio gånger kraften som krävs är inget bättre val än en
 * serie i rätt storlek. Tvättmiljöfallet (2 kg, 39 N) fick en rostfri Ø63 med
 * 1 870 N som första förslag, före en rostfri serie som beställs i rätt slag
 * (Groq-provet 2026-11-19). En sådan artikel hamnar efter serierna som täcker
 * kravet, men före allt som inte gör det.
 */
export function grovtOverdimensionerad(p: CatalogProduct, ctx: ScoringCtx): boolean {
  const krav = ctx.requiredForceN ?? 0;
  const kraft = parseFloat(String(p.key_specs?.force_n ?? "0"));
  const borr = parseFloat(String(p.key_specs?.bore_mm ?? "0"));
  // En borrning kunden själv angett är ett krav, ingen överdimensionering.
  if ((ctx.explicitBoreMm ?? 0) > 0) return false;
  return krav > 0 && kraft >= 10 * krav && borr >= 40 && !isFamilyProduct(p);
}

/**
 * En fast cylinder med mer än dubbla slaget är inget bästa val: 200 mm slag
 * till ett behov på 80 kräver ett yttre stopp och tar onödig plats (rådgivaren
 * i drift 2026-12-23). Den hamnar efter serierna som beställs i rätt slag.
 */
export function slagetLangtOver(p: CatalogProduct, requiredStroke: number): boolean {
  return requiredStroke > 0 && !isFamilyProduct(p) && parseStrokeFromSpecs(p.key_specs ?? {}) > 2 * requiredStroke;
}

export function rankActuators(candidates: CatalogProduct[], ctx: ScoringCtx): CatalogProduct[] {
  const req = ctx.requiredStroke;
  // Begärd standard först: en ISO 15552-cylinder med slaget valt vid
  // beställning går före en styrd enhet med rätt slag (kundgranskningen
  // 2026-11-13: "Ø50 slag 200" gav en GPC-BV-styrd cylinder som "Bästa valet").
  const std = (p: CatalogProduct) => {
    if (!ctx.begardStandard) return 0;
    const f = foljerStandard(p, ctx.begardStandard, ctx.enhetBegard === true);
    return f === true ? 0 : f === null ? 1 : 2;
  };
  return candidates
    .filter((p) => parseStrokeFromSpecs(p.key_specs ?? {}) > 0 || req === 0)
    .map((p) => {
      const t = actuatorTier(p, req);
      return { p, st: std(p), tier: t === 0 && (grovtOverdimensionerad(p, ctx) || slagetLangtOver(p, req)) ? 1.5 : t, s: scoreProduct(p, ctx) };
    })
    .sort((a, b) => (a.st - b.st) || (a.tier - b.tier) || (b.s - a.s))
    .map((x) => x.p);
}

/**
 * Fabrikatet som namn, inte som kod: katalogen bär "smc", "bosch-rexroth".
 * Märket på den nämnda fabrikatsraden visade "(smc)" (kontrollkörningen efter
 * #445). Samma skrivning som tabellen brands.
 */
const VERSALFABRIKAT = new Set(["smc", "aventics"]);
export function fabrikatsnamn(brand: string | null | undefined): string {
  const b = String(brand ?? "").trim().toLowerCase();
  if (!b) return "";
  if (VERSALFABRIKAT.has(b)) return b.toUpperCase();
  return b.split(/[-\s]+/).map((d) => d.charAt(0).toUpperCase() + d.slice(1)).join(" ");
}

/**
 * Önskat fabrikat: finns det i underlaget ska ett av de tre alternativen vara
 * det. Rankningen väger fabrikatet bara som +18 poäng, och nivån (fast slag
 * före serie) går före poängen -- "motsvarighet till DSBC-50-100-PPSA-N3 från
 * SMC" gav tre AVENTICS (provkörning mot drift 2026-11-17). Den bäst rankade
 * artikeln av önskat fabrikat tar sista platsen; de övrigas ordning behålls.
 * Uppfyller den inte kraven säger kravstatusen det.
 */
export function medOnskatFabrikat(
  rankade: CatalogProduct[], kandidater: CatalogProduct[], ctx: ScoringCtx, antal = 3,
): { produkter: CatalogProduct[]; insatt: string | null } {
  const onskade = ctx.preferredBrands ?? [];
  const topp = rankade.slice(0, antal);
  const arOnskat = (p: CatalogProduct) => onskade.includes(String(p.brand ?? "").toLowerCase());
  if (!onskade.length || topp.some(arOnskat)) return { produkter: topp, insatt: null };
  const basta = rankActuators(kandidater.filter(arOnskat), ctx)[0];
  if (!basta) return { produkter: topp, insatt: null };
  return { produkter: [...topp.slice(0, Math.max(0, antal - 1)), basta], insatt: basta.sku };
}

/**
 * Serien som kundens orderkod tillhör, när den täcker kravet. Den som ersätter
 * en trasig DSBC-50-200 vill i första hand ha en DSBC: Groq-provet 2026-11-19
 * visade AVENTICS PRA först och Festos DSBC på tredje plats, eftersom en
 * konkret artikel med rätt slag alltid rangordnas före en serie.
 */
export function kodensSerie(kandidater: CatalogProduct[], ctx: ScoringCtx): CatalogProduct | null {
  const fam = String(ctx.kodFamilj ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (fam.length < 2) return null;
  const re = new RegExp(`(?<![A-Z0-9])${fam}`);
  const traffar = kandidater.filter((p) =>
    re.test(`${p.sku} ${p.name}`.toUpperCase().replace(/[^A-Z0-9 ]/g, " ")) &&
    actuatorTier(p, ctx.requiredStroke ?? 0) <= 1);
  return rankActuators(traffar, ctx)[0] ?? null;
}

/** Standardnumret i en specvärdestext: ISO 6431 och VDMA 24562 är föregångarna till ISO 15552. */
export function cylinderstandard(v: unknown): string | null {
  const s = String(v ?? "");
  if (/6432/.test(s)) return "ISO 6432";
  if (/15552|6431|vdma/i.test(s)) return "ISO 15552";
  if (/21287/.test(s)) return "ISO 21287";
  return null;
}

/** Cylinderstandarden texten ber om, eller null. Kräver "ISO"/"VDMA" framför numret; VDMA 24563 är ventilstandarden. */
export function begardStandard(text: string): string | null {
  const m = String(text ?? "").match(/\b(?:ISO|EN\s?ISO)[\s-]?(15552|6431|6432|21287)\b|\bVDMA(?![\s-]?2456[3-9])(?:[\s-]?24562)?\b/i);
  return m ? cylinderstandard(m[0]) : null;
}

/** Ber texten själv om en styrd enhet, släde eller kolvstångslös cylinder? */
export function enhetBegard(text: string): boolean {
  return ENHET.test(String(text ?? ""));
}

const ENHET = /guided|guide cylinder|guide rods|styrd|styrstänger|rodless|kolvstångslös|stånglös|band cylinder|linjärenhet|linear drive|\bslide\b|släde|slid(?:bord|enhet)/i;

/**
 * Följer produkten den begärda standarden? true/false, eller null när
 * standarden inte står i datan. En styrd enhet, släde eller kolvstångslös
 * cylinder följer aldrig en cylinderstandard -- dess infästning är enhetens
 * egen, även när den är byggd på en ISO-cylinder (AVENTICS GPC-BV anger
 * ISO 6431).
 */
export function foljerStandard(p: CatalogProduct, standard: string, enhetOk = false): boolean | null {
  const typ = [p.name, p.key_specs?.cylinder_type].filter(Boolean).join(" ");
  if (!enhetOk && ENHET.test(typ)) return false;
  const egen = cylinderstandard(p.key_specs?.standard);
  if (egen) return egen === standard;
  return null;
}
