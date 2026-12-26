import { ANY_GEM, chainsOf, type CheckedContent } from '@groundhog/content';
import { rng } from './rng.ts';
import { addEntity, areaFree, burrowRadius, claim, compile, NONE, placeNode, tileIndex, torusDelta, wrapX, wrapY, type World } from './world.ts';

export interface CreateWorldOptions {
  content: CheckedContent;
  width: number;
  height: number;
  seed: number;
  /** Burrow centres, one per player. */
  players: Array<{ x: number; y: number }>;
  /** Altars to place (centres), frozen until a player's maypoles reach them. */
  altars?: Array<{ def: string; x: number; y: number }>;
  /** Grow resources (default true). Tests turn this off and place them by hand. */
  generateNodes?: boolean;
}

export function createWorld(opts: CreateWorldOptions): World {
  const content = compile(opts.content);
  const size = opts.width * opts.height;
  const w: World = {
    content,
    width: opts.width,
    height: opts.height,
    tick: 0,
    nextEntityId: 0,
    nextWalkerId: 0,
    owner: new Int16Array(size).fill(NONE),
    path: new Uint8Array(size),
    occ: new Int32Array(size).fill(NONE),
    entities: [],
    players: [],
    walkers: [],
    events: [],
    trails: new Map(),
    layoutVersion: 0,
    ledger: null,
    sales: null,
    altarSales: null,
    finished: null,
    saleBonus: null,
    saleBoost: 0,
    offerings: null,
    completedAt: null,
  };
  if (opts.players.length > 31) throw new Error('at most 31 players');
  const r = rng(opts.seed);
  const burrow = [...content.buildings.values()].find((b) => b.kind === 'burrow');
  if (!burrow) throw new Error('content has no burrow building');
  const towerRadius = burrowRadius(w);

  // Deal gems to players in a seeded order.
  const gems = shuffled(content.gems, r);

  opts.players.forEach((p, id) => {
    w.players.push({
      id,
      money: content.src.rules.startingMoney,
      owned: {},
      gem: gems.length ? gems[id % gems.length]! : NONE,
      paidToday: 0,
      lastDayIncome: 0,
    });
    const bx = p.x - Math.floor(burrow.w / 2);
    const by = p.y - Math.floor(burrow.h / 2);
    if (!areaFree(w, bx, by, burrow.w, burrow.h)) throw new Error(`player ${id} burrow does not fit at ${p.x},${p.y}`);
    addEntity(w, { def: burrow.id, x: bx, y: by, rot: 0, owner: id });
    claim(w, id, p.x, p.y, towerRadius);
  });

  for (const a of opts.altars ?? []) {
    const def = content.buildings.get(a.def);
    if (def?.kind !== 'altar') throw new Error(`"${a.def}" is not an altar`);
    const ax = a.x - Math.floor(def.w / 2);
    const ay = a.y - Math.floor(def.h / 2);
    if (!areaFree(w, ax, ay, def.w, def.h)) throw new Error(`altar does not fit at ${a.x},${a.y}`);
    addEntity(w, { def: def.id, x: ax, y: ay, rot: 0, owner: NONE });
  }
  if (opts.generateNodes ?? true) growResources(w, r);
  return w;
}

/** Tiles between a building that comes with the world and the nearest resource, for roads and workshops. */
const GAPS: Partial<Record<string, number>> = { altar: 3, burrow: 2 };
/** How much more of each raw good a new map grows in a day than all its altars together want, at the least. */
export const SPARE_PCT = 5;
/** Of each kind of resource, how many every player starts with inside their own land. */
const AT_HOME = 2;
/** Besides those, how many tiles in a hundred have a resource, of any kind. */
const COVER_PCT = 3;
/** About how far across a region is, and how far its middle strays from an even grid. */
const REGION = 13;
const STRAY = 3;
/** One region in so many is open ground. In each of the others one kind of resource is common. */
const OPEN_EVERY = 4;
/** One resource in so many grows outside the regions of its kind, though not on open ground. */
const LOOSE_EVERY = 4;
/** How far from the middle of its region a resource can grow. Nearer is likelier. */
const PATCH = 5;

type Spot = { x: number; y: number };
type Random = ReturnType<typeof rng>;

/**
 * Grow a new map's resources: a few of each kind around every burrow, and the rest mostly in regions where one
 * kind is common, with regions of open ground between them. Every kind has as many as the others, or more if the
 * altars want more (docs/RULES.md §4).
 */
