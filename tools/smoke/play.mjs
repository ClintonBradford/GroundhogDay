// Smoke test: load the game in a real browser, build a ring road with a groundhog hole, watch it earn,
// then put up maypoles to melt the altar.
// Usage: node tools/smoke/play.mjs [url] [outDir]   (uses the installed Microsoft Edge)
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:3000/practice?seed=7';
const out = process.argv[3] ?? '.';
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));

// Count the notes played: a test can't hear them.
await page.addInitScript(() => {
  window.__notes = 0;
  window.OscillatorNode = class extends OscillatorNode {
    start(when) {
      window.__notes++;
      super.start(when);
    }
  };
});
await page.goto(url);
await page.waitForSelector('canvas');
await page.waitForSelector('text=Burrowpedia');
await page.screenshot({ path: `${out}/1-loaded.png` });

// Screen position of a tile centre; the camera starts centred on tile (24,24) at scale 1.
const at = (x, y) => ({ x: 700 + (x - y) * 32, y: 450 + (x + y - 48) * 16 });
const click = async (x, y) => { const p = at(x, y); await page.mouse.click(p.x, p.y); };

// Flagstone ring around the burrow, stretched east to pass the clover at (28,24) on the map of seed 7:
// nothing grows within 2 tiles of a burrow.
await page.keyboard.press('2');
await page.keyboard.press('2'); // again: the next kind of path
const ring = [];
for (let x = 22; x <= 27; x++) ring.push([x, 22]);
for (let y = 23; y <= 26; y++) ring.push([27, y]);
for (let x = 26; x >= 22; x--) ring.push([x, 26]);
for (let y = 25; y >= 23; y--) ring.push([22, y]);
let p = at(...ring[0]);
await page.mouse.move(p.x, p.y);
await page.mouse.down();
for (const t of ring) { p = at(...t); await page.mouse.move(p.x, p.y, { steps: 3 }); }
await page.mouse.up();

