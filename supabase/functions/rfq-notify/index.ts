/**
 * rfq-notify — körs när en kund skickar en förfrågan eller beställning.
 *
 * Skickar två mejl via Resend:
 *   1. Admin-notis  → ADMIN_NOTIFY_EMAIL (intern; default alexandro@maskinval.se)
 *   2. Kvitto       → kunden, på språket kunden läste sajten på (rfqs.locale)
 *
 * Texterna ligger i mejl.ts.
 *
 * SECURITY: this endpoint has no auth (verify_jwt=false) because it's called
 * right after an anonymous/just-created RFQ — so it must not trust caller-
 * supplied contact_email/message/items wholesale, or it's an open relay
 * (anyone could make it email arbitrary content to an arbitrary address).
 * Only rfq_id is trusted from the request; everything else is re-read from
 * the rfqs/rfq_items rows that the frontend just inserted, using the
 * service-role client — a caller can only trigger a notification for a
 * real RFQ that genuinely exists, with its real, already-stored content.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { skickaMejl } from "../_shared/notify.ts";
import { valjSprak } from "../_shared/sprak.ts";
import { visatNamn, type Produktnamn } from "../_shared/visatnamn.ts";
import { adminmejl, kvittomejl, type Forfragan } from "./mejl.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Company notification inbox — configurable so the upcoming firmwide address can
// be set without a code change (Supabase → Edge Functions → Secrets).
const ADMIN_EMAIL = Deno.env.get("ADMIN_NOTIFY_EMAIL") ?? "alexandro@maskinval.se";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  try {
    const { rfq_id } = await req.json();
    if (!rfq_id || typeof rfq_id !== "string") return json({ error: "rfq_id required" }, 400);

    // Only rfq_id is trusted from the request — everything else is re-read from
    // the row the frontend just inserted, so a caller can't make this send
    // arbitrary content to an arbitrary address (see file header).
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const [{ data: rfq, error: rfqErr }, { data: items }] = await Promise.all([
      supabase.from("rfqs").select("*").eq("id", rfq_id).single(),
      // order_code/item_name med: en konfigurerad artikel ska visas som
      // DSNU-32-100-PPS i mejlet, inte som serien FESTO-DSNU.
      supabase.from("rfq_items")
        .select("qty, unit_price, role, order_code, item_name, products(sku, name, name_en)")
        .eq("rfq_id", rfq_id).order("sort_order", { ascending: true, nullsFirst: false }),
    ]);
    if (rfqErr || !rfq) return json({ error: "rfq not found" }, 404);
    if (!rfq.contact_email) return json({ error: "rfq has no contact_email" }, 400);

    const sprak = valjSprak(rfq.locale);
    const forfragan = (s: typeof sprak): Forfragan => ({
      id: rfq.id,
      namn: rfq.contact_name ?? "",
      epost: rfq.contact_email,
      telefon: rfq.contact_phone,
      foretag: rfq.company,
      po: rfq.po_number,
      meddelande: rfq.message ?? "",
      // Läses ur raden, inte ur anropet: bara rfq_id betros här.
      avsikt: rfq.intent === "order" ? "order" : "quote",
      rader: (items ?? []).map((it: Record<string, unknown>) => {
        const produkt = it.products as (Produktnamn & { sku: string }) | null;
        return {
          sku: (it.order_code as string) || produkt?.sku || "—",
          namn: visatNamn(it.item_name as string | null, produkt, s) || (it.role as string) || "",
          antal: (it.qty as number) ?? 1,
          pris: (it.unit_price as number | null) ?? null,
        };
      }),
    });
    const kvitto = kvittomejl(forfragan(sprak), sprak);
    const notis = adminmejl(forfragan("sv"), sprak);

    // Nycklarna beskriver HÄNDELSEN, inte anropet: körs funktionen två gånger
    // för samma rfq skickas ingenting en andra gång. Skyddet sitter i det unika
    // indexet på notifications.idempotency_key, inte här.
    //
    // Nattkörningens provrader loggas men skickas inte -- se rfq-status-request
    // för samma undantag och skälet till det.
    const torrkorning = (rfq.title ?? "").startsWith("[TEST]");
    const ref = { table: "rfqs", id: rfq_id };

    await Promise.all([
      skickaMejl({ kind: "rfq_admin", to: ADMIN_EMAIL, subject: notis.amne, html: notis.html, idempotencyKey: `rfq_admin:${rfq_id}`, ref, torrkorning }),
      skickaMejl({ kind: "rfq_customer", to: rfq.contact_email, subject: kvitto.amne, html: kvitto.html, idempotencyKey: `rfq_customer:${rfq_id}`, ref, torrkorning }),
    ]);

    return json({ ok: true });
  } catch (err) {
    console.error(err);
    return json({ error: String(err) }, 500);
  }
});
