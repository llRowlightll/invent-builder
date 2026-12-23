// Regression tests for buildMandatoryBomRows()/findAxisActuator(), encoding real
// bugs found and fixed during adversarial live testing on 2026-08-21/22.
// Run: deno test supabase/functions/groq-advisor/bom-builder.test.ts
import { assert, assertEquals } from "jsr:@std/assert@^1";
import {
  type BomCtx,
  type BomRow,
  buildMandatoryBomRows,
  deriveBomConnections,
  deriveSubsystems,
  findAxisActuator,
  axelnsBorrning,
  bedomLosning,
  arStyrventil52,
  findCatalogProductByType,
  buildCustomSolutionOption,
} from "./bom-builder.ts";
import { type CatalogProduct, normalizeKeySpecs } from "./scoring.ts";
import { detectHazards } from "./signals.ts";

function prod(
  sku: string,
  category: string,
  brand: string,
  specs: Record<string, unknown> = {},
): CatalogProduct {
  return { sku, name: sku, category, brand, key_specs: normalizeKeySpecs(specs) };
}

function bomCtx(over: Partial<BomCtx> = {}): BomCtx {
  return {
    primarySku: "TEST-PRIMARY",
    kravTempC: 0,   // inget temperaturkrav som standard; sätts per test
    primarySpecs: {},
    kravTempMinC: NaN,
    primaryIsFamilyProd: false,
    isElectric: false,
    locale: "sv",
    products: [],
    primaryBoreMm: 0,
    primaryBrand: "",
    unitCount: 1,
    // HazardFlags (see signals.ts) -- every field required by BomCtx extends
    // HazardFlags; TypeScript names exactly what's missing if this fixture
    // ever falls behind the interface again.
    isSystemScope: false,
    isMultiAxis: false,
    isVacuum: false,
    valveTerminal: false,
    isAtex: false,
    isAtexDust: false,
    isVerticalLoad: false,
    isHighTemp: false,
    isLowTemp: false,
    isHydraulic: false,
    isVeryHighForce: false,
    isOxygenClean: false,
    isEsdSafe: false,
    isHighCycle: false,
    isHighSpeed: false,
    isSilSafety: false,
    isOutdoor: false,
    isPharmaGmp: false,
    isFoodGrade: false,
    isBatteryDryroom: false,
    isRodLock: false,
    isWashdown: false,
    isEndPosDetect: false,
    isArticulated: false,
    isMounting: false,
    isGuided: false,
    isLowCost: false,
    is24x7: false,
    isDirtyEnv: false,
    isHighPrecision: false,
    minBoreMm: 0,
    requiredMaxTempC: 0,
    minStrokeMm: 0,
    perAxisStrokes: [],
    requiredStrokeMm: 0,
    speedMs: 0,
    precisionMm: 0,
    explicitBoreMm: 0,
    loadKg: 0,
    gripForceN: 0,
    holdingForceN: 0,
    torqueNm: 0,
    rotationDeg: 0,
    cycleTimeS: 0,
    dynamics: null,
    conflicts: [],
    ...over,
  };
}

function findRow(rows: ReturnType<typeof buildMandatoryBomRows>, roleRe: RegExp) {
  return rows.find((r) => roleRe.test(r.role));
}

const SENSOR_ROLE = /ändlägesgivare|end-position sensor|endlagensensor|sensor de fin de carrera/i;

// ── Sensor brand-matching survives a fetch-capped product pool (#132, #133) ────
// Found 2026-08-21: an SMC primary actuator got a Festo sensor recommended, with
// zero brand check at all (fix f3db6a4 / PR #132). Root-caused (fix f01160c /
// PR #133) to primaryBrand being derived via `products.find(p => p.sku ===
// primarySku)?.brand` — which silently returns "" whenever the primary SKU
// itself doesn't survive fetchProducts' 30-per-category cap (common: e.g.
// "cylinder" has 325 products, bosch-rexroth alone exceeds the cap). The fix
// was to thread ctx.primaryBrand through from a guaranteed exact-SKU fetch
// instead. This test's pool deliberately excludes the primary SKU, so a
// regression back to the old products.find() derivation would fail it.

Deno.test("end-position sensor matches the primary's brand even when the primary SKU is absent from the product pool (#132, #133)", () => {
  // D-M9B, inte D-A73: CQ2 tar D-M9 enligt SMC:s manual OM0288Q (givare.ts).
  // Fabrikatet prövas fortfarande -- Festos givare kommer först i poolen.
  const products = [
    prod("FE-SIES-8M", "sensor", "festo"),
    prod("SMC-D-A73", "sensor", "smc"),
    prod("SMC-D-M9B", "sensor", "smc"),
  ];
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "SMC-CQ2-25-100", // NOT present in `products` -- simulates the fetch cap
    primaryBrand: "smc",
    isEndPosDetect: true,
    products,
  }));
  const sensorRow = findRow(rows, SENSOR_ROLE);
  assert(sensorRow, "expected an end-position sensor row");
  assertEquals(sensorRow!.sku, "SMC-D-M9B");
});

// ── ATEX + end-position detection must not go silent (#134) ────────────────────
// Found 2026-08-21: isEndPosDetect only ever added a row inside the `isPneumatic`
// branch -- an ATEX/ATEX-dust zone request fell through with zero acknowledgment
// that end-position sensing was even asked for. Standard 24V sensors are not
// legal in the zone, so the honest answer is SPECIFY + a zone-certification
// callout, not silence and not a standard catalog sensor.

Deno.test("ATEX zone with end-position detection gets a zone-certified SPECIFY row, not silence (#134)", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-ATEX-CYL",
    primaryBrand: "festo",
    isAtex: true,
    isEndPosDetect: true,
  }));
  const sensorRow = findRow(rows, SENSOR_ROLE);
  assert(sensorRow, "expected an ATEX end-position sensor row instead of silence");
  assertEquals(sensorRow!.sku, "SPECIFY");
  assert(/atex|iecex/i.test(sensorRow!.role + sensorRow!.reason), "reason must call out zone certification");
});

// ── Electric axis + end-position detection must not go silent (#135) ───────────
// Found 2026-08-21: same "stated requirement vanished" problem as #134, but for
// electric axes -- less severe, since a servo axis's integrated encoder genuinely
// already provides position feedback, so the fix appends a note to the primary
// row's reason rather than inventing a purchasable-looking sensor row.

Deno.test("electric axis with end-position detection gets an encoder note, not silence and not a phantom sensor row (#135)", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-EGSK-33-200",
    primaryBrand: "festo",
    isElectric: true,
    isEndPosDetect: true,
  }));
  const primaryRow = rows.find((r) => r.sku === "FE-EGSK-33-200");
  assert(primaryRow, "expected the primary actuator row");
  assert(/encoder/i.test(primaryRow!.reason), "primary row's reason must mention the built-in encoder");
  assertEquals(findRow(rows, SENSOR_ROLE), undefined, "must not also invent a separate sensor row");
});

// ── findAxisActuator: consumer contract for brand-sorted pools (#136, partial) ──
// Found 2026-08-21: an SMC multi-axis job's secondary (Z) axis got a Bosch
// Rexroth cylinder -- not because findAxisActuator ignored brand, but because
// the "cylinder" product pool it was given (fetchProducts, capped at 30) never
// contained an SMC cylinder in the first place, so brand-sorting had nothing of
// the primary's own brand to bring forward. The real fix (PR #136) was a
// supplementary same-brand fetch upstream in handleBom, which lives outside
// this pure module and stays covered only by scripts/test-advisor.sh. This test
// only guards findAxisActuator's own contract: given a pool that DOES already
// contain a same-brand candidate positioned first (what a correct brandSorted
// pool looks like), it must actually pick that one rather than some other
// ordering -- i.e. a regression here would silently break the consumer contract
// the real fix depends on.

Deno.test("findAxisActuator picks the first brand-matching candidate when a brand-sorted pool provides one (#136, partial)", () => {
  const brandSorted = [
    prod("SMC-CDQ2B32-100", "cylinder", "smc", { stroke_mm: "100 mm" }),
    prod("0822040200", "cylinder", "bosch-rexroth", { stroke_mm: "100 mm" }),
  ];
  const picked = findAxisActuator(brandSorted, 80, false);
  assertEquals(picked?.sku, "SMC-CDQ2B32-100");
});

// ── Generalized matrix: brand × hazard-flag, locale ────────────────────────────
// Bounded, not open-ended: covers the REAL brand roster per category (queried
// live 2026-08-25 -- sensor: festo(10)/smc(5) only; cylinder: metal-work(70),
// parker(54), camozzi(47), bosch-rexroth(45), festo(44), smc(42), norgren(23)),
// not a guessed/hypothetical list. Two sub-sweeps: which mandatory-row lookup
// (sensor vs. axis-actuator) honors brand, and whether the mandatory-row COPY
// itself stays correctly localized across all 4 locales.

// Sweep A1 -- sensor brand-matching (buildMandatoryBomRows), every real sensor brand
const SENSOR_BRAND_CASES: { brand: string; sku: string }[] = [
  { brand: "festo", sku: "FE-SIES-8M" },
  { brand: "smc", sku: "SMC-D-A73" },
];
for (const c of SENSOR_BRAND_CASES) {
  Deno.test(`end-position sensor picks the ${c.brand} product when ${c.brand} is the primary brand`, () => {
    const products = [prod("FE-SIES-8M", "sensor", "festo"), prod("SMC-D-A73", "sensor", "smc")];
    const rows = buildMandatoryBomRows(bomCtx({
      primarySku: `TEST-${c.brand.toUpperCase()}`,
      primaryBrand: c.brand,
      isEndPosDetect: true,
      products,
    }));
    assertEquals(findRow(rows, SENSOR_ROLE)?.sku, c.sku);
  });
}

// Sweep A2 -- findAxisActuator brand-matching, every real cylinder brand
const CYLINDER_BRANDS = ["metal-work", "parker", "camozzi", "bosch-rexroth", "festo", "smc", "norgren"];
for (const brand of CYLINDER_BRANDS) {
  Deno.test(`findAxisActuator picks the ${brand} candidate when it's sorted first (real cylinder-brand roster)`, () => {
    const target = prod(`${brand.toUpperCase()}-100`, "cylinder", brand, { stroke_mm: "100 mm" });
    const others = CYLINDER_BRANDS.filter((b) => b !== brand)
      .map((b) => prod(`${b.toUpperCase()}-100`, "cylinder", b, { stroke_mm: "100 mm" }));
    const brandSorted = [target, ...others]; // mirrors buildMandatoryBomRows' own brand-first sort
    assertEquals(findAxisActuator(brandSorted, 80, false)?.sku, target.sku);
  });
}