function growResources(w: World, r: Random) {
  const barred = new Uint8Array(w.width * w.height);
  const wanted: Record<string, number> = {};
  const chains = chainsOf(w.content.src);
  for (const e of w.entities) {
    const gap = GAPS[e!.kind] ?? 0;
    for (let y = e!.y - gap; y < e!.y + e!.h + gap; y++) for (let x = e!.x - gap; x < e!.x + e!.w + gap; x++) barred[tileIndex(w, x, y)] = 1;
    for (const { good, count } of w.content.buildings.get(e!.def)!.wants)
      for (const [id, n] of Object.entries(chains.get(good)!.raw)) {
        // Veins give whatever gem their land's owner has.
        const raw = w.content.goodKind[w.content.goodIndex.get(id)!] === 'gem' ? ANY_GEM : id;
        wanted[raw] = (wanted[raw] ?? 0) + n * count;
      }
  }
  const free = ({ x, y }: Spot) => !barred[tileIndex(w, x, y)] && w.occ[tileIndex(w, x, y)] === NONE;
  /** The first good spot of a few picked at random. */
  const find = (pick: () => Spot, good = free) => {
    for (let tries = 0; tries < 50; tries++) {
      const at = pick();
      if (good(at)) return at;
    }
    return null;
  };
  const around = (at: Spot, d: number) => ({ x: at.x + r.int(2 * d + 1) - d, y: at.y + r.int(2 * d + 1) - d });
  const anywhere = () => ({ x: r.int(w.width), y: r.int(w.height) });

  const kinds = shuffled([...w.content.nodes.values()], r);
  const grown = new Map(kinds.map((k) => [k.id, 0]));
  const grow = (kind: string, at: Spot) => {
    placeNode(w, kind, at.x, at.y);
    grown.set(kind, grown.get(kind)! + 1);
  };

  // At home the ones of a kind keep together, which leaves more room to build.
  const reach = burrowRadius(w);
  for (const e of w.entities.filter((b) => b?.kind === 'burrow')) {
    const home = { x: e!.x + (e!.w >> 1), y: e!.y + (e!.h >> 1) };
    const mine = (at: Spot) => free(at) && w.owner[tileIndex(w, at.x, at.y)] === e!.owner;
    for (const { id } of kinds) {
      let last: Spot | null = null;
      for (let i = 0; i < AT_HOME; i++) {
        const beside: Spot | null = last;
        const at: Spot | null = (beside && find(() => around(beside, 2), mine)) ?? find(() => around(home, reach), mine);
        if (at) grow(id, (last = at));
      }
    }
  }

  const regions = regionsOf(w, kinds.map((k) => k.id), r);
  const isOpen = (at: Spot) => closest(w, regions, at).kind === null;
  const each = AT_HOME * w.players.length + Math.round((w.width * w.height * COVER_PCT) / 100 / kinds.length);
  for (const { id, good, yield: yields } of kinds) {
    const patches = regions.filter((region) => region.kind === id);
    const total = Math.max(each, Math.ceil(((wanted[good] ?? 0) * (100 + SPARE_PCT)) / 100 / yields));
    for (let i = 0, next = 0; grown.get(id)! < total; i++) {
      const patch = i % LOOSE_EVERY ? patches[next++ % patches.length] : undefined;
      const near = () => r.int(PATCH + 1) - r.int(PATCH + 1);
      const at =
        (patch && find(() => ({ x: patch.x + near(), y: patch.y + near() }))) ??
        find(anywhere, (s) => free(s) && !isOpen(s)) ??
        // The map is all but full: take any tile that is left.
        pickOne(Array.from({ length: w.width * w.height }, (_, t) => ({ x: t % w.width, y: Math.floor(t / w.width) })).filter(free), r);
      if (!at) throw new Error(`the map is too small to grow what its altars want: no room for another ${id}`);
      grow(id, at);
    }
  }
}

/** The middles of a map's regions, each with the resource that is common there, or null for open ground. */
function regionsOf(w: World, kinds: readonly string[], r: Random) {
  const columns = Math.max(1, Math.round(w.width / REGION));
  const rows = Math.max(1, Math.round(w.height / REGION));
  const stray = () => r.int(2 * STRAY + 1) - STRAY;
  const middles: Spot[] = [];
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++)
      middles.push({
        x: wrapX(w, Math.floor(((2 * column + 1) * w.width) / (2 * columns)) + stray()),
        y: wrapY(w, Math.floor(((2 * row + 1) * w.height) / (2 * rows)) + stray()),
      });
  // Deal the kinds out in turn, each to the burrow with the fewest regions like it around, and there to the one
  // furthest from others like it. So everybody has about as much open ground and as many riches nearby.
  const burrows = w.entities.filter((e) => e?.kind === 'burrow') as Spot[];
  const left = shuffled(middles, r).map((at) => ({ ...at, burrow: burrows.length ? closest(w, burrows, at) : null }));
  const regions: Array<(typeof left)[number] & { kind: string | null }> = [];
  for (let i = 0, dealt = 0; left.length; i++) {
    const kind = i % OPEN_EVERY ? kinds[dealt++ % kinds.length]! : null;
    const alike = regions.filter((region) => region.kind === kind);
    const crowding = left.map((at) => alike.filter((region) => region.burrow === at.burrow).length);
    const fewest = left.filter((_, k) => crowding[k] === Math.min(...crowding));
    const distances = fewest.map((at) => Math.min(...alike.map((region) => apart(w, region, at))));
    const at = fewest[distances.indexOf(Math.max(...distances))]!;
    left.splice(left.indexOf(at), 1);
    regions.push({ ...at, kind });
  }
  return regions;
}

/** The square of the distance between two spots, the shorter way round the map. */
const apart = (w: World, a: Spot, b: Spot) => torusDelta(w.width, a.x, b.x) ** 2 + torusDelta(w.height, a.y, b.y) ** 2;

const closest = <T extends Spot>(w: World, spots: readonly T[], to: Spot): T => spots.reduce((best, at) => (apart(w, at, to) < apart(w, best, to) ? at : best));

const pickOne = <T>(from: readonly T[], r: Random): T | undefined => from[r.int(from.length || 1)];

function shuffled<T>(items: readonly T[], r: Random): T[] {
  const all = [...items];
  for (let i = all.length - 1; i > 0; i--) {
    const j = r.int(i + 1);
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}
