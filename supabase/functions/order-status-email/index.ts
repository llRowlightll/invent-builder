/**
 * order-status-email — skickas när en RFQ:s eller orders status ändras.
 * Kunden får ett kortfattat statusmejl med relevant info per status.
 *
 * SECURITY: verify_jwt is false — legitimately anonymous callers
 * (offert.$rfqId.tsx, rfq.$rfqId.tsx) fire this right after a customer
 * accepts/declines their own quote, with no session guaranteed at that
 * point. This used to trust the caller's ENTIRE payload — contact_email,
 * amounts, tracking numbers, even the invoice_url behind the "download
 * invoice" button — making it a full open relay (fixed once already, by
 * escaping/restricting what could land in the HTML; this is the deeper fix
 * flagged at the time: who can trigger it, and for which real order).
 *
 * Texterna ligger i mejl.ts. Språket är det kunden läste sajten på (rfqs.locale,
 * claims.locale); body.locale används bara för rader från före 2026-12-23.
 *
 * Now the caller sends only { id, kind, locale? } — an rfq_id or order_id
 * and which table it belongs to. Everything else (contact info, amounts,
 * tracking, invoice/oc links) is re-read here from that row using the
 * service-role client, so a caller can only ever trigger a notification
 * that reflects a real row's actual current state — never fabricated
 * content, and never a status transition that didn't really happen (a
 * bonus fix: some frontend callers used to fire this off a client-side
 * `decision` variable without checking whether the DB update it depended on
 * actually succeeded; reading the real row sidesteps that class of bug too).
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { skickaMejl } from "../_shared/notify.ts";
import { valjSprak, type Sprak } from "../_shared/sprak.ts";
import { statusmejl, type Status, type Statusdata } from "./mejl.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ADMIN_EMAIL = "alexandro@maskinval.se";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const RFQ_STATUSES = new Set(["quoted", "accepted", "rejected"]);
// "shipped" och "delivered" saknas med flit: orderhandelse mejlar dem, per
// försändelse och med spårningslänk, direkt från databasen (2026-11-12). Ett
// mejl här också vore samma besked två gånger.
const ORDER_STATUSES = new Set(["confirmed", "picking", "invoiced", "paid", "cancelled"]);
const CLAIM_STATUSES = new Set(["open", "in_review", "resolved", "closed"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const body = await req.json();
    const id = typeof body.id === "string" ? body.id : "";
    const kind = body.kind === "rfq" || body.kind === "order" || body.kind === "claim" ? body.kind : "";
    if (!id || !kind) return json({ error: "id and kind ('rfq'|'order'|'claim') required" }, 400);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    let till: string;
    let sprak: Sprak;
    let data: Statusdata;

    if (kind === "claim") {
      // Bara id betros. Statusen, adressen och svarstexten läses ur raden med
      // servernyckeln, precis som för rfq och order -- en anropare kan alltså
      // inte mejla påhittat innehåll till en påhittad adress.
      const { data: claim, error } = await supabase.from("claims").select("*").eq("id", id).single();
      if (error || !claim) return json({ error: "claim not found" }, 404);
      if (!CLAIM_STATUSES.has(claim.status) || !claim.contact_email) return json({ ok: true, skipped: true });
      till = claim.contact_email;
      sprak = valjSprak(claim.locale, body.locale);
      data = {
        id: claim.id,
        namn: "",
        status: `claim_${claim.status}` as Status,
        arendetitel: claim.title,
        // admin_note hämtas ALDRIG. Den är intern.
        svarstext: claim.resolution_note,
      };
    } else if (kind === "rfq") {
      const { data: rfq, error } = await supabase.from("rfqs").select("*").eq("id", id).single();
      if (error || !rfq) return json({ error: "rfq not found" }, 404);
      // Only a real, notification-worthy RFQ status sends anything — this also
      // means a caller can't force a notification for a transition that never
      // actually happened (e.g. respond_to_quote() rejected the update).
      if (!RFQ_STATUSES.has(rfq.status) || !rfq.contact_email) return json({ ok: true, skipped: true });
      const { data: order } = rfq.status === "accepted"
        ? await supabase.from("orders").select("id").eq("rfq_id", id).maybeSingle()
        : { data: null };
      till = rfq.contact_email;
      sprak = valjSprak(rfq.locale, body.locale);
      data = {
        id: rfq.id,
        namn: rfq.contact_name ?? "",
        status: rfq.status as Status,
        po: rfq.po_number,
        orderId: order?.id ?? null,
        offertbelopp: rfq.quote_amount,
        valuta: rfq.quote_currency,
        bestallning: rfq.intent === "order",
        offertLamnad: Boolean(rfq.quoted_at),
      };
    } else {
      const { data: order, error } = await supabase.from("orders").select("*").eq("id", id).single();
      if (error || !order) return json({ error: "order not found" }, 404);
      if (!ORDER_STATUSES.has(order.status) || !order.customer_email) return json({ ok: true, skipped: true });
      const { data: rfq } = order.rfq_id
        ? await supabase.from("rfqs").select("locale").eq("id", order.rfq_id).maybeSingle()
        : { data: null };
      till = order.customer_email;
      sprak = valjSprak(rfq?.locale, body.locale);
      data = {
        id: order.id,
        namn: order.customer_name ?? "",
        status: order.status as Status,
        po: order.po_number,
        orderId: order.id,
        fakturanummer: order.invoice_number,
        fakturaUrl: order.invoice_url,
        forfaller: order.invoice_due_date,
        attBetala: order.total_inc_vat,
        valuta: order.currency,
      };
    }

    const { amne, html } = statusmejl(data, sprak);

    // Nyckeln bär statusen: en order SKA få ett mejl per statusbyte, men ett
    // omkört anrop för samma status ska inte ge ett andra.
    const svar = await skickaMejl({
      kind: kind === "claim" ? "claim" : "order_status",
      to: till,
      // Ägaren får en kopia av offert och accept, så att båda sidor av samtalet syns.
      bcc: data.status === "quoted" || data.status === "accepted" ? [ADMIN_EMAIL] : undefined,
      subject: amne,
      html,
      idempotencyKey: `${kind === "claim" ? "claim" : "order_status"}:${id}:${data.status}`,
      ref: { table: kind === "claim" ? "claims" : kind === "order" ? "orders" : "rfqs", id },
    });
    return json({ ok: svar.ok, redanSkickat: svar.redanSkickat, fel: svar.fel });
  } catch (err) {
    console.error(err);
    return json({ error: String(err) }, 500);
  }
});
