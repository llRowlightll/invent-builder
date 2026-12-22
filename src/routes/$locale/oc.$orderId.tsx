/**
 * /oc/:orderId — public read-only order confirmation for the customer.
 * No auth required. UUID is unguessable — safe to expose via emailed link.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lasMomsbesked, momsnot, momsrad, SVENSK_MOMS, type Momsbesked } from "@/lib/moms";
import { fetchCompanySettings, visningsnamn, type CompanySettings } from "@/lib/company-settings";
import { VILLKOR_VERSION } from "@/lib/villkor";
import { dokumenttexter, fyll } from "@/lib/dokumenttexter";
import { talsprak } from "@/lib/oversatt";
import { produktnamn } from "@/lib/produktnamn";
import { sidMeta } from "@/lib/sidmeta";
import { useEngelskaNamn } from "@/lib/engelska-namn";
import { Printer } from "lucide-react";

export const Route = createFileRoute("/$locale/oc/$orderId")({
  head: ({ params }) => sidMeta("oc", params.locale),
  component: PublicOCPage,
});

type OrderItem = {
  sku: string;
  name: string;
  qty: number;
  unit_price_ex_vat: number;
  total_price_ex_vat: number;
  brand?: string;
  note?: string;
};

type Order = {
  id: string;
  customer_name: string;
  customer_company: string | null;
  customer_email: string;
  customer_org_nr: string | null;
  po_number: string | null;
  status: string;
  items: OrderItem[];
  total_ex_vat: number | null;
  total_inc_vat: number | null;
  currency: string;
  estimated_delivery: string | null;
  created_at: string;
  /** Frakt exkl. moms, ingår i ordersumman men är ingen orderrad. */
  freight_ex_vat?: number | null;
};


function belopp(n: number, currency: string, locale: string) {
  return n.toLocaleString(talsprak(locale), { style: "currency", currency, maximumFractionDigits: 0 });
}
function docRef(orderId: string) {
  return `OC-${orderId.slice(0, 8).toUpperCase()}`;
}