// Sweep B -- locale correctness of a mandatory-row's copy, all 4 locales
// Uses the ATEX end-position SPECIFY row (fires unconditionally, no product-pool
// dependency) -- guards against a future hand-edit updating one of 4 parallel
// pick() strings and missing the others.
const LOCALE_MANDATORY_KEYWORD: Record<string, RegExp> = {
  sv: /OBLIGATORISK/,
  en: /MANDATORY/,
  de: /ZWINGEND/,
  es: /OBLIGATORIO/,
};
for (const [locale, keyword] of Object.entries(LOCALE_MANDATORY_KEYWORD)) {
  Deno.test(`ATEX end-position SPECIFY row stays correctly localized for locale "${locale}"`, () => {
    const rows = buildMandatoryBomRows(bomCtx({
      primarySku: "FE-ATEX-CYL", isAtex: true, isEndPosDetect: true, locale,
    }));
    const sensorRow = findRow(rows, SENSOR_ROLE);
    assert(sensorRow, `expected an ATEX end-position row for locale ${locale}`);
    assert(keyword.test(sensorRow!.reason), `reason must contain ${keyword} for locale ${locale}, got: ${sensorRow!.reason}`);
  });
}

// ── Integrated-motor actuator (e.g. SMC LEY) must explain, not go silent (#new) ─
// Found 2026-08-28 (adversarial test): SMC has zero standalone servo-motor
// products -- its electric axes are integrated-motor units, so no separate
// motor purchase is needed. The vertical-load branch already explained this
// correctly on the primary row; the (more common) non-vertical case stayed
// completely silent -- indistinguishable from "the BOM forgot the motor" to a
// customer, even though nothing is actually missing.
const MOTOR_ROLE = /servomotor|stegmotor|bromsmotor|stepper motor|brake motor|servo motor|schrittmotor|bremsmotor|motor paso a paso|motor con freno/i;

Deno.test("integrated-motor actuator (no same-brand servo-motor product) explains itself on the primary row instead of going silent", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "SMC-LEY", primaryBrand: "smc", isElectric: true, isVerticalLoad: false,
    products: [prod("SMC-LECA6", "servo-drive", "smc")], // no "servo-motor" category product for smc at all
  }));
  assertEquals(findRow(rows, MOTOR_ROLE), undefined, "must not invent a separate motor row when none exists");
  const primaryRow = rows.find((r) => r.sku === "SMC-LEY");
  assert(primaryRow, "expected the primary actuator row");
  assert(/integrerad|integrated|integriert/i.test(primaryRow!.reason), "primary row must explain the motor is integrated, not stay silent");
});

// ── Battery dryroom (Cu/Zn/Ni ban) must be a deterministic row (#new) ──────────
// Found 2026-08-28 (adversarial test): isBatteryDryroom only ever produced
// guidance inside buildCustomSolutionOption (options flow) -- the bom flow had
// no deterministic row for it at all, unlike every other safety hazard here,
// so a rate-limited LLM call meant zero mention of the Cu/Zn/Ni material ban
// anywhere in the response.

Deno.test("battery-dryroom BOM gets a deterministic Cu/Zn/Ni material-ban row, independent of the LLM", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "SMC-LEY", primaryBrand: "smc", isElectric: true, isVerticalLoad: true, isBatteryDryroom: true,
  }));
  const warnRow = rows.find((r) => /Cu\/Zn\/Ni/i.test(`${r.role} ${r.reason}`));
  assert(warnRow, "expected a deterministic Cu/Zn/Ni material-ban row for a battery-dryroom request");
  assertEquals(warnRow!.sku, "SPECIFY");
});

// ── unitCount: N identical stations scale per-station BOM rows ─────────────────
// Found 2026-08-28: a "6 identiska cylinderstationer" request got a BOM sized
// for exactly 1 -- every row below was a hardcoded literal with no concept of
// station count. unitCount defaults to 1 (a no-op multiplier, see bomCtx()'s
// default) so every existing test above is unaffected; these are the first
// tests to exercise unitCount > 1.

Deno.test("unitCount scales every genuinely per-station row", () => {
  const products = [
    prod("TEST-VALVE", "valve", "smc"),
    prod("TEST-FC", "flow-control", "smc"),
    prod("TEST-SIL", "silencer", "smc"),
    prod("TEST-CV", "check-valve", "smc"),
    prod("TEST-SA", "shock-absorber", "smc"),
    prod("TEST-SENSOR", "sensor", "smc"),
    prod("TEST-FITTING", "fitting", "smc"),
  ];
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "TEST-PRIMARY", isVerticalLoad: true, isHighSpeed: true,
    isEndPosDetect: true, unitCount: 6, products,
  }));
  const byRole = (re: RegExp) => rows.find((r) => re.test(r.role));
  assertEquals(rows[0].quantity, 6, "primary actuator");
  assertEquals(byRole(/pilotmanövrerad backslagsventil/i)?.quantity, 6, "check valve");
  assertEquals(byRole(/magnetventil \(5\/2/i)?.quantity, 6, "individual valve");
  assertEquals(byRole(/ljuddämpare/i)?.quantity, 12, "silencer (2 × 6, no valve terminal)");
  assertEquals(byRole(/strypbackventil/i)?.quantity, 12, "flow control (2 × 6)");
  assertEquals(byRole(/hydraulisk stötdämpare/i)?.quantity, 12, "shock absorber (2 × 6)");
  assertEquals(byRole(/ändlägesgivare \(hemläge/i)?.quantity, 12, "end-position sensor (2 × 6)");
  // Per port sedan 2026-12-21: ventilens P, A, B och cylinderns två portar
  // (TEST-FC har ingen egen slanganslutning) -- 5 × 6.
  assertEquals(byRole(/snabbkoppling/i)?.quantity, 30, "push-in fitting (5 × 6)");
});

Deno.test("unitCount does NOT scale the valve terminal itself -- one manifold serves all stations by design", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "TEST-PRIMARY", valveTerminal: true, unitCount: 6,
    products: [prod("TEST-VT", "valve-terminal", "festo")],
  }));
  const vtRow = rows.find((r) => /ventilramp/i.test(r.role));
  assert(vtRow, "expected a valve-terminal row");
  assertEquals(vtRow!.quantity, 1, "valve terminal stays a single shared manifold");
  assert(/6 ventilposition/i.test(vtRow!.reason), "expected the sizing note to state the required valve-position count");
});

Deno.test("unitCount does NOT scale the FRL -- one central air-prep unit feeds all stations by design", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", unitCount: 6 }));
  // Leta på kind, inte på role. role är lokaliserad visningstext och ändrar sig
  // med produkten -- raden heter numera "Filterregulator" eller "Luftfilter
  // (UTAN regulator)" beroende på vad katalogmatchen faktiskt är. kind är den
  // stabila komponenttypen, precis som kommentaren vid BomKind slår fast.
  const frlRow = rows.find((r) => r.kind === "frl");
  assert(frlRow, "expected an FRL row");
  assertEquals(frlRow!.quantity, 1, "FRL stays a single shared unit");
  assert(/6 station/i.test(frlRow!.reason), "expected the sizing note to state the station count");
});

Deno.test("unitCount does NOT scale the silencer when a valve terminal centralizes exhaust, but DOES when there's no terminal", () => {
  const withTerminal = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", valveTerminal: true, unitCount: 6 }));
  const withoutTerminal = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", valveTerminal: false, unitCount: 6 }));
  assertEquals(withTerminal.find((r) => /ljuddämpare/i.test(r.role))?.quantity, 1);
  assertEquals(withoutTerminal.find((r) => /ljuddämpare/i.test(r.role))?.quantity, 12);
});

Deno.test("unitCount does NOT scale pure warning/requirement rows -- they apply to the system once, not per station", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "TEST-PRIMARY", isWashdown: true, isSpolmiljo: true, isHighTemp: true, isSilSafety: true, unitCount: 6,
  }));
  for (const role of [/Washdown IP69K/i, /Tätningsmaterial/i, /Säkerhetsfunktion/i]) {
    const row = rows.find((r) => role.test(r.role));
    assert(row, `expected a row matching ${role}`);
    assertEquals(row!.quantity, 1, `warning row ${role} must not scale with unitCount`);
  }
});

// ── Maskingrafen: deterministisk topologi ur stycklistan ─────────────────────
// Steg 1 av maskinmodellen. Kopplingarna härleds ur komponenttyperna i stället
// för att frågas av en LLM -- topologin i ett pneumatiskt system är bestämd,
// och att låta en modell gissa den bjuder in samma sorts påhitt som de
// uppdiktade kraftberäkningarna vi rättade 2026-09-08.

function row(kind: BomRow["kind"], sku: string = kind.toUpperCase(), role: string = kind): BomRow {
  return { sku, quantity: 1, kind, role, reason: "" };
}

/** Alla icke-varningsrader ska hänga ihop med aktuatorn — grinden för steg 1. */
function isConnected(rows: BomRow[]): boolean {
  const edges = deriveBomConnections(rows);
  const adj = new Map<number, number[]>();
  for (const e of edges) {
    (adj.get(e.fromIndex) ?? adj.set(e.fromIndex, []).get(e.fromIndex)!).push(e.toIndex);
    (adj.get(e.toIndex) ?? adj.set(e.toIndex, []).get(e.toIndex)!).push(e.fromIndex);
  }
  const start = rows.findIndex(r => r.kind === "actuator");
  if (start < 0) return false;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) for (const n of adj.get(queue.pop()!) ?? []) {
    if (!seen.has(n)) { seen.add(n); queue.push(n); }
  }
  return rows.every((r, i) => r.kind === "warning" || seen.has(i));
}

Deno.test("luftvägen kopplas FRL -> ramp -> ventil -> aktuator", () => {
  const rows = [row("actuator"), row("valve"), row("valve_terminal"), row("frl")];
  const e = deriveBomConnections(rows);
  const has = (f: number, t: number, r: string) => e.some(x => x.fromIndex === f && x.toIndex === t && x.relation === r);
  assert(has(0, 1, "controlled_by"), "aktuatorn styrs av ventilen");
  assert(has(1, 2, "air_supply"), "ventilen matas från rampen");
  assert(has(2, 3, "air_supply"), "rampen matas från FRL:en");
});

Deno.test("hela stycklistan hänger ihop med aktuatorn", () => {
  const rows = [
    row("actuator"), row("valve"), row("valve_terminal"), row("frl"), row("silencer"),
    row("flow_control"), row("sensor"), row("check_valve"), row("rod_lock"),
    row("mount"), row("tubing"), row("fitting"), row("shock_absorber"),
  ];
  assert(isConnected(rows), "varje komponent ska nås från aktuatorn");
});

Deno.test("elektrisk kedja: drivsteg styr motor, motor sitter på aktuatorn", () => {
  const rows = [row("actuator"), row("motor"), row("drive"), row("cable")];
  const e = deriveBomConnections(rows);
  assert(e.some(x => x.fromIndex === 1 && x.toIndex === 2 && x.relation === "controlled_by"));
  assert(e.some(x => x.fromIndex === 1 && x.toIndex === 0 && x.relation === "mounted_on"));
  assert(e.some(x => x.fromIndex === 3 && x.toIndex === 2 && x.relation === "accessory"), "kabeln hör till drivsteget");
  assert(isConnected(rows));
});

Deno.test("varningsrader får aldrig kopplingar", () => {
  const rows = [row("actuator"), row("warning", "⚠️", "⚠️ ATEX"), row("valve")];
  const e = deriveBomConnections(rows);
  assert(!e.some(x => x.fromIndex === 1 || x.toIndex === 1), "en annotation är ingen nod");
});

