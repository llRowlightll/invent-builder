import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Visningsnamn och ett "AI mode" som ingen kod läste. Uppgifterna finns i profilen.
 * Innehållet finns kvar i git-historiken (före 2026-12-22).
 */
export const Route = createFileRoute("/$locale/settings")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$locale/profile",
      params: { locale: (params as { locale: string }).locale } as never,
      statusCode: 301,
    });
  },
});
