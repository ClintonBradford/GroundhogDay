// Production server for the built app (`pnpm build`, then `pnpm start`): the client's static
// files from dist/client, then the TanStack Start handler for everything else. The browser
// talks to the Convex cloud deployment whose URL was baked in at build time.
import { fileURLToPath } from 'node:url';
import { serve } from 'srvx';
import { staticMiddleware } from 'srvx/static';
import app from './dist/server/server.js';

const client = fileURLToPath(new URL('./dist/client', import.meta.url));
const assets = staticMiddleware({ dir: client, maxAge: 31536000, immutable: true });
const other = staticMiddleware({ dir: client });

serve({
  port: Number(process.env.PORT ?? 8000),
  hostname: process.env.HOST ?? '0.0.0.0',
  gracefulShutdown: true,
  middleware: [
    (request, next) =>
      new URL(request.url).pathname === '/healthz' ? new Response('ok') : next(),
    // Vite fingerprints everything under /assets: cache it for a year.
    (request, next) =>
      new URL(request.url).pathname.startsWith('/assets/') ? assets(request, next) : next(),
    other,
  ],
  fetch: app.fetch,
});
