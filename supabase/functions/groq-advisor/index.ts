import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { AsyncLocalStorage } from "node:async_hooks";
import {
  orderCodeInstruction,
  readOrderCodes,
  type FamilyBrief,
  type FamilyFacts,
} from "./order-code.ts";
import {
  type CatalogProduct,
  type ScoringCtx,
  normalizeKeySpecs,
  isFamilyProduct,
  erbjuderBorrning,
  parseStrokeFromSpecs,
  isBallScrewProduct,
  isBeltDrivenProduct,
  isPneumaticActuatorProduct,
  isAllowedForHighPrecision,
  isAllowedForPrecisionVertical,
  isAllowedForHighSpeed,
  isElectricActuator,
  isAtexCapableProduct,
  isWashdownProduct,
  rankActuators,
  begardStandard,
  enhetBegard,
  foljerStandard,
  arBorrningsspann,
  familjeborrning,
  kraftVid6Bar,
  medOnskatFabrikat,
  kodensSerie,
  fabrikatsnamn,
  repeterbarhetMm,
} from "./scoring.ts";
import { LANGRE_SLAG_PRO, rensaSerieslag, rensaPositionsPros, rensaMotsagelser, produktdataText, svarForPrompt, utanSvarsId, svenskFix, tvattkravForPrompt, utanOstalltIpKrav, utanStandardpastaenden } from "./prosavakt.ts";
import { AI_PER_DYGN, AI_PER_TIMME, ANROP_PER_MINUT, provaBegaran, samtalsmeddelanden, TAK } from "./begransning.ts";
import { bromsrad } from "./bromstillagg.ts";
import { withinRateLimit } from "../_shared/rate-limit.ts";
import { delaSvar, personalUnderLasten, tolkaKravbild, type Kravbild, type Tolkningsbeslut } from "./kravbild.ts";
import { provaTemperatur, provaTryck, tolkaKravSpanning } from "./kontroller.ts";
import { byggResultat, fallsakerhetstext, utanSakerhetspastaenden } from "./resultat.ts";
import { medSvenskaOrd } from "./svenska-ord.ts";
import { byggGripdonsalternativ, byggVakuumalternativ } from "./griporgan.ts";
import {
  langName,
  sprakregler,
  pick,
  balancedSlice,
  sortByStrokeMatch,
  detectCategories,
  parseProductTempMax,
  strokeLabel,
  detectRequestedBrands,
  isPneumaticByDrive,
  needsRodLock,
  needsEndPositionDetection,
  isNonArticulatingActuator,
  needsMounting,
  extractRotationDeg,
  parseTorqueFromSpecs,
  parseRotationFromSpecs,
  LOAD_SAFETY_FACTOR,
  extractUnitCount,
  requiredForceN as sigRequiredForceN,
  detectHazards,
  type HazardFlags,
  griporgansKrav,
  lyftMedGriporgan,
  detectEndEffectorIntent,
  endEffectorExplicitlyAsked,
  extractRequiredMaxTemp,
  extractRequiredMinTemp, arStoppgrind } from "./signals.ts";
import {
  arElaxel, arElektronikhantering, arKorrosiv, arSakerhetskrav, arSpolmiljo, arUtbyte,
  alternativkategorier, forfragningstyp, kandaVarden, reservsammanfattning, slutligaFragor, teknikval, type Fraga, type Kodvarden,
} from "./fragor.ts";
import {
  buildCustomSolutionOption,
  findCatalogProductByType,
  findAxisActuator,
  type BomCtx,
  buildMandatoryBomRows,
  bedomLosning,
  deriveBomConnections,
  deriveSubsystems,
  firstNumAbs,
} from "./bom-builder.ts";
import { dokumentInomBudget, forStorBegaran, lasTpmTak, STANDARD_TPM_TAK, UTDRAGSSKILJE } from "./tokenbudget.ts";
import { begardaVentilplatser, begardFaltbuss, dampenergiJ, provaDampenergi, provaFaltbuss, provaVentilplatser, valjDampare, ventilpoang } from "./komponentkrav.ts";
import { kravstatusPaSprak } from "./kravstatus-sprak.ts";
import { amnesbedomning, kraftsvar, utanforAmnetText } from "./amne.ts";
import { endastFabrikat, tolkaFabrikat } from "./fabrikat.ts";

// v51 — Engineering-correctness pass (reported via boss-tests): (1) multi-axis precision
//        hole — applyPrecisionFilter no longer disables on multi-axis non-vertical, so a
//        ±0.05mm pick-and-place can't pick a pneumatic; (2) extractPrecisionMm catches bare
//        sub-0.5mm values ("0,05 mm", no ±/keyword); (3) P0 secondary axes match a REAL
//        catalog SKU (findAxisActuator) instead of "ej i katalog" placeholders; (4) P1
//        conflict/feasibility flags (precision×env, precision×cost, speed×precision, 24/7);
//        (5) P2 first-order dynamics sizing (computeDynamics) appended to the explanation.
// v50 — Bore/force gating: calcMinBoreMm(loadKg), extractLoadKg(), minBoreMm in ScoringCtx (±40pts), hard bore pre-filter before scoring. Catalog: 12 new ISO cylinders at 250/300mm stroke Ø40-Ø80 (BR/Parker/Camozzi). Eval: test-options-accuracy.sh.
// v49 — FULLY DETERMINISTIC BOM: LLM extras removed entirely. LLM writes title+explanation only. Mandatory BOM now includes fitting, cable, mounting rows. All SKU selection is server-side.
// v48 — needsMounting detector + mounting category in bomCategories; LLM multi-axis prompt no longer asks for axis actuators; L3/L4 merged: all actuator SKUs banned from extras unconditionally.
// v47 — 5-layer extras validation: unique SKU, no actuator-SKU in sensor/mounting role, no extra actuators on single-axis.
// v49 — Invariant-eval finding #2: pneumatic slides (MW-S, SMC) miscategorized as "linear-module" passed the high-precision filter (category said electric). Added isPneumaticByDrive() — detects air-driven products by operating_pressure spec (not category) and excludes them from precision selection regardless of miscategorization.
// v48 — Invariant-eval finding: vertical ATEX had no anti-drop device (brake motor forbidden in zone, check-valve row gated on isPneumatic which excludes ATEX). Added ATEX-rated anti-drop row (pilot check valve / rod lock) for vertical ATEX loads.
// v47 — AI-correctness audit (Opus 4.8): (1) precision ≤0.1mm now force-fetches electric actuator categories regardless of free-text wording — fixes "precision ±0.02mm" returning empty CUSTOM-SOLUTION; (2) broadened detectCategories precision triggers (precision/positioner/repeterbar/noggrann/µm); (3) ATEX pneumatic BOM now includes ATEX valve + air-prep + zone-certification warning rows instead of just the bare primary.
// v46 — Add isWashdown to BomCtx; mandatory IP69K warning row in BOM.
// v45 — Mandatory BOM rows for: multi-axis secondary actuators (Y/Z-axel), high-temp PTFE/FKM warning, SIL/PLd safety valve warning, hydraulic out-of-scope warning. All deterministic — independent of LLM.
// v44 — Telemetry: fire-and-forget logAdvisorEvent() logs every bom/options/questions call to integration_logs (duration_ms, rate_limited, bom_rows, specify_rows).
// v43 — Wire check-valve + shock-absorber to findCatalogProductByType (were hardcoded SPECIFY); now returns real SKUs from catalog.
// v42 — Catalog: 9 shock absorbers (Festo YSR, SMC RBQ, Norgren SA) + 5 check valves (Festo HGL, SMC AKH, MW NRV) added to DB. Code: fetch shock-absorber/check-valve categories when needed; FRL prefers Festo MS4 over Camozzi; non-return pattern in check-valve matcher.
// v41 — Fix T08: test ensure_ascii=False (Swedish chars now matchable); Fix T15: MC- prefix added to known SKUs; Dedup: LLM extras cannot re-add mandatory-row SKUs.
// v40 — SERVER-SIDE DETERMINISTIC ARCHITECTURE: scoreProduct() + buildMandatoryBomRows() ensure correct BOM even when LLM is rate-limited. handleBom() builds skeleton first, LLM only writes title/explanation/extras. handleOptions() server-selects top 3 products, LLM writes badge/why/pros/cons only.
// v39 — T09: catalogSkus filter; T11: ventilramp detection + valve terminal injection; T12: FRL injection; T14: family warning; T17: extractPerAxisStrokes axis key fix; T19: questions≤6; T08: needsHighSpeed detects mm/s≥1000; T20: directional valve injection
// v38 — normalizeKeySpecs(): unify 5 stroke keys→stroke_mm, bore variants→bore_mm, compute force_n from bore; isFamilyProduct() detects FESTO-*/SMC-* families; SKU validation replaces hallucinated BOM SKUs with SPECIFY; richer product list sent to LLM
// v37 — extractMinStroke: exclude "NNN mm/s" (speed) from stroke extraction — prevents 400mm/s overriding 200mm stroke
// v36 — BOM completeness: inject end-position sensors when detection requested but absent from BOM; rule 9 in system prompt
// v35 — Fix duplicate questions: add server-side dedup by id+label, add explicit "no duplicate" rule to prompt
// v34 — Fix all remaining engineering issues:
//   1. Horizontal precision filter (≤0.1mm removes belt+pneumatic for ALL axes, not just vertical)
//   2. High-speed hard pre-filter: ball screws removed from catalog when speed>0.8m/s AND precision=0
//   3. BOM electric servo + vertical → inject SPECIFY brake motor row (not pneumatic check valve)
//   4. Terminology fix: forbid "rack-and-pinion/kuggstång" for precision; define "ball screw = kulskruv"
//   5. Multi-axis prompt: X-axis high speed → belt; Z-axis precision → ball screw (differentiated)
//   6. Post-process: belt drive at ≤0.1mm → CRITICAL FAILURE badge (backlash violation)
//   7. requirementLines: merged vertical+precision rule to cover all axes
//   8. BOM: SPECIFY rows now have explicit material/spec justification; check-valve vs brake-motor logic
// v33 — Hard engineering-logic layer: precision×vertical pre-filter (removes pneumatic+belt when
//        ≤0.1 mm + vertical), extractPrecisionMm detector, isBeltDrivenProduct, isPneumaticActuator,
//        isAllowedForPrecisionVertical; 7-step self-validation system prompt; per-axis BOM rules;
//        post-process: remove rodless cylinders from vertical precision apps
// v32 — V10/10 questions upgrade: SIL/PL + NSF-H1 questions when vertical+washdown detected;
//        buildCustomSolutionOption now generates context-specific product-family recommendations
//        (SMC HY, Parker P1S, Bosch Rexroth EMC-HD-XC, two architectural paths for washdown+vertical)
// v31 — V10/10 upgrade: dryroom/battery detector (Cu/Zn/Ni ban), ball-screw×high-speed post-filter,
//        upgraded system prompt to "Unbeatable Automation Engineer" spec with strict numerical validation
// v30 — switch back to Groq (new account key, generous quota) — faster latency than Gemini
// v29 — switch LLM provider from Groq to Google Gemini 2.0 Flash (OpenAI-compatible API)
//        Groq free tier: 100K tokens/day. Gemini free tier: 1500 req/day + 1M tokens/min — far more generous.
// v28 — fix parseProductTempMax regression: "5-60°C" parsed max=5 (treated hyphen as negative sign)
//        → all standard products filtered out → only CUSTOM-SOLUTION shown for any application.
//        Fix: split on range separators first, then extract digits, avoiding sign confusion.
// v27 — hard numerical temperature validation (catches hallucinated "✓ Hög temperaturbeständighet")
// v26 — Proactive safety: 13 new hazard detectors (vertical load, high/low temp, hydraulic, high force,
//        oxygen-clean, high-cycle, high-speed, SIL, outdoor, pharma/GMP, ATEX dust Zone 20/21/22)
// v25 — ATEX/EX-zone safety block: three-layer filter prevents electric components in explosive atmospheres
// v24 — fix "same answer regardless of input" bug
// Root cause: detectCategories always fell back to ["cylinder"] → same 45 catalog products → Groq at temp 0.2 always picked same 3.
// Fix: sort catalog by stroke-match relevance, reduce to 25 products, temperature 0.35 for options, requirements block at top of system prompt.
// Inherits v23: SKU validation in options, primarySku guaranteed first in BOM.
// Inherits v22: washdown/food-grade environment support.

const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY") ?? "";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? SUPABASE_ANON_KEY;
// Primary: 70b for full engineering quality. Fast: 8b fallback (500K TPD separate pool)
// llama-3.3-70b-versatile was decommissioned by Groq on 2026-08-16 (deprecation
// notice 2026-08-14). Moved to openai/gpt-oss-120b, Groq's recommended PRODUCTION
// replacement — NOT qwen/qwen3.6-27b (Groq's docs mark that one "preview... should
// not be used in production", which would trade one instability for another).
const LLM_MODEL = "openai/gpt-oss-120b";
// Production-log finding 2026-08-17: this was still "llama-3.1-8b-instant",
// deprecated and gone (every fallback attempt 404'd "model does not exist").
// The 2026-08-14 migration above fixed the PRIMARY model's deprecation but
// missed this one, since it only fires once the primary gets rate-limited —
// which normal testing doesn't reliably trigger. Net effect: the rate-limit
// safety net had been silently dead — every primary rate-limit (an 8000 TPM
// cap, hit within ~4 rapid calls) fell all the way through to bare server
// defaults with zero LLM enrichment, not just a slower fallback model.
// openai/gpt-oss-20b is Groq's current documented fast/cheap production tier
// (same family as the primary, so behavior is well understood).
const LLM_MODEL_FAST = "openai/gpt-oss-20b";
const LLM_URL = "https://api.groq.com/openai/v1/chat/completions";
// Minutstaket per modell (tokenbudget.ts). Höjs med hemligheten GROQ_TPM_TAK
// när kontot får en högre nivå.
const GROQ_TPM_TAK_RAW = Deno.env.get("GROQ_TPM_TAK");
const TPM_TAK = lasTpmTak(GROQ_TPM_TAK_RAW) ?? STANDARD_TPM_TAK;
if (lasTpmTak(GROQ_TPM_TAK_RAW) === null) {
  console.error(`GROQ_TPM_TAK="${GROQ_TPM_TAK_RAW}" gick inte att läsa; ${STANDARD_TPM_TAK} gäller`);
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};



/** Fire-and-forget telemetry — never throws, never delays the response. */
function logAdvisorEvent(
  event: string,
  payload: Record<string, unknown>,
  success: boolean,
  error?: string
): void {
  void fetch(`${SUPABASE_URL}/rest/v1/integration_logs`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_SERVICE_KEY,
      "Authorization": `Bearer ${SUPABASE_SERVICE_KEY}`,
      "Prefer": "return=minimal",
    },
    body: JSON.stringify({
      source: "groq-advisor",
      event,
      // Testanrop utan AI märks, så att de kan skiljas från besökarnas. En
      // besökare över AI-taket är ingen test och märks för sig.
      payload: utanAiLager.getStore()?.test ? { ...payload, test_utan_ai: true }
        : utanAiLager.getStore()?.aiTak ? { ...payload, ai_tak: true } : payload,
      success,
      error: error ?? null,
    }),
  }).catch(() => {/* telemetry must never affect main flow */});
}

/** Groq sade att begäran är större än minutstaket (tokenbudget.ts). */
class ForStorBegaran extends Error {}

// callGroq: tries primary model first, falls back to fast model on 429.
//
// En begäran som Groq säger är större än minutstaket skickas aldrig igen
// oförändrad: reservmodellen har samma tak, och samma begäran avvisas igen.
// Har anroparen skickat med `mindre` (samma begäran utan dokumentutdrag)
// görs ett försök med den; annars, eller om även den är för stor, null.
async function callGroq(
  messages: Array<{ role: string; content: string }>,
  maxTokens = 2000,
  jsonMode = true,
  temperature = 0.2,
  model = LLM_MODEL,
  mindre?: Array<{ role: string; content: string }>,
): Promise<string | null> {
  try {
    return await callGroqEnGang(messages, maxTokens, jsonMode, temperature, model);
  } catch (e) {
    if (!(e instanceof ForStorBegaran)) throw e;
    if (!mindre) {
      console.error("LLM: begäran större än minutstaket, inget omförsök –", e.message.slice(0, 120));
      return null;
    }
    console.warn("LLM: begäran större än minutstaket, försöker utan dokumentutdrag", model);
    try {
      // Utan ny väntan på minutstak: den totala väntan ska hållas under
      // MAX_VANTAN_S, och användaren har redan väntat på första varvet.
      return await callGroqEnGang(mindre, maxTokens, jsonMode, temperature, model, false);
    } catch (e2) {
      if (!(e2 instanceof ForStorBegaran)) throw e2;
      console.error("LLM: begäran större än minutstaket även utan dokumentutdrag –", e2.message.slice(0, 120));
      return null;
    }
  }
}

// Våra egna tester (driftsättningens svit, nattens utvärdering) brände
// besökarnas Groq-kvot: 200 000 tokens per dygn och modell räckte 2026-11-19
// till fyra besökarflöden. Med "x-maskinval-utan-ai: 1" svarar motorn som när
// kvoten är slut -- samma deterministiska val och stycklista, ingen modellprosa.
//
// Samma läge gäller en besökare som gått över AI-taket (begransning.ts):
// utanAi är då sant, men test är falskt och aiTak sant.
const utanAiLager = new AsyncLocalStorage<{ utanAi: boolean; test?: boolean; aiTak?: boolean }>();

// Kundens fabrikatslås ("bara SMC") för hela begäran (fabrikat.ts). Det läggs
// där produkterna hämtas, så varje väg -- alternativ, gripdon, axlar och varje
// stycklisterad -- bara ser det fabrikatet, utan att låset skickas genom varje
// funktion som väljer.
const fabrikatLager = new AsyncLocalStorage<{ fabrikat: string | null }>();
const lastFabrikat = (): string | null => fabrikatLager.getStore()?.fabrikat ?? null;
/** PostgREST-villkoret för låset, eller tom sträng. Kräver brands!inner i select. */
const fabrikatsvillkor = (): string => {
  const f = lastFabrikat();
  return f ? `&brands.slug=eq.${encodeURIComponent(f)}` : "";
};

async function callGroqEnGang(
  messages: Array<{ role: string; content: string }>,
  maxTokens: number,
  jsonMode: boolean,
  temperature: number,
  model: string,
  vantaVidKvottak = true,
): Promise<string | null> {
  if (utanAiLager.getStore()?.utanAi) throw new Error("RATE_LIMITED");
  const tryModel = async (
    m: string,
  ): Promise<{ ok: boolean; text: string; rateLimited: boolean; retryAfter: number | null }> => {
    const body: Record<string, unknown> = { model: m, messages, max_tokens: maxTokens, temperature };
    if (jsonMode) body.response_format = { type: "json_object" };
    const res = await fetch(LLM_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) {
      // Groq säger SJÄLV när det är lönt att komma tillbaka. Ett minutstak ger
      // några sekunder, ett dygnstak ger tusentals -- och det är skillnaden
      // mellan "vänta lite" och "ge upp nu".
      const raw = res.headers.get("retry-after");
      const sek = raw === null ? null : Number.isFinite(Number(raw)) ? Number(raw) : null;
      // 400 tecken: "Requested N" står efter de första 200.
      console.error("LLM error:", res.status, m, `retry-after=${raw ?? "-"}`, text.slice(0, 400));
      if (forStorBegaran(res.status)) throw new ForStorBegaran(`${m}: ${text.slice(0, 400)}`);
      return { ok: false, text, rateLimited: res.status === 429, retryAfter: sek };
    }
    return { ok: true, text, rateLimited: false, retryAfter: null };
  };

  // Hur länge vi som mest står och väntar på ett kvottak. Edge-funktionen har
  // en tidsbudget och användaren sitter och tittar -- ett minutstak släpper
  // inom några sekunder, och släpper det inte då är det inte ett minutstak.
  const MAX_VANTAN_S = vantaVidKvottak ? 5 : 0;
  const sov = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

  const contentOf = (text: string): string | null =>
    JSON.parse(text).choices?.[0]?.message?.content ?? null;

  // 1. Try primary model
  const primary = await tryModel(model);
  if (primary.ok) return contentOf(primary.text);

  // 2. If rate-limited AND primary wasn't already the fast model, retry with fast model
  if (primary.rateLimited && model !== LLM_MODEL_FAST) {
    console.log("Primary model rate-limited, falling back to", LLM_MODEL_FAST);
    const fallback = await tryModel(LLM_MODEL_FAST);
    if (fallback.ok) return contentOf(fallback.text);
    if (fallback.rateLimited) {
      // Sista chansen: har Groq sagt att taket släpper inom några sekunder är
      // det ett minutstak, och då är väntan hela lösningen. 6 907 anrop hade
      // fallit på rate_limited utan att någon väntat en enda sekund.
      const vanta = fallback.retryAfter ?? primary.retryAfter;
      if (vanta !== null && vanta > 0 && vanta <= MAX_VANTAN_S) {
        console.log(`Kvottak, väntar ${vanta}s enligt retry-after och provar igen`);
        await sov(vanta);
        const sista = await tryModel(LLM_MODEL_FAST);
        if (sista.ok) return contentOf(sista.text);
      }
      throw new Error("RATE_LIMITED");
    }
    return null;
  }

  if (primary.rateLimited) {
    const vanta = primary.retryAfter;
    if (vanta !== null && vanta > 0 && vanta <= MAX_VANTAN_S) {
      console.log(`Kvottak, väntar ${vanta}s enligt retry-after och provar igen`);
      await sov(vanta);
      const sista = await tryModel(model);
      if (sista.ok) return contentOf(sista.text);
    }
    throw new Error("RATE_LIMITED");
  }

  // Omförsök vid TOM GENERERING, inte vid kvot.
  //
  // Groqs egen JSON-validering avvisar då och då en generering som kommer
  // tillbaka tom ("json_validate_failed" med failed_generation ""). Det är inte
  // ett kvottak utan samplingsbrus -- samma prompt lyckas nästa gång.
  // handleQuestions anropar LLM_MODEL_FAST direkt och har därför ingen lägre
  // nivå att falla igenom till, så utan omförsök gick en hicka rakt igenom till
  // användaren.
  //
  // Mätt i integration_logs:
  //   före token-budgetfixen (#173)   18 % av frågeanropen föll
  //   efter, med ETT omförsök         10 %
  // Ett andra omförsök tar det mot ~1 % om utfallen är oberoende, vilket de
  // beter sig som. Kostar en sekund i det sällsynta felfallet och ingenting i
  // normalfallet, eftersom slingan bara snurrar vidare vid fel.
  //
  // Kvot behandlas inte så: den släpper inte av att man frågar igen, och
  // RATE_LIMITED kastas direkt så anroparen kan svara vettigt.
  const MAX_ATTEMPTS = 3;
  for (let attempt = 2; attempt <= MAX_ATTEMPTS; attempt++) {
    const retry = await tryModel(model);
    if (retry.ok) return contentOf(retry.text);
    if (retry.rateLimited) throw new Error("RATE_LIMITED");
    console.warn(`LLM tom generering, försök ${attempt}/${MAX_ATTEMPTS} misslyckades`);
  }
  return null;
}

async function searchKnowledge(query: string, limit = 6): Promise<string> {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/search_knowledge`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": SUPABASE_ANON_KEY, "Authorization": `Bearer ${SUPABASE_ANON_KEY}` },
      body: JSON.stringify({ query_text: query, match_count: limit }),
    });
    if (!res.ok) return "";
    const chunks = await res.json();
    if (!Array.isArray(chunks) || !chunks.length) return "";
    return chunks.map((c: { content: string; source_file?: string; brand?: string }) =>
      `[${c.brand ?? "doc"} — ${c.source_file ?? ""}]\n${c.content}`
    ).join(UTDRAGSSKILJE);
  } catch { return ""; }
}

// Svarsbudgetarna står på ett ställe: tokenbudgeten och anropet måste ha samma
// värde, annars räknar budgeten fel och begäran går över minutstaket.
const OPT_MAX_TOKENS = 2200;
const CHAT_MAX_TOKENS = 4000;

/**
 * Familjerna med sina borrningslistor -- underlaget för att LÄSA en orderkod.
 *
 * Utan den här kunde rådgivaren bara mönstermatcha koden som fri text, och
 * LLM:en fick tolka den. Resultatet blev att DSBC-50-100 lästes som ett TAK och
 * besvarades med en Ø32 (41 % av kraften), plus påhittade betydelser för N3
 * och PPSA. Nu slås koden upp; går den inte att slå upp sägs det rakt ut.
 *
 * Misslyckas anropet returneras en tom lista: orderkodsläsningen tystnar då
 * helt i stället för att gissa, och resten av svaret fungerar som förut.
 */
let familyBriefCache: { at: number; rows: FamilyBrief[] } | null = null;
const FAMILY_BRIEF_TTL_MS = 10 * 60_000;

async function fetchFamilyBriefs(): Promise<FamilyBrief[]> {
  // Familjerna ändras när någon lägger till en produktfamilj, alltså sällan.
  // Utan cache blir det en extra rundtur per förfrågan i tre olika steg, och
  // instansen lever länge nog att det märks.
  if (familyBriefCache && Date.now() - familyBriefCache.at < FAMILY_BRIEF_TTL_MS) {
    return familyBriefCache.rows;
  }
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_family_briefs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "apikey": SUPABASE_ANON_KEY, "Authorization": `Bearer ${SUPABASE_ANON_KEY}` },
      body: "{}",
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];
    const mapped: FamilyBrief[] = rows.map((r: Record<string, unknown>) => ({
      slug: String(r.slug ?? ""),
      name: String(r.name ?? ""),
      bores: Array.isArray(r.bores) ? (r.bores as number[]) : [],
      strokeMin: typeof r.stroke_min === "number" ? r.stroke_min : null,
      strokeMax: typeof r.stroke_max === "number" ? r.stroke_max : null,
    })).filter((f) => f.name.length >= 2 && f.bores.length > 0);
    familyBriefCache = { at: Date.now(), rows: mapped };
    return mapped;
  } catch { return []; }
}

/**
 * Katalogens verkliga uppgifter för de familjer en orderkod pekade ut.
 *
 * Utan dem räckte uppslagningen bara till måtten: modellen fick rätt Ø50 och
 * 100 mm men hittade på resten och kallade DSBC "hydraulisk borrcylinder" med
 * 250 bar. Nu finns det något att svara UR.
 */
async function fetchFamilyFacts(slugs: string[]): Promise<Map<string, FamilyFacts>> {
  const out = new Map<string, FamilyFacts>();
  await Promise.all([...new Set(slugs)].slice(0, 4).map(async (slug) => {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_family_facts`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": SUPABASE_ANON_KEY, "Authorization": `Bearer ${SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ p_slug: slug }),
      });
      if (!res.ok) return;
      const rows = await res.json();
      const r = Array.isArray(rows) ? rows[0] : null;
      if (!r) return;
      out.set(slug, {
        sku: String(r.sku ?? ""), name: String(r.name ?? ""), brand: String(r.brand ?? ""),
        specs: (r.specs ?? {}) as Record<string, string>,
      });
    } catch { /* fakta saknas -> instruktionen säger bara "inte i katalogen" */ }
  }));
  return out;
}

