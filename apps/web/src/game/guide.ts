import { altarMelted, NONE, projectDay, tileIndex, type Dir, type Entity, type World } from '@groundhog/sim';

type Tile = readonly [x: number, y: number];

/**
 * The map that the guide plays on, and what it suggests building there: a road past twigs and dew, a hole, a workshop
 * that turns those into twine, and maypoles up to the altar. test/guide.test.ts follows it all the way.
 */
export const GUIDE = {
  seed: 70,
  road: loop(22, 22, 28, 28),
  hole: [21, 24] as Tile,
  workshop: [26, 23] as Tile,
  maypoles: [[24, 17], [24, 10]] as readonly Tile[],
};

/** The tiles around a rectangle, in the order somebody would draw them. */
function loop(x0: number, y0: number, x1: number, y1: number): Tile[] {
  const tiles: Tile[] = [];
  for (let x = x0; x < x1; x++) tiles.push([x, y0]);
  for (let y = y0; y < y1; y++) tiles.push([x1, y]);
  for (let x = x1; x > x0; x--) tiles.push([x, y1]);
  for (let y = y1; y > y0; y--) tiles.push([x0, y]);
  return tiles;
}

export interface GuideStep {
  title: string;
  /** What to do and why, a paragraph each. */
  text: (w: World) => string[];
  /** Whether the world has it, however it was built. */
  done: (w: World) => boolean;
  /** Where to build it on the guide's own map. */
  where: readonly Tile[];
  /** Which way it faces there. */
  facing?: Dir;
}

const PLAYER = 0;
const built = (w: World, kind: Entity['kind']) => w.entities.filter((e): e is Entity => e?.kind === kind);
const around: readonly Tile[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/** The road tiles that a groundhog can go round and round on: what is left once every dead end is taken away. */
function loops(w: World): Set<number> {
  const road = new Set<number>();
  w.path.forEach((p, i) => p && !w.content.rails[p] && road.add(i));
  const beside = (i: number) => around.map(([dx, dy]) => tileIndex(w, (i % w.width) + dx, Math.floor(i / w.width) + dy));
  for (let ends; (ends = [...road].filter((i) => beside(i).filter((j) => road.has(j)).length < 2)).length; ) for (const i of ends) road.delete(i);
  return road;
}

/** Whether something stands right beside one of the tiles. */
function touches(w: World, e: Entity, tiles: ReadonlySet<number>, sides: readonly Tile[] = around) {
  for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) if (sides.some(([dx, dy]) => tiles.has(tileIndex(w, x + dx, y + dy)))) return true;
  return false;
}

/** Whether a day sells anything that was made. */
const sellsMade = (w: World) => Object.keys(projectDay(w).sales[PLAYER]!).some((g) => w.content.goodKind[Number(g)] === 'crafted');

const tried = new WeakMap<World, { version: number; best: string | null }>();

/**
 * The recipe that would earn the most in the workshop that has none yet, of those that take only what grows wild, or
 * null if none of them would sell anything. It depends on the road, so it tries a day with each.
 */
export function bestRecipe(w: World): string | null {
  const known = tried.get(w);
  if (known?.version === w.layoutVersion) return known.best;
  const shop = built(w, 'workshop').find((e) => !e.recipe);
  const wild = (good: string) => w.content.goodKind[w.content.goodIndex.get(good)!] === 'common';
  let best: string | null = null;
  let most = 0;
  for (const recipe of shop ? w.content.src.recipes : []) {
    if (!recipe.inputs.every(wild)) continue;
    const day = projectDay({ ...w, entities: w.entities.map((e) => (e && e === shop ? { ...e, recipe: recipe.id } : e)) });
    if (!day.sales[PLAYER]![w.content.goodIndex.get(recipe.output)!] || day.income[PLAYER]! <= most) continue;
    most = day.income[PLAYER]!;
    best = recipe.id;
  }
  tried.set(w, { version: w.layoutVersion, best });
  return best;
}
const nameOf = (w: World, good: string) => w.content.src.goods.find((g) => g.id === good)!.name;

