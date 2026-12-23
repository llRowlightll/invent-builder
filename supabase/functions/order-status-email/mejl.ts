/**
 * Statusmejlet till kunden: offert, order, faktura och reklamation. Utan IO.
 * Provas i groq-advisor/kundmejl.test.ts.
 *
 * "Skickad" och "levererad" finns inte här: de mejlas av orderhandelse, per
 * försändelse och med spårningslänk.
 */
import { escapeHtml, safeHref } from "../_shared/html.ts";
import { knapp, mejlram, SITE } from "../_shared/mejlram.ts";
import { datumText, halsning, pengar, type Sprak } from "../_shared/sprak.ts";

export type Status =
  | "quoted" | "accepted" | "rejected"
  | "confirmed" | "picking" | "invoiced" | "paid" | "cancelled"
  | "claim_open" | "claim_in_review" | "claim_resolved" | "claim_closed";

export interface Statusdata {
  /** Radens id: rfq, order eller reklamation. */
  id: string;
  namn: string;
  status: Status;
  po?: string | null;
  /** Ordern som en accepterad offert blev, eller ordern själv. */
  orderId?: string | null;
  offertbelopp?: number | null;
  valuta?: string | null;
  /** En beställning har ingen offert att acceptera. */
  bestallning?: boolean;
  /**
   * Offerten hann lämnas innan den avböjdes. Då säger mejlet bara att den är
   * avböjd: raden visar inte om det var kunden eller vi som gjorde det.
   */
  offertLamnad?: boolean;
  fakturanummer?: string | null;
  fakturaUrl?: string | null;
  forfaller?: string | null;
  attBetala?: number | null;
  arendetitel?: string | null;
  /**
   * Reklamationens svar TILL KUNDEN (claims.resolution_note). Den interna
   * anteckningen, admin_note, får aldrig hit.
   */
  svarstext?: string | null;
}

const EMOJI: Record<Status, string> = {
  quoted: "📋", accepted: "✅", rejected: "❌", confirmed: "✅", picking: "📦", invoiced: "🧾", paid: "💚", cancelled: "❌",
  claim_open: "📩", claim_in_review: "🔍", claim_resolved: "✅", claim_closed: "📁",
};

type Nyckel = Status | "avbojd";
interface Texter {
  /** Rubrik och brödtext per status. */
  s: Record<Nyckel, [rubrik: string, text: string]>;
  referens: string; po: string; belopp: string; giltig: string; seOfferten: string; folj: string; oc: string; mejlSen: string;
  fakturanr: string; forfaller: string; attBetala: string; faktura: string; svar: string;
}