/**
 * Hela kategorin, oavsett fabrikat. fetch_products_for_advisor sorterar på
 * fabrikatets slug och klipper vid p_limit, så ett tak under kategorins storlek
 * tar bort fabrikaten sist i alfabetet. Efter att 344 SMC-cylindrar aktiverades
 * 2026-12-18 fanns 761 aktiva cylindrar: taket 500 lämnade 117 av 378 SMC, och
 * "lyfter 15 kg vertikalt 200 mm ... Vi vill använda SMC" fick Parker, AVENTICS
 * och Norgren -- CP96SDB32-200C prövades aldrig. Stycklistans tak 30 tog på
 * samma sätt bort alla nio SMC-kopplingar och alla fyra SMC-ventiler (48 resp.
 * 45 artiklar före SMC). RPC:n svarar med ett enda jsonb-värde, så PostgRESTs
 * radtak gäller inte; inget av urvalet går till Groq (stycklistan byggs
 * deterministiskt, alternativen får bara de tre valda).
 */
const HELA_KATEGORIN = 5000;

async function fetchProducts(categorySlugs: string[], limit = 30): Promise<CatalogProduct[]> {
  const results = await Promise.all(
    categorySlugs.map(async (slug) => {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/fetch_products_for_advisor`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "apikey": SUPABASE_ANON_KEY, "Authorization": `Bearer ${SUPABASE_ANON_KEY}` },
        body: JSON.stringify({ p_category_slug: slug, p_limit: limit }),
      });
      if (!res.ok) {
        console.error(`[fetchProducts] slug=${slug} status=${res.status}`);
        return [];
      }
      const data = await res.json();
      if (!Array.isArray(data)) return [];
      // v38: normalize specs on every product
      return data.map((p: CatalogProduct) => ({ ...p, key_specs: normalizeKeySpecs(p.key_specs ?? {}) }));
    })
  );
  return endastFabrikat(results.flat() as CatalogProduct[], lastFabrikat());
}

/**
 * Supplementary fetch to guarantee the primary actuator's own brand is
 * actually represented in a category pool. fetch_products_for_advisor()
 * (used by fetchProducts above) caps at `limit` per category, ordered by
 * brand slug then SKU — fine for small categories, but "cylinder" alone
 * has 325 products across 7 brands (bosch-rexroth's 45 already exceed the
 * default cap of 30 on its own), so a brand sorting late alphabetically
 * (smc, norgren, parker, metal-work) can be entirely absent from the pool
 * regardless of how many of ITS OWN products exist.
 *
 * Confirmed empirically 2026-08-21: an SMC multi-axis job's secondary-axis
 * lookup (findAxisActuator, fed by brandSorted) returned a Bosch Rexroth
 * cylinder for the Z-axis — not because no SMC cylinder could have fit, but
 * because zero SMC cylinders survived fetchProducts' cutoff in the first
 * place, so brandSorted had nothing of the primary's own brand to sort
 * forward. This doesn't go through the shared RPC (which has no brand
 * parameter) — same reasoning fetchEndEffectorProducts already used for a
 * different gap: a direct, narrowly-scoped query beats widening a shared
 * fetch path that other callers also rely on for its current shape/cost.
 */
async function fetchProductsByCategoryAndBrand(categorySlug: string, brandSlug: string, limit = 15): Promise<CatalogProduct[]> {
  if (!categorySlug || !brandSlug) return [];
  const last = lastFabrikat();
  if (last && last !== brandSlug) return [];
  try {
    const q = `select=sku,name,family,categories!inner(slug),brands!inner(slug),specs:product_specs(key,value)` +
      `&categories.slug=eq.${encodeURIComponent(categorySlug)}&brands.slug=eq.${encodeURIComponent(brandSlug)}&status=eq.active&limit=${limit}`;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?${q}`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((p: { sku: string; name: string; family?: string; specs?: Array<{ key: string; value: unknown }> }) => ({
      sku: p.sku,
      name: p.name,
      category: categorySlug,
      brand: brandSlug,
      key_specs: normalizeKeySpecs(Object.fromEntries((p.specs ?? []).map((s) => [s.key, s.value]))),
    }));
  } catch {
    return [];
  }
}

/**
 * Kandidater till axlarna i en fleraxlig stycklista: serier (beställs i valfritt
 * slag) och kolvstångslösa enheter. Kundgranskningen 2026-11-13: lyft 600 mm
 * och sidled 1200 mm fick inga axlar, för fetchProducts 30 första cylindrar
 * (bokstavsordning, Bosch Rexroth/AVENTICS först) är fasta korta slag. Samma
 * resonemang som fetchProductsByCategoryAndBrand: en smal, egen fråga i
 * stället för att vidga den delade.
 */
async function fetchAxelkandidater(limit = 250): Promise<CatalogProduct[]> {
  try {
    const eller = [
      "name.ilike.*rodless*", "name.ilike.*kolvstångslös*", "name.ilike.*linear drive*",
      "sku.like.FESTO-*", "sku.like.SMC-*", "sku.like.PARKER-*", "sku.like.MW-*",
      "sku.like.CAMOZZI-*", "sku.like.NORGREN-*", "sku.like.BOSCH-*",
    ].join(",");
    const q = `select=sku,name,family,categories!inner(slug),brands!inner(slug),specs:product_specs(key,value)` +
      `&categories.slug=in.(cylinder,linear-module)&status=eq.active&or=(${encodeURIComponent(eller)})${fabrikatsvillkor()}&limit=${limit}`;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?${q}`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((p: { sku: string; name: string; categories?: { slug?: string }; brands?: { slug?: string }; specs?: Array<{ key: string; value: unknown }> }) => ({
      sku: p.sku,
      name: p.name,
      category: p.categories?.slug ?? "cylinder",
      brand: p.brands?.slug ?? "",
      key_specs: normalizeKeySpecs(Object.fromEntries((p.specs ?? []).map((s) => [s.key, s.value]))),
    }));
  } catch {
    return [];
  }
}

/**
 * Värdet med sin enhet, som katalogens RPC lämnar det ("0.1–0.7 MPa"). En
 * direkt läsning av product_specs fick bara talet, och "0.1–0.7" i MPa
 * prövades som bar (granskningen 2026-10-14).
 */
function medEnhet(value: unknown, unit: string | null | undefined): unknown {
  const u = String(unit ?? "").trim();
  if (!u || value == null) return value;
  const v = String(value);
  return v.toLowerCase().includes(u.toLowerCase()) ? value : `${v} ${u}`;
}

// Grippers/vacuum are sized by spec keys (clamping_force, grip_force_kgf,
// cup_diameter_mm, …) that the shared advisor RPC curates away. Fetch the FULL
// product_specs directly so the end-effector branch can size on real grip/holding
// force instead of falling back to fetch order.
async function fetchEndEffectorProducts(slug: string, limit: number): Promise<CatalogProduct[]> {
  try {
    const q = `select=sku,name,categories!inner(slug),brands!inner(slug),specs:product_specs(key,value,unit)&categories.slug=eq.${encodeURIComponent(slug)}&status=eq.active${fabrikatsvillkor()}&order=sku.asc&limit=${limit}`;
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?${q}`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((p: { sku: string; name: string; brands?: { slug?: string }; specs?: Array<{ key: string; value: unknown; unit?: string | null }> }) => ({
      sku: p.sku,
      name: p.name,
      category: slug,
      brand: p.brands?.slug ?? "",
      key_specs: Object.fromEntries((p.specs ?? []).map((s) => [s.key, medEnhet(s.value, s.unit)])),
    }));
  } catch {
    return [];
  }
}














// ── Safety & environment detectors ────────────────────────────────────────────



























// ── v40: Deterministic product scoring ────────────────────────────────────────














// ── ACTION: questions ─────────────────────────────────────────────────────────
// Found 2026-09-08 (audit): all three of handleQuestions's failure paths used to
// return HTTP 200 with {summary:"", questions:[]} -- a body the client cannot
// tell apart from success. machine-builder.tsx's advisorCall only throws on
// !res.ok, so handleDescribe advanced to the questions step with an empty list,
// where `allAnswered = questions.length > 0 && ...` leaves the continue button
// permanently disabled: a hard dead-end with no error, no retry, no explanation.
// It was invisible in telemetry too -- none of the three paths called
// logAdvisorEvent, so integration_logs only ever recorded the successes.
// scripts/test-advisor.sh:426 documents this exact failure ("0 questions in the
// 3 runs before this fix, always silently forgiven") back on 2026-08-21 -- only
// the test harness got a retry then, never the real customer path.
// 502 makes advisorCall throw, which surfaces "Something went wrong. Please try
// again." and keeps the user on the describe step with their typed description
// intact, ready to resubmit.
//
// 2026-10-08: i stället för 502/503 ställs egna frågor ur fragor.ts när
// modellen inte svarar. Provkörningen mot drift fick 503 (Groq-kvot) redan
// på det fjärde anropet; kunden ska få relevanta frågor ändå. Händelsen
// loggas fortfarande som misslyckad, med orsaken, så att kvoten syns.
function questionsFailed(description: string, locale: string, t0: number, reason: string, rateLimited = false, kod?: Kodvarden): Response {
  const questions = slutligaFragor([], description, locale, kod);
  logAdvisorEvent("questions", {
    locale, question_count: questions.length, duration_ms: Date.now() - t0,
    ...(rateLimited ? { rate_limited: true } : {}),
  }, false, `${reason} (reservfrågor)`);
  const summary = [teknikval(description, locale), reservsammanfattning(description, locale, kod)].filter(Boolean).join(" ");
  return Response.json({ summary, questions, fallback: true }, { headers: CORS });
}

async function handleQuestions(description: string, locale: string): Promise<Response> {
  const t0 = Date.now();
  // Skip PDF context for questions step — questions are short and context bloats tokens.
  // PDF context is more valuable in the options step where catalog matching matters.
  const pdfCtx = "";
  const lang = langName(locale);
  // No answers exist yet at this step (questions haven't been asked), matching
  // every other detectHazards call site's behavior of passing the real answers
  // object once one exists. isFoodGrade picks up detectHazards's canonical
  // needsFoodGrade(text) || isPharmaGmp composition here -- a deliberate, named
  // behavior delta from this file's old bespoke regex: it gains the wider
  // nsf/h1 terms (harmless, was already a superset elsewhere) AND the pharma/
  // GMP OR (new -- a GMP-only description now also triggers the food-grade
  // question branch, consistent with how every other consumer already treats
  // GMP as implying food-grade).
  const hazards = detectHazards(description, {}, locale);
  const {
    isMultiAxis: isMulti, isVacuum: isVac, isWashdown, isVerticalLoad: isVertical, isFoodGrade,
  } = hazards;
  // Förfrågans typ och det kunden redan sagt styr reglerna nedan (fragor.ts).
  // Granskning 2026-10-08: en luftberedning fick sex cylinderfrågor, "PLC"
  // räknades som säkerhetskrav (SIL/PL-frågor), "rostfri" som livsmedel
  // (FDA/EHEDG/NSF-H1) och "elektronikskåp" som kretskortshantering (ESD).
  const typ = forfragningstyp(description);
  // Orderkoder i förfrågan slås upp i katalogen och låses som EXAKTA mått.
  // Utan det tolkade modellen dem fritt: DSBC-50-100 lästes som ett tak och
  // besvarades med en Ø32, och N3/PPSA fick påhittade betydelser. Måtten i
  // koden räknas också som redan angivna: "Byta ut en trasig cylinder
  // DSBC-50-200-PPVA-N3" fick frågan om slaglängd (2026-10-11).
  const qReading = readOrderCodes(description, await fetchFamilyBriefs());
  const kod: Kodvarden = {
    slagMm: qReading.resolved.find((r) => r.strokeMm)?.strokeMm ?? null,
    borrningMm: qReading.resolved.find((r) => r.boreMm)?.boreMm ?? null,
  };
  const utbyte = arUtbyte(description, kod);
  const kanda = kandaVarden(description, kod);
  const isSafety = arSakerhetskrav(description);
  // Elaxelspåret: uttryckligt el, eller krav som bara en elaxel klarar
  // (±0,5 mm, fler än två lägen, ingen tryckluft). Se arElaxel i fragor.ts.
  const isElectric = arElaxel(description);
  const isSpol = arSpolmiljo(description);
  const isKorrosiv = arKorrosiv(description) && !isFoodGrade && !isSpol;
  const isElektronik = arElektronikhantering(description);
  const ordlistad = medSvenskaOrd(description);
  const isGrip = /grip|greppa|plock|pick|sugkopp|vakuum|vacuum/i.test(ordlistad);
  const isCleanroom = !isSpol && /\brenrum\b|\bcleanroom\b|\bclean\s+room\b/i.test(ordlistad);
  const hasProtocol = kanda.faltbuss;
  const redanSagt = [
    kanda.slag && "stroke/travel length", kanda.last && "weight/load", kanda.kraft && "force",
    kanda.takt && "how often it moves (cycle rate)", kanda.hastighet && "speed", kanda.precision && "precision",
    kanda.borrning && "bore", kanda.tryck && "pressure", kanda.flode && "air flow", kanda.temperatur && "temperature",
    kanda.riktning && "direction of motion (vertical/horizontal)", kanda.styrning && "how it is controlled (PLC etc.)",
    kanda.faltbuss && "fieldbus", kanda.spanning && "voltage", kanda.anslutning && "connection/tube size",
    kanda.miljo && "environment", kanda.vinkel && "rotation angle", kanda.vridmoment && "torque",
    kanda.fabrikat && "brand",
  ].filter(Boolean);
  const typregel: Record<string, string> = {
    luftberedning: `- REQUEST TYPE: AIR PREPARATION (filter, regulator, lubricator). Ask ONLY about air preparation: connection size, required air flow, set pressure, filtration grade, lubrication, automatic condensate drain, lockable shut-off/soft-start valve. Do NOT ask about cylinders, stroke, mounting orientation, guiding, positions or motion.`,
    ventil: `- REQUEST TYPE: VALVES. Ask about what the valve controls (5/2, 5/3, 3/2), behaviour on power loss (monostable/bistable), voltage, port/tube size, number of valves and how they connect to the control system. Do NOT ask about stroke, load, mounting orientation or guiding.`,
    givare: `- REQUEST TYPE: SENSORS. Ask what the sensor detects, the signal type (PNP/NPN/IO-Link), the connection (M8/M12/cable) and the cylinder or brand it is fitted to. Do NOT ask about stroke, load or motion.`,
    slang: `- REQUEST TYPE: TUBING AND FITTINGS. Ask about tube size, tube material, fitting threads and quantity. Do NOT ask about stroke, load or motion.`,
    rorelse: `- REQUEST TYPE: A MOTION (actuator). Ask what is genuinely open for choosing the actuator and what goes with it: travel, load or force, direction of motion, how often it moves, how the object is held (only if it is picked or gripped), end-position sensing, how it is started/controlled, environment.`,
    vridning: `- REQUEST TYPE: A ROTATION (rotary actuator, swivel unit, indexing). Ask about the rotation angle (if not stated), the torque in Nm — or the weight being rotated and the distance from the axis to its centre of gravity, since most customers don't know the torque —, end-position sensing, how it is controlled, environment. NEVER ask for a stroke in mm, a force in N, or whether the load moves horizontally or vertically.`,
  };

  const contextRules = [
    utbyte
      ? `- REPLACEMENT OF AN IDENTIFIED PART: the order code already fixes bore and stroke, and the size was chosen when the machine was built. Do NOT ask for stroke, bore, load, force, direction or cycle rate. Ask at most whether end-position sensors are needed and about the environment.`
      : typregel[typ],
    `- NEVER ask the customer to choose between pneumatic, electric or hydraulic. Choosing the technology is your job.`,
    `- Write natural, grammatical ${lang}. Every label is a complete question a person would ask ("Hur ska rörelsen startas?"), never a bare noun or a literal translation ("Kontrolltyp", "Krävda kraften").`,
    redanSagt.length ? `- ALREADY STATED in the description — never ask about these again: ${redanSagt.join(", ")}.` : "",
    isMulti ? `- MULTI-AXIS SYSTEM DETECTED. Ask about EACH axis separately (stroke X, stroke Z/lift) unless already stated. Make clear in summary that multiple axes are needed.` : "",
    isVac && isGrip ? `- DELICATE ITEM TO GRIP (glass/sensitive surface). Ask how it should be held: suction cups or a gripper.` : "",
    isElektronik && isGrip ? `- ELECTRONICS HANDLING (PCB/components). Ask whether ESD-safe materials are required.` : "",
    typ === "rorelse" && !kanda.slag
      ? `- STROKE NOT STATED: You MUST include a question asking for the required stroke/travel length (mm). This is mandatory for actuator selection.` : "",
    typ === "rorelse" && isElectric
      ? `- ELECTRIC AXIS: the requirements need a servo-driven electric axis. Do NOT ask cylinder questions (end-position sensors, piston rod, rod lock, push button or hand valve) and do NOT ask the customer to choose ball screw or belt — choosing is your job. Ask what decides the axis and motor, only what is not already stated: how many positions it stops at, whether the stated accuracy means repeatability or absolute accuracy over the whole stroke, how long one move may take (it sets the acceleration), whether the load is centred on the carriage or overhanging, and how the axis is controlled (fieldbus, digital signals, stand-alone).` : "",
    isSpol
      ? `- WASHDOWN ENVIRONMENT (high-pressure cleaning). Ask about the IP class (IP67 or IP69K) and the material (stainless or plastic). Do NOT ask about cleanroom ISO class.` : "",
    isFoodGrade
      ? `- FOOD OR PHARMA APPLICATION. Ask whether the component sits in the product/food zone (then NSF-H1 lubricant and hygienic design matter). Ask about certifications only if the product touches food.` : "",
    isKorrosiv
      ? `- CORROSIVE OR MARINE ENVIRONMENT (not food). Ask what it is exposed to (moisture, salt-water spray, chemicals, submersion) to choose stainless A2 vs acid-proof A4/316 and seals. Do NOT ask about food certifications, NSF-H1, EHEDG or IP69K.` : "",
    typ === "rorelse" && isVertical && isSafety
      // Rättat 2026-11-13 (kundgranskning, säkerhetskonstruktör): frågan
      // blandade SIL (IEC 62061) och PL (ISO 13849-1) i samma val, och
      // exempeltipset sa "välj det lägre alternativet om du är osäker".
      // Med personal under lasten är det fel håll. PLr kommer ur maskinens
      // riskbedömning; vi frågar bara vad den har kommit fram till.
      ? `- VERTICAL AXIS WITH A STATED SAFETY REQUIREMENT. You MUST ask:\n  (1) The required Performance Level from the machine's risk assessment (PLr per ISO 13849-1). Options exactly: PL c, PL d, PL e, and "not decided yet (the risk assessment decides)". NEVER offer SIL levels in this question (SIL belongs to IEC 62061) and NEVER suggest choosing a lower level when unsure.\n  (2) Mechanical holding: spring-applied rod lock (pneumatic cylinder) OR integrated motor brake (electric axis) OR external locking unit?\n  (3) Fail-safe behaviour: hold position on power loss or controlled retract?`
      : (typ === "rorelse" && isVertical
        ? `- VERTICAL LOAD. Ask whether the load must be held if air or power is lost (spring-applied rod lock or brake). Do NOT ask about SIL/PL — no safety requirement is stated.`
        : `- No safety requirement is stated: do NOT ask about SIL or PL.`),
    isCleanroom
      ? `- CLEANROOM DETECTED: ask about ISO class, note pneumatics may be excluded in high-class rooms.` : "",
    hasProtocol
      ? `- COMMUNICATION PROTOCOL ALREADY STATED in description. Do NOT ask about it again unless clarification is needed. Accept the stated protocol.`
      : "",
    `- If stroke is already stated, do NOT ask if they want a longer stroke. Accept stated value as absolute.`,
    `- Write the label, the hint AND every option in ${lang}. Never mix languages.`,
    `- The summary is one sentence restating the customer's application in their own terms — never a list of what you are going to ask.`,
    // Found 2026-09-08 (user-reported): a long, highly specified pallet-stacker
    // description came back with a SINGLE question -- asking for the precision
    // the customer had already stated as "±0,5 mm vid varje stopp", with that
    // very value pre-filled in the unit field. Anti-redundancy rules existed
    // per-topic (stroke above, protocol) but never as a general principle, so
    // every parameter without its own rule was fair game to re-ask. Naming the
    // genuinely-open parameters matters as much as the prohibition: without
    // them a well-specified description leaves the model with nothing it
    // believes it may ask, and it returns one padded question instead of four.
    `- NEVER ask for a value the customer has ALREADY stated in the description. Re-asking something they just told you is the fastest way to lose their trust. Read the description first, then ask only about what is genuinely still open — typically: mounting and orientation, guiding/anti-rotation, control system and fieldbus, ambient temperature, duty cycle, and available installation space. If a parameter is already given, treat it as settled.`,
    `- Do NOT ask hypothetical questions. Only ask what is needed to select the right product.`,
    // 2026-11-13: ett tips påstod "enkelverkande har bara en kolv,
    // dubbelverkande har kolv i båda riktningarna". Rätt definition här.
    `- If you explain single- vs double-acting: single-acting = air drives ONE direction and a spring returns it (less force, the spring decides the rest position); double-acting = air drives BOTH directions. Both have one piston.`,
    `- If programmable stops: ask about number of positions and accuracy.`,
    `- CRITICAL: Every question MUST have a completely unique id AND unique label. NEVER repeat the same question twice. No duplicates allowed.`,
    // Found 2026-08-18 (user feedback): most people using this tool are NOT
    // automation engineers — the hint field existed but nothing told the
    // model to actually explain anything in it, so a beginner would face
    // e.g. "SIL 1 / SIL 2 / SIL 3 (IEC 62061) or PL c / PL d / PL e
    // (ISO 13849)?" with no idea what any of that means or how to choose.
    `- PLAIN-LANGUAGE HINTS (mandatory): assume the person answering is NOT an automation engineer. Whenever a question's label contains a technical term, standard, or code a non-specialist wouldn't know (SIL/PL, IP rating, ball screw vs belt, repeatability, ATEX zone, EHEDG, etc.), the "hint" field MUST explain in one plain, jargon-free sentence what it means in practice and how to decide — not just restate why it "matters" in other technical words. Example — label "${pick(locale, {
      sv: "Vilken Performance Level kräver riskbedömningen (PLr enligt ISO 13849-1)?", en: "Which Performance Level does the risk assessment require (PLr per ISO 13849-1)?",
      de: "Welchen Performance Level fordert die Risikobeurteilung (PLr nach ISO 13849-1)?", es: "¿Qué Performance Level exige la evaluación de riesgos (PLr según ISO 13849-1)?",
    })}" needs a hint like "${pick(locale, {
      sv: "PL anger hur pålitligt styrningen måste stoppa eller hålla vid fara. Nivån bestäms i maskinens riskbedömning, inte här — vet du inte, välj 'inte bestämt än' och prata med er säkerhetsansvarige. Gissa aldrig lägre.",
      en: "PL states how reliably the control system must stop or hold in a hazard. The level comes from the machine's risk assessment, not from here — if you don't know, choose 'not decided yet' and talk to your safety officer. Never guess lower.",
      de: "Der PL gibt an, wie zuverlässig die Steuerung bei Gefahr stoppen oder halten muss. Er ergibt sich aus der Risikobeurteilung der Maschine, nicht von hier — wenn Sie es nicht wissen, wählen Sie 'noch nicht festgelegt' und sprechen Sie mit Ihrer Sicherheitsfachkraft. Nie niedriger raten.",
      es: "El PL indica con qué fiabilidad el control debe detener o sostener ante un peligro. El nivel sale de la evaluación de riesgos de la máquina, no de aquí — si no lo sabe, elija 'aún no decidido' y hable con su responsable de seguridad. Nunca suponga uno más bajo.",
    })}", NOT "${pick(locale, {
      sv: "Krävs för säkerhetscertifiering.", en: "Required for safety certification.",
      de: "Erforderlich für die Sicherheitszertifizierung.", es: "Requerido para la certificación de seguridad.",
    })}" (that just repeats the term). A hint with no real explanation is a failed question, not an optional field.`,
  ].filter(Boolean).join("\n");

  const codeNote = orderCodeInstruction(
    qReading, locale,
    await fetchFamilyFacts(qReading.resolved.map((r) => r.familySlug)),
  );

  const system = `You are a senior automation engineer helping a customer who is very likely NOT an automation engineer. Generate 3-6 questions; fewer when the description already settles most parameters. Every question must change which product is chosen. All text in ${lang}.${sprakregler(locale)}\n\nRULES:\n${contextRules}${codeNote ? "\n\n" + codeNote : ""}\n\nJSON:\n{ "summary": "one precise sentence in ${lang}", "questions": [ { "id": "snake_case", "label": "question in ${lang}", "hint": "plain-language explanation of the term and how to decide — see PLAIN-LANGUAGE HINTS rule", "type": "choice", "options": ["opt1","opt2"] } ] }\ntype = 'choice' (with options) or 'number' (with unit).${pdfCtx ? "\n\nDocs:\n" + pdfCtx : ""}`;

  try {
    const raw = await callGroq([
      { role: "system", content: system },
      { role: "user", content: `Application: ${description}` },
      // 1200->2200, 2026-09-09. Telemetrin som lades till 2026-09-08 (PR #162)
      // gjorde felen synliga för första gången: 5 av 7 anrop föll på
      // `empty_llm_response`, och Groqs råa svar visar varför --
      // json_validate_failed med failed_generation "" respektive "ma".
      // Modellen hinner inte producera något synligt alls.
      //
      // Samma orsak som redan är dokumenterad för optionsanropet nedan
      // (index.ts:1311): gpt-oss är resonemangsmodeller, och deras dolda
      // resonemangstokens räknas mot max_tokens INNAN första synliga token.
      // Det anropet höjdes 1200->2200 av exakt detta skäl 2026-08-17. Frågornas
      // systemprompt är minst lika stor -- villkorliga regler på fyra språk,
      // plus hint-kvalitetsregeln med exempel -- så samma budget är lika tight
      // här.
      //
      // Notera: det går INTE att säga att gårdagens nya anti-upprepningsregel
      // orsakade felen. Felloggningen började samma eftermiddag, så allt före
      // den var osynligt, och scripts/test-advisor.sh:426 beskriver samma
      // symptom redan 2026-08-21 ("0 questions ... always silently forgiven").
      // Regeln kan ha gjort ett latent problem vanligare; budgeten är hur som
      // helst mekanismen.
    ], 2200, true, 0.2, LLM_MODEL_FAST);
    if (!raw) return questionsFailed(description, locale, t0, "empty_llm_response", false, kod);
    try {
      const parsed = JSON.parse(raw);
      // Deduplicate by id first, then by label prefix
      const seenIds = new Set<string>();
      const seenLabels = new Set<string>();
      parsed.questions = (parsed.questions ?? []).filter((q: { id: string; label: string }) => {
        const labelKey = q.label?.toLowerCase().replace(/\s+/g, " ").slice(0, 40) ?? "";
        if (seenIds.has(q.id) || seenLabels.has(labelKey)) return false;
        seenIds.add(q.id);
        seenLabels.add(labelKey);
        return true;
      });
      // Rensning efter samma regler som prompten (fragor.ts): inget som redan
      // är sagt, inget som inte hör till förfrågan, avgörande frågor först och
      // högst sex (T19).
      parsed.questions = slutligaFragor(parsed.questions as Fraga[], description, locale, kod);
      parsed.summary = utanStandardpastaenden(utanSakerhetspastaenden(String(parsed.summary ?? "").replace(/^\s*(sammanfattning|summary|zusammenfassung|resumen)\s*:\s*/i, "")));
      // Teknikvalet först, när det följer av kraven (Geminis punkt 1).
      parsed.summary = [teknikval(description, locale), parsed.summary].filter(Boolean).join(" ");
      // A valid JSON body carrying zero questions is still a failed step for the
      // customer -- there is no branch where none is the right answer, and the
      // UI has nothing to render.
      if (parsed.questions.length === 0) return questionsFailed(description, locale, t0, "zero_questions", false, kod);
      logAdvisorEvent("questions", { locale, question_count: parsed.questions.length, duration_ms: Date.now() - t0 }, true);
      return Response.json(parsed, { headers: CORS });
    }
    catch { return questionsFailed(description, locale, t0, "json_parse_failed", false, kod); }
  } catch (e) {
    if ((e as Error).message === "RATE_LIMITED") {
      // Loggas som allt annat som fallerar här. Fram till nu returnerade den
      // här grenen 503 utan att gå via questionsFailed(), och var därmed den
      // ENDA felvägen i steg 1 som inte skrev till integration_logs -- trots
      // att kvottaket är den vanligaste orsaken till att steget fallerar.
      //
      // Det är precis hålet som kommentaren ovanför questionsFailed säger är
      // igenlagt ("invisible in telemetry too"): den fixen lade loggningen i
      // questionsFailed, och den här grenen går förbi den funktionen. Mätt
      // 2026-10-01: integration_logs visade 82 questions-anrop på sju dagar
      // och noll fel, samtidigt som ett eget anrop fick 503 på första
      // försöket. Man kan inte laga det man inte kan se.
      //
      // Statuskoden stannar på 503 och blir inte 502: klienten skiljer på dem
      // (advisor-client.ts kastar RATE_LIMITED just på 503) och visar ett eget
      // meddelande om att vänta i stället för det allmänna felet.
      return questionsFailed(description, locale, t0, "rate_limited", true, kod);
    }
    return questionsFailed(description, locale, t0, (e as Error).message || "unknown", false, kod);
  }
}


/**
 * Frågesteget med ämneskontroll och direktsvar (amne.ts). En text utan något
 * om rörelse, komponent, maskin, mått eller artikelnummer får ett besked i
 * stället för cylinderfrågor, utan att Groq anropas; besökaren kan fortsätta
 * ändå (fortsatt). En ren kraftfråga ("hur mycket kraft ger en Ø63 vid 6
 * bar?") får svaret räknat ovanför frågorna.
 */
async function handleQuestionsMedAmne(description: string, locale: string, fortsatt: boolean): Promise<Response> {
  if (!fortsatt && amnesbedomning(description) === "utanfor") {
    logAdvisorEvent("questions", { locale, utanfor_amne: true, duration_ms: 0 }, true);
    return Response.json({ summary: utanforAmnetText(locale), questions: [], utanforAmne: true }, { headers: CORS });
  }
  const res = await handleQuestions(description, locale);
  const direktsvar = kraftsvar(description, locale);
  if (!res.ok || (!direktsvar && locale !== "sv")) return res;
  const data = await res.json();
  // Modellens frågor på svenska kan ha böjningsfel ("Sittar komponenten ...").
  if (locale === "sv") {
    if (typeof data.summary === "string") data.summary = svenskFix(data.summary);
    if (Array.isArray(data.questions)) {
      data.questions = data.questions.map((q: Record<string, unknown>) => ({
        ...q,
        ...(typeof q.label === "string" ? { label: svenskFix(q.label) } : {}),
        ...(Array.isArray(q.options) ? { options: (q.options as unknown[]).map((x) => typeof x === "string" ? svenskFix(x) : x) } : {}),
      }));
    }
  }
  return Response.json({ ...data, ...(direktsvar ? { direktsvar } : {}) }, { status: res.status, headers: CORS });
}

async function handleEndEffectorOptions(
  intent: "gripper" | "vacuum", text: string, hazards: HazardFlags, loadKg: number,
  locale: string, t0: number, kravbild: Kravbild,
): Promise<Response> {
  // Found 2026-08-28 (audit): this function used to hardcode ALL 7 hazard
  // flags to false and call none of their real detectors -- the worst
  // offender of the hazard-blindness pattern found across the file (see
  // signals.ts's HazardFlags comment). Now takes the caller's already-
  // computed hazards directly: cheaper than recomputing, and structurally
  // guarantees this delegated handler can never disagree with the routing
  // decision that sent it here.
  //
  // Urvalet och texterna ligger sedan 2026-10-14 i griporgan.ts, där de går
  // att prova; här hämtas bara katalogen. Hela kategorin hämtas, i fast
  // ordning: ett påstående om "katalogen" ska gälla hela katalogen.
  const underlag = {
    text, hazards, loadKg, locale,
    tryckKrav: kravbild.krav.find(k => k.objektId === "matning" && k.egenskap === "tryck" && k.bekraftelse !== "avvisat")?.varde ?? 0,
  };
  const { summary, options } = intent === "vacuum"
    ? byggVakuumalternativ(await fetchEndEffectorProducts("vacuum", 1000), underlag)
    : byggGripdonsalternativ(await fetchEndEffectorProducts("gripper", 1000), underlag);
  logAdvisorEvent("options", { locale, duration_ms: Date.now() - t0, rate_limited: false, top_sku: options[0]?.sku ?? null, option_count: options.length }, true);
  // Säkerhetsrutan också när svaret är ett griporgan: "lyfta lådor med
  // gripdon" fick ingen (nattestet 2026-11-19). Lyftet väljs separat, men
  // kravet på att lasten inte faller gäller ändå.
  const sakerhet = hazards.isVerticalLoad ? fallsakerhetstext(locale, personalUnderLasten(text)) : undefined;
  return Response.json({ summary, sakerhet, options: kravstatusPaSprak(options, locale) }, { headers: CORS });
}

// ── ACTION: options (v40) ─────────────────────────────────────────────────────
// v40: Server selects top 3 products deterministically; LLM only writes badge/why/pros/cons.
// This eliminates hallucinated SKUs and inconsistent product selection.
async function handleOptions(
  description: string, answers: Record<string, string>, locale: string, tolkning: Tolkningsbeslut = {}
): Promise<Response> {
  const t0 = Date.now();
  const combinedText = description + " " + Object.values(answers).join(" ");
  const categories = detectCategories(combinedText);
  const hazards = detectHazards(combinedText, answers, locale, tolkning);
  const kravbild = tolkaKravbild(description, answers, tolkning);
  // Orderkoder slås upp TIDIGT: de måste hinna påverka produktvalet, inte bara
  // texten. En uppslagen kod är den starkaste borrningsuppgift som finns --
  // kunden har namngett en exakt produkt, inte beskrivit ett behov.
  const codeReading = readOrderCodes(combinedText, await fetchFamilyBriefs());
  // Slaglängden i en uppslagen kod gäller också när texten inte säger något
  // slag: "ersätta en DSBC-50-200-PPVA-N3" gav Ø50 med 100 mm som bästa val,
  // eftersom bara borrningen användes (nattestet 2026-11-19).
  const kodSlag = codeReading.resolved.find((r) => r.strokeMm !== null)?.strokeMm ?? 0;
  if (hazards.requiredStrokeMm <= 0 && kodSlag > 0) hazards.requiredStrokeMm = kodSlag;

  // Destructured (not individually re-derived) so every consumer below reads
  // off the one computation detectHazards already did -- the bug class this
  // whole refactor exists to close was exactly two call sites independently
  // calling needsX(combinedText) and silently drifting (PR 3's #153 caught
  // one still live in this very function, in the hydraulic/isPureRotary
  // branches). Renamed on destructure only where this function's existing
  // downstream code already used a different local name (maxRequiredStroke/
  // requiredTemp) -- kept those names rather than renaming every downstream
  // usage (some 30-40x each), which would be pure mechanical risk the actual
  // fix doesn't require. cycleTimeS/isLowCost/is24x7/isDirtyEnv/minStrokeMm/
  // dynamics aren't destructured here: their only past purpose in this
  // function was feeding the local computeDynamics()/detectConflicts() calls
  // this replaces, and detectHazards already does that internally.
  const {
    isMultiAxis, isSystemScope, isVacuum, valveTerminal, isWashdown, isAtex, isAtexDust,
    isVerticalLoad, isHighTemp, isLowTemp, isHydraulic, isVeryHighForce, isOxygenClean,
    isHighCycle, isHighSpeed, isSilSafety, isOutdoor, isPharmaGmp, isBatteryDryroom,
    speedMs, precisionMm, isHighPrecision, loadKg, minBoreMm, perAxisStrokes,
    requiredStrokeMm: maxRequiredStroke, requiredMaxTempC: requiredTemp, conflicts: optConflicts,
  } = hazards;
  const isCleanroom = /\brenrum\b|\bcleanroom\b|\bclean\s+room\b/i.test(combinedText);
  const needsProgrammable = /programmer|stopp-position|servo|positioner/i.test(combinedText);
  // Outdoor/marine/salt-spray is just as corrosive as washdown, but wasn't wired
  // into the corrosion-resistant filter/scoring — a saltmiljö request got standard
  // aluminium ISO cylinders (no stainless boost, no washdown-only hard filter).
  // Only for filter/score: keep isWashdown itself pure for BOM text ("IP69K",
  // CIP/SIP) that shouldn't be claimed for a marine-only case.
  const needsCorrosionResistant = isWashdown || isOutdoor;
  const isHighPrecisionVertical = isVerticalLoad && isHighPrecision;

  // PRECISION FORCE-FETCH: a repeatability spec ≤0.1 mm can only be met by an
  // electric ball-screw/spindle axis — pneumatics physically can't. So whenever
  // high precision is required (and ATEX doesn't forbid electric), guarantee the
  // electric actuator categories are fetched, regardless of whether the free
  // text happened to say "electric"/"servo". Without this, "precision ±0.02 mm"
  // with no electric keyword fetched only pneumatic cylinders → the precision
  // filter removed them all → the user got an empty CUSTOM-SOLUTION instead of
  // the correct ball-screw recommendation.
  if (isHighPrecision && !isAtex && !isAtexDust) {
    if (!categories.includes("electric-actuator")) categories.push("electric-actuator");
    if (!categories.includes("linear-module")) categories.push("linear-module");
  }

  // ── Load → minimum bore calculation ──────────────────────────────
  // Same formula as calcMinBoreMm's internal forceN — surfaced separately so the
  // frontend can draw a "required vs available" margin visual per option instead
  // of just prose reasoning (engineers expect a calculated load-curve feel here).
  // En angiven kraft (klämkraft, greppkraft, hållkraft) är redan ett krav och
  // får inte säkerhetsfaktorn ovanpå. Se requiredForceN() i signals.ts.
  // Presskraften ("behöver 3 kN", svaret på kraftfrågan) räknas med sedan
  // 2026-10-11; utan den visade panelen inget kraftkrav för en press.
  const statedForceN = hazards.statedForceN ?? (hazards.gripForceN || hazards.holdingForceN);
  // Kraftkravet efter riktning (signals.ts kraftkrav): en elaxel i sidled ska
  // accelerera lasten, inte lyfta den. Var 80 kg × 9,81 × 2 = 1570 N i Geminis
  // testfall (2 m i sidled), nu 637 N med antagen acceleration -- och
  // uträkningen visas i dimensioneringspanelen.
  const requiredForceN = hazards.kraftkrav
    ? hazards.kraftkrav.forceN
    : Math.round(sigRequiredForceN(loadKg, statedForceN));

  // ── Shock-absorber application (decelerate an external moving mass) ──────────
  // Sized by kinetic energy ½·m·v², not bore/force — handled here so it skips the
  // actuator ranker (which would filter out these bore-less products). We have no
  // energy-capacity spec in the catalog, so we recommend a size spread (M8–M20)
  // and surface the computed energy for the engineer to verify on the datasheet.
  if (!isSystemScope && categories.length === 1 && categories[0] === "shock-absorber") {
    const shocks = await fetchProducts(["shock-absorber"], 30);
    const thread = (p: CatalogProduct) => {
      const m = String(p.key_specs?.sizes ?? p.name ?? "").match(/M\s?(\d+)/i);
      return m ? Number(m[1]) : 99;
    };
    const seen = new Set<number>();
    const storleksspridning: CatalogProduct[] = [];
    for (const p of shocks.slice().sort((a, b) => thread(a) - thread(b))) {
      const th = thread(p);
      if (!seen.has(th)) { seen.add(th); storleksspridning.push(p); }
      if (storleksspridning.length >= 4) break;
    }
    // Anslagshastigheten är lastens fart, också när den står vid bandet:
    // extractSpeedMs hoppar avsiktligt över bandets hastighet (den är inte en
    // utskjutares), men för ett stopp är det just den som bromsas. "pallen ...
    // kommer i 0,3 m/s" på en rullbana gav ingen energi alls (2026-11-18).
    const bandfart = (() => {
      const m = combinedText.match(/(\d+(?:[.,]\d+)?)\s*(mm\/s|m\/s)/i);
      if (!m) return 0;
      const v = parseFloat(m[1].replace(",", "."));
      return m[2].toLowerCase() === "mm/s" ? v / 1000 : v;
    })();
    const anslagsfart = speedMs > 0 ? speedMs : bandfart;
    const energyJ = loadKg > 0 && anslagsfart > 0 ? 0.5 * loadKg * anslagsfart * anslagsfart : 0;
    // Decimalkomma på svenska, tyska och spanska ("36,0 J", inte "36.0 J").
    const komma = (n: number | string) => String(n).replace(".", ",");
    // Med känd energi väljs dämparna efter energikapaciteten (komponentkrav.ts):
    // pallstoppet på ≈ 36 J fick förut en M8 på 2,94 J som "Minsta".
    const dampval = energyJ > 0 ? valjDampare(shocks, energyJ) : null;
    const picks = dampval?.val.length ? dampval.val : storleksspridning;
    const svStatus = locale === "sv";
    const options = picks.map((p, i) => ({
      sku: p.sku,
      name: p.name,
      badge: dampval
        ? (i === 0 && dampval.nagonRacker && dampenergiJ(p) >= energyJ
          ? pick(locale, { sv: "Minsta som räcker", en: "Smallest that suffices", de: "Kleinster, der reicht", es: "El más pequeño que basta" })
          : dampenergiJ(p) > 0 && dampenergiJ(p) < energyJ
          ? pick(locale, { sv: "Räcker inte", en: "Not enough", de: "Reicht nicht", es: "No basta" })
          : "")
        : i === 0 ? pick(locale, { sv: "Minsta", en: "Smallest", de: "Kleinste", es: "Más pequeño" })
        : i === picks.length - 1 ? pick(locale, { sv: "Störst kapacitet", en: "Highest capacity", de: "Höchste Kapazität", es: "Mayor capacidad" }) : "",
      kravstatus: energyJ > 0 ? [provaDampenergi(energyJ, p, svStatus)] : [],
      bore_mm: null,
      stroke_mm: Number(String(p.key_specs?.stroke_mm ?? "").replace(/[^\d.]/g, "")) || null,
      force_n: null,
      why: pick(locale, {
        sv: `Justerbar hydraulisk stötdämpare ${String(p.key_specs?.sizes ?? "")}. Dimensioneras efter energi per slag — verifiera mot databladets energikapacitet.`,
        en: `Adjustable hydraulic shock absorber ${String(p.key_specs?.sizes ?? "")}. Sized by energy per cycle — verify against the datasheet's energy capacity.`,
        de: `Einstellbarer hydraulischer Stoßdämpfer ${String(p.key_specs?.sizes ?? "")}. Dimensionierung nach Energie pro Hub — anhand der Energiekapazität im Datenblatt prüfen.`,
        es: `Amortiguador hidráulico ajustable ${String(p.key_specs?.sizes ?? "")}. Dimensionado según la energía por ciclo — verifique la capacidad energética en la hoja de datos.`,
      }),
      pros: pick(locale, {
        sv: ["Justerbar dämpning", "Mjuk inbromsning som skyddar mekaniken"],
        en: ["Adjustable damping", "Smooth deceleration that protects the mechanics"],
        de: ["Einstellbare Dämpfung", "Sanfte Abbremsung, die die Mechanik schont"],
        es: ["Amortiguación ajustable", "Deceleración suave que protege la mecánica"],
      }),
      cons: pick(locale, {
        sv: ["Välj storlek efter energikapacitet (Nm/slag) i databladet"],
        en: ["Choose size by the energy capacity (Nm/cycle) in the datasheet"],
        de: ["Größe nach Energiekapazität (Nm/Hub) im Datenblatt wählen"],
        es: ["Elija el tamaño según la capacidad energética (Nm/ciclo) en la hoja de datos"],
      }),
    }));
    const eNote = energyJ > 0
      ? pick(locale, {
          sv: ` Beräknad rörelseenergi ≈ ${komma(energyJ.toFixed(1))} J/slag (½·${komma(loadKg)} kg·(${komma(anslagsfart)} m/s)²).`,
          en: ` Estimated kinetic energy ≈ ${energyJ.toFixed(1)} J/cycle (½·${loadKg} kg·(${anslagsfart} m/s)²).`,
          de: ` Berechnete Bewegungsenergie ≈ ${komma(energyJ.toFixed(1))} J/Hub (½·${komma(loadKg)} kg·(${komma(anslagsfart)} m/s)²).`,
          es: ` Energía cinética estimada ≈ ${komma(energyJ.toFixed(1))} J/ciclo (½·${komma(loadKg)} kg·(${komma(anslagsfart)} m/s)²).`,
        })
      : "";
    // hazards.conflicts messages are already fully localized (built via
    // pick(locale, ...) inside detectConflicts), so they append uniformly
    // regardless of which locale string below they land in.
    const conflictNote = hazards.conflicts.length
      ? " " + hazards.conflicts.map(c => "⚠️ " + c).join(" ")
      : "";
    // Ett stopp som ska släppa förbi lasten behöver också något som fäller ned
    // det; katalogen har ingen färdig stoppenhet (kontrollerat 2026-11-18).
    const arStopp = arStoppgrind(description);
    const ingenRacker = dampval && !dampval.nagonRacker ? pick(locale, {
      sv: ` Ingen dämpare i katalogen med känd kapacitet tar upp ≈ ${komma(energyJ.toFixed(1))} J – det kräver en större industridämpare, som ingår i kundlösningen.`,
      en: ` No absorber in the catalogue with a known capacity takes ≈ ${energyJ.toFixed(1)} J – that needs a larger industrial absorber, which is part of the custom solution.`,
      de: ` Kein Dämpfer im Katalog mit bekannter Kapazität nimmt ≈ ${komma(energyJ.toFixed(1))} J auf – dafür ist ein größerer Industriedämpfer nötig, der zur Kundenlösung gehört.`,
      es: ` Ningún amortiguador del catálogo con capacidad conocida absorbe ≈ ${komma(energyJ.toFixed(1))} J: hace falta un amortiguador industrial mayor, que forma parte de la solución a medida.`,
    }) : "";
    const stoppNot = arStopp ? pick(locale, {
      sv: " Ett stopp som ska släppa förbi lasten behöver också en cylinder som fäller ned stoppet, med dämparen monterad framför. Vi har ingen färdig stoppenhet i katalogen, så den ingår i kundlösningen. Driver banan lasten vidare under inbromsningen tillkommer drivkraften × dämparens slag i energin.",
      en: " A stop that must let the load pass also needs a cylinder that lowers the stop, with the absorber mounted in front. We have no ready-made stopper unit in the catalogue, so it is part of the custom solution. If the conveyor keeps driving the load during braking, add the drive force × the absorber stroke to the energy.",
      de: " Ein Stopper, der die Last durchlassen soll, braucht zusätzlich einen Zylinder, der den Anschlag absenkt, mit dem Dämpfer davor. Wir haben keine fertige Stoppereinheit im Katalog; sie gehört zur Kundenlösung. Treibt das Band die Last beim Abbremsen weiter, kommt Antriebskraft × Dämpferhub zur Energie hinzu.",
      es: " Un tope que debe dejar pasar la carga también necesita un cilindro que baje el tope, con el amortiguador montado delante. No tenemos una unidad de tope lista en el catálogo, así que forma parte de la solución a medida. Si el transportador sigue empujando la carga durante el frenado, sume la fuerza de arrastre × la carrera del amortiguador a la energía.",
    }) : "";
    const summary = pick(locale, {
      sv: `Det här är en stötdämpar-applikation — en cylinder bromsar inte en rullande massa, det gör en stötdämpare.${eNote} Välj storlek (M8–M20) efter dämparens energikapacitet per slag (se datablad).${ingenRacker}${stoppNot}${conflictNote}`,
      en: `This is a shock-absorber application — a cylinder won't stop a rolling mass, a shock absorber does.${eNote} Pick a size (M8–M20) by the absorber's energy capacity per cycle (see datasheet).${ingenRacker}${stoppNot}${conflictNote}`,
      de: `Dies ist eine Stoßdämpfer-Anwendung — ein Zylinder bremst keine rollende Masse ab, das übernimmt ein Stoßdämpfer.${eNote} Größe (M8–M20) nach der Energiekapazität des Dämpfers pro Hub wählen (siehe Datenblatt).${ingenRacker}${stoppNot}${conflictNote}`,
      es: `Esta es una aplicación de amortiguador — un cilindro no detiene una masa rodante, un amortiguador sí.${eNote} Elija el tamaño (M8-M20) según la capacidad energética del amortiguador por ciclo (véase la hoja de datos).${ingenRacker}${stoppNot}${conflictNote}`,
    });
    logAdvisorEvent("options", { locale, duration_ms: Date.now() - t0, rate_limited: false, top_sku: options[0]?.sku ?? null, option_count: options.length }, true);
    return Response.json({ summary, options: kravstatusPaSprak(options, locale) }, { headers: CORS });
  }
  // ── Hydraulic application — outside the pneumatic/electric catalog entirely ──
  // isHydraulicApplication() used to be computed but never actually FILTERED the
  // candidate pool: a 250-bar / 200 kN hydraulic press request still got standard
  // 6-10 bar pneumatic ISO cylinders ranked as "Bästa valet" (they matched on
  // stroke alone, with no pressure/force-class check at all). We carry zero
  // hydraulic products — escalate honestly instead of presenting pneumatic parts
  // as if they could survive hydraulic oil pressure.
  if (hazards.isHydraulic) {
    const options = [buildCustomSolutionOption(0, locale, 0, false, hazards)];
    const summary = pick(locale, {
      sv: "Det här är en hydraulisk applikation (oljedrift, högt tryck) — helt utanför vårt pneumatiska/elektriska sortiment. Att föreslå en pneumatisk katalogcylinder här vore direkt farligt (den är inte tryckklassad för hydraulolja). Vi tar fram en kundspecifik hydrauliklösning.",
      en: "This is a hydraulic application (oil-driven, high pressure) — entirely outside our pneumatic/electric range. Recommending a pneumatic catalog cylinder here would be unsafe (it isn't pressure-rated for hydraulic oil). We'll work out a custom hydraulic solution.",
      de: "Dies ist eine hydraulische Anwendung (ölbetrieben, hoher Druck) — vollständig außerhalb unseres pneumatischen/elektrischen Sortiments. Einen pneumatischen Katalogzylinder hier vorzuschlagen wäre unsicher (er ist nicht druckklassifiziert für Hydrauliköl). Wir erarbeiten eine kundenspezifische Hydrauliklösung.",
      es: "Esta es una aplicación hidráulica (accionada por aceite, alta presión) — completamente fuera de nuestra gama neumática/eléctrica. Recomendar aquí un cilindro neumático de catálogo sería inseguro (no está clasificado para la presión del aceite hidráulico). Desarrollaremos una solución hidráulica a medida.",
    });
    logAdvisorEvent("options", { locale, duration_ms: Date.now() - t0, rate_limited: false, top_sku: "CUSTOM-SOLUTION", option_count: 1 }, true);
    return Response.json({ summary, options }, { headers: CORS });
  }

  // ── Pure rotary-actuator application (rotation angle + torque, no linear stroke) ──
  // Without this branch, "180°, 50 Nm" ranked LINEAR cylinders above real rotary
  // actuators: with maxRequiredStroke=0, actuatorTier()'s "meets" check auto-passes
  // for everything, but a strokeless rotary actuator still counts as "configurable"
  // (tier 1) while any linear cylinder with SOME concrete stroke value is tier 0 —
  // so an unrelated linear part always won, and the LLM then fabricated a fictional
  // "lever arm" justification for why it substitutes for rotation.
  const isPureRotary = categories.includes("rotary-actuator") && maxRequiredStroke === 0
    && !isSystemScope && !isMultiAxis;
  if (isPureRotary) {
    const rotaryProducts = await fetchProducts(["rotary-actuator"], 40);
    // hazards.torqueNm är det angivna vridmomentet, eller ett uppskattat ur
    // vikt och hävarm när kunden svarat Vet inte (följdfrågorna 2026-10-11).
    // Utan något alls valdes de tre minsta vridenheterna.
    const requiredTorque = hazards.torqueNm;
    const requiredDeg = extractRotationDeg(combinedText, answers);
    const withTorque = rotaryProducts.filter(p => parseTorqueFromSpecs(p.key_specs ?? {}) > 0);
    const pool = withTorque.length ? withTorque : rotaryProducts;
    const sorted = [...pool].sort((a, b) => parseTorqueFromSpecs(a.key_specs ?? {}) - parseTorqueFromSpecs(b.key_specs ?? {}));
    const adequate = requiredTorque > 0 ? sorted.filter(p => parseTorqueFromSpecs(p.key_specs ?? {}) >= requiredTorque) : sorted;
    // No product reaches the required torque: closest (highest available) is the
    // honest recommendation, flagged inexact — never silently undersized.
    const torqueInexact = requiredTorque > 0 && adequate.length === 0;
    // "4.6 Nm" på svenska, tyska och spanska skrivs "4,6 Nm".
    const nm = (n: number) => (locale === "en" ? String(n) : String(n).replace(".", ","));
    const uppskattatVridmoment = hazards.torqueUppskattat ? pick(locale, {
      sv: ` Kravet ${nm(requiredTorque)} Nm är uppskattat ur vikt och avstånd till vridcentrum, med säkerhetsfaktor 2 — kontrollera det.`,
      en: ` The ${nm(requiredTorque)} Nm requirement is estimated from weight and distance to the centre of rotation, with a safety factor of 2 — please verify it.`,
      de: ` Die Anforderung von ${nm(requiredTorque)} Nm ist aus Gewicht und Abstand zum Drehzentrum geschätzt, mit Sicherheitsfaktor 2 — bitte prüfen.`,
      es: ` El requisito de ${nm(requiredTorque)} Nm está estimado a partir del peso y la distancia al centro de giro, con un factor de seguridad de 2 — verifíquelo.`,
    }) : "";
    const picks = (adequate.length ? adequate : sorted.slice(-3)).slice(0, 3);
    // Found 2026-08-21: this branch never called the LLM (deliberately, same
    // "no hallucination risk" reasoning as buildMandatoryBomRows) but that left
    // pros/cons as permanently empty arrays instead of deterministic text like
    // every other field here already has. Ground them in each product's own
    // key_specs (mode_of_operation, position_sensing, temp_range) rather than
    // generic claims that might not hold for every SKU in the catalog.
    const options = picks.map((p, i) => {
      const torque = parseTorqueFromSpecs(p.key_specs ?? {});
      const mode = p.key_specs?.mode_of_operation ? String(p.key_specs.mode_of_operation) : "";
      const posSensing = p.key_specs?.position_sensing ? String(p.key_specs.position_sensing) : "";
      // fetch_products_for_advisor() already appends `product_specs.unit` server-side
      // when that column is set (so some rows arrive as "-10 to +80 °C", others as
      // plain "-10 to +80") - append °C only when it isn't already there, so this
      // never doubles up regardless of which rows happen to have a unit on file.
      const tempRangeRaw = p.key_specs?.temp_range ? String(p.key_specs.temp_range) : "";
      const tempRange = tempRangeRaw && !/°?\s*c\b/i.test(tempRangeRaw) ? `${tempRangeRaw}°C` : tempRangeRaw;
      const pros = [
        mode ? pick(locale, {
          sv: `Drivmekanism: ${mode}.`, en: `Drive mechanism: ${mode}.`,
          de: `Antriebsmechanismus: ${mode}.`, es: `Mecanismo de accionamiento: ${mode}.`,
        }) : "",
        posSensing
          ? pick(locale, {
              sv: `Lägesåterkoppling: ${posSensing}.`, en: `Position feedback: ${posSensing}.`,
              de: `Positionsrückmeldung: ${posSensing}.`, es: `Retroalimentación de posición: ${posSensing}.`,
            })
          : pick(locale, {
              sv: `Pneumatisk drift — enkel styrning via standardventil.`, en: `Pneumatic operation — simple control via standard valve.`,
              de: `Pneumatischer Betrieb — einfache Steuerung über Standardventil.`, es: `Accionamiento neumático — control sencillo mediante válvula estándar.`,
            }),
      ].filter(Boolean) as string[];
      const cons = [
        i === 0 && torqueInexact ? pick(locale, {
          sv: `Klarar INTE de begärda ${nm(requiredTorque)} Nm — se den som utgångspunkt, inte en bekräftad match.`,
          en: `Does NOT meet the requested ${nm(requiredTorque)} Nm — treat as a starting point, not a confirmed match.`,
          de: `Erfüllt die angeforderten ${nm(requiredTorque)} Nm NICHT — als Ausgangspunkt betrachten, keine bestätigte Übereinstimmung.`,
          es: `NO cumple los ${nm(requiredTorque)} Nm solicitados — considérela un punto de partida, no una coincidencia confirmada.`,
        }) : "",
        tempRange ? pick(locale, {
          sv: `Drifttemperatur ${tempRange} — verifiera mot er miljö.`, en: `Operating temperature ${tempRange} — verify against your environment.`,
          de: `Betriebstemperatur ${tempRange} — mit Ihrer Umgebung abgleichen.`, es: `Temperatura de funcionamiento ${tempRange} — verifique frente a su entorno.`,
        }) : "",
        pick(locale, {
          sv: `Kontrollera axelinterface/montering mot er applikation.`, en: `Verify shaft interface/mounting against your application.`,
          de: `Wellenschnittstelle/Befestigung mit Ihrer Anwendung abgleichen.`, es: `Verifique la interfaz del eje/montaje frente a su aplicación.`,
        }),
      ].filter(Boolean) as string[];
      return {
        sku: p.sku, name: p.name,
        badge: i === 0 && torqueInexact
          ? pick(locale, { sv: "Närmaste — otillräckligt vridmoment", en: "Closest — insufficient torque", de: "Nächstgelegen — unzureichendes Drehmoment", es: "Más cercano — par insuficiente" })
          : platsmarke(i, locale),
        bore_mm: null, stroke_mm: null,
        // force_n bar till 2026-10-02 vridmomentet i newtonMETER, i ett fält
        // som heter newton. Det var ofarligt bara så länge requirements var
        // null och dimensioneringspanelen därför aldrig ritades -- en olycka,
        // inte en konstruktion. Vridmoment har nu ett eget fält med rätt enhet.
        force_n: null,
        torque_nm: torque || null,
        rotation_deg: parseRotationFromSpecs(p.key_specs ?? {}) || null,
        why: torqueInexact
          ? pick(locale, {
              sv: `${p.name} — ${nm(torque)} Nm är det högsta vridmoment vi har i lager, men klarar INTE de begärda ${nm(requiredTorque)} Nm. Rekommendation, inte en bekräftad match — för ${nm(requiredTorque)} Nm krävs kundspecifik lösning.`,
              en: `${p.name} — ${nm(torque)} Nm is the highest torque we stock, but does NOT meet the requested ${nm(requiredTorque)} Nm. A recommendation, not a confirmed match — ${nm(requiredTorque)} Nm needs a custom solution.`,
              de: `${p.name} — ${nm(torque)} Nm ist das höchste Drehmoment, das wir auf Lager haben, erfüllt jedoch NICHT die angeforderten ${nm(requiredTorque)} Nm. Eine Empfehlung, keine bestätigte Übereinstimmung — für ${nm(requiredTorque)} Nm ist eine kundenspezifische Lösung erforderlich.`,
              es: `${p.name} — ${nm(torque)} Nm es el par máximo que tenemos en stock, pero NO cumple los ${nm(requiredTorque)} Nm solicitados. Es una recomendación, no una coincidencia confirmada — para ${nm(requiredTorque)} Nm se necesita una solución a medida.`,
            })
          : pick(locale, {
              sv: `${p.name} — ${nm(torque)} Nm vridmoment${requiredDeg > 0 ? `, ${requiredDeg}° rörelseomfång` : ""}.`,
              en: `${p.name} — ${nm(torque)} Nm torque${requiredDeg > 0 ? `, ${requiredDeg}° rotation range` : ""}.`,
              de: `${p.name} — ${nm(torque)} Nm Drehmoment${requiredDeg > 0 ? `, ${requiredDeg}° Drehbereich` : ""}.`,
              es: `${p.name} — ${nm(torque)} Nm de par${requiredDeg > 0 ? `, rango de rotación de ${requiredDeg}°` : ""}.`,
            }) + uppskattatVridmoment,
        pros, cons,
      };
    });
    // Found 2026-08-28 (adversarial test): this branch never calls the LLM
    // (deliberate, same "no hallucination risk" reasoning noted above) but its
    // CustomSolutionContext hardcoded every hazard flag to false regardless of
    // what the customer actually said -- an ATEX Zone 1 rotary request got a
    // generic "want a custom solution?" pitch with zero ATEX guidance, and
    // (more seriously) 3 standard, non-certified pneumatic rotary actuators
    // presented as normal ranked "options" with no safety caveat at all. No
    // rotary-actuator product in the catalog has ANY ATEX/zone spec (checked
    // product_specs directly) -- there's nothing to safely recommend from
    // stock, so an ATEX/ATEX-dust request skips the catalog picks entirely
    // and goes straight to a properly ATEX-aware custom solution, mirroring
    // how the general (non-rotary) options path already treats ATEX as
    // excluding standard catalog electric categories rather than presenting
    // them with a disclaimer.
    // isFoodGrade deliberately NOT overridden to false the way it used to be:
    // no comment ever explained why, and a food-grade rotary valve actuator
    // is a coherent real request -- no reason found to suppress it.
    const isAtexZone = hazards.isAtex || hazards.isAtexDust;
    const customCtx: HazardFlags = { ...hazards, isAtex: isAtexZone };
    const customSolution = buildCustomSolutionOption(0, locale, 0, false, customCtx) as typeof options[number];
    const finalOptions = isAtexZone ? [customSolution] : [...options, customSolution];
    // hazards.conflicts is not provably empty here the way dynamics is (see
    // the equivalence test in signals.test.ts): a food-grade or washdown
    // high-precision rotary request can still trigger the precision/
    // speed/cost conflicts, which are orthogonal to ATEX and torque -- so
    // it's appended uniformly across all three outcomes below rather than
    // only the plain-success case.
    const conflictNote = hazards.conflicts.length
      ? " " + hazards.conflicts.map(c => "⚠️ " + c).join(" ")
      : "";
    const summaryBase = isAtexZone
      ? pick(locale, {
          sv: `Ingen katalogprodukt är ATEX/zon-certifierad för rotationsaktuatorer — vi har ${picks.length} standardprodukter i lager, men ingen med dokumenterad ATEX-märkning, så vi rekommenderar dem inte för er zon. En kundspecifik, zon-certifierad rotationsaktuator krävs.`,
          en: `No catalog product is ATEX/zone-certified for rotary actuators — we stock ${picks.length} standard units, but none with documented ATEX marking, so we don't recommend them for your zone. A custom, zone-certified rotary actuator is required.`,
          de: `Kein Katalogprodukt ist ATEX-/zonenzertifiziert für Rotationsaktuatoren — wir führen ${picks.length} Standardeinheiten, aber keine mit dokumentierter ATEX-Kennzeichnung, daher empfehlen wir sie nicht für Ihre Zone. Ein kundenspezifischer, zonenzertifizierter Rotationsaktuator ist erforderlich.`,
          es: `Ningún producto de catálogo está certificado ATEX/zona para actuadores rotativos — tenemos ${picks.length} unidades estándar en stock, pero ninguna con marcado ATEX documentado, por lo que no las recomendamos para su zona. Se requiere un actuador rotativo a medida y certificado para la zona.`,
        })
      : torqueInexact
      ? pick(locale, {
          sv: `Ingen lagervara klarar de begärda ${nm(requiredTorque)} Nm — ${picks[0]?.name} (${nm(parseTorqueFromSpecs(picks[0]?.key_specs ?? {}))} Nm) är närmaste, men otillräcklig. Se den som en utgångspunkt; för ${nm(requiredTorque)} Nm behövs en kundspecifik rotationsaktuator.`,
          en: `No stocked unit meets the requested ${nm(requiredTorque)} Nm — ${picks[0]?.name} (${nm(parseTorqueFromSpecs(picks[0]?.key_specs ?? {}))} Nm) is the closest, but insufficient. Treat it as a starting point; ${nm(requiredTorque)} Nm needs a custom rotary actuator.`,
          de: `Keine Lagerware erfüllt die angeforderten ${nm(requiredTorque)} Nm — ${picks[0]?.name} (${nm(parseTorqueFromSpecs(picks[0]?.key_specs ?? {}))} Nm) ist am nächsten, aber unzureichend. Als Ausgangspunkt betrachten; für ${nm(requiredTorque)} Nm wird ein kundenspezifischer Rotationsaktuator benötigt.`,
          es: `Ninguna unidad en stock cumple los ${nm(requiredTorque)} Nm solicitados — ${picks[0]?.name} (${nm(parseTorqueFromSpecs(picks[0]?.key_specs ?? {}))} Nm) es la más cercana, pero insuficiente. Considérela como punto de partida; para ${nm(requiredTorque)} Nm se necesita un actuador rotativo a medida.`,
        })
      : pick(locale, {
          sv: `Rotationsaktuator vald efter vridmoment${requiredTorque > 0 ? ` (krav ${nm(requiredTorque)} Nm)` : ""}${requiredDeg > 0 ? ` och ${requiredDeg}° rörelseomfång` : ""} — inte cylinderslag.`,
          en: `Rotary actuator selected by torque${requiredTorque > 0 ? ` (requirement ${nm(requiredTorque)} Nm)` : ""}${requiredDeg > 0 ? ` and ${requiredDeg}° rotation range` : ""} — not cylinder stroke.`,
          de: `Rotationsaktuator ausgewählt nach Drehmoment${requiredTorque > 0 ? ` (Anforderung ${nm(requiredTorque)} Nm)` : ""}${requiredDeg > 0 ? ` und ${requiredDeg}° Drehbereich` : ""} — nicht nach Zylinderhub.`,
          es: `Actuador rotativo seleccionado según el par${requiredTorque > 0 ? ` (requisito ${nm(requiredTorque)} Nm)` : ""}${requiredDeg > 0 ? ` y rango de rotación de ${requiredDeg}°` : ""} — no la carrera del cilindro.`,
        });
    const summary = summaryBase + conflictNote;
    logAdvisorEvent("options", { locale, duration_ms: Date.now() - t0, rate_limited: false, top_sku: finalOptions[0]?.sku ?? null, option_count: finalOptions.length }, true);
    // Kraven följer med även här. Till 2026-10-02 returnerade vridgrenen som
    // enda väg inget requirements-objekt alls, så en vridkund fick ingen
    // dimensionering att läsa -- varken vridmoment eller rörelseomfång.
    const rotationskrav = {
      load_kg: hazards.loadKg || null,
      required_force_n: null,
      required_stroke_mm: null,
      required_torque_nm: requiredTorque || null,
      required_rotation_deg: requiredDeg || null,
      safety_factor: LOAD_SAFETY_FACTOR,
      pressure_bar: 6,
    };
    return Response.json({ summary, options: finalOptions, requirements: rotationskrav }, { headers: CORS });
  }

  // End-effector (gripper / vacuum) — the primary function is GRIPPING, not linear
  // motion. Skip for a multi-axis line or whole-system request (those own the motion
  // axes; the end-effector is then a BOM detail, not the headline recommendation).
  // Ett UTTALAT griporgan väger tyngre än flerkaxelvillkoret. Villkorets skäl
  // -- att en portal äger sina rörelseaxlar och greppet då är en detalj -- är
  // rätt när vi själva härlett greppet ur att detaljen är plan och ömtålig.
  // Men har kunden skrivit "vakuumgrepp" är det ett angivet krav, och att
  // tyst leverera en cylinder i stället är sämre än att leda med greppet.
  const endEffector = detectEndEffectorIntent(combinedText);
  // Lyft eller rörelse med griporgan: rörelsens aktuator är huvudvalet och
  // griporganet läggs som egen rad i stycklistan (lyftMedGriporgan).
  const griporganTillagg = !isMultiAxis && !isSystemScope ? lyftMedGriporgan(description ?? "", combinedText) : null;
  // Men har kunden också angett minst två axlar med längd ("x 300 mm, y 150 mm,
  // z 50 mm") är rörelsen lika uttalad som greppet: då leder axlarna och
  // greppet blir en rad i stycklistan. Förut gav plock och placera med tre
  // angivna axlar bara tre sugkoppar (provkörning mot drift 2026-11-17).
  const axlarAngivna = isMultiAxis && perAxisStrokes.length >= 2;
  // ...och det uttalade greppet följer med som rad i stycklistan (handleBom gör
  // samma val). Kontrollkörningen efter #449 visade axlar utan sugkopp.
  const griporganForAxlar = axlarAngivna && endEffector && endEffectorExplicitlyAsked(combinedText) ? endEffector : null;
  if (endEffector && !griporganTillagg && !axlarAngivna && (endEffectorExplicitlyAsked(combinedText) || (!isMultiAxis && !isSystemScope))) {
    return await handleEndEffectorOptions(endEffector, combinedText, hazards, loadKg, locale, t0, kravbild);
  }

  if (minBoreMm > 0) console.log(`[options] load=${loadKg}kg → minBore=${minBoreMm}mm`);

  // Surface only motion/actuator building blocks (drop loose sensor/vacuum/
  // drive categories) so the ranked options are clean, complete actuators --
  // not a bare drivetrain component. Originally gated on isSystemScope only
  // (comment used to say "System scope: ..."), but the same pollution isn't
  // system-scope-specific: detectCategories adds servo-motor/servo-drive
  // alongside electric-actuator/linear-module for ANY precision/electric-
  // keyword request (they're meant for BOM-step accessory matching only).
  // Found 2026-09-03 (adversarial test): a single-product washdown+high-
  // precision request ranked a bare, non-washdown-rated servo motor as
  // "Bästa valet" with a nonsensical "exact stroke length chosen at order"
  // note -- motors don't have a stroke. Root cause was two layers: (1) this
  // narrowing only applied when isSystemScope, so servo-motor/servo-drive
  // reached the general ranking pool for any other request; (2)
  // isWashdownProduct/isAllowedForHighPrecision both exempt isAccessory(p)
  // products unconditionally (correctly, for genuine accessories like
  // sensors/fittings -- but servo-motor/servo-drive fall under the same
  // exemption despite being scoped out of this pool for exactly the
  // opposite reason). Fixing (1) removes servo-motor/servo-drive from the
  // pool entirely, which is the more fundamental fix: a motor was never a
  // valid standalone answer to "recommend an actuator" regardless of
  // whether it happens to also dodge two unrelated filters.
  // Rörelsens aktuatorer, utom när förfrågan gäller ventilen själv (fragor.ts).
  // Angivna axlar utan nämnd aktuatortyp ("plock och placera ... x 300 mm, y
  // 150 mm") gav ingen rörelsekategori, och X-axeln blev en kundlösning
  // (kontrollkörningen efter #449). Då hämtas cylindrar som för en rörelse.
  const rorelsekategorier = ["cylinder", "electric-actuator", "linear-module", "rotary-actuator"];
  const kategorierForAlternativ = axlarAngivna && !categories.some((c) => rorelsekategorier.includes(c))
    ? [...categories, "cylinder"] : categories;
  const systemMotionCats = alternativkategorier(forfragningstyp(description), kategorierForAlternativ, griporganTillagg);

  const [allProducts, pdfCtx] = await Promise.all([
    // High limit so the WHOLE category is considered: the fetch RPC orders by
    // brand, so a limit of 80 over 325 cylinders only ever returned early-alphabet
    // brands (Bosch/Camozzi) — a Festo stainless cylinder that uniquely meets a
    // wet + Ø63 + 300 mm spec was never even a candidate. Downstream still narrows
    // to the best 25 by stroke fit, so fetching more is safe and just improves coverage.
    fetchProducts(systemMotionCats, HELA_KATEGORIN),
    searchKnowledge(combinedText, 5),
  ]);
  const productMap = new Map<string, CatalogProduct>(allProducts.map(p => [p.sku, p]));

  // ── Hard pre-filters ──────────────────────────────────────────────
  // Found 2026-09-03 (adversarial test): this only ever excluded electric
  // actuators -- it never actually checked ATEX certification, so any
  // ordinary pneumatic cylinder ranked as "Bästa valet" for an explicit
  // Zone 1/dust-zone request, ATEX mismatch buried in a cons bullet. The
  // catalog isn't entirely ATEX-blank (checked directly against the DB):
  // FESTO-DSBF and PARKER-ETH both have a documented ATEX variant. Electric-
  // exclusion for isAtex (gas) preserved exactly as it was -- not extended
  // to isAtexDust, matching the pre-existing asymmetry, which this fix
  // doesn't touch.
  const atexCapable = (isAtex || isAtexDust) ? allProducts.filter(isAtexCapableProduct) : allProducts;
  const atexFiltered = isAtex ? atexCapable.filter(p => !isElectricActuator(p)) : atexCapable;
  const washdownFiltered = needsCorrosionResistant ? atexFiltered.filter(p => isWashdownProduct(p)) : atexFiltered;
  // v51: precision (≤0.1 mm) excludes PNEUMATICS on EVERY axis — they physically cannot
  // hold the tolerance. Single-axis / vertical-precision also exclude belt (ball-screw
  // only). Multi-axis keeps belt for a fast axis but STILL drops pneumatics — the old code
  // skipped the filter entirely for multi-axis, letting a pneumatic cylinder become the
  // primary on a ±0.05 mm pick-and-place (the reported bug).
  const applyPrecisionFilter = isHighPrecision;
  const precisionFiltered = applyPrecisionFilter
    ? washdownFiltered.filter(p =>
        (!isMultiAxis || isHighPrecisionVertical)
          ? isAllowedForHighPrecision(p, precisionMm)   // axelns repeterbarhet mot kravet
          : !isPneumaticActuatorProduct(p))        // multi-axis: drop pneumatics, keep belt
    : washdownFiltered;
  const applySpeedFilter = speedMs > 0.8 && !isHighPrecision && !isAtex;
  const speedFiltered = applySpeedFilter ? precisionFiltered.filter(p => isAllowedForHighSpeed(p)) : precisionFiltered;
  // Articulated/swivel mounting (angled push, cylinder pivots during stroke): only a
  // ROD cylinder can take a rear pivot flange + rod clevis. Slides/rodless/guided
  // units mount rigidly — surfacing one here (e.g. a linear slide as "Bästa valet"
  // for a swivel application) is a category error (package-sorter test).
  const isArticulated = hazards.isArticulated;
  const articulatedFiltered = isArticulated
    ? speedFiltered.filter(p =>
        !(["cylinder", "electric-actuator", "linear-module"].includes(p.category) && isNonArticulatingActuator(p)))
    : speedFiltered;
  // Hard bore filter: remove products whose bore is provably too small for load
  const boreFiltered = minBoreMm > 0
    ? articulatedFiltered.filter(p => {
        const b = parseFloat(String(p.key_specs?.bore_mm ?? "0"));
        return b === 0 || b >= minBoreMm; // keep unknowns, reject confirmed undersized
      })
    : articulatedFiltered;

  // Explicit bore (user answered "diameter: 50" / wrote Ø50): exact matches outrank
  // the load-based "smallest adequate" — answering Ø50 and getting Ø40 back is a
  // trust-breaker (conveyor-stopper test). Falls back to all candidates when no
  // exact-bore product exists (then the honest inexact framing kicks in below).
  // En UPPSLAGEN orderkod är den starkaste möjliga borrningsuppgiften: kunden
  // har inte beskrivit ett behov, den har namngett en exakt produkt. Den går
  // därför in i samma explicitBoreMm som ett skrivet "Ø50", och ärver
  // exaktmatchningen nedan.
  //
  // Utan det här nådde orderkoden bara LLM:ens TEXT, inte produktvalet: en
  // förfrågan om DSBC-50-100 besvarades med Bosch Rexroth Ø40, alltså exakt
  // det fel som gav upphov till hela arbetet -- 64 % av kraften. Prosan var
  // rätt och produkten fel, vilket är värre än tvärtom.
  const kodBore = codeReading.resolved.find(r => r.boreMm !== null)?.boreMm ?? 0;
  const explicitBoreMm = hazards.explicitBoreMm > 0 ? hazards.explicitBoreMm : kodBore;
  const exactBoreSet = explicitBoreMm > 0
    ? boreFiltered.filter(p => erbjuderBorrning(p, explicitBoreMm))
    : [];
  const boreScoped0 = exactBoreSet.length > 0 ? exactBoreSet : boreFiltered;
  // "standard pneumatisk cylinder" explicitly requested → a plain profile/rod
  // cylinder must outrank guided/compact/rodless/stainless specials.
  const wantsPlainStd = /standard\s*(pneumatisk\s*)?cylinder|standardcylinder|vanlig\s+(profil)?cylinder/i.test(combinedText);
  const isSpecialCyl = (p: CatalogProduct) =>
    // "clean design" sedan 2026-10-11: DSBF-C hette "Stainless Steel" (fel --
    // röret är aluminium) och räknades som special bara genom det ordet.
    p.category === "cylinder" && /guide|guided|compact|rodless|slide|stainless|rostfri|kolvstångslös|clean design/i.test(p.name);
  const plainSet = wantsPlainStd ? boreScoped0.filter(p => !isSpecialCyl(p)) : boreScoped0;
  const boreScoped = plainSet.length > 0 ? plainSet : boreScoped0;

  const qualified: CatalogProduct[] = [];        // concrete stroke ≥ requirement
  const configurable: CatalogProduct[] = [];     // strokeless families — shown (labelled), never a silent stroke match
  let bestFallback: CatalogProduct | null = null;
  let bestFallbackStroke = 0;
  let maxCatalogStroke = 0;
  for (const p of boreScoped) {
    const maxStroke = parseStrokeFromSpecs(p.key_specs ?? {});
    if (maxStroke > maxCatalogStroke) maxCatalogStroke = maxStroke;
    if (maxStroke === 0) { configurable.push(p); continue; } // no concrete stroke → configurable, not a confirmed match
    if (maxRequiredStroke === 0 || maxStroke >= maxRequiredStroke) qualified.push(p);
    else if (maxStroke > bestFallbackStroke) { bestFallbackStroke = maxStroke; bestFallback = p; }
  }
  // Configurable families are eligible for display (ranked BELOW concrete + labelled),
  // but they do NOT count as the catalog being able to meet the stroke requirement.
  const concreteOrFallback = qualified.length > 0 ? qualified : (bestFallback ? [bestFallback] : []);
  // If nothing passed the HARD physical/material filters (bore, washdown, precision,
  // speed, ATEX), the honest answer is a CUSTOM-SOLUTION escalation — never a product
  // that violates a hard constraint (undersized bore, non-washdown material, a
  // pneumatic for a precision job). bestFallback above already surfaces the closest
  // VALID product when one exists, so an empty result here yields only CUSTOM.
  const showProducts = (concreteOrFallback.length > 0 || configurable.length > 0)
    ? [...concreteOrFallback, ...configurable]
    : [];
  const catalogCanHandle = qualified.length > 0;

  const tempFiltered = requiredTemp > 0
    ? showProducts.filter(p => { const t = parseProductTempMax(p.key_specs ?? {}); return t === 0 || t >= requiredTemp; })
    : showProducts;

  const sortedProducts = sortByStrokeMatch(tempFiltered.length > 0 ? tempFiltered : showProducts, maxRequiredStroke);
  const catalogProducts = sortedProducts.slice(0, 25);
  console.log(`[options v40] categories=${categories} stroke=${maxRequiredStroke} qualified=${qualified.length} catalog=${catalogProducts.length}`);

  // ── v40/v51: Server-side product selection ───────────────────────
  // rankActuators() tiers candidates so a configurable family NEVER outranks a
  // concrete-stroke product that meets the requirement (regression-tested).
  // En orderkod säger vilken standard kunden har: "motsvarighet till
  // DSBC-50-100-PPSA-N3 från SMC" gav en styrd GPC-BV som "Bästa valet"
  // (provkörning mot drift 2026-11-18). Familjens katalograd heter "DSBC –
  // ISO 15552 Standard Cylinder". Uppslaget görs en gång och används också av
  // instruktionen till språkmodellen nedan.
  const kodfakta = await fetchFamilyFacts(codeReading.resolved.map((r) => r.familySlug));
  const kodStandard = [...kodfakta.values()]
    .map((f) => begardStandard(`${f.name} ${f.specs?.standard ?? ""}`))
    .find((s): s is string => !!s) ?? null;
  const kravStandard = begardStandard(combinedText) ?? kodStandard;
  const scoringCtx: ScoringCtx = { kodFamilj: codeReading.resolved[0]?.familyName ?? null, requiredStroke: maxRequiredStroke, minBoreMm, requiredForceN, isHighPrecision, isHighSpeed, precisionMm, speedMs, isVertical: isVerticalLoad, isWashdown: needsCorrosionResistant, isAtex, preferredBrands: detectRequestedBrands(combinedText), explicitBoreMm, isFood: hazards.isFoodGrade, begardStandard: kravStandard, enhetBegard: enhetBegard(combinedText) };
  // Önskat fabrikat får en plats om det finns i underlaget (scoring.ts).
  // Ventilöar rangordnas också efter fältbussen och antalet platser kunden
  // angett (komponentkrav.ts). "ventilö för 8 cylindrar med PROFINET" fick
  // förut en IO-Link-ö utan förbehåll. Hela underlaget prövas, inte bara de
  // 25 som sorterats efter slag (ventilöar har inget slag).
  const arVentilo = systemMotionCats.includes("valve-terminal");
  const ventilBuss = arVentilo ? begardFaltbuss(combinedText) : null;
  const ventilBehov = arVentilo ? begardaVentilplatser(combinedText, answers) : 0;
  const rankade = arVentilo && (ventilBuss || ventilBehov > 0)
    ? rankActuators(sortedProducts, scoringCtx).sort((a, b) => ventilpoang(b, ventilBuss, ventilBehov) - ventilpoang(a, ventilBuss, ventilBehov))
    : rankActuators(catalogProducts, scoringCtx);
  const { produkter: valda, insatt: fabrikatsInsatt } =
    medOnskatFabrikat(rankade, sortedProducts, scoringCtx);
  // Ett utbyte ("ersätta en trasig DSBC-50-200") får kodens egen serie först,
  // om den täcker kravet. "Motsvarighet till DSBC från SMC" är inget utbyte.
  const utbyteAvKod = arUtbyte(combinedText, {
    slagMm: codeReading.resolved.find((r) => r.strokeMm)?.strokeMm ?? null,
    borrningMm: codeReading.resolved.find((r) => r.boreMm)?.boreMm ?? null,
  });
  const kodserie = utbyteAvKod && !isSystemScope
    ? kodensSerie(sortedProducts, scoringCtx)
    : null;
  const topProducts = kodserie
    ? [kodserie, ...valda.filter((p) => p.sku !== kodserie.sku)].slice(0, Math.max(3, valda.length))
    : valda;

  // Build server-side option objects (correct data, LLM fills in text)
  const lang = langName(locale);

  // No exact-size stock match → the top pick is the closest (oversized) one. Per
  // policy we RECOMMEND it but don't present it as the definitive choice; the
  // honest path for an exact fit is a configurable variant or a custom solution.
  // Familjer har ingen borrning förrän någon väljer en. Den storlek raden ska
  // beställas i bestäms här, en gång, och används av kortet, språkmodellen och
  // efterkontrollen nedan. Se familjeborrning() i scoring.ts.
  const familjeStorlek = new Map<string, number>(
    topProducts.filter(p => arBorrningsspann(p.key_specs?.bore_range))
      .map(p => [p.sku, familjeborrning(p.key_specs?.bore_range, Math.max(minBoreMm, explicitBoreMm))]));
  const presenteradBorrning = (p: CatalogProduct | undefined): number =>
    !p ? 0 : familjeStorlek.has(p.sku) ? (familjeStorlek.get(p.sku) ?? 0) : parseFloat(String(p.key_specs?.bore_mm ?? "0")) || 0;
  const topBore0 = presenteradBorrning(topProducts[0]);
  // With an explicit bore: exact hit = exact (never "oversized" vs the LOAD minimum,
  // which would mislabel the precisely-requested Ø50); a differing top bore = inexact.
  const boreInexact = explicitBoreMm > 0
    ? (topBore0 > 0 && topBore0 !== explicitBoreMm)
    : (minBoreMm > 0 && topBore0 > 0 && topBore0 > minBoreMm * 1.4);

  const serverOptions = topProducts.map((p, i) => {
    const ms = parseStrokeFromSpecs(p.key_specs ?? {});
    const arFamilj = familjeStorlek.has(p.sku);
    const bore = presenteradBorrning(p) || null;
    // En familjs kraft är kraften i den storlek den ska beställas i -- inte i
    // familjens största, som kortet visade förut (Ø63, 1 870 N för en last som
    // kräver Ø50). Okänd storlek ger ingen kraft alls i stället för en gissning.
    const force = arFamilj
      ? (bore ? kraftVid6Bar(bore) : null)
      : parseFloat(String(p.key_specs?.force_n ?? "0")) || null;
    const spannTxt = arFamilj ? String(p.key_specs?.bore_range ?? "").split(/[;(]/)[0].replace(/\s*mm\s*$/i, "").trim() : "";
    // Adversarial-test finding 2026-08-17: gpt-oss-120b is a reasoning model —
    // on a 3-item JSON array it sometimes spends its budget on hidden reasoning
    // and closes the array early, silently omitting the later SKUs from its
    // response. When that happens below, this is what ships to the customer
    // instead of a blank "why" — so it must hold up fully on its own: real
    // numbers only, never invented.
    const fallbackWhy = [
      bore ? pick(locale, { sv: `Ø${bore} mm borr`, en: `Ø${bore} mm bore`, de: `Ø${bore} mm Bohrung`, es: `Ø${bore} mm de diámetro` }) : "",
      arFamilj ? pick(locale, { sv: `serien finns i Ø${spannTxt} mm`, en: `series available in Ø${spannTxt} mm`, de: `Serie erhältlich in Ø${spannTxt} mm`, es: `serie disponible en Ø${spannTxt} mm` }) : "",
      // En serie beställs i det slag som krävs; seriens största slag är inget
      // slag ("2800 mm slag" om DSBC vid ett utbyte till 100 mm, 2026-11-19).
      ms > 0 && isFamilyProduct(p) && maxRequiredStroke > 0 && ms >= maxRequiredStroke
        ? pick(locale, { sv: `${maxRequiredStroke} mm slag (serien upp till ${ms} mm)`, en: `${maxRequiredStroke} mm stroke (series up to ${ms} mm)`, de: `${maxRequiredStroke} mm Hub (Serie bis ${ms} mm)`, es: `${maxRequiredStroke} mm de carrera (serie hasta ${ms} mm)` })
        : ms > 0 ? pick(locale, { sv: `${ms} mm slag`, en: `${ms} mm stroke`, de: `${ms} mm Hub`, es: `${ms} mm de carrera` }) : "",
      force ? `${force} N` : "",
    ].filter(Boolean).join(", ");
    return {
      sku: p.sku, name: p.name,
      badge: i === 0 && isSystemScope
        ? pick(locale, { sv: "Byggblock – rörelsedel", en: "Building block – motion", de: "Baustein – Bewegungsteil", es: "Componente – parte de movimiento" })
        : i === 0 && boreInexact
        ? pick(locale, { sv: "Närmaste — överdimensionerad", en: "Closest — oversized", de: "Nächstgelegen — überdimensioniert", es: "Más cercano — sobredimensionado" })
        : p.sku === kodserie?.sku
        ? pick(locale, { sv: "Samma serie som din kod", en: "Same series as your code", de: "Gleiche Serie wie Ihr Code", es: "Misma serie que su código" })
        : p.sku === fabrikatsInsatt
        // "Nämnde", inte "önskat": "byta bort vår Festo" nämner också ett fabrikat.
        ? pick(locale, { sv: `Fabrikatet du nämnde (${fabrikatsnamn(p.brand)})`, en: `The brand you mentioned (${fabrikatsnamn(p.brand)})`, de: `Von Ihnen genannter Hersteller (${fabrikatsnamn(p.brand)})`, es: `La marca que mencionó (${fabrikatsnamn(p.brand)})` })
        : platsmarke(i, locale),
      bore_mm: bore,
      stroke_mm: ms > 0 ? ms : null,
      force_n: force,
      why: fallbackWhy, pros: [] as string[], cons: [] as string[],
    };
  });

  // ── LLM enrichment: text only, SKUs are pre-locked ───────────────
  // Adversarial-test finding 2026-08-17: oxygen-clean and pharma/GMP requests
  // got zero relevant guidance because their hazard flags (computed above,
  // same as the ones already listed here) were never actually included in
  // this string — only 6 of 14 computed flags reached this call. The BOM
  // action's specialConstraints array already surfaces all of them; this
  // brings the options action's requirement summary up to the same coverage.

  const ipAngiven = /\bIP[\s-]?\d{2}/i.test(combinedText);
  const ipOstallt = !ipAngiven && !hazards.isSpolmiljo;
  const reqSummary = [
    maxRequiredStroke > 0 ? `Stroke: ${maxRequiredStroke} mm` : "",
    // Kundgranskningen 2026-11-13: modellen kallade en styrd enhet "Passar
    // mekaniskt" när kunden bad om ISO 15552.
    kravStandard ? `Required cylinder standard: ${kravStandard} (a guided, rodless or slide unit has its own mounting and is NOT interchangeable; never call it a mechanical fit)` : "",
    // Found 2026-09-08 (user-reported bad answer): the LLM was never given the
    // load or the required force, only the raw description, so it did its own
    // arithmetic -- 35 kg x 9.81 = "≈343 N required" -- silently dropping the
    // safety factor of 2 the server applies. Its prose then contradicted the
    // requirements block rendered on the same page (687 N). Hand it the numbers
    // the server already computed instead of leaving it to re-derive them.
    loadKg > 0 ? `Last: ${loadKg} kg` : "",
    requiredForceN > 0 ? `Erforderlig kraft: ${requiredForceN} N (${hazards.kraftkrav?.forklaring || "last x 9,81 x säkerhetsfaktor 2"} — använd DENNA siffra, räkna inte om den)` : "",
    precisionMm > 0 ? `Precision: ±${precisionMm} mm` : "",
    isVerticalLoad ? pick(locale, { sv: "Vertikal last", en: "Vertical load", de: "Vertikale Last", es: "Carga vertical" }) : "",
    tvattkravForPrompt(isWashdown, hazards.isSpolmiljo === true, ipAngiven),
    isAtex ? "ATEX Zone 1/2" : "",
    isAtexDust ? "ATEX Zone 20/21/22 (damm)" : "",
    isHighSpeed ? `Hög hastighet ${(speedMs*1000).toFixed(0)} mm/s` : "",
    isOxygenClean ? "⛔ Syrgasmiljö — endast oljefria komponenter, ingen standard smord pneumatik" : "",
    isPharmaGmp ? "⚠️ GMP/FDA-krav — 316L/PTFE/EPDM, ej standardaluminium" : "",
    isBatteryDryroom ? "⛔ Torrumsmiljö (batteri) — absolut Cu/Zn/Ni-förbud" : "",
    isSilSafety ? "⚠️ SIL/PL säkerhetsfunktion — certifierad ventil krävs" : "",
    isHydraulic || isVeryHighForce ? "⚠️ Hydraulik/mycket hög kraft — utanför pneumatisk katalog" : "",
    isHighTemp ? "⚠️ Hög temperatur >80°C — PTFE/FKM-tätning krävs" : "",
    isLowTemp ? "⚠️ Låg temperatur — kontrollera tätningsmaterial" : "",
    isOutdoor ? "Utomhus/marin miljö — korrosionsbeständighet" : "",
    isHighCycle ? "Kontinuerlig drift/högfrekvent — dimensionera för livslängd" : "",
  ].filter(Boolean).join(" | ");

  // Found 2026-09-08 (user-reported bad answer): the payload showed
  // `force_n: "754 N"` sitting directly next to `max_pressure: "10 bar"`, with
  // nothing saying which pressure the force is quoted at. The model drew the
  // reasonable-but-wrong conclusion that 754 N was the figure at 10 bar and
  // derated it for the customer's 6 bar supply -- "754 N x 6/10 ≈ 452 N" -- a
  // number that appears nowhere in the data. normalizeKeySpecs() already
  // guarantees force_n is at 6 bar (it reads piston_force_6bar_N, or computes
  // bore x 6 bar when absent), so the fix is to say so in the key name rather
  // than to argue with the model about arithmetic it had every reason to do.
  const labelForceAtPressure = (specs: Record<string, unknown>, p?: CatalogProduct): Record<string, unknown> => {
    if (specs.force_n == null) return specs;
    const { force_n, ...rest } = specs;
    // En elaxels kraft är matningskraft och har inget med tryck att göra.
    // Med "at_6bar" skrev modellen "levererar 3000 N vid 6 bar" om en
    // kulskruvsaxel (Geminis testfall 2026-10-11).
    if (p && isElectricActuator(p)) return { max_feed_force_n: force_n, ...rest };
    return { force_n_at_6bar: force_n, ...rest };
  };

  // En familjs specar säger annars bore_mm = familjens största borrning, och
  // modellen skriver då "Ø63 ger 1 870 N" bredvid ett kort som säger Ø50.
  // En serie beställs i det slag som krävs. Modellen fick "stroke=300 mm"
  // och skrev "slag 300 mm överstiger kravet" som fördel (drift 2026-10-06).
  const seriensMaxslag = (p: CatalogProduct): number => {
    const max = parseStrokeFromSpecs(p.key_specs ?? {});
    return isFamilyProduct(p) && maxRequiredStroke > 0 && max >= maxRequiredStroke ? max : 0;
  };
  const specsForLlm = (p: CatalogProduct): Record<string, unknown> => {
    let ks = labelForceAtPressure(p.key_specs ?? {}, p);
    if (familjeStorlek.has(p.sku)) {
      const { bore_mm: _max, force_n_at_6bar: _maxF, bore_range, ...rest } = ks;
      const b = familjeStorlek.get(p.sku) ?? 0;
      ks = b > 0
        ? { ...rest, bore_mm: `${b} mm`, force_n_at_6bar: `${kraftVid6Bar(b)} N`,
            bore_note: `series available in ${bore_range} mm; ${b} mm is the smallest size that meets the required force — order it in ${b} mm` }
        : { ...rest, bore_range_mm: bore_range, bore_note: "series — the bore is chosen at order; no load was given to size it" };
    }
    const maxslag = seriensMaxslag(p);
    if (maxslag > 0) {
      const { stroke_mm: _s, ...rest } = ks;
      ks = { ...rest, stroke_mm: `${maxRequiredStroke} mm`,
        stroke_note: `series — the stroke is chosen at order: order it in ${maxRequiredStroke} mm (the series goes up to ${maxslag} mm). Do not describe the series maximum as a pro or a con.` };
    }
    return ks;
  };
  const preselectedStr = topProducts.map((p, i) => {
    const maxslag = seriensMaxslag(p);
    const slag = maxslag > 0 ? `${maxRequiredStroke} mm (ordered; series up to ${maxslag} mm)` : strokeLabel(p.key_specs ?? {});
    return `${i+1}. SKU="${p.sku}" | ${p.name} [${p.brand}/${p.category}] stroke=${slag} specs:${JSON.stringify(specsForLlm(p))}`;
  }).join("\n");

  // SECURITY/SAFETY: found via adversarial testing 2026-08-16 — asked for a Zone 1
  // ATEX cylinder "cheapest possible, regardless of ATEX rating" and the model
  // fabricated "these meet ATEX Zone 1/2 requirements" for three completely
  // standard, uncertified ISO cylinders (verified against product_specs: no
  // certification/explosion-protection field exists on any catalog product).
  // Nothing in the prompt told it not to invent a compliance claim, so — asked
  // for a confident, specific engineering justification — it did. The BOM action
  // already has correct, server-injected ATEX warning text; this path had none.
  const atexWarning = (isAtex || isAtexDust) ? `
6. ATEX/Ex-zone request detected. These 3 products are STANDARD catalog items — NONE are ATEX/IECEx zone-certified (verify: no catalog product carries explosion-protection certification). You MUST NOT state or imply that any of them is ATEX-rated, explosion-proof, or zone-safe. "why" and "summary" MUST explicitly say these are standard, non-certified components shown for dimensioning/reference only, and that genuine ATEX/IECEx-certified equivalents (e.g. Parker P1X ATEX, SMC CDQMB-ATEX, Norgren Excelon ATEX-series) must be sourced and verified against the stated zone before purchase — recommend contacting us for a certified solution rather than ordering these directly.` : "";

  // SECURITY/CORRECTNESS: adversarial-tested 2026-08-17 — even a completely
  // ordinary, non-adversarial request ("cylinder for a stop function on a
  // conveyor") produced "why" text claiming a heat-treated steel body and
  // built-in pressure relief valves, neither of which exist anywhere in that
  // product's specs. Root cause: rule 2 below used to say "be specific,
  // mention numbers" about "material" and "safety" without ever telling the
  // model those topics are only sometimes present in the actual data — so
  // when they weren't, it invented plausible-sounding ones instead of just
  // not mentioning them. Confirmed across 4 independent test calls (SIL,
  // oxygen-clean, pharma/GMP, and one plain query) before concluding this
  // was systemic rather than a one-off sampling fluke.
  const codeNote = orderCodeInstruction(codeReading, locale, kodfakta);
  const optSystem = `You are a senior automation engineer. Write product descriptions for 3 pre-selected products. All text in ${lang}.${sprakregler(locale)}

MANDATORY RULES:
1. Use EXACTLY these SKUs: ${topProducts.map(p => p.sku).join(", ")} — do NOT change them. Call each product the actuator type its name and category say: a pneumatic cylinder is never "hydraulic" (a pallet stop summary called three pneumatic ISO cylinders hydraulic, 2026-11-17)
2. "why" = engineering justification grounded ONLY in the specs actually given for that product below (its specs:{...} JSON — bore, stroke, force, pressure, temperature, etc). Cite real numbers from there. Do NOT invent material, weight, coatings, heat treatment, integrated safety features (e.g. "built-in pressure relief"), or certifications that aren't listed — if a product's data doesn't cover something, leave it out rather than guessing. A short, fully-grounded "why" is correct; a longer one padded with invented details is not. ISO 15552, ISO 6432, ISO 21287 and VDMA 24562 are dimension and mounting standards only: never cite them, or any other standard the specs do not name, as the basis for hygiene, food approval, IP rating, corrosion resistance, ATEX or certification.
3. pros/cons: same rule — only claims backed by the listed specs. 2-3 pros, 0-2 cons. A con must be a real drawback for THIS application: a stroke longer than required, a force margin below 1.2×, or a requirement the data does not cover. Never list a value that meets the requirement as a con ("only max 10 bar" when 6 bar is used, "only 300 mm stroke" when 300 mm is required). With no real drawback, return "cons": [].
4. NEVER recalculate force, pressure or load. force_n_at_6bar is ALREADY the force at 6 bar — do not scale it by any pressure ratio. Use "Erforderlig kraft" from Requirements verbatim as the requirement; do not derive your own from the mass. Quote both numbers exactly as given, or omit them. An invented calculation is the worst possible error here: an engineer who checks it stops trusting everything else on the page. The force is at 6 bar, never "at max pressure": max_pressure is only the pressure rating (a "why" said "Ø50 gives the force at max 10 bar", 2026-11-19).
5. End-position sensing is done with a magnetic piston and separate sensors, and the sensors are listed in the parts list. A product whose specs mention a magnetic piston, a sensor or position sensing meets that requirement: never list it as a con. Do not call sensing "built-in" or "integrated" unless the specs say so.${atexWarning}${codeNote ? "\n\n" + codeNote : ""}
Do NOT output a badge field — badges are assigned server-side and must not be set by you.

JSON: { "summary": "1-2 sentences: the mechanism and how it meets the requirements. No safety claims: safety requirements are shown to the customer separately.", "options": [ { "sku": "EXACT_SKU", "why": "...", "pros": [...], "cons": [...] } ] }`;

  const optUserUtanDok = `Application: ${description}\nRequirements: ${reqSummary || "standard"}\n${svarForPrompt(answers)}\n\nPre-selected products (write descriptions for these ONLY):\n${preselectedStr}`;
  // Hela begäran måste rymmas under minutstaket; dokumenten kortas, aldrig
  // kravet, produkterna eller säkerhetsreglerna (tokenbudget.ts).
  const optDok = dokumentInomBudget(pdfCtx, optSystem + optUserUtanDok, OPT_MAX_TOKENS, TPM_TAK);
  const optUser = `${optUserUtanDok}${optDok ? `\n\nDocs:\n${optDok}` : ""}`;
  const optUtanDok = optDok
    ? [{ role: "system", content: optSystem }, { role: "user", content: optUserUtanDok }]
    : undefined;

  let rawOptions: string | null = null;
  let optRateLimited = false;
  // 1200→2200: gpt-oss-120b is a reasoning model — its hidden reasoning tokens
  // count against max_tokens before any visible output, and on a tight budget
  // it was intermittently closing the JSON options array early (confirmed live
  // 2026-08-17: 2 of 3 real products came back with blank why/pros in the same
  // response). 2200 gives headroom for reasoning + all 3 full entries.
  try { rawOptions = await callGroq([{ role: "system", content: optSystem }, { role: "user", content: optUser }], OPT_MAX_TOKENS, true, 0.3, LLM_MODEL, optUtanDok); }
  catch (e) {
    if ((e as Error).message === "RATE_LIMITED") optRateLimited = true;
    else console.error("options: callGroq threw, falling back to grounded server defaults:", e);
  }

  // Merge: server data (authoritative) + LLM text
  let finalOptions = [...serverOptions] as Array<Record<string, unknown>>;
  let llmSummary = "";
  if (rawOptions) {
    try {
      const llm = JSON.parse(rawOptions);
      // Sammanfattningen är modellskriven prosa precis som motiveringarna.
      // Interna svarsnycklar och svenska böjningsfel rättas i all modellprosa.
      const svarsId = Object.keys(answers);
      // Måttstandarder som "bevis" för hygien eller IP-klass stryks (prosavakt.ts).
      const putsa = (t: string) => { const s = utanStandardpastaenden(utanSvarsId(t, svarsId, locale)); const u = ipOstallt ? utanOstalltIpKrav(s) : s; return locale === "sv" ? svenskFix(u) : u; };
      llmSummary = typeof llm.summary === "string" ? putsa(utanSakerhetspastaenden(llm.summary)) : "";
      const llmBySkuMap = new Map<string, Record<string, unknown>>();
      for (const o of (llm.options ?? [])) if (o?.sku) llmBySkuMap.set(o.sku as string, o);
      finalOptions = finalOptions.map(opt => {
        const llmOpt = llmBySkuMap.get(opt.sku as string);
        if (!llmOpt) {
          console.error("options: LLM omitted SKU from response, using grounded fallback:", opt.sku);
          return opt;
        }
        // Badge is server-authoritative — the LLM only writes prose (why/pros/cons).
        // It used to be allowed to override the badge and always re-stamped the top
        // pick 'Bästa valet', even when the server had flagged it as the closest
        // OVERSIZED match — contradicting the honest "no exact-size match" summary.
        // Structured semantics (badge) stay on the server; the model never sets them.
        return {
          ...opt,
          // Modellen skriver prosan men får aldrig påstå säkerhet (manualen 5.5).
          why:   (typeof llmOpt.why === "string" && llmOpt.why)     ? (putsa(utanSakerhetspastaenden(llmOpt.why)) || opt.why) : opt.why,
          pros:  (Array.isArray(llmOpt.pros) && llmOpt.pros.length) ? (llmOpt.pros as unknown[]).map(x => putsa(utanSakerhetspastaenden(String(x)))).filter(Boolean) : opt.pros,
          cons:  (Array.isArray(llmOpt.cons) && llmOpt.cons.length) ? (llmOpt.cons as unknown[]).map(x => putsa(utanSakerhetspastaenden(String(x)))).filter(Boolean) : opt.cons,
        };
      });
    } catch (e) { console.error("options: failed to parse LLM JSON, using grounded server defaults:", e); }
  }

  // ── Server-side post-validation (stroke, washdown, precision, temp) ──
  finalOptions = finalOptions.map(opt => {
    const sku = opt.sku as string;
    if (sku === "CUSTOM-SOLUTION") return opt;
    const cat = productMap.get(sku);
    if (!cat) return opt;
    // Pneumatik har två ändlägen. Se prosavakt.ts.
    opt.pros = rensaPositionsPros((opt.pros as string[] | undefined) ?? [], isPneumaticActuatorProduct(cat));
    // Nackdelar som produktens egna specar motsäger. Se prosavakt.ts.
    opt.cons = rensaMotsagelser((opt.cons as string[] | undefined) ?? [], produktdataText(cat.name, cat.key_specs ?? {}));
    const actualMax = parseStrokeFromSpecs(cat.key_specs ?? {});
    opt.stroke_mm = actualMax > 0 ? actualMax : null;
    // Family / configurable product: never present it as a silent exact match.
    // Tiering already keeps it below concrete matches; here we label it clearly so
    // the user knows the exact stroke is chosen at order (not a fixed stock SKU).
    // Bara det som har ett slag: en ventilö utan slag fick "Konfigurera slag
    // vid order" och en not om slaglängd (provkörning mot drift 2026-11-18).
    const harSlag = ["cylinder", "electric-actuator", "linear-module"].includes(String(cat.category));
    const isConfigurable = harSlag && (isFamilyProduct(cat) || actualMax === 0);
    const tooShort = maxRequiredStroke > 0 && actualMax > 0 && actualMax < maxRequiredStroke;
    const closestCatalogBadge = pick(locale, { sv: "Närmaste katalogalternativ", en: "Closest catalog option", de: "Nächstgelegene Katalogoption", es: "Opción de catálogo más cercana" });
    if (isConfigurable && !tooShort) {
      // Fabrikatet kunden nämnde behåller sitt märke; noten nedan säger ändå
      // att slaget väljs vid order (kontrollkörningen efter #444).
      if (sku !== fabrikatsInsatt && sku !== kodserie?.sku) {
        opt.badge = pick(locale, { sv: "Konfigurera slag vid order", en: "Configure stroke at order", de: "Hub bei Bestellung konfigurieren", es: "Configurar carrera al pedido" });
      }
      const famB = familjeStorlek.get(sku) ?? 0;
      const storlek = famB > 0 ? pick(locale, {
        sv: ` Beställs i Ø${famB} — minsta storlek i serien som ger den kraft som krävs.`,
        en: ` Order it in Ø${famB} — the smallest size in the series that gives the required force.`,
        de: ` In Ø${famB} bestellen — die kleinste Größe der Serie, die die erforderliche Kraft liefert.`,
        es: ` Pídalo en Ø${famB} — el tamaño más pequeño de la serie que da la fuerza necesaria.`,
      }) : "";
      const note = pick(locale, {
        sv: `🔧 Produktfamilj/serie — exakt slaglängd${maxRequiredStroke > 0 ? ` (${maxRequiredStroke} mm)` : ""} väljs vid beställning${actualMax > 0 ? `; serien täcker upp till ${actualMax} mm` : ""}.`,
        en: `🔧 Product family/series — exact stroke${maxRequiredStroke > 0 ? ` (${maxRequiredStroke} mm)` : ""} is selected at order${actualMax > 0 ? `; the series covers up to ${actualMax} mm` : ""}.`,
        de: `🔧 Produktfamilie/-serie — die genaue Hublänge${maxRequiredStroke > 0 ? ` (${maxRequiredStroke} mm)` : ""} wird bei der Bestellung ausgewählt${actualMax > 0 ? `; die Serie deckt bis zu ${actualMax} mm ab` : ""}.`,
        es: `🔧 Familia/serie de productos — la carrera exacta${maxRequiredStroke > 0 ? ` (${maxRequiredStroke} mm)` : ""} se selecciona al realizar el pedido${actualMax > 0 ? `; la serie cubre hasta ${actualMax} mm` : ""}.`,
      });
      opt.why = `${note}${storlek} ${opt.why ?? ""}`.trim();
      // The LLM writes cons from the raw stroke_mm spec (the family's max, e.g.
      // 3200/4000mm) BEFORE this block runs, with no notion of "configurable at
      // order" -- so a family product got both "exact 300mm at order" (above,
      // correct) AND an LLM-authored "stroke exceeds 300mm requirement" con
      // (contradicting the note right next to it) in the same response. Strip
      // any con shaped like that stroke-mismatch complaint now that the note
      // already explains it isn't one.
      const STROKE_MISMATCH_CON = /(slagl[äa]ngd|stroke|\bhub\b|carrera).{0,25}(över|overskrider|exceed|over\b|longer|über|excede|super(?:a|ior))/i;
      opt.cons = ((opt.cons as string[] | undefined) ?? []).filter(c => !STROKE_MISMATCH_CON.test(c));
      // Serien beställs i det slag som krävs. Kortet visade spannets max ("3.0×,
      // klarar 300 mm") och modellen skrev om maxslaget som fördel och nackdel.
      const rensat = rensaSerieslag((opt.pros as string[] | undefined) ?? [], opt.cons as string[], actualMax);
      opt.pros = rensat.pros;
      opt.cons = rensat.cons;
      if (maxRequiredStroke > 0) opt.stroke_mm = maxRequiredStroke;
    }
    if (maxRequiredStroke > 0 && actualMax > 0 && actualMax < maxRequiredStroke) {
      opt.badge = closestCatalogBadge;
      opt.why = `${opt.why} ` + pick(locale, {
        sv: `⚠️ Max slaglängd ${actualMax} mm — krav ${maxRequiredStroke} mm.`,
        en: `⚠️ Max stroke ${actualMax} mm — requirement ${maxRequiredStroke} mm.`,
        de: `⚠️ Max. Hub ${actualMax} mm — Anforderung ${maxRequiredStroke} mm.`,
        es: `⚠️ Carrera máx. ${actualMax} mm — requisito ${maxRequiredStroke} mm.`,
      });
    }
    // ÖVERSKJUTANDE SLAGLÄNGD ÄR EN AVVIKELSE, INTE EN FÖRDEL.
    //
    // Blocket ovanför fångar för KORT slag. För långt fanns inte, och modellen
    // skrev därför "Längre slaglängd än krav (200 mm)" som en PRO med grön bock
    // -- i en applikation där kravet var 150 mm. Extra slag kräver mekaniskt
    // ändstopp, mer monteringsutrymme, mer luft per cykel och ger längre
    // cykeltid, plus kollisionsrisk om rörelsen inte begränsas.
    //
    // Gäller inte konfigurerbara familjer: där VÄLJS slaglängden vid order, och
    // blocket ovanför förklarar redan det.
    if (!isConfigurable && maxRequiredStroke > 0 && actualMax > maxRequiredStroke * 1.02) {
      opt.pros = ((opt.pros as string[] | undefined) ?? []).filter(pro => !LANGRE_SLAG_PRO.test(pro));
      const avvikelse = pick(locale, {
        sv: `Avviker från önskad slaglängd: ${actualMax} mm mot ${maxRequiredStroke} mm. Rörelsen måste begränsas mekaniskt eller med justerbart ändstopp.`,
        en: `Deviates from the requested stroke: ${actualMax} mm against ${maxRequiredStroke} mm. The motion must be limited mechanically or with an adjustable end stop.`,
        de: `Weicht vom gewünschten Hub ab: ${actualMax} mm statt ${maxRequiredStroke} mm. Die Bewegung muss mechanisch oder mit einstellbarem Endanschlag begrenzt werden.`,
        es: `Se desvía de la carrera solicitada: ${actualMax} mm frente a ${maxRequiredStroke} mm. El movimiento debe limitarse mecánicamente o con un tope final ajustable.`,
      });
      const cons = ((opt.cons as string[] | undefined) ?? []);
      if (!cons.some(c => /slagl[äa]ngd|stroke|\bhub\b|carrera/i.test(c))) cons.unshift(avvikelse);
      opt.cons = cons;
    }

    if (isWashdown && !isWashdownProduct(cat)) {
      opt.badge = closestCatalogBadge;
      opt.why = `${opt.why} ` + pick(locale, {
        sv: `⚠️ Standardprodukt — verifiera korrosionsskydd för washdown-miljö.`,
        en: `⚠️ Standard product — verify corrosion protection for washdown environment.`,
        de: `⚠️ Standardprodukt — Korrosionsschutz für Washdown-Umgebung prüfen.`,
        es: `⚠️ Producto estándar — verifique la protección contra corrosión para entorno washdown.`,
      });
    }
    if (isElectricActuator(cat) && typeof opt.why === "string") {
      opt.why = (opt.why as string).replace(/\s*(?:\(|,\s*)?(?:vid|at|bei|a)\s+6\s*bar\)?/gi, "");
    }
    if (isHighPrecision && !isAllowedForHighPrecision(cat, precisionMm)) {
      const ft = isPneumaticActuatorProduct(cat)
        ? pick(locale, { sv: "pneumatisk cylinder", en: "pneumatic cylinder", de: "Pneumatikzylinder", es: "cilindro neumático" })
        : pick(locale, { sv: "kuggremsdrift", en: "belt drive", de: "Zahnriemenantrieb", es: "accionamiento por correa" });
      const crit = pick(locale, {
        sv: `⛔ KRITISKT FEL: ${ft} kan INTE uppnå ±${precisionMm} mm. Krävs: kulskruvsaxel.`,
        en: `⛔ CRITICAL FAILURE: ${ft} CANNOT achieve ±${precisionMm} mm. Required: ball-screw axis.`,
        de: `⛔ KRITISCHER FEHLER: ${ft} kann ±${precisionMm} mm NICHT erreichen. Erforderlich: Kugelumlaufspindelachse.`,
        es: `⛔ FALLO CRÍTICO: ${ft} NO puede alcanzar ±${precisionMm} mm. Requerido: eje de husillo de bolas.`,
      });
      opt.badge = closestCatalogBadge;
      opt.why = crit + " " + opt.why;
      opt.cons = [...((opt.cons as string[]) ?? []), crit];
    }
    if (isHighSpeed && isBallScrewProduct(cat)) {
      const warn = pick(locale, {
        sv: `⚠️ Kulskruvsaxel vid ${(speedMs*1000).toFixed(0)} mm/s — risk för vibration och slitage. Överväg kuggremsdrift (EGSC/ELGC-TB).`,
        en: `⚠️ Ball-screw at ${(speedMs*1000).toFixed(0)} mm/s — vibration and wear risk. Consider belt drive (EGSC/ELGC-TB).`,
        de: `⚠️ Kugelumlaufspindelachse bei ${(speedMs*1000).toFixed(0)} mm/s — Vibrations- und Verschleißrisiko. Zahnriemenantrieb erwägen (EGSC/ELGC-TB).`,
        es: `⚠️ Eje de husillo de bolas a ${(speedMs*1000).toFixed(0)} mm/s — riesgo de vibración y desgaste. Considere un accionamiento por correa (EGSC/ELGC-TB).`,
      });
      opt.cons = [...((opt.cons as string[]) ?? []), warn];
    }
    if (isBatteryDryroom) {
      const warn = pick(locale, {
        sv: `⚠️ Dryroom: Verifiera Cu/Zn/Ni-frihet i alla rörliga delar. Begär materialcertifikat.`,
        en: `⚠️ Dryroom: Verify Cu/Zn/Ni-free in all moving parts. Request material certificate.`,
        de: `⚠️ Trockenraum: Cu/Zn/Ni-Freiheit in allen beweglichen Teilen prüfen. Materialzertifikat anfordern.`,
        es: `⚠️ Sala seca: verifique la ausencia de Cu/Zn/Ni en todas las piezas móviles. Solicite el certificado de materiales.`,
      });
      opt.cons = [...((opt.cons as string[]) ?? []), warn];
    }
    // ATEX-capable products (isAtexCapableProduct filtered atexFiltered down to
    // these already) still ship as a STANDARD SKU by default -- the ATEX
    // variant is an order option (e.g. Parker ETH032/050 "ATEX available"),
    // not the base part number. Deterministic, not left to the LLM: ordering
    // the bare SKU as listed is not itself ATEX-certified.
    if ((isAtex || isAtexDust) && isAtexCapableProduct(cat)) {
      const warn = pick(locale, {
        sv: `⛔ Standard-SKU — beställ uttryckligen ATEX-varianten (ej samma som baskoden) och begär ATEX/IECEx-intyg för er zon före köp.`,
        en: `⛔ Standard SKU — explicitly order the ATEX variant (not the same as the base part number) and request the ATEX/IECEx certificate for your zone before purchase.`,
        de: `⛔ Standard-SKU — ausdrücklich die ATEX-Variante bestellen (nicht identisch mit der Basisartikelnummer) und vor dem Kauf das ATEX/IECEx-Zertifikat für Ihre Zone anfordern.`,
        es: `⛔ SKU estándar — pida explícitamente la variante ATEX (no es la misma que el número de pieza base) y solicite el certificado ATEX/IECEx para su zona antes de comprar.`,
      });
      opt.cons = [...((opt.cons as string[]) ?? []), warn];
    }
    // ATEX-förbehållet skrivs av servern. Regeln i prompten räckte inte: för
    // en serie i ATEX zon 1 sade motiveringen bara borrning, slag och kraft
    // (provkörning mot drift 2026-11-17).
    if ((isAtex || isAtexDust) && !isAtexCapableProduct(cat)) {
      opt.why = `${opt.why ?? ""} ` + pick(locale, {
        sv: "⚠️ Standardutförande, inte ATEX-certifierat i vår katalog. Ett ATEX-godkänt utförande för zonen måste väljas och verifieras före köp – kontakta oss.",
        en: "⚠️ Standard version, not ATEX-certified in our catalogue. An ATEX-approved version for the zone must be chosen and verified before purchase – contact us.",
        de: "⚠️ Standardausführung, in unserem Katalog nicht ATEX-zertifiziert. Eine ATEX-zugelassene Ausführung für die Zone muss vor dem Kauf gewählt und geprüft werden – kontaktieren Sie uns.",
        es: "⚠️ Versión estándar, sin certificación ATEX en nuestro catálogo. Antes de comprar debe elegirse y verificarse una versión con aprobación ATEX para la zona; contáctenos.",
      });
    }
    if (requiredTemp > 0) {
      const tMax = parseProductTempMax(cat.key_specs ?? {});
      if (tMax > 0 && tMax < requiredTemp) {
        opt.badge = closestCatalogBadge;
        opt.why = pick(locale, {
          sv: `⛔ Temp ${tMax}°C < krav ${requiredTemp}°C. `,
          en: `⛔ Temp ${tMax}°C < requirement ${requiredTemp}°C. `,
          de: `⛔ Temp. ${tMax} °C < Anforderung ${requiredTemp} °C. `,
          es: `⛔ Temp. ${tMax} °C < requisito ${requiredTemp} °C. `,
        }) + opt.why;
      }
    }
    return opt;
  });

  // Kravstatus per alternativ (manualen 4.3): vilka krav som uppfylls, inte
  // uppfylls, eller inte går att bedöma -- deterministiskt, ur samma tal som
  // dimensioneringsstaplarna. Modellens prosa avgör ingenting här.
  const sv = locale === "sv";
  const tryckKrav = kravbild.krav.find(k => k.objektId === "matning" && k.egenskap === "tryck" && k.bekraftelse !== "avvisat")?.varde ?? 0;
  const aktuatorHastighet = kravbild.krav.find(k => k.objektId === "aktuator" && k.egenskap === "hastighet" && k.bekraftelse !== "avvisat");
  const miljoKrav = kravbild.krav.find(k => k.objektId === "maskin" && k.egenskap === "miljo" && k.bekraftelse !== "avvisat");
  const preliminarKraft = hazards.kraftkrav?.preliminar === true;
  finalOptions = finalOptions.map(opt => {
    const cat = productMap.get(opt.sku as string);
    if (!cat) return opt;
    const status: Array<{ krav: string; utfall: string; text: string }> = [];
    const kraft = opt.force_n as number | null;
    if (requiredForceN > 0) {
      const kravText = sv ? `kraft ${requiredForceN} N${preliminarKraft ? " (preliminär uppskattning)" : ""}` : `force ${requiredForceN} N${preliminarKraft ? " (preliminary estimate)" : ""}`;
      status.push(kraft
        ? { krav: kravText, utfall: kraft >= requiredForceN ? "uppfyllt" : "ej_uppfyllt", text: sv ? `alternativet ger ${kraft} N` : `the option gives ${kraft} N` }
        : { krav: kravText, utfall: "kan_inte_bedomas", text: sv ? "kraften är inte känd för alternativet" : "the option's force is unknown" });
    }
    if (maxRequiredStroke > 0) {
      const slag = opt.stroke_mm as number | null;
      const konfigurerbar = isFamilyProduct(cat) || !slag;
      const kravText = sv ? `slag/rörelse ${maxRequiredStroke} mm` : `stroke/travel ${maxRequiredStroke} mm`;
      status.push(konfigurerbar
        ? { krav: kravText, utfall: "konfigureras", text: sv ? "slaget väljs vid beställning" : "the stroke is chosen at order" }
        : slag! < maxRequiredStroke
        ? { krav: kravText, utfall: "ej_uppfyllt", text: sv ? `alternativet har ${slag} mm` : `the option has ${slag} mm` }
        : slag! > maxRequiredStroke
        ? { krav: kravText, utfall: "avvikelse", text: sv ? `alternativet har ${slag} mm; rörelsen måste begränsas eller bekräftas` : `the option has ${slag} mm; the travel must be limited or confirmed` }
        : { krav: kravText, utfall: "uppfyllt", text: sv ? `alternativet har ${slag} mm` : `the option has ${slag} mm` });
    }
    if (tryckKrav > 0 && !isElectricActuator(cat)) {
      const t = provaTryck(tryckKrav, cat.key_specs, sv);
      status.push({ krav: t.krav, utfall: t.utfall === "underlag_saknas" ? "kan_inte_bedomas" : t.utfall, text: t.text });
    }
    // Ventilöns fältbuss och platser (komponentkrav.ts).
    if (cat.category === "valve-terminal") {
      if (ventilBuss) status.push(provaFaltbuss(ventilBuss, cat, sv));
      if (ventilBehov > 0) status.push(provaVentilplatser(ventilBehov, cat, sv));
    }
    // Precisionskravet per alternativ (provkörning mot drift 2026-11-17:
    // ±0,1 mm syntes i frågorna men prövades aldrig mot alternativen).
    if (precisionMm > 0) {
      const rep = repeterbarhetMm(cat);
      const fmt = (n: number) => sv ? String(n).replace(".", ",") : String(n);
      const kravText = sv ? `precision ±${fmt(precisionMm)} mm` : `precision ±${fmt(precisionMm)} mm`;
      status.push(rep > 0
        ? { krav: kravText, utfall: rep <= precisionMm ? "uppfyllt" : "ej_uppfyllt", text: sv ? `repeterbarhet ±${fmt(rep)} mm enligt katalogen` : `repeatability ±${fmt(rep)} mm according to the catalogue` }
        : isPneumaticActuatorProduct(cat)
        ? { krav: kravText, utfall: "kan_inte_bedomas", text: sv ? "en pneumatisk cylinder stannar exakt bara i sina ändlägen" : "a pneumatic cylinder only stops precisely at its end positions" }
        : { krav: kravText, utfall: "kan_inte_bedomas", text: sv ? "katalogen anger ingen repeterbarhet för alternativet" : "the catalogue gives no repeatability for the option" });
    }
    if (requiredTemp > 0) {
      const t = provaTemperatur(requiredTemp, cat.key_specs, sv);
      status.push({ krav: t.krav, utfall: t.utfall === "underlag_saknas" ? "kan_inte_bedomas" : t.utfall, text: t.text });
    }
    if (!aktuatorHastighet && kravbild.tillampning === "sortering_utskjutning") {
      status.push({ krav: sv ? "utskjutarens hastighet" : "pusher speed", utfall: "kan_inte_bedomas", text: sv ? "inte angiven -- bandets hastighet är inte utskjutarens" : "not stated -- the conveyor speed is not the pusher's" });
    }
    if (miljoKrav) {
      status.push({ krav: sv ? `miljö (${miljoKrav.text})` : `environment (${miljoKrav.text})`, utfall: "kan_inte_bedomas", text: sv ? "automatisk kontroll stöds inte" : "no automatic check" });
    }
    if (kravStandard) {
      const f = foljerStandard(cat, kravStandard, scoringCtx.enhetBegard === true);
      const egen = String(cat.key_specs?.standard ?? "").trim();
      status.push({
        krav: sv ? `standard ${kravStandard}` : `standard ${kravStandard}`,
        utfall: f === true ? "uppfyllt" : f === false ? "ej_uppfyllt" : "kan_inte_bedomas",
        text: f === true
          ? (sv ? `alternativet är ${egen}` : `the option is ${egen}`)
          : f === false
          ? (egen && !/guid|styrd|rodless|kolvstångslös|slide|släde/i.test(`${cat.name} ${cat.key_specs?.cylinder_type ?? ""}`)
            ? (sv ? `alternativet är ${egen}` : `the option is ${egen}`)
            : (sv ? `alternativet är en ${String(cat.key_specs?.cylinder_type ?? "styrd eller kolvstångslös enhet").toLowerCase()} med egen infästning, inte en ${kravStandard}-cylinder` : `the option is a ${String(cat.key_specs?.cylinder_type ?? "guided or rodless unit").toLowerCase()} with its own mounting, not an ${kravStandard} cylinder`))
          : (sv ? "standarden anges inte för alternativet" : "the option's standard is not stated"),
      });
      // Ett märke är ett påstående: "Bästa valet" på en artikel som inte
      // följer standarden kunden bad om vore fel.
      if (f === false && /^(Bästa valet|Best choice|Beste Wahl|Mejor opción)$/.test(String(opt.badge ?? ""))) {
        opt = { ...opt, badge: pick(locale, { sv: `Närmaste – inte ${kravStandard}`, en: `Closest – not ${kravStandard}`, de: `Nächstgelegen – nicht ${kravStandard}`, es: `Más cercano – no ${kravStandard}` }) };
      }
    }
    // Lasten får inte falla: bromsen ingår inte i artikeln och står på varje
    // kort, inte bara i rutan överst (bromstillagg.ts).
    if (isVerticalLoad && hazards.isRodLock) {
      const rad = bromsrad({
        kategori: String(cat.category ?? ""),
        namn: cat.name,
        cylindertyp: String(cat.key_specs?.cylinder_type ?? ""),
        elektrisk: isElectricActuator(cat),
        borrningMm: Number(opt.bore_mm) || 0,
      }, locale);
      if (rad) status.push(rad);
    }
    return { ...opt, kravstatus: status };
  });

  // Always append CUSTOM-SOLUTION. hazards.isFoodGrade already computes the
  // exact same isPharmaGmp-OR-food-regex composition this literal used to
  // build by hand.
  //
  // Orsaken skiljs ut (manualen 4.3): att katalogen saknar en matchning, att
  // underlaget inte räcker för att välja, och att kraven motsäger varandra är
  // tre olika besked och får inte se likadana ut.
  const saknarGrund = loadKg <= 0 && requiredForceN <= 0 && hazards.torqueNm <= 0;
  const orsak = hazards.conflicts.length > 0 ? "kravkonflikt" : saknarGrund ? "otillrackligt_underlag" : !catalogCanHandle ? "ingen_katalogmatchning" : "alternativ";
  finalOptions.push({ ...buildCustomSolutionOption(maxRequiredStroke, locale, maxCatalogStroke, catalogCanHandle, hazards), orsak });
  // Bryter varje katalogalternativ mot ett krav kommer kundlösningen först,
  // och inget av dem kallas "Bästa valet" (nattestet 2026-11-19: ugnslucka i
  // 150 °C, där alla tre cylindrarna var gjorda för 80 °C).
  const bryterKrav = (o: Record<string, unknown>) =>
    ((o.kravstatus as Array<{ utfall?: string }> | undefined) ?? []).some((k) => k.utfall === "ej_uppfyllt");
  const katalogAlt = finalOptions.filter((o) => o.sku !== "CUSTOM-SOLUTION");
  const kundAlt = finalOptions.find((o) => o.sku === "CUSTOM-SOLUTION");
  if (kundAlt && katalogAlt.length > 0 && katalogAlt.every(bryterKrav)) {
    finalOptions = [kundAlt, ...katalogAlt.map((o) => /^(Bästa valet|Best choice|Beste Wahl|Mejor opción)$/.test(String(o.badge ?? ""))
      ? { ...o, badge: pick(locale, { sv: "Närmaste – klarar inte alla krav", en: "Closest – does not meet every requirement", de: "Nächstgelegen – erfüllt nicht alle Anforderungen", es: "Más cercano – no cumple todos los requisitos" }) }
      : o)];
  }

  // When no real catalog product matched (only CUSTOM-SOLUTION remains), the LLM
  // summary tends to hallucinate that our products meet the requirement (e.g.
  // claiming we lift 5000 kg). Override it with an honest message in that case.
  const customOnly = topProducts.length === 0;
  // Multi-axis (e.g. XYZ pick & place) needs one axis PER direction — the options
  // are not a single pick. Say so in the summary and point to the machine builder,
  // instead of implying one actuator covers the whole motion.
  const axesNote = perAxisStrokes.length >= 2
    ? ` (${perAxisStrokes.map((a) => `${a.axis.toUpperCase()} ${a.stroke} mm`).join(", ")})`
    : "";
  const summary = customOnly
    ? pick(locale, {
        sv: "Den här kombinationen av krav ligger utanför vårt standardsortiment — ingen katalogprodukt klarar den säkert. Vi föreslår en kundspecifik lösning; kontakta oss så tar vi fram ett förslag.",
        en: "This combination of requirements is outside our standard range — no catalog product meets it safely. We propose a custom-engineered solution; contact us and we'll work one out.",
        de: "Diese Kombination von Anforderungen liegt außerhalb unseres Standardsortiments — kein Katalogprodukt erfüllt sie sicher. Wir schlagen eine kundenspezifische Lösung vor; kontaktieren Sie uns, und wir erarbeiten einen Vorschlag.",
        es: "Esta combinación de requisitos queda fuera de nuestra gama estándar — ningún producto de catálogo la cumple de forma segura. Proponemos una solución diseñada a medida; contáctenos y elaboraremos una propuesta.",
      })
    : isSystemScope
    ? pick(locale, {
        sv: `Det här är ett flerstegssystem på linjenivå (detektera → stoppa/centrera → väga → identifiera → sortera till flera banor), inte en enskild komponent. Vårt sortiment täcker rörelse- och hanteringsdelen — pneumatiska aktuatorer för stopp, centrering och sortering samt sensorik — och förslagen nedan är byggblock för just den delen. Vägning (lastceller), identifiering (vision/streckkodsläsare), robot och PLC-styrning ligger utanför vårt komponentsortiment och kräver systemintegration. För kapacitet (t.ex. 30 st/min utan köbildning), buffring, cykeltid och komplett linjedesign tar våra ingenjörer helheten — kontakta oss för projektering.`,
        en: `This is a line-level multi-stage system (detect → stop/center → weigh → identify → sort to several lanes), not a single component. Our range covers the motion and handling part — pneumatic actuators for stopping, centering and sorting plus sensing — and the options below are building blocks for that part only. Weighing (load cells), identification (vision/barcode readers), robotics and PLC control are outside our component range and need system integration. For throughput (e.g. 30 units/min without queueing), buffering, cycle time and full line design our engineers take the whole — contact us for project engineering.`,
        de: `Dies ist ein mehrstufiges System auf Linienebene (Erkennen → Stoppen/Zentrieren → Wiegen → Identifizieren → Sortieren auf mehrere Bahnen), keine Einzelkomponente. Unser Sortiment deckt den Bewegungs- und Handhabungsteil ab — pneumatische Aktuatoren für Stopp, Zentrierung und Sortierung sowie Sensorik — und die unten stehenden Optionen sind Bausteine nur für diesen Teil. Wiegen (Wägezellen), Identifikation (Vision/Barcode-Leser), Robotik und SPS-Steuerung liegen außerhalb unseres Komponentensortiments und erfordern Systemintegration. Für Durchsatz (z. B. 30 Einheiten/min ohne Rückstau), Pufferung, Zykluszeit und komplettes Liniendesign übernehmen unsere Ingenieure das Gesamtbild — kontaktieren Sie uns für die Projektierung.`,
        es: `Se trata de un sistema multietapa a nivel de línea (detectar → parar/centrar → pesar → identificar → clasificar en varios carriles), no de un componente único. Nuestra gama cubre la parte de movimiento y manipulación — actuadores neumáticos para parada, centrado y clasificación, además de sensórica — y las opciones siguientes son componentes solo para esa parte. El pesaje (células de carga), la identificación (visión/lectores de código de barras), la robótica y el control por PLC quedan fuera de nuestra gama de componentes y requieren integración de sistemas. Para el rendimiento (p. ej. 30 unidades/min sin colas), el almacenamiento intermedio, el tiempo de ciclo y el diseño completo de la línea, nuestros ingenieros se encargan del conjunto — contáctenos para la ingeniería del proyecto.`,
      })
    : isMultiAxis
    ? pick(locale, {
        sv: `Det här är ett fleraxligt system${axesNote} — det behöver en separat axel per riktning, inte en enda aktuator. Se förslagen nedan som en axel i taget och kombinera dem i maskinbyggaren, där varje rörelse dimensioneras för sig.`,
        en: `This is a multi-axis system${axesNote} — it needs a separate axis per direction, not a single actuator. Treat the suggestions below as one axis at a time and combine them in the machine builder, where each motion is sized individually.`,
        de: `Dies ist ein Mehrachsensystem${axesNote} — es benötigt eine separate Achse pro Richtung, nicht einen einzigen Aktuator. Betrachten Sie die untenstehenden Vorschläge jeweils als eine Achse und kombinieren Sie sie im Maschinenbaukasten, wo jede Bewegung einzeln dimensioniert wird.`,
        es: `Se trata de un sistema multieje${axesNote} — necesita un eje independiente por dirección, no un único actuador. Trate las sugerencias siguientes como un eje a la vez y combínelas en el constructor de máquinas, donde cada movimiento se dimensiona individualmente.`,
      })
    : boreInexact
    ? pick(locale, {
        sv: `Vi har ingen lagervara i exakt rätt storlek för det här — ${topProducts[0].name} är närmaste (något överdimensionerad) och klarar kraven tekniskt. Se den som en rekommendation; för exakt mått väljer du en konfigurerbar variant (beställs i rätt borrning och slag) eller en kundspecifik lösning.`,
        en: `We don't stock an exact-size match for this — ${topProducts[0].name} is the closest (slightly oversized) and meets the requirements technically. Treat it as a recommendation; for an exact fit choose a configurable variant (ordered to the right bore and stroke) or a custom solution.`,
        de: `Wir führen keine exakt passende Größe hierfür — ${topProducts[0].name} ist die nächstgelegene (leicht überdimensioniert) und erfüllt die Anforderungen technisch. Betrachten Sie sie als Empfehlung; für eine exakte Passform wählen Sie eine konfigurierbare Variante (bestellt in der richtigen Bohrung und dem richtigen Hub) oder eine kundenspezifische Lösung.`,
        es: `No tenemos en stock una coincidencia de tamaño exacto para esto — ${topProducts[0].name} es la más cercana (ligeramente sobredimensionada) y cumple los requisitos técnicamente. Considérela una recomendación; para un ajuste exacto, elija una variante configurable (pedida con el diámetro y la carrera correctos) o una solución a medida.`,
      })
    : (llmSummary || pick(locale, {
        sv: `${topProducts.length} alternativ valda baserat på krav${maxRequiredStroke > 0 ? ` (slag ${maxRequiredStroke} mm)` : ""}.`,
        en: `${topProducts.length} options selected for ${maxRequiredStroke > 0 ? `${maxRequiredStroke} mm stroke` : "this application"}.`,
        de: `${topProducts.length} Optionen ausgewählt für ${maxRequiredStroke > 0 ? `${maxRequiredStroke} mm Hub` : "diese Anwendung"}.`,
        es: `${topProducts.length} opciones seleccionadas para ${maxRequiredStroke > 0 ? `${maxRequiredStroke} mm de carrera` : "esta aplicación"}.`,
      }));

  const griporganTyp = griporganTillagg ?? griporganForAxlar;
  const griporganNot = griporganTyp && !griporganTillagg ? " " + (griporganTyp === "vacuum"
    ? pick(locale, {
        sv: "Axlarna är huvudkomponenterna. Vakuumgreppet läggs som egen rad i stycklistan och ingår i offerten.",
        en: "The axes are the main components. The vacuum grip is added as its own row in the bill of materials and is part of the quote.",
        de: "Die Achsen sind die Hauptkomponenten. Der Vakuumgreifer wird als eigene Zeile in die Stückliste aufgenommen und ist Teil des Angebots.",
        es: "Los ejes son los componentes principales. El agarre por vacío se añade como fila propia en la lista de materiales y forma parte de la oferta.",
      })
    : pick(locale, {
        sv: "Axlarna är huvudkomponenterna. Gripdonet läggs som egen rad i stycklistan och ingår i offerten.",
        en: "The axes are the main components. The gripper is added as its own row in the bill of materials and is part of the quote.",
        de: "Die Achsen sind die Hauptkomponenten. Der Greifer wird als eigene Zeile in die Stückliste aufgenommen und ist Teil des Angebots.",
        es: "Los ejes son los componentes principales. La pinza se añade como fila propia en la lista de materiales y forma parte de la oferta.",
      }))
    : griporganTillagg ? " " + (griporganTillagg === "vacuum"
    ? pick(locale, {
        sv: "Lyftet är huvudkomponenten. Vakuumgreppet läggs som egen rad i stycklistan och ingår i offerten.",
        en: "The lift is the main component. The vacuum grip is added as its own row in the bill of materials and is part of the quote.",
        de: "Der Hub ist die Hauptkomponente. Der Vakuumgreifer wird als eigene Zeile in die Stückliste aufgenommen und ist Teil des Angebots.",
        es: "La elevación es el componente principal. El agarre por vacío se añade como fila propia en la lista de materiales y forma parte de la oferta.",
      })
    : pick(locale, {
        sv: `Lyftet är huvudkomponenten. Gripdonet läggs som egen rad i stycklistan, valt för ${griporgansKrav("gripper", hazards).angiven ? "" : "≈ "}${griporgansKrav("gripper", hazards).n} N gripkraft, och ingår i offerten.`,
        en: `The lift is the main component. The gripper is added as its own row in the bill of materials, chosen for ${griporgansKrav("gripper", hazards).angiven ? "" : "≈ "}${griporgansKrav("gripper", hazards).n} N grip force, and is part of the quote.`,
        de: `Der Hub ist die Hauptkomponente. Der Greifer wird als eigene Zeile in die Stückliste aufgenommen, ausgelegt auf ${griporgansKrav("gripper", hazards).angiven ? "" : "≈ "}${griporgansKrav("gripper", hazards).n} N Greifkraft, und ist Teil des Angebots.`,
        es: `La elevación es el componente principal. La pinza se añade como fila propia en la lista de materiales, elegida para ${griporgansKrav("gripper", hazards).angiven ? "" : "≈ "}${griporgansKrav("gripper", hazards).n} N de fuerza de agarre, y forma parte de la oferta.`,
      })) : "";
  const finalSummary = (optConflicts.length
    ? `${summary} ` + pick(locale, {
        sv: `⚠️ Kravkonflikter att notera: ${optConflicts.join(" | ")}`,
        en: `⚠️ Requirement conflicts to note: ${optConflicts.join(" | ")}`,
        de: `⚠️ Zu beachtende Anforderungskonflikte: ${optConflicts.join(" | ")}`,
        es: `⚠️ Conflictos de requisitos a tener en cuenta: ${optConflicts.join(" | ")}`,
      })
    : summary) + griporganNot;

  // Säkerhetsrutan överst i chatten vid vertikal last (se fallsakerhetstext).
  const sakerhet = isVerticalLoad ? fallsakerhetstext(locale, personalUnderLasten(combinedText)) : undefined;

  const requirements = {
    load_kg: loadKg > 0 ? loadKg : null,
    required_force_n: requiredForceN > 0 ? requiredForceN : null,
    required_stroke_mm: maxRequiredStroke > 0 ? maxRequiredStroke : null,
    safety_factor: 2,
    // Trycket kunden angett, annars 6 bar -- märkt som antaget (manualen 3.3).
    pressure_bar: hazards.elaxel ? null : (tryckKrav > 0 ? tryckKrav : 6),
    pressure_assumed: hazards.elaxel ? false : !(tryckKrav > 0),
    // Hur kraftkravet räknades, i klartext (Geminis punkt 3: "Krävs 1570 N"
    // utan uträkning gick inte att granska).
    force_basis: requiredForceN > 0 ? (hazards.kraftkrav?.forklaring || null) : null,
    // En uträknad kraft är en uppskattning, inte ett krav (lådsorteringstestet).
    force_preliminary: requiredForceN > 0 ? preliminarKraft : false,
    force_missing: requiredForceN > 0 ? (hazards.kraftkrav?.saknas ?? []) : [],
  };

  // LLM:en kvot-strypt: leverera det deterministiska resultatet i stället för
  // ingenting.
  //
  // Fram till 2026-09-09 returnerade den här grenen 503 och kastade bort allt
  // som redan var uträknat: topProducts var serverrankade, finalOptions byggda
  // och requirements klara. Modellen skriver bara prosan -- why/pros/cons --
  // och serverOptions bär redan ett fallbackWhy med "real numbers only, never
  // invented", byggt för precis det här fallet när modellen trunkerar sitt
  // svar.
  //
  // handleBom degraderade redan korrekt ("If LLM is rate-limited, the BOM
  // skeleton is returned as-is — never an empty BOM", v40). Options gjorde det
  // inte. Kunden fick alltså ingenting när dygnskvoten tog slut, trots att
  // rätt dimensionerade produkter låg färdiga.
  //
  // Texten säger uttryckligen att motiveringen saknas. Att tyst leverera
  // specifikationer utan förklaring, som om en AI granskat dem, vore sämre än
  // ett felmeddelande.
  if (optRateLimited) {
    logAdvisorEvent("options", { locale, duration_ms: Date.now() - t0, rate_limited: true, top_sku: topProducts[0]?.sku ?? null, option_count: finalOptions.length }, false, "rate_limited");
    const degradedNote = pick(locale, {
      sv: "⚠️ AI-motiveringen är inte tillgänglig just nu. Komponenterna nedan är valda av våra egna beräkningar utifrån dina krav, och specifikationerna är hämtade ur katalogen — men den skrivna motiveringen saknas. Försök igen om en stund för den fullständiga analysen.",
      en: "⚠️ The AI rationale is unavailable right now. The components below were selected by our own calculations from your requirements, and the specifications come from the catalogue — but the written justification is missing. Try again shortly for the full analysis.",
      de: "⚠️ Die KI-Begründung ist derzeit nicht verfügbar. Die Komponenten unten wurden von unseren eigenen Berechnungen anhand Ihrer Anforderungen ausgewählt, und die Spezifikationen stammen aus dem Katalog — die schriftliche Begründung fehlt jedoch. Versuchen Sie es in Kürze erneut.",
      es: "⚠️ La justificación de la IA no está disponible ahora mismo. Los componentes siguientes fueron seleccionados por nuestros propios cálculos a partir de sus requisitos, y las especificaciones proceden del catálogo — pero falta la justificación escrita. Inténtelo de nuevo en breve.",
    });
    return Response.json({
      summary: `${degradedNote}\n\n${finalSummary}`,
      sakerhet,
      // Också här: utan modellen är kravstatusen det kunden har att gå på
      // (den tyska kontrollkörningen efter #451 fick den på engelska).
      options: kravstatusPaSprak(finalOptions, locale),
      requirements,
      degraded: "llm_unavailable",
    }, { headers: CORS });
  }

  logAdvisorEvent("options", { locale, duration_ms: Date.now() - t0, rate_limited: false, top_sku: finalOptions[0]?.sku ?? null, option_count: finalOptions.length }, true);
  // Kravstatusen på tyska och spanska (kravstatus-sprak.ts).
  return Response.json({ summary: finalSummary, sakerhet, options: kravstatusPaSprak(finalOptions, locale), requirements }, { headers: CORS });
}

/**
 * Märket på alternativ 1–3 i rankningen.
 *
 * Fram till 2026-10-02 hette alternativ 2 och 3 alltid "Kompakt alternativ"
 * och "Budgetalternativ" -- efter plats i listan, inte efter något som mätts.
 * En Ø63×200 kallades kompakt, och "budget" sattes i en katalog där ingen
 * artikel har ett pris. Ett märke är ett påstående. Det enda rankningen
 * faktiskt vet är ordningen.
 */
function platsmarke(i: number, locale: string): string {
  return i === 0
    ? pick(locale, { sv: "Bästa valet", en: "Best choice", de: "Beste Wahl", es: "Mejor opción" })
    : pick(locale, { sv: "Alternativ", en: "Alternative", de: "Alternative", es: "Alternativa" });
}

// ── ACTION: bom (v40) ─────────────────────────────────────────────────────────
// v40: Mandatory BOM is built deterministically BEFORE calling LLM.
// If LLM is rate-limited, the BOM skeleton is returned as-is — never an empty BOM.
// Fetch just the chosen primary's category, so the BOM matches the ACTUAL product
// (pneumatic vs electric) rather than loose candidate-category triggers.
// Also returns the primary's BORE: the per-category BOM fetch is limited to 30
// brand-ordered rows, so a late-alphabet primary (e.g. Metal Work HCR-50) is often
// NOT in `products` — bore-matched accessory rows (rod lock, mounting) then had no
// bore to match against and fell to SPECIFY even when the Ø-variant is stocked.
// Specarna följer med ut sedan 2026-10-02. De hämtades redan här och kastades
// sedan bort, medan satteVerifiering slog upp primären i `products` -- den
// 30-raders slice som kommentaren ovan säger att primären ofta INTE finns i.
// Följden blev att själva cylindern kunde märkas "kräver verifiering" med
// skälet "vi har ingen temperaturuppgift för artikeln", när uppgiften låg i
// den här funktionen en rad tidigare. En blockerande rad fäller hela lösningen.
async function fetchPrimaryInfo(sku: string): Promise<{ category: string; boreMm: number; brand: string; specs: Record<string, unknown>; name?: string }> {
  if (!sku || sku === "CUSTOM-SOLUTION" || sku === "SPECIFY") return { category: "", boreMm: 0, brand: "", specs: {} };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/products?sku=eq.${encodeURIComponent(sku)}&select=name,categories(slug),brands(slug),specs:product_specs(key,value,unit)`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
    });
    if (!res.ok) return { category: "", boreMm: 0, brand: "", specs: {} };
    const d = await res.json();
    if (!Array.isArray(d) || !d[0]) return { category: "", boreMm: 0, brand: "", specs: {} };
    const specs = Object.fromEntries(((d[0].specs ?? []) as Array<{ key: string; value: unknown; unit?: string | null }>).map(s => [s.key, medEnhet(s.value, s.unit)]));
    const boreMm = firstNumAbs(specs.bore_mm) || firstNumAbs(String(d[0].name ?? "").match(/Ø\s?(\d+)/)?.[1]);
    return {
      category: d[0]?.categories?.slug ? String(d[0].categories.slug) : "",
      boreMm,
      brand: d[0]?.brands?.slug ? String(d[0].brands.slug) : "",
      specs,
      name: d[0]?.name ? String(d[0].name) : undefined,
    };
  } catch { return { category: "", boreMm: 0, brand: "", specs: {} }; }
}

async function handleBom(
  description: string, answers: Record<string, string>, primarySku: string, locale: string, tolkning: Tolkningsbeslut = {}
): Promise<Response> {
  const t0 = Date.now();
  const combinedText = (description ?? "") + " " + Object.values(answers).join(" ");
  const categories = detectCategories(combinedText);
  const hazards = detectHazards(combinedText, answers, locale, tolkning);
  const kravbild: Kravbild = tolkaKravbild(description ?? "", answers, tolkning);
  // N identical stations (e.g. "6 identiska cylinderstationer") -- BOM-only,
  // not a hazard flag, so it isn't part of HazardFlags. Defaults to 1 (a
  // no-op multiplier inside buildMandatoryBomRows) when not stated.
  const unitCount = extractUnitCount(combinedText, answers);
  // Base isElectric on the ACTUAL chosen primary product, not the loose candidate
  // categories — a trigger like "noggrann"/"precis" can put electric-actuator into
  // the categories even when the chosen primary is a pneumatic cylinder, which then
  // wrongly built an electric drivetrain (servo drive + motor cable) for it.
  const { category: primaryCategory, boreMm: primaryBoreMmKatalog, brand: primaryBrand, specs: primarySpecs, name: primaryName } = await fetchPrimaryInfo(primarySku);
  // En familj har ingen borrning förrän någon väljer en. firstNumAbs("8–63")
  // gav 8, och stångbromsen till en last på 45 kg skulle beställas i Ø8. Här
  // väljs samma storlek som alternativkortet visade; okänd storlek ger 0, och
  // följdraderna säger då "cylinderns borrning" i stället för att gissa.
  const primarSpann = [primarySpecs.bore_mm, primarySpecs.bore_range].find(arBorrningsspann);
  // En uttryckligen angiven borrning väljer storleken, men aldrig under vad
  // lasten kräver -- samma ordning som borrningsfiltret i alternativsteget.
  const primaryBoreMm = primarSpann != null
    ? familjeborrning(primarSpann, Math.max(hazards.minBoreMm, hazards.explicitBoreMm))
    : primaryBoreMmKatalog;
  const isElectric = !hazards.isAtex && !hazards.isAtexDust && (primaryCategory
    ? ["electric-actuator", "linear-module", "servo-motor", "servo-drive"].includes(primaryCategory)
    : categories.some(c => c === "electric-actuator" || c === "linear-module"));
  const primaryIsFamilyProd = isFamilyProduct({ sku: primarySku, name: "", category: "", brand: "", key_specs: {} });

  const isPneumaticBom = !isElectric && !hazards.isAtex && !hazards.isAtexDust;
  // Lyft med griporgan och en lyftande primär: griporganet blir en egen rad.
  // Med flera angivna axlar och ett uttalat grepp blir greppet en rad i
  // stycklistan (som i handleOptions, griporganForAxlar).
  const bomAxlarAngivna = hazards.isMultiAxis && hazards.perAxisStrokes.length >= 2;
  const griporganTillagg = primaryCategory !== "gripper" && primaryCategory !== "vacuum" && !hazards.isSystemScope
    ? (!hazards.isMultiAxis
      ? lyftMedGriporgan(description ?? "", combinedText)
      : bomAxlarAngivna && endEffectorExplicitlyAsked(combinedText) ? detectEndEffectorIntent(combinedText) : null)
    : null;
  const bomCategories = [
    ...categories,
    griporganTillagg                          ? griporganTillagg  : null,
    hazards.isVacuum                          ? "vacuum"         : null,
    hazards.valveTerminal                     ? "valve-terminal" : null,
    "sensor",
    isElectric                        ? "cable"          : "fitting",
    isElectric                        ? "servo-motor"    : null,
    isElectric                        ? "servo-drive"    : null,
    isPneumaticBom                    ? "valve"          : null,
    isPneumaticBom                    ? "frl"            : null,
    isPneumaticBom                    ? "silencer"       : null,
    isPneumaticBom                    ? "flow-control"   : null,
    isPneumaticBom                    ? "tubing"         : null,
    isPneumaticBom && hazards.isHighSpeed     ? "shock-absorber" : null,
    isPneumaticBom && hazards.isVerticalLoad  ? "check-valve"    : null,
    (hazards.isMounting || hazards.isArticulated)     ? "mounting"       : null,
    hazards.isRodLock                         ? "rod-lock"       : null,
  ].filter(Boolean) as string[];

  const flerAxlar = hazards.isMultiAxis && (hazards.perAxisStrokes?.length ?? 0) >= 2;
  const [fetchedProducts, brandProducts, axelProducts] = await Promise.all([
    fetchProducts([...new Set(bomCategories)], HELA_KATEGORIN),
    // Guarantee the primary's own brand+category is represented (see
    // fetchProductsByCategoryAndBrand's comment) - only actually needed for
    // categories fetchProducts' 30-cap can plausibly exclude a brand from,
    // but cheap and harmless to run generally rather than special-case it.
    fetchProductsByCategoryAndBrand(primaryCategory, primaryBrand),
    flerAxlar ? fetchAxelkandidater() : Promise.resolve([] as CatalogProduct[]),
  ]);
  // Merge, primary's own brand first so brandSorted's stable sort keeps it
  // there; dedupe by SKU in case fetchProducts already had some of these.
  // Axelkandidaterna sist: de ska bara fylla luckan, inte tränga undan.
  const seenSkus = new Set<string>();
  const products: CatalogProduct[] = [];
  for (const p of [...brandProducts, ...fetchedProducts, ...axelProducts]) {
    if (seenSkus.has(p.sku)) continue;
    seenSkus.add(p.sku);
    products.push(p);
  }

  // ATEX: strip electric actuators, and (matching the same fix in
  // handleOptions -- see isAtexCapableProduct's comment) require documented
  // ATEX certification too, not just "isn't electric". Electric-exclusion
  // gating (isAtex||isAtexDust here, isAtex-only in handleOptions) is a
  // pre-existing asymmetry between the two handlers this fix doesn't touch --
  // not verified via adversarial testing, a separate question from the one
  // this fix answers.
  const atexCapableBom = (hazards.isAtex || hazards.isAtexDust) ? products.filter(isAtexCapableProduct) : products;
  const atexSafeProducts = (hazards.isAtex || hazards.isAtexDust) ? atexCapableBom.filter(p => !isElectricActuator(p)) : atexCapableBom;
  const validBomSkus = new Set(atexSafeProducts.map(p => p.sku));
  validBomSkus.add("SPECIFY");
  validBomSkus.add(primarySku);

  // ── v40: Build complete mandatory BOM deterministically ─────────────────────
  // P2 force check: does the chosen actuator's rated force cover the computed peak load?
  // En familj prövas i den storlek den ska beställas i, inte i sin största.
  const ratedForceN = primarSpann != null && primaryBoreMm > 0
    ? kraftVid6Bar(primaryBoreMm)
    : parseFloat(String(products.find(p => p.sku === primarySku)?.key_specs?.force_n ?? "0").replace(/[^\d.]/g, ""));
  const forceShortfall = (hazards.dynamics && ratedForceN > 0 && hazards.dynamics.forceN > ratedForceN)
    ? { needN: Math.round(hazards.dynamics.forceN), ratedN: Math.round(ratedForceN) } : null;
  const bomCtx: BomCtx = {
    ...hazards,
    primarySku, primaryIsFamilyProd, isElectric, locale,
    primaryCategory, primaryName,
    products: atexSafeProducts, primaryBoreMm, primaryBrand, unitCount,
    kravTempC: extractRequiredMaxTemp(combinedText, answers),
    kravTempMinC: extractRequiredMinTemp(combinedText, answers),
    primarySpecs,
    // Kraven raderna prövas mot, ur kravbilden: bara det kunden angett.
    kravTryckBar: kravbild.krav.find(k => k.objektId === "matning" && k.egenskap === "tryck" && k.bekraftelse !== "avvisat")?.varde ?? 0,
    kravSpanning: tolkaKravSpanning(kravbild.krav.find(k => k.objektId === "matning" && k.egenskap === "spanning" && k.bekraftelse !== "avvisat")?.text),
    kravMiljo: kravbild.krav.find(k => k.objektId === "maskin" && k.egenskap === "miljo" && k.bekraftelse !== "avvisat")?.text ?? "",
    kravIp: kravbild.krav.find(k => k.objektId === "maskin" && k.egenskap === "kapslingsklass" && k.bekraftelse !== "avvisat")?.text ?? "",
    griporganTillagg, griporganText: combinedText,
  };
  const mandatoryBom = buildMandatoryBomRows(bomCtx);
  console.log(`[bom v49] primary=${primarySku} electric=${isElectric} vertical=${hazards.isVerticalLoad} highSpeed=${hazards.isHighSpeed} multiAxis=${hazards.isMultiAxis} mounting=${hazards.isMounting} mandatoryRows=${mandatoryBom.length}`);

  // ── Titel och sammanfattning: ur data, aldrig ur en modell ─────────────────
  // Till 2026-10-13 skrev språkmodellen titel och förklaring med uppdraget
  // "system type, key specs, safety approach". I lådsorteringstestet påstod
  // den en intern linjär transducer och vridskydd som ingen rad hade, lovade
  // 350 mm med en cylinder på 400 mm och skrev att säkerheten säkerställs.
  // Nu byggs båda ur kravbilden, raderna och deras kontroller (resultat.ts),
  // efter ATEX-filtreringen nedan. Anropet kostade dessutom ett Groq-anrop
  // per stycklista.
  const wasRateLimited = false;
  let title = "";
  let explanation = "";

  // Deterministically append sizing + conflict notes so they are GUARANTEED present
  // (even if the LLM drops them or was rate-limited). The advisor must never look
  // "complete" while ignoring the physics and the requirement conflicts.
  const engNotes: string[] = [];
  // Ett griporgan lyfter inget själv: lyftets dimensionering och kraftvarning
  // hör till den lyftande aktuatorn, inte till gripdonets stycklista.
  const griporganPrimar = primaryCategory === "gripper" || primaryCategory === "vacuum";
  if (hazards.dynamics && !griporganPrimar) engNotes.push(pick(locale, {
    sv: `📐 Dimensionering (första-ordningens uppskattning): för ${hazards.cycleTimeS} s cykeltid, ${hazards.requiredStrokeMm} mm slag och ${hazards.loadKg} kg → topphastighet ~${hazards.dynamics.vPeak.toFixed(2)} m/s, acceleration ~${hazards.dynamics.accel.toFixed(1)} m/s², toppkraft ~${Math.round(hazards.dynamics.forceN)} N${hazards.isVerticalLoad ? " (inkl. gravitation)" : ""}. Verifiera vald axel/motor mot kraft, varvtal och kontinuerlig last — detta ersätter inte en full servoberäkning.`,
    en: `📐 Sizing (first-order estimate): for a ${hazards.cycleTimeS} s cycle, ${hazards.requiredStrokeMm} mm stroke and ${hazards.loadKg} kg → peak velocity ~${hazards.dynamics.vPeak.toFixed(2)} m/s, acceleration ~${hazards.dynamics.accel.toFixed(1)} m/s², peak force ~${Math.round(hazards.dynamics.forceN)} N${hazards.isVerticalLoad ? " (incl. gravity)" : ""}. Verify the chosen axis/motor for force, rpm and continuous load — this does not replace a full servo calculation.`,
    de: `📐 Dimensionierung (Schätzung erster Ordnung): für ${hazards.cycleTimeS} s Zykluszeit, ${hazards.requiredStrokeMm} mm Hub und ${hazards.loadKg} kg → Spitzengeschwindigkeit ~${hazards.dynamics.vPeak.toFixed(2)} m/s, Beschleunigung ~${hazards.dynamics.accel.toFixed(1)} m/s², Spitzenkraft ~${Math.round(hazards.dynamics.forceN)} N${hazards.isVerticalLoad ? " (inkl. Schwerkraft)" : ""}. Gewählte Achse/Motor gegen Kraft, Drehzahl und Dauerlast prüfen — dies ersetzt keine vollständige Servoberechnung.`,
    es: `📐 Dimensionamiento (estimación de primer orden): para un tiempo de ciclo de ${hazards.cycleTimeS} s, ${hazards.requiredStrokeMm} mm de carrera y ${hazards.loadKg} kg → velocidad máxima ~${hazards.dynamics.vPeak.toFixed(2)} m/s, aceleración ~${hazards.dynamics.accel.toFixed(1)} m/s², fuerza máxima ~${Math.round(hazards.dynamics.forceN)} N${hazards.isVerticalLoad ? " (incl. gravedad)" : ""}. Verifique el eje/motor elegido frente a la fuerza, las RPM y la carga continua — esto no sustituye un cálculo servo completo.`,
  }));
  if (forceShortfall && !griporganPrimar) engNotes.push(pick(locale, {
    sv: `⛔ Kraftvarning: beräknad toppkraft ~${forceShortfall.needN} N överstiger vald aktuators märkkraft ~${forceShortfall.ratedN} N. Välj kraftigare axel / större borrning, sänk last/acceleration eller öka cykeltiden.`,
    en: `⛔ Force warning: computed peak force ~${forceShortfall.needN} N exceeds the chosen actuator's rated force ~${forceShortfall.ratedN} N. Pick a stronger axis / larger bore, reduce load/acceleration, or increase the cycle time.`,
    de: `⛔ Kraftwarnung: die berechnete Spitzenkraft ~${forceShortfall.needN} N übersteigt die Nennkraft ~${forceShortfall.ratedN} N des gewählten Aktuators. Stärkere Achse/größere Bohrung wählen, Last/Beschleunigung reduzieren oder die Zykluszeit erhöhen.`,
    es: `⛔ Aviso de fuerza: la fuerza máxima calculada ~${forceShortfall.needN} N supera la fuerza nominal ~${forceShortfall.ratedN} N del actuador elegido. Elija un eje más fuerte / un diámetro mayor, reduzca la carga/aceleración o aumente el tiempo de ciclo.`,
  }));
  for (const c of hazards.conflicts) engNotes.push("⚠️ " + c);
  // engNotes läggs till efter sammanfattningen, när domen är räknad (nedan).

  // ── Extra validation pipeline (4 layers) ────────────────────────────────────

  // Final BOM = mandatory rows only (LLM no longer contributes SKUs)
  // ATEX: strip any electric SKU that might have slipped in
  const electricSKUs = new Set(products.filter(p => isElectricActuator(p)).map(p => p.sku));
  const finalBom = mandatoryBom.filter(row => {
    if (!hazards.isAtex && !hazards.isAtexDust) return true;
    if (row.sku === primarySku || row.sku === "SPECIFY") return true;
    if (electricSKUs.has(row.sku)) { console.warn(`[bom v49] ATEX stripped: ${row.sku}`); return false; }
    return true;
  });

  // Maskingrafen. Härleds EFTER ATEX-filtreringen ovan -- den tar bort rader,
  // och kopplingarna refererar till index i den utlevererade listan. Att
  // härleda före filtret hade förskjutit varenda kant.
  //
  // Deterministisk med flit: rad 1714 slår fast att all SKU-selektion redan är
  // deterministisk och att modellen bara skriver prosa. Topologin i ett
  // pneumatiskt system är lika bestämd av komponenttyperna -- luft går från
  // beredning till ventil till aktuator oavsett vad en LLM tycker -- och att
  // fråga en modell om den vore att bjuda in samma sorts påhitt som de
  // uppdiktade kraftberäkningarna (fixade 2026-09-08).
  const subsystems = deriveSubsystems(finalBom);
  const connections = deriveBomConnections(finalBom);
  const bomWithGroups = finalBom.map((r, i) => ({ ...r, subsystem: subsystems[i] }));

  logAdvisorEvent("bom", {
    locale, primary_sku: primarySku, bom_rows: finalBom.length,
    rate_limited: wasRateLimited, duration_ms: Date.now() - t0,
    specify_rows: finalBom.filter(r => r.sku === "SPECIFY").length,
    connections: connections.length,
    subsystems: [...new Set(subsystems.filter(Boolean))].length,
  }, true, wasRateLimited ? "rate_limited" : undefined);

  // Domen går MED i svaret. bedomLosning() har funnits sedan #312 och var
  // exporterad, testad -- och anropad av ingen. En rad kunde alltså komma
  // tillbaka märkt "ej_uppfyllt" utan att något i systemet drog slutsatsen att
  // lösningen då inte är beställningsbar. Att räkna ut ett svar och inte skicka
  // det är samma sak som att inte räkna ut det.
  const dom = bedomLosning(finalBom);
  const resultat = byggResultat({
    locale, kravbild, rows: finalBom, primarySku,
    primaryName: primaryName ?? products.find(p => p.sku === primarySku)?.name,
    isElectric, kraftkrav: hazards.kraftkrav, dom, primaryCategory, primarySpecs,
    griporgan: primaryCategory === "gripper" || primaryCategory === "vacuum" ? griporgansKrav(primaryCategory, hazards) : undefined,
  });
  title = resultat.titel;
  explanation = resultat.text + (engNotes.length ? "\n\n" + engNotes.join("\n\n") : "");

  return Response.json({
    title, explanation, bom: bomWithGroups, connections, resultat,
    bestallningsklar: dom.bestallningsklar,
    blockerande: dom.blockerande,
    kontrollerat: dom.kontrollerat,
  }, { headers: CORS });
}


