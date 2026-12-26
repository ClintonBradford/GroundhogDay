import { beforeAll, describe, expect, it } from 'vitest';
import {
  areaFree,
  builtAt,
  builtBy,
  createWorld,
  cycleLength,
  fastForward,
  footprint,
  hashString,
  NONE,
  packSnapshot,
  placeNode,
  projectDay,
  rebuildCommands,
  rng,
  SIM_RULES,
  stateHash,
  step,
  tileIndex,
  toSnapshot,
  unpackSnapshot,
  type Built,
  type Command,
  type Dir,
  type World,
} from '../src/index.ts';
import { goldenContent } from './golden-content.ts';
import { ring } from './helpers.ts';

/**
 * What each scenario came to under each version of the rules. If this test fails, the simulation now gives
 * different results. Worlds in progress would change, and players whose page is older than the server would
 * drift apart from everyone else. So either:
 *  - it wasn't meant to (a refactor or an optimisation): fix the change; or
 *  - it was: raise SIM_RULES (src/version.ts) and add a line here. Never edit a line that has been released.
 */
const RECORDED: Record<number, number[]> = {
  1: [
    285237763620596, 8096696922676574, 1629306243362313, 787254550498670,
    1939598696540329, 2537371581288558, 626831449691215, 1631922900248898,
    3640389753855105, 6924364845222205,
  ],
  2: [
    285237763620596, 7086204314056945, 1629306243362313, 787254550498670,
    1939598696540329, 337019233271302, 5067190587864115, 5546858649071825,
    3638594522658289, 3330565425417874, 2620624574660899, 2284594125644849,
    4893634953745923, 3257112815665244, 5395976086371843,
  ],
};

const DAYS = 5;

type Spot = [x: number, y: number];
type Loop = [x0: number, y0: number, x1: number, y1: number];

/** What a player builds first. Workshops go in the corners of a road, where both input and output touch it. */
interface Opening {
  maypole?: Spot;
  loops: Loop[];
  /** Each faces a road. Facing it from outside sends groundhogs round anticlockwise, from inside clockwise. */
  homes: Array<{ at: Spot; rot: Dir; def?: string }>;
  workshops: Array<{ at: Spot; rot: Dir; recipe: string }>;
  /** Roads for trains, and cranes between them and the others. */
  rails?: Loop[];
  cranes?: Array<{ at: Spot; rot: Dir; def: string }>;
}

interface Layout {
  burrows: Array<{ x: number; y: number }>;
  altars: Array<{ def: string; x: number; y: number }>;
  nodes: Record<string, Spot[]>;
  openings: Opening[];
  /** The second player builds this on the fourth day. */
  later?: { loop: Loop; home: Spot };
}

/** Each to their own: roads round a burrow and round an altar. Once both altars are served, the world is complete. */
const APART: Layout = {
  burrows: [
    { x: 9, y: 9 },
    { x: 25, y: 16 },
  ],
  altars: [
    { def: 'near_altar', x: 17, y: 9 },
    { def: 'far_altar', x: 17, y: 20 },
  ],
  nodes: { vein: [[6, 11]], shrub: [[6, 12], [17, 12], [20, 9], [30, 17]], rock: [[22, 18], [16, 22]], puddle: [[22, 20], [17, 17]] },
  openings: [
    {
      maypole: [14, 8],
      loops: [[7, 7, 13, 12], [15, 7, 19, 11]],
      homes: [
        { at: [6, 8], rot: 1 },
        { at: [6, 9], rot: 1 },
        { at: [14, 9], rot: 1 },
      ],
      workshops: [{ at: [11, 10], rot: 0, recipe: 'charm' }],
    },
    {
      maypole: [19, 19],
      loops: [[23, 14, 29, 20]],
      homes: [
        { at: [22, 15], rot: 1 },
        { at: [22, 16], rot: 1 },
      ],
      // The first makes mortar for the second's bricks.
      workshops: [
        { at: [27, 18], rot: 0, recipe: 'mortar' },
        { at: [27, 15], rot: 3, recipe: 'brick' },
      ],
    },
  ],
  later: { loop: [15, 18, 18, 21], home: [14, 20] },
};

