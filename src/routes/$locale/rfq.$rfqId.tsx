import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { makeT, type Locale } from "@/lib/i18n";
import { useAuth, useIsAdmin } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { loadCatalog } from "@/lib/catalog";
import { produktnamn } from "@/lib/spec-format";
import type { ProductRow } from "@/lib/types";
import { CheckCircle2, Factory, MessageSquare, XCircle } from "lucide-react";
import { OFFERT_GILTIG_DAGAR, offertGiltigTill } from "@/lib/villkor";

export const Route = createFileRoute("/$locale/rfq/$rfqId")({
  head: ({ params }) => ({
    meta: [{ name: "robots", content: "noindex, nofollow" }, { title: `RFQ ${params.rfqId.slice(0, 8).toUpperCase()} — ${makeT(params.locale as Locale)("common.appName")}` }],
  }),
  component: RfqPage,
});

interface RfqRow {
  id: string;
  status: string;
  title: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  company: string | null;
  message: string | null;
  quote_amount: number | null;
  quote_currency: string | null;
  created_at: string;
  /** När offerten lämnades; giltigheten räknas därifrån (villkoren, avsnitt 3). */
  quoted_at?: string | null;
  bom_id: string | null;
  shipment_status: string | null;
  carrier: string | null;
  tracking_number: string | null;
  label_url: string | null;
  shipped_at: string | null;
  estimated_delivery: string | null;
}
interface ItemRow { role: string | null; qty: number | null; product_id: string | null }
interface StatusLogRow {
  id: string;
  status: string;
  message: string | null;
  estimated_next: string | null;
  triggered_by: string | null;
  created_at: string;
}

const STATUS_STEPS = ["new", "processing", "quoted", "accepted", "shipped", "delivered"];
// "Ask for an update" only makes sense while we're still working on it —
// once a quote is out (or the RFQ is done/dead) there's a clearer next step
// already on screen (accept/decline, or the rejection notice).
const AWAITING_RESPONSE_STATUSES = ["new", "processing"];

function statusLabel(t: ReturnType<typeof makeT>, s: string) {
  const map: Record<string, string> = {
    new: t("rfqPage.statusNew"),
    processing: t("rfqPage.statusProcessing"),
    quoted: t("rfqPage.statusQuoted"),
    accepted: t("rfqPage.statusAccepted"),
    shipped: t("rfqPage.statusShipped"),
    delivered: t("rfqPage.statusDelivered"),
  };
  return map[s] ?? s;
}

