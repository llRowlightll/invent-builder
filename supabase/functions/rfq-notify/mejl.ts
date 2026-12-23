/**
 * Kvittot till kunden och notisen till ägaren när en förfrågan eller
 * beställning kommit in. Utan IO. Provas i groq-advisor/kundmejl.test.ts.
 *
 * Allt som kommer från formuläret tvättas: vem som helst kan skicka det, och
 * mejlet går ut med Maskinvals avsändare.
 */
import { escapeHtml } from "../_shared/html.ts";
import { knapp, mejlram, SITE } from "../_shared/mejlram.ts";
import { halsning, pengar, type Sprak } from "../_shared/sprak.ts";

export interface Rad { sku: string; namn: string; antal: number; pris: number | null }
export interface Forfragan {
  id: string; namn: string; epost: string; telefon: string | null; foretag: string | null; po: string | null;
  meddelande: string;
  /**
   * Vad kunden faktiskt bad om. Utan den fick den som bett om en offert en
   * "orderbekräftelse" med faktura och 30 dagars betalningsvillkor, fast ingen
   * order fanns.
   */
  avsikt: "quote" | "order";
  rader: Rad[];
}

interface Avsikt { amne: string; rubrik: string; intro: string; lista: string; steg: string[] }
interface Texter {
  referens: string; po: string; artikel: string; antal: string; summa: string;
  total: string; slutpris: string; nasta: string; order: Avsikt; quote: Avsikt;
}