const TEXTER: Record<Sprak, Texter> = {
  sv: {
    s: {
      quoted: ["Din offert är klar", "Vi har gått igenom din förfrågan och lämnar här en offert."],
      accepted: ["Tack, du har accepterat offerten", "Vi bekräftar ordern och återkommer med leveransinformation."],
      rejected: ["Vi kan tyvärr inte lämna offert", "Vi har gått igenom din förfrågan men kan inte lämna offert på den här gången. Hör av dig om du vill att vi letar efter ett alternativ."],
      avbojd: ["Offerten är avböjd", "Ingen order läggs. Hör av dig om du vill ha ett nytt förslag."],
      confirmed: ["Din order är bekräftad", "Vi förbereder leveransen."],
      picking: ["Din order packas", "Vi hör av oss när den är skickad."],
      invoiced: ["Din faktura är skickad", "Här är uppgifterna om fakturan."],
      paid: ["Vi har tagit emot din betalning", "Tack!"],
      cancelled: ["Din order är avbruten", "Kontakta oss om du har frågor."],
      claim_open: ["Vi har tagit emot din reklamation", "Vi har registrerat ditt ärende och återkommer så snart vi gått igenom det."],
      claim_in_review: ["Ditt ärende granskas", "Vi har börjat titta på ditt ärende. Du hör från oss när vi vet mer."],
      claim_resolved: ["Ditt ärende är löst", "Vi har hanterat din reklamation."],
      claim_closed: ["Ditt ärende är avslutat", "Svara på det här mejlet om du vill ta upp det igen."],
    },
    referens: "Referens", po: "Ditt PO-nummer", belopp: "Offertbelopp inkl. moms och frakt",
    giltig: "Offerten är giltig i 30 dagar. Öppna den för att se alla rader och acceptera.", seOfferten: "Se och acceptera offerten",
    folj: "🚚 Följ ordern", oc: "📄 Visa orderbekräftelsen", mejlSen: "Du får ett mejl när tillverkaren bekräftat leveransdagen och när paketet skickas.",
    fakturanr: "Fakturanummer", forfaller: "Förfallodatum", attBetala: "Att betala inkl. moms", faktura: "📄 Ladda ned fakturan", svar: "Vårt svar",
  },
  en: {
    s: {
      quoted: ["Your quote is ready", "We have reviewed your request and are pleased to send you a quote."],
      accepted: ["Thank you, you have accepted the quote", "We will confirm the order and get back to you with delivery information."],
      rejected: ["We are unable to provide a quote", "We have reviewed your request but cannot quote it this time. Get in touch if you would like us to look for an alternative."],
      avbojd: ["The quote has been declined", "No order will be placed. Get in touch if you would like a new proposal."],
      confirmed: ["Your order is confirmed", "We are preparing the delivery."],
      picking: ["Your order is being packed", "We will let you know when it ships."],
      invoiced: ["Your invoice has been sent", "Here are the invoice details."],
      paid: ["We have received your payment", "Thank you!"],
      cancelled: ["Your order has been cancelled", "Contact us if you have questions."],
      claim_open: ["We have received your claim", "We have registered your case and will get back to you as soon as we have reviewed it."],
      claim_in_review: ["Your case is being reviewed", "We have started looking into your case. You will hear from us when we know more."],
      claim_resolved: ["Your case is resolved", "We have handled your claim."],
      claim_closed: ["Your case is closed", "Reply to this email if you want to reopen it."],
    },
    referens: "Reference", po: "Your PO number", belopp: "Quote total incl. freight and any VAT",
    giltig: "The quote is valid for 30 days. Open it to see every line and accept.", seOfferten: "View and accept the quote",
    folj: "🚚 Track the order", oc: "📄 View the order confirmation", mejlSen: "You will get an email when the manufacturer has confirmed the delivery date and when the parcel ships.",
    fakturanr: "Invoice number", forfaller: "Due date", attBetala: "Amount due incl. any VAT", faktura: "📄 Download the invoice", svar: "Our reply",
  },
  de: {
    s: {
      quoted: ["Ihr Angebot liegt vor", "Wir haben Ihre Anfrage geprüft und senden Ihnen hiermit unser Angebot."],
      accepted: ["Vielen Dank, Sie haben das Angebot angenommen", "Wir bestätigen den Auftrag und melden uns mit den Lieferinformationen."],
      rejected: ["Wir können leider kein Angebot abgeben", "Wir haben Ihre Anfrage geprüft, können dieses Mal aber kein Angebot abgeben. Melden Sie sich, wenn wir nach einer Alternative suchen sollen."],
      avbojd: ["Das Angebot wurde abgelehnt", "Es wird kein Auftrag angelegt. Melden Sie sich, wenn Sie einen neuen Vorschlag wünschen."],
      confirmed: ["Ihr Auftrag ist bestätigt", "Wir bereiten die Lieferung vor."],
      picking: ["Ihr Auftrag wird verpackt", "Wir melden uns, sobald er versandt ist."],
      invoiced: ["Ihre Rechnung wurde versandt", "Hier finden Sie die Angaben zur Rechnung."],
      paid: ["Wir haben Ihre Zahlung erhalten", "Vielen Dank!"],
      cancelled: ["Ihr Auftrag wurde storniert", "Kontaktieren Sie uns bei Fragen."],
      claim_open: ["Wir haben Ihre Reklamation erhalten", "Wir haben Ihren Fall erfasst und melden uns, sobald wir ihn geprüft haben."],
      claim_in_review: ["Ihr Fall wird geprüft", "Wir haben mit der Prüfung begonnen und melden uns, sobald wir mehr wissen."],
      claim_resolved: ["Ihr Fall ist gelöst", "Wir haben Ihre Reklamation bearbeitet."],
      claim_closed: ["Ihr Fall ist abgeschlossen", "Antworten Sie auf diese E-Mail, wenn Sie ihn wieder aufnehmen möchten."],
    },
    referens: "Referenz", po: "Ihre Bestellnummer", belopp: "Angebotssumme inkl. Fracht und ggf. MwSt.",
    giltig: "Das Angebot gilt 30 Tage. Öffnen Sie es, um alle Positionen zu sehen und es anzunehmen.", seOfferten: "Angebot ansehen und annehmen",
    folj: "🚚 Auftrag verfolgen", oc: "📄 Auftragsbestätigung anzeigen", mejlSen: "Sie erhalten eine E-Mail, sobald der Hersteller den Liefertermin bestätigt hat und wenn das Paket versandt wird.",
    fakturanr: "Rechnungsnummer", forfaller: "Fällig am", attBetala: "Zu zahlen inkl. ggf. MwSt.", faktura: "📄 Rechnung herunterladen", svar: "Unsere Antwort",
  },
  es: {
    s: {
      quoted: ["Su oferta está lista", "Hemos revisado su solicitud y le enviamos nuestra oferta."],
      accepted: ["Gracias, ha aceptado la oferta", "Confirmaremos el pedido y le enviaremos la información de entrega."],
      rejected: ["Lamentablemente no podemos presentar una oferta", "Hemos revisado su solicitud, pero esta vez no podemos presentar una oferta. Escríbanos si desea que busquemos una alternativa."],
      avbojd: ["La oferta ha sido rechazada", "No se realizará ningún pedido. Escríbanos si desea una nueva propuesta."],
      confirmed: ["Su pedido está confirmado", "Estamos preparando la entrega."],
      picking: ["Estamos preparando su paquete", "Le avisaremos cuando se envíe."],
      invoiced: ["Su factura ha sido enviada", "Estos son los datos de la factura."],
      paid: ["Hemos recibido su pago", "¡Gracias!"],
      cancelled: ["Su pedido ha sido cancelado", "Contáctenos si tiene preguntas."],
      claim_open: ["Hemos recibido su reclamación", "Hemos registrado su caso y le responderemos en cuanto lo hayamos revisado."],
      claim_in_review: ["Estamos revisando su caso", "Hemos empezado a revisar su caso. Le informaremos cuando sepamos más."],
      claim_resolved: ["Su caso está resuelto", "Hemos tramitado su reclamación."],
      claim_closed: ["Su caso está cerrado", "Responda a este correo si desea reabrirlo."],
    },
    referens: "Referencia", po: "Su número de pedido", belopp: "Importe de la oferta con transporte e IVA, si procede",
    giltig: "La oferta es válida durante 30 días. Ábrala para ver todas las líneas y aceptarla.", seOfferten: "Ver y aceptar la oferta",
    folj: "🚚 Seguir el pedido", oc: "📄 Ver la confirmación del pedido", mejlSen: "Recibirá un correo cuando el fabricante confirme la fecha de entrega y cuando se envíe el paquete.",
    fakturanr: "Número de factura", forfaller: "Vencimiento", attBetala: "Importe a pagar con IVA, si procede", faktura: "📄 Descargar la factura", svar: "Nuestra respuesta",
  },
};

