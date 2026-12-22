import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Räknade om en cylinder till en elaxel med engelska fält och fasta antaganden
 * (230 VAC, PROFINET). Kraftberäkningen finns i cylinderverktyget.
 * Innehållet finns kvar i git-historiken (före 2026-12-22).
 */
export const Route = createFileRoute("/$locale/convert")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$locale/verktyg/cylinderkraft",
      params: { locale: (params as { locale: string }).locale } as never,
      statusCode: 301,
    });
  },
});