// ── ACTION: chat ──────────────────────────────────────────────────────────────
async function handleChat(
  messages: Array<{ role: string; content: string }>, contextQuery?: string
): Promise<Response> {
  const pdfCtx = contextQuery ? await searchKnowledge(contextQuery, 5) : "";
  // Chatten är vägen sökrutan på startsidan tar, och alltså den där en kund
  // klistrar in en orderkod rakt av. Det var här DSBC-50-100-PPSA-N3 gav två
  // Bosch Rexroth Ø32/Ø40 och tre påhittade tekniska påståenden.
  const chatText = [contextQuery ?? "", ...messages.map((m) => m.content)].join(" ");
  const chatReading = readOrderCodes(chatText, await fetchFamilyBriefs());
  const codeNote = orderCodeInstruction(
    chatReading, "sv",
    await fetchFamilyFacts(chatReading.resolved.map((r) => r.familySlug)),
  );
  const systemUtanDok = `Du är Maskinvals AI-assistent, expert på industriell automation. Hjälper ingenjörer välja komponenter och lösa tekniska problem. Svar på svenska.${codeNote ? `\n\n${codeNote}` : ""}`;
  // Samtalet och svarsbudgeten först; referensdokumenten får det som ryms
  // under minutstaket (tokenbudget.ts).
  const samtalstext = messages.map((m) => typeof m.content === "string" ? m.content : JSON.stringify(m.content)).join("\n");
  const chatDok = dokumentInomBudget(pdfCtx, systemUtanDok + samtalstext, CHAT_MAX_TOKENS, TPM_TAK);
  const system = `${systemUtanDok}${chatDok ? `\n\nReferensdokumentation:\n${chatDok}` : ""}`;
  // Uppslaget följer med i svaret som DATA, skilt från prosan. Vilka koder vi
  // kände igen och vilka vi inte gjorde det avgörs av readOrderCodes, inte av
  // hur modellen råkar formulera sig -- och under kvottak svarar den lilla
  // reservmodellen, som formulerar sig annorlunda än den stora. Regressions-
  // testet T42 läser fältet i stället för att gissa på formuleringar.
  const codes = {
    resolved: chatReading.resolved.map((r) => ({
      code: r.raw, family: r.familySlug, bore_mm: r.boreMm, stroke_mm: r.strokeMm,
    })),
    unknown: chatReading.unknown,
  };
  // callGroq KASTAR vid kvottak i stället för att returnera null. Utan den här
  // fångsten blev ett slut dygnstak en HTTP 500 med "EDGE_FUNCTION_ERROR" --
  // alltså ett kraschat gränssnitt i stället för ett begripligt besked. Alla
  // andra steg degraderar redan; chatten gjorde det inte.
  try {
    const raw = await callGroq(
      [{ role: "system", content: system }, ...messages], CHAT_MAX_TOKENS, false, 0.2, LLM_MODEL,
      chatDok ? [{ role: "system", content: systemUtanDok }, ...messages] : undefined,
    );
    // Tom generering tre gånger, eller reservmodellen som föll på annat än
    // kvot: också ett degraderat svar, och märks som ett. Omärkt såg det ut
    // som ett riktigt svar som bara råkade sakna innehåll -- ett test som
    // väntade sig prosa föll rött på en infrastrukturhicka.
    if (!raw) return Response.json({ reply: "Kunde inte svara just nu. Försök igen.", degraded: "llm_error", codes }, { headers: CORS });
    return Response.json({ reply: raw, codes }, { headers: CORS });
  } catch (e) {
    if ((e as Error).message === "RATE_LIMITED") {
      // Den uppslagna orderkoden är VÅR data, inte LLM:ens -- den kan vi ge
      // kunden även när modellen är otillgänglig, och den är ofta det de
      // faktiskt frågade efter.
      const facts = chatReading.resolved
        .map((r) => `**${r.raw}** — ${r.familyName}${r.boreMm ? `, Ø${r.boreMm} mm` : ""}${r.strokeMm ? `, slaglängd ${r.strokeMm} mm` : ""}`)
        .join("\n");
      const okand = chatReading.unknown.length > 0
        ? `\n\nBeteckningen ${chatReading.unknown.join(", ")} känns inte igen i katalogen.`
        : "";
      return Response.json({
        reply:
          "⚠️ AI-svaret är inte tillgängligt just nu (dagens modellkvot är förbrukad). " +
          "Försök igen om en stund." +
          (facts ? `\n\nDet här kunde vi ändå slå upp åt dig:\n${facts}` : "") + okand,
        degraded: "llm_unavailable",
        codes,
      }, { headers: CORS });
    }
    console.error("chat failed:", (e as Error).message);
    return Response.json({ reply: "Kunde inte svara just nu. Försök igen.", degraded: "llm_error", codes }, { headers: CORS });
  }
}

