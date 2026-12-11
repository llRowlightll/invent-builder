/**
 * Skyddet mot missbruk av rådgivaren (granskningen 2026-12-04).
 *
 * Funktionen är öppen för alla besökare och nyckeln ligger i sajtens kod, som
 * den måste. Utan gränser kunde ett skript tömma dagens Groq-kvot för alla, och
 * en text på flera megabyte gick rakt in i detektorernas reguljära uttryck.
 *
 * Två olika tak, med olika följd:
 *  - ANROP: alla anrop, också utan språkmodell. Över taket svarar vi 429.
 *  - AI: anrop som får använda språkmodellen. Över taket svarar motorn utan
 *    den, precis som när kvoten är slut: samma val och samma stycklista, men
 *    ingen skriven motivering. Ett kontor bakom en gemensam adress blir alltså
 *    aldrig utelåst.
 */

/** Alla anrop per besökare. Vår egen testsvit gör som mest 51 i minuten. */
export const ANROP_PER_MINUT = 120;

/**
 * Anrop med språkmodell per besökare. Ett besök är 3–5 anrop (frågor,
 * alternativ, stycklista). Groqs gratisnivå räcker till ett fåtal besök per
 * dygn för hela sajten, så en besökare får inte ta allt. Höj båda när Groq
 * uppgraderats.
 */
export const AI_PER_TIMME = 15;
export const AI_PER_DYGN = 30;

export const TAK = {
  /** Ett foto på ~3 MB som base64, plus resten. Bilden har ett eget tak. */
  kropp: 4_400_000,
  /** Egen text plus tre bildanalyser. */
  beskrivning: 8_000,
  /** Alla svar tillsammans, som JSON. */
  svar: 8_000,
  sku: 120,
  meddelanden: 20,
  /** Hela samtalet, alla meddelanden tillsammans. */
  samtal: 12_000,
} as const;

export interface Avvisning { status: 400 | 413; kod: string }

const FEL_TYP: Avvisning = { status: 400, kod: "bad_request" };
const FOR_LANG: Avvisning = { status: 413, kod: "description_too_long" };

const arObjekt = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const textEllerTomt = (v: unknown) => v === undefined || v === null || typeof v === "string";

/** null = släpp igenom. */
export function provaBegaran(body: unknown): Avvisning | null {
  if (!arObjekt(body)) return FEL_TYP;
  const { action, description, answers, messages, primarySku, contextQuery, locale, image } = body;
  if (![action, description, primarySku, contextQuery, locale, image].every(textEllerTomt)) return FEL_TYP;
  if (answers != null && !arObjekt(answers)) return FEL_TYP;
  if (messages != null && !Array.isArray(messages)) return FEL_TYP;

  const langd = (v: unknown) => typeof v === "string" ? v.length : 0;
  if (langd(description) > TAK.beskrivning || langd(contextQuery) > TAK.beskrivning) return FOR_LANG;
  if (answers != null && JSON.stringify(answers).length > TAK.svar) return FOR_LANG;
  if (langd(primarySku) > TAK.sku || langd(action) > TAK.sku || langd(locale) > TAK.sku) return FOR_LANG;
  if (Array.isArray(messages)) {
    if (messages.length > TAK.meddelanden) return FOR_LANG;
    if (messages.reduce((n: number, m) => n + (arObjekt(m) ? langd(m.content) : 0), 0) > TAK.samtal) return FOR_LANG;
  }
  return null;
}

/**
 * Samtalet som det får skickas till modellen: besökarens och assistentens
 * repliker. Rollen "system" är vår; kom den utifrån kunde vem som helst byta
 * ut instruktionerna och använda vår kvot till annat.
 */
export function samtalsmeddelanden(messages: unknown): Array<{ role: string; content: string }> {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter((m) => arObjekt(m) && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role as string, content: m.content as string }));
}