/** Neighbours sharing busy roads that cross, each selling what the other harvests, with a workshop that needs both their gems. */
const TOGETHER: Layout = {
  burrows: [
    { x: 10, y: 14 },
    { x: 21, y: 14 },
  ],
  altars: [
    { def: 'near_altar', x: 15, y: 5 },
    { def: 'far_altar', x: 15, y: 23 },
  ],
  // The rock at (28, 13) is beside the road but just beyond the melted ground, so it is frozen.
  nodes: { vein: [[6, 15], [12, 17], [16, 18], [19, 17]], shrub: [[9, 17], [18, 13]], rock: [[22, 11], [28, 13]], puddle: [[26, 15]] },
  openings: [
    {
      loops: [[7, 12, 27, 16], [13, 11, 17, 17]],
      homes: [
        { at: [6, 13], rot: 1, def: 'den' },
        { at: [6, 14], rot: 1, def: 'den' },
        { at: [12, 13], rot: 0, def: 'den' },
        { at: [12, 14], rot: 1, def: 'den' },
        { at: [14, 13], rot: 3, def: 'den' },
      ],
      workshops: [{ at: [15, 14], rot: 0, recipe: 'crown' }],
    },
    {
      loops: [[7, 12, 27, 16], [13, 11, 17, 17]],
      homes: [
        { at: [28, 14], rot: 3, def: 'den' },
        { at: [18, 15], rot: 2, def: 'den' },
      ],
      workshops: [],
    },
  ],
};

/**
 * Goods go by road, crane and rail. The first player's jump trains share one line in both directions, past a workshop
 * and the burrow; their slow and fast trains share another. The second player gets goods over the border by crane.
 */
const RAILWAY: Layout = {
  burrows: [
    { x: 10, y: 12 },
    { x: 22, y: 12 },
  ],
  altars: [
    { def: 'near_altar', x: 17, y: 4 },
    { def: 'far_altar', x: 17, y: 22 },
  ],
  nodes: { vein: [[4, 10], [26, 7]], shrub: [[4, 11], [21, 6]], rock: [[6, 7], [9, 17]], puddle: [[4, 13]] },
  openings: [
    {
      loops: [[5, 8, 7, 15]],
      rails: [[9, 8, 15, 10], [9, 14, 14, 16]],
      homes: [
        { at: [6, 9], rot: 3, def: 'den' },
        { at: [6, 13], rot: 1, def: 'den' },
        { at: [11, 9], rot: 0, def: 'jumper' },
        { at: [13, 9], rot: 2, def: 'jumper' },
        { at: [10, 15], rot: 2, def: 'train' },
        { at: [12, 15], rot: 0, def: 'express' },
      ],
      workshops: [{ at: [12, 6], rot: 0, recipe: 'mortar' }],
      cranes: [
        { at: [8, 9], rot: 1, def: 'crane' },
        { at: [8, 15], rot: 1, def: 'crane' },
        { at: [16, 9], rot: 1, def: 'crane' },
      ],
    },
    {
      loops: [[22, 6, 25, 8]],
      rails: [[17, 8, 21, 10]],
      homes: [
        { at: [23, 7], rot: 0, def: 'den' },
        { at: [24, 7], rot: 2, def: 'den' },
        { at: [18, 9], rot: 2, def: 'express' },
      ],
      workshops: [{ at: [26, 8], rot: 0, recipe: 'charm' }],
      cranes: [{ at: [22, 9], rot: 3, def: 'elbow' }],
    },
  ],
};

/** Commands that make no sense. The server turns these away, but the simulation must not trust it to. */
const NONSENSE: Command[] = [
  { type: 'clear', player: 9 },
  { type: 'build', player: 0, building: 'castle', x: 1, y: 1, rot: 0 },
  { type: 'build', player: 0, building: 'burrow', x: 1, y: 1, rot: 0 },
  { type: 'build', player: 0, building: 'home', x: 36, y: 1, rot: 0 },
  { type: 'path', player: 0, x: 8, y: 6, path: 'gold' },
  { type: 'path', player: 0, x: 0.5, y: 1, path: 'stone' },
];

/** Whether a tile is on or beside anything the layout builds, so random resources stay out of its way. */
const inLayout = (l: Layout, x: number, y: number) =>
  l.openings.some((o) => x === o.maypole?.[0] && y === o.maypole[1]) ||
  [...l.openings.flatMap((o) => [...o.loops, ...(o.rails ?? [])]), ...(l.later ? [l.later.loop] : [])].some(([x0, y0, x1, y1]) => x >= x0 - 1 && x <= x1 + 1 && y >= y0 - 1 && y <= y1 + 1);

