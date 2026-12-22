import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { PhysicsDimensions } from "./physics";
import { avslutaKlipptSvar, skiljKallrad } from "./chattsvar";
import { matcharFraga } from "./sokord";
import { hamtaAlla } from "./hamta-alla";
import { arAtexFraga, atexSvar } from "./atex-svar";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// llama-3.3-70b-versatile decommissioned by Groq 2026-08-16. Moved to openai/gpt-oss-120b
// (Groq's production replacement — same fix as groq-advisor/index.ts's LLM_MODEL).
const GROQ_MODEL = "openai/gpt-oss-120b";
const AI_SEARCH_EDGE = "https://buqfbcztspswezwyafxo.supabase.co/functions/v1/ai-search";

/** Shared conversation message type for passing chat history to AI functions */
export type ChatMessage = { role: "user" | "assistant"; content: string };

// Server-side Supabase client (uses env vars available in Cloudflare Workers)
function getSupabase() {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "";
  const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";
  return createClient(url, key);
}

// Search the knowledge base for relevant chunks
async function searchKnowledge(query: string, limit = 6): Promise<string> {
  try {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("search_knowledge", {
      query_text: query,
      match_count: limit,
    });
    if (error || !data?.length) return "";
    return data
      .map((c: { source_file: string; brand: string; content: string }) =>
        `[Source: ${c.brand} — ${c.source_file}]\n${c.content}`
      )
      .join("\n\n---\n\n");
  } catch {
    return "";
  }
}

interface ExtractedReqs {
  stroke_mm?: number;
  force_n?: number;
  voltage?: "230VAC" | "400VAC";
  fieldbus?: "PROFINET" | "EthernetIP" | "none";
  feedback?: "incremental" | "absolute";
  ip?: "IP54" | "IP65" | "IP67";
  followups?: string[];
}

export interface AiSearchResult {
  explanation: string;
  category_slug?: string;
  brand_slug?: string;
  keywords: string[];
  spec_filters: { key: string; min?: number; max?: number; exact?: string }[];
  /** Pre-ranked SKUs from the ai-search edge function — shown first in results */
  ranked_skus?: string[];
  followup?: string;
  source: "ai" | "fallback";
}

function fallbackExtract(text: string): ExtractedReqs {
  const t = text.toLowerCase();
  const stroke = /(\d{2,4})\s*mm/.exec(t)?.[1];
  const force = /(\d{2,5})\s*n(?!m)/.exec(t)?.[1];
  const out: ExtractedReqs = {};
  if (stroke) out.stroke_mm = Number(stroke);
  if (force) out.force_n = Number(force);
  if (/400\s*v/.test(t)) out.voltage = "400VAC";
  else if (/230\s*v/.test(t)) out.voltage = "230VAC";
  if (/profinet|pn/.test(t)) out.fieldbus = "PROFINET";
  else if (/ethernet\s*ip|eip/.test(t)) out.fieldbus = "EthernetIP";
  if (/absolut/.test(t)) out.feedback = "absolute";
  else if (/inkremental|incremental/.test(t)) out.feedback = "incremental";
  if (/ip67/.test(t)) out.ip = "IP67";
  else if (/ip65/.test(t)) out.ip = "IP65";
  else if (/ip54/.test(t)) out.ip = "IP54";
  out.followups = [];
  if (!out.stroke_mm) out.followups.push("What stroke length do you need (mm)?");
  if (!out.force_n) out.followups.push("What pushing/pulling force do you need (N)?");
  return out;
}

async function callGateway(messages: { role: string; content: string }[], maxTokens = 1024): Promise<string | null> {
  return (await callGatewaySvar(messages, maxTokens))?.text ?? null;
}

/**
 * Som callGateway, men säger också om svaret klipptes.
 *
 * gpt-oss tänker innan det svarar, och tänkandet räknas mot max_tokens. Med
 * 1024 token och normal tankemöda tog tänkandet runt 700: kunskapssvaret om
 * högtryckstvätt 2026-10-05 slutade mitt i "ISO 155". Lägre tankemöda och
 * större budget för långa svar, och ett klippt svar märks.
 */
