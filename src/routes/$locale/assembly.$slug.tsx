import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Gammal adress. Sidan var en äldre sammansättningskatalog på engelska med
 * platshållarbilder, olänkad och utanför sidkartan (granskning 2026-12-22).
 * Produktkatalogen har tagit över; gamla länkar leds dit. Själva posterna
 * finns kvar i databasen och i admin.
 */
export const Route = createFileRoute("/$locale/assembly/$slug")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/$locale/products", params: { locale: params.locale }, statusCode: 301 } as never);
  },
});
