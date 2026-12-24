import type { AppRouter } from "@app/server";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";

export const queryClient = new QueryClient();

/** The typed API for a call outside of a query, for example when a relative sends a form. */
export const client = createTRPCClient<AppRouter>({
  links: [httpBatchLink({ url: "/api/trpc" })],
});

/** The typed API. Use it with TanStack Query: `useQuery(api.family.public.queryOptions())`. */
export const api = createTRPCOptionsProxy<AppRouter>({ client, queryClient });