// A groundhog hole west of the ring, facing east.
await page.keyboard.press('4');
await click(21, 24);
await page.keyboard.press('1');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/2-built.png` });

// Fast-forward at 16x; income should trickle in every few seconds of game time.
const moneyPanel = page.locator('.hud-top .panel').nth(1);
const readMoney = async () => Number((await moneyPanel.innerText()).split('\n')[0].replace(/[^0-9]/g, ''));
const before = await readMoney();
await page.getByText('16×').click();
await page.waitForTimeout(2000);
const during = await readMoney();
await page.screenshot({ path: `${out}/3-running.png` });
await page.waitForTimeout(9000);
const money = await moneyPanel.innerText();
const incomeFlows = during > before && (await readMoney()) > during;
await page.screenshot({ path: `${out}/4-later.png` });

// Hovering the money shows what a day sells; the tool bar shows prices.
await moneyPanel.hover();
const breakdown = await page.locator('.breakdown').innerText().catch(() => '(no breakdown)');
await page.screenshot({ path: `${out}/4a-breakdown.png` });
await page.mouse.move(700, 600);
// Each drawer shows the prices of what is in it.
const toolPrices = [];
for (const key of ['2', '3', '4', '5', '6', '7', '8']) {
  await page.keyboard.press(key);
  toolPrices.push(...(await page.locator('.drawer .price').allInnerTexts()));
  if (key === '5') await page.screenshot({ path: `${out}/4a-drawer.png` });
}
await page.keyboard.press('1');
const drawerShut = (await page.locator('.drawer').count()) === 0;
// Hovering a node says what it gives.
const node = await page.evaluate(() => {
  const w = window.__game.world;
  const e = w.entities.find((e) => e && e.kind === 'node' && w.owner[e.y * w.width + e.x] === 0 && Math.abs(e.x - 24) < 7 && Math.abs(e.y - 24) < 7);
  return e && { x: e.x, y: e.y };
});
p = at(node.x, node.y);
await page.mouse.move(p.x, p.y - 4);
await page.waitForTimeout(300);
const nodeTip = await page.locator('.tooltip').innerText().catch(() => '(no tooltip)');
await page.screenshot({ path: `${out}/4a-node-tip.png` });
await page.mouse.move(700, 600);
const nodeTipOk = /left today/.test(nodeTip) && /each/.test(nodeTip);
const breakdownOk = /Twig|Pebble|Dew|Clover/.test(breakdown) && /Per day/.test(breakdown) && toolPrices.length === 14 && drawerShut;

// Two maypoles north towards the frozen altar (centred on 24,6): the second melts it.
await page.getByText('1×').click();
await page.keyboard.press('8');
await click(24, 17);
await page.waitForTimeout(1500);
await click(24, 10);
await page.waitForTimeout(1500);
await page.keyboard.press('1');
await click(24, 6);
await page.waitForTimeout(300);
const altar = await page.locator('.inspector').innerText().catch(() => '(no inspector)');
const altarMelted = /passing by/.test(altar);
const offerings = await page.locator('.hud-top .panel', { hasText: 'altars finished' }).innerText().catch(() => '(no altar panel)');
await page.screenshot({ path: `${out}/4b-altar.png` });

// Demolish: drag across three ring tiles (refunded), undo, then clear everything and undo that too.
await page.getByText('1×').click(); // keep the clock slow
await page.getByText('⏸').click(); // pause, so income does not muddy the money checks
const state = () =>
  page.evaluate(() => {
    const w = window.__game.world;
    return {
      money: w.players[0].money,
      paths: Array.from(w.path).filter((p) => p).length,
      built: w.entities.filter((e) => e && e.kind !== 'node' && e.kind !== 'burrow' && e.kind !== 'altar').length,
    };
  });
const settle = () => page.waitForTimeout(600);
const s0 = await state();
await page.keyboard.press('9');
p = at(22, 22);
await page.mouse.move(p.x, p.y);
await page.mouse.down();
for (const t of [[23, 22], [24, 22]]) { p = at(...t); await page.mouse.move(p.x, p.y, { steps: 3 }); }
await page.mouse.up();
await settle();
const s1 = await state();
await page.keyboard.press('Control+z');
await settle();
const s2 = await state();
await page.getByText('Clear everything').click();
await settle();
const s3 = await state();
await page.screenshot({ path: `${out}/4c-cleared.png` });
await page.keyboard.press('Control+z');
await settle();
const s4 = await state();
await page.getByText('1×').click();
await page.keyboard.press('1');
// Each command runs a hop even while paused, so a little income trickles in; allow for it.
const near = (a, b) => Math.abs(a - b) < 50;
const demolish = {
  dragRemoved3: s1.paths === s0.paths - 3 && s1.money > s0.money,
  undoRestored: s2.paths === s0.paths && near(s2.money, s0.money),
  clearedAll: s3.paths === 0 && s3.built === 0 && s3.money > s0.money,
  clearUndone: s4.paths === s0.paths && s4.built === s0.built && near(s4.money, s0.money),
  states: [s0, s1, s2, s3, s4],
};
const demolishOk = demolish.dragRemoved3 && demolish.undoRestored && demolish.clearedAll && demolish.clearUndone;

// Move the hole: click it and press R to turn it, then drag it one tile south, pressing R mid-drag.
const hole = () => page.evaluate(() => {
  const e = window.__game.world.entities.find((e) => e && e.kind === 'home');
  return e && [e.x, e.y, e.rot];
});
const h0 = await hole();
await click(21, 24);
await page.keyboard.press('r');
await settle();
const h1 = await hole();
p = at(21, 24);
await page.mouse.move(p.x, p.y);
await page.mouse.down();
p = at(20, 25);
await page.mouse.move(p.x, p.y, { steps: 5 });
await page.keyboard.press('Shift+R');
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/4d-moving.png` });
await page.mouse.up();
await settle();
const h2 = await hole();
const move = { h0, h1, h2 };
const moveOk = JSON.stringify(h0) === '[21,24,1]' && JSON.stringify(h1) === '[21,24,2]' && JSON.stringify(h2) === '[20,25,1]';

// Press and drag on top of the help text: the map must get it, and no page text may be selected.
const pathCount = () => page.evaluate(() => Array.from(window.__game.world.path).filter((p) => p).length);
const before2 = await pathCount();
await page.keyboard.press('2');
// Opening the drawer moves the help text up.
const helpBox = await page.locator('.help').boundingBox();
await page.mouse.move(700, helpBox.y + helpBox.height / 2);
await page.mouse.down();
// Straight up the screen from the help text: along the diagonal x = y, onto owned tiles (27,27), (28,28).
await page.mouse.move(700, 450 + 32 * 3.5, { steps: 20 });
await page.mouse.up();
await settle();
const overlay = {
  selected: await page.evaluate(() => window.getSelection().toString()),
  // New road tiles prove the map got a drag that started on top of the help text.
  mapGotIt: (await pathCount()) > before2,
};
await page.keyboard.press('1');
const overlayOk = overlay.selected === '' && overlay.mapGotIt;

