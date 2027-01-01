import { createFileRoute } from "@tanstack/react-router";
import { kartindex } from "@/lib/sajtkarta";
import { hamtaUnderlag, kartfel, xmlSvar } from "@/lib/sajtkarta-hamta";

/** Indexet över sajtkartorna. Delarna: routes/sitemaps.$del.ts. */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return xmlSvar(kartindex(await hamtaUnderlag()));
        } catch (e) {
          return kartfel(e);
        }
      },
    },
  },
});