const TEXTER: Record<Sprak, Texter> = {
  sv: {
    referens: "Referens", po: "Ditt PO-nummer", artikel: "Artikel", antal: "Antal", summa: "Summa",
    total: "Preliminärt totalpris exkl. moms och frakt", slutpris: "Slutpriset står i orderbekräftelsen.", nasta: "Nästa steg",
    order: {
      amne: "Vi har tagit emot din beställning", rubrik: "Tack för din beställning!", lista: "Din beställning",
      intro: "Vi har tagit emot din beställning och återkommer inom <strong>1–2 arbetsdagar</strong> med orderbekräftelse, pris och leveranstid.",
      steg: ["Vi kontrollerar lagret och bekräftar leveranstiden", "Du får en orderbekräftelse med exakt pris och leveransdatum",
        "Varorna skickas med DHL eller PostNord, och du får ett spårningsnummer", "Betalning mot faktura med 30 dagars betalningsvillkor efter kreditprövning, annars i förskott"],
    },
    quote: {
      amne: "Vi har tagit emot din offertförfrågan", rubrik: "Tack för din förfrågan!", lista: "Det du frågat om",
      intro: "Vi återkommer inom <strong>1–2 arbetsdagar</strong> med pris och leveranstid. <strong>Ingen order är lagd.</strong> Du bestämmer själv om du vill gå vidare när du fått offerten.",
      steg: ["Vi tar fram pris och leveranstid på det du frågat om", "Du får offerten via mejl, med giltighetstid", "Vill du beställa accepterar du offerten. Först då läggs ordern"],
    },
  },
  en: {
    referens: "Reference", po: "Your PO number", artikel: "Item", antal: "Qty", summa: "Amount",
    total: "Preliminary total excl. VAT and freight", slutpris: "The final price is stated in the order confirmation.", nasta: "Next steps",
    order: {
      amne: "We have received your order", rubrik: "Thank you for your order!", lista: "Your order",
      intro: "We have received your order and will reply within <strong>1–2 working days</strong> with an order confirmation, price and lead time.",
      steg: ["We check stock and confirm the lead time", "You receive an order confirmation with the exact price and delivery date",
        "The goods are shipped with DHL or PostNord, and you receive a tracking number", "Payment by invoice, 30 days net after a credit check, otherwise in advance"],
    },
    quote: {
      amne: "We have received your quote request", rubrik: "Thank you for your request!", lista: "What you asked about",
      intro: "We will reply within <strong>1–2 working days</strong> with price and lead time. <strong>No order has been placed.</strong> You decide whether to go ahead once you have the quote.",
      steg: ["We work out price and lead time for what you asked about", "You receive the quote by email, with its validity period", "If you want to order, you accept the quote. Only then is the order placed"],
    },
  },
  de: {
    referens: "Referenz", po: "Ihre Bestellnummer", artikel: "Artikel", antal: "Menge", summa: "Betrag",
    total: "Vorläufige Summe zzgl. MwSt. und Fracht", slutpris: "Der endgültige Preis steht in der Auftragsbestätigung.", nasta: "Nächste Schritte",
    order: {
      amne: "Wir haben Ihre Bestellung erhalten", rubrik: "Vielen Dank für Ihre Bestellung!", lista: "Ihre Bestellung",
      intro: "Wir haben Ihre Bestellung erhalten und melden uns innerhalb von <strong>1–2 Arbeitstagen</strong> mit Auftragsbestätigung, Preis und Lieferzeit.",
      steg: ["Wir prüfen den Bestand und bestätigen die Lieferzeit", "Sie erhalten eine Auftragsbestätigung mit genauem Preis und Liefertermin",
        "Der Versand erfolgt mit DHL oder PostNord, und Sie erhalten eine Sendungsnummer", "Zahlung auf Rechnung, 30 Tage netto nach Bonitätsprüfung, andernfalls per Vorkasse"],
    },
    quote: {
      amne: "Wir haben Ihre Angebotsanfrage erhalten", rubrik: "Vielen Dank für Ihre Anfrage!", lista: "Ihre Anfrage",
      intro: "Wir melden uns innerhalb von <strong>1–2 Arbeitstagen</strong> mit Preis und Lieferzeit. <strong>Es wurde keine Bestellung aufgegeben.</strong> Sie entscheiden, ob Sie bestellen möchten, sobald Ihnen das Angebot vorliegt.",
      steg: ["Wir ermitteln Preis und Lieferzeit für Ihre Anfrage", "Sie erhalten das Angebot per E-Mail, mit Gültigkeitsdauer", "Wenn Sie bestellen möchten, nehmen Sie das Angebot an. Erst dann wird der Auftrag erteilt"],
    },
  },
  es: {
    referens: "Referencia", po: "Su número de pedido", artikel: "Artículo", antal: "Cant.", summa: "Importe",
    total: "Total provisional sin IVA ni transporte", slutpris: "El precio final figura en la confirmación del pedido.", nasta: "Próximos pasos",
    order: {
      amne: "Hemos recibido su pedido", rubrik: "¡Gracias por su pedido!", lista: "Su pedido",
      intro: "Hemos recibido su pedido y le responderemos en <strong>1–2 días laborables</strong> con la confirmación, el precio y el plazo de entrega.",
      steg: ["Comprobamos las existencias y confirmamos el plazo de entrega", "Recibirá una confirmación del pedido con el precio exacto y la fecha de entrega",
        "La mercancía se envía con DHL o PostNord, y recibirá un número de seguimiento", "Pago con factura a 30 días tras la verificación de crédito; de lo contrario, por adelantado"],
    },
    quote: {
      amne: "Hemos recibido su solicitud de oferta", rubrik: "¡Gracias por su solicitud!", lista: "Lo que ha solicitado",
      intro: "Le responderemos en <strong>1–2 días laborables</strong> con el precio y el plazo de entrega. <strong>No se ha realizado ningún pedido.</strong> Usted decide si quiere continuar cuando tenga la oferta.",
      steg: ["Calculamos el precio y el plazo de entrega de lo que ha solicitado", "Recibirá la oferta por correo, con su plazo de validez", "Si desea hacer el pedido, acepte la oferta. Solo entonces se realiza el pedido"],
    },
  },
};

const ref = (id: string) => id.slice(0, 8).toUpperCase();
const enRad = (s: string) => s.replace(/\s+/g, " ").trim();

/** Artikelnumret över namnet: med en egen kolumn blev mejlet bredare än en mobil. */
function tabell(rader: Rad[], t: Texter, sprak: Sprak): string {
  if (!rader.length) return "";
  const th = (text: string, plats = "left") => `<th style="padding:10px 12px;text-align:${plats};font-size:12px;color:#64748b;font-weight:600;">${text}</th>`;
  return `<table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e2e8f0;border-radius:8px;border-collapse:collapse;margin:12px 0 16px;">
    <thead><tr style="background:#f8fafc;">${th(t.artikel)}${th(t.antal, "center")}${th(t.summa, "right")}</tr></thead>
    <tbody>${rader.map((r) => `<tr style="border-top:1px solid #f1f5f9;">
      <td style="padding:10px 12px;font-size:13px;"><strong style="font-family:monospace;font-size:12px;">${escapeHtml(r.sku)}</strong><br><span style="color:#64748b;">${escapeHtml(r.namn)}</span></td>
      <td style="padding:10px 12px;text-align:center;font-size:13px;">${r.antal}</td>
      <td style="padding:10px 12px;text-align:right;font-size:13px;white-space:nowrap;">${r.pris ? pengar(r.pris * r.antal, "SEK", sprak) : "–"}</td>
    </tr>`).join("")}</tbody></table>`;
}

