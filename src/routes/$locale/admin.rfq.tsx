import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/$locale/admin/rfq")({
  component: AdminRfqPage,
});

type RfqItem = {
  id: string;
  product_id: string | null;
  qty: number | null;
  role: string | null;
  unit_price: number | null;
  note: string | null;
  /** Konfiguratorns orderkod -- när den finns ÄR den artikeln, inte products.sku. */
  order_code?: string | null;
  /** Radens namn när familjen saknar katalogpost. */
  item_name?: string | null;
  product?: { sku: string; name: string } | null;
};

type Rfq = {
  id: string;
  /** Vad kunden bad om: quote = bara priser, order = en beställning. */
  intent?: string | null;
  user_id: string;
  status: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  company: string | null;
  org_number: string | null;
  po_number: string | null;
  message: string | null;
  internal_notes: string | null;
  quote_amount: number | null;
  quote_currency: string | null;
  /** Introrabatt i procent; gäller varorna, inte frakten. */
  discount_pct?: number | null;
  /** Frakt exkl. moms, satt i offertverktyget. */
  freight_ex_vat?: number | null;
  created_at: string;
  updated_at: string | null;
  title: string | null;
  hubspot_deal_id: string | null;
  fortnox_order_id: string | null;
  items?: RfqItem[];
};

const STATUSES = [
  { key: "new",        label: "Ny",               dot: "bg-info",                       text: "text-info" },
  { key: "processing", label: "Under behandling",  dot: "bg-warning",      text: "text-warning" },
  { key: "quoted",     label: "Offert skickad",    dot: "bg-quoted",     text: "text-quoted" },
  { key: "accepted",   label: "Accepterad",        dot: "bg-success",     text: "text-success" },
  { key: "rejected",   label: "Avvisad",           dot: "bg-destructive",                text: "text-destructive" },
];

const STATUS_MAP = Object.fromEntries(STATUSES.map((s) => [s.key, s]));