function RfqPage() {
  const { locale, rfqId } = Route.useParams();
  const t = makeT(locale as Locale);
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [rfq, setRfq] = useState<RfqRow | null>(null);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [catalog, setCatalog] = useState<ProductRow[]>([]);
  const isAdmin = useIsAdmin();
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingResult, setBookingResult] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [statusLog, setStatusLog] = useState<StatusLogRow[]>([]);
  const [asking, setAsking] = useState(false);
  const [askSent, setAskSent] = useState(false);
  const [askNote, setAskNote] = useState("");
  const [showAskNote, setShowAskNote] = useState(false);
  const [replyMessage, setReplyMessage] = useState("");
  const [replyEstimatedNext, setReplyEstimatedNext] = useState("");
  const [replySending, setReplySending] = useState(false);

  async function loadStatusLog() {
    const { data } = await supabase.rpc("get_rfq_status_log", { p_rfq_id: rfqId });
    setStatusLog((data as unknown as StatusLogRow[]) ?? []);
  }

  async function askForUpdate() {
    setAsking(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/rfq-status-request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ rfq_id: rfqId, note: askNote || undefined }),
      });
      if (res.ok) {
        setAskSent(true);
        setShowAskNote(false);
        setAskNote("");
        loadStatusLog();
      }
    } catch (e) { console.error(e); }
    setAsking(false);
  }

  async function sendAdminReply() {
    if (!replyMessage.trim() || !rfq) return;
    setReplySending(true);
    const { error } = await supabase.from("rfq_status_log").insert({
      rfq_id: rfq.id,
      status: rfq.status,
      message: replyMessage.trim(),
      estimated_next: replyEstimatedNext.trim() || null,
      triggered_by: "admin",
    });
    if (!error) {
      setReplyMessage("");
      setReplyEstimatedNext("");
      loadStatusLog();
    }
    setReplySending(false);
  }

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/$locale/login", params: { locale } });
  }, [user, loading, navigate, locale]);

  useEffect(() => {
    (async () => {
      const [cat, { data: r }, { data: it }] = await Promise.all([
        loadCatalog(),
        supabase.from("rfqs").select("*").eq("id", rfqId).single(),
        supabase.from("rfq_items").select("role,qty,product_id").eq("rfq_id", rfqId),
      ]);
      setCatalog(cat);
      setRfq(r as unknown as RfqRow);
      setItems(it ?? []);
      // Already accepted from an earlier visit — look up the real order so
      // the confirmation block below can link to it.
      if ((r as unknown as RfqRow | null)?.status === "accepted") {
        const { data: order } = await supabase.from("orders").select("id").eq("rfq_id", rfqId).maybeSingle();
        if (order) setOrderId(order.id);
      }
    })();
    loadStatusLog();
  }, [rfqId]);

  async function bookShipment() {
    if (!rfq) return;
    setBookingLoading(true);
    setBookingResult(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/book-shipment`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${session?.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ rfq_id: rfq.id }),
      });
      const json = await res.json().catch(() => ({}));
      setBookingResult(res.ok ? t("rfqPage.statusShipped") + "!" : `Fel: ${JSON.stringify(json)}`);
      if (res.ok) {
        const { data: r } = await supabase.from("rfqs").select("*").eq("id", rfq.id).single();
        if (r) setRfq(r as unknown as RfqRow);
      }
    } catch (err) {
      setBookingResult(`Fel: ${err}`);
    }
    setBookingLoading(false);
  }

  async function acceptQuote(decision: "accepted" | "rejected") {
    if (!rfq) return;
    setAccepting(true);
    setAcceptError(null);
    // SECURITY/CORRECTNESS: this used to be a raw rfqs.update() — rfqs has no
    // UPDATE policy for regular users at all (only INSERT/SELECT own rows),
    // so that call silently failed under RLS for every real customer. Route
    // through the same SECURITY DEFINER RPC offert.$rfqId.tsx already uses:
    // it validates the transition, and on acceptance creates the real order
    // atomically — this page never did that either.
    const { data, error } = await supabase.rpc("respond_to_quote", {
      p_id: rfq.id,
      p_decision: decision,
    });
    if (error) { setAcceptError(error.message); setAccepting(false); return; }
    const result = Array.isArray(data) ? data[0] : data;
    const success = (result as { success?: boolean } | null)?.success ?? false;
    const newOrderId = (result as { order_id?: string } | null)?.order_id ?? null;
    if (!success) {
      setAcceptError(locale === "sv"
        ? "Kunde inte uppdatera offerten — den kan redan ha besvarats."
        : "Could not update the quote — it may already have been responded to.");
      setAccepting(false);
      return;
    }
    setRfq({ ...rfq, status: decision });
    if (newOrderId) setOrderId(newOrderId);
    // Fire confirmation email — order-status-email re-reads status/amount from
    // the row respond_to_quote() just updated, by id.
    fetch("https://buqfbcztspswezwyafxo.supabase.co/functions/v1/order-status-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rfq.id, kind: "rfq", locale }),
    }).catch(console.error);
    setAccepting(false);
  }

  if (loading || !user || !rfq)
    return <div className="container-page py-16 text-sm text-muted-foreground">{t("common.loading")}</div>;

  const isRejected = rfq.status === "rejected";
  const effectiveStatus = rfq.shipment_status ?? rfq.status;
  const activeStep = STATUS_STEPS.indexOf(effectiveStatus);

  const trackingUrl = rfq.carrier?.toLowerCase().includes("postnord")
    ? `https://tracking.postnord.com/?id=${rfq.tracking_number}&lang=${locale === "sv" ? "sv" : "en"}`
    : `https://www.google.com/search?q=${encodeURIComponent(`${rfq.carrier} tracking ${rfq.tracking_number}`)}`;

  return (
    <div className="container-page py-10 max-w-3xl">
      <Link to="/$locale/orders" params={{ locale }} className="text-xs text-muted-foreground hover:text-info">
        ← {t("nav.orders")}
      </Link>

      {/* Header */}
      <div className="mt-4 flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {rfq.title ?? `${t("rfqPage.title")} ${rfq.id.slice(0, 8).toUpperCase()}`}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("rfqPage.ref")}: <span className="font-mono font-medium text-foreground">{rfq.id.slice(0, 8).toUpperCase()}</span>
            {" · "}
            {t("rfqPage.created")}: {new Date(rfq.created_at).toLocaleDateString(locale === "sv" ? "sv-SE" : locale)}
          </p>
        </div>
      </div>

      {/* Status timeline */}
      {isRejected ? (
        <div className="mt-6 rounded-xl border border-destructive/30 bg-destructive/5 p-5 flex items-center gap-4">
          <XCircle className="size-7 text-destructive" aria-hidden />
          <div>
            <p className="font-semibold text-foreground">{t("rfqPage.statusRejected")}</p>
            <p className="text-sm text-muted-foreground mt-0.5">
              {locale === "sv"
                ? "Vi hade tyvärr inte möjlighet att lämna offert på denna förfrågan. Kontakta oss om du har frågor."
                : "We were unfortunately unable to quote on this request. Contact us if you have questions."}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-6 rounded-xl border border-border bg-card p-5">
          <div className="flex items-center gap-0">
            {STATUS_STEPS.map((s, i) => {
              const done = i <= activeStep;
              const active = i === activeStep;
              return (
                <div key={s} className="flex items-center flex-1">
                  <div className="flex flex-col items-center">
                    <div className={`size-6 rounded-full border-2 flex items-center justify-center text-[10px] font-bold transition ${
                      active ? "bg-info border-info text-primary-foreground scale-110" :
                      done ? "bg-info/20 border-info text-info" :
                      "bg-surface-alt border-border text-muted-foreground"
                    }`}>
                      {done && !active ? "✓" : i + 1}
                    </div>
                    <span className={`mt-1.5 text-[9px] text-center leading-tight max-w-[50px] ${active ? "font-semibold text-foreground" : done ? "text-info" : "text-muted-foreground"}`}>
                      {statusLabel(t, s)}
                    </span>
                  </div>
                  {i < STATUS_STEPS.length - 1 && (
                    <div className={`flex-1 h-0.5 mb-3 mx-1 ${i < activeStep ? "bg-info/50" : "bg-border"}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Status Q&A — customer can ask for an update, admin can reply. Entries
          are shared between both views (get_rfq_status_log already filters to
          customer-safe rows only). Admin always sees the reply form; the
          customer only sees this card if there's something to show or ask. */}
      {!isRejected && (isAdmin || statusLog.length > 0 || AWAITING_RESPONSE_STATUSES.includes(rfq.status)) && (
        <div className="mt-4 rounded-xl border border-border bg-card p-4 text-sm">
          {statusLog.length > 0 && (
            <div className="space-y-3 mb-1">
              {statusLog.map((log) => (
                <div key={log.id} className="flex gap-3">
                  <span className="mt-0.5 shrink-0 text-xs">{log.triggered_by === "customer" ? <MessageSquare className="size-3.5" aria-hidden /> : <Factory className="size-3.5" aria-hidden />}</span>
                  <div className="min-w-0">
                    <p className="text-foreground/90">{log.message}</p>
                    {log.estimated_next && (
                      <p className="text-xs text-info mt-0.5">
                        {locale === "sv" ? "Nästa besked:" : "Next update:"} {log.estimated_next}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {new Date(log.created_at).toLocaleString(locale === "sv" ? "sv-SE" : locale)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Customer: ask for an update */}
          {!isAdmin && AWAITING_RESPONSE_STATUSES.includes(rfq.status) && (
            <div className={statusLog.length > 0 ? "pt-3 mt-3 border-t border-border" : ""}>
              {askSent ? (
                <p className="text-sm text-success">
                  ✓ {locale === "sv" ? "Tack! Vi återkommer så snart vi kan." : "Thanks! We'll get back to you as soon as we can."}
                </p>
              ) : showAskNote ? (
                <div className="space-y-2">
                  <textarea
                    value={askNote}
                    onChange={(e) => setAskNote(e.target.value)}
                    rows={2}
                    placeholder={locale === "sv" ? "Valfritt: skriv din fråga (t.ex. \"finns ett datum?\")" : "Optional: write your question"}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
                  />
                  <div className="flex gap-2">
                    <button onClick={askForUpdate} disabled={asking}
                      className="px-4 py-1.5 rounded-md bg-info text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50">
                      {asking ? "…" : locale === "sv" ? "Skicka fråga" : "Send"}
                    </button>
                    <button onClick={() => setShowAskNote(false)}
                      className="px-4 py-1.5 rounded-md border border-border text-xs text-muted-foreground hover:text-foreground">
                      {locale === "sv" ? "Avbryt" : "Cancel"}
                    </button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setShowAskNote(true)}
                  className="text-xs px-3 py-1.5 rounded-md border border-border hover:border-info text-muted-foreground hover:text-info transition">
                  <MessageSquare className="size-4 inline -mt-0.5 mr-1" aria-hidden />{locale === "sv" ? "Fråga om status" : "Ask for an update"}
                </button>
              )}
            </div>
          )}

          {/* Admin: reply */}
          {isAdmin && (
            <div className={statusLog.length > 0 ? "pt-3 mt-3 border-t border-border" : ""}>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                Svara kunden
              </p>
              <div className="space-y-2">
                <textarea
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  rows={2}
                  placeholder="T.ex. varför offerten dröjer, eller ett nytt leveransdatum"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm resize-none"
                />
                <div className="flex gap-2">
                  <input
                    value={replyEstimatedNext}
                    onChange={(e) => setReplyEstimatedNext(e.target.value)}
                    placeholder="Nästa besked (valfritt, t.ex. fredag)"
                    className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-xs"
                  />
                  <button onClick={sendAdminReply} disabled={replySending || !replyMessage.trim()}
                    className="px-4 py-1.5 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50">
                    {replySending ? "…" : "Skicka"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quote amount block — shown when status is "quoted" */}
      {rfq.status === "quoted" && rfq.quote_amount && (
        <div className="mt-4 rounded-xl border border-quoted bg-quoted-surface p-5">
          <p className="text-xs uppercase tracking-wider text-quoted-deep font-semibold mb-1">
            {locale === "sv" ? "Offertbelopp (inkl. moms och frakt)" : "Quoted price (incl. VAT and freight)"}
          </p>
          <p className="text-3xl font-bold text-foreground">
            {rfq.quote_amount.toLocaleString(locale === "sv" ? "sv-SE" : locale, {
              style: "currency",
              currency: rfq.quote_currency ?? "SEK",
              maximumFractionDigits: 0,
            })}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            {(() => {
              const till = offertGiltigTill(rfq.quoted_at ?? rfq.created_at)
                .toLocaleDateString(locale === "sv" ? "sv-SE" : locale);
              return locale === "sv"
                ? `Offerten gäller i ${OFFERT_GILTIG_DAGAR} dagar, t.o.m. ${till}. Acceptera nedan för att beställa enligt offerten.`
                : `The quote is valid for ${OFFERT_GILTIG_DAGAR} days, until ${till}. Accept below to order as quoted.`;
            })()}{" "}
            {locale === "sv" ? "Genom att acceptera godkänner du våra " : "By accepting you agree to our "}
            <Link to="/$locale/terms" params={{ locale }} target="_blank" className="underline">
              {locale === "sv" ? "allmänna villkor" : "terms and conditions"}
            </Link>.
          </p>
          {/* Accept / Reject CTA */}
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={() => acceptQuote("accepted")}
              disabled={accepting}
              className="px-5 py-2.5 rounded-md bg-success text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition"
            >
              {accepting ? "…" : locale === "sv" ? "✓ Acceptera offert" : "✓ Accept quote"}
            </button>
            <button
              onClick={() => acceptQuote("rejected")}
              disabled={accepting}
              className="px-5 py-2.5 rounded-md border border-border text-muted-foreground text-sm font-medium hover:border-destructive hover:text-destructive disabled:opacity-50 transition"
            >
              {locale === "sv" ? "Neka" : "Decline"}
            </button>
          </div>
          {acceptError && (
            <p className="mt-2 text-sm text-destructive">{acceptError}</p>
          )}
        </div>
      )}

      {/* Accepted confirmation */}
      {rfq.status === "accepted" && (
        <div className="mt-4 rounded-xl border border-success bg-success-surface p-5 flex items-center gap-4">
          <CheckCircle2 className="size-7 text-success" aria-hidden />
          <div>
            <p className="font-semibold text-foreground">
              {locale === "sv" ? "Offert accepterad" : "Quote accepted"}
            </p>
            <p className="text-sm text-muted-foreground mt-0.5">
              {locale === "sv"
                ? "Tack! Vi bekräftar ordern och återkommer med leveransinfo."
                : "Thank you! We are confirming your order and will be in touch with delivery details."}
            </p>
            {orderId && (
              <Link
                to="/$locale/oc/$orderId"
                params={{ locale, orderId }}
                className="inline-block mt-2 text-sm font-medium text-info hover:opacity-80"
              >
                {locale === "sv" ? "Visa orderbekräftelse →" : "View order confirmation →"}
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Contact info */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 text-sm space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-3">{t("rfqPage.contact")}</h2>
        {rfq.contact_name && <Row label={t("auth.displayName")} value={rfq.contact_name} />}
        {rfq.contact_email && <Row label={t("auth.email")} value={rfq.contact_email} />}
        {rfq.contact_phone && <Row label={t("profilePage.phone")} value={rfq.contact_phone} />}
        {rfq.company && <Row label={t("profilePage.company")} value={rfq.company} />}
        {rfq.message && (
          <div className="pt-2 border-t border-border">
            <span className="text-muted-foreground text-xs">{t("rfqPage.message")}</span>
            <p className="mt-1 text-sm text-foreground/80 leading-relaxed">{rfq.message}</p>
          </div>
        )}
      </div>

      {/* Items table */}
      {items.length > 0 && (
        <div className="mt-4 rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface-alt/40">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
              {t("rfqPage.items")} ({items.length})
            </h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="text-left p-3 font-medium">{t("rfqPage.product")}</th>
                <th className="text-center p-3 font-medium w-16">{t("rfqPage.qty")}</th>
                <th className="text-left p-3 font-medium">{t("rfqPage.role")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => {
                const product = catalog.find(p => p.id === item.product_id);
                return (
                  <tr key={i} className="border-b border-border last:border-0 odd:bg-surface-alt/30">
                    <td className="p-3">
                      {product ? (
                        <Link
                          to="/$locale/product/$sku"
                          params={{ locale, sku: product.sku }}
                          className="font-medium hover:text-info"
                        >
                          {produktnamn(product, locale)}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground font-mono text-xs">{item.product_id?.slice(0, 8)}</span>
                      )}
                      {product && <div className="font-mono text-[10px] text-muted-foreground mt-0.5">{product.sku}</div>}
                    </td>
                    <td className="p-3 text-center font-mono">{item.qty ?? 1}</td>
                    <td className="p-3 text-muted-foreground capitalize text-xs">{item.role ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Shipment & tracking */}
      <div className="mt-4 rounded-xl border border-border bg-card p-4 text-sm space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground mb-3">{t("rfqPage.shipment")}</h2>
        <Row label={t("rfqPage.status")} value={statusLabel(t, effectiveStatus)} />
        {rfq.carrier && <Row label={t("rfqPage.carrier")} value={rfq.carrier} />}
        {rfq.tracking_number && (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">{t("rfqPage.trackingNumber")}</span>
            <a
              href={trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-info hover:opacity-80"
            >
              {rfq.tracking_number} {t("rfqPage.trackOrder")}
            </a>
          </div>
        )}
        {rfq.label_url && (
          <div className="flex justify-between gap-3">
            <span className="text-muted-foreground">{t("rfqPage.downloadLabel")}</span>
            <a href={rfq.label_url} target="_blank" rel="noopener noreferrer" className="text-info hover:opacity-80">
              ↓ PDF
            </a>
          </div>
        )}
        {rfq.shipped_at && (
          <Row label={t("rfqPage.shippedAt")} value={new Date(rfq.shipped_at).toLocaleString(locale === "sv" ? "sv-SE" : locale)} />
        )}
        {rfq.estimated_delivery && (
          <Row label={t("rfqPage.estimatedDelivery")} value={new Date(rfq.estimated_delivery).toLocaleDateString(locale === "sv" ? "sv-SE" : locale)} />
        )}

        {/* Admin: book shipment */}
        {isAdmin && (
          <div className="pt-3 border-t border-border">
            <button
              onClick={bookShipment}
              disabled={bookingLoading}
              className="px-4 py-2 rounded-md bg-info text-primary-foreground text-sm font-medium hover:opacity-90 disabled:opacity-50"
            >
              {bookingLoading ? t("rfqPage.booking") : t("rfqPage.bookShipment")}
            </button>
            {bookingResult && (
              <p className={`mt-2 text-sm ${bookingResult.includes("Fel") ? "text-destructive" : "text-success"}`}>
                {bookingResult}
              </p>
            )}
          </div>
        )}
      </div>

      {/* BOM link */}
      {rfq.bom_id && (
        <div className="mt-4 text-center">
          <Link
            to="/$locale/bom/$bomId"
            params={{ locale, bomId: rfq.bom_id }}
            className="text-xs text-muted-foreground hover:text-info"
          >
            {t("rfqPage.bom")}: {rfq.bom_id.slice(0, 8)}…
          </Link>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-right">{value}</span>
    </div>
  );
}