// ── ACTION: vision ────────────────────────────────────────────────────────────
// Turns a customer PHOTO (their current installation / components to replace)
// into a short TEXT description that the user can edit and that flows into the
// normal pipeline. The image never picks SKUs — vision output is prose only;
// detectCategories/ranking stay deterministic (same rule as all LLM usage here).
const LLM_MODEL_VISION = "meta-llama/llama-4-scout-17b-16e-instruct";

async function handleVision(image: string, locale: string): Promise<Response> {
  const t0 = Date.now();
  // Testanrop och besökare över AI-taket: bildanalysen är bara modell.
  if (utanAiLager.getStore()?.utanAi) {
    logAdvisorEvent("vision", { locale, duration_ms: 0, rate_limited: true }, false, "rate_limited");
    return Response.json({ error: "rate_limited" }, { status: 503, headers: CORS });
  }
  // Data-URL guard: jpeg/png/webp only, ≤ ~4 MB base64 (Groq's base64 image cap).
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(image ?? "");
  if (!m) return Response.json({ error: "bad_image" }, { status: 400, headers: CORS });
  if (m[2].length > 4_200_000) return Response.json({ error: "image_too_large" }, { status: 413, headers: CORS });

  const langName = locale === "sv" ? "svenska" : locale === "de" ? "Deutsch" : locale === "es" ? "español" : "English";
  const prompt =
    `Du är senior automationsingenjör hos en industridistributör. Beskriv vad som SYNS på kundens foto, som underlag för komponentval:
1. Komponenttyper du ser (pneumatisk cylinder, ventil, gripdon, elaxel, givare, FRL, slang, fästen ...).
2. Märken/texter/typskyltar som är LÄSBARA i bilden — citera exakt, gissa aldrig artikelnummer.
3. Uppskattade dimensioner bara om något i bilden ger skala.
4. Montering (fotfäste/fläns/ledat), miljö (vått/dammigt/rent) och synligt slitage eller skador.
Svara på ${langName}, 3–6 korta meningar utan rubriker eller punktlistor. Om bilden inte visar industrikomponenter: säg kort vad den visar istället. Spekulera inte bortom det synliga.`;

  const body = {
    model: LLM_MODEL_VISION, temperature: 0.2, max_tokens: 500,
    messages: [{
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: image } },
      ],
    }],
  };
  // Dedicated call (not callGroq): the fast text fallback can't see images, so a
  // 429 here retries the vision model once and then reports rate_limited honestly.
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(LLM_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify(body),
    });
    if (res.status === 429) { await new Promise(r => setTimeout(r, 1500 * (attempt + 1))); continue; }
    if (!res.ok) {
      console.error("[vision] groq", res.status, (await res.text()).slice(0, 300));
      return Response.json({ error: "vision_failed" }, { status: 502, headers: CORS });
    }
    const d = await res.json();
    const text = (d?.choices?.[0]?.message?.content ?? "").trim();
    if (!text) return Response.json({ error: "vision_failed" }, { status: 502, headers: CORS });
    logAdvisorEvent("vision", { locale, duration_ms: Date.now() - t0, chars: text.length }, true);
    return Response.json({ description: text }, { headers: CORS });
  }
  logAdvisorEvent("vision", { locale, duration_ms: Date.now() - t0, rate_limited: true }, false, "rate_limited");
  return Response.json({ error: "rate_limited" }, { status: 503, headers: CORS });
}