Deno.test("fleraxligt: ventil och givare paras mot rätt axel", () => {
  const rows = [
    { ...row("actuator"), role: "Aktuator — X-axel" },
    { ...row("actuator"), role: "Aktuator — Y-axel" },
    row("valve"), row("valve"),
    row("sensor"), row("sensor"),
  ];
  const e = deriveBomConnections(rows);
  assert(e.some(x => x.fromIndex === 0 && x.toIndex === 2 && x.relation === "controlled_by"));
  assert(e.some(x => x.fromIndex === 1 && x.toIndex === 3 && x.relation === "controlled_by"));
  assert(e.some(x => x.fromIndex === 4 && x.toIndex === 0 && x.relation === "senses"));
  assert(e.some(x => x.fromIndex === 5 && x.toIndex === 1 && x.relation === "senses"));
});

Deno.test("ojämna antal faller tillbaka på primäraktuatorn i stället för att gissa", () => {
  const rows = [row("actuator"), row("actuator"), row("valve")];
  const e = deriveBomConnections(rows);
  assertEquals(e.filter(x => x.relation === "controlled_by").length, 1);
  assert(e.some(x => x.fromIndex === 0 && x.toIndex === 2), "faller tillbaka på primären");
});

Deno.test("inga självlänkar och inga dubbletter — bom_connections förbjuder båda", () => {
  const rows = [
    row("actuator"), row("valve"), row("frl"), row("sensor"), row("sensor"),
    row("mount"), row("mount"), row("mount"),
  ];
  const e = deriveBomConnections(rows);
  assert(!e.some(x => x.fromIndex === x.toIndex), "självlänk");
  const keys = e.map(x => `${x.fromIndex}>${x.toIndex}>${x.relation}`);
  assertEquals(keys.length, new Set(keys).size, "dubblett");
});

Deno.test("utan aktuator finns ingen maskin att koppla ihop", () => {
  assertEquals(deriveBomConnections([row("valve"), row("frl")]).length, 0);
});

Deno.test("delsystem: delad infrastruktur skiljs från maskinen, varningar grupperas inte", () => {
  const rows = [row("actuator"), row("frl"), row("valve_terminal"), row("valve"), row("warning")];
  assertEquals(deriveSubsystems(rows), ["main", "air_prep", "air_prep", "main", null]);
});

Deno.test("delsystem: fleraxligt ger en grupp per axel", () => {
  const rows = [
    { ...row("actuator"), role: "Aktuator — X-axel" },
    { ...row("actuator"), role: "Aktuator — Y-axel" },
    row("frl"),
  ];
  assertEquals(deriveSubsystems(rows), ["axis_x", "axis_y", "air_prep"]);
});

Deno.test("en riktig stycklista från buildMandatoryBomRows ger en sammanhängande graf", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    isVerticalLoad: true, isRodLock: true, isEndPosDetect: true, isMounting: true,
  }));
  assert(rows.length > 3, "stycklistan ska ha innehåll");
  assert(rows.every(r => typeof r.kind === "string"), "varje rad måste ha en kind");
  assert(isConnected(rows), "den verkliga stycklistan ska hänga ihop");
});

Deno.test("bedomLosning: en enda oviss rad gör lösningen icke beställningsklar", () => {
  // Hela poängen med statusfältet. En lösning med en overifierad givare är
  // inte "nästan klar" -- den som beställer på den upptäcker felet först när
  // delarna inte passar ihop.
  const rader: BomRow[] = [
    { sku: "MW-CMPC-80", quantity: 1, kind: "actuator", role: "Primär aktuator", reason: "", verifiering: "verifierad" },
    { sku: "FE-SIES-8M", quantity: 2, kind: "sensor", role: "Ändlägesgivare", reason: "",
      verifiering: "kraver_verifiering", verifieringsskal: "Givaren är Festo, cylindern Metal Work." },
  ];
  const d = bedomLosning(rader);
  assert(!d.bestallningsklar, "en overifierad givare ska blockera");
  assertEquals(d.blockerande.length, 1);
  assertEquals(d.blockerande[0].sku, "FE-SIES-8M");
});

Deno.test("bedomLosning: ett ouppfyllt obligatoriskt krav blockerar", () => {
  const rader: BomRow[] = [
    { sku: "MW-CMPC-80", quantity: 1, kind: "actuator", role: "Primär aktuator", reason: "", verifiering: "verifierad" },
    { sku: "SPECIFY", quantity: 1, kind: "mount", role: "Styrning / vridskydd", reason: "",
      verifiering: "ej_uppfyllt", verifieringsskal: "Ingen artikel matchar kravet." },
  ];
  assert(!bedomLosning(rader).bestallningsklar, "ej_uppfyllt ska blockera");
});

Deno.test("bedomLosning: avvikelse och kräver-konfiguration blockerar INTE", () => {
  // En avvikelse är redovisad och accepterad; en familjeprodukt konfigureras
  // vid order. Båda är ärliga tillstånd, inte okända.
  const rader: BomRow[] = [
    { sku: "A", quantity: 1, kind: "actuator", role: "Aktuator", reason: "", verifiering: "avvikelse" },
    { sku: "B", quantity: 1, kind: "valve", role: "Ventil", reason: "", verifiering: "kraver_konfiguration" },
    { sku: "C", quantity: 1, kind: "frl", role: "FRL", reason: "" },
  ];
  assert(bedomLosning(rader).bestallningsklar, "dessa tre ska inte blockera");
});

Deno.test("satteVerifiering: SPECIFY på ett obligatoriskt krav blir ej_uppfyllt", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", isGuided: true }));
  const styrning = rows.find(r => r.kind === "mount" && r.sku === "SPECIFY");
  if (styrning) {
    assertEquals(styrning.verifiering, "ej_uppfyllt",
      "styrning utan artikel är ett OUPPFYLLT krav, inte bara overifierat");
    assert((styrning.verifieringsskal ?? "").length > 0, "skälet ska stå i klartext");
  }
});

// ── "Verifierad" måste betyda att något kontrollerats ────────────────────────
// Hittat 2026-10-01 i ett eget hårt testfall: kunden angav 90 °C, och
// FE-HGL-1-4-B -- den pilotstyrda backslagsventil vars enda uppgift är att
// hålla 45 kg kvar ovanför en operatör -- är katalogsatt -10…+70 °C. Raden kom
// tillbaka märkt "verifierad". satteVerifiering jämförde aldrig en enda siffra:
// allt som inte var en SPECIFY-rad eller en korsfabrikatsgivare föll igenom
// till "verifierad".
Deno.test("temperatur: en artikel under kravet är ej_uppfyllt, inte verifierad", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    kravTempC: 90,
    products: [
      prod("FE-CYL", "cylinders", "festo", { temp_range: "-20…+80", bore_mm: 50 }),
    ],
  }));
  const primar = rows.find(r => r.sku === "FE-CYL");
  assert(primar, "primäraktuatorn ska finnas i listan");
  assertEquals(primar!.verifiering, "ej_uppfyllt");
  assert(/80/.test(primar!.verifieringsskal ?? ""), "skälet ska ange artikelns gräns");
  assert(/90/.test(primar!.verifieringsskal ?? ""), "skälet ska ange kravet");
});

Deno.test("temperatur: saknad uppgift ger kraver_verifiering, aldrig verifierad", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    kravTempC: 90,
    products: [prod("FE-CYL", "cylinders", "festo", { bore_mm: 50 })],
  }));
  const primar = rows.find(r => r.sku === "FE-CYL");
  assertEquals(primar!.verifiering, "kraver_verifiering");
});

// Det här testet hävdade tidigare "verifierad" när INGENTING kontrollerats, och
// låste därmed fast det hål som #313 skulle laga: under 80 °C hoppas hela
// temperaturblocket över, och varje rad föll igenom till ett godkännande. En
// adversariell granskning 2026-10-02 pekade ut just det -- "sviten är grön
// därför att den kodifierar hålet".
//
// Utfallet var "inga_krav" till 2026-10-13; nu "ej_tillampligt" (inget
// angivet krav gäller raden). Blockerar inte, men lovar heller ingenting.
Deno.test("utan angivet krav påstås ingen verifiering", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    kravTempC: 0,
    products: [prod("FE-CYL", "cylinders", "festo", { bore_mm: 50 })],
  }));
  const primar = rows.find(r => r.sku === "FE-CYL");
  assertEquals(primar!.verifiering, "ej_tillampligt");
  assertEquals(bedomLosning(rows).blockerande.some(b => b.sku === "FE-CYL"), false,
    "ej_tillampligt får inte blockera en beställning");
});

// "Verifierad" ska säga VAD som prövades, annars är ordet lika tomt som förut.
Deno.test("verifierad anger vad som prövades", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    kravTempC: 90,
    primarySpecs: { temp_range: "-20…+120" },
    products: [],
  }));
  const primar = rows.find(r => r.sku === "FE-CYL");
  assertEquals(primar!.verifiering, "verifierad");
  assert(/90/.test(primar!.verifieringsskal ?? ""), "skälet ska nämna kravet");
  assert(/120/.test(primar!.verifieringsskal ?? ""), "skälet ska nämna artikelns gräns");
});

// Köldkrav kontrollerades inte alls före 2026-10-02.
Deno.test("kyla: en artikel som inte går tillräckligt lågt är ej_uppfyllt", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    kravTempMinC: -30,
    primarySpecs: { temp_range: "-10…+60" },
    products: [],
  }));
  const primar = rows.find(r => r.sku === "FE-CYL");
  assertEquals(primar!.verifiering, "ej_uppfyllt");
  assert(/-10/.test(primar!.verifieringsskal ?? ""));
});

Deno.test("kyla: en artikel som går tillräckligt lågt blir verifierad", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    kravTempMinC: -30,
    primarySpecs: { temp_range: "-40…+80" },
    products: [],
  }));
  assertEquals(rows.find(r => r.sku === "FE-CYL")!.verifiering, "verifierad");
});

// Grinden ska dra slutsatsen av raderna, inte bara bära dem.
Deno.test("bedomLosning blockerar när en rad är ej_uppfyllt", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    kravTempC: 90,
    products: [prod("FE-CYL", "cylinders", "festo", { temp_range: "-20…+80", bore_mm: 50 })],
  }));
  const dom = bedomLosning(rows);
  assertEquals(dom.bestallningsklar, false);
  assert(dom.blockerande.some(b => b.sku === "FE-CYL"), "aktuatorn ska stå bland de blockerande");
});

// Primären finns ofta INTE i `products` -- den är en slice på 30 rader per
// kategori, vilket fetchPrimaryInfo:s egen kommentar varnar för. Slogs den upp
// bara där fick själva cylindern "kräver verifiering" med skälet "vi har ingen
// temperaturuppgift för artikeln", trots att uppgiften hämtats en funktion
// tidigare och kastats bort. En blockerande rad fäller hela lösningen, så det
// falska skälet stoppade beställningen.
Deno.test("temperatur: primären kontrolleras mot sina egna specar när den saknas i products", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "METALWORK-HCR-50",
    primaryBrand: "metal-work",
    kravTempC: 90,
    primarySpecs: { temp_range: "-20…+120", bore_mm: 50 },
    products: [],            // primären saknas, precis som i verkligheten
  }));
  const primar = rows.find(r => r.sku === "METALWORK-HCR-50");
  assert(primar, "primäraktuatorn ska finnas i listan");
  assertEquals(primar!.verifiering, "verifierad", "120 °C täcker kravet 90 °C");
});

