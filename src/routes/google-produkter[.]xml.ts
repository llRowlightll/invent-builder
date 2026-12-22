import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { hamtaPublikaPriser } from "@/lib/priser-hamta";
import { produktfilXml, type FilRad } from "@/lib/produktfil";
import { tolkaFrakt } from "@/lib/korgpris";
import { produktnamn } from "@/lib/produktnamn";

/**
 * Produktfilen till Google Merchant Center: https://maskinval.se/google-produkter.xml
 * (ägaren 2026-12-22). Merchant Center hämtar den en gång per dygn.
 *
 * Bara artiklar med dagspris, riktigt foto och ett pris för just den artikeln
 * kommer med -- regeln och varför står i src/lib/produktfil.ts. Utan
 * standardfrakt i admin blir filen tom: Google kräver frakten, och en post med
 * fel frakt är vilseledande.
 *
 * Svaret sparas en timme per Worker-instans, som sitemapen.
 */
const BAS = "https://maskinval.se";
let sparad: { xml: string; tid: number } | null = null;
const SPARA_MS = 60 * 60 * 1000;

function svar(xml: string): Response {
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      // Filen är till Merchant Center, inte till sökresultaten.
      "X-Robots-Tag": "noindex",
    },
  });
}

type Rad = {
  sku: string; name: string; name_en: string | null; description: string | null;
  image_url: string | null; lead_time_days: number | null; brand: { name: string } | null;
};

export const Route = createFileRoute("/google-produkter.xml")({
  server: {
    handlers: {
      GET: async () => {
        if (sparad && Date.now() - sparad.tid < SPARA_MS) return svar(sparad.xml);
        const url = process.env.SUPABASE_URL ?? "";
        const nyckel = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
        const idag = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
        if (!url || !nyckel) return svar(produktfilXml([], { bas: BAS, frakt: 0, idag }));

        const sb = createClient(url, nyckel);
        const [{ data: rader }, { data: fraktRad }] = await Promise.all([
          sb.from("products")
            .select("sku,name,name_en,description,image_url,lead_time_days,brand:brands(name)")
            .eq("status", "active")
            .not("image_url", "is", null)
            .order("sku")
            .limit(1000),
          sb.from("site_content").select("value").eq("key", "frakt.standard").maybeSingle(),
        ]);
        const frakt = tolkaFrakt(fraktRad?.value ?? null);
        const produkter = (rader ?? []) as unknown as Rad[];
        if (!frakt || produkter.length === 0) return svar(produktfilXml([], { bas: BAS, frakt: frakt ?? 0, idag }));

        const priser = await hamtaPublikaPriser(produkter.map((p) => p.sku));
        const filrader: FilRad[] = produkter.flatMap((p) => {
          const pris = priser[p.sku];
          if (!pris || !p.brand?.name) return [];
          return [{
            sku: p.sku,
            namn: produktnamn(p, "sv"),
            beskrivning: p.description,
            bild: p.image_url,
            fabrikat: p.brand.name,
            leveransdagar: p.lead_time_days,
            pris,
          }];
        });
        const xml = produktfilXml(filrader, { bas: BAS, frakt, idag });
        sparad = { xml, tid: Date.now() };
        return svar(xml);
      },
    },
  },
});