const ruta = (innehall: string) =>
  `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:16px 20px;margin:0 0 20px;">${innehall}</div>`;

function extra(d: Statusdata, t: Texter, sprak: Sprak): string {
  if (d.status.startsWith("claim_")) {
    return d.svarstext ? ruta(`<p style="margin:0 0 6px;font-size:13px;color:#64748b;font-weight:600;">${t.svar}</p>
      <p style="margin:0;font-size:14px;white-space:pre-wrap;">${escapeHtml(d.svarstext)}</p>`) : "";
  }
  const ocKnapp = d.orderId ? knapp(`${SITE}/${sprak}/oc/${d.orderId}`, t.oc, "#1e293b") : "";
  if (d.status === "quoted" && d.offertbelopp) {
    return ruta(`<p style="margin:0 0 4px;font-size:13px;color:#0369a1;font-weight:600;">${t.belopp}</p>
      <p style="margin:0;font-size:26px;font-weight:700;">${escapeHtml(pengar(d.offertbelopp, d.valuta, sprak))}</p>`) +
      (d.bestallning ? "" : `<p style="margin:0 0 14px;">${t.giltig}</p><p style="margin:0;">${knapp(`${SITE}/${sprak}/offert/${d.id}`, t.seOfferten)}</p>`);
  }
  if (d.status === "accepted" && d.orderId) {
    return `<p style="margin:0 0 10px;">${knapp(`${SITE}/${sprak}/order/${d.orderId}`, t.folj)}${ocKnapp}</p>
      <p style="margin:0;font-size:13px;color:#64748b;">${t.mejlSen}</p>`;
  }
  if (d.status === "invoiced" || d.status === "confirmed") {
    const rad = (etikett: string, varde: string) => `<tr><td style="font-size:13px;color:#64748b;padding:3px 16px 3px 0;">${etikett}</td><td style="font-size:14px;font-weight:600;">${escapeHtml(varde)}</td></tr>`;
    const rader = [
      d.fakturanummer ? rad(t.fakturanr, d.fakturanummer) : "",
      d.forfaller ? rad(t.forfaller, datumText(d.forfaller, sprak)) : "",
      d.attBetala ? rad(t.attBetala, pengar(d.attBetala, d.valuta, sprak)) : "",
    ].join("");
    const faktura = safeHref(d.fakturaUrl);
    return `${rader ? ruta(`<table cellpadding="0" cellspacing="0">${rader}</table>`) : ""}<p style="margin:0;">${faktura ? knapp(escapeHtml(faktura), t.faktura, "#1e293b") : ocKnapp}</p>`;
  }
  return "";
}