const summa = (rader: Rad[]) => rader.reduce((s, r) => s + (r.pris ?? 0) * r.antal, 0);

export function kvittomejl(f: Forfragan, sprak: Sprak): { amne: string; html: string } {
  const t = TEXTER[sprak];
  const a = t[f.avsikt];
  const total = summa(f.rader);
  return {
    amne: `${a.amne} #${ref(f.id)}`,
    html: mejlram(`<p style="margin:0 0 6px;color:#64748b;">${escapeHtml(halsning(f.namn, sprak))}</p>
      <h1 style="margin:0 0 10px;font-size:21px;">${a.rubrik}</h1>
      <p style="margin:0 0 20px;">${a.intro}</p>
      <p style="margin:0 0 20px;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#64748b;">
        ${t.referens} <strong style="font-family:monospace;font-size:16px;color:#1e293b;">#${ref(f.id)}</strong>
        ${f.po ? `<br>${t.po} <strong style="font-family:monospace;color:#1e293b;">${escapeHtml(f.po)}</strong>` : ""}</p>
      <h2 style="margin:0;font-size:15px;">${a.lista}</h2>
      ${tabell(f.rader, t, sprak)}
      ${total ? `<p style="text-align:right;font-size:13px;margin:0 0 16px;color:#64748b;">${t.total}: <strong style="color:#1e293b;">${pengar(total, "SEK", sprak)}</strong><br>${t.slutpris}</p>` : ""}
      <h2 style="margin:20px 0 6px;font-size:15px;">${t.nasta}</h2>
      <ol style="margin:0;padding-left:20px;font-size:14px;line-height:1.7;">${a.steg.map((s) => `<li>${s}</li>`).join("")}</ol>`, sprak),
  };
}

const SPRAKNAMN: Record<Sprak, string> = { sv: "svenska", en: "engelska", de: "tyska", es: "spanska" };

/** Notisen till ägaren: alltid på svenska, och med språket kunden får sina mejl på. */
export function adminmejl(f: Forfragan, kundsprak: Sprak): { amne: string; html: string } {
  const sort = f.avsikt === "order" ? "beställning" : "offertförfrågan";
  const total = summa(f.rader);
  const falt: [string, string | null][] = [
    ["Referens", `#${ref(f.id)}`], ["Namn", f.namn], ["E-post", f.epost], ["Telefon", f.telefon], ["Företag", f.foretag],
    ["PO-nummer", f.po], ["Kundens språk", SPRAKNAMN[kundsprak]], ["Totalt exkl. moms och frakt", total ? pengar(total, "SEK", "sv") : null],
  ];
  return {
    amne: enRad(`🔔 Ny ${sort} #${ref(f.id)} — ${f.namn}`),
    html: mejlram(`<h1 style="margin:0 0 16px;font-size:18px;">🔔 Ny ${sort}</h1>
      <table cellpadding="0" cellspacing="4" style="margin-bottom:16px;">${falt.map(([k, v]) => `<tr>
        <td style="font-size:12px;color:#64748b;padding-right:16px;vertical-align:top;">${k}</td>
        <td style="font-size:13px;font-weight:500;overflow-wrap:anywhere;">${v ? escapeHtml(v) : "–"}</td></tr>`).join("")}</table>
      ${tabell(f.rader, TEXTER.sv, "sv")}
      ${f.meddelande ? `<p style="margin:0 0 16px;background:#fef9c3;border-radius:8px;padding:12px 16px;font-size:13px;white-space:pre-wrap;">${escapeHtml(f.meddelande)}</p>` : ""}
      ${knapp(`${SITE}/sv/admin/offert/${f.id}`, "Öppna i admin")}`, "sv"),
  };
}