/** Two players who make their openings, then change things at random: more to build, and second thoughts. */
class Scenario {
  readonly w: World;
  /** What the scenario covered, to check that it is worth recording. */
  readonly accepted = new Set<string>();
  readonly refused = new Set<string>();
  readonly sold = new Set<string>();
  readonly offered = new Set<string>();
  /** Trains that ran, empty or laden, and cranes that had something to hand on. */
  readonly ran = new Set<string>();
  altarsFilled = 0;
  /** Ticks at which the state didn't survive being packed and unpacked. */
  readonly lost: number[] = [];

  private r: ReturnType<typeof rng>;
  private undo: Built[] = [];
  private queue: Command[] = [];

  constructor(
    seed: number,
    readonly layout: Layout,
  ) {
    this.r = rng(seed);
    this.w = createWorld({
      content: goldenContent,
      width: 36,
      height: 28,
      seed,
      players: layout.burrows,
      altars: layout.altars,
      generateNodes: false,
    });
    const { w, r } = this;
    for (const [node, at] of Object.entries(layout.nodes)) for (const [x, y] of at) placeNode(w, node, x, y);
    for (let i = 0; i < 200; i++) {
      const [x, y] = [r.int(w.width), r.int(w.height)];
      if (areaFree(w, x, y, 1, 1) && !inLayout(layout, x, y)) placeNode(w, ['shrub', 'rock', 'puddle', 'vein'][r.int(4)]!, x, y);
    }
  }

  /** Play it through. Returns a hash of the state at many moments along the way. */
  run() {
    const { w } = this;
    const cycle = cycleLength(w);
    const marks: number[] = [];
    this.queue.push(...NONSENSE, ...this.opening(0), ...this.opening(1));
    while (w.tick < DAYS * cycle) {
      const { later } = this.layout;
      if (later && w.tick === 3 * cycle)
        this.queue.push(...this.loop(1, 'stone', ...later.loop), { type: 'build', player: 1, building: 'home', x: later.home[0], y: later.home[1], rot: 1 });
      // Busy at first, then a day of a few changes, a quiet day, a few more changes and another quiet day.
      const every = [4, 9, 0, 13, 0][Math.floor(w.tick / cycle)]!;
      if (every && w.tick % every === 0 && this.queue.length === 0) this.queue.push(...this.next());
      const cmds = this.queue.splice(0, 8);
      const from = w.events.length;
      step(w, cmds);
      if (w.tick % 5 === 0) marks.push(stateHash(w));
      for (const [id, trail] of w.trails!) {
        const { def } = w.entities[w.walkers.find((k) => k.id === id)!.home]!;
        this.ran.add(def);
        if (trail.some((stop) => stop.carry !== NONE)) this.ran.add(`laden ${def}`);
      }
      for (const e of w.entities) if (e?.kind === 'crane' && e.output !== NONE) this.ran.add(e.def);
      if (w.tick % 28 === 0) {
        const s = toSnapshot(w);
        if (JSON.stringify(unpackSnapshot(goldenContent, packSnapshot(goldenContent, s))) !== JSON.stringify(s)) this.lost.push(w.tick);
      }
      this.note(cmds, w.events.slice(from));
    }
    fastForward(w, 40 * cycle + 31);
    marks.push(stateHash(w));
    return hashString(marks.join());
  }

  private note(cmds: Command[], events: World['events']) {
    const { w } = this;
    const rejected = events.filter((e) => e.kind === 'rejected');
    for (const e of rejected) this.refused.add(e.reason);
    for (const c of cmds) if (!rejected.some((e) => e.command === c.type)) this.accepted.add(c.type);
    this.altarsFilled += events.filter((e) => e.kind === 'altar_filled').length;
    if (w.tick % 28 !== 0) return;
    const day = projectDay(w);
    for (const sales of day.sales) for (const g in sales) this.sold.add(w.content.goodIds[Number(g)]!);
    for (const sales of day.altarSales) for (const g in sales) this.offered.add(w.content.goodIds[Number(g)]!);
  }

