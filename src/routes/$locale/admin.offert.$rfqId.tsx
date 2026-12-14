/**
 * /admin/offert/:rfqId
 * Admin-editable Offert (OE) document — edit line-item prices, notes, terms,
 * then print/save as PDF or email a read-only link to the customer.
 */
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { analyzeDocument, type QuoteExtraction } from "@/lib/document-ai";
import { supabase } from "@/integrations/supabase/client";
import { lasMomsbesked, momsnot, momsrad, SVENSK_MOMS, type Momsbesked } from "@/lib/moms";
import { arValuta, inkopIOffertvaluta, lasPaslag, omraknat, STANDARD_PASLAG, tillKronor, valutakod, valutanot } from "@/lib/valuta";
import { hamtaValutakurs } from "@/lib/valuta.functions";
import { useAdminGuard } from "@/lib/auth-context";
import { fetchCompanySettings, type CompanySettings } from "@/lib/company-settings";
import { AVSLUTADE_ORDERSTATUS, BETALVILLKOR_KAND, BETALVILLKOR_NY } from "@/lib/villkor";
import { faktiskMarginal, giltigMarginal, saljpris, STANDARD_MARGINAL } from "@/lib/marginal";
import { tolkaFrakt } from "@/lib/korgpris";

export const Route = createFileRoute("/$locale/admin/offert/$rfqId")({
  component: AdminOffertPage,
});

type RfqItem = {
  id: string;
  product_id: string | null;
  qty: number | null;
  unit_price: number | null;
  note: string | null;
  /** Konfiguratorns orderkod -- när den finns ÄR den artikeln, inte products.sku. */
  order_code?: string | null;
  /** Radens namn när familjen saknar katalogpost. */
  item_name?: string | null;
  product?: { sku: string; name: string; brand?: { slug: string; name: string } | null } | null;
};

type Rfq = {
  id: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  company: string | null;
  org_number: string | null;
  po_number: string | null;
  message: string | null;
  quote_amount: number | null;
  quote_currency: string | null;
  discount_pct: number | null;
  /** Frakt exkl. moms (villkoren avsnitt 3). Introrabatten gäller inte frakten. */
  freight_ex_vat?: number | null;
  status: string | null;
  created_at: string;
};


function fmt(n: number, currency = "SEK") {
  return n.toLocaleString("sv-SE", { style: "currency", currency, maximumFractionDigits: 0 });
}

/** Som fmt, men med ören: ett inköpspris på 37,50 kr ska inte visas som 38 kr. */
function fmtExakt(n: number, currency = "SEK") {
  return n.toLocaleString("sv-SE", { style: "currency", currency, maximumFractionDigits: 2 });
}

function docRef(rfqId: string) {
  return `OE-${rfqId.slice(0, 8).toUpperCase()}`;
}

/**
 * Leverantörens pris på en rad är vårt inköpspris; kundens pris är inköp plus
 * marginal. Bara i sidans minne: rfq_items går att läsa för kunden, så
 * inköpspriset sparas aldrig där.
 */
type Inkopsrad = {
  /** Inköpet i offertens valuta. */
  pris: number;
  marginal: number;
  kalla: "artikel" | "standard";
  /** Leverantörens eget pris när det räknades om från en annan valuta. */
  ursprung?: { pris: number; valuta: string };
};

/** Kronor per enhet från Riksbanken, eller ett fel att visa. Gissar aldrig. */
async function hamtaKurs(valuta: string): Promise<{ kurs: number; datum: string } | { fel: string }> {
  if (!arValuta(valuta)) return { fel: `${valuta} går inte att räkna om (bara SEK, EUR, USD och GBP)` };
  try {
    return await hamtaValutakurs({ data: { valuta } });
  } catch {
    return { fel: "Kunde inte nå Riksbanken" };
  }
}

const kursText = (kurs: number) => kurs.toLocaleString("sv-SE", { maximumFractionDigits: 4 });

/**
 * products.margin per artikel-id. Kolumnen är låst för direkt läsning
 * (20260602050000) och nås bara genom den admin-spärrade RPC:n; null när den
 * inte gick att läsa.
 */
async function hamtaMarginaler(): Promise<Map<string, number | null> | null> {
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string) => Promise<{ data: unknown; error: unknown }>;
  }).rpc("admin_list_product_pricing");
  if (error || !Array.isArray(data)) return null;
  return new Map(
    (data as { id: string; margin: number | string | null }[]).map((r) => [r.id, r.margin == null ? null : Number(r.margin)]),
  );
}

/**
 * Adminens rad under benämningen: inköpet och den marginal priset faktiskt
 * ger. Ändras priset för hand följer marginalen med. Syns aldrig på utskriften.
 */
function Inkopsinfo({ rad, pris, currency, omraknad }: { rad: Inkopsrad; pris: number; currency: string; omraknad: boolean }) {
  const procent = (x: number) => x.toLocaleString("sv-SE", { maximumFractionDigits: 1 });
  const fm = faktiskMarginal(rad.pris, pris);
  const kalla = rad.kalla === "artikel" ? "artikelns" : "standard";
  const avviker = fm == null || Math.abs(fm - rad.marginal) >= 0.05;
  const farg = fm == null || fm <= 0
    ? "text-destructive"
    : fm < rad.marginal - 0.05 ? "text-amber-700" : "text-muted-foreground";
  return (
    <div
      className={`print:hidden mt-1 text-[11px] ${farg}`}
      title={`Säljpris = inköp ÷ ${procent(1 - rad.marginal / 100)}${omraknad ? ". Inköpet är omräknat med samma kurs och påslag som priset." : ""}${rad.ursprung ? `. Leverantören offererade ${fmtExakt(rad.ursprung.pris, rad.ursprung.valuta)}, omräknat med Riksbankens kurs.` : ""}`}
    >
      Inköp {fmtExakt(rad.pris, currency)}
      {rad.ursprung && <> (lev. {fmtExakt(rad.ursprung.pris, rad.ursprung.valuta)})</>}
      {" "}· marginal {fm == null ? "—" : `${procent(fm)} %`}{" "}
      ({avviker ? `${kalla} ${rad.marginal} %` : kalla})
    </div>
  );
}