export default function AdminRfqPage() {
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Rfq | null>(null);
  const [items, setItems] = useState<RfqItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [emailSent, setEmailSent] = useState<string | null>(null); // stores status that triggered email
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null);
  const [createOrderError, setCreateOrderError] = useState<string | null>(null);

  // Edit fields for selected
  const [editStatus, setEditStatus] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editQuote, setEditQuote] = useState("");

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase
      .from("rfqs")
      .select("*")
      .order("created_at", { ascending: false });
    setRfqs((data as Rfq[]) ?? []);
    setLoading(false);
  }

  async function openRfq(rfq: Rfq) {
    setSelected(rfq);
    setEditStatus(rfq.status ?? "new");
    setEditNotes(rfq.internal_notes ?? "");
    setEditQuote(rfq.quote_amount?.toString() ?? "");
    setEmailSent(null);
    setCreatedOrderId(null);
    setCreateOrderError(null);

    // Load items with product info
    const { data } = await supabase
      .from("rfq_items")
      .select("id, rfq_id, product_id, qty, role, unit_price, note, order_code, item_name, products(sku, name)")
      .order("sort_order", { ascending: true, nullsFirst: false })
      .eq("rfq_id", rfq.id);
    setItems((data ?? []).map((d: Record<string, unknown>) => ({
      id: d.id as string,
      rfq_id: d.rfq_id as string,
      product_id: d.product_id as string | null,
      qty: d.qty as number | null,
      role: d.role as string | null,
      unit_price: d.unit_price as number | null,
      note: d.note as string | null,
      product: d.products as { sku: string; name: string } | null,
    })));
  }

  // Statuses that trigger a customer notification email
  const EMAIL_STATUSES = ["quoted", "accepted", "rejected"];

  async function save() {
    if (!selected) return;
    setSaving(true);

    const previousStatus = selected.status ?? "new";

    const { data, error } = await supabase
      .from("rfqs")
      .update({
        status: editStatus,
        internal_notes: editNotes || null,
        quote_amount: editQuote ? Number(editQuote) : null,
        quote_currency: "SEK",
        updated_at: new Date().toISOString(),
      })
      .eq("id", selected.id)
      .select()
      .single();

    if (!error && data) {
      setRfqs((prev) => prev.map((r) => r.id === selected.id ? data as Rfq : r));
      setSelected(data as Rfq);

      // Fire customer email when status transitions to a notification-worthy status.
      // The rfqs row above is already saved, so order-status-email re-reads status/
      // amount straight from it by id — it no longer trusts a client payload.
      const statusChanged = editStatus !== previousStatus;
      if (statusChanged && EMAIL_STATUSES.includes(editStatus) && selected.contact_email) {
        fetch(
          "https://buqfbcztspswezwyafxo.supabase.co/functions/v1/order-status-email",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: selected.id, kind: "rfq" }),
          }
        )
          .then((r) => { if (r.ok) setEmailSent(editStatus); })
          .catch(console.error);
      }
    }

    setSaving(false);
  }

  async function createOrder() {
    if (!selected) return;
    setCreatingOrder(true);
    setCreatedOrderId(null);

    // Map RFQ items → order items, using unit_price if admin already set it.
    // Introrabatten dras som på kundens accept (respond_to_quote): på varorna.
    const rabatt = Number(selected.discount_pct ?? 0) / 100;
    const frakt  = Number(selected.freight_ex_vat ?? 0);
    const orderItems = items.map((it) => {
      const unitEx = Math.round(((it as RfqItem & { unit_price?: number | null }).unit_price ?? 0) * (1 - rabatt) * 100) / 100;
      const qty    = it.qty ?? 1;
      return {
        // product_id tas med så orderraden kan knytas till katalogen; namn och
        // pris är ändå snapshots och rör sig inte när produkten ändras.
        product_id:         it.product_id ?? null,
        sku:                it.order_code ?? it.product?.sku ?? "—",
        name:               it.item_name ?? it.product?.name ?? "Okänd produkt",
        qty,
        unit_price_ex_vat:  unitEx,
        total_price_ex_vat: unitEx * qty,
        brand:              "",
      };
    });

    const totalEx  = orderItems.reduce((s, i) => s + i.total_price_ex_vat, 0) + frakt;
    const vatRate  = 0.25;
    const totalInc = totalEx * (1 + vatRate);

    // Ordern och dess rader skapas i EN transaktion via create_order_with_items.
    // Två separata anrop kunde lämna en order utan rader om det andra föll, och
    // en order utan rader går varken att gruppera till inköpsordrar eller att
    // leverera. orders.items fylls av trigger ur order_items -- den skickas
    // därför inte med här.
    const { data, error } = await supabase.rpc("create_order_with_items", {
      p_order: {
        // En RFQ ska ge EN order, hur många gånger knappen än trycks. Nyckeln
        // ligger på RFQ:n eftersom det är den som konverteras -- databasen har
        // ett unikt index på kolumnen, så skyddet gäller även om ett andra
        // klick hinner iväg innan det första svarat.
        idempotency_key:  `rfq:${selected.id}`,
        rfq_id:           selected.id,
        user_id:          selected.user_id ?? null,
        customer_name:    selected.contact_name ?? "",
        customer_company: selected.company ?? null,
        customer_email:   selected.contact_email ?? "",
        customer_org_nr:  selected.org_number ?? null,
        po_number:        selected.po_number ?? null,
        status:           "new",
        payment_status:   "unpaid",
        currency:         selected.quote_currency ?? "SEK",
        vat_rate:         vatRate,
        total_ex_vat:     totalEx || null,
        total_inc_vat:    totalInc || null,
        freight_ex_vat:   frakt > 0 ? frakt : null,
        internal_notes:   selected.internal_notes
          ? `Skapad från RFQ ${selected.id.slice(0, 8).toUpperCase()}.\n${selected.internal_notes}`
          : `Skapad från RFQ ${selected.id.slice(0, 8).toUpperCase()}.`,
      },
      p_items: orderItems,
    });

    setCreatingOrder(false);
    if (!error && data) {
      setCreatedOrderId(data as unknown as string);
      setCreateOrderError(null);
    } else {
      setCreateOrderError(error?.message ?? "Okänt fel vid ordersskapande");
    }
  }

  const { locale } = Route.useParams();

  const filtered = rfqs.filter((r) => {
    if (filterStatus !== "all" && r.status !== filterStatus) return false;
    if (search) {
      const hay = [r.contact_name, r.company, r.contact_email, r.title].join(" ").toLowerCase();
      if (!hay.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  return (
    <div className="container-page py-8 max-w-6xl">
      <h1 className="text-2xl font-semibold tracking-tight mb-1">RFQ / Orderhantering</h1>
      <p className="text-sm text-muted-foreground mb-6">{rfqs.length} totalt · {rfqs.filter((r) => r.status === "new").length} ohanterade</p>

      {/* Filter bar */}
      <div className="flex flex-wrap gap-2 mb-4">
        {[{ key: "all", label: "Alla" }, ...STATUSES].map((s) => (
          <button
            key={s.key}
            onClick={() => setFilterStatus(s.key)}
            className={`text-xs px-3 py-1.5 rounded-full border transition ${
              filterStatus === s.key
                ? "bg-primary text-primary-foreground border-primary"
                : "border-border text-muted-foreground hover:border-info hover:text-foreground"
            }`}
          >
            {s.label}
            {s.key !== "all" && (
              <span className="ml-1 opacity-60">
                ({rfqs.filter((r) => r.status === s.key).length})
              </span>
            )}
          </button>
        ))}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Sök företag, namn, e-post…"
          className="ml-auto text-xs px-3 py-1.5 rounded-md border border-border bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-info"
        />
      </div>

      <div className="grid lg:grid-cols-5 gap-4">
        {/* RFQ list */}
        <div className="lg:col-span-2 rounded-xl border border-border bg-card overflow-hidden">
          {loading && (
            <div className="p-6 text-sm text-muted-foreground animate-pulse">Laddar…</div>
          )}
          {!loading && filtered.length === 0 && (
            <div className="p-6 text-sm text-muted-foreground text-center">Inga RFQs matchar filtret</div>
          )}
          <div className="divide-y divide-border max-h-[75vh] overflow-y-auto">
            {filtered.map((r) => {
              const meta = STATUS_MAP[r.status ?? "new"] ?? STATUS_MAP.new;
              const isSelected = selected?.id === r.id;
              return (
                <button
                  key={r.id}
                  onClick={() => openRfq(r)}
                  className={`w-full text-left flex items-start gap-3 px-4 py-3 transition ${
                    isSelected ? "bg-info/10" : "hover:bg-surface-alt"
                  }`}
                >
                  <span className={`mt-1.5 size-2 rounded-full shrink-0 ${meta.dot}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {/* En beställning och en offertförfrågan kräver olika
                          arbete: den ena ska prissättas och skickas tillbaka,
                          den andra ska verkställas. Det måste synas i listan. */}
                      {/* BÅDA får en märkning. Tidigare fick bara beställningen
                          en, så det enda som sa "offert" var frånvaron av
                          badge -- och frånvaro är ingen signal. En pill bär
                          alltid sin text. */}
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-semibold shrink-0 ${
                        r.intent === "order"
                          ? "bg-success-surface text-success-deep"
                          : "bg-quoted-surface text-quoted-deep"
                      }`}>
                        {r.intent === "order" ? "BESTÄLLNING" : "OFFERT"}
                      </span>
                      <span className="text-sm font-medium truncate">{r.company ?? r.contact_name ?? "Okänd"}</span>
                    </div>
                    <div className="text-xs text-muted-foreground truncate">{r.contact_email}</div>
                    <div className="text-[10px] text-muted-foreground/60 mt-0.5">
                      {new Date(r.created_at).toLocaleDateString("sv-SE")}
                      {r.quote_amount && ` · ${r.quote_amount.toLocaleString("sv-SE")} kr`}
                    </div>
                  </div>
                  <span className={`text-[10px] shrink-0 ${meta.text}`}>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Detail panel */}
        <div className="lg:col-span-3">
          {!selected ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground h-full flex items-center justify-center">
              Välj en RFQ i listan
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="px-5 py-4 border-b border-border bg-surface-alt/40">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-semibold">{selected.company ?? selected.contact_name ?? "Okänd kund"}</h2>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                    selected.intent === "order"
                      ? "bg-success-surface text-success-deep"
                      : "bg-quoted-surface text-quoted-deep"
                  }`}>
                    {selected.intent === "order" ? "BESTÄLLNING" : "OFFERT"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{selected.id.slice(0, 8)}… · {new Date(selected.created_at).toLocaleString("sv-SE")}</p>
                {/* Sägs i klartext, för det var precis frågan: har en order lagts? */}
                <p className="text-xs mt-1.5 text-muted-foreground">
                  {selected.intent === "order"
                    ? "Kunden har beställt. Prissätt och bekräfta — ordern skapas när du klickar Skapa order."
                    : "Offertförfrågan. Ingen order är lagd, och ingen skapas förrän du gör det själv."}
                </p>
              </div>

              <div className="p-5 space-y-5">
                {/* Contact info */}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <Field label="Namn" value={selected.contact_name} />
                  <Field label="E-post" value={selected.contact_email} link={`mailto:${selected.contact_email}`} />
                  <Field label="Telefon" value={selected.contact_phone} />
                  <Field label="Företag" value={selected.company} />
                  <Field label="HubSpot Deal" value={selected.hubspot_deal_id} />
                  <Field label="Fortnox Order" value={selected.fortnox_order_id} />
                </div>

                {selected.message && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-1 uppercase tracking-wider">Meddelande</div>
                    <p className="text-sm bg-surface-alt rounded-md p-3 text-foreground/80">{selected.message}</p>
                  </div>
                )}

                {/* Items */}
                {items.length > 0 && (
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">Produkter ({items.length})</div>
                    <div className="rounded-md border border-border overflow-hidden">
                      <table className="w-full text-xs">
                        <thead className="bg-surface-alt">
                          <tr>
                            <th className="text-left px-3 py-2 text-muted-foreground font-medium">SKU</th>
                            <th className="text-left px-3 py-2 text-muted-foreground font-medium">Produkt</th>
                            <th className="text-right px-3 py-2 text-muted-foreground font-medium">Qty</th>
                            <th className="text-left px-3 py-2 text-muted-foreground font-medium">Roll</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {items.map((item) => (
                            <tr key={item.id} className="hover:bg-surface-alt/50">
                              <td className="px-3 py-2 font-mono text-[10px]">{item.order_code ?? item.product?.sku ?? "—"}</td>
                              <td className="px-3 py-2 truncate max-w-[160px]">{item.item_name ?? item.product?.name ?? "Okänd produkt"}</td>
                              <td className="px-3 py-2 text-right font-medium">{item.qty ?? 1}</td>
                              <td className="px-3 py-2 text-muted-foreground">{item.role ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Edit section */}
                <div className="border-t border-border pt-4 space-y-3">
                  <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Hantera RFQ</div>

                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full text-sm rounded-md border border-border bg-card px-3 py-1.5 text-foreground focus:outline-none focus:ring-1 focus:ring-info"
                    >
                      {STATUSES.map((s) => (
                        <option key={s.key} value={s.key}>{s.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Offertbelopp (SEK)</label>
                    <input
                      type="number"
                      value={editQuote}
                      onChange={(e) => setEditQuote(e.target.value)}
                      placeholder="0"
                      className="w-full text-sm rounded-md border border-border bg-card px-3 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-info"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Interna noteringar</label>
                    <textarea
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      rows={3}
                      placeholder="Anteckningar, nästa steg…"
                      className="w-full text-sm rounded-md border border-border bg-card px-3 py-1.5 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-info resize-none"
                    />
                  </div>

                  <button
                    onClick={save}
                    disabled={saving}
                    className="w-full text-sm font-medium px-4 py-2 rounded-md bg-info text-primary-foreground hover:opacity-90 disabled:opacity-50 transition"
                  >
                    {saving ? "Sparar…" : "Spara ändringar"}
                  </button>

                  {emailSent && (
                    <div className="flex items-center gap-2 text-xs text-success bg-success/10 rounded-md px-3 py-2">
                      <span>✓</span>
                      <span>
                        E-post skickad till <strong>{selected.contact_email}</strong>
                        {" "}(status: {STATUS_MAP[emailSent]?.label ?? emailSent})
                      </span>
                    </div>
                  )}

                  {/* Send quote email */}
                  {selected.contact_email && (
                    <a
                      href={buildQuoteMailto(selected, items, editQuote)}
                      className="block w-full text-center text-sm font-medium px-4 py-2 rounded-md border border-border hover:border-info hover:text-info transition"
                    >
                      ✉ Skicka offert via e-post
                    </a>
                  )}

                  {/* Offert document link — always visible when there are items */}
                  {items.length > 0 && (
                    <a
                      href={`/${locale}/admin/offert/${selected.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="block w-full text-center text-sm font-medium px-4 py-2 rounded-md border border-quoted text-quoted-deep hover:bg-quoted-surface transition"
                    >
                      📄 Öppna / redigera offert (OE)
                    </a>
                  )}

                  {/* Create order from accepted RFQ */}
                  {selected.status === "accepted" && (
                    <div className="pt-2 border-t border-border space-y-2">
                      {createdOrderId ? (
                        <div className="rounded-md bg-success-surface border border-success px-4 py-3 text-sm space-y-1">
                          <p className="font-semibold text-success-deep">✓ Order skapad!</p>
                          <div className="flex gap-3">
                            <a href={`/${locale}/admin/orders`} className="text-info text-xs underline hover:opacity-80">
                              Orderhantering →
                            </a>
                            <a href={`/${locale}/admin/orderbekraftelse/${createdOrderId}`} target="_blank" rel="noreferrer" className="text-info text-xs underline hover:opacity-80">
                              Öppna OC →
                            </a>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={createOrder}
                            disabled={creatingOrder}
                            className="w-full text-sm font-medium px-4 py-2.5 rounded-md bg-success text-white hover:opacity-90 disabled:opacity-50 transition"
                          >
                            {creatingOrder ? "Skapar order…" : "📦 Skapa order"}
                          </button>
                          {createOrderError && (
                            <p className="text-xs text-destructive">{createOrderError}</p>
                          )}
                        </>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Skapar ett orderdokument. Sätt priser i offerten innan du skapar ordern.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function buildQuoteMailto(rfq: Rfq, items: RfqItem[], quoteAmount: string): string {
  const name = rfq.contact_name ?? rfq.company ?? "Kund";
  const amount = quoteAmount ? `${Number(quoteAmount).toLocaleString("sv-SE")} SEK` : "se bifogad offert";
  const productLines = items.length > 0
    ? items.map(i => `  • ${i.order_code ?? i.product?.sku ?? "—"} × ${i.qty ?? 1}  ${i.item_name ?? i.product?.name ?? ""}`).join("\n")
    : "  (inga produktrader)";

  const body = [
    `Hej ${name},`,
    "",
    `Tack för din offertförfrågan (ref: ${rfq.id.slice(0, 8).toUpperCase()}).`,
    "",
    "Vi har granskat dina önskemål och kan erbjuda följande:",
    "",
    `Offertbelopp: ${amount}`,
    "",
    "Ingående produkter:",
    productLines,
    "",
    rfq.message ? `Din förfrågan: "${rfq.message.slice(0, 200)}"` : "",
    "",
    "Betalningsvillkor: faktura 30 dagar netto efter kreditprövning, annars förskott",
    "Frakt: enligt offerten",
    "Leveranstid: se respektive produkt",
    "",
    "Har du frågor är du välkommen att kontakta oss.",
    "",
    "Med vänliga hälsningar",
    "Maskinval",
    "info@maskinval.se",
  ].filter(l => l !== undefined).join("\n");

  return `mailto:${rfq.contact_email}?subject=${encodeURIComponent(`Offert från Maskinval — ref ${rfq.id.slice(0, 8).toUpperCase()}`)}&body=${encodeURIComponent(body)}`;
}

function Field({ label, value, link }: { label: string; value: string | null | undefined; link?: string }) {
  if (!value) return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-muted-foreground/40 text-sm">—</div>
    </div>
  );
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      {link ? (
        <a href={link} className="text-sm text-info hover:underline break-all">{value}</a>
      ) : (
        <div className="text-sm text-foreground break-all">{value}</div>
      )}
    </div>
  );
}
