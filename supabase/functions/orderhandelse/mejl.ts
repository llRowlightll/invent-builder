/**
 * Mejlen i orderns resa, utan IO: samma data som kundens spårningssida
 * (orderns_resa), en text per händelse och språk. Orden är desamma som på
 * spårningssidan (order.$orderId.tsx). Provas i groq-advisor/orderhandelse.test.ts.
 */
import { escapeHtml, safeHref } from "../_shared/html.ts";
import { knapp, mejlram, SITE } from "../_shared/mejlram.ts";
import { datumText, halsning, type Sprak } from "../_shared/sprak.ts";

export interface ResaSteg { kod: string; klar: boolean; delvis?: boolean; tid: string | null }
export interface ResaRad { line_no: number; sku: string; name: string; qty: number; status: string; skickat: number }
export interface ResaForsandelse {
  id: string; nr: number | null; fraktbolag: string | null; sparningsnummer: string | null; url: string | null;
  skickad: string | null; beraknad: string | null; levererad: string | null; status: string;
  rader: { sku: string; name: string; qty: number }[] | null;
}
export interface Resa {
  order_number: string | null; status: string; avbruten: boolean; kund: string; po_number: string | null;
  eta: string | null; eta_kalla: string; steg: ResaSteg[]; rader: ResaRad[]; forsandelser: ResaForsandelse[];
}

export type Handelse = "mottagen" | "bekraftad" | "skickad" | "levererad";

const FRAKTBOLAG: Record<string, string> = {
  postnord: "PostNord", dhl: "DHL", schenker: "DB Schenker", bring: "Bring", ups: "UPS", fedex: "FedEx", dsv: "DSV",
};

