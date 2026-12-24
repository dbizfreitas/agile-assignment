import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { queryRetryDelay, shouldRetryQuery } from "@/lib/query-retry";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetryQuery,
        retryDelay: queryRetryDelay,
        // No padrão, sem rede a consulta fica pausada e o erro nunca aparece (#301).
        networkMode: "always",
        // `always` desligaria a releitura na volta da conexão.
        refetchOnReconnect: true,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
