import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { SidanFel, SidanSaknas } from "@/components/Felsidor";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    // Ett fel på en sida ersätter sidan, inte sidhuvudet och sidfoten.
    defaultErrorComponent: SidanFel,
    defaultNotFoundComponent: SidanSaknas,
  });

  return router;
};
