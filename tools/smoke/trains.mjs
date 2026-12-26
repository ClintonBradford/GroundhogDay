// Trains and cranes in a real browser: builds a small railway with the drawers of the bottom bar, and checks that
// trains cross several tiles a hop, that a crane lifts goods from a road onto a train, and that they are sold.
// Usage: node tools/smoke/trains.mjs [url] [outDir]   (uses the installed Microsoft Edge)
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:3000/practice?seed=7';
const out = process.argv[3] ?? '.';
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForSelector('text=Burrowpedia');

// Enough money for everything, and a shrub by the road, on ground cleared of other resources.
await page.evaluate(() => {
  const w = window.__game.world;
  w.players[0].money = 1e7;
  for (const e of w.entities)
    if (e?.kind === 'node' && e.x >= 17 && e.x <= 27 && e.y >= 20 && e.y <= 27) {
      w.occ[e.y * w.width + e.x] = -1;
      w.entities[e.id] = null;
    }
});
const at = (x, y) => ({ x: 700 + (x - y) * 32, y: 450 + (x + y - 48) * 16 });
const drag = async (tiles) => {
  let p = at(...tiles[0]);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (const t of tiles) { p = at(...t); await page.mouse.move(p.x, p.y, { steps: 3 }); }
  await page.mouse.up();
};
const ring = (x0, y0, x1, y1) => {
  const r = [];
  for (let x = x0; x <= x1; x++) r.push([x, y0]);
  for (let y = y0 + 1; y <= y1; y++) r.push([x1, y]);
  for (let x = x1 - 1; x >= x0; x--) r.push([x, y1]);
  for (let y = y1 - 1; y >= y0; y--) r.push([x0, y]);
  return r;
};
const choose = (label) => page.locator('.drawer label', { hasText: label }).click();
const click = async (x, y) => { const p = at(x, y); await page.mouse.click(p.x, p.y); await page.waitForTimeout(150); };

await page.keyboard.press('3');
await drag(ring(22, 22, 26, 26)); // Rails round the burrow.
await page.keyboard.press('2');
await choose('Flagstone');
await drag(ring(18, 22, 20, 25)); // A road beside them.
await page.keyboard.press('5');
await choose('Fast Train');
await page.screenshot({ path: `${out}/t1-drawer.png` });
await click(21, 24); // Facing east, onto the rails.
await page.keyboard.press('4');
await click(19, 24); // In the middle of the road's ring.
await page.keyboard.press('7');
const p = at(21, 23);
await page.mouse.move(p.x, p.y);
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/t2-crane-preview.png` });
await click(21, 23); // From the road to the rails.
await page.keyboard.press('1');
// What is built stands from the next hop on.
await page.waitForFunction(() => window.__game.world.entities.some((e) => e?.kind === 'crane'), null, { timeout: 5000 });
const built = await page.evaluate(() => window.__game.world.entities.filter((e) => e && ['home', 'crane'].includes(e.kind)).map((e) => [e.def, e.x, e.y, e.rot]));

// Give the groundhog twigs to bring: hand it one whenever it has none, as a shrub by the road would.
const seen = await page.evaluate(async () => {
  const w = window.__game.world;
  const twig = w.content.goodIndex.get('twig');
  const before = { trails: 0, craneHeld: 0, trainLaden: 0, sold: 0 };
  let was = false;
  const end = performance.now() + 14_000;
  while (performance.now() < end) {
    await new Promise((r) => setTimeout(r, 50));
    const hog = w.walkers.find((k) => w.entities[k.home].def === 'home');
    const train = w.walkers.find((k) => w.entities[k.home].def === 'depot_fast');
    if (hog && hog.carry === -1) Object.assign(hog, { carry: twig, carryBy: 1 });
    before.trails = Math.max(before.trails, (w.trails.get(train?.id)?.length ?? 1) - 1);
    if (w.entities.some((e) => e?.kind === 'crane' && e.output === twig)) before.craneHeld++;
    const laden = [...(w.trails.get(train?.id) ?? [])].some((s) => s.carry === twig);
    if (laden) before.trainLaden++;
    if (was && !laden) before.sold++;
    was = laden;
  }
  return before;
});
await page.evaluate(() => {
  const w = window.__game.world;
  w.walkers.find((k) => w.entities[k.home].def === 'home').carry = w.content.goodIndex.get('twig');
});
await page.waitForFunction(() => window.__game.world.entities.some((e) => e?.kind === 'crane' && e.output !== -1), null, { timeout: 20_000 });
await page.screenshot({ path: `${out}/t3-running.png` });
await click(21, 23);
const crane = await page.locator('.inspector').innerText().catch(() => '(no inspector)');
await page.screenshot({ path: `${out}/t4-inspector.png` });
await click(21, 24);
const depot = await page.locator('.inspector').innerText().catch(() => '(no inspector)');
console.log(JSON.stringify({ built, seen, crane, depot, errors }, null, 2));
const ok = built.length === 3 && seen.trails === 4 && seen.craneHeld > 0 && seen.trainLaden > 0 && seen.sold > 0 && /west side/.test(crane) && /4 tiles a hop.*can't harvest/s.test(depot);
if (!ok || errors.length) process.exitCode = 1;
await browser.close();
