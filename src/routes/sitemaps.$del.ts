import { createFileRoute } from "@tanstack/react-router";
import { delkarta, lasDel } from "@/lib/sajtkarta";
import { hamtaUnderlag, kartfel, xmlSvar } from "@/lib/sajtkarta-hamta";

/** En sajtkarta per språk och sidtyp, t.ex. /sitemaps/sv-serier.xml. */
export const Route = createFileRoute("/sitemaps/$del")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const d = lasDel(params.del);
        if (!d) return new Response("finns inte", { status: 404 });
        try {
          return xmlSvar(delkarta(d.sprak, d.del, await hamtaUnderlag()));
        } catch (e) {
          return kartfel(e);
        }
      },
    },
  },
});