Deno.test("temperatur: primärens egna specar fäller den när de inte räcker", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "METALWORK-HCR-50",
    primaryBrand: "metal-work",
    kravTempC: 90,
    primarySpecs: { temp_range: "-20…+80", bore_mm: 50 },
    products: [],
  }));
  const primar = rows.find(r => r.sku === "METALWORK-HCR-50");
  assertEquals(primar!.verifiering, "ej_uppfyllt");
  assert(/80/.test(primar!.verifieringsskal ?? ""));
});

// ── Familjerad med ett specifikt artikelnummer ───────────────────────────────
// Hittat 2026-10-02: FESTO-193986 står i katalogen som "ISO cylinder" med
// bore_mm = 8–63, alltså hela DSNU-serien. Hos Festo är 193986 en DSNU-8 --
// ÅTTA millimeters borrning. Testfallet behövde 63 mm och raden visade ändå
// det numret. 17 artiklar i katalogen har den formen.
Deno.test("familjerad märks kraver_konfiguration, inte verifierad", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FESTO-193986",
    primaryBrand: "festo",
    requiredStrokeMm: 200,   // slaglängd angiven, så familjefrågan prövas isolerat
    primarySpecs: { bore_mm: "8–63", stroke_mm: "500 mm" },
    products: [],
  }));
  const primar = rows.find(r => r.sku === "FESTO-193986");
  assertEquals(primar!.verifiering, "kraver_konfiguration");
  assert(/8–63/.test(primar!.verifieringsskal ?? ""), "skälet ska citera spannet");
  // Att välja utförande vid order är ett normalt steg -- det ska inte blockera.
  assertEquals(bedomLosning(rows).blockerande.some(b => b.sku === "FESTO-193986"), false);
});

// Temperaturen går före: en komponent som inte tål miljön är fel oavsett
// vilket utförande man konfigurerar fram.
Deno.test("temperatur väger tyngre än konfiguration", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FESTO-193986",
    primaryBrand: "festo",
    kravTempC: 90,
    primarySpecs: { bore_mm: "8–63", temp_range: "-20…+60" },
    products: [],
  }));
  assertEquals(rows.find(r => r.sku === "FESTO-193986")!.verifiering, "ej_uppfyllt");
});


// ── Slaglängd som ingen angett ───────────────────────────────────────────────
// Hittat 2026-10-02 i en genomgång av fyra typfall: ett stoppdon för 5 kg
// kartonger fick "AVENTICS KPZ Ø20 kompaktcylinder, 5 mm slag", och ett
// plock-och-placera med vakuum fick Ø16 med 5 mm slag. Ett stoppdon måste resa
// sig upp i kartongens bana -- fem millimeter räcker inte till något.
//
// Rankningen rörs inte: actuatorTier:s beteende när inget krav finns är
// avsiktligt och regressionstestat. Det som saknades var att SÄGA att
// slaglängden saknas i stället för att välja åt kunden och tiga.
Deno.test("slaglängd saknas: aktuatorn märks kraver_verifiering", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "AV-KPZ-20",
    primaryBrand: "aventics",
    requiredStrokeMm: 0,
    primarySpecs: { stroke_mm: "5 mm", bore_mm: 20 },
    products: [],
  }));
  const primar = rows.find(r => r.sku === "AV-KPZ-20");
  assertEquals(primar!.verifiering, "kraver_verifiering");
  assert(/slagl[äa]ngd/i.test(primar!.verifieringsskal ?? ""), "skälet ska nämna slaglängd");
  assertEquals(bedomLosning(rows).bestallningsklar, false, "utan slaglängd är lösningen inte beställningsklar");
});

// En vridenhet har en vinkel, inte en slaglängd. Den ska inte fällas på ett
// mått den aldrig haft.
Deno.test("slaglängd: en produkt utan slagmått berörs inte", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "ARP-063-180",
    primaryBrand: "camozzi",
    requiredStrokeMm: 0,
    primarySpecs: { rotation_deg: "180", torque_nm: "12" },
    products: [],
  }));
  const primar = rows.find(r => r.sku === "ARP-063-180");
  assertEquals(primar!.verifiering, "ej_tillampligt");
});

// Räkningen finns för att tystnad inte ska läsas som godkännande.
Deno.test("bedomLosning räknar hur mycket som faktiskt prövades", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL",
    primaryBrand: "festo",
    requiredStrokeMm: 200,
    kravTempC: 90,
    primarySpecs: { stroke_mm: "200 mm", temp_range: "-20…+120" },
    products: [],
  }));
  const dom = bedomLosning(rows);
  assertEquals(dom.kontrollerat.verifierade, 1, "primären prövades mot temperaturkravet");
  assert(dom.kontrollerat.rader > 1, "listan har fler rader än primären");
  const k = dom.kontrollerat;
  assertEquals(k.rader, k.verifierade + k.utan_krav + k.blockerande + k.underlag_saknas + k.stods_inte + k.ej_tillampligt + k.konfiguration);
});

// ── Lådsorteringstestet 2026-10-13 ──────────────────────────────────────────
Deno.test("slaget som avviker från önskad rörelse är en öppen konfigurationspunkt", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL", primaryBrand: "festo", requiredStrokeMm: 350,
    primarySpecs: { stroke_mm: "400 mm", bore_mm: "32" }, products: [],
  }));
  const primar = rows.find(r => r.sku === "FE-CYL")!;
  assertEquals(primar.verifiering, "avvikelse");
  assert(/400 mm slag; önskad rörelse är 350 mm/.test(primar.verifieringsskal!), primar.verifieringsskal);
  assert(/dokumenterad lösning/.test(primar.verifieringsskal!));
  // Blockerar inte: valet är vanligt och ofta rätt, men ska göras.
  assertEquals(bedomLosning(rows).blockerande.some(b => b.sku === "FE-CYL"), false);
  assertEquals(bedomLosning(rows).kontrollerat.konfiguration >= 1, true);
});

Deno.test("matningstryck och spänning prövas per rad, och luckor sägs ut", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL", primaryBrand: "festo", requiredStrokeMm: 400,
    primarySpecs: { stroke_mm: "400 mm", bore_mm: "32", operating_pressure: "1–10 bar" },
    products: [], kravTryckBar: 6, kravSpanning: { volt: 24, typ: "DC" }, kravMiljo: "torr, lätt damm",
  }));
  const primar = rows.find(r => r.sku === "FE-CYL")!;
  assertEquals(primar.verifiering, "verifierad");
  assert(/Kontrollerat mot angivna krav: tryck 6 bar \(artikeln klarar 1–10 bar\)/.test(primar.verifieringsskal!), primar.verifieringsskal);
  assert(/Automatisk kontroll stöds inte för: miljö \(torr, lätt damm\)/.test(primar.verifieringsskal!), primar.verifieringsskal);
  assertEquals(primar.kontroller!.map(k => k.utfall), ["uppfyllt", "stods_inte"]);
  // Ventilen saknar uppgifter i fixturen: underlag saknas, ingen tyst godkänning.
  const ventil = rows.find(r => r.kind === "valve");
  if (ventil && ventil.sku !== "SPECIFY") {
    assert(ventil.kontroller!.some(k => k.utfall === "underlag_saknas"), JSON.stringify(ventil.kontroller));
    assert(ventil.verifiering !== "verifierad");
  }
});

Deno.test("ett tryck artikeln inte klarar fäller raden", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FE-CYL", primaryBrand: "festo", requiredStrokeMm: 100,
    primarySpecs: { stroke_mm: "100 mm", bore_mm: "32", max_pressure: "7 bar" },
    products: [], kravTryckBar: 10,
  }));
  const primar = rows.find(r => r.sku === "FE-CYL")!;
  assertEquals(primar.verifiering, "ej_uppfyllt");
  assert(/tryck 10 bar uppfylls inte: artikeln klarar max 7 bar/.test(primar.verifieringsskal!), primar.verifieringsskal);
});


// ── Familjens borrning i följdraderna (hittat 2026-10-02) ────────────────────
// En last om 45 kg, vertikal, operatör under lasten. Primären FESTO-193986
// har bore_mm "8–63". Stångbromsen skulle beställas i "Ø8" -- firstNumAbs tog
// spannets första tal. handleBom väljer nu storleken via familjeborrning() och
// lämnar den i primaryBoreMm.
const DSNU_SPANN = { bore_mm: "8–63", stroke_mm: "500 mm" };

Deno.test("familj: stångbromsen följer storleken som valts för lasten", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FESTO-193986", primaryIsFamilyProd: true, primaryBoreMm: 50,
    primarySpecs: DSNU_SPANN, isVerticalLoad: true, isRodLock: true,
    products: [prod("FESTO-193986", "cylinder", "festo", DSNU_SPANN)],
  }));
  const las = rows.find(r => r.kind === "rod_lock");
  assert(las, "stångbroms ska finnas");
  assert(/Ø50/.test(las!.reason), `stångbromsen ska nämna Ø50: ${las!.reason}`);
  assert(!/Ø8\b/.test(las!.reason) && !/Ø63/.test(las!.reason), "aldrig ett tal ur spannet");
});

Deno.test("familj utan last: följdraderna påstår ingen borrning", () => {
  // Normaliserade specar har bore_mm = familjens max (63). Varken det eller
  // spannets första tal får bli stångbromsens storlek.
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FESTO-193986", primaryIsFamilyProd: true, primaryBoreMm: 0,
    primarySpecs: DSNU_SPANN, isVerticalLoad: true, isRodLock: true, isMounting: true,
    products: [prod("FESTO-193986", "cylinder", "festo", DSNU_SPANN)],
  }));
  for (const r of rows.filter(r => r.kind === "rod_lock" || r.kind === "mount")) {
    assert(!/Ø\d/.test(r.reason), `${r.kind} ska inte gissa en borrning: ${r.reason}`);
  }
  assert(/cylinderns borrning/.test(rows.find(r => r.kind === "rod_lock")!.reason));
});

Deno.test("familj: primärradens motivering säger vilken storlek som ska beställas", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FESTO-193986", primaryIsFamilyProd: true, primaryBoreMm: 50,
    primarySpecs: DSNU_SPANN, requiredStrokeMm: 400,
    products: [],
  }));
  const primar = rows.find(r => r.sku === "FESTO-193986")!;
  assert(/beställ i Ø50/.test(primar.reason), primar.reason);
  assertEquals(primar.verifiering, "kraver_konfiguration");
  assert(/Beställ i Ø50/.test(primar.verifieringsskal ?? ""), primar.verifieringsskal);
});

Deno.test("familj: en kommalista räknas också som familj", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "SMC-CQ2", primaryBrand: "smc", requiredStrokeMm: 50,
    primarySpecs: { bore_mm: "12,16,20,25,32,40,50,63", stroke_mm: "300 mm" },
    products: [],
  }));
  assertEquals(rows.find(r => r.sku === "SMC-CQ2")!.verifiering, "kraver_konfiguration");
});

