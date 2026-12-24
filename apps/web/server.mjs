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

/**
 * Sent with every response. The policy holds only directives that need no changes to the page: limiting
 * scripts as well would take a nonce on TanStack Start's inline scripts and Pixi's build without eval.
 */
const SECURITY_HEADERS = {
  'content-security-policy': "base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  // A world's address is all anyone needs to join it, so don't pass it on to other sites.
  'referrer-policy': 'same-origin',
};

/** `response` with the security headers added. */
function secured(response) {
  try {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
    return response;
  } catch {
    // The headers of Response.redirect(), which Start answers `//` addresses with, can't be changed: copy it.
    return secured(new Response(response.body, response));
  }
}

serve({
  port: Number(process.env.PORT ?? 8000),
  hostname: process.env.HOST ?? '0.0.0.0',
  gracefulShutdown: true,
  middleware: [
    async (_request, next) => secured(await next()),
    (request, next) =>
      new URL(request.url).pathname === '/healthz' ? new Response('ok') : next(),
    // Vite fingerprints everything under /assets: cache it for a year.
    (request, next) =>
      new URL(request.url).pathname.startsWith('/assets/') ? assets(request, next) : next(),
    other,
  ],
  fetch: app.fetch,
});