async function callGatewaySvar(
  messages: { role: string; content: string }[],
  maxTokens = 1024,
  reasoningEffort?: "low" | "medium" | "high",
): Promise<{ text: string; klippt: boolean } | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    console.error("GROQ_API_KEY not set");
    return null;
  }
  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
      }),
    });
    if (!res.ok) {
      console.error("Groq error", res.status, await res.text());
      return null;
    }
    const data = await res.json();
    const val = data?.choices?.[0];
    const text = val?.message?.content;
    if (typeof text !== "string") return null;
    const klippt = val?.finish_reason === "length";
    if (klippt) console.warn("Groq-svaret klipptes vid max_tokens", maxTokens);
    return { text, klippt };
  } catch (e) {
    console.error("Groq call failed", e);
    return null;
  }
}

function langInstruction(locale?: string) {
  return locale === "sv"
    ? "Respond ONLY in Swedish. Never mix languages."
    : "Respond ONLY in English. Never mix languages.";
}

export const aiExtractRequirements = createServerFn({ method: "POST" })
  .inputValidator((d: { text: string; locale?: string }) => d)
  .handler(async ({ data }): Promise<ExtractedReqs & { source: "ai" | "fallback" }> => {
    const fb = fallbackExtract(data.text);
    const prompt = `Extract industrial linear axis requirements from the user's text. Return ONLY valid JSON with these optional keys: stroke_mm (number, mm), force_n (number, Newtons), voltage ("230VAC"|"400VAC"), fieldbus ("PROFINET"|"EthernetIP"|"none"), feedback ("incremental"|"absolute"), ip ("IP54"|"IP65"|"IP67"), followups (array of 2-5 short strings asking for missing critical info — write the followups in ${data.locale === "sv" ? "Swedish" : "English"}). No prose.\n\nUser: ${data.text}`;
    const raw = await callGateway([
      { role: "system", content: `You extract structured requirements. JSON only. ${langInstruction(data.locale)}` },
      { role: "user", content: prompt },
    ]);
    if (!raw) return { ...fb, source: "fallback" };
    try {
      const cleaned = raw.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      return { ...fb, ...parsed, source: "ai" };
    } catch {
      return { ...fb, source: "fallback" };
    }
  });