Deno.test("enskild artikel: stångbromsen följer artikelns egen borrning som förut", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "0822040200", primaryBoreMm: 0,
    primarySpecs: { bore_mm: "40 mm" }, isVerticalLoad: true, isRodLock: true,
    products: [prod("0822040200", "cylinder", "bosch-rexroth", { bore_mm: "40 mm", stroke_mm: "200 mm" })],
  }));
  assert(/Ø40/.test(rows.find(r => r.kind === "rod_lock")!.reason));
});


// ── Ventilraden ska vara en 5/2-vägs styrventil ─────────────────────────────
// Hittat 2026-10-06: raden tog den första produkten i kategorin "valve". I
// drift var det en 5/2-ventil av en slump; nästa i kön var en vakuumejektor.
const namngiven = (sku: string, name: string, specs: Record<string, unknown> = {}): CatalogProduct =>
  ({ ...prod(sku, "valve", "festo", specs), name });

Deno.test("ventilraden väljer en 5/2-ventil, inte spole, ejektor eller kulventil", () => {
  const pool = [
    namngiven("FE-VADMI-95-AP", "VADMI-95 vakumejektor M5"),
    namngiven("FESTO-4526", "Festo MSFG-12 magnetspole 12 V DC"),
    namngiven("FESTO-4745214", "Festo VZBE kulventil G1/4"),
    namngiven("FE-VZWE-1-M22C-G18-135", "VZWE-1 2/2-ventil G1/8"),
    namngiven("FE-VUVG-L10-M52-MT-M5", "VUVG-L10 5/2 monostabil M5"),
  ];
  assertEquals(findCatalogProductByType("valve", pool)?.sku, "FE-VUVG-L10-M52-MT-M5");
  assertEquals(arStyrventil52(namngiven("FESTO-533378", "Festo VMPA1 ventil", { function: "5/2 monostabil" })), true);
});

Deno.test("utan 5/2-ventil i poolen blir raden SPECIFY, inte fel komponent", () => {
  const pool = [namngiven("FE-VADMI-95-AP", "VADMI-95 vakumejektor M5"), namngiven("FESTO-4526", "Festo MSFG-12 magnetspole 12 V DC")];
  assertEquals(findCatalogProductByType("valve", pool), null);
});

// ── Miljö och säkerhetsnivå (2026-10-08) ─────────────────────────────────────
// En doseringslinje med "frätande vätskor" fick "KRAV IP69K", och "nödstopp"
// gav "KRAV SIL 2 / PLd" -- ett krav ingen ställt.
Deno.test("korrosiv miljö utan spolning: materialrad, ingen IP69K", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", isWashdown: true, isSpolmiljo: false, isFoodGrade: false }));
  assert(rows.some((r) => /Korrosiv miljö/.test(r.role)), "korrosionsraden saknas");
  assert(!rows.some((r) => /IP69K/.test(`${r.role} ${r.reason}`)), "IP69K ska inte krävas");
});

Deno.test("spolmiljö: IP69K-raden finns kvar", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", isWashdown: true, isSpolmiljo: true }));
  assert(rows.some((r) => /Washdown IP69K/.test(r.role)));
});

// En förpackningsmaskin för livsmedel spolas inte alltid. IP69K är ett krav
// först när den gör det (granskningen 2026-12-23).
Deno.test("livsmedel utan spolning: hygienrad, IP69K bara som villkor", () => {
  for (const locale of ["sv", "en", "de", "es"]) {
    const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", isWashdown: true, isSpolmiljo: false, isFoodGrade: true, locale }));
    const rad = rows.find((r) => /Livsmedelsmiljö|Food environment|Lebensmittelumgebung|Entorno alimentario/.test(r.role));
    assert(rad, `${locale}: hygienraden saknas`);
    assert(/NSF H1/.test(rad.reason), rad.reason);
    assert(!rows.some((r) => /Washdown IP69K|KRAV IP69K|REQUIRED IP69K|ANFORDERUNG IP69K|REQUISITO IP69K/.test(`${r.role} ${r.reason}`)), locale);
  }
});

Deno.test("säkerhetsfunktion utan angiven nivå: ingen nivå skrivs ut", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", isSilSafety: true, sakerhetsniva: null }));
  const rad = rows.find((r) => /Säkerhetsfunktion/.test(r.role))!;
  assert(rad, "säkerhetsraden saknas");
  assert(!/SIL\s?2|PLd|PL d\b(?!.*krävs normalt)/.test(rad.role), rad.role);
  assert(!/VFS/.test(rad.reason), "SMC VFS är ingen säkerhetsventil");
});

Deno.test("säkerhetsfunktion med angiven nivå: nivån står i raden", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", isSilSafety: true, sakerhetsniva: "PL d" }));
  assert(rows.some((r) => r.role === "⚠️ Säkerhetsventil för PL d"));
});

// ── Kundlösningens produktförslag (2026-10-08) ───────────────────────────────
// Slakteri och livsmedel med spolning föreslog SMC HY "IP69K/316L" (aluminiumhus,
// enligt SMC inte för livsmedelszonen), Rexroth "EMC-HD-XC" och Parker ETH
// "Washdown" (IP54/IP65). Förslagen ska bara innehålla belagda uppgifter.
const OBELAGDA = /\bHY-?Serie|serie SMC HY|EMC-HD|\bETH\b|316L|P1S (Stainless )?Washdown/i;

for (const [fall, text] of [
  ["slakteri, vertikal last", "Lyftcylinder på slakteri som lyfter slaktkroppar vertikalt, 40 kg, daglig högtryckstvätt"],
  ["mejeri, horisontell", "Skjutcylinder för förpackningslinje i mejeri, daglig högtryckstvätt, livsmedelszon"],
] as const) {
  Deno.test(`kundlösning (${fall}): inga obelagda produktpåståenden, på alla språk`, () => {
    const h = detectHazards(text, {}, "sv");
    assert(h.isWashdown && h.isFoodGrade, "förfrågan ska tolkas som livsmedel + spolning");
    for (const locale of ["sv", "en", "de", "es"]) {
      const why = buildCustomSolutionOption(0, locale, 0, true, h).why;
      assert(!OBELAGDA.test(why), `${locale}: ${why}`);
      assert(/Parker P1S/.test(why) && /SMC HF2A-LEY/.test(why), `${locale}: belagda förslag saknas`);
      assert(/IP67/.test(why) || !h.isVerticalLoad, `${locale}: kablarnas IP67 ska nämnas`);
    }
  });
}

// ── ATEX, torrum och hydraulik (2026-10-11) ──────────────────────────────────
// Samma funktion påstod "NAMUR/IECEx-certifierade" (NAMUR är ett gränssnitt),
// "Parker P1X ATEX", "SMC CDQMB-ATEX", "SMC 25-serien … PFPE-smord", "Parker
// HMI/HYD", "Rexroth CDL1" och SMC CH för 350 bar. Kontrollerat mot databladen
// i knowledge_chunks och tillverkarnas sidor.
const OBELAGDA_2 = /NAMUR\/IECEx|P1X|CDQMB|PFPE|HMI\/HYD|CDL1|25-serie|25-Serie|anger ingen IP-klass|states no IP rating|nennt keine IP|no indica grado IP|350 bar/i;

Deno.test("kundlösningen: inga obelagda ATEX-, torrums- eller hydraulikpåståenden, på alla språk", () => {
  const h = detectHazards("Slakteri med daglig högtryckstvätt, vertikalt lyft, ATEX zon 1, torrum för batterier, hydraulik 250 bar", {}, "sv");
  const ctx = { ...h, isAtex: true, isBatteryDryroom: true, isHydraulic: true, isWashdown: true, isFoodGrade: true, isVerticalLoad: true };
  for (const locale of ["sv", "en", "de", "es"]) {
    const why = buildCustomSolutionOption(0, locale, 0, true, ctx).why;
    assert(!OBELAGDA.test(why) && !OBELAGDA_2.test(why), `${locale}: ${why}`);
    assert(/DSBF/.test(why) && /25A/.test(why) && /HMI/.test(why), `${locale}: belagda exempel saknas`);
  }
  const torrum = buildMandatoryBomRows(bomCtx({ primarySku: "SMC-LEY", primaryBrand: "smc", isElectric: true, isBatteryDryroom: true }));
  for (const r of torrum) assert(!OBELAGDA_2.test(`${r.role} ${r.reason}`), r.reason);
});

// ── Servoaxlar (Geminis testfall 2026-10-11) ─────────────────────────────────
Deno.test("servoaxel i hög fart: ändstopp rekommenderas, ingen obligatorisk stötdämpare", () => {
  const el = buildMandatoryBomRows(bomCtx({ primarySku: "FESTO-EGC-TB", isElectric: true, isHighSpeed: true }));
  assert(!el.some((r) => r.kind === "shock_absorber"), "ingen obligatorisk stötdämpare på en servoaxel");
  const rad = el.find((r) => /Rekommenderas/.test(r.role))!;
  assert(rad && rad.kind === "warning" && !/cylinder/i.test(rad.reason), JSON.stringify(rad));
  // En snabb cylinder har kvar kravet.
  const pn = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", isHighSpeed: true }));
  assert(pn.some((r) => r.kind === "shock_absorber" && /OBLIGATORISK/.test(r.reason)));
});

Deno.test("absolut noggrannhet med kuggrem ger linjärt mätsystem; utskjutande last en momentkontroll", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "FESTO-EGC-TB", isElectric: true, precisionMm: 0.1, absolutNoggrannhet: true, utskjutandeLast: true,
    primarySpecs: { drive: "Toothed belt, recirculating ball bearing guide" },
  }));
  assert(rows.some((r) => /Linjärt mätsystem/.test(r.role) && r.sku === "SPECIFY"), "mätsystemet saknas");
  assert(rows.some((r) => /Utskjutande last/.test(r.role) && r.kind === "warning"), "momentkontrollen saknas");
  // Repeterbarhet räcker för remmen: inget mätsystem.
  const rep = buildMandatoryBomRows(bomCtx({ primarySku: "FESTO-EGC-TB", isElectric: true, precisionMm: 0.1, absolutNoggrannhet: false,
    primarySpecs: { drive: "Toothed belt" } }));
  assert(!rep.some((r) => /Linjärt mätsystem/.test(r.role)));
});


