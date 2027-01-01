import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { cartKey, type CartItem } from "@/lib/cart";
import { analyzeDocument, type PoExtraction } from "@/lib/document-ai";
import type { Locale } from "@/lib/i18n";
import { kassatexter } from "@/lib/kassatexter";
import { momsSumma, type KorgSumma } from "@/lib/korgpris";
import { logga } from "@/lib/matning";
import { formatBelopp } from "@/lib/priser";
import { rensaUtkast, useUtkast } from "@/lib/utkast";

const FALT = "mt-1 w-full rounded-lg border border-border bg-card px-3 py-2 text-base sm:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-info/30";

/**
 * Kassan: kontaktuppgifter, och för en beställning även adress och summa.
 *
 * Avsikten (offert eller beställning) väljs i korgen och följer med hela vägen.
 * En offertförfrågan kräver inga adresser; den frågar bara vad det kostar.
 * Fram till 2026-12-22 låg ett steg "Vill du jämföra produkter?" före
 * formuläret även för den som tryckt Beställ. Jämförelsen finns kvar i korgen.
 */
export function Kassa({ avsikt, items, summa, frakt, indikativa, locale, onStang, onSkickad }: {
  avsikt: "quote" | "order";
  items: CartItem[];
  summa: KorgSumma;
  frakt: number | null;
  /** Antal rader med indikativt pris. */
  indikativa: number;
  locale: Locale;
  onStang: () => void;
  onSkickad: (rfqId: string, utanKonto: boolean) => void;
}) {
  const o = kassatexter(locale);
  const { user } = useAuth();
  const order = avsikt === "order";
  const kr = (n: number) => formatBelopp(n, locale);

  const [namn, setNamn] = useUtkast("korg.namn", "");
  const [epost, setEpost] = useUtkast("korg.epost", "");
  const [telefon, setTelefon] = useUtkast("korg.telefon", "");
  const [foretag, setForetag] = useUtkast("korg.foretag", "");
  const [orgnr, setOrgnr] = useUtkast("korg.orgnr", "");
  const [poNr, setPoNr] = useUtkast("korg.po", "");
  const [meddelande, setMeddelande] = useUtkast("korg.meddelande", "");
  const [levNamn, setLevNamn] = useUtkast("korg.levnamn", "");
  const [levGata, setLevGata] = useUtkast("korg.levgata", "");
  const [levPost, setLevPost] = useUtkast("korg.levpost", "");
  const [levOrt, setLevOrt] = useUtkast("korg.levort", "");
  const [fakturaSamma, setFakturaSamma] = useState(true);
  const [fakGata, setFakGata] = useUtkast("korg.fakgata", "");
  const [fakPost, setFakPost] = useUtkast("korg.fakpost", "");
  const [fakOrt, setFakOrt] = useUtkast("korg.fakort", "");
  const [fakEpost, setFakEpost] = useUtkast("korg.fakepost", "");
  const [onskatDatum, setOnskatDatum] = useUtkast("korg.datum", "");
  const [levInstruktion, setLevInstruktion] = useUtkast("korg.instruktion", "");
  const [levSatt, setLevSatt] = useState<"partial" | "consolidated">("partial");
  const [kundRef, setKundRef] = useUtkast("korg.kundref", "");
  const [hp, setHp] = useState(""); // honungsfälla: syns inte för människor

  const [skickar, setSkickar] = useState(false);
  const [fel, setFel] = useState("");
  const [poLaser, setPoLaser] = useState(false);
  const [poFel, setPoFel] = useState(false);
  const poRef = useRef<HTMLInputElement>(null);
  const rutaRef = useRef<HTMLDivElement>(null);
  const rubrikId = useId();

  // Fyll i från företagsprofilen när kunden är inloggad.
  useEffect(() => {
    if (!user) return;
    setEpost((p) => p || user.email || "");
    supabase
      .from("company_profiles")
      .select("display_name,email,company_name,phone,org_number")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.display_name) setNamn((p) => p || data.display_name!);
        if (data?.email) setEpost((p) => p || data.email!);
        if (data?.company_name) setForetag((p) => p || data.company_name!);
        if (data?.phone) setTelefon((p) => p || data.phone!);
        if (data?.org_number) setOrgnr((p) => p || data.org_number!);
      });
  }, [user]);

  // Rutan tar fokus, Escape stänger och sidan bakom står still.
  useEffect(() => {
    const innan = document.activeElement as HTMLElement | null;
    rutaRef.current?.focus();
    const tangent = (e: KeyboardEvent) => { if (e.key === "Escape") onStang(); };
    document.addEventListener("keydown", tangent);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", tangent);
      document.body.style.overflow = overflow;
      innan?.focus?.();
    };
    // Bara vid öppning och stängning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function lasPo(fil: File) {
    setPoLaser(true);
    setPoFel(false);
    try {
      const x = await analyzeDocument(fil, "po") as PoExtraction;
      if (x.company_name) setForetag((p) => p || x.company_name!);
      if (x.contact_name) setNamn((p) => p || x.contact_name!);
      if (x.contact_email) setEpost((p) => p || x.contact_email!);
      if (x.contact_phone) setTelefon((p) => p || x.contact_phone!);
      if (x.org_number) setOrgnr((p) => p || x.org_number!);
      if (x.po_number) setPoNr((p) => p || x.po_number!);
    } catch (e) {
      console.error(e);
      setPoFel(true);
    }
    setPoLaser(false);
  }

  async function skicka(e: React.FormEvent) {
    e.preventDefault();
    if (skickar) return;
    setSkickar(true);
    setFel("");
    try {
      // submit_rfq() skapar förfrågan och raderna i ett steg på servern.
      // user_id tas från inloggningen där, aldrig härifrån, och en beställning
      // får priset ur katalogen, inte ur det webbläsaren visar.
      const { data: id, error } = await supabase.rpc("submit_rfq", {
        // Titeln läses av ägaren i admin och står därför på svenska.
        p_title: `${order ? "Beställning" : "Inköpslista"} — ${foretag || namn}`,
        p_contact_name: namn.trim(),
        p_contact_email: epost.trim(),
        p_contact_phone: telefon.trim(),
        p_company: foretag.trim(),
        p_org_number: orgnr.trim(),
        p_po_number: poNr.trim(),
        p_message: meddelande.trim(),
        // order_code är det kunden ska få när raden kommer från konfiguratorn.
        // Utan den visar offerten serien ("FESTO-DSNU") i stället för varianten.
        // role beskriver delens uppgift i en maskin och sätts av maskinbyggaren.
        p_items: items.map((rad) => ({
          product_id: rad.product_id,
          qty: rad.qty,
          role: null,
          order_code: rad.order_code ?? null,
          item_name: rad.order_code ? rad.name : null,
        })),
        p_intent: avsikt,
        // Språket följer med: mejlen skickas på det långt efter att sidan stängts.
        p_checkout: order ? {
          locale,
          delivery_name: levNamn, delivery_street: levGata,
          delivery_postal: levPost, delivery_city: levOrt, delivery_country: "SE",
          invoice_street: fakturaSamma ? levGata : fakGata,
          invoice_postal: fakturaSamma ? levPost : fakPost,
          invoice_city: fakturaSamma ? levOrt : fakOrt,
          invoice_country: "SE",
          invoice_email: fakEpost,
          desired_delivery_date: onskatDatum,
          delivery_instructions: levInstruktion,
          delivery_mode: levSatt,
          customer_reference: kundRef,
        } : { locale },
        p_hp: hp,
      });
      if (error || !id) throw error ?? new Error("inget id");
      logga("offert", { typ: avsikt, rader: items.length });

      // rfq-notify läser resten ur raden själv och litar inte på webbläsaren.
      fetch("https://buqfbcztspswezwyafxo.supabase.co/functions/v1/rfq-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rfq_id: id }),
      }).catch(console.error);

      // Kontakt och adresser står kvar till nästa gång; det som gällde just den
      // här ordern töms.
      rensaUtkast("korg.po", "korg.meddelande", "korg.datum", "korg.instruktion", "korg.kundref");
      onSkickad(id, !user);
    } catch (err) {
      console.error(err);
      setFel(o.fel);
      setSkickar(false);
    }
  }

  const total = summa.allaHarPris && frakt != null ? momsSumma(summa.varor + frakt) : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onStang(); }}
    >
      <div
        ref={rutaRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={rubrikId}
        tabIndex={-1}
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-border bg-card shadow-2xl outline-none sm:rounded-2xl"
      >
        <div className="flex items-start gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={rubrikId} className="text-lg font-semibold text-foreground">{order ? o.rubrikOrder : o.rubrikOffert}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{order ? o.introOrder : o.introOffert}</p>
          </div>
          <button type="button" onClick={onStang} aria-label={o.stang}
            className="-mr-1.5 flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-alt hover:text-foreground">
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <form onSubmit={skicka} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4">
            <div>
              <input ref={poRef} type="file" accept="image/*,application/pdf" className="hidden" aria-label={o.po}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) lasPo(f); e.target.value = ""; }} />
              <button type="button" onClick={() => poRef.current?.click()} disabled={poLaser}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-info/50 px-4 py-2 text-sm text-info transition hover:bg-info/5 disabled:opacity-50">
                {poLaser
                  ? <><span className="size-3 animate-spin rounded-full border-2 border-info/30 border-t-info" aria-hidden /> {o.poLaser}</>
                  : <><Paperclip className="size-4" aria-hidden /> {o.po}</>}
              </button>
              {poFel && <p role="alert" className="mt-2 text-sm text-destructive">{o.poFel}</p>}
            </div>

            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className="mb-2 text-sm font-semibold text-foreground">{o.kontakt}</legend>
              <Falt namn={o.namn}><input className={FALT} required autoComplete="name" value={namn} onChange={(e) => setNamn(e.target.value)} /></Falt>
              <Falt namn={o.epost}><input className={FALT} required type="email" autoComplete="email" value={epost} onChange={(e) => setEpost(e.target.value)} /></Falt>
              {/* Villkoren: vi säljer bara till företag. En offertfråga kan komma från vem som helst. */}
              <Falt namn={o.foretag} valfritt={order ? undefined : o.valfritt}><input className={FALT} required={order} autoComplete="organization" value={foretag} onChange={(e) => setForetag(e.target.value)} /></Falt>
              <Falt namn={o.telefon} valfritt={o.valfritt}><input className={FALT} type="tel" autoComplete="tel" value={telefon} onChange={(e) => setTelefon(e.target.value)} /></Falt>
              <Falt namn={o.orgnr} valfritt={o.valfritt}><input className={FALT} value={orgnr} onChange={(e) => setOrgnr(e.target.value)} /></Falt>
              <Falt namn={o.poNr} valfritt={o.valfritt}><input className={FALT} value={poNr} onChange={(e) => setPoNr(e.target.value)} /></Falt>
            </fieldset>

            {order && (
              <>
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="mb-2 text-sm font-semibold text-foreground">{o.leveransadress}</legend>
                  <p className="rounded-md bg-surface-alt px-3 py-2 text-sm text-muted-foreground sm:col-span-2">{o.baraSverige}</p>
                  <Falt namn={o.mottagare} valfritt={o.valfritt} bred><input className={FALT} value={levNamn} onChange={(e) => setLevNamn(e.target.value)} /></Falt>
                  <Falt namn={o.gata} bred><input className={FALT} required autoComplete="shipping street-address" value={levGata} onChange={(e) => setLevGata(e.target.value)} /></Falt>
                  <Falt namn={o.postnr}><input className={FALT} required inputMode="numeric" autoComplete="shipping postal-code" value={levPost} onChange={(e) => setLevPost(e.target.value)} /></Falt>
                  <Falt namn={o.ort}><input className={FALT} required autoComplete="shipping address-level2" value={levOrt} onChange={(e) => setLevOrt(e.target.value)} /></Falt>
                  <label className="flex min-h-10 items-center gap-2 text-sm text-foreground sm:col-span-2">
                    <input type="checkbox" checked={fakturaSamma} onChange={(e) => setFakturaSamma(e.target.checked)} className="size-4 rounded accent-info" />
                    {o.sammaFaktura}
                  </label>
                  {!fakturaSamma && (
                    <>
                      <Falt namn={o.fakturaadress} bred><input className={FALT} required autoComplete="billing street-address" value={fakGata} onChange={(e) => setFakGata(e.target.value)} /></Falt>
                      <Falt namn={o.postnr}><input className={FALT} required inputMode="numeric" autoComplete="billing postal-code" value={fakPost} onChange={(e) => setFakPost(e.target.value)} /></Falt>
                      <Falt namn={o.ort}><input className={FALT} required autoComplete="billing address-level2" value={fakOrt} onChange={(e) => setFakOrt(e.target.value)} /></Falt>
                    </>
                  )}
                  <Falt namn={o.fakturaEpost} valfritt={o.valfritt} bred><input className={FALT} type="email" value={fakEpost} onChange={(e) => setFakEpost(e.target.value)} /></Falt>
                </fieldset>

                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <legend className="mb-2 text-sm font-semibold text-foreground">{o.leverans}</legend>
                  {([["partial", o.del, o.delHjalp], ["consolidated", o.samlad, o.samladHjalp]] as const).map(([v, rubrik, hjalp]) => (
                    <label key={v} className={`cursor-pointer rounded-lg border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-info/40 ${levSatt === v ? "border-info bg-info/5" : "border-border hover:bg-surface-alt"}`}>
                      <input type="radio" name="levsatt" checked={levSatt === v} onChange={() => setLevSatt(v)} className="sr-only" />
                      <span className="block text-sm font-medium text-foreground">{rubrik}</span>
                      <span className="block text-xs text-muted-foreground">{hjalp}</span>
                    </label>
                  ))}
                  <Falt namn={o.datum} valfritt={o.valfritt}><input className={FALT} type="date" value={onskatDatum} onChange={(e) => setOnskatDatum(e.target.value)} /></Falt>
                  <Falt namn={o.referens} valfritt={o.valfritt}><input className={FALT} value={kundRef} onChange={(e) => setKundRef(e.target.value)} /></Falt>
                  <Falt namn={o.instruktion} valfritt={o.valfritt} bred>
                    <textarea className={`${FALT} resize-none`} rows={2} placeholder={o.instruktionEx} value={levInstruktion} onChange={(e) => setLevInstruktion(e.target.value)} />
                  </Falt>
                </fieldset>
              </>
            )}

            <Falt namn={o.meddelande} valfritt={o.valfritt}>
              <textarea className={`${FALT} resize-none`} rows={3} value={meddelande} onChange={(e) => setMeddelande(e.target.value)} />
            </Falt>

            {/* Honungsfälla: dold med CSS, inte type="hidden", så att robotar fyller i den. */}
            <input type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)}
              className="absolute -left-[9999px] h-px w-px opacity-0" aria-hidden="true" />

            <div className="rounded-lg border border-border bg-surface-alt/50 p-3 text-sm">
              <p className="mb-1.5 font-semibold text-foreground">{o.artiklar} ({items.length})</p>
              <ul className="space-y-1">
                {items.map((rad, i) => (
                  <li key={cartKey(rad)} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate text-foreground">{rad.qty} × {rad.name}</span>
                    {summa.rader[i]?.radpris != null && <span className="shrink-0 text-muted-foreground">{kr(summa.rader[i].radpris!)}</span>}
                  </li>
                ))}
              </ul>
              {total && (
                <dl className="mt-3 space-y-1 border-t border-border pt-3">
                  <Belopp namn={o.frakt} varde={kr(frakt!)} />
                  <Belopp namn={o.summaEx} varde={kr(total.exkl)} />
                  <Belopp namn={o.moms} varde={kr(total.moms)} />
                  <Belopp namn={o.attBetala} varde={kr(total.inkl)} stark />
                </dl>
              )}
              {order && (summa.utanPris > 0 || indikativa > 0) && <p className="mt-2 text-xs text-muted-foreground">{o.bekraftas}</p>}
            </div>

            {/* Villkoren ska vara kända när avtalet ingås. */}
            <p className="text-xs leading-relaxed text-muted-foreground">
              {o.villkorPris} {frakt ? o.villkorFrakt.replace("{f}", kr(frakt)) : o.villkorFraktSenare} {o.villkorBetalning}{" "}
              {o.godkann}{" "}
              <Link to="/$locale/terms" params={{ locale }} target="_blank" className="underline hover:text-info">{o.villkor}</Link>.
            </p>
          </div>

          <div className="border-t border-border bg-card px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {fel && <p role="alert" className="mb-3 text-sm text-destructive">{fel}</p>}
            <button type="submit" disabled={skickar}
              className="flex min-h-12 w-full items-center justify-center rounded-lg bg-cta px-4 text-base font-semibold text-cta-foreground transition hover:bg-cta-hover disabled:opacity-60">
              {skickar ? o.skickar : order ? `${o.skickaOrder}${total ? ` · ${kr(total.inkl)}` : ""}` : o.skickaOffert}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Falt({ namn, valfritt, bred, children }: { namn: string; valfritt?: string; bred?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block text-sm font-medium text-foreground ${bred ? "sm:col-span-2" : ""}`}>
      {namn}{valfritt && <span className="font-normal text-muted-foreground"> ({valfritt})</span>}
      {children}
    </label>
  );
}

function Belopp({ namn, varde, stark }: { namn: string; varde: string; stark?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${stark ? "pt-1 text-base font-semibold text-foreground" : "text-muted-foreground"}`}>
      <dt>{namn}</dt><dd>{varde}</dd>
    </div>
  );
}