export function statusmejl(d: Statusdata, sprak: Sprak): { amne: string; html: string } {
  const t = TEXTER[sprak];
  const [rubrik, text] = t.s[d.status === "rejected" && d.offertLamnad ? "avbojd" : d.status];
  const ref = d.id.slice(0, 8).toUpperCase();
  return {
    // Ämnesraden är inte HTML, men en radbrytning hör inte hemma i den.
    amne: `${EMOJI[d.status]} ${rubrik} #${ref}${d.arendetitel ? ` – ${d.arendetitel}` : ""}`.replace(/\s+/g, " "),
    html: mejlram(`<div style="font-size:30px;margin-bottom:8px;">${EMOJI[d.status]}</div>
      <p style="margin:0 0 6px;color:#64748b;">${escapeHtml(halsning(d.namn, sprak))}</p>
      <h1 style="margin:0 0 10px;font-size:21px;">${rubrik}</h1>
      <p style="margin:0 0 16px;">${text}</p>
      <p style="margin:0 0 20px;font-size:13px;color:#64748b;">${t.referens} <strong style="font-family:monospace;color:#1e293b;">#${ref}</strong>${
      d.po ? ` · ${t.po} <strong style="font-family:monospace;color:#1e293b;">${escapeHtml(d.po)}</strong>` : ""}</p>
      ${extra(d, t, sprak)}`, sprak),
  };
}