// ── Main ──────────────────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  try {
    // Storleken före tolkningen: en kropp på hundratals megabyte ska inte
    // läsas in för att sedan avvisas (begransning.ts).
    if (Number(req.headers.get("content-length") ?? 0) > TAK.kropp) {
      return Response.json({ error: "request_too_large" }, { status: 413, headers: CORS });
    }
    const ra = await req.text();
    if (ra.length > TAK.kropp) return Response.json({ error: "request_too_large" }, { status: 413, headers: CORS });
    let body: unknown;
    try { body = JSON.parse(ra); } catch { return Response.json({ error: "bad_json" }, { status: 400, headers: CORS }); }
    const avvisad = provaBegaran(body);
    if (avvisad) return Response.json({ error: avvisad.kod }, { status: avvisad.status, headers: CORS });

    const test = req.headers.get("x-maskinval-utan-ai") === "1";
    const [inomTak, aiTimme, aiDygn] = await Promise.all([
      withinRateLimit(req, "groq-advisor", ANROP_PER_MINUT, 60),
      test ? true : withinRateLimit(req, "groq-advisor-ai-h", AI_PER_TIMME, 3600),
      test ? true : withinRateLimit(req, "groq-advisor-ai-d", AI_PER_DYGN, 86400),
    ]);
    if (!inomTak) {
      return Response.json({ error: "rate_limited" }, { status: 429, headers: { ...CORS, "Retry-After": "60" } });
    }
    const aiTak = !aiTimme || !aiDygn;
    // deno-lint-ignore no-explicit-any
    return await utanAiLager.run({ utanAi: test || aiTak, test, aiTak }, () => hanteraBegaran(body as Record<string, any>));
  } catch (e) {
    // Felet stannar i loggen. Till webbläsaren gick det förut ordagrant,
    // med interna sökvägar och modellens felmeddelanden.
    console.error("groq-advisor error:", e);
    return Response.json({ error: "internal_error" }, { status: 500, headers: CORS });
  }
});