// Put up a small workshop on free ground, and find it a recipe in the book by what goes into it.
const site = await page.evaluate(() => {
  const w = window.__game.world;
  w.players[0].money += 20_000;
  const free = (x, y) => { const i = y * w.width + x; return w.occ[i] === -1 && w.path[i] === 0 && w.owner[i] === 0; };
  for (let y = 20; y < 30; y++) for (let x = 20; x < 30; x++) if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => free(x + dx, y + dy))) return { x, y };
  return null;
});
await page.keyboard.press('6');
await click(site.x, site.y);
await page.keyboard.press('1');
await settle();
await click(site.x, site.y);
await page.getByRole('button', { name: 'Choose a recipe' }).click();
await page.screenshot({ path: `${out}/4e-recipes.png` });
const entries = page.locator('.pedia .entry');
const offered = await entries.count();
// However long the list, the book stays inside the window.
const box = await page.locator('.pedia').boundingBox();
const inWindow = box.y >= 0 && box.y + box.height <= 900;
await page.getByRole('searchbox').fill('bedroll');
const matches = await entries.allInnerTexts();
await entries.filter({ hasText: 'Bedroll' }).click();
await page.screenshot({ path: `${out}/4f-recipe.png` });
await page.getByRole('button', { name: 'Make this here' }).click();
await settle();
const recipe = {
  offered,
  inWindow,
  matches,
  set: await page.evaluate(() => window.__game.world.entities.find((e) => e?.kind === 'workshop')?.recipe),
  shown: await page.locator('.inspector').innerText(),
};
await page.screenshot({ path: `${out}/4g-workshop.png` });
// One player alone can make 50 or more of the 130 goods, but none that takes more gems than one.
const recipeOk = inWindow && offered > 50 && offered < 130 && matches.length === 1 && recipe.set === 'bedroll' && /Bedroll/.test(recipe.shown) && (await page.locator('.pedia').count()) === 0;

// Building could be heard. With the sound off, nothing can, and a reload would remember that.
const notes = () => page.evaluate(() => window.__notes);
const sound = { played: await notes() };
await page.keyboard.press('m');
sound.off = await page.evaluate(() => localStorage.getItem('groundhog.muted') !== null);
await page.keyboard.press('2');
await click(24, 28);
await page.waitForTimeout(700);
sound.silent = (await notes()) === sound.played;
await page.getByRole('button', { name: 'Sound' }).click();
await page.keyboard.press('1');
sound.on = (await notes()) > sound.played;
const soundOk = sound.played > 10 && sound.off && sound.silent && sound.on;

// Inspect the burrow and open the Burrowpedia.
await click(24, 24);
await page.waitForTimeout(300);
const inspector = await page.locator('.inspector').innerText().catch(() => '(no inspector)');
await page.getByText('Burrowpedia').click();
await page.screenshot({ path: `${out}/5-burrowpedia.png` });
// The longest chain there is, from its ingredients on down; then a key that is the game's own, which the book keeps to itself.
await page.getByRole('searchbox').fill('may day');
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/6-may-day.png` });
const mayDay = await page.locator('.pedia .page').innerText();
await page.locator('.pedia .page').getByRole('button', { name: 'Marching Band' }).click();
const turned = await page.locator('.pedia .page h2').innerText();
await page.keyboard.press('Escape');
const book = { mayDay, turned, shut: (await page.locator('.pedia').count()) === 0 };
const bookOk = /8 different gems|digs up/.test(mayDay) && /Marching Band/.test(turned) && book.shut;

console.log(JSON.stringify({ money, incomeFlows, overlay, move, nodeTip, breakdown, toolPrices, altar, altarMelted, offerings, demolish, recipe, inspector, book, sound, errors }, null, 2));
if (!incomeFlows || !overlayOk || !moveOk || !nodeTipOk || !breakdownOk || !altarMelted || !demolishOk || !recipeOk || !bookOk || !soundOk || errors.length) process.exitCode = 1;
await browser.close();
