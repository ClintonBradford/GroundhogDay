// Starts load.ts, once for the test and once for each player. It imports the game client as the page does, so it needs vite.
import { isMainThread } from 'node:worker_threads';
import { runnerImport } from 'vite';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { module } = await runnerImport(fileURLToPath(new URL('load.ts', import.meta.url)), {
  root,
  configFile: false,
  logLevel: 'error',
  resolve: { alias: { '#': `${root}src` } },
});
await module.main(fileURLToPath(import.meta.url));
if (isMainThread) process.exit();