// ─── RAG: Ask anything — searches PDF knowledge base + answers with context ───
export const aiAskKnowledge = createServerFn({ method: "POST" })
  .inputValidator((d: { question: string; locale?: string; history?: ChatMessage[] }) => d)
  .handler(async ({ data }): Promise<{ answer: string; sources: string[]; source: "ai" | "fallback" }> => {
    const isSv = data.locale === "sv";

    // ATEX och Ex-skydd: fast, granskat svar i stället för språkmodellen
    // (se atex-svar.ts -- kundgranskningen fick "T4 = 300 °C").
    if (arAtexFraga(data.question, data.history ?? [])) {
      return { answer: atexSvar(data.locale), sources: [], source: "fallback" };
    }

    // 1. Search knowledge base for relevant chunks
    const context = await searchKnowledge(data.question, 8);

    // 2. Build prompt with or without context
    const systemPrompt = [
      `You are a senior automation engineer with deep knowledge of Festo, SMC, Parker, AVENTICS, Bosch Rexroth, Norgren, Metal Work and Camozzi products.`,
      // Ändrad 2026-10-03: "No hedging, no uncertainty language" pressade fram
      // säkra svar även där underlaget inte räckte. Rakt besked ja -- gissning nej.
      `Answer directly and technically. When the documentation does not settle a point, say so plainly and say what must be checked against the datasheet — a clear "verify" beats a confident guess. Never claim certifications, IP ratings, materials or approvals that the context does not state.`,
      `State specific products, bore sizes, force calculations, and standards (ISO 15552, IEC 61131-3, PLd/SIL2) where relevant.`,
      `If the context contains the answer, cite the source. If not in context, answer from engineering knowledge and state this clearly.`,
      // Ändrad 2026-10-06: "Vilken tätning klarar högtryckstvätt?" besvarades
      // med SMC:s inre dämpningstätning ur ett reservdelskit och "30–40 bar
      // för standard-CP/CQ" (de är klassade för 10 bar). Sökningen hittade
      // reservdelslistor på ordet "seal", och modellen tvingade in dem.
      `The documentation context comes from a keyword search and may be off-topic. First judge whether it actually answers the question. Spare-part lists, seal kits, ordering tables and dimension drawings do not answer questions about environment, washdown, materials or approvals. If the context does not answer the question, say in one sentence that our documentation does not cover it, then give general engineering guidance clearly marked as general, and say what to verify. Never state a pressure, temperature or other rating unless the context states it for that product. Never cite a standard or regulation number (ISO, EN, DIN, IEC, FDA, EU) that the context does not name.`,
      `Never invent part numbers. If a specific SKU is needed, describe the selection criteria instead.`,
      `Use conversation history to understand follow-up questions and references to previous answers.`,
      // Chattbubblan visar ren text, **fetstil** och rader -- inga tabeller.
      `Format for a chat bubble: short paragraphs and bullet lines starting with "•". **Bold** is fine. No tables, no HTML, no # headings. Aim for at most about 200 words.`,
      `End with one last line "SOURCES: <file names you actually used, comma-separated>" or "SOURCES: none".`,
      langInstruction(data.locale),
    ].join(" ");

    const userPrompt = context
      ? `Technical documentation context:\n\n${context}\n\n---\n\nQuestion: ${data.question}`
      : `Question: ${data.question}\n\n(No specific documentation found — answer from general knowledge, clearly stating this.)`;

    // Include up to 6 previous messages for context
    const history = (data.history ?? []).slice(-6);

    const svar = await callGatewaySvar([
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: userPrompt },
    ], 2000, "low");

    if (svar) {
      // Extract source files mentioned
      const sourceMatches = context.match(/\[Source: [^\]]+\]/g) ?? [];
      const sources = [...new Set(sourceMatches.map((s) => s.replace(/\[Source: |\]/g, "")))];
      // Bara de källor modellen säger att den använde (se skiljKallrad).
      const delat = skiljKallrad(svar.text.trim(), sources);
      // Hellre ett kortare svar som slutar på en hel rad än ett som slutar mitt i ett ord.
      const answer = svar.klippt ? avslutaKlipptSvar(delat.svar, data.locale ?? "sv") : delat.svar;
      return { answer, sources: delat.kallor, source: "ai" };
    }

    return {
      answer: isSv
        ? "Kunde inte hämta svar just nu. Kontrollera din fråga och försök igen."
        : "Could not retrieve an answer right now. Please try again.",
      sources: [],
      source: "fallback",
    };
  });

/**
 * Förklarar ett produktval utifrån underlaget -- och bara det.
 *
 * Ändrad 2026-10-03. Systemprompten löd tidigare "State why a product meets
 * the requirement — bore, force, stroke, IP rating. Never say 'might be
 * suitable'", och standardfrågan bad modellen förklara varför produkterna "är
 * korrekt dimensionerade". Modellen beordrades alltså att intyga lämplighet,
 * också IP-klass, och förbjöds att reservera sig. I en livsmedelsfråga kallade
 * den en kompaktcylinder utan IP-uppgift "IP69K-klassad och klarar daglig
 * alkaliskt skumtvätt". Reservtexten intygade dessutom alltid att
 * "Servodriften matchar motorns märkström" -- också för ren pneumatik.
 */
export const aiExplain = createServerFn({ method: "POST" })
  .inputValidator((d: { context: string; question?: string; locale?: string }) => d)
  .handler(async ({ data }): Promise<{ text: string; source: "ai" | "fallback" }> => {
    const q = data.question ?? (
      data.locale === "sv"
        ? "Beskriv i 2–3 meningar hur produkterna förhåller sig till kraven, enbart utifrån underlaget. Säg tydligt vad underlaget inte visar och därför måste kontrolleras mot databladet."
        : "Describe in 2–3 sentences how the products relate to the requirements, using only the context. State clearly what the context does not show and must therefore be checked against the datasheet."
    );
    const raw = await callGateway([
      {
        role: "system",
        content: `You are a senior automation engineer. Be direct and technical. Use ONLY facts stated in the context. If the context does not state a property — IP rating, material, certification, food or hygiene approval, temperature range, price, lead time — do not claim it; say it must be verified against the datasheet. Never claim that a product meets a requirement unless the context shows the numbers. Never invent SKUs or properties. ${langInstruction(data.locale)}`,
      },
      { role: "user", content: `Context:\n${data.context}\n\nTask: ${q}` },
    ]);
    if (raw) return { text: raw.trim(), source: "ai" };
    const fb =
      data.locale === "sv"
        ? "Motiveringen kunde inte hämtas just nu. Kontrollera produkternas specifikationer mot kraven innan beställning."
        : "The explanation could not be fetched right now. Check the products' specifications against the requirements before ordering.";
    return { text: fb, source: "fallback" };
  });

