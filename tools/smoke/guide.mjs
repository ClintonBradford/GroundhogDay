// The guided start in a real browser: a first visit to practice, following every step with the mouse where the map is
// marked, up to the altar.
// Usage: node tools/smoke/guide.mjs [baseUrl] [outDir]   (uses the installed Microsoft Edge)
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:3000';
const out = process.argv[3] ?? '.';
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(`${base}/practice`);
const guide = page.getByRole('region', { name: 'Guide' });
await guide.waitFor({ timeout: 60_000 });
await page.waitForTimeout(1000);
await page.screenshot({ path: `${out}/guide-1.png` });

const titles = [];
/** Wait until a step is done, and go on to the next. */
const next = async () => {
  titles.push(await guide.locator('strong').innerText());
  await guide.getByText('Done!').waitFor({ timeout: 40_000 });
  await guide.getByRole('button', { name: 'Next' }).click();
};
/** The tile in the middle of the screen: the burrow at first, then what each step marks. */
let middle = [24, 24];
const at = ([x, y]) => [600 + (x - middle[0] - y + middle[1]) * 32, 400 + (x - middle[0] + y - middle[1]) * 16];
const arrive = async (x, y) => {
  middle = [x, y];
  await page.waitForTimeout(900);
};
const click = (tile) => page.mouse.click(...at(tile));

await page.keyboard.press('2');
const corners = [[22, 22], [28, 22], [28, 28], [22, 28], [22, 22]];
await page.mouse.move(...at(corners[0]));
await page.mouse.down();
for (const c of corners.slice(1)) await page.mouse.move(...at(c), { steps: 40 });
await page.mouse.up();
await next();
await arrive(21, 24);
await page.screenshot({ path: `${out}/guide-2.png` });
await page.keyboard.press('4');
await click([21, 24]);
await next();
await page.keyboard.press('1');
await page.getByText('4×', { exact: true }).click();
await next();
await arrive(26.5, 23.5);
await page.keyboard.press('6');
await click([26, 23]);
await page.keyboard.press('1');
await page.waitForTimeout(700);
await click([26, 23]);
const advice = await guide.innerText();
await page.screenshot({ path: `${out}/guide-4.png` });
const good = /pick (.+?):/.exec(advice)?.[1] ?? 'nothing';
await page.getByRole('button', { name: 'Choose a recipe' }).click();
await page.getByRole('searchbox').fill(good);
await page.locator('.pedia .entry').first().click();
await page.getByRole('button', { name: 'Make this here' }).click();
await next();
await arrive(24, 17);
await page.keyboard.press('8');
await click([24, 17]);
await next();
await arrive(24, 10);
await page.screenshot({ path: `${out}/guide-6.png` });
await click([24, 10]);
await next();
await page.keyboard.press('1');
titles.push(await guide.locator('strong').innerText());
await page.screenshot({ path: `${out}/guide-7.png` });
await page.getByRole('button', { name: 'Play on here' }).click();
const closed = (await guide.count()) === 0;
// Next time it is an ordinary map, with a way back to the guide.
await page.goto(`${base}/practice`);
await page.getByRole('link', { name: 'Guide' }).waitFor();
const later = await page.evaluate(() => window.__game.seed);

console.log(JSON.stringify({ titles, good, closed, later, errors }, null, 2));
if (titles.length !== 7 || !closed || later === 70 || errors.length) process.exitCode = 1;
await browser.close();
