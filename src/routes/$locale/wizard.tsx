import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Den första "kravguiden": ett formulär på engelska som bara kände till elaxlar.
 * Maskinbyggaren gör samma sak för hela katalogen, på fyra språk.
 * Innehållet finns kvar i git-historiken (före 2026-12-22).
 */
export const Route = createFileRoute("/$locale/wizard")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$locale/machine-builder",
      params: { locale: (params as { locale: string }).locale } as never,
      statusCode: 301,
    });
  },
});