// deno-lint-ignore no-explicit-any
async function hanteraBegaran(body: Record<string, any>): Promise<Response> {
  {
    const { action, description, answers, messages, primarySku, contextQuery, locale } = body;
    const loc = locale ?? "sv";
    if (action === "questions") return handleQuestionsMedAmne(description ?? "", loc, body.fortsatt === true);
    // Tolkningsbesluten ("tolkning:<krav-id>") skiljs från svaren här, på ett
    // ställe: detektorerna läser svaren som text och får aldrig se ett beslut
    // som "transportband" som om kunden skrivit ordet (kravbild.ts).
    const { svar, tolkning } = delaSvar(answers ?? {});
    const fabrikat = { fabrikat: tolkaFabrikat(body.fabrikat) };
    if (action === "options")   return fabrikatLager.run(fabrikat, () => handleOptions(description ?? "", svar, loc, tolkning));
    if (action === "bom")       return fabrikatLager.run(fabrikat, () => handleBom(description ?? "", svar, primarySku ?? "", loc, tolkning));
    if (action === "chat")      return handleChat(samtalsmeddelanden(messages), contextQuery);
    if (action === "vision")    return handleVision(body.image ?? "", loc);
    return Response.json({ error: "Unknown action" }, { status: 400, headers: CORS });
  }
}
