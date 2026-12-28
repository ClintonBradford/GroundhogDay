import { ConvexQueryClient } from '@convex-dev/react-query';
import { QueryClient } from '@tanstack/react-query';
import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { ConvexAuthProvider } from '@convex-dev/auth/react';
import { api } from '../convex/_generated/api';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  const convexQueryClient = new ConvexQueryClient(convexUrl());
  const queryClient: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        queryKeyHashFn: convexQueryClient.hashFn(),
        queryFn: convexQueryClient.queryFn(),
      },
    },
  });
  convexQueryClient.connect(queryClient);

  const router = createTanStackRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: Broken,
    // Sign-in (Discord) is only needed to create worlds and play in them; tokens live in localStorage, in memory during SSR.
    Wrap: ({ children }) => (
      <ConvexAuthProvider
        client={convexQueryClient.convexClient}
        api={{ refreshSession: api.auth.refreshSession, signOut: api.auth.signOut, isAuthenticated: api.auth.isAuthenticated }}
      >
        {children}
      </ConvexAuthProvider>
    ),
  });
  setupRouterSsrQueryIntegration({ router, queryClient });
  return router;
}

/** Shown in place of a page that failed. */
function Broken({ error }: { error: unknown }) {
  return (
    <div className="loading">
      <div>
        <p>Something went wrong. The world itself carries on.</p>
        <button className="button" onClick={() => window.location.reload()}>
          Reload
        </button>
        <p className="muted small">{error instanceof Error ? error.message : String(error)}</p>
      </div>
    </div>
  );
}

/**
 * Where the Convex backend is, fixed at build time. In development `convex dev` writes
 * VITE_CONVEX_URL to .env.local; CI passes the URL of the environment's Convex cloud
 * deployment into the image build (see Dockerfile and .github/workflows/ci.yml).
 */
function convexUrl(): string {
  const url = import.meta.env.VITE_CONVEX_URL as string | undefined;
  if (url) return url;
  console.error('VITE_CONVEX_URL is not set; run `pnpm dev` so Convex writes .env.local');
  return 'http://127.0.0.1:3210';
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