// ── Gripdon som primär (sajtkritiken 2026-10-14) ────────────────────────────
// I drift gav "Lyfta lådor 50 kg vertikalt 400 mm" med svaret "Med gripdon som
// klämmer" ett gripdon på 170 N som primär aktuator, märkt "Kontrollerat mot
// angivna krav", med backventil och stångbroms Ø32 på gripdonet.
Deno.test("ett gripdon som primär prövas mot gripkraften, och lyftet blockerar i stället för att försvinna", () => {
  const h = detectHazards("Lyfta lådor 50 kg med gripdon, lasten får inte falla, personal arbetar under, stångbroms krävs. 6 bar.", {}, "sv");
  assert(h.isVerticalLoad);
  const rows = buildMandatoryBomRows(bomCtx({
    ...h, kravTryckBar: 6,
    primarySku: "MW-P1-32", primaryCategory: "gripper", primarySpecs: { clamping_force: 170, operating_pressure: "2-8 bar" },
  }));
  assertEquals(rows[0].verifiering, "ej_uppfyllt");
  assert(rows[0].kontroller?.some((k) => /gripkraft/.test(k.krav) && k.utfall === "ej_uppfyllt"), JSON.stringify(rows[0].kontroller));
  assert(/uppfylls inte/.test(rows[0].verifieringsskal ?? ""), rows[0].verifieringsskal);
  // Inga cylinderrader på gripdonet ...
  assert(!rows.some((r) => r.kind === "check_valve"), "backventilen hör till en lyftande cylinder");
  assert(!rows.some((r) => r.kind === "rod_lock" && r.sku !== "SPECIFY"));
  // ... men lyftet och dess fallskydd står kvar som ett blockerande krav.
  const lyft = rows.find((r) => /Lyftet ingår inte/.test(r.role));
  assert(lyft, "lyftraden saknas");
  assertEquals(lyft.verifiering, "ej_uppfyllt");
  assert(!/Ingen artikel i katalogen/.test(lyft.verifieringsskal ?? ""), "katalogen har lyftcylindrar; påståendet vore falskt");
  assertEquals(bedomLosning(rows).bestallningsklar, false);
  // Raden är en anmärkning, ingen stångbroms: den kopplas inte till gripdonet
  // (granskningen 2026-10-14).
  assertEquals(lyft.kind, "warning");
  const i = rows.indexOf(lyft);
  assert(!deriveBomConnections(rows).some((c) => c.fromIndex === i || c.toIndex === i), "lyftraden kopplad");
  // Greppet ska också hålla vid tryckfall.
  const grepp = rows.find((r) => /Greppet ska hålla vid tryckfall/.test(r.role));
  assertEquals(grepp?.verifiering, "kraver_verifiering");
});

// ── Granskningen 2026-10-14, omgång 2 ────────────────────────────────────────

const GRIPDON_OK = { clamping_force: "6000 N", operating_pressure: "2–8 bar" };

Deno.test("'får inte falla vid tryckfall' utan vertikal last försvinner inte för ett gripdon", () => {
  const h = detectHazards("Gripdon för 5 kg detaljer, detaljen får inte falla vid tryckfall. 6 bar.", {}, "sv");
  assert(!h.isVerticalLoad && h.isRodLock);
  const rows = buildMandatoryBomRows(bomCtx({ ...h, kravTryckBar: 6, primarySku: "G1", primaryCategory: "gripper", primarySpecs: GRIPDON_OK }));
  const grepp = rows.find((r) => /Greppet ska hålla vid tryckfall/.test(r.role));
  assertEquals(grepp?.verifiering, "kraver_verifiering");
  assert(!rows.some((r) => r.kind === "rod_lock"), "ingen stångbroms på ett gripdon");
  assertEquals(bedomLosning(rows).bestallningsklar, false);
  // En sugkopp får samma krav på vakuumet.
  const v = buildMandatoryBomRows(bomCtx({ ...h, primarySku: "V1", primaryCategory: "vacuum" }));
  assert(v.some((r) => /Vakuumet ska hålla vid tryckfall/.test(r.role) && r.verifiering === "kraver_verifiering"));
});

Deno.test("fleraxligt med Z-axel: lyftet ingår och behåller sitt fallskydd", () => {
  const h = detectHazards("Plocka detaljer 5 kg ur en låda med gripdon och lyfta upp dem, flytta i sidled", { slag_x_sidled_mm: "600", slag_z_hojd_mm: "150" }, "sv");
  assert(h.isMultiAxis && h.isVerticalLoad, JSON.stringify(h.perAxisStrokes));
  const rows = buildMandatoryBomRows(bomCtx({ ...h, primarySku: "G1", primaryCategory: "gripper", primarySpecs: GRIPDON_OK }));
  assert(rows.some((r) => /Z-axel/.test(r.role) && r.kind === "actuator"), rows.map((r) => r.role).join(" | "));
  assert(rows.some((r) => r.kind === "check_valve"), "Z-axelns backventil saknas");
  assert(!rows.some((r) => /Lyftet ingår inte/.test(r.role)), "lyftet ingår ju");
  assert(!/axel/.test(rows[0].role), `gripdonet är ingen axel: ${rows[0].role}`);
});

Deno.test("ATEX: ett gripdon utan ATEX-märkning blir inte grönt för att gripkraften räcker", () => {
  const h = detectHazards("Gripa detaljer 5 kg i ATEX zon 1. 6 bar.", {}, "sv");
  assert(h.isAtex);
  const rows = buildMandatoryBomRows(bomCtx({ ...h, kravTryckBar: 6, primarySku: "G1", primaryCategory: "gripper", primarySpecs: GRIPDON_OK }));
  assertEquals(rows[0].verifiering, "kraver_verifiering");
  assert(rows[0].kontroller?.some((k) => k.krav === "ATEX" && k.utfall === "underlag_saknas"));
});

Deno.test("okänd gripkraft eller okänt krav ger aldrig en grön gripdonsrad", () => {
  const h = detectHazards("Gripa lådor 20 kg. 6 bar.", {}, "sv");
  const utanKraft = buildMandatoryBomRows(bomCtx({ ...h, kravTryckBar: 6, primarySku: "G1", primaryCategory: "gripper", primarySpecs: { operating_pressure: "2–8 bar" } }));
  assertEquals(utanKraft[0].verifiering, "kraver_verifiering");
  assert(/Gripkraften kan inte prövas/.test(utanKraft[0].verifieringsskal ?? ""));
  const tomma = buildMandatoryBomRows(bomCtx({ ...h, primarySku: "G1", primaryCategory: "gripper", primarySpecs: {} }));
  assertEquals(tomma[0].verifiering, "kraver_verifiering");
  const utanMassa = detectHazards("Gripdon för detaljer. 6 bar.", {}, "sv");
  const okantKrav = buildMandatoryBomRows(bomCtx({ ...utanMassa, kravTryckBar: 6, primarySku: "G1", primaryCategory: "gripper", primarySpecs: GRIPDON_OK }));
  assertEquals(okantKrav[0].verifiering, "kraver_verifiering");
  assert(/varken lastens massa eller gripkraften/.test(okantKrav[0].verifieringsskal ?? ""), okantKrav[0].verifieringsskal);
});

Deno.test("ett gripdon som inte räcker sägs ut även när temperaturuppgiften saknas", () => {
  const h = detectHazards("Gripa lådor 50 kg vid 90 °C. 6 bar.", {}, "sv");
  const rows = buildMandatoryBomRows(bomCtx({ ...h, kravTempC: 90, primarySku: "G1", primaryCategory: "gripper", primarySpecs: { clamping_force: "170 N" } }));
  assertEquals(rows[0].verifiering, "ej_uppfyllt");
  assert(/gripkraft/.test(rows[0].verifieringsskal ?? ""), rows[0].verifieringsskal);
});

Deno.test("hållkraft under lastens tyngd sänker inte kravet", () => {
  const h = detectHazards("Gripdon för 50kg låda, hållkraft 200 N. 6 bar.", {}, "sv");
  const rows = buildMandatoryBomRows(bomCtx({ ...h, primarySku: "G1", primaryCategory: "gripper", primarySpecs: { clamping_force: "508 N" } }));
  assertEquals(rows[0].verifiering, "ej_uppfyllt");
});

Deno.test("en gripdonsserie som räcker i största storleken konfigureras efter gripkraften", () => {
  const h = detectHazards("Gripa lådor 50 kg. 6 bar.", {}, "sv");
  const rows = buildMandatoryBomRows(bomCtx({
    ...h, primarySku: "FESTO-HGPT-B", primaryCategory: "gripper", primaryIsFamilyProd: true, primaryBoreMm: 16,
    primarySpecs: { sizes: "16, 20, 25, 35, 40, 50, 63, 80", gripping_force_closing_N: "106–6300 N" },
  }));
  assertEquals(rows[0].verifiering, "kraver_konfiguration");
  assert(/minst 5000 N/.test(rows[0].verifieringsskal ?? ""), rows[0].verifieringsskal);
  assert(!/Ø16/.test(`${rows[0].reason} ${rows[0].verifieringsskal}`), "storleken väljs efter gripkraften, inte en borrning");
});

Deno.test("ett befintligt lyft blockerar inte, men prövas inte heller", () => {
  const h = detectHazards("Gripdonet sitter på en Z-axel som redan har stångbroms och lyfter 5 kg.", {}, "sv");
  assert(h.isVerticalLoad && h.befintligtLyft);
  const rows = buildMandatoryBomRows(bomCtx({ ...h, primarySku: "G1", primaryCategory: "gripper", primarySpecs: GRIPDON_OK }));
  assertEquals(rows.find((r) => /Lyftet ingår inte/.test(r.role))?.verifiering, "stods_inte");
});

Deno.test("cylindertillbehör hör inte till ett gripdon", () => {
  const h = detectHazards("Parallellgripare som griper 1 kg detaljer i en monteringsstation, snabb, styrd, 6 bar", {}, "sv");
  const rows = buildMandatoryBomRows(bomCtx({ ...h, isGuided: true, isHighSpeed: true, isMounting: true, primarySku: "G1", primaryCategory: "gripper", primarySpecs: GRIPDON_OK }));
  assert(!rows.some((r) => r.kind === "mount" || r.kind === "shock_absorber"), rows.map((r) => r.role).join(" | "));
});

Deno.test("ett gripdon som når kravet prövas och godkänns på primärens råa specar", () => {
  const h = detectHazards("Gripa lådor 50 kg i en fixtur. 6 bar.", {}, "sv");
  assert(!h.isVerticalLoad);
  const rows = buildMandatoryBomRows(bomCtx({
    ...h, kravTryckBar: 6,
    primarySku: "GRIP-6000", primaryCategory: "gripper", primarySpecs: { clamping_force: 6000, operating_pressure: "2-8 bar" },
  }));
  assert(rows[0].kontroller?.some((k) => /gripkraft/.test(k.krav) && k.utfall === "uppfyllt"), JSON.stringify(rows[0].kontroller));
  assert(!rows.some((r) => /Lyftande aktuator/.test(r.role)), "inget lyft beskrivet");
});

Deno.test("kolvkraften i force_n är ingen gripkraft", () => {
  // Normaliserade specar räknar force_n ur borrningen; den får inte läsas som
  // gripdonets kraft (granskningen 2026-10-14).
  const h = detectHazards("Gripa lådor 20 kg. 6 bar.", {}, "sv");
  const rows = buildMandatoryBomRows(bomCtx({
    ...h, kravTryckBar: 6,
    primarySku: "GRIP-X", primaryCategory: "gripper", primarySpecs: { force_n: 754, bore_mm: 40, operating_pressure: "2-8 bar" },
  }));
  const k = rows[0].kontroller?.find((x) => /gripkraft/.test(x.krav));
  assertEquals(k?.utfall, "underlag_saknas");
});

