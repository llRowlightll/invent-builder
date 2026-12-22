import { oversatt, talsprak } from "./oversatt.ts";
/**
 * Kundens spårning: tolkning av orderns_resa (migration 20261112190000).
 * Ren logik utan IO, så att den kan provas (tests/orderresa.test.ts).
 */
type Sprak = string;

export interface ResaSteg { kod: string; klar: boolean; delvis?: boolean; tid: string | null }
export interface ResaRad {
  line_no: number; sku: string; name: string; qty: number; status: string; skickat: number;
  bekraftad_leverans: string | null;
}
export interface ResaForsandelse {
  id: string; nr: number | null; fraktbolag: string | null; sparningsnummer: string | null; url: string | null;
  skickad: string | null; beraknad: string | null; levererad: string | null; status: string;
  rader: { sku: string; name: string; qty: number }[] | null;
}
export interface Resa {
  order_number: string | null; skapad: string; status: string; avbruten: boolean; kund: string;
  ort: string | null; po_number: string | null; eta: string | null;
  eta_kalla: "levererad" | "fraktbolag" | "leverantor" | "uppskattning";
  steg: ResaSteg[]; rader: ResaRad[]; forsandelser: ResaForsandelse[];
}

export type AktuelltSteg = "mottagen" | "bestalld" | "bekraftad" | "delvis" | "skickad" | "levererad" | "avbruten";

/** Rubriken: det senaste steget som är klart (eller delvis skickat). */
export function aktuelltSteg(r: Resa): AktuelltSteg {
  if (r.avbruten) return "avbruten";
  const s = (kod: string) => r.steg.find((x) => x.kod === kod);
  if (s("levererad")?.klar) return "levererad";
  if (s("skickad")?.klar) return "skickad";
  if (s("skickad")?.delvis) return "delvis";
  if (s("bekraftad")?.klar) return "bekraftad";
  if (s("bestalld")?.klar) return "bestalld";
  return "mottagen";
}

/** Arbetsdagar från idag till datumet (lördag och söndag räknas inte). */
export function arbetsdagarTill(datum: string, idag: Date = new Date()): number {
  const mal = new Date(`${datum.slice(0, 10)}T12:00:00`);
  const d = new Date(idag.getFullYear(), idag.getMonth(), idag.getDate(), 12);
  let n = 0;
  while (d < mal) {
    d.setDate(d.getDate() + 1);
    const v = d.getDay();
    if (v !== 0 && v !== 6) n++;
  }
  return n;
}

/** "torsdag 20 november" och "om ca 3 arbetsdagar". null utan datum. */
export function etaText(r: Pick<Resa, "eta" | "eta_kalla">, sprak: Sprak, idag: Date = new Date()): { datum: string; om: string | null } | null {
  if (!r.eta) return null;
  const dt = new Date(`${r.eta.slice(0, 10)}T12:00:00`);
  const datum = dt.toLocaleDateString(talsprak(sprak), { weekday: "long", day: "numeric", month: "long" });
  const ca = r.eta_kalla === "uppskattning";
  if (r.eta_kalla === "levererad") return { datum, om: null };
  const n = arbetsdagarTill(r.eta, idag);
  const om = n <= 0
    ? (ca ? oversatt(sprak, "Uppskattat till idag", "Estimated today") : oversatt(sprak, "Idag", "Today"))
    : n === 1
      ? (ca ? oversatt(sprak, "Om ca 1 arbetsdag", "In about 1 working day") : oversatt(sprak, "Om 1 arbetsdag", "In 1 working day"))
      : (ca ? oversatt(sprak, "Om ca {0} arbetsdagar", "In about {0} working days", [n]) : oversatt(sprak, "Om {0} arbetsdagar", "In {0} working days", [n]));
  return { datum: ca ? `${oversatt(sprak, "ca ", "approx. ")}${datum}` : datum, om };
}

/** Chippen per artikel. */
export function radstatus(r: ResaRad, sprak: Sprak): { text: string; klass: string } {
  const datum = r.bekraftad_leverans
    ? new Date(`${r.bekraftad_leverans}T12:00:00`).toLocaleDateString(talsprak(sprak), { day: "numeric", month: "short" })
    : null;
  switch (r.status) {
    case "delivered": return { text: oversatt(sprak, "Levererad", "Delivered"), klass: "bg-success-surface text-success-deep" };
    case "shipped": return { text: oversatt(sprak, "På väg", "On its way"), klass: "bg-info-surface text-info" };
    case "acknowledged":
      if (r.skickat > 0) return { text: oversatt(sprak, "{0} av {1} på väg", "{0} of {1} on its way", [r.skickat, r.qty]), klass: "bg-info-surface text-info" };
      return { text: datum ? (oversatt(sprak, "Bekräftad · {0}", "Confirmed · {0}", [datum])) : (oversatt(sprak, "Bekräftad", "Confirmed")), klass: "bg-success-surface text-success-deep" };
    case "backordered": return { text: oversatt(sprak, "Restnoterad", "Backordered"), klass: "bg-warning-surface text-warning-deep" };
    case "cancelled": return { text: oversatt(sprak, "Struken", "Cancelled"), klass: "bg-muted text-muted-foreground" };
    case "returned": return { text: oversatt(sprak, "Returnerad", "Returned"), klass: "bg-muted text-muted-foreground" };
    case "ordered": return { text: oversatt(sprak, "Beställd", "Ordered"), klass: "bg-muted text-foreground" };
    default: return { text: oversatt(sprak, "Mottagen", "Received"), klass: "bg-muted text-foreground" };
  }
}