export const guideSteps: readonly GuideStep[] = [
  {
    title: 'Lay a loop of road',
    text: () => [
      'Choose Paths (or press 2), then drag along the marked tiles, all the way round.',
      'Groundhogs never turn back, so a road has to lead them round again. This one goes past your burrow, where they sell what they carry.',
    ],
    done: (w) => {
      const tiles = loops(w);
      return tiles.size > 0 && built(w, 'burrow').some((e) => touches(w, e, tiles));
    },
    where: GUIDE.road,
  },
  {
    title: 'Dig a groundhog hole',
    text: () => ['Choose Holes (or press 4), then click the marked tile beside the road.', 'A groundhog comes out each morning and follows the road: straight on if it can, or else right, or else left.'],
    done: (w) => {
      const tiles = loops(w);
      const ways = (rot: Dir) => around.filter((_, d) => d !== ((rot + 2) & 3));
      return built(w, 'home').some((e) => touches(w, e, tiles, ways(e.rot)));
    },
    where: [GUIDE.hole],
    facing: 1,
  },
  {
    title: 'Sell something',
    text: () => [
      'Watch it go. It picks up what grows beside the road, one thing at a time, and drops it at your burrow. No need to click anything.',
      'Your money is at the top, with what a whole day earns. 4× makes the day go faster.',
    ],
    done: (w) => projectDay(w).income[PLAYER]! > 0 && w.players[PLAYER]!.paidToday + w.players[PLAYER]!.lastDayIncome > 0,
    where: [],
  },
  {
    title: 'Make something better',
    text: (w) => {
      const shops = built(w, 'workshop');
      if (!shops.length) return ['Choose Workshops (or press 6), then put a small workshop on the marked tiles.', 'It turns the goods that groundhogs bring into one worth more. They drop them in the blue bowls and collect from the yellow dish, so both have to be beside the road.'];
      const best = shops.some((e) => e.recipe) ? null : bestRecipe(w);
      if (!shops.some((e) => e.recipe))
        return [
          best
            ? `Choose Inspect (or press 1), click the workshop and pick ${nameOf(w, w.content.recipes.get(best)!.output)}: your groundhog passes everything it takes.`
            : 'Choose Inspect (or press 1), click the workshop and pick a recipe. Your road has to pass everything it takes, and the workshop.',
          'The Burrowpedia shows what goes into each good, and what it is worth.',
        ];
      return ['It is set. Once your groundhog brings all it needs, and passes again to collect, the product goes to your burrow.', 'If nothing comes, check that the road passes everything the recipe takes.'];
    },
    done: sellsMade,
    where: [0, 1, 2, 3].map((i): Tile => [GUIDE.workshop[0] + (i & 1), GUIDE.workshop[1] + (i >> 1)]),
    facing: 2,
  },
  {
    title: 'Melt more ground',
    text: () => ['Choose Maypoles (or press 8), then put one on the marked tile at the edge of your land.', 'It melts the snow around it. That ground is yours, with everything on it.'],
    done: (w) => built(w, 'tower').length > 0,
    where: GUIDE.maypoles.slice(0, 1),
  },
  {
    title: 'Reach the altar',
    text: () => ['There is a frozen altar to the north. Put another maypole on the next marked tile, and its ground reaches the altar.'],
    done: (w) => built(w, 'altar').some((e) => altarMelted(w, e)),
    where: GUIDE.maypoles.slice(1),
  },
  {
    title: 'Finish it',
    text: (w) => {
      const wants = built(w, 'altar').flatMap((e) => w.content.buildings.get(e.def)!.wants.map((want) => `${want.count} ${nameOf(w, want.good)}`));
      return [
        `The altar wants ${list(wants)}, all in one day. That is the goal of the game: finish every altar on the same day, and the world is complete.`,
        'It takes many workshops, and in bigger worlds other players too: everybody digs up a gem that nobody else has. Try things out here, where nothing can go wrong, or start a world with friends.',
      ];
    },
    done: () => true,
    where: [],
  },
];

const list = (things: string[]) => (things.length > 1 ? `${things.slice(0, -1).join(', ')} and ${things.at(-1)}` : (things[0] ?? ''));

/** The marked tiles that still have nothing on them. */
export const stillFree = (w: World, tiles: readonly Tile[]) => tiles.filter(([x, y]) => w.path[tileIndex(w, x, y)] === 0 && w.occ[tileIndex(w, x, y)] === NONE);

const KEY = 'groundhog.guide';
/** Whether this browser's player has been through the guide, or closed it. */
export const guideSeen = () => localStorage.getItem(KEY) !== null;
export const rememberGuide = () => localStorage.setItem(KEY, 'seen');
