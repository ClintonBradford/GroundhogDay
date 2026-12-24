import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts: unit tests don't need the app's plugins.
export default defineConfig({ test: { include: ['test/**/*.test.ts'] } });
