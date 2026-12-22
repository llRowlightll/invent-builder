/**
 * Priset på inköpslistan.
 *
 * Kunden ska se vad varorna kostar innan hon beställer, och knappen ska kunna
 * säga "Beställ" i stället för "pris bekräftas först" när varje rad har ett
 * pris. Priserna kommer ur publika_priser (priser-hamta.ts); här finns bara
 * räkningen, så att proven klarar sig utan Supabase.
 *
 * En rad har pris bara om
 *   - artikeln har ett publikt pris som inte är ett "från"-pris för en serie, och
 *   - raden är katalogartikeln själv. En konfigurerad orderkod
 *     ("CP96SDB50-125C" under serieposten) är en annan vara än SKU:n och får
 *     inte seriens pris.
 *
 * Samma regel gäller i databasen när beställningen sparas (submit_rfq, migration
 * 20261214120000): där sätts radens pris på nytt ur katalogen, inte ur det
 * webbläsaren skickar.
 */
import { MOMS, type PubliktPris } from "./priser.ts";

export interface Korgrad {
  sku: string;
  qty: number;
  order_code?: string | null;
}

export interface RadSumma {
  /** Hela kronor exkl. moms per styck, eller null utan pris. */
  styck: number | null;
  /** styck × antal, eller null utan pris. */
  radpris: number | null;
}

export interface KorgSumma {
  rader: RadSumma[];
  /** Summan av raderna som har pris, exkl. moms och frakt. */
  varor: number;
  /** Antal rader utan pris. */
  utanPris: number;
  /** Listan har minst en rad och varje rad har pris. */
  allaHarPris: boolean;
}

/** Antalet som heltal, minst 1 -- samma som listan visar. */
function antal(qty: number): number {
  return Number.isFinite(qty) ? Math.max(1, Math.floor(qty)) : 1;
}

function arKatalograd(rad: Korgrad): boolean {
  const kod = (rad.order_code ?? "").trim();
  return kod === "" || kod.toUpperCase() === rad.sku.trim().toUpperCase();
}

export function summeraKorg(rader: Korgrad[], priser: Record<string, PubliktPris>): KorgSumma {
  const ut: RadSumma[] = rader.map((rad) => {
    const p = priser[rad.sku];
    if (!p || p.fran || !arKatalograd(rad)) return { styck: null, radpris: null };
    return { styck: p.pris, radpris: p.pris * antal(rad.qty) };
  });
  const utanPris = ut.filter((r) => r.styck == null).length;
  return {
    rader: ut,
    varor: ut.reduce((s, r) => s + (r.radpris ?? 0), 0),
    utanPris,
    allaHarPris: ut.length > 0 && utanPris === 0,
  };
}

/**
 * Standardfrakten (site_content 'frakt.standard', kronor exkl. moms). Tomt,
 * noll eller något som inte är ett rent tal ger null: då finns ingen
 * standardfrakt, och frakten anges i orderbekräftelsen. Vi ger aldrig fri frakt
 * (ägaren 2026-12-12), så 0 betyder "inte satt", inte "gratis". Visas i
 * inköpslistan och fylls i i orderverktyget; den sätts inte på beställningen
 * (se migration 20261214120000).
 */
export function tolkaFrakt(varde: string | null | undefined): number | null {
  const s = (varde ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/**
 * Moms på en summa exkl. moms (varor plus frakt), i hela kronor. Momsen räknas
 * på summan och "att betala" är summan plus momsen, så raderna går jämnt ut.
 */
export function momsSumma(exkl: number): { exkl: number; moms: number; inkl: number } {
  const moms = Math.round(exkl * MOMS);
  return { exkl, moms, inkl: exkl + moms };
}
