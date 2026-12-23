/**
 * Mejlen till kunden på kundens språk: kvittot (rfq-notify), statusmejlet
 * (order-status-email) och välkomstmejlet (welcome-email).
 * Ligger här eftersom CI kör `deno test supabase/functions/groq-advisor/`.
 */
import { assert, assertEquals } from "jsr:@std/assert@1";
import { pengar, SPRAK, valjSprak } from "../_shared/sprak.ts";
import { adminmejl, kvittomejl, type Forfragan } from "../rfq-notify/mejl.ts";
import { statusmejl, type Statusdata } from "../order-status-email/mejl.ts";
import { valkomstmejl } from "../welcome-email/mejl.ts";
import { visatNamn } from "../_shared/visatnamn.ts";

const ID = "11111111-2222-3333-4444-555555555555";
const text = (m: { amne: string; html: string }) => `${m.amne} ${m.html.replace(/<[^>]+>/g, " ")}`.replace(/\s+/g, " ");
/** Ord som bara finns på svenska; ett enda i ett tyskt mejl är ett fel. */
const SVENSKA = /(?<!\p{L})(din|ditt|dina|är|och|för|vi|hej|svara|frågor|kontakta|offerten|förfrågan|beställning|ärende|faktura|moms|frakt|artiklar|välkommen|arbetsdagar)(?!\p{L})/iu;

const forfragan = (o: Partial<Forfragan> = {}): Forfragan => ({
  id: ID, namn: "Anna Berg", epost: "anna@example.invalid", telefon: null, foretag: null, po: "PO-7", meddelande: "Hallo",
  avsikt: "quote", rader: [{ sku: "DSBC-50-400", namn: "Cylinder", antal: 2, pris: 1234.5 }], ...o,
});
const status = (o: Partial<Statusdata> = {}): Statusdata => ({ id: ID, namn: "Anna Berg", status: "quoted", ...o });

Deno.test("språket: det sparade vinner, sedan anropets, annars svenska", () => {
  assertEquals(valjSprak("de", "sv"), "de");
  assertEquals(valjSprak(null, "es"), "es");
  assertEquals(valjSprak(undefined, "xx"), "sv");
  assertEquals(valjSprak("<script>"), "sv");
});

Deno.test("belopp skrivs på kundens språk, öre bara när de finns", () => {
  assertEquals(pengar(1234, "SEK", "sv").replace(/\s/g, " "), "1 234 kr");
  assert(pengar(1234.5, "SEK", "de").includes("1.234,50"));
  assert(pengar(1234.5, "EUR", "en").includes("1,234.50"));
  assert(pengar(10, "inte en valuta", "sv").includes("10"), "en trasig valutakod får inte stoppa mejlet");
});

Deno.test("kvittot: rätt språk, offert och beställning hålls isär", () => {
  const offert = { sv: "Ingen order är lagd", en: "No order has been placed", de: "Es wurde keine Bestellung aufgegeben", es: "No se ha realizado ningún pedido" };
  for (const s of SPRAK) {
    const q = kvittomejl(forfragan(), s);
    assert(text(q).includes(offert[s]), `${s}: ${text(q).slice(0, 300)}`);
    const o = kvittomejl(forfragan({ avsikt: "order" }), s);
    assert(!text(o).includes(offert[s]));
    assert(q.amne !== o.amne);
    assert(q.html.includes(`<html lang="${s}"`));
    assert(q.html.includes(`/${s}/privacy`));
  }
});

Deno.test("inget svenskt ord i kvitto, status eller välkomst på andra språk", () => {
  const statusar = ["quoted", "accepted", "rejected", "confirmed", "picking", "invoiced", "paid", "cancelled",
    "claim_open", "claim_in_review", "claim_resolved", "claim_closed"] as const;
  for (const s of ["en", "de", "es"] as const) {
    const alla = [
      kvittomejl(forfragan(), s), kvittomejl(forfragan({ avsikt: "order" }), s), valkomstmejl("Anna Berg", s),
      ...statusar.flatMap((st) => [false, true].map((lamnad) => statusmejl(status({
        status: st, offertbelopp: 1000, valuta: "SEK", po: "PO-7", fakturanummer: "F1", fakturaUrl: "https://example.com/f.pdf",
        forfaller: "2026-12-30", attBetala: 1250, orderId: ID, offertLamnad: lamnad, svarstext: "OK",
      }), s))),
    ];
    for (const m of alla) {
      const rest = text(m).match(SVENSKA);
      assertEquals(rest?.[0], undefined, `${s}: "${rest?.[0]}" i "${m.amne}"`);
    }
  }
});