  private opening(player: number): Command[] {
    const { openings } = this.layout;
    const o = openings[player]!;
    // Entity ids are given out in order: the first player's buildings, then the second's.
    let id = this.w.nextEntityId;
    for (const before of openings.slice(0, player)) id += (before.maypole ? 1 : 0) + before.homes.length + before.workshops.length + (before.cranes?.length ?? 0);
    id += (o.maypole ? 1 : 0) + o.homes.length;
    return [
      ...(o.maypole ? [{ type: 'build', player, building: 'maypole', x: o.maypole[0], y: o.maypole[1], rot: 0 } as const] : []),
      ...o.loops.flatMap((l) => this.loop(player, 'stone', ...l)),
      ...(o.rails ?? []).flatMap((l) => this.loop(player, 'rail', ...l)),
      ...o.homes.map(({ at: [x, y], rot, def = 'home' }): Command => ({ type: 'build', player, building: def, x, y, rot })),
      ...o.workshops.map(({ at: [x, y], rot }): Command => ({ type: 'build', player, building: 'small', x, y, rot })),
      ...(o.cranes ?? []).map(({ at: [x, y], rot, def }): Command => ({ type: 'build', player, building: def, x, y, rot })),
      ...o.workshops.map(({ recipe }, i): Command => ({ type: 'setRecipe', player, id: id + i, recipe })),
    ];
  }

  private next(): Command[] {
    const { w, r } = this;
    const player = r.int(2);
    const roll = r.int(100);
    const mine = w.entities.filter((e) => e && e.owner === player && e.kind !== 'burrow').map((e) => e!);
    const any = mine[r.int(Math.max(1, mine.length))];
    const spot = { x: r.int(w.width), y: r.int(w.height) };

    if (roll < 5) {
      // Often across ground that isn't theirs, or over the map's edge.
      const c = r.int(2) ? this.layout.burrows[player]! : spot;
      const [a, b] = [2 + r.int(3), 2 + r.int(3)];
      return this.loop(player, r.int(3) ? 'stone' : this.layout === RAILWAY && r.int(2) ? 'rail' : 'dirt', c.x - a, c.y - b, c.x + a, c.y + b);
    }
    if (roll < 48) return this.build(player);
    if (roll < 54) return [{ type: 'build', player, building: 'maypole', ...this.site(player, 'maypole') }];
    if (roll < 62) {
      const workshops = mine.filter((e) => e.kind === 'workshop');
      const e = r.int(6) ? (workshops[r.int(Math.max(1, workshops.length))] ?? any) : any;
      const recipe = r.int(4) ? ['mortar', 'charm', 'brick', 'crown', 'cake', 'soup', null][r.int(7)]! : (e?.recipe ?? null);
      return [{ type: 'setRecipe', player, id: e?.id ?? 0, recipe }];
    }
    if (roll < 74) return any ? [{ type: 'move', player, id: any.id, ...this.site(player, any.def) }] : [];
    if (roll < 82) {
      // Mostly something of theirs that can go. Otherwise their burrow, or anything at all.
      const burrow = w.entities.find((e) => e?.kind === 'burrow' && e.owner === player);
      const id = [burrow?.id, r.int(w.nextEntityId)][r.int(12)] ?? any?.id;
      const e = id === undefined ? undefined : w.entities[id];
      const built = e && builtAt(w, player, e.x, e.y);
      if (built) this.undo.push(built);
      return [{ type: 'demolish', player, id: id ?? 0 }];
    }
    if (roll < 88) return [{ type: 'path', player, ...spot, path: null }];
    if (roll < 99) return rebuildCommands(player, this.undo.splice(0)).concat({ type: 'path', player, ...spot, path: 'dirt' });
    // Start over, usually thinking better of it.
    if (r.int(3)) this.undo = builtBy(w, player);
    return [{ type: 'clear', player }];
  }

  private loop(player: number, path: string, x0: number, y0: number, x1: number, y1: number): Command[] {
    const { width, height } = this.w;
    return ring(x0, y0, x1, y1).map(([x, y]) => ({ type: 'path', player, x: (x + width) % width, y: (y + height) % height, path }));
  }