Deno.test("fleraxligt med Z-axel: fallskyddet sitter på Z-axeln, inte på gripdonet", () => {
  const h = detectHazards("Plocka detaljer 5 kg ur en låda med gripdon och lyfta upp dem, flytta i sidled, lasten får inte falla", { slag_x_sidled_mm: "600", slag_z_hojd_mm: "150" }, "sv");
  const rows = buildMandatoryBomRows(bomCtx({ ...h, primarySku: "G1", primaryCategory: "gripper", primarySpecs: GRIPDON_OK }));
  const z = rows.findIndex((r) => /Z-axel/.test(r.role));
  assert(z > 0, rows.map((r) => r.role).join(" | "));
  const kopplingar = deriveBomConnections(rows);
  for (const kind of ["check_valve", "rod_lock"]) {
    const i = rows.findIndex((r) => r.kind === kind);
    assert(i >= 0, kind + " saknas");
    assert(kopplingar.some((c) => c.fromIndex === i && c.toIndex === z && c.relation === "mounted_on"), `${kind} sitter inte på Z-axeln: ${JSON.stringify(kopplingar.filter((c) => c.fromIndex === i))}`);
  }
});

Deno.test("backventilraden fylls bara av en pilotstyrd backventil, aldrig av SMC AKH (kundgranskning 2026-11-13)", async () => {
  const { findCatalogProductByType, arPilotbackventil } = await import("./bom-builder.ts");
  const akh = { sku: "SMC-AKH08A-02S", name: "AKH08A-02S Check valve 8mm tube G1/4", category: "check-valve" } as never;
  const hgl = { sku: "FE-HGL-1-4-B", name: "HGL-1/4-B Backslagsventil (pilot-operated check valve) G1/4", category: "check-valve" } as never;
  assertEquals(arPilotbackventil(akh), false);
  assertEquals(arPilotbackventil(hgl), true);
  assertEquals(findCatalogProductByType("check-valve", [akh, hgl])?.sku, "FE-HGL-1-4-B");
  assertEquals(findCatalogProductByType("check-valve", [akh]), null);
});

Deno.test("vakuum som huvudkomponent: antal koppar ur kravet, ejektor, vakuumvakt, inga cylinderrader (kundgranskning 2026-11-13)", () => {
  const h = detectHazards("Sugkoppar som håller kartonger på 12 kg medan de lyfts av med handkraft, 6 bar, ändlägesgivare", {}, "sv");
  const rows = buildMandatoryBomRows(bomCtx({
    ...h, primarySku: "VTCL-40", primaryCategory: "vacuum", primarySpecs: { cup_diameter_mm: 40 },
    products: [
      { sku: "FESTO-VN", name: "VN – Vacuum Ejector", category: "vacuum", brand: "festo", key_specs: { type: "ejector" } },
      { sku: "SMC-ZSE10", name: "ZSE10 Vacuum switch", category: "sensor", brand: "smc", key_specs: {} },
      { sku: "V32", name: "3/2-ventil NC G1/8", category: "valve", brand: "smc", key_specs: {} },
    ],
  }));
  const kopp = rows[0];
  // 12 kg × 9,81 × 2 ≈ 235 N; Ø40 ≈ 50 N per kopp -> 5 koppar.
  assertEquals(kopp.quantity, 5, kopp.reason);
  assert(rows.some((r) => r.kind === "ejector" && r.sku === "FESTO-VN"), "ejektor");
  assert(rows.some((r) => r.role === "Vakuumvakt" && r.sku === "SMC-ZSE10"), "vakuumvakt");
  assert(rows.some((r) => r.kind === "valve" && /ejektorn/.test(r.role)), "ventil för ejektorn, inte en 5/2 för en cylinder");
  assert(!rows.some((r) => r.kind === "flow_control"), "inga strypbackventiler på cylinderportar");
  assert(!rows.some((r) => r.kind === "sensor" && /ändläge/i.test(`${r.role} ${r.reason}`)), "inga ändlägesgivare");
});

Deno.test("vakuum med sidledsrörelse räknar med acceleration (lastfall II)", async () => {
  const { griporgansKrav } = await import("./signals.ts");
  assertEquals(griporgansKrav("vacuum", { gripForceN: 0, holdingForceN: 0, loadKg: 12 }).n, 235);
  assertEquals(griporgansKrav("vacuum", { gripForceN: 0, holdingForceN: 0, loadKg: 12, isMultiAxis: true }).n, 379);
});

Deno.test("en rad utan vald artikel gör stycklistan icke beställningsklar", () => {
  const dom = bedomLosning([
    { sku: "P1D-S050MS-0200", quantity: 1, kind: "actuator", role: "Primär aktuator", reason: "" },
    { sku: "SPECIFY", quantity: 1, kind: "valve_terminal", role: "Ventilö", reason: "" },
  ]);
  assertEquals(dom.bestallningsklar, false);
  assert(dom.blockerande.some((b) => b.role === "Ventilö"));
});

Deno.test("ventilön följer angiven fältbuss, och utan buss kallas den inte obligatorisk (kundgranskning 2026-11-13)", () => {
  const produkter = [
    { sku: "FE-MPA-S-EX1-8", name: "Ventilterminal MPA-S, 8 ventilplatser, IO-Link", category: "valve-terminal", brand: "festo", key_specs: { fieldbus: "IO-Link" } },
    { sku: "FESTO-CPX-AP", name: "CPX-AP ventilterminal", category: "valve-terminal", brand: "festo", key_specs: { fieldbus: "EtherNet/IP, PROFINET, EtherCAT" } },
  ];
  const medBuss = detectHazards("Station med 12 cylindrar, S7-1500 via PROFINET", {}, "sv");
  const a = buildMandatoryBomRows(bomCtx({ ...medBuss, valveTerminal: true, products: produkter }));
  const vtA = a.find((r) => r.kind === "valve_terminal")!;
  assertEquals(vtA.sku, "FESTO-CPX-AP");
  assert(/PROFINET/.test(vtA.reason) && /OBLIGATORISK/.test(vtA.reason), vtA.reason);
  const utanBuss = detectHazards("Station med fyra cylindrar som styrs av en PLC", {}, "sv");
  const b = buildMandatoryBomRows(bomCtx({ ...utanBuss, valveTerminal: true, products: produkter }));
  const vtB = b.find((r) => r.kind === "valve_terminal")!;
  assert(/^Rekommenderas/.test(vtB.reason) && !/OBLIGATORISK/.test(vtB.reason), vtB.reason);
});

Deno.test("ingen PLC och servoaxlar i en pneumatisk station syns som egna rader (kundgranskning 2026-11-13)", () => {
  const h = detectHazards("Station med 12 cylindrar Ø32 och 2 servoaxlar, 24 givare", { manovrering: "Har ingen PLC än – föreslå något" }, "sv");
  const rows = buildMandatoryBomRows(bomCtx({ ...h, unitCount: 12 }));
  assert(rows.some((r) => r.role === "⚠️ Styrning behövs"), "ingen PLC");
  assert(rows.some((r) => /Servoaxlarna ingår inte/.test(r.role)), "servoaxlarna");
});

// ── Axlarna i en fleraxlig vakuumlösning (kundgranskningen 2026-11-13) ────────
// Drift: "Palleteringscell … 12 kg med sugkoppar: lyftslag 600 mm, sidled
// 1200 mm" fick AVENTICS GPC-BV Ø12 100 mm på båda axlarna, en enda kopp och
// ingen ejektor.

const GPC12 = { sku: "0822061004", name: "AVENTICS GPC-BV Ø12 100mm Guide Cylinder", category: "cylinder", brand: "aventics", key_specs: { bore_mm: "12" } };
const ISO_FAM = { sku: "FESTO-DSBC", name: "DSBC ISO 15552 cylinder", category: "cylinder", brand: "festo", key_specs: { bore_mm: "32–125", stroke_mm: "2000 mm", is_family: true } };
const RUND16 = { sku: "R16-800", name: "Rundcylinder Ø16 800 mm", category: "cylinder", brand: "x", key_specs: { bore_mm: "16", stroke_mm: "800 mm" } };
const STANGLOS = { sku: "SMC-MY1B", name: "MY1B Rodless cylinder", category: "cylinder", brand: "smc", key_specs: { bore_mm: "25–63", stroke_mm: "5000 mm", is_family: true, cylinder_type: "Rodless cylinder, ball rail guide" } };

Deno.test("findAxisActuator: slaget ska räcka och en lyftaxel ska orka lasten", () => {
  // 12 kg × 9,81 × 2 = 235 N -> minst Ø26 vid 6 bar med tätningsförluster.
  assertEquals(findAxisActuator([GPC12], 600, false, { kraftN: 235 }), null, "100 mm slag räcker inte för 600");
  assertEquals(findAxisActuator([RUND16], 600, false, { kraftN: 235 }), null, "Ø16 orkar inte 235 N");
  assertEquals(findAxisActuator([GPC12, RUND16, ISO_FAM], 600, false, { kraftN: 235 })?.sku, "FESTO-DSBC");
  assertEquals(axelnsBorrning(ISO_FAM, 235), 32);
  // En lång vågrät axel med last tas helst kolvstångslös.
  assertEquals(findAxisActuator([ISO_FAM, STANGLOS], 1200, false, { vagrat: true })?.sku, "SMC-MY1B");
  // Utan slagkrav: som förut, första kandidaten.
  assertEquals(findAxisActuator([GPC12, ISO_FAM], 0, false)?.sku, "0822061004");
});

Deno.test("vakuum med lyft- och sidledsaxel: koppar, ejektor, vakuumvakt, ejektorventil och riktiga axlar", () => {
  const h = detectHazards("Palleteringscell som lyfter kartonger 12 kg med sugkoppar: lyftslag 600 mm, sidled 1200 mm, 8 cykler per minut, 6 bar", {}, "sv");
  assert(h.isMultiAxis, "fleraxlig");
  const rows = buildMandatoryBomRows(bomCtx({
    ...h, primarySku: "VTCL-40", primaryCategory: "vacuum", primarySpecs: { cup_diameter_mm: 40 },
    products: [
      GPC12, ISO_FAM, STANGLOS,
      { sku: "FESTO-VN", name: "VN – Vacuum Ejector", category: "vacuum", brand: "festo", key_specs: { type: "ejector" } },
      { sku: "SMC-ZSE10", name: "ZSE10 Vacuum switch", category: "sensor", brand: "smc", key_specs: {} },
      { sku: "V32", name: "3/2-ventil NC G1/8", category: "valve", brand: "smc", key_specs: {} },
    ],
  }));
  // 379 N (lyft plus sidledsacceleration) / ≈ 50 N per Ø40-kopp -> 8 koppar.
  assertEquals(rows[0].quantity, 8, rows[0].reason);
  assert(rows.some((r) => r.kind === "ejector" && r.sku === "FESTO-VN"), "ejektor");
  assert(rows.some((r) => r.role === "Vakuumvakt"), "vakuumvakt");
  // Med flera ventiler blir det en ventilö; ejektorns ventil sitter där.
  assert(rows.some((r) => (r.kind === "valve" && /ejektorn/.test(r.role)) || r.kind === "valve_terminal"), "ventil för ejektorn");
  const z = rows.find((r) => /Z-axel/.test(r.role));
  const x = rows.find((r) => /X-axel/.test(r.role));
  assertEquals(z?.sku, "FESTO-DSBC", z?.reason);
  assert(/Ø32/.test(z!.reason), z!.reason);
  assertEquals(x?.sku, "SMC-MY1B", x?.reason);
  assert(!rows.some((r) => r.sku === "0822061004"), "ingen Ø12/100 mm styrd cylinder");
});