/**
 * Direkta träffar på artikelnummer, namn och serie i HELA katalogen, före
 * AI:n. Varje ord ska finnas (med svenska synonymer, se sokord.ts).
 *
 * Hittat 2026-11-11: "dsnu" gav tre AVENTICS-cylindrar och låste
 * fabrikatsfiltret till AVENTICS. AI-sökningen valde bland de 25 första
 * cylindrarna i bokstavsordning -- alla AVENTICS -- fast katalogen har 15
 * Festo DSNU. En kod eller ett namn som finns i katalogen ska hittas utan att
 * en modell gissar.
 */
async function direktaTraffar(query: string): Promise<string[]> {
  const ord = query.trim().split(/\s+/).filter(Boolean);
  if (ord.length === 0 || ord.length > 4) return [];
  try {
    const sb = getSupabase();
    // Alla aktiva, sida för sida: .limit(2000) gav bara de 1 000 första (API:ts tak).
    const rader = await hamtaAlla<{ sku: string; name: string; family: string | null }>((fran, till) =>
      sb.from("products").select("sku, name, family").eq("status", "active").order("id").range(fran, till)
    );
    const forsta = ord[0].toLowerCase();
    return rader
      .filter((p) => matcharFraga(`${p.sku} ${p.name} ${p.family ?? ""}`, query))
      .sort((a, b) => {
        const vikt = (p: { sku: string; name: string }) =>
          p.sku.toLowerCase() === query.trim().toLowerCase() ? 0
          : p.sku.toLowerCase().includes(forsta) ? 1
          : p.name.toLowerCase().startsWith(forsta) ? 2 : 3;
        return vikt(a) - vikt(b) || a.name.length - b.name.length || a.name.localeCompare(b.name, "sv");
      })
      .map((p) => p.sku);
  } catch {
    return [];
  }
}

// Maps user description to catalog filter criteria — calls Supabase Edge Function (Gemini)
export const aiSearchProducts = createServerFn({ method: "POST" })
  .inputValidator((d: { query: string; locale?: string }) => d)
  .handler(async ({ data }): Promise<AiSearchResult> => {
    const isSv = data.locale !== "en";
    const direkt = await direktaTraffar(data.query);
    if (direkt.length > 0) {
      // Listan filtreras på frågan själv och de direkta träffarna står först.
      // Inget fabrikat eller kategori låses: det är frågans ord som avgör.
      return {
        explanation: isSv
          ? `${direkt.length} ${direkt.length === 1 ? "artikel har" : "artiklar har"} "${data.query.trim()}" i artikelnumret, namnet eller serien.`
          : `${direkt.length} ${direkt.length === 1 ? "item has" : "items have"} "${data.query.trim()}" in the article number, name or series.`,
        keywords: [data.query.trim()],
        spec_filters: [],
        ranked_skus: direkt,
        source: "fallback",
      };
    }
    try {
      const res = await fetch(AI_SEARCH_EDGE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: data.query, limit: 12 }),
      });
      if (!res.ok) throw new Error(`Edge fn ${res.status}`);

      const edgeData = await res.json() as {
        query: string;
        results: Array<{ sku: string; name: string; category: string; brand: string; match_reason: string; score: number }>;
        pdf_context_found: boolean;
      };

      const results = edgeData.results ?? [];
      if (results.length === 0) return fallbackSearch(data.query, data.locale !== "en");

      // Förklaringen är EN mening: den bästa träffens skäl. Tre ihopfogade skäl
      // upprepade samma sak tre gånger (2026-11-11).
      const topResult = results[0];
      const explanation = (topResult.match_reason ? `${topResult.name}: ${topResult.match_reason}` : "")
        || (isSv ? `Sökresultat för "${data.query}".` : `Search results for "${data.query}".`);

      // Kategorin låses bara när nästan alla träffar delar den, och fabrikatet
      // bara när frågan själv nämner det. Den första träffens fabrikat låste
      // annars listan till ett enda märke ("dsnu" visade bara AVENTICS).
      const categoryCounts: Record<string, number> = {};
      results.forEach((r) => { if (r.category) categoryCounts[r.category] = (categoryCounts[r.category] ?? 0) + 1; });
      const [vanligast, antal] = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1])[0] ?? [];
      const category_slug = vanligast && (antal ?? 0) >= Math.ceil(results.length * 0.8) ? vanligast : undefined;
      const brand_slug = fallbackSearch(data.query, isSv).brand_slug;

      return {
        explanation,
        category_slug,
        brand_slug,
        keywords: data.query.split(/\s+/).filter((w) => w.length > 2),
        spec_filters: [],
        ranked_skus: results.map((r) => r.sku),
        source: "ai",
      };
    } catch (e) {
      console.error("aiSearchProducts edge fn failed", e);
      return fallbackSearch(data.query, data.locale !== "en");
    }
  });

