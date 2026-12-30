// The map by touch in a real browser: one finger pans, draws roads and taps, and two zoom without building anything.
// Usage: node tools/smoke/touch.mjs [url] [outDir]   (uses the installed Microsoft Edge)
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:3000/practice?seed=7';
const out = process.argv[3] ?? '.';
const browser = await chromium.launch({ channel: 'msedge' });
const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
const page = await context.newPage();
const errors = [];
page.setDefaultTimeout(15_000);
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForSelector('text=Burrowpedia');
await page.waitForTimeout(500);

const cdp = await context.newCDPSession(page);
const touch = async (type, ...points) => {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await page.waitForTimeout(30);
};
/** The camera: what it has been moved and zoomed to is what this test expects of the map. */
const camera = { x: 590, y: 410, scale: 1 };
const at = (x, y) => [camera.x + (x - y) * 32 * camera.scale, camera.y + (x + y - 48) * 16 * camera.scale];
const tap = async (x, y) => {
  await touch('touchStart', at(x, y));
  await touch('touchEnd');
};
const stroke = async (...places) => {
  await touch('touchStart', places[0]);
  for (const p of places.slice(1)) await touch('touchMove', p);
  await touch('touchEnd');
};
const world = () =>
  page.evaluate(() => {
    const w = window.__game.world;
    return { roads: [...w.path].flatMap((p, i) => (p ? [`${i % w.width},${Math.floor(i / w.width)}`] : [])), holes: w.entities.filter((e) => e?.def === 'home').map((e) => [e.x, e.y, e.rot]) };
  });
const tool = (name) => page.getByRole('radiogroup', { name: 'Tools' }).locator('label', { hasText: name });
const settle = () => page.waitForTimeout(1500);

// Tapping the tools works as a click does. One finger draws a road.
await tool('Paths').tap();
await stroke(at(22, 22), at(23, 22), at(24, 22), at(25, 22), at(26, 22));
await settle();
const drawn = await world();

// Two fingers move the map and zoom in, and leave no road behind.
await touch('touchStart', [500, 400]);
await touch('touchStart', [500, 400], [600, 400]);
await touch('touchMove', [450, 420], [650, 420]);
await touch('touchEnd');
// The middle went from (550, 400) to (550, 420), and the fingers twice as far apart.
camera.x = 550 + (camera.x - 550) * 2;
camera.y = 420 + (camera.y + 20 - 420) * 2;
camera.scale = 2;
await settle();
const pinched = await world();

// A hole goes where the map now says, and one finger moves the map while building.
await tool('Holes').tap();
await stroke([600, 300], [600, 350], [600, 380]);
camera.y += 80;
await tap(24, 21);
await settle();
const built = await world();
await page.screenshot({ path: `${out}/touch-built.png` });

// Once it is selected, it can be turned and dragged.
await tool('Inspect').tap();
await tap(24, 21);
await page.getByRole('button', { name: 'Turn' }).tap();
await settle();
const turned = await world();
await stroke(at(24, 21), at(25, 21));
await settle();
const moved = await world();
await page.screenshot({ path: `${out}/touch-moved.png` });

const road = drawn.roads.join(' ') === '22,22 23,22 24,22 25,22 26,22';
const noneByPinch = pinched.roads.length === 5 && pinched.holes.length === 0;
const hole = JSON.stringify(built.holes) === '[[24,21,1]]';
const turn = JSON.stringify(turned.holes) === '[[24,21,2]]';
const move = JSON.stringify(moved.holes) === '[[25,21,2]]';
console.log(JSON.stringify({ road, noneByPinch, hole, turn, move, drawn, moved, errors }, null, 2));
if (!road || !noneByPinch || !hole || !turn || !move || errors.length) process.exitCode = 1;
await browser.close();
