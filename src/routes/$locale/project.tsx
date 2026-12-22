import { createFileRoute, redirect } from "@tanstack/react-router";

/**
 * Första versionens projektchatt. Maskinbyggaren ersatte den.
 * Innehållet finns kvar i git-historiken (före 2026-12-22).
 */
export const Route = createFileRoute("/$locale/project")({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: "/$locale/machine-builder",
      params: { locale: (params as { locale: string }).locale } as never,
      statusCode: 301,
    });
  },
});