function fallbackSearch(query: string, isSv: boolean): AiSearchResult {
  const t = query.toLowerCase();
  const result: AiSearchResult = {
    explanation: isSv
      ? `Visar resultat för "${query}".`
      : `Showing results for "${query}".`,
    keywords: query.split(/\s+/).filter((w) => w.length > 2),
    spec_filters: [],
    source: "fallback",
  };

  if (/cylind|kolv/.test(t)) result.category_slug = "cylinder";
  else if (/ventil|valve/.test(t)) result.category_slug = "valve";
  else if (/grepp|gripper|klämm/.test(t)) result.category_slug = "gripper";
  else if (/vakuum|vacuum|sug/.test(t)) result.category_slug = "vacuum";
  else if (/luft|frl|filter|regul/.test(t)) result.category_slug = "frl";
  else if (/elektrisk|servo|linjär/.test(t)) result.category_slug = "electric-actuator";

  if (/festo/.test(t)) result.brand_slug = "festo";
  else if (/\bsmc\b/.test(t)) result.brand_slug = "smc";
  else if (/parker/.test(t)) result.brand_slug = "parker";
  else if (/aventics/.test(t)) result.brand_slug = "aventics";
  else if (/bosch|rexroth/.test(t)) {
    // Rexroths pneumatik heter AVENTICS sedan 2014 (PRA, RTC, GPC, KPZ), och
    // katalogen följer det sedan 2026-10-05. Rexroths elektriska produkter
    // (EMC, CKK, IndraDrive, servomotorer) heter fortfarande Bosch Rexroth.
    const pneumatik = /\b(pra|rtc|gpc|kpz|cylind\w*|pneumat\w*|ventil\w*|valve)\b/.test(t);
    const el = /\b(emc|ckk|ckr|indradrive|servo\w*|ms2n|msk)\b/.test(t);
    result.brand_slug = pneumatik && !el ? "aventics" : "bosch-rexroth";
  }
  else if (/norgren/.test(t)) result.brand_slug = "norgren";
  else if (/camozzi/.test(t)) result.brand_slug = "camozzi";
  else if (/metal\s?work/.test(t)) result.brand_slug = "metal-work";

  const bore = /(\d{2,3})\s*mm/.exec(t)?.[1];
  if (bore) result.spec_filters.push({ key: "bore_mm", min: Number(bore) - 5, max: Number(bore) + 5 });

  const stroke = /slag\s*(\d{2,4})|(\d{2,4})\s*mm\s*slag/.exec(t);
  if (stroke) result.spec_filters.push({ key: "stroke_mm", min: Number(stroke[1] ?? stroke[2]) });

  return result;
}

