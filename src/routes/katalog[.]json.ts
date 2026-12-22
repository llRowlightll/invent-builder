import { createFileRoute } from "@tanstack/react-router";
import { loadCatalog, loadPriser } from "@/lib/catalog";
import { skrivKatalogfil } from "@/lib/katalogfil";
import { isLocale } from "@/lib/i18n";

/**
 * Hela katalogen med priser i en fil, för sajtens egna sidor (katalogfil.ts).
 * Samma uppgifter som produktsidorna visar. Sparas i Cloudflares nät av
 * server.ts, så databasen läses en gång per datacenter och inte per besökare.
 */
export const Route = createFileRoute("/katalog.json")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const sprak = new URL(request.url).searchParams.get("sprak") ?? "sv";
        const [katalog, priser] = await Promise.all([loadCatalog(), loadPriser()]);
        return new Response(skrivKatalogfil(katalog, priser, isLocale(sprak) ? sprak : "sv"), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=300",
            "X-Robots-Tag": "noindex",
          },
        });
      },
    },
  },
});
