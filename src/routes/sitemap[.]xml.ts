import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { GUIDES } from "@/lib/guides";
import { loadCatalog } from "@/lib/catalog";
import { likvardigaCylindrar, motsvarighetsrepresentant } from "@/lib/likvardiga";
import { hamtaPublikaPriser } from "@/lib/priser-hamta";
import { senasteDatum } from "@/lib/lankar";
import { hamtaAlla } from "@/lib/hamta-alla";

const BASE = "https://maskinval.se";
const LOCALES = ["sv", "en", "de", "es"];

const STATIC_PATHS = [
  "",
  "/products",
  "/chat",
  "/advisor",
  // /compare är noindex (jämförelser är oändliga kombinationer, 2026-11-17).
  "/machine-builder",
  "/configure",
  "/guider",
  "/verktyg/cylinderkraft",
];

// Den färdiga XML:en sparas en timme per Worker-instans. Motsvarigheterna
// nedan jämför varje cylinder med hela katalogen; under kundgranskningens
// last 2026-11-12 gav /sitemap.xml (3,3 MB) Cloudflare 503 "error code: 1102"
// i 4 av 6 anrop. Cache-Control räcker inte -- Workers svar cachas inte av sig själva.
let sparad: { xml: string; tid: number } | null = null;
const SPARA_MS = 60 * 60 * 1000;

function sitemapSvar(xml: string): Response {
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        if (sparad && Date.now() - sparad.tid < SPARA_MS) return sitemapSvar(sparad.xml);
        const supabaseUrl = process.env.SUPABASE_URL ?? "";
        const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";

        let products: { sku: string; updated_at: string | null }[] = [];
        let cats: string[] = [];
        let families: string[] = [];

        if (supabaseUrl && supabaseKey) {
          const sb = createClient(supabaseUrl, supabaseKey);
          // Alla aktiva, sida för sida: utan range gav API:t bara de 1 000
          // första, och 2026-12-15 (1 144 aktiva) saknades 131 nya cylindrar.
          const [prods, { data: categories }, { data: fams }] = await Promise.all([
            hamtaAlla<{ sku: string; updated_at: string | null }>((fran, till) =>
              sb.from("products").select("sku, updated_at").eq("status", "active").order("id").range(fran, till)
            ).catch(() => [] as { sku: string; updated_at: string | null }[]),
            sb.from("categories").select("slug"),
            sb.from("configurator_families").select("slug"),
          ]);
          products = prods;
          cats = (categories ?? []).map((c) => c.slug);
          families = (fams ?? []).map((f) => f.slug);
        }

        // Motsvarighetssidor: bara cylindrar som har minst en motsvarighet av
        // samma typ och storlek. En tom sida är noindex och hör inte hit.
        let motsvarigheter: string[] = [];
        try {
          const katalog = await loadCatalog();
          // En sida per familj och storlek (representanten); syskonen pekar
          // dit med canonical.
          motsvarigheter = [...new Set(katalog
            .filter((p) => p.category?.slug === "cylinder" && (likvardigaCylindrar(p, katalog, 1)?.length ?? 0) > 0)
            .map((p) => motsvarighetsrepresentant(p, katalog).sku))];
        } catch {
          motsvarigheter = [];
        }

        // lastmod bara där vi vet när innehållet ändrades (artikelns
        // updated_at). Dagens datum på alla sidor gjorde datumet värdelöst som
        // signal (SEO-granskningen 2026-11-17). "/" är en omdirigering och hör
        // inte hemma i kartan.
        //
        // 2026-12-15: priserna sattes 4/12 men updated_at stod kvar på 6/10, så
        // kartan sa att inget ändrats sedan oktober. Ett pris som syns på
        // sidan är en ändring; datumet är det senaste av de två.
        const prisdatum: Record<string, string | null> = {};
        try {
          const skus = products.map((p) => p.sku);
          for (let i = 0; i < skus.length; i += 500) {
            const priser = await hamtaPublikaPriser(skus.slice(i, i + 500));
            for (const [sku, p] of Object.entries(priser)) prisdatum[sku] = p.prisdatum;
          }
        } catch {
          // Utan priser blir datumet updated_at, som förut.
        }
        const andrad = new Map(products.map((p) => [p.sku, senasteDatum(p.updated_at, prisdatum[p.sku])]));

        const urls: string[] = [];

        // Static pages per locale
        for (const locale of LOCALES) {
          for (const path of STATIC_PATHS) {
            urls.push(url(`/${locale}${path}`, null, "weekly", path === "" ? "1.0" : "0.8"));
          }
          // Category filter pages
          for (const cat of cats) {
            urls.push(url(`/${locale}/products?category=${cat}`, null, "weekly", "0.7"));
          }
          // Product detail pages
          for (const p of products) {
            urls.push(url(`/${locale}/product/${encodeURIComponent(p.sku)}`, andrad.get(p.sku) ?? null, "monthly", "0.9"));
          }
          // Motsvarigheter: "motsvarighet till <artikel>" i andra fabrikat
          for (const sku of motsvarigheter) {
            urls.push(url(`/${locale}/motsvarighet/${encodeURIComponent(sku)}`, andrad.get(sku) ?? null, "monthly", "0.7"));
          }
          // Configurator pages — custom-build landing pages, strong long-tail SEO
          for (const fam of families) {
            urls.push(url(`/${locale}/configurator/${encodeURIComponent(fam)}`, null, "monthly", "0.7"));
          }
          // Buying guides — long-tail SEO content
          for (const g of GUIDES) {
            urls.push(url(`/${locale}/guider/${g.slug}`, null, "monthly", "0.6"));
          }
        }

        const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join("\n")}
</urlset>`;

        // Spara bara en fullständig karta; en tom produktlista (fel mot
        // databasen) ska inte ligga kvar en timme.
        if (products.length > 0) sparad = { xml, tid: Date.now() };
        return sitemapSvar(xml);
      },
    },
  },
});

function url(path: string, lastmod: string | null, changefreq: string, priority: string) {
  const loc = `${BASE}${path}`;
  // Add hreflang alternates for locale paths
  const match = path.match(/^\/(sv|en|de|es)(\/.*)?$/);
  const hreflang = match
    ? `  <xhtml:link rel="alternate" hreflang="sv" href="${BASE}/sv${match[2] ?? ""}"/>
  <xhtml:link rel="alternate" hreflang="en" href="${BASE}/en${match[2] ?? ""}"/>
  <xhtml:link rel="alternate" hreflang="de" href="${BASE}/de${match[2] ?? ""}"/>
  <xhtml:link rel="alternate" hreflang="es" href="${BASE}/es${match[2] ?? ""}"/>
  <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}/sv${match[2] ?? ""}"/>`
    : "";

  return `<url>
  <loc>${loc}</loc>${lastmod ? `
  <lastmod>${lastmod}</lastmod>` : ""}
  <changefreq>${changefreq}</changefreq>
  <priority>${priority}</priority>
${hreflang}
</url>`;
}