Deno.test("en ventilterminal som primär får ingen andra ventilterminal (nattestet 2026-11-19)", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "TEST-VT8", valveTerminal: true, primaryCategory: "valve-terminal",
    products: [prod("TEST-VT8", "valve-terminal", "festo"), prod("TEST-VT16", "valve-terminal", "festo")],
  }));
  assertEquals(rows.filter((r) => r.kind === "valve_terminal").length, 0, rows.map((r) => r.kind).join(","));
  assert(!rows.some((r) => r.kind === "valve"), "ingen enskild ventil heller");
});

Deno.test("en kolvstångslös primär får en vagnbroms, inte en stångbroms (nattestet 2026-11-19)", () => {
  const rodless = { ...prod("TEST-RODLESS", "cylinder", "aventics"), name: "AVENTICS RTC-HD Ø40 kolvstångslös cylinder, 400 mm" };
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "TEST-RODLESS", isVerticalLoad: true, isRodLock: true, primaryBoreMm: 40,
    products: [rodless, { ...prod("TEST-LOCK40", "rod-lock", "festo"), key_specs: { bore_mm: "40" } }],
  }));
  const lock = rows.find((r) => r.kind === "rod_lock");
  assert(lock, rows.map((r) => r.kind).join(","));
  assert(/vagnen/i.test(lock!.role), lock!.role);
  assertEquals(lock!.sku, "SPECIFY");
});

Deno.test("hydraulik får inga tryckluftsrader (nattestet 2026-11-19)", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "CUSTOM-SOLUTION", isHydraulic: true }));
  for (const k of ["valve", "frl", "silencer", "flow_control", "tubing", "fitting", "check_valve"]) {
    assert(!rows.some((r) => r.kind === k), `${k}: ${rows.map((r) => r.kind).join(",")}`);
  }
});

Deno.test("två elektriska axlar får två motorer, drivare och kablar (nattestet 2026-11-19)", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "TEST-EGSK", isElectric: true, isMultiAxis: true, primaryBrand: "festo",
    perAxisStrokes: [{ axis: "X", stroke: 400 }, { axis: "Z", stroke: 100 }],
    products: [prod("TEST-EGSK", "electric-actuator", "festo"), prod("TEST-MOTOR", "servo-motor", "festo"), prod("TEST-DRIVE", "servo-drive", "festo"), prod("TEST-CABLE", "cable", "festo")],
  }));
  for (const k of ["motor", "drive", "cable"]) {
    const r = rows.find((x) => x.kind === k);
    assert(r, `${k} saknas: ${rows.map((x) => x.kind).join(",")}`);
    assertEquals(r!.quantity, 2, k);
    assert(/En per axel \(2 axlar\)/.test(r!.reason), r!.reason);
  }
});

Deno.test("pallstopp med stötdämpare får en stoppcylinder (nattestet 2026-11-19)", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "SMC-RB2015", primaryCategory: "shock-absorber",
    griporganText: "Pallstopp på en rullbana, pallarna väger upp till 800 kg och kommer i 0,3 m/s.",
  }));
  assert(/Stötdämpare/.test(rows[0].role), rows[0].role);
  assert(rows.some((r) => r.kind === "actuator" && r.sku === "SPECIFY" && /Stoppcylinder/.test(r.role)), rows.map((r) => r.role).join(" | "));
  const utan = buildMandatoryBomRows(bomCtx({ primarySku: "SMC-RB2015", primaryCategory: "shock-absorber", griporganText: "Stötdämpare till en linjärenhet" }));
  assert(!utan.some((r) => /Stoppcylinder/.test(r.role)));
});

Deno.test("vagnbromsen gäller även när primären inte finns i poolen, bara i primaryName", () => {
  const rows = buildMandatoryBomRows(bomCtx({
    primarySku: "R480146987", primaryCategory: "cylinder", primaryName: "AVENTICS RTC-HD Ø50 kolvstångslös cylinder, 600 mm",
    isVerticalLoad: true, isRodLock: true, primaryBoreMm: 50, locale: "es",
  }));
  const lock = rows.find((r) => r.kind === "rod_lock");
  assert(lock && /carro/i.test(lock.role), lock?.role);
});

Deno.test("två cylindrar på samma last får en varning om synkning (nattestet 2026-11-19)", () => {
  const rows = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", griporganText: "Två cylindrar som ska lyfta ett bord på 80 kg synkront 200 mm" }));
  assert(rows.some((r) => r.kind === "warning" && /synkning/.test(r.role)), rows.map((r) => r.role).join(" | "));
  const en = buildMandatoryBomRows(bomCtx({ primarySku: "TEST-PRIMARY", griporganText: "Lift a 50 kg fixture 500 mm" }));
  assert(!en.some((r) => /synk/i.test(r.role)));
});

Deno.test("pneumatisk portal: ventilplats, strypning, givare och kopplingar per axel (nattestet, omgång 4)", () => {
  const h = detectHazards("Gantry with x 500 mm, y 300 mm, z 150 mm for 2 kg parts, vacuum cups",
    { andlagesavkanning: "Yes, at both end positions", manovrering: "From a PLC" }, "en");
  assert(h.isMultiAxis && (h.perAxisStrokes?.length ?? 0) === 3, JSON.stringify(h.perAxisStrokes));
  const rtc = { sku: "R480147724", name: "AVENTICS RTC-HD Ø16 kolvstångslös cylinder, 500 mm slag", category: "cylinder", brand: "aventics", key_specs: normalizeKeySpecs({ bore_mm: "16", stroke_mm: "500", cylinder_type: "Rodless cylinder, ball rail guide" }) };
  const rtc600 = { sku: "R480148603", name: "AVENTICS RTC-HD Ø32 kolvstångslös cylinder, 600 mm slag", category: "cylinder", brand: "aventics", key_specs: normalizeKeySpecs({ bore_mm: "32", stroke_mm: "600", cylinder_type: "Rodless cylinder, ball rail guide" }) };
  const dfm = { sku: "FESTO-DFM", name: "DFM – Guided Drive with Guide Rods", category: "cylinder", brand: "festo", key_specs: normalizeKeySpecs({ bore_mm: "6–100", stroke_mm: "400 mm" }) };
  const dsbc = { sku: "FESTO-DSBC", name: "DSBC – ISO 15552 Standard Cylinder", category: "cylinder", brand: "festo", key_specs: normalizeKeySpecs({ bore_mm: "32,40,50,63,80,100,125", stroke_mm: "1–2800" }) };
  const rows = buildMandatoryBomRows(bomCtx({
    ...h, isEndPosDetect: true, locale: "en", primarySku: rtc.sku, primaryBrand: "aventics", primaryName: rtc.name,
    products: [rtc, rtc600, dsbc, dfm, prod("TEST-SENSOR", "sensor", "aventics"), prod("TEST-FC", "flow-control", "festo"), prod("TEST-VT", "valve-terminal", "festo")],
  }));
  const axel = (a: string) => rows.find((r) => r.kind === "actuator" && new RegExp(`${a}-axis`).test(r.role));
  assertEquals(axel("Y")?.sku, "FESTO-DSBC", "Y 300 mm: serien, inte 600 mm-artikeln");
  assertEquals(axel("Z")?.sku, "FESTO-DFM", "Z 150 mm: styrd cylinder");
  const sensor = rows.find((r) => r.kind === "sensor");
  assertEquals(sensor?.quantity, 6, "två givare per axel");
  assertEquals(rows.find((r) => r.kind === "flow_control")?.quantity, 6);
  assert(/At least 3 valve positions/.test(rows.find((r) => r.kind === "valve_terminal")?.reason ?? ""), "ventilplatser");
});

// 2026-12-21: en SMC CP96 ("Lubricant: Not required (Non-lube)", SMC:s manual
// OM0197Q) fick AC20A, filterregulator + dimsmörjare, för att den kom först i
// artikelordningen. Radens motivering lovar filtrerad luft och inställbart
// tryck -- det är en filterregulator. Smörjaren väljs bara när inget annat finns.
Deno.test("luftberedning: filterregulator före enhet med dimsmörjare", () => {
  const smc = [
    { ...prod("SMC-AC20A-02G", "frl", "smc"), name: "AC20A filterregulator + dimsmörjare Rc1/4" },
    { ...prod("SMC-AW", "frl", "smc"), name: "AW – Filter Regulator Combination (FRL)" },
    { ...prod("SMC-AW20-02G", "frl", "smc"), name: "AW20 filterregulator Rc1/4" },
  ];
  assertEquals(findCatalogProductByType("frl", smc)?.sku, "SMC-AW20-02G");
  assertEquals(findCatalogProductByType("frl", smc.slice(0, 1))?.sku, "SMC-AC20A-02G");
});

Deno.test("stycklistans kontroller står på besökarens språk", () => {
  for (const [locale, ska] of [
    ["de", ["Druck 6 bar", "Gegen angegebene Anforderungen geprüft: Druck 6 bar (der Artikel ist für 1–10 bar ausgelegt). Automatische Prüfung nicht möglich für: Umgebung (staubig)."]],
    ["es", ["presión 6 bar", "Comprobado frente a los requisitos indicados: presión 6 bar (el artículo está especificado para 1–10 bar). Sin comprobación automática para: entorno (staubig)."]],
  ] as const) {
    const rows = buildMandatoryBomRows(bomCtx({
      primarySku: "FE-CYL", primaryBrand: "festo", requiredStrokeMm: 400, locale,
      primarySpecs: { stroke_mm: "400 mm", bore_mm: "32", operating_pressure: "1–10 bar" },
      products: [], kravTryckBar: 6, kravSpanning: { volt: 24, typ: "DC" }, kravMiljo: "staubig",
    }));
    const primar = rows.find(r => r.sku === "FE-CYL")!;
    assertEquals([primar.kontroller![0].krav, primar.verifieringsskal], [...ska]);
    for (const r of rows) for (const k of r.kontroller ?? []) {
      assert(!/\b(the|pressure|environment|no automatic|catalogue)\b/.test(`${k.krav} ${k.text}`), `${locale}: ${k.krav} ${k.text}`);
    }
  }
});

// 2026-12-23: kunden läste "Givaren är festo, cylindern aventics". Fabrikatet
// ligger som slug i katalogen och ska skrivas som tillverkaren skriver det.
Deno.test("fabrikat skrivs med sitt riktiga namn, inte som slug", () => {
  for (const locale of ["sv", "en", "de", "es"]) {
    const rader = buildMandatoryBomRows(bomCtx({
      locale, primarySku: "P", primaryBrand: "bosch-rexroth", isEndPosDetect: true,
      products: [prod("FE-SME-8M", "sensor", "festo"), prod("P", "cylinder", "bosch-rexroth", { stroke_mm: "100 mm" })],
    }));
    const skal = rader.find((r) => r.kind === "sensor")?.verifieringsskal ?? "";
    assert(skal.includes("Festo") && skal.includes("Bosch Rexroth"), `${locale}: ${skal}`);
    const el = buildMandatoryBomRows(bomCtx({ locale, primarySku: "E", primaryBrand: "bosch-rexroth", isElectric: true, products: [] }));
    assertEquals(el.map((r) => r.reason).join(" ").match(/BOSCH-REXROTH|bosch-rexroth/), null, locale);
  }
});