const TEXTER = {
  sv: {
    steg: { mottagen: "Mottagen", bestalld: "Beställd", bekraftad: "Bekräftad", skickad: "På väg", levererad: "Levererad" },
    eta: "Beräknad leverans", ca: "ca ", folj: "Följ ordern", foljHela: "Följ hela ordern", oc: "Visa orderbekräftelsen",
    spara: "Spåra paketet", innehall: "I paketet:", fraktbolag: "Fraktbolag",
    mottagen: (nr: string) => `Vi har tagit emot din beställning ${nr}`, tack: "Tack!",
    mottagenText: "Vi beställer nu hos tillverkaren och hör av oss när den bekräftat leveransdagen.",
    bekraftad: (nr: string) => `Din order ${nr} är bekräftad`, leverans: "leverans",
    bekraftadText: "Tillverkaren har bekräftat ordern. Du får ett mejl med spårningsnummer när den skickas.",
    skickad: (nr: string) => `Din order ${nr} är på väg`,
    del: (n: number, av: number | null) => ` (försändelse ${n}${av ? ` av ${av}` : ""})`,
    levererad: (nr: string) => `Din order ${nr} är levererad`,
    levereradText: ["Tack för beställningen. Fakturan kommer separat.", "Är något fel eller saknas? Svara på det här mejlet så löser vi det."],
  },
  en: {
    steg: { mottagen: "Received", bestalld: "Ordered", bekraftad: "Confirmed", skickad: "On its way", levererad: "Delivered" },
    eta: "Estimated delivery", ca: "approx. ", folj: "Track the order", foljHela: "Track the whole order", oc: "View the order confirmation",
    spara: "Track the parcel", innehall: "In the parcel:", fraktbolag: "Carrier",
    mottagen: (nr) => `We have received your order ${nr}`, tack: "Thank you!",
    mottagenText: "We are now ordering from the manufacturer and will let you know when the delivery date is confirmed.",
    bekraftad: (nr) => `Your order ${nr} is confirmed`, leverans: "delivery",
    bekraftadText: "The manufacturer has confirmed the order. You will get an email with the tracking number when it ships.",
    skickad: (nr) => `Your order ${nr} is on its way`,
    del: (n, av) => ` (shipment ${n}${av ? ` of ${av}` : ""})`,
    levererad: (nr) => `Your order ${nr} has been delivered`,
    levereradText: ["Thank you for your order. The invoice follows separately.", "Is something wrong or missing? Reply to this email and we will sort it out."],
  },
  de: {
    steg: { mottagen: "Eingegangen", bestalld: "Bestellt", bekraftad: "Bestätigt", skickad: "Unterwegs", levererad: "Geliefert" },
    eta: "Voraussichtliche Lieferung", ca: "ca. ", folj: "Auftrag verfolgen", foljHela: "Gesamten Auftrag verfolgen", oc: "Auftragsbestätigung anzeigen",
    spara: "Paket verfolgen", innehall: "Im Paket:", fraktbolag: "Paketdienst",
    mottagen: (nr) => `Wir haben Ihre Bestellung erhalten: ${nr}`, tack: "Vielen Dank!",
    mottagenText: "Wir bestellen jetzt beim Hersteller und melden uns, sobald der Liefertermin bestätigt ist.",
    bekraftad: (nr) => `Ihr Auftrag ${nr} ist bestätigt`, leverans: "Lieferung",
    bekraftadText: "Der Hersteller hat den Auftrag bestätigt. Beim Versand erhalten Sie eine E-Mail mit der Sendungsnummer.",
    skickad: (nr) => `Ihr Auftrag ${nr} ist unterwegs`,
    del: (n, av) => ` (Sendung ${n}${av ? ` von ${av}` : ""})`,
    levererad: (nr) => `Ihr Auftrag ${nr} wurde geliefert`,
    levereradText: ["Vielen Dank für Ihre Bestellung. Die Rechnung folgt separat.", "Stimmt etwas nicht oder fehlt etwas? Antworten Sie auf diese E-Mail, wir kümmern uns darum."],
  },
  es: {
    steg: { mottagen: "Recibido", bestalld: "Pedido", bekraftad: "Confirmado", skickad: "En camino", levererad: "Entregado" },
    eta: "Entrega estimada", ca: "aprox. ", folj: "Seguir el pedido", foljHela: "Seguir todo el pedido", oc: "Ver la confirmación del pedido",
    spara: "Seguir el paquete", innehall: "En el paquete:", fraktbolag: "Transportista",
    mottagen: (nr) => `Hemos recibido su pedido ${nr}`, tack: "¡Gracias!",
    mottagenText: "Estamos haciendo el pedido al fabricante y le avisaremos cuando confirme la fecha de entrega.",
    bekraftad: (nr) => `Su pedido ${nr} está confirmado`, leverans: "entrega",
    bekraftadText: "El fabricante ha confirmado el pedido. Recibirá un correo con el número de seguimiento cuando se envíe.",
    skickad: (nr) => `Su pedido ${nr} está en camino`,
    del: (n, av) => ` (envío ${n}${av ? ` de ${av}` : ""})`,
    levererad: (nr) => `Su pedido ${nr} ha sido entregado`,
    levereradText: ["Gracias por su pedido. La factura llegará por separado.", "¿Hay algún error o falta algo? Responda a este correo y lo solucionaremos."],
  },
} satisfies Record<Sprak, Texter>;
interface Texter {
  steg: Record<string, string>; eta: string; ca: string; folj: string; foljHela: string; oc: string; spara: string;
  innehall: string; fraktbolag: string; mottagen: (nr: string) => string; tack: string; mottagenText: string;
  bekraftad: (nr: string) => string; leverans: string; bekraftadText: string; skickad: (nr: string) => string;
  del: (n: number, av: number | null) => string; levererad: (nr: string) => string; levereradText: string[];
}

function steg(r: Resa, kod: string): ResaSteg | undefined {
  return r.steg.find((s) => s.kod === kod);
}

/** Ska händelsen mejlas nu? Läser det som faktiskt hänt, inte vad anroparen säger. */
export function borSkickas(r: Resa, h: Handelse, shipmentId: string | null): boolean {
  if (r.avbruten) return false;
  if (h === "mottagen") return true;
  if (h === "bekraftad") return Boolean(steg(r, "bekraftad")?.klar);
  if (h === "levererad") return Boolean(steg(r, "levererad")?.klar);
  return Boolean(shipmentId && r.forsandelser.some((f) => f.id === shipmentId));
}

export function idempotensnyckel(orderId: string, h: Handelse, shipmentId: string | null): string {
  return h === "skickad" ? `resa:${orderId}:skickad:${shipmentId}` : `resa:${orderId}:${h}`;
}

/** Stegraden överst, som i en leveransapp. */
function stegrad(r: Resa, t: Texter) {
  const celler = r.steg.map((s) => {
    const farg = s.klar ? "#16a34a" : s.delvis ? "#f59e0b" : "#cbd5e1";
    return `<td align="center" style="font-size:11px;color:${s.klar || s.delvis ? "#1e293b" : "#64748b"};padding:0 2px;">
      <div style="height:6px;border-radius:3px;background:${farg};margin-bottom:6px;"></div>${t.steg[s.kod] ?? escapeHtml(s.kod)}</td>`;
  }).join("");
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;"><tr>${celler}</tr></table>`;
}