Deno.test("offertmejlet länkar till offerten på kundens språk; en beställning har ingen offert att acceptera", () => {
  const m = statusmejl(status({ offertbelopp: 9876, valuta: "EUR" }), "de");
  assert(m.html.includes(`https://maskinval.se/de/offert/${ID}`));
  assert(text(m).includes("9.876"));
  assert(!statusmejl(status({ offertbelopp: 1, bestallning: true }), "de").html.includes("/offert/"));
  assert(!statusmejl(status({ offertbelopp: null }), "sv").html.includes("/offert/"));
});

Deno.test("en lämnad offert som avböjs får inte svaret att vi inte kan lämna offert", () => {
  assert(text(statusmejl(status({ status: "rejected", offertLamnad: true }), "sv")).includes("Offerten är avböjd"));
  assert(text(statusmejl(status({ status: "rejected" }), "sv")).includes("kan tyvärr inte lämna offert"));
});

Deno.test("rubriken är en hel mening, inte 'Order offert skickad'", () => {
  for (const s of SPRAK) for (const st of ["quoted", "claim_open"] as const) {
    const h1 = statusmejl(status({ status: st }), s).html.match(/<h1[^>]*>([^<]+)</)![1].trim();
    assert(!/^(Order|Auftrag|Pedido) /.test(h1), h1);
  }
});

Deno.test("fakturalänken visas bara över https, orderlänkarna på kundens språk", () => {
  assert(!statusmejl(status({ status: "invoiced", fakturaUrl: "javascript:alert(1)" }), "sv").html.includes("javascript:"));
  const m = statusmejl(status({ status: "accepted", orderId: ID }), "es");
  assert(m.html.includes(`/es/order/${ID}`) && m.html.includes(`/es/oc/${ID}`));
});

Deno.test("allt kunden skrivit tvättas, i kundens och i ägarens mejl", () => {
  const ond = '<img src=x onerror="1">';
  const f = forfragan({ namn: ond, foretag: ond, po: ond, meddelande: ond, telefon: ond, epost: `"${ond}"@x.se`, rader: [{ sku: ond, namn: ond, antal: 1, pris: null }] });
  for (const m of [kvittomejl(f, "sv"), adminmejl(f, "de"), statusmejl(status({ namn: ond, po: ond, status: "claim_closed", svarstext: ond }), "en"), valkomstmejl(ond, "sv")]) {
    assert(!m.html.includes("<img"), m.amne);
  }
  assert(!/[\r\n]/.test(statusmejl(status({ status: "claim_open", arendetitel: "a\r\nBcc: x" }), "sv").amne));
});

Deno.test("ägarens notis säger vilket språk kunden använder", () => {
  assert(text(adminmejl(forfragan(), "de")).includes("tyska"));
});

Deno.test("inget mejl påstår att Maskinval är ett aktiebolag eller nämner en person", () => {
  for (const s of SPRAK) {
    for (const m of [kvittomejl(forfragan(), s), statusmejl(status(), s), valkomstmejl("Anna", s)]) {
      assert(!/Maskinval AB|Alexandro/i.test(m.html), `${s}: ${m.amne}`);
    }
  }
});

Deno.test("produktnamnet står på kundens språk, ett eget namn på raden lämnas ifred", () => {
  const p = { name: "Cylinder ISO 15552", name_en: "ISO 15552 Cylinder" };
  assertEquals(visatNamn(p.name, p, "de"), "Zylinder ISO 15552");
  assertEquals(visatNamn(p.name, p, "en"), "ISO 15552 Cylinder");
  assertEquals(visatNamn("DSNU-32-100 enligt ritning", p, "de"), "DSNU-32-100 enligt ritning");
  assertEquals(visatNamn(null, p, "es"), "Cilindro ISO 15552");
  assertEquals(visatNamn(null, null, "es"), "");
});

Deno.test("kvittot ryms i en mobil: högst tre kolumner, artikelnumret över namnet", () => {
  for (const s of SPRAK) {
    const m = kvittomejl(forfragan(), s);
    assertEquals([...m.html.matchAll(/<th[ >]/g)].length, 3);
    assert(m.html.indexOf("DSBC-50-400") < m.html.indexOf(">Cylinder<"));
  }
});

Deno.test("totalen säger att frakten tillkommer, på alla språk", () => {
  const frakt = { sv: "exkl. moms och frakt", en: "excl. VAT and freight", de: "zzgl. MwSt. und Fracht", es: "sin IVA ni transporte" };
  for (const s of SPRAK) assert(text(kvittomejl(forfragan(), s)).includes(frakt[s]), s);
});