export default function AdminOffertPage() {
  const { locale, rfqId } = Route.useParams();
  const { isAdmin, authLoading } = useAdminGuard();
  const navigate = useNavigate();

  const [company, setCompany] = useState<CompanySettings | null>(null);
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [items, setItems] = useState<RfqItem[]>([]);
  const [loading, setLoading] = useState(true);
  // Momsen följer kunden (momsregel i databasen): 25 %, omvänd
  // betalningsskyldighet inom EU med momsnummer, eller export.
  const [moms, setMoms] = useState<Momsbesked>(SVENSK_MOMS);
  useEffect(() => {
    (supabase as unknown as { rpc: (fn: string, a: Record<string, unknown>) => Promise<{ data: unknown }> })
      .rpc("momsbesked", { p_rfq_id: rfqId })
      .then(({ data }) => setMoms(lasMomsbesked(data)))
      .catch(() => setMoms(SVENSK_MOMS));
  }, [rfqId]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [quoteReading, setQuoteReading] = useState(false);
  const [quoteReadMsg, setQuoteReadMsg] = useState<string | null>(null);
  const [copiedBrand, setCopiedBrand] = useState<string | null>(null);
  const [discountPct, setDiscountPct] = useState(0);
  const [frakt, setFrakt] = useState(0);
  const [firstTimer, setFirstTimer] = useState(false);
  const quoteFileRef = useRef<HTMLInputElement>(null);

  // Document-level editable fields
  const [validDays, setValidDays] = useState("30");
  const [deliveryWeeks, setDeliveryWeeks] = useState("4–6 veckor");
  const [paymentTerms, setPaymentTerms] = useState(BETALVILLKOR_NY);
  const [footerNote, setFooterNote] = useState("");
  const [currency, setCurrency] = useState("SEK");
  // Offert i kundens valuta (ägaren 2026-11-13): Riksbankens kurs + påslag.
  // kursInfo finns när priserna har räknats om från kronor.
  const [kursInfo, setKursInfo] = useState<{ kurs: number; datum: string; paslag: number } | null>(null);
  const [paslag, setPaslag] = useState(STANDARD_PASLAG);
  const [valutaArbetar, setValutaArbetar] = useState(false);
  const [valutaFel, setValutaFel] = useState<string | null>(null);

  // Per-line edit state: { [itemId]: { qty, price, note } }
  const [lineEdits, setLineEdits] = useState<
    Record<string, { qty: number; price: number; note: string }>
  >({});
  // Fel från databasen när offerten sparas eller skickas.
  const [sparFel, setSparFel] = useState<string | null>(null);
  // Inköpspris och marginal per rad, från en inläst leverantörsoffert.
  const [inkop, setInkop] = useState<Record<string, Inkopsrad>>({});

  useEffect(() => {
    if (authLoading) return;
    if (!isAdmin) { navigate({ to: "/$locale/login", params: { locale } }); return; }
    load();
  }, [isAdmin, authLoading]);

  async function load() {
    setLoading(true);
    const [{ data: rfqData }, { data: itemData }, co] = await Promise.all([
      supabase.from("rfqs").select("*").eq("id", rfqId).single(),
      supabase
        .from("rfq_items")
        .select("id, product_id, qty, unit_price, note, order_code, item_name, products(sku, name, brand:brands(slug, name))")
        .eq("rfq_id", rfqId)
        .order("sort_order", { ascending: true, nullsFirst: false }),
      fetchCompanySettings(),
    ]);
    setCompany(co);
    if (rfqData) {
      setRfq(rfqData as Rfq);
      setCurrency((rfqData as Rfq).quote_currency ?? "SEK");
      const v = rfqData as unknown as { valutakurs?: number | null; valutakurs_datum?: string | null; valutapaslag?: number | null };
      if (v.valutakurs) setKursInfo({ kurs: Number(v.valutakurs), datum: v.valutakurs_datum ?? "", paslag: Number(v.valutapaslag ?? STANDARD_PASLAG) });
      supabase.from("site_content").select("value").eq("key", "valuta.paslag").maybeSingle()
        .then(({ data }) => setPaslag(lasPaslag(data?.value)));
      setDiscountPct(Number((rfqData as Rfq).discount_pct ?? 0));
      setFrakt(Number((rfqData as Rfq).freight_ex_vat ?? 0));
      // Saknar förfrågan frakt föreslås standardfrakten -- samma belopp som
      // kunden såg i inköpslistan. Sparas först när offerten sparas.
      if (!(Number((rfqData as Rfq).freight_ex_vat ?? 0) > 0)) {
        supabase.from("site_content").select("value").eq("key", "frakt.standard").maybeSingle()
          .then(({ data }) => { const f = tolkaFrakt(data?.value ?? null); if (f) setFrakt((nu) => (nu > 0 ? nu : f)); });
      }
      // First-time customer? (no other RFQs from this contact email)
      const email = (rfqData as { contact_email?: string | null }).contact_email;
      if (email) {
        const { count } = await supabase
          .from("rfqs")
          .select("id", { count: "exact", head: true })
          .eq("contact_email", email)
          .neq("id", rfqId);
        setFirstTimer((count ?? 0) === 0);
        // Villkoren avsnitt 6: kredit (30 dagar) efter kreditprövning, annars
        // förskott. Förslaget nedan är bara en utgångspunkt -- ägaren avgör per
        // kund och ändrar fältet.
        const { count: avslutade } = await supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .eq("customer_email", email)
          .in("status", AVSLUTADE_ORDERSTATUS);
        setPaymentTerms((avslutade ?? 0) > 0 ? BETALVILLKOR_KAND : BETALVILLKOR_NY);
      }
    }
    const mapped: RfqItem[] = (itemData ?? []).map((d: Record<string, unknown>) => ({
      id: d.id as string,
      product_id: d.product_id as string | null,
      qty: d.qty as number | null,
      unit_price: d.unit_price as number | null,
      note: d.note as string | null,
      // Konfigurerad rad: koden ÄR artikeln. products bär bara serien.
      order_code: (d.order_code as string | null) || null,
      item_name: (d.item_name as string | null) || null,
      product: d.products as { sku: string; name: string; brand?: { slug: string; name: string } | null } | null,
    }));
    setItems(mapped);
    // Seed line edits from saved values
    const seed: Record<string, { qty: number; price: number; note: string }> = {};
    for (const it of mapped) {
      seed[it.id] = {
        qty: it.qty ?? 1,
        price: it.unit_price ?? 0,
        note: it.note ?? "",
      };
    }
    setLineEdits(seed);
    setLoading(false);
  }

  // Kund utanför Sverige: föreslå euro (ägaren 2026-11-13).
  const kundland = String((rfq as unknown as { invoice_country?: string | null; address_country?: string | null } | null)?.invoice_country
    || (rfq as unknown as { address_country?: string | null } | null)?.address_country || "").toUpperCase();
  const utlandsk = kundland !== "" && !["SE", "SVERIGE", "SWEDEN"].includes(kundland);

  // Computed totals
  const lineItems = items.map((it) => {
    const e = lineEdits[it.id] ?? { qty: it.qty ?? 1, price: it.unit_price ?? 0, note: "" };
    return { ...it, editQty: e.qty, editPrice: e.price, editNote: e.note, lineTotal: e.qty * e.price };
  });
  const totalEx = lineItems.reduce((s, l) => s + l.lineTotal, 0);
  const discountAmt = totalEx * (discountPct / 100);
  const netEx = totalEx - discountAmt + frakt;
  const vatAmt  = netEx * moms.sats;
  const totalInc = netEx + vatAmt;

  function setLine(id: string, field: "qty" | "price" | "note", value: string | number) {
    setLineEdits((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? { qty: 1, price: 0, note: "" }), [field]: value },
    }));
    setSaved(false);
  }

  /** Räknar om alla radpriser och frakten från kronor till valutan. */
  async function raknaOm(valuta: string) {
    if (!arValuta(valuta) || currency !== "SEK") return;
    setValutaArbetar(true);
    setValutaFel(null);
    const svar = await hamtaKurs(valuta);
    setValutaArbetar(false);
    if ("fel" in svar) { setValutaFel(svar.fel); return; }
    setLineEdits((prev) => Object.fromEntries(Object.entries(prev).map(([id, e]) => [id, { ...e, price: omraknat(e.price, svar.kurs, paslag) }])));
    // Inköpet räknas om på samma sätt, så att marginalen som visas är den som lades på.
    setInkop((prev) => Object.fromEntries(Object.entries(prev).map(([id, r]) => [id, { ...r, pris: omraknat(r.pris, svar.kurs, paslag) }])));
    setFrakt((f) => omraknat(f, svar.kurs, paslag));
    setCurrency(valuta);
    setKursInfo({ kurs: svar.kurs, datum: svar.datum, paslag });
    setSaved(false);
  }

  /**
   * Tillbaka till kronor med samma kurs och påslag som omräkningen. Saknas
   * den (offerten sparades i euro utan kurs) räknas priserna om med dagens
   * kurs, utan påslag att dra av -- valutan byts aldrig på samma siffror.
   */
  async function tillbakaTillKronor() {
    if (currency === "SEK") return;
    setValutaFel(null);
    let kurs = kursInfo?.kurs ?? 0;
    let avPaslag = kursInfo?.paslag ?? 0;
    if (!kursInfo) {
      setValutaArbetar(true);
      const svar = await hamtaKurs(currency);
      setValutaArbetar(false);
      if ("fel" in svar) { setValutaFel(`${svar.fel}. Offerten ligger kvar i ${currency}.`); return; }
      kurs = svar.kurs;
      avPaslag = 0;
    }
    if (!(kurs > 0)) { setValutaFel(`Ingen kurs för ${currency}. Offerten ligger kvar i ${currency}.`); return; }
    // Kursen är prövad ovan; tillKronor ger null bara för ett ogiltigt belopp.
    const k = (x: number) => tillKronor(x, kurs, avPaslag) ?? 0;
    setLineEdits((prev) => Object.fromEntries(Object.entries(prev).map(([id, e]) => [id, { ...e, price: k(e.price) }])));
    setInkop((prev) => Object.fromEntries(Object.entries(prev).map(([id, r]) => [id, { ...r, pris: k(r.pris) }])));
    setFrakt((f) => k(f));
    setCurrency("SEK");
    setKursInfo(null);
    setSaved(false);
  }

  /**
   * Sparar offerten med kursen den räknades om med. Saknas kurskolumnerna
   * (migrationen 20261113070000 inte körd) sparas offerten ändå, utan dem --
   * en offert får aldrig stoppas av spårningsuppgifterna.
   */
  async function uppdateraOffert(falt: Record<string, unknown>): Promise<{ message: string } | null> {
    const medKurs = { ...falt, valutakurs: kursInfo?.kurs ?? null, valutakurs_datum: kursInfo?.datum || null, valutapaslag: kursInfo ? kursInfo.paslag : null };
    const { error } = await supabase.from("rfqs").update(medKurs as never).eq("id", rfqId);
    if (error && /valuta/i.test(error.message)) {
      const { error: utanKurs } = await supabase.from("rfqs").update(falt as never).eq("id", rfqId);
      return utanKurs;
    }
    return error;
  }

  async function save(): Promise<boolean> {
    setSaving(true);
    setSparFel(null);
    const fel: string[] = [];
    // Save each line's unit_price, qty, note back to rfq_items
    for (const it of lineItems) {
      const { error } = await supabase
        .from("rfq_items")
        .update({ unit_price: it.editPrice, qty: it.editQty, note: it.editNote || null })
        .eq("id", it.id);
      if (error) fel.push(error.message);
    }
    // Also update quote_amount on the RFQ
    const offertFel = await uppdateraOffert({ quote_amount: totalInc, quote_currency: currency, discount_pct: discountPct, freight_ex_vat: frakt > 0 ? frakt : null });
    if (offertFel) fel.push(offertFel.message);
    setSaving(false);
    // Aldrig "Sparat" när databasen nekade: priserna ligger kvar på sidan.
    if (fel.length) { setSparFel(`Kunde inte spara: ${fel[0]}`); return false; }
    setSaved(true);
    return true;
  }

  async function sendToCustomer() {
    if (!rfq) return;
    // Vi ger aldrig fri frakt (ägaren 2026-10-08 och 2026-12-12): en offert
    // utan fraktbelopp går inte att skicka.
    if (frakt <= 0) { setSparFel("Ange frakt innan offerten skickas. Vi ger aldrig fri frakt."); return; }
    setSending(true);
    // Write the quote first — order-status-email re-reads status/amount straight
    // from this row by id, so it must already reflect what we're about to send.
    const offertFel = await uppdateraOffert({ status: "quoted", quote_amount: totalInc, quote_currency: currency, freight_ex_vat: frakt > 0 ? frakt : null });
    if (offertFel) {
      // Mejlet läser offerten ur databasen; utan sparad offert skickas inget.
      setSparFel(`Offerten skickades inte: ${offertFel.message}`);
      setSending(false);
      return;
    }
    await fetch("https://buqfbcztspswezwyafxo.supabase.co/functions/v1/order-status-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rfqId, kind: "rfq", locale }),
    }).catch(console.error);
    setSending(false);
    setSent(true);
  }

  async function readSupplierQuote(file: File) {
    setQuoteReading(true);
    setQuoteReadMsg(null);
    try {
      const extracted = await analyzeDocument(file, "quote") as QuoteExtraction;
      const { items: extractedItems, currency: extractedCurrency, delivery_weeks } = extracted;

      // Offertens valuta följer kunden (kronor, euro för den utanför Sverige
      // via raknaOm), aldrig leverantören: en tysk distributör som offererar i
      // euro gör inte en svensk kunds offert till en europeisk. Leverantörens
      // priser räknas i stället om till offertens valuta.
      // Leverantörens betalningsvillkor gäller mellan leverantören och oss --
      // kundens villkor är våra (avsnitt 6) och skrivs inte över här.

      // Map extracted items onto existing line edits by position
      if (extractedItems?.length) {
        const angiven = valutakod(extractedCurrency);
        const fran = angiven ?? currency;
        let franKurs: number | null = null;
        let tillKurs: number | null = null;
        let tillPaslag = paslag;
        const kurstext: string[] = [];
        if (fran !== currency) {
          const nej = (fel: string) =>
            setQuoteReadMsg(`Leverantören offererade i ${fran}, offerten är i ${currency}: ${fel}. Inga priser fördes in.`);
          if (fran !== "SEK") {
            const r = await hamtaKurs(fran);
            if ("fel" in r) { nej(r.fel); return; }
            franKurs = r.kurs;
            kurstext.push(`Riksbankens kurs ${kursText(r.kurs)} kr/${fran} (${r.datum})`);
          }
          if (currency !== "SEK") {
            // Offerten räknad om från kronor: samma kurs och påslag som dess
            // egna priser, så att valutanoten på offerten stämmer för raden.
            if (kursInfo) {
              tillKurs = kursInfo.kurs;
              tillPaslag = kursInfo.paslag;
              kurstext.push(`offertens kurs ${kursText(kursInfo.kurs)} kr/${currency} och ${kursInfo.paslag} % påslag`);
            } else {
              const r = await hamtaKurs(currency);
              if ("fel" in r) { nej(r.fel); return; }
              tillKurs = r.kurs;
              kurstext.push(`Riksbankens kurs ${kursText(r.kurs)} kr/${currency} (${r.datum}) och ${paslag} % påslag`);
            }
          }
        }
        if (delivery_weeks) setDeliveryWeeks(delivery_weeks);

        // Leverantörens pris är vårt inköpspris. Kundens pris = inköp ÷
        // (1 − marginal/100), med artikelns marginal när raden har en artikel
        // och standarden 20 % annars. Förut blev inköpspriset kundens pris.
        const marginaler = await hamtaMarginaler();
        const nya: Record<string, Inkopsrad & { saljpris: number; note: string | null }> = {};
        // Match by index — supplier quote rows align with RFQ items positionally
        items.forEach((it, idx) => {
          const sup = extractedItems[idx];
          if (sup?.unit_price_ex_vat == null) return;
          const pris = inkopIOffertvaluta(sup.unit_price_ex_vat, fran, currency, { franKurs, tillKurs, paslag: tillPaslag });
          if (pris == null) return; // kurserna är hämtade ovan; hit kommer bara ett ogiltigt pris
          const egen = it.product_id ? marginaler?.get(it.product_id) : undefined;
          const marginal = giltigMarginal(egen);
          nya[it.id] = {
            pris,
            marginal,
            kalla: egen != null && egen === marginal ? "artikel" : "standard",
            ursprung: fran !== currency ? { pris: sup.unit_price_ex_vat, valuta: fran } : undefined,
            saljpris: Math.round(saljpris(pris, marginal) * 100) / 100,
            note: sup.note,
          };
        });
        setLineEdits((prev) => {
          const updated = { ...prev };
          for (const it of items) {
            const n = nya[it.id];
            if (!n) continue;
            updated[it.id] = {
              qty: prev[it.id]?.qty ?? it.qty ?? 1,
              price: n.saljpris,
              note: n.note ?? prev[it.id]?.note ?? "",
            };
          }
          return updated;
        });
        setInkop((prev) => {
          const updated = { ...prev };
          for (const [id, { pris, marginal, kalla, ursprung }] of Object.entries(nya)) updated[id] = { pris, marginal, kalla, ursprung };
          return updated;
        });
        const rader = Object.values(nya);
        const satser = [...new Set(rader.map((r) => r.marginal))];
        const marginaltext = satser.length === 1 ? `${satser[0]} % marginal` : "artiklarnas marginal";
        const valutadel = fran !== currency ? ` (${fran} omräknat till ${currency} med ${kurstext.join(", sedan ")})` : "";
        setQuoteReadMsg(
          rader.length === 0
            ? "Inga radpriser hittades i dokumentet."
            : `${angiven ? "✓" : "⚠"} ${rader.length} av ${items.length} rader prissatta: leverantörens pris som inköp${valutadel}, ${marginaltext} pålagd.` +
                (marginaler ? "" : ` Artiklarnas marginal gick inte att läsa – ${STANDARD_MARGINAL} % användes.`) +
                (angiven ? "" : ` Dokumentet angav ingen valuta – priserna lästes som ${currency}. Kontrollera mot offerten.`),
        );
      } else {
        if (delivery_weeks) setDeliveryWeeks(delivery_weeks);
        setQuoteReadMsg("Inga radpriser hittades i dokumentet.");
      }
      setSaved(false);
    } catch (err) {
      setQuoteReadMsg("Kunde inte läsa dokumentet. Försök med en tydligare bild.");
      console.error(err);
    } finally {
      setQuoteReading(false);
    }
  }

  if (loading) return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="size-6 rounded-full border-2 border-info/30 border-t-info animate-spin" />
    </div>
  );

  if (!rfq) return <div className="container-page py-16 text-muted-foreground">RFQ hittades inte.</div>;

  const co = company ?? { name: "—", org: "", address: "", postal: "", email: "", phone: "", web: "", bankgiro: "", vat: "" };
  const today = new Date().toLocaleDateString("sv-SE");
  const validUntil = new Date(Date.now() + Number(validDays) * 86400000).toLocaleDateString("sv-SE");

  // ── Supplier RFQ routing: group lines by manufacturer so each supplier can be
  // quoted separately, with a ready-to-send offert template per brand. ─────────
  const supplierGroups = (() => {
    const m = new Map<string, RfqItem[]>();
    for (const it of items) {
      const brand = it.product?.brand?.name ?? "Övrigt / okänt märke";
      const arr = m.get(brand) ?? [];
      arr.push(it);
      m.set(brand, arr);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  })();

  function supplierTemplate(brand: string, list: RfqItem[]) {
    const ref = docRef(rfqId);
    const lines = list
      .map((it) => {
        const qty = lineEdits[it.id]?.qty ?? it.qty ?? 1;
        return `- ${it.order_code ?? it.product?.sku ?? "?"}  ${it.item_name ?? it.product?.name ?? ""}  ×${qty}`;
      })
      .join("\n");
    return `Offertförfrågan – ${brand}
Vår referens: ${ref}
Slutkund/projekt: ${rfq?.company || rfq?.contact_name || "—"}

Hej,
vi vill begära offert på följande ${brand}-artiklar:

${lines}

Vänligen ange nettopris (ex. moms) per styck samt leveranstid.
Tack på förhand!

${co.name}`;
  }

  async function copyTemplate(brand: string, list: RfqItem[]) {
    try {
      await navigator.clipboard.writeText(supplierTemplate(brand, list));
      setCopiedBrand(brand);
      setTimeout(() => setCopiedBrand(null), 1800);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="min-h-screen bg-muted/30">
      {/* ── Admin toolbar (hidden on print) ──────────────────────────────── */}
      <div className="print:hidden sticky top-0 z-30 bg-card border-b border-border px-6 py-3 flex items-center gap-3 flex-wrap">
        <a href={`/${locale}/admin/rfq`} className="text-xs text-muted-foreground hover:text-foreground">← RFQ-lista</a>
        <span className="text-muted-foreground/40">|</span>
        <span className="text-sm font-semibold text-foreground">Offert {docRef(rfqId)}</span>
        <div className="ml-auto flex items-center gap-2 flex-wrap">
          {/* Supplier quote upload */}
          <input ref={quoteFileRef} type="file" accept="image/*,application/pdf" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) readSupplierQuote(f); e.target.value = ""; }} />
          <button
            onClick={() => quoteFileRef.current?.click()}
            disabled={quoteReading || valutaArbetar}
            title="Ladda upp leverantörsoffert — AI extraherar priser per rad"
            className="px-3 py-1.5 text-xs rounded-md border border-dashed border-border text-muted-foreground hover:border-info hover:text-info transition disabled:opacity-50 flex items-center gap-1"
          >
            {quoteReading
              ? <><span className="size-2.5 rounded-full border border-info/40 border-t-info animate-spin" /> Läser…</>
              : <>📎 Läs in leverantörsoffert</>}
          </button>
          {quoteReadMsg && (
            <span className={`text-xs ${quoteReadMsg.startsWith("✓") ? "text-success-deep" : quoteReadMsg.startsWith("⚠") ? "text-amber-700" : "text-destructive"}`}>
              {quoteReadMsg}
            </span>
          )}
          <button
            onClick={save}
            disabled={saving}
            className="px-4 py-1.5 text-sm rounded-md border border-border hover:border-info text-foreground hover:text-info transition disabled:opacity-50"
          >
            {saving ? "Sparar…" : saved ? "✓ Sparat" : "Spara priser"}
          </button>
          {sparFel && <span role="alert" className="text-xs text-destructive">{sparFel}</span>}
          <button
            onClick={() => window.print()}
            className="px-4 py-1.5 text-sm rounded-md bg-info text-primary-foreground hover:opacity-90 transition"
          >
            🖨 Skriv ut / Spara PDF
          </button>
          {rfq.contact_email && (
            <button
              onClick={sendToCustomer}
              disabled={sending || sent}
              className="px-4 py-1.5 text-sm rounded-md bg-success text-white hover:opacity-90 transition disabled:opacity-50"
            >
              {sent ? "✓ Skickad" : sending ? "Skickar…" : "📧 Skicka till kund"}
            </button>
          )}
        </div>
      </div>

      {/* ── Supplier RFQ routing (hidden on print) ───────────────────────── */}
      {items.length > 0 && (
        <div className="print:hidden mx-auto mt-6 max-w-3xl px-6">
          <div className="bg-card border border-border rounded-xl p-4">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-sm font-semibold text-foreground">Leverantörsförfrågningar</span>
              <span className="text-xs text-muted-foreground">
                — grupperat per varumärke ({supplierGroups.length} leverantör{supplierGroups.length !== 1 ? "er" : ""})
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground mb-3">
              Varje varumärke får en färdig offertförfrågan att skicka till respektive leverantörs offertadress.
              Läs sedan in svaret med "📎 Läs in leverantörsoffert" ovan.
            </p>
            <div className="space-y-2">
              {supplierGroups.map(([brand, list]) => (
                <details key={brand} className="rounded-lg border border-border/70">
                  <summary className="flex items-center gap-2 px-3 py-2 cursor-pointer select-none text-sm">
                    <span className="font-medium text-foreground">{brand}</span>
                    <span className="text-xs text-muted-foreground">
                      {list.length} rad{list.length !== 1 ? "er" : ""}
                    </span>
                    <span className="ml-auto flex items-center gap-2">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          copyTemplate(brand, list);
                        }}
                        className="px-2 py-1 text-xs rounded-md border border-border hover:border-info hover:text-info transition"
                      >
                        {copiedBrand === brand ? "✓ Kopierad" : "📋 Kopiera mall"}
                      </button>
                      <a
                        href={`mailto:?subject=${encodeURIComponent(
                          `Offertförfrågan ${brand} – ${docRef(rfqId)}`,
                        )}&body=${encodeURIComponent(supplierTemplate(brand, list))}`}
                        onClick={(e) => e.stopPropagation()}
                        className="px-2 py-1 text-xs rounded-md border border-border hover:border-info hover:text-info transition"
                      >
                        📧 Mejla
                      </a>
                    </span>
                  </summary>
                  <pre className="px-3 py-2 text-xs text-muted-foreground whitespace-pre-wrap border-t border-border/70 bg-muted/30 rounded-b-lg">
                    {supplierTemplate(brand, list)}
                  </pre>
                </details>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Document ─────────────────────────────────────────────────────── */}
      <div className="mx-auto my-8 print:my-0 max-w-3xl bg-white shadow-lg print:shadow-none">
        <div className="px-12 py-10 print:px-10 print:py-8" style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}>

          {/* Header */}
          <div className="flex items-start justify-between mb-10">
            <div>
              <div className="text-2xl font-bold tracking-tight" style={{ fontFamily: "system-ui, sans-serif" }}>
                {co.name}
              </div>
              <div className="text-xs text-muted-foreground mt-1 space-y-0.5" style={{ fontFamily: "system-ui, sans-serif" }}>
                <div>{co.address}{co.postal ? `, ${co.postal}` : ""}</div>
                <div>{co.email}{co.email && co.phone ? " · " : ""}{co.phone}</div>
                {co.org && <div>Org.nr {co.org}</div>}
              </div>
            </div>
            <div className="text-right">
              <div className="text-3xl font-light tracking-widest uppercase text-muted-foreground/70" style={{ fontFamily: "system-ui, sans-serif" }}>
                Offert
              </div>
              <div className="text-sm text-muted-foreground mt-2 space-y-0.5" style={{ fontFamily: "system-ui, sans-serif" }}>
                <div><span className="text-muted-foreground">Ref:</span> {docRef(rfqId)}</div>
                <div><span className="text-muted-foreground">Datum:</span> {today}</div>
                <div><span className="text-muted-foreground">Giltig till:</span> {validUntil}</div>
              </div>
            </div>
          </div>

          {/* Customer block */}
          <div className="mb-8 p-4 bg-muted rounded" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Till</div>
            <div className="font-semibold text-foreground">{rfq.company ?? rfq.contact_name}</div>
            {rfq.company && rfq.contact_name && <div className="text-sm text-muted-foreground">Att: {rfq.contact_name}</div>}
            {rfq.org_number && <div className="text-sm text-muted-foreground">Org.nr {rfq.org_number}</div>}
            {rfq.contact_email && <div className="text-sm text-muted-foreground">{rfq.contact_email}</div>}
            {rfq.contact_phone && <div className="text-sm text-muted-foreground">{rfq.contact_phone}</div>}
            {rfq.po_number && <div className="text-sm text-muted-foreground mt-1">Er ref (PO): <span className="font-medium">{rfq.po_number}</span></div>}
          </div>

          {/* Admin-only document settings (hidden on print) */}
          <div className="print:hidden mb-6 grid grid-cols-2 gap-3 p-4 bg-amber-50 border border-amber-200 rounded text-xs">
            <label className="block">
              <span className="text-muted-foreground uppercase tracking-wide">Giltighetstid (dagar)</span>
              <input value={validDays} onChange={e => setValidDays(e.target.value)}
                className="mt-1 w-full border border-border rounded px-2 py-1" />
            </label>
            <label className="block">
              <span className="text-muted-foreground uppercase tracking-wide">Leveranstid</span>
              <input value={deliveryWeeks} onChange={e => setDeliveryWeeks(e.target.value)}
                className="mt-1 w-full border border-border rounded px-2 py-1" />
            </label>
            <label className="block">
              <span className="text-muted-foreground uppercase tracking-wide">Betalningsvillkor</span>
              <input value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)}
                className="mt-1 w-full border border-border rounded px-2 py-1" />
            </label>
            <label className="block">
              <span className="text-muted-foreground uppercase tracking-wide">Frakt (exkl. moms)</span>
              <input type="number" min={0} step={1} value={frakt}
                onChange={e => { setFrakt(Math.max(0, Number(e.target.value) || 0)); setSaved(false); }}
                className="mt-1 w-full border border-border rounded px-2 py-1" />
            </label>
            <label className="block">
              <span className="text-muted-foreground uppercase tracking-wide">Valuta</span>
              {/* Valutan byts aldrig utan att priserna räknas om: ett pris i
                  kronor märkt "EUR" vore elva gånger för högt. */}
              {/* Låst medan en leverantörsoffert läses: dess priser räknas om
                  till valutan som gällde när inläsningen började. */}
              <select value={currency} disabled={valutaArbetar || quoteReading}
                onChange={e => { const v = e.target.value; if (v === "SEK") void tillbakaTillKronor(); else if (currency === "SEK") void raknaOm(v); }}
                className="mt-1 w-full border border-border rounded px-2 py-1">
                <option>SEK</option><option>EUR</option><option>USD</option><option>GBP</option>
              </select>
              {valutaArbetar && <span className="mt-1 block text-[11px] text-muted-foreground">Hämtar Riksbankens kurs …</span>}
              {valutaFel && <span className="mt-1 block text-[11px] text-destructive">{valutaFel}</span>}
              {kursInfo && currency !== "SEK" && (
                <span className="mt-1 block text-[11px] text-muted-foreground">{valutanot({ valuta: currency, kurs: kursInfo.kurs, datum: kursInfo.datum, paslag: kursInfo.paslag }, "sv")}</span>
              )}
              {currency === "SEK" && utlandsk && !valutaArbetar && !quoteReading && (
                <button type="button" onClick={() => void raknaOm("EUR")}
                  className="mt-1 block text-[11px] text-info underline">
                  Kunden är utanför Sverige – räkna om offerten till EUR ({paslag} % valutapåslag)
                </button>
              )}
            </label>
            <label className="block col-span-2">
              <span className="text-muted-foreground uppercase tracking-wide">
                Intro-rabatt (%)
                {firstTimer && <span className="ml-2 text-emerald-700 normal-case font-medium">🎁 Förstagångskund</span>}
              </span>
              <div className="mt-1 flex items-center gap-2 flex-wrap">
                <input
                  type="number" min={0} max={90} value={discountPct}
                  onChange={e => { setDiscountPct(Math.max(0, Math.min(90, Number(e.target.value) || 0))); setSaved(false); }}
                  className="w-20 border border-border rounded px-2 py-1" />
                {firstTimer && discountPct === 0 && (
                  <button type="button"
                    onClick={() => { setDiscountPct(15); setSaved(false); }}
                    className="px-2 py-1 rounded border border-emerald-300 text-emerald-700 hover:bg-emerald-50 transition">
                    Applicera −15 % på första ordern
                  </button>
                )}
                {discountPct > 0 && (
                  <span className="text-emerald-700">−{fmt(discountAmt, currency)} på {fmt(totalEx, currency)}</span>
                )}
              </div>
            </label>
          </div>

          {/* Line items table */}
          <table className="w-full text-sm mb-2" style={{ fontFamily: "system-ui, sans-serif" }}>
            <thead>
              <tr className="border-b-2 border-foreground/30">
                <th className="text-left py-2 text-xs uppercase tracking-wider text-muted-foreground w-20">Art.nr</th>
                <th className="text-left py-2 text-xs uppercase tracking-wider text-muted-foreground">Benämning</th>
                <th className="text-right py-2 text-xs uppercase tracking-wider text-muted-foreground w-16">Antal</th>
                <th className="text-right py-2 text-xs uppercase tracking-wider text-muted-foreground w-28">À-pris ex. moms</th>
                <th className="text-right py-2 text-xs uppercase tracking-wider text-muted-foreground w-28">Belopp ex. moms</th>
              </tr>
            </thead>
            <tbody>
              {lineItems.map((it, i) => (
                <tr key={it.id} className={i % 2 === 0 ? "bg-white" : "bg-muted"}>
                  <td className="py-2.5 pr-3 text-xs text-muted-foreground font-mono">{it.order_code ?? it.product?.sku ?? "—"}</td>
                  <td className="py-2.5 pr-3">
                    <div className="text-foreground">{it.item_name ?? it.product?.name ?? "Okänd produkt"}</div>
                    {/* Note — editable in admin, shown on print */}
                    <div className="print:hidden mt-1">
                      <input
                        value={it.editNote}
                        onChange={e => setLine(it.id, "note", e.target.value)}
                        placeholder="Anteckning (syns på offert)"
                        className="text-xs w-full border-b border-dashed border-border focus:outline-none focus:border-info bg-transparent text-muted-foreground"
                      />
                    </div>
                    {inkop[it.id] && (
                      <Inkopsinfo rad={inkop[it.id]} pris={it.editPrice} currency={currency} omraknad={!!kursInfo && currency !== "SEK"} />
                    )}
                    {it.editNote && (
                      <div className="hidden print:block text-xs text-muted-foreground mt-0.5">{it.editNote}</div>
                    )}
                  </td>
                  <td className="py-2.5 text-right">
                    {/* Qty editable in admin */}
                    <input
                      type="number"
                      min={1}
                      value={it.editQty}
                      onChange={e => setLine(it.id, "qty", Number(e.target.value))}
                      className="print:hidden w-14 text-right border border-border rounded px-1 text-sm focus:outline-none focus:ring-1 focus:ring-info"
                    />
                    <span className="hidden print:inline">{it.editQty}</span>
                  </td>
                  <td className="py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={it.editPrice}
                      onChange={e => setLine(it.id, "price", Number(e.target.value))}
                      className="print:hidden w-24 text-right border border-border rounded px-1 text-sm focus:outline-none focus:ring-1 focus:ring-info"
                    />
                    <span className="hidden print:inline">{fmt(it.editPrice, currency)}</span>
                  </td>
                  <td className="py-2.5 text-right font-medium text-foreground">
                    {fmt(it.lineTotal, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div className="flex justify-end mb-8" style={{ fontFamily: "system-ui, sans-serif" }}>
            <table className="text-sm w-64">
              <tbody>
                <tr>
                  <td className="py-1 text-muted-foreground">Summa ex. moms</td>
                  <td className="py-1 text-right font-medium text-foreground">{fmt(totalEx, currency)}</td>
                </tr>
                {discountPct > 0 && (
                  <tr>
                    <td className="py-1 text-emerald-700">Intro-rabatt −{discountPct} %</td>
                    <td className="py-1 text-right text-emerald-700">−{fmt(discountAmt, currency)}</td>
                  </tr>
                )}
                <tr>
                  <td className="py-1 text-muted-foreground">Frakt</td>
                  <td className="py-1 text-right text-foreground">{frakt > 0 ? fmt(frakt, currency) : "Ingår"}</td>
                </tr>
                <tr>
                  <td className="py-1 text-muted-foreground">{momsrad(moms, "sv")}</td>
                  <td className="py-1 text-right text-foreground">{fmt(vatAmt, currency)}</td>
                </tr>
                <tr className="border-t-2 border-foreground/30">
                  <td className="py-2 font-bold text-foreground">Totalt att betala</td>
                  <td className="py-2 text-right font-bold text-foreground text-base">{fmt(totalInc, currency)}</td>
                </tr>
              </tbody>
            </table>
            {momsnot(moms, "sv") && <p className="mt-2 text-[11px] text-muted-foreground leading-snug">{momsnot(moms, "sv")}</p>}
            {kursInfo && currency !== "SEK" && <p className="mt-1 text-[11px] text-muted-foreground leading-snug">{valutanot({ valuta: currency, kurs: kursInfo.kurs, datum: kursInfo.datum, paslag: kursInfo.paslag }, "sv")}</p>}
          </div>

          {/* Terms */}
          <div className="border-t border-border pt-6 mb-6 grid grid-cols-3 gap-6 text-xs text-muted-foreground" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">Betalningsvillkor</div>
              <div className="print:block hidden">{paymentTerms}</div>
              <input
                value={paymentTerms}
                onChange={e => setPaymentTerms(e.target.value)}
                className="print:hidden w-full border-b border-dashed border-border focus:outline-none bg-transparent"
              />
            </div>
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">Leveranstid</div>
              <div className="print:block hidden">{deliveryWeeks}</div>
              <input
                value={deliveryWeeks}
                onChange={e => setDeliveryWeeks(e.target.value)}
                className="print:hidden w-full border-b border-dashed border-border focus:outline-none bg-transparent"
              />
            </div>
            <div>
              <div className="uppercase tracking-wider text-muted-foreground mb-1">Giltighet</div>
              <div>{validDays} dagar (t.o.m. {validUntil})</div>
            </div>
          </div>

          {/* Footer note */}
          <div className="mb-8 text-xs text-muted-foreground" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div className="print:block hidden whitespace-pre-wrap">{footerNote}</div>
            <textarea
              value={footerNote}
              onChange={e => setFooterNote(e.target.value)}
              placeholder="Eventuella noteringar (visas på offerten)…"
              rows={3}
              className="print:hidden w-full border border-dashed border-border rounded p-2 text-xs focus:outline-none focus:border-info resize-none bg-transparent"
            />
          </div>

          {/* Customer's original message (admin view only) */}
          {rfq.message && (
            <div className="print:hidden mb-6 p-3 bg-blue-50 border border-blue-200 rounded text-xs text-blue-700">
              <span className="font-semibold">Kundens meddelande: </span>{rfq.message}
            </div>
          )}

          {/* Signature */}
          <div className="border-t border-border pt-6 flex justify-between text-xs text-muted-foreground" style={{ fontFamily: "system-ui, sans-serif" }}>
            <div>
              <div className="font-semibold text-foreground mb-1">{co.name}</div>
              {co.email && <div>{co.email}</div>}
              {co.phone && <div>{co.phone}</div>}
              {co.web && <div>{co.web}</div>}
              {co.bankgiro && <div>Bankgiro: {co.bankgiro}</div>}
              {co.vat && <div>Momsreg.nr: {co.vat}</div>}
            </div>
            <div className="text-right">
              <div className="text-muted-foreground mb-4">Underskrift / Stämpel</div>
              <div className="border-b border-border w-40" />
            </div>
          </div>

        </div>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          body { background: white !important; }
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
          .print\\:inline { display: inline !important; }
          @page { margin: 1.5cm; size: A4; }
        }
      `}</style>
    </div>
  );
}
