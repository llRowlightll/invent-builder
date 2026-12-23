import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { skickaMejl } from "../_shared/notify.ts";
import { valjSprak } from "../_shared/sprak.ts";
import { valkomstmejl } from "./mejl.ts";

/**
 * welcome-email — sends the "Välkommen till Maskinval" onboarding email.
 *
 * Called from two places:
 *   - signup.tsx, right after a real signup (fire-and-forget). No auth check
 *     is possible here: Supabase may require email confirmation, in which case
 *     there is no session yet at this point — so verify_jwt must stay false,
 *     and there's no trusted ID to re-derive a recipient from either (unlike
 *     rfq-notify/order-status-email, which anchor to a real rfq/order row).
 *   - admin.crm.tsx's "send test email" button (an admin testing the template
 *     against an arbitrary address) — previously "gated" by an x-hook-secret
 *     header the deployed code never actually read (dead check either side).
 *
 * SECURITY: this file previously didn't exist in the repo — it was deployed
 * directly (drifted from source control) with `name` interpolated into the
 * email HTML unescaped. That let anyone make Maskinval's own transactional
 * sender inject arbitrary markup/links into a "Maskinval"-branded email sent
 * to any address — phishing-as-a-service riding this domain's sender
 * reputation. Fixed by always HTML-escaping name (mejl.ts).
 *
 * Texten ligger i mejl.ts, på fyra språk (signup.tsx skickar med sitt).
 *
 * Residual, NOT fixed here: any caller can still trigger the canned template
 * for an arbitrary recipient (spam/reputation risk, no longer an injection
 * risk). Closing that needs either verifying the confirmation-email setting
 * is off (session would then always exist here) or moving the trigger
 * server-side (a DB hook on auth.users insert) — flagged for the user, not
 * done speculatively.
 */

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: cors });
  }
  try {
    const { email, name, locale } = await req.json();
    if (!email || typeof email !== "string" || !EMAIL_RE.test(email)) {
      return new Response(JSON.stringify({ error: "Missing or invalid email" }), {
        status: 400, headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    if (!RESEND_API_KEY) {
      console.warn("[welcome-email] RESEND_API_KEY not set");
      return new Response(JSON.stringify({ skipped: true, reason: "no_api_key" }), {
        status: 200, headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const { amne, html } = valkomstmejl(typeof name === "string" ? name.slice(0, 120) : "", valjSprak(locale));

    // Nyckeln är adressen: ett välkomstmejl per konto, hur många gånger
    // funktionen än råkar anropas vid registreringen.
    const svar = await skickaMejl({
      kind: "welcome",
      to: email,
      subject: amne,
      html,
      idempotencyKey: `welcome:${String(email).toLowerCase()}`,
    });
    if (!svar.ok) {
      return new Response(JSON.stringify({ error: svar.fel }), {
        status: 500, headers: { ...cors, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ ok: true, redanSkickat: svar.redanSkickat }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[welcome-email] Exception:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
