import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Komponenter per användningsfall, utan länk från någon annan sida och med
 * oöversatta produkttexter. Katalogen har samma artiklar med filter.
 * Innehållet finns kvar i git-historiken (före 2026-12-22).
 */
export const Route = createFileRoute("/$locale/components")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$locale/products",
      params: { locale: (params as { locale: string }).locale } as never,
      statusCode: 301,
    });
  },
});
