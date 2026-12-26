// Two-player smoke test: two browser profiles play in one shared world (fast clock); one builds a ring road
// and a groundhog hole; both must see it, earn the same, and agree on state hashes at shared checkpoints.
// The second starts by watching, takes a seat, and leaves it at the end.
// Usage: node tools/smoke/multiplayer.mjs [baseUrl] [outDir]   (needs `pnpm dev` running; uses Edge)
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:3000';
const out = process.argv[3] ?? '.';
const browser = await chromium.launch({ channel: 'msedge' });
const errors = [];
const open = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await ctx.addInitScript((n) => localStorage.setItem('groundhog.name', n), name);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  return page;
};

// Alice creates a 2-seat world with a fast clock from the lobby.
const alice = await open('Alice');
await alice.goto(base);
await alice.getByText('Start a shared world').waitFor();
// The world list only loads once React has hydrated, so wait for it before using the form.
await alice.waitForFunction(() => document.querySelector('.lobby') && !document.body.innerText.includes('Loading…'), null, { timeout: 60_000 });
await alice.getByPlaceholder('Groundhog world').fill('Smoke test world');
await alice.getByLabel('fast clock (testing)').check();
await alice.getByRole('button', { name: 'Create' }).click();
await alice.waitForURL(/\/w\//);
await alice.waitForSelector('text=Burrowpedia');
const worldUrl = alice.url();

const bob = await open('Bob');
await bob.goto(worldUrl);
// The link only watches: no money, no tools, and a seat to take.
const seat = (page) => page.evaluate(() => window.__game?.player);
await bob.getByText("You're watching").waitFor();
const watching = (await seat(bob)) === null && (await bob.getByRole('radiogroup', { name: 'Tools' }).count()) === 0;
await bob.screenshot({ path: `${out}/mp-bob-watching.png` });
await bob.getByRole('button', { name: 'Sit in seat 2' }).click();
await bob.getByRole('radiogroup', { name: 'Tools' }).waitFor();
const sat = (await seat(alice)) === 0 && (await seat(bob)) === 1;

// Alice (seat 1, burrow centred on 13,13) builds a ring road and a hole. The camera starts centred on
// her burrow at scale 1 in a 1200×800 viewport.
const at = (x, y) => ({ x: 600 + (x - y) * 32, y: 400 + (x + y - 26) * 16 });
await alice.keyboard.press('2');
await alice.keyboard.press('2'); // again: the next kind of path
const ring = [];
for (let x = 11; x <= 15; x++) ring.push([x, 11]);
for (let y = 12; y <= 15; y++) ring.push([15, y]);
for (let x = 14; x >= 11; x--) ring.push([x, 15]);
for (let y = 14; y >= 12; y--) ring.push([11, y]);
let p = at(...ring[0]);
await alice.mouse.move(p.x, p.y);
await alice.mouse.down();
for (const t of ring) {
  p = at(...t);
  await alice.mouse.move(p.x, p.y, { steps: 3 });
}
await alice.mouse.up();
await alice.keyboard.press('4');
// The hole goes on the road's west side, on the first tile without a node: where nodes are differs by world.
const holeY = await alice.evaluate(() => {
  const w = window.__game.world;
  return [13, 12, 14, 11, 15].find((y) => w.occ[y * w.width + 10] === -1);
});
if (holeY === undefined) throw new Error('no free tile for a hole beside the road');
p = at(10, holeY);
await alice.mouse.click(p.x, p.y);
await alice.keyboard.press('1');

// Let a few fast days pass (one cycle is 164 hops × 100 ms ≈ 16 s).
await alice.waitForTimeout(40_000);
await alice.screenshot({ path: `${out}/mp-alice.png` });
await bob.screenshot({ path: `${out}/mp-bob.png` });

const probe = (page) =>
  page.evaluate(() => {
    const g = window.__game;
    const w = g.world;
    const cycle = w.content.src.rules.hopsPerDay + w.content.src.rules.nightHops;
    const boundary = Math.floor(w.tick / cycle) * cycle;
    return {
      tick: w.tick,
      boundary,
      hash: g.hashAt(boundary),
      money: w.players.map((p) => p.money),
      paths: Array.from(w.path).filter((x) => x > 0).length,
      homes: w.entities.filter((e) => e && e.kind === 'home').length,
      status: g.status,
    };
  });
// Well clear of dawn, so that both are asked about the same day.
const midday = () => alice.waitForFunction(() => window.__game.world.tick % 164 > 20 && window.__game.world.tick % 164 < 140, null, { timeout: 60_000 });
await midday();
const a = await probe(alice);
const b = await probe(bob);
const ok = a.boundary === b.boundary && a.hash !== null && a.hash === b.hash && a.paths > 0 && a.homes === 1 && b.homes === 1;

// Building made the server take a snapshot at the next dawn (tick 164), settled about 10 s later. Reload
// Alice: she now starts from the server's state while Bob carries on with his own. They must still agree.
await alice.waitForFunction(() => window.__game.world.tick > 3 * 164, null, { timeout: 60_000 });
await alice.reload();
await alice.waitForSelector('text=Burrowpedia');
await midday();
const a2 = await probe(alice);
const b2 = await probe(bob);
const serverOk = a2.boundary === b2.boundary && a2.boundary >= 3 * 164 && a2.hash !== null && a2.hash === b2.hash && !/resync/.test(b2.status);
await alice.screenshot({ path: `${out}/mp-alice-reloaded.png` });

// Bob gives up his seat, and goes back to watching.
await bob.getByRole('button', { name: 'Leave seat' }).click();
await bob.getByRole('button', { name: 'Leave', exact: true }).click();
await bob.getByText("You're watching").waitFor();
const left = (await seat(bob)) === null;
const seatsOk = watching && sat && left;

console.log(JSON.stringify({ worldUrl, seats: { watching, sat, left }, alice: a, bob: b, sameStateAtLastDawn: ok, afterReload: { alice: a2, bob: b2 }, matchesServer: serverOk, errors }, null, 2));
if (!ok || !serverOk || !seatsOk || errors.length) process.exitCode = 1;
await browser.close();