// ─── Physics-aware dimension extraction ─────────────────────────────────────
// The LLM ONLY extracts raw numbers and category signals from text.
// All physics calculations (bore sizing, force, tech routing) happen
// in physics.ts — never delegated to the LLM.
export const aiExtractDimensions = createServerFn({ method: "POST" })
  .inputValidator((d: { text: string; locale?: string; history?: ChatMessage[] }) => d)
  .handler(async ({ data }): Promise<PhysicsDimensions & { source: "ai" | "fallback" }> => {
    // Build context hint from recent history so follow-ups like "smaller?" resolve correctly
    const historyContext = (data.history ?? []).slice(-4)
      .map(h => `${h.role === "user" ? "User" : "Assistant"}: ${h.content.slice(0, 200)}`)
      .join("\n");
    const contextPrefix = historyContext
      ? `Previous conversation context (use to resolve references like "smaller", "faster", etc.):\n${historyContext}\n\n`
      : "";

    const prompt = `${contextPrefix}Extract ONLY the factual numbers and category signals from this industrial application description.
Return ONLY valid JSON with these optional fields:
{
  "mass_kg": number or null,            // load/mass in kg (convert lbs if needed)
  "distance_mm": number or null,        // stroke/travel distance in mm
  "force_n": number or null,            // force in Newtons if directly stated
  "bore_hint_mm": number or null,       // bore diameter if explicitly stated
  "speed": "slow"|"medium"|"fast"|"very_fast"|null,
  "precision": "low"|"medium"|"high"|"very_high"|null,
  "application": "linear_move"|"pick_and_place"|"gripping"|"vacuum_grip"|"rodless"|"rotary"|"general"|null,
  "environment": "standard"|"outdoor"|"food_grade"|"clean_room"|"atex"|"washdown"|null
}

RULES:
- If user says "repeatability", "high precision", "servo", "stepper" → precision = "high" or "very_high"
- If user says "pick and place" or similar → application = "pick_and_place"
- If user says "gripper" or "gripping" as the main task → application = "gripping"
- Convert any kg to kg, lbs multiply by 0.453
- Only return what is explicitly stated or strongly implied. Do NOT invent values.
- Return null for unknown fields, never omit them.
- NO prose, ONLY JSON.

User text: ${data.text}`;

    const raw = await callGateway([
      { role: "system", content: "You extract structured physical requirements from industrial engineering text. Return ONLY valid JSON. No prose." },
      { role: "user", content: prompt },
    ]);

    // Fallback: pure regex extraction
    const fb = fallbackDimExtract(data.text);

    if (!raw) return { ...fb, source: "fallback" };
    try {
      const cleaned = raw.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(cleaned) as PhysicsDimensions;
      // Merge: LLM result wins, fallback fills gaps
      return {
        mass_kg: parsed.mass_kg ?? fb.mass_kg,
        distance_mm: parsed.distance_mm ?? fb.distance_mm,
        force_n: parsed.force_n ?? fb.force_n,
        bore_hint_mm: parsed.bore_hint_mm ?? fb.bore_hint_mm,
        speed: parsed.speed ?? fb.speed,
        precision: parsed.precision ?? fb.precision,
        application: parsed.application ?? fb.application,
        environment: parsed.environment ?? fb.environment,
        source: "ai",
      };
    } catch {
      return { ...fb, source: "fallback" };
    }
  });