function etaRad(r: Resa, t: Texter, sprak: Sprak) {
  if (!r.eta || r.eta_kalla === "levererad") return "";
  return `<p style="margin:0 0 18px;padding:12px 16px;background:#f0f9ff;border-radius:8px;">
    <span style="font-size:12px;color:#0369a1;font-weight:600;">${t.eta}</span><br>
    <strong style="font-size:18px;">${r.eta_kalla === "uppskattning" ? t.ca : ""}${escapeHtml(datumText(r.eta, sprak))}</strong></p>`;
}

function lista(rader: { sku: string; name: string; qty: number }[]) {
  return `<ul style="margin:0 0 20px;padding-left:18px;font-size:14px;">${rader.map((x) =>
    `<li>${escapeHtml(String(x.qty))} × ${escapeHtml(x.sku)} <span style="color:#64748b;">${escapeHtml(x.name)}</span></li>`).join("")}</ul>`;
}

export function byggMejl(r: Resa, h: Handelse, orderId: string, shipmentId: string | null, sprak: Sprak = "sv"): { amne: string; html: string } {
  const t: Texter = TEXTER[sprak];
  const nr = r.order_number ?? orderId.slice(0, 8).toUpperCase();
  const resaUrl = `${SITE}/${sprak}/order/${orderId}`;
  const folj = `<p style="margin:0 0 10px;">${knapp(resaUrl, t.folj)}</p>`;
  const mejl = (amne: string, rubrik: string, innehall: string) => ({
    amne,
    html: mejlram(`<p style="margin:0 0 6px;color:#64748b;">${escapeHtml(halsning(r.kund ?? "", sprak))}</p>
      <h1 style="margin:0 0 14px;font-size:21px;">${escapeHtml(rubrik)}</h1>${stegrad(r, t)}${innehall}`, sprak),
  });

  if (h === "mottagen") {
    return mejl(t.mottagen(nr), `${t.tack} ${t.mottagen(nr)}`, `${etaRad(r, t, sprak)}
      <p style="margin:0 0 10px;">${t.mottagenText}</p>${lista(r.rader)}${folj}
      <p style="margin:0;font-size:13px;"><a href="${SITE}/${sprak}/oc/${orderId}" style="color:#1d3a6e;">${t.oc}</a></p>`);
  }

  if (h === "bekraftad") {
    return mejl(`${t.bekraftad(nr)}${r.eta ? ` – ${t.leverans} ${datumText(r.eta, sprak)}` : ""}`, t.bekraftad(nr),
      `${etaRad(r, t, sprak)}<p style="margin:0 0 20px;">${t.bekraftadText}</p>${folj}`);
  }

  if (h === "skickad") {
    const f = r.forsandelser.find((x) => x.id === shipmentId)!;
    const antal = r.forsandelser.length;
    const allt = Boolean(steg(r, "skickad")?.klar);
    const rubrik = `${t.skickad(nr)}${!allt || antal > 1 ? t.del(f.nr ?? antal, allt ? antal : null) : ""}`;
    const sparUrl = safeHref(f.url);
    return mejl(rubrik, rubrik, `
      <p style="margin:0 0 18px;padding:12px 16px;background:#f0fdf4;border-radius:8px;">
        <span style="font-size:12px;color:#166534;font-weight:600;">${FRAKTBOLAG[(f.fraktbolag ?? "").toLowerCase()] ?? t.fraktbolag}</span><br>
        <strong style="font-size:18px;font-family:monospace;">${escapeHtml(f.sparningsnummer ?? "")}</strong>
        ${f.beraknad ? `<br><span style="font-size:14px;">${t.eta}: <strong>${escapeHtml(datumText(f.beraknad, sprak))}</strong></span>` : ""}
      </p>
      ${f.rader?.length ? `<p style="margin:0 0 4px;font-size:13px;color:#64748b;">${t.innehall}</p>${lista(f.rader)}` : ""}
      ${sparUrl ? `<p style="margin:0 0 4px;">${knapp(escapeHtml(sparUrl), t.spara)}</p>` : ""}<p style="margin:0;"><a href="${resaUrl}" style="color:#1d3a6e;font-size:14px;">${t.foljHela}</a></p>`);
  }

  return mejl(t.levererad(nr), t.levererad(nr), `
    <p style="margin:0 0 12px;">${t.levereradText[0]}</p>
    <p style="margin:0 0 20px;">${t.levereradText[1]}</p>${folj}`);
}