function PublicOCPage() {
  const { locale, orderId } = Route.useParams();
  const x = dokumenttexter(locale);
  const fmt = (n: number, currency = "SEK") => belopp(n, currency, locale);
  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  // Momsen följer kunden (momsregel i databasen): 25 %, omvänd
  // betalningsskyldighet inom EU med momsnummer, eller export.
  const [moms, setMoms] = useState<Momsbesked>(SVENSK_MOMS);
  useEffect(() => {
    (supabase as unknown as { rpc: (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown }> })
      .rpc("momsbesked", { p_order_id: orderId })
      .then(({ data }) => setMoms(lasMomsbesked(data)))
      .catch(() => setMoms(SVENSK_MOMS));
  }, [orderId]);
  const [notFound, setNotFound] = useState(false);
  const engelska = useEngelskaNamn(Array.isArray(order?.items) ? order.items.map((i) => i.sku) : [], locale);

  useEffect(() => {
    Promise.all([
      // SECURITY: fetch one order by id via SECURITY DEFINER RPC. Anon can no
      // longer SELECT the orders table directly (no enumeration) — the UUID in
      // the emailed link is the bearer token.
      supabase.rpc("get_order_by_id", { p_id: orderId }),
      fetchCompanySettings(),
    ]).then(([{ data, error }, co]) => {
      setCompany(co);
      const row = Array.isArray(data) ? data[0] : null;
      if (error || !row) { setNotFound(true); }
      else setOrder(row as unknown as Order);
      setLoading(false);
    });
  }, [orderId]);

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="size-6 rounded-full border-2 border-info/30 border-t-info animate-spin" />
    </div>
  );
  if (notFound || !order) return (
    <div className="min-h-screen flex items-center justify-center text-muted-foreground text-sm">
      {x.ocSaknas}
    </div>
  );

  const co = company ?? { name: "—", org: "", address: "", postal: "", email: "", phone: "", web: "", bankgiro: "", vat: "" };
  const items: OrderItem[] = Array.isArray(order.items) ? order.items : [];
  const currency = order.currency ?? "SEK";

  const lineItems = items.map(it => ({
    ...it,
    lineTotal: it.qty * it.unit_price_ex_vat,
  }));

  const frakt    = Number(order.freight_ex_vat ?? 0);
  const totalEx  = lineItems.reduce((s, l) => s + l.lineTotal, 0) + frakt;
  const vatAmt   = totalEx * moms.sats;
  const totalInc = totalEx + vatAmt;

  const issuedDate = new Date(order.created_at).toLocaleDateString(talsprak(locale));

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Print toolbar */}
      <div className="print:hidden sticky top-0 z-20 bg-card border-b border-border px-6 py-3 flex items-center gap-3 flex-wrap">
        <span className="text-sm font-semibold text-foreground">
          {x.orderbekraftelse} {docRef(orderId)}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <a
            href={`/${locale}/order/${orderId}`}
            className="px-4 py-1.5 text-sm rounded-md border border-border hover:border-info transition"
          >
            {x.foljOrdern}
          </a>
          <button
            onClick={() => window.print()}
            className="px-4 py-1.5 text-sm rounded-md bg-info text-primary-foreground hover:opacity-90 transition"
          >
            <Printer className="size-4 inline -mt-0.5 mr-1.5" aria-hidden />{x.skrivUt}
          </button>
        </div>
      </div>

      {/* Document */}
      <div className="mx-auto sm:my-8 print:my-0 max-w-3xl bg-white shadow-lg print:shadow-none">
        <div className="px-5 py-8 sm:px-12 sm:py-10 print:px-10 print:py-8" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>

          {/* Header */}
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between mb-10">
            <div>
              <div className="text-2xl font-bold tracking-tight" style={{ fontFamily: "system-ui, sans-serif" }}>
                {visningsnamn(co)}
              </div>
              <div className="text-xs text-muted-foreground mt-1 space-y-0.5" style={{ fontFamily: "system-ui, sans-serif" }}>
                <div>{co.address}{co.postal ? `, ${co.postal}` : ""}</div>
                <div>{co.email}{co.email && co.phone ? " · " : ""}{co.phone}</div>
                {co.org && <div>{x.orgnr} {co.org}</div>}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-2xl sm:text-3xl font-light tracking-wide sm:tracking-wider uppercase text-muted-foreground/70" style={{ fontFamily: "system-ui, sans-serif" }}>
                {x.orderbekraftelse}
              </div>
              <div className="text-sm text-muted-foreground mt-2 space-y-0.5" style={{ fontFamily: "system-ui, sans-serif" }}>
                <div><span className="text-muted-foreground">Ref:</span> {docRef(orderId)}</div>
                <div><span className="text-muted-foreground">{x.datum}</span> {issuedDate}</div>
                {order.po_number && <div><span className="text-muted-foreground">{x.erRef}</span> {order.po_number}</div>}
              </div>
            </div>
          </div>

          {/* Customer */}
          <div className="mb-8 p-4 bg-muted rounded" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{x.kund}</div>
            <div className="font-semibold text-foreground">{order.customer_company ?? order.customer_name}</div>
            {order.customer_company && <div className="text-sm text-muted-foreground">Att: {order.customer_name}</div>}
            {order.customer_org_nr && <div className="text-sm text-muted-foreground">{x.orgnr} {order.customer_org_nr}</div>}
            <div className="text-sm text-muted-foreground">{order.customer_email}</div>
          </div>

          {/* Line items */}
          <table className="w-full text-sm mb-2" style={{ fontFamily: "system-ui, sans-serif" }}>
            <thead>
              <tr className="border-b-2 border-foreground/30">
                <th className="hidden sm:table-cell text-left py-2 pr-3 text-xs uppercase tracking-wider text-muted-foreground w-32">{x.artnr}</th>
                <th className="text-left py-2 text-xs uppercase tracking-wider text-muted-foreground">{x.benamning}</th>
                <th className="text-right py-2 text-xs uppercase tracking-wider text-muted-foreground w-16">{x.antal}</th>
                <th className="hidden sm:table-cell text-right py-2 text-xs uppercase tracking-wider text-muted-foreground w-28">{x.apris}</th>
                <th className="text-right py-2 text-xs uppercase tracking-wider text-muted-foreground w-28">{x.belopp}</th>
              </tr>
            </thead>
            <tbody>
              {lineItems.map((it, i) => (
                <tr key={i} className={i % 2 === 0 ? "bg-white" : "bg-muted"}>
                  <td className="hidden sm:table-cell py-2.5 pr-3 text-xs text-muted-foreground tabular">{it.sku}</td>
                  <td className="py-2.5 pr-3">
                    <div className="text-foreground">{produktnamn({ name: it.name, name_en: engelska[it.sku] }, locale)}</div>
                    <div className="sm:hidden mt-0.5 text-xs text-muted-foreground tabular">{it.sku} · {fmt(it.unit_price_ex_vat, currency)}</div>
                    {it.note && <div className="text-xs text-muted-foreground mt-0.5">{it.note}</div>}
                  </td>
                  <td className="py-2.5 text-right text-foreground">{it.qty}</td>
                  <td className="hidden sm:table-cell py-2.5 text-right text-foreground">{fmt(it.unit_price_ex_vat, currency)}</td>
                  <td className="py-2.5 text-right font-medium text-foreground">{fmt(it.lineTotal, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="flex flex-col items-end mb-8" style={{ fontFamily: "system-ui, sans-serif" }}>
            <table className="text-sm w-full sm:w-80">
              <tbody>
                <tr>
                  <td className="py-1 text-muted-foreground">{x.summa}</td>
                  <td className="py-1 text-right font-medium text-foreground">{fmt(totalEx, currency)}</td>
                </tr>
                {frakt > 0 && (
                  <tr>
                    <td className="py-1 text-muted-foreground">{x.varavFrakt}</td>
                    <td className="py-1 text-right text-foreground">{fmt(frakt, currency)}</td>
                  </tr>
                )}
                <tr>
                  <td className="py-1 text-muted-foreground">{momsrad(moms, locale)}</td>
                  <td className="py-1 text-right text-foreground">{fmt(vatAmt, currency)}</td>
                </tr>
                <tr className="border-t-2 border-foreground/30">
                  <td className="py-2 font-bold text-foreground">{x.totalt}</td>
                  <td className="py-2 text-right font-bold text-foreground text-base">{fmt(totalInc, currency)}</td>
                </tr>
              </tbody>
            </table>
            {momsnot(moms, locale) && <p className="mt-2 w-full sm:w-80 text-xs text-muted-foreground leading-snug">{momsnot(moms, locale)}</p>}
          </div>

          {/* Terms */}
          <div className="border-t border-border pt-6 mb-6 grid grid-cols-2 gap-6 text-xs text-muted-foreground" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">{x.leverans}</div>
              <div>{order.estimated_delivery
                ? new Date(order.estimated_delivery).toLocaleDateString(talsprak(locale))
                : x.leveransSeparat}</div>
            </div>
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">{x.po}</div>
              <div>{order.po_number ?? "—"}</div>
            </div>
          </div>
          <p className="-mt-2 mb-6 text-xs text-muted-foreground" style={{ fontFamily: "system-ui, sans-serif" }}>
            {x.ocVillkor[0]}<a href={`/${locale}/terms`} target="_blank" rel="noopener noreferrer" className="underline">{x.ocVillkor[1]}</a>{fyll(x.ocVillkor[2], { v: VILLKOR_VERSION })}
          </p>

          {/* Footer / signature */}
          <div className="border-t border-border pt-6 flex flex-col gap-4 sm:flex-row sm:justify-between text-xs text-muted-foreground" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div>
              <div className="font-semibold text-foreground mb-1">{visningsnamn(co)}</div>
              {co.email && <div>{co.email}</div>}
              {co.phone && <div>{co.phone}</div>}
              {co.web && <div>{co.web}</div>}
              {co.bankgiro && <div>Bankgiro: {co.bankgiro}</div>}
              {co.vat && <div>{x.momsreg} {co.vat}</div>}
            </div>
            <div className="sm:text-right text-muted-foreground text-xs sm:max-w-48">
              <p>{x.tack}</p>
              <p className="mt-1">{x.fragorEpost}</p>
            </div>
          </div>

        </div>
      </div>

      <style>{`
        @media print {
          body { background: white !important; }
          .print\\:hidden { display: none !important; }
          @page { margin: 1.5cm; size: A4; }
        }
      `}</style>
    </div>
  );
}