function fallbackDimExtract(text: string): PhysicsDimensions & { source: "fallback" } {
  const t = text.toLowerCase();
  const result: PhysicsDimensions & { source: "fallback" } = { source: "fallback" };

  // Mass — "10 kg", "10kg", "10 kilogram"
  const massM = /(\d+(?:[.,]\d+)?)\s*(?:kg|kilogram|kilo\b)/.exec(t);
  if (massM) result.mass_kg = parseFloat(massM[1].replace(",", "."));

  // lbs
  const lbsM = /(\d+(?:[.,]\d+)?)\s*(?:lbs?|pounds?)/.exec(t);
  if (lbsM && !result.mass_kg) result.mass_kg = parseFloat(lbsM[1]) * 0.4536;

  // Distance — "300 mm", "300mm", "300 millimeter"
  // Avoid matching bore sizes (short, e.g. "32mm bore")
  const distM = /(\d{2,4})\s*mm(?:\s+(?:slag|stroke|distance|sträcka|förflyttning|travel|move|rörelse))?/.exec(t);
  if (distM) result.distance_mm = Number(distM[1]);

  // Bore explicitly stated
  const boreM = /(\d{1,3})\s*mm\s*(?:bore|borr|kolvdiameter|piston)/.exec(t);
  if (boreM) result.bore_hint_mm = Number(boreM[1]);

  // Force in N
  const forceM = /(\d{2,5})\s*[nN](?!m\b)/.exec(t);
  if (forceM) result.force_n = Number(forceM[1]);

  // Speed
  if (/very fast|mycket snabb|extremt snabb/.test(t)) result.speed = "very_fast";
  else if (/\bfast\b|snabb|quick/.test(t)) result.speed = "fast";
  else if (/slow|långsam/.test(t)) result.speed = "slow";
  else if (/medium speed|medelhastighet/.test(t)) result.speed = "medium";

  // Precision
  if (/repeatab|repeterbar|high precision|hög precision|servo|stepper|stegmotor|exact pos/.test(t)) result.precision = "high";
  else if (/low precision|grov|approximate/.test(t)) result.precision = "low";

  // Application
  if (/pick.?and.?place|pnp/.test(t)) result.application = "pick_and_place";
  else if (/gripper|grip|klämm/.test(t)) result.application = "gripping";
  else if (/vacuum|vakuum|sug/.test(t)) result.application = "vacuum_grip";
  else if (/rodless|kolvstångslös/.test(t)) result.application = "rodless";

  // Environment
  if (/atex|explosion/.test(t)) result.environment = "atex";
  else if (/food|livsmedel|hygien/.test(t)) result.environment = "food_grade";
  else if (/outdoor|utomhus/.test(t)) result.environment = "outdoor";

  return result;
}

// ─── Vision chat — identify component/machine from image ────────────────────
// Uses Anthropic claude-haiku-4-5 (vision). Falls back gracefully if no API key.
export const aiVisionChat = createServerFn({ method: "POST" })
  .inputValidator((d: { imageBase64: string; mimeType: string; question?: string; locale?: string; history?: ChatMessage[] }) => d)
  .handler(async ({ data }): Promise<{ text: string; searchQuery: string | null; error: string | null }> => {
    const { imageBase64, mimeType, question, locale } = data;
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return {
        text: locale === "sv"
          ? "Bildanalys är inte aktiverad. Sätt ANTHROPIC_API_KEY i miljövariablerna."
          : "Image analysis is not enabled. Set ANTHROPIC_API_KEY in environment variables.",
        searchQuery: null,
        error: "no_key",
      };
    }

    const isSv = locale === "sv";
    const defaultQ = isSv
      ? "Vad är detta för komponent? Identifiera tillverkare och modell om möjligt, beskriv vad den gör och ge rekommendationer för ersättning eller relaterade produkter."
      : "What is this component? Identify manufacturer and model if possible, describe what it does, and give recommendations for replacement or related products.";

    const searchHint = isSv
      ? 'Inkludera i slutet av ditt svar ett JSON-block med denna exakta form (på en rad): <search>{"query":"sökterm","category":"slug eller null"}</search>'
      : 'Include at the end of your response a JSON block in this exact form (one line): <search>{"query":"search term","category":"slug or null"}</search>';
    const userPrompt = (question?.trim() || defaultQ) + "\n\n" + searchHint;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5",
          max_tokens: 700,
          system: isSv
            ? "Du är en expert på industriell automation och hjälper B2B-kunder att identifiera komponenter och hitta lösningar. Svara alltid på svenska."
            : "You are an industrial automation expert helping B2B customers identify components and find solutions.",
          messages: [
            // Previous text exchanges for context
            ...(data.history ?? []).slice(-4).map(h => ({
              role: h.role,
              content: h.content,
            })),
            // Current message with image
            {
              role: "user",
              content: [
                { type: "image", source: { type: "base64", media_type: mimeType, data: imageBase64 } },
                { type: "text", text: userPrompt },
              ],
            },
          ],
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        console.error("Anthropic vision error:", errText);
        const felkod = `api_${res.status}:${anthropicFeltyp(errText)}`;
        return {
          text: isSv ? "Bildanalys misslyckades. Försök igen." : "Image analysis failed. Please try again.",
          searchQuery: null,
          error: felkod,
        };
      }

      const result = await res.json() as { content: Array<{ type: string; text: string }> };
      const raw = result.content?.[0]?.text ?? "";

      // Extract the search hint
      const searchMatch = raw.match(/<search>([\s\S]*?)<\/search>/);
      let searchQuery: string | null = null;
      if (searchMatch) {
        try {
          const hint = JSON.parse(searchMatch[1]);
          searchQuery = hint.query ?? null;
        } catch { /* ignore */ }
      }

      // Clean the response text
      const cleanText = raw.replace(/<search>[\s\S]*?<\/search>/g, "").trim();

      return { text: cleanText, searchQuery, error: null };
    } catch (err) {
      console.error("aiVisionChat error:", err);
      return {
        text: isSv ? "Bildanalys misslyckades. Kontrollera anslutningen." : "Image analysis failed. Check your connection.",
        searchQuery: null,
        error: String(err),
      };
    }
  });