  /** A hole or a workshop beside a road. */
  private build(player: number): Command[] {
    const { w, r } = this;
    const kinds = ['home', 'home', 'den', 'small', 'small', 'large'];
    if (this.layout === RAILWAY) kinds.push('train', 'jumper', 'express', 'crane', 'elbow');
    const building = kinds[r.int(kinds.length)]!;
    const build: Command = { type: 'build', player, building, ...this.site(player, building) };
    if (building !== 'small' && building !== 'large') return [build];
    return [build, { type: 'setRecipe', player, id: w.nextEntityId, recipe: ['mortar', 'charm', 'brick', 'crown'][r.int(4)]! }];
  }

  /** Free ground of the player's beside one of their roads, facing it. Now and then, anywhere at all. */
  private site(player: number, building: string): { x: number; y: number; rot: Dir } {
    const { w, r } = this;
    const def = w.content.buildings.get(building)!;
    const roads: number[] = [];
    // Trains go beside rails and groundhogs beside roads. The rest can go beside either.
    const suits = (p: number) => p !== 0 && (def.kind !== 'home' || w.content.rails[p] === !!def.train);
    w.path.forEach((p, i) => suits(p) && w.owner[i] === player && roads.push(i));
    for (let tries = roads.length && r.int(12) ? 40 : 0; tries > 0; tries--) {
      const i = roads[r.int(roads.length)]!;
      const side = r.int(4);
      const rot = (def.kind === 'home' ? (side + 2) & 3 : r.int(4)) as Dir;
      const { w: fw, h: fh } = footprint(def, rot);
      const x = (i % w.width) + [-r.int(fw), 1, -r.int(fw), -fw][side]!;
      const y = Math.floor(i / w.width) + [-fh, -r.int(fh), 1, -r.int(fh)][side]!;
      let free = areaFree(w, x, y, fw, fh);
      for (let k = 0; k < fw * fh; k++) free &&= w.owner[tileIndex(w, x + (k % fw), y + Math.floor(k / fw))] === player;
      if (free) return { x: (x + w.width) % w.width, y: (y + w.height) % w.height, rot };
    }
    return { x: r.int(w.width), y: r.int(w.height), rot: r.int(4) as Dir };
  }
}

describe('the simulation', () => {
  const scenarios = [APART, TOGETHER, RAILWAY].flatMap((layout) => Array.from({ length: 5 }, (_, i) => new Scenario(i + 1, layout)));
  let results: number[];
  beforeAll(() => {
    results = scenarios.map((s) => s.run());
  }, 60_000);

  it('gives the results recorded for this version of its rules', () => {
    expect(RECORDED, `no results are recorded for SIM_RULES ${SIM_RULES}`).toHaveProperty(String(SIM_RULES));
    expect(results).toEqual(RECORDED[SIM_RULES]);
  });

  it('can be packed and unpacked without loss at any time', () => {
    expect(scenarios.flatMap((s) => s.lost)).toEqual([]);
  });

  it('is put through all it can do by these scenarios', () => {
    const all = (pick: (s: Scenario) => Iterable<string>) => [...new Set(scenarios.flatMap((s) => [...pick(s)]))].sort();
    expect(all((s) => s.accepted)).toEqual(['build', 'clear', 'demolish', 'move', 'path', 'rebuild', 'setRecipe']);
    expect(all((s) => s.refused)).toEqual([
      'cannot_demolish',
      'cannot_move',
      'insufficient_funds',
      'no_change',
      'not_a_workshop',
      'not_for_sale',
      'not_found',
      'not_your_territory',
      'not_yours',
      'nothing_to_do',
      'occupied',
      'out_of_bounds',
      'recipe_too_large',
      'territory_in_use',
      'unknown_building',
      'unknown_path',
      'unknown_player',
      'unknown_recipe',
      'world_complete',
    ]);
    // Every good but the cake, which no workshop has room for.
    expect(all((s) => s.sold)).toEqual(['brick', 'charm', 'crown', 'dew', 'garnet', 'mortar', 'pebble', 'quartz', 'twig']);
    expect(all((s) => s.offered)).toEqual(['dew', 'pebble', 'twig']);
    const apart = scenarios.filter((s) => s.layout === APART);
    expect(apart.every((s) => s.altarsFilled > 0)).toBe(true);
    const completed = apart.filter((s) => s.w.completedAt !== null).length;
    expect(completed).toBeGreaterThan(0);
    expect(completed).toBeLessThan(apart.length);
    expect(all((s) => s.ran)).toEqual(['crane', 'elbow', 'express', 'jumper', 'laden express', 'laden jumper', 'laden train', 'train']);
  });
});
