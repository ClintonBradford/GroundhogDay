/**
 * A model railway for the gallery: the pieces that are drawn but not in the game yet, run by the real simulation.
 * The simulation knows no difference between rails and roads, so on these maps the two never touch.
 */
import { checkContent, starterContent, type ContentInput } from '@groundhog/content';
import { goodsTree } from '@groundhog/content/tree';
import { applyCommand, createWorld, NONE, placeNode, rng, tileIndex, wrapX, wrapY, type Command, type Dir, type World } from '@groundhog/sim';
import { addDrawings } from './art/goods.ts';
import { tree } from './art/goods/tree.ts';

addDrawings(tree);

const free = { base: 0, step: 0 };
const home = (id: string, name: string, walkers = 1) => ({ id, name, kind: 'home' as const, w: 1, h: 1, roles: ['spawn' as const], walkers, cost: free });

/** The game's content with the proposed goods (docs/GOODS.md), and stand-ins for rails, stations and other planned buildings. */
export const plannedContent: ContentInput = {
  ...starterContent,
  ...goodsTree,
  paths: [...starterContent.paths, { id: 'rail', name: 'Rails', hops: 1, cost: free }],
  buildings: [
    ...starterContent.buildings,
    home('home_twins', 'Twin Hole', 2),
    home('rail_tub', 'Tub Shed'),
    home('rail_engine', 'Engine Shed'),
    home('rail_springer', 'Springer Shed'),
    { id: 'workshop_thrifty', name: 'Thrifty Workshop', kind: 'workshop', w: 2, h: 2, roles: ['in', 'solid', 'in', 'out'], cost: free },
  ],
};

const PATHS: Record<string, string> = { d: 'dirt', f: 'flagstone', r: 'rail' };
const NODES: Record<string, string> = { s: 'shrub', o: 'rock', p: 'puddle', c: 'clover_patch', g: 'vein' };
const HOLES = '^>v<';

/** What a capital letter on a map stands for: a building with its corner there, which way it faces, and what it makes. */
export type Legend = Record<string, readonly [building: string, rot: Dir, recipe?: string]>;

/** Builds a map drawn as text, its corner at (x0, y0): d, f and r are paths, s, o, p, c and g resources, and ^ > v < holes. */
export function layOut(w: World, player: number, x0: number, y0: number, rows: readonly string[], legend: Legend = {}) {
  const run = (cmd: Command) => {
    const done = applyCommand(w, cmd);
    if (!done.ok) throw new Error(`${JSON.stringify(cmd)}: ${done.reason}`);
  };
  const each = (visit: (mark: string, x: number, y: number) => void) => rows.forEach((row, dy) => row.split('').forEach((mark, dx) => visit(mark, wrapX(w, x0 + dx), wrapY(w, y0 + dy))));
  each((mark, x, y) => {
    if (PATHS[mark]) run({ type: 'path', player, x, y, path: PATHS[mark] });
  });
  each((mark, x, y) => {
    const hole = HOLES.indexOf(mark);
    const [building, rot, recipe] = hole >= 0 ? (['home', hole as Dir] as const) : (legend[mark] ?? []);
    if (NODES[mark]) placeNode(w, NODES[mark], x, y);
    if (!building) return;
    run({ type: 'build', player, building, x, y, rot: rot! });
    if (recipe) run({ type: 'setRecipe', player, id: w.occ[tileIndex(w, x, y)]!, recipe });
  });
}

/** Gives a player the free ground around a point, as a few maypoles would. */
export function claim(w: World, player: number, cx: number, cy: number, rx: number, ry = rx) {
  for (let y = Math.ceil(cy - ry); y <= cy + ry; y++)
    for (let x = Math.ceil(cx - rx); x <= cx + rx; x++) {
      const i = tileIndex(w, wrapX(w, x), wrapY(w, y));
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && w.owner[i] === NONE) w.owner[i] = player;
    }
  w.layoutVersion++;
}

/** Scatters resources over the frozen ground, none next to another. */
export function scatter(w: World, seed: number, count: number) {
  const r = rng(seed);
  const kinds = [...w.content.nodes.keys()];
  for (let tries = count * 40; tries > 0 && count > 0; tries--) {
    const [x, y] = [r.int(w.width), r.int(w.height)];
    if (w.owner[tileIndex(w, x, y)] !== NONE) continue;
    const near = [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => w.occ[tileIndex(w, wrapX(w, x + dx), wrapY(w, y + dy))] !== NONE));
    if (near) continue;
    placeNode(w, kinds[r.int(kinds.length)]!, x, y);
    count--;
  }
}

/**
 * Three lines past one burrow. Tubs and engines go round rings that cross. The springers share a single track, in both
 * directions, and take what the workshop makes; groundhogs bring its ingredients by road. One of them is lost.
 */
const railway = [
  '...........................',
  '.....p..rrrrrrrrrrrrrrr....',
  '........r..s.....o....r....',
  '..rrrrrrrrrr..........r.c..',
  '..r...r.r..r..........r....',
  '..r.Trr.r..r.p.....s..rc...',
  '.sr.....r.crg.....E...r....',
  '..r..s..r..r......r...rg...',
  '..r.....rrrrrrrrrrrrrrr....',
  '..r........r...............',
  '..rrrrrrrrrr.........rrr...',
  '...o...c.............r.r...',
  '...........rrrrrrrrrrrrr...',
  '...>ddds...r.r...r.r.....s.',
  '...........rrr...J.K..p....',
  '...........W...............',
  '...v..s..s.................',
  '...fffffffffffffff......v..',
  '...f.............fdddd..d..',
  '..Hf.............f...d..ds.',
  '...f...s.........f..cdddd..',
  '...fffffffffffffff.........',
  '....^.......s....^..p......',
];

export function modelRailway(): World {
  const w = createWorld({ content: checkContent(plannedContent), width: 40, height: 40, seed: 5, generateNodes: false, players: [{ x: 19, y: 18 }], altars: [] });
  w.players[0]!.money = 1e9;
  claim(w, 0, 19, 19, 16.5, 14.5);
  layOut(w, 0, 6, 8, railway, { H: ['home_twins', 1], T: ['rail_tub', 1], E: ['rail_engine', 2], J: ['rail_springer', 0], K: ['rail_springer', 0], W: ['workshop_small', 3, 'kindling'] });
  scatter(w, 3, 40);
  return w;
}