/**
 * Läser typskylten på ett foto -- tillverkare och koder, bara det som står där.
 *
 * Ersättningsflödet (/replace) slår sedan upp koden mot katalogen och
 * orderkodsläsaren. Modellen ska alltså inte identifiera produkten eller
 * föreslå något; en gissad kod som ser rimlig ut är värre än ingen kod.
 */
export const aiLasTypskylt = createServerFn({ method: "POST" })
  .inputValidator((d: { imageBase64: string; mimeType: string }) => d)
  .handler(async ({ data }): Promise<{ koder: string[]; tillverkare: string | null; fel: string | null }> => {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return { koder: [], tillverkare: null, fel: "no_key" };
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({
          model: "claude-haiku-4-5",
          max_tokens: 300,
          system: "You read nameplates and labels on industrial components. Report only text that is actually printed and legible. Never guess, complete or correct a code.",
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: data.mimeType, data: data.imageBase64 } },
              { type: "text", text: 'Read the nameplate. Return ONLY JSON: {"manufacturer": string or null, "codes": [part numbers and type codes exactly as printed, most specific first]}. If nothing is legible, return {"manufacturer": null, "codes": []}.' },
            ],
          }],
        }),
      });
      if (!res.ok) {
        // Statuskod och feltyp tillbaka till webbläsaren: inga hemligheter, men
        // utan dem går ett fel hos Anthropic (nyckel, saldo, modell) inte att
        // skilja från ett fel i koden utan Cloudflares loggar.
        const kropp = await res.text();
        console.error("aiLasTypskylt:", res.status, kropp);
        return { koder: [], tillverkare: null, fel: `api_${res.status}:${anthropicFeltyp(kropp)}` };
      }
      const svar = await res.json() as { content?: Array<{ text?: string }> };
      const text = svar.content?.[0]?.text ?? "";
      const json = /\{[\s\S]*\}/.exec(text)?.[0];
      const tolkat = json ? JSON.parse(json) as { manufacturer?: unknown; codes?: unknown } : {};
      const koder = Array.isArray(tolkat.codes)
        ? tolkat.codes.filter((c): c is string => typeof c === "string" && c.trim().length >= 3).map((c) => c.trim()).slice(0, 5)
        : [];
      return { koder, tillverkare: typeof tolkat.manufacturer === "string" ? tolkat.manufacturer : null, fel: null };
    } catch (err) {
      console.error("aiLasTypskylt:", err);
      return { koder: [], tillverkare: null, fel: "parse_error" };
    }
  });

/** Anthropics feltyp och meddelande, kortat: "invalid_request_error: Your credit balance is too low…". */
function anthropicFeltyp(kropp: string): string {
  try {
    const e = (JSON.parse(kropp) as { error?: { type?: string; message?: string } }).error;
    return `${e?.type ?? "okänt"}: ${(e?.message ?? "").slice(0, 120)}`;
  } catch {
    return "okänt svar";
  }
}
