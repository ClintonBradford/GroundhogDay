import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts: unit tests don't need the app's plugins.
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'web', include: ['test/*.test.ts'] } },
      // The Convex functions, run by convex-test in an environment like Convex's own.
      { test: { name: 'convex', include: ['test/convex/*.test.ts'], environment: 'edge-runtime' } },
    ],
  },
});
