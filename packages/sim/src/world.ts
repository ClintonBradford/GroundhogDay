import {
  ANY_GEM,
  type BuildingDef,
  type CheckedContent,
  type NodeDef,
  type PathDef,
  type Recipe,
  type TileRole,
} from '@groundhog/content';
import { rotateGrid, type Dir } from './geom.ts';
import { rng } from './rng.ts';

/** Content indexed for fast lookup by the simulation. Not part of world state. */
export interface Compiled {
  src: CheckedContent;
  goodIds: string[];
  goodIndex: Map<string, number>;
  goodKind: Array<'common' | 'gem' | 'crafted'>;
  /** Sale value by good index. */
  values: number[];
  /** Gem goods, in content order. */
  gems: number[];
  buildings: Map<string, BuildingDef>;
  /** Grid path values are index + 1; 0 means no path. */
  paths: PathDef[];
  pathIndex: Map<string, number>;
  /** Which grid path values are rails. */
  rails: boolean[];
  /** How the trains of a home run, by building id. Homes that aren't here have groundhogs. */
  trains: Map<string, Train>;
  /** The most tiles any train crosses in a hop. */
  topSpeed: number;
  nodes: Map<string, NodeDef>;
  recipes: Map<string, Recipe>;
}

export type Train = NonNullable<BuildingDef['train']>;

export function compile(src: CheckedContent): Compiled {
  const goodIds = src.goods.map((g) => g.id);
  const trains = new Map(src.buildings.flatMap((b) => (b.train ? [[b.id, b.train] as const] : [])));
  return {
    src,
    goodIds,
    goodIndex: new Map(goodIds.map((id, i) => [id, i])),
    goodKind: src.goods.map((g) => g.kind),
    values: goodIds.map((id) => src.values[id]!),
    gems: src.goods.flatMap((g, i) => (g.kind === 'gem' ? [i] : [])),
    buildings: new Map(src.buildings.map((b) => [b.id, b])),
    paths: src.paths,
    pathIndex: new Map(src.paths.map((p, i) => [p.id, i])),
    rails: [false, ...src.paths.map((p) => p.rail === true)],
    trains,
    topSpeed: Math.max(1, ...[...trains.values()].map((t) => t.speed)),
    nodes: new Map(src.nodes.map((n) => [n.id, n])),
    recipes: new Map(src.recipes.map((r) => [r.id, r])),
  };
}

export const NONE = -1;

export interface Player {
  id: number;
  money: number;
  /** How many of each building or path type the player has, for escalating costs. Path keys are "path:<id>". */
  owned: Record<string, number>;
  /** The good index of this player's gem. */
  gem: number;
  /** Income paid so far in the current day+night cycle, and the total for the previous one. */
  paidToday: number;
  lastDayIncome: number;
}

export type EntityKind = BuildingDef['kind'] | 'node';

/** A building or resource node occupying one or more tiles. */
export interface Entity {
  id: number;
  def: string;
  kind: EntityKind;
  x: number;
  y: number;
  /** Placed size, after rotation. */
  w: number;
  h: number;
  rot: Dir;
  /** Owning player, or NONE for nodes. */
  owner: number;
  /** Placed tile roles, row-major over w×h. */
  roles: TileRole[];
  /** Workshop recipe id, or null. */
  recipe: string | null;
  /**
   * Workshop input slot contents (good index or NONE), one per 'in' tile in row-major order. A crane has one, for
   * what it has just taken.
   */
  slots: number[];
  /** Contributors (a bitmask of player ids) of the good in each slot. */
  slotBy: number[];
  /** Workshop product waiting on the output tile, or the good a crane holds out, or NONE. */
  output: number;
  /** Contributors of the waiting product. */
  outputBy: number;
  /** Node goods left today. */
  stock: number;
  /**
   * Altar progress: goods delivered so far today for each of its wants. It follows the reconciled day
   * (ledger.ts) hop by hop, so it starts again from nothing each dawn (RULES §7).
   */
  delivered: number[];
}

export interface Walker {
  id: number;
  x: number;
  y: number;
  dir: Dir;
  /** Hops left before the walker may act again. */
  cd: number;
  /** Carried good index, or NONE. */
  carry: number;
  /**
   * Contributors of the carried good, as a bitmask of player ids: whose territory it was harvested in,
   * and whose workshops it and its ingredients passed through. Each contributor earns its full value
   * when it is sold (RULES §1).
   */
  carryBy: number;
  home: number;
}

/** A place a train passed in a hop: what it carried on from there, and how much of the hop had gone when it set off. */
export interface Stop {
  x: number;
  y: number;
  dir: Dir;
  carry: number;
  /** For all but the last: 0 for the start of the hop, up to 1 for its end. */
  leaves: number;
}

export type SimEvent =
  | { tick: number; kind: 'rejected'; player: number; command: string; reason: string }
  | { tick: number; kind: 'altar_filled'; altar: number }
  | { tick: number; kind: 'world_complete' };

export interface World {
  content: Compiled;
  width: number;
  height: number;
  tick: number;
  nextEntityId: number;
  nextWalkerId: number;
  /** Territory owner per tile (player id) or NONE: unclaimed tiles are frozen. */
  owner: Int16Array;
  /** Path per tile: 0 none, otherwise path index + 1. */
  path: Uint8Array;
  /** Entity id per tile, or NONE. Derived from entities. */
  occ: Int32Array;
  /** Entities indexed by id; removed ones are undefined. */
  entities: Array<Entity | undefined>;
  players: Player[];
  walkers: Walker[];
  /** Diagnostics for the UI; not part of the hashed state. */
  events: SimEvent[];
  /**
   * Every place each train passed in the last hop, by walker id, for drawing it on its way: it can cross several
   * tiles in a hop. Not part of the hashed state, and null where nobody is watching.
   */
  trails: Map<number, Stop[]> | null;
  /** Bumped by every applied command; keys the income projection cache. Not hashed. */
  layoutVersion: number;
  /** When set, sales are tallied here per player (used by the reconciled-day simulation in ledger.ts). */
  ledger: number[] | null;
  /** Alongside `ledger`: goods sold per player, as good index → count (what each player was credited for). */
  sales: Array<Record<number, number>> | null;
  /** Alongside `sales`: goods delivered to altars per player, paid with the altar bonus. */
  altarSales: Array<Record<number, number>> | null;
  /** Alongside `ledger`: the day phase of each altar delivery, per altar entity id and want. */
  offerings: Record<number, number[][]> | null;
  /** Alongside `ledger`: the day phase on which each altar got everything it wants, by altar entity id. */
  finished: Record<number, number> | null;
  /** Alongside `ledger`: per player, what altar rewards added to today's sales. */
  saleBonus: number[] | null;
  /** In the reconciled day: the sale bonus percentage that altars finished so far today give. */
  saleBoost: number;
  /** The tick on which the last altar was filled, finishing the world; null while it runs. */
  completedAt: number | null;
}

/** Bitmask bit for a player, for contributor sets. Worlds hold at most 31 players. */
export const bit = (player: number) => (player >= 0 ? 1 << player : 0);

export const cycleLength = (w: World) => w.content.src.rules.hopsPerDay + w.content.src.rules.nightHops;
export const dayOf = (w: World) => Math.floor(w.tick / cycleLength(w));
export const phaseOf = (w: World) => w.tick % cycleLength(w);
export const isDaytime = (w: World) => phaseOf(w) < w.content.src.rules.hopsPerDay;

/**
 * The world is a torus: it wraps in both x and y. Any integer coordinates name a tile; these normalise them.
 */
export const wrapX = (w: { width: number }, x: number) => ((x % w.width) + w.width) % w.width;
export const wrapY = (w: { height: number }, y: number) => ((y % w.height) + w.height) % w.height;
export const tileIndex = (w: World, x: number, y: number) => wrapY(w, y) * w.width + wrapX(w, x);

/** Shortest signed offset from a to b on a ring of length n, in [-n/2, n/2). */
export function torusDelta(n: number, a: number, b: number) {
  const d = (((b - a) % n) + n) % n;
  return d >= n / 2 ? d - n : d;
}

/** Placed footprint of a building definition at a rotation. */
export function footprint(def: { w: number; h: number; roles: TileRole[] }, rot: number) {
  return rotateGrid(def.roles, def.w, def.h, rot);
}

/** Row-major index within an entity's footprint of world tile (x, y), allowing for footprints that wrap. */
function localIndex(w: World, e: Entity, x: number, y: number) {
  return wrapY(w, y - e.y) * e.w + wrapX(w, x - e.x);
}

/** Role of an entity's tile at world (x, y). */
export function roleAt(w: World, e: Entity, x: number, y: number): TileRole {
  return e.roles[localIndex(w, e, x, y)]!;
}

/** Slot index of an 'in' tile at world (x, y). */
export function slotAt(w: World, e: Entity, x: number, y: number): number {
  const at = localIndex(w, e, x, y);
  let slot = 0;
  for (let i = 0; i < at; i++) if (e.roles[i] === 'in') slot++;
  return slot;
}

/** What a workshop's recipe takes, or null while it has none. */
export function workshopInputs(w: World, e: Entity): string[] | null {
  if (!e.recipe) return null;
  const recipe = w.content.recipes.get(e.recipe);
  if (!recipe) return null;
  return recipe.inputs;
}

/** Is an altar melted (its centre tile claimed by someone)? Frozen altars take nothing. */
export function altarMelted(w: World, e: Entity) {
  return w.owner[tileIndex(w, e.x + (e.w >> 1), e.y + (e.h >> 1))] !== NONE;
}

/** Which of an altar's wants would `good` count towards right now (-1 if none)? */
export function altarWant(w: World, e: Entity, good: number): number {
  if (!altarMelted(w, e)) return -1;
  const wants = w.content.buildings.get(e.def)!.wants;
  const id = w.content.goodIds[good];
  return wants.findIndex((want, i) => want.good === id && e.delivered[i]! < want.count);
}

export function altarFilled(w: World, e: Entity) {
  return w.content.buildings.get(e.def)!.wants.every((want, i) => e.delivered[i]! >= want.count);
}

/** Could this workshop accept `good` right now? Only goods its recipe still needs; gems must differ. */
export function workshopAccepts(w: World, e: Entity, good: number): boolean {
  if (e.output !== NONE) return false;
  const inputs = workshopInputs(w, e);
  if (!inputs) return false;
  const remaining = inputs.slice();
  const usedGems = new Set<number>();
  for (const g of e.slots) {
    if (g === NONE) continue;
    const exact = remaining.indexOf(w.content.goodIds[g]!);
    if (exact >= 0) remaining.splice(exact, 1);
    else {
      remaining.splice(remaining.indexOf(ANY_GEM), 1);
      usedGems.add(g);
    }
  }
  if (remaining.includes(w.content.goodIds[good]!)) return true;
  return w.content.goodKind[good] === 'gem' && remaining.includes(ANY_GEM) && !usedGems.has(good);
}

type Placement = Pick<Entity, 'def' | 'x' | 'y' | 'rot' | 'owner'>;

/** A building or node just as it is when placed. Everything but its placement follows from the content. */
export function newEntity(content: Compiled, id: number, { def, x, y, rot, owner }: Placement): Entity {
  const node = content.nodes.get(def);
  const building = content.buildings.get(def);
  if (!node && !building) throw new Error(`unknown building or node "${def}"`);
  const fp = building ? footprint(building, rot) : { w: 1, h: 1, cells: ['solid' as TileRole] };
  const slots = fp.cells.filter((r) => r === 'in' || r === 'crane');
  return {
    id,
    def,
    kind: building?.kind ?? 'node',
    x,
    y,
    w: fp.w,
    h: fp.h,
    rot,
    owner,
    roles: fp.cells,
    recipe: null,
    slots: slots.map(() => NONE),
    slotBy: slots.map(() => 0),
    output: NONE,
    outputBy: 0,
    stock: node?.yield ?? 0,
    delivered: building?.kind === 'altar' ? building.wants.map(() => 0) : [],
  };
}

export function addEntity(w: World, at: Placement): Entity {
  // The anchor (top-left at rotation 0) is stored normalised; the footprint may run across an edge.
  const e = newEntity(w.content, w.nextEntityId++, { ...at, x: wrapX(w, at.x), y: wrapY(w, at.y) });
  w.entities[e.id] = e;
  occupy(w, e);
  return e;
}

/** The kinds of building players put up, and can take down again. */
export const isBuilt = (kind: EntityKind) => kind === 'home' || kind === 'workshop' || kind === 'tower' || kind === 'crane';
/** Those they can move. Maypoles stay put: moving one would shift territory. */
export const isMovable = (kind: EntityKind) => isBuilt(kind) && kind !== 'tower';

/** Take every good out of a workshop or a crane. */
export function empty(e: Entity) {
  e.slots.fill(NONE);
  e.slotBy.fill(0);
  e.output = NONE;
  e.outputBy = 0;
}

/** How a walker runs, if it is a train. */
export const trainOf = (w: World, k: Walker) => w.content.trains.get(w.entities[k.home]?.def ?? '');

/** The sides a crane takes from and gives to. */
export function craneSides(w: World, e: Pick<Entity, 'def' | 'rot'>): { from: Dir; to: Dir } {
  return { from: ((e.rot + w.content.buildings.get(e.def)!.takes!) & 3) as Dir, to: e.rot };
}

/** Put a home's groundhogs or trains out on its tile, facing its exit. */
export function spawnWalkers(w: World, home: Entity) {
  const n = w.content.buildings.get(home.def)?.walkers ?? 0;
  for (let k = 0; k < n; k++) w.walkers.push({ id: w.nextWalkerId++, x: home.x, y: home.y, dir: home.rot, cd: 0, carry: NONE, carryBy: 0, home: home.id });
}

/** Mark the tiles an entity covers as its own, or with NONE as empty. Its footprint may run across an edge. */
export function occupy(w: World, e: Entity, id = e.id) {
  for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) w.occ[tileIndex(w, x, y)] = id;
}

export function removeEntity(w: World, e: Entity) {
  occupy(w, e, NONE);
  w.entities[e.id] = undefined;
}

/** Is the rectangle (which may wrap) free of entities and paths? */
export function areaFree(w: World, x: number, y: number, ww: number, hh: number): boolean {
  if (ww > w.width || hh > w.height) return false;
  for (let ty = y; ty < y + hh; ty++)
    for (let tx = x; tx < x + ww; tx++) {
      const i = tileIndex(w, tx, ty);
      if (w.occ[i] !== NONE || w.path[i] !== 0) return false;
    }
  return true;
}

/** Radius a burrow melts at the start: the same as an ordinary maypole's, which content lists before bigger ones. */
export function burrowRadius(w: World) {
  return [...w.content.buildings.values()].find((b) => b.kind === 'tower')?.radius ?? 7;
}

/**
 * Rebuild all territory from its sources, burrows and maypoles, in the order they were built (entity id
 * order). Earlier claims keep contested tiles, so this gives the same map as claiming one by one, and it is
 * how territory shrinks when a maypole comes down.
 */
export function recomputeTerritory(w: World) {
  w.owner.fill(NONE);
  for (const e of w.entities) {
    if (!e) continue;
    if (e.kind === 'burrow') claim(w, e.owner, e.x + (e.w >> 1), e.y + (e.h >> 1), burrowRadius(w));
    else if (e.kind === 'tower') claim(w, e.owner, e.x, e.y, w.content.buildings.get(e.def)!.radius);
  }
}

/** Claim unclaimed tiles within `radius` of (cx, cy) for a player, wrapping across edges. Earlier claims keep their tiles. */
export function claim(w: World, player: number, cx: number, cy: number, radius: number) {
  const r2 = radius * radius;
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) {
      const i = tileIndex(w, cx + dx, cy + dy);
      if (dx * dx + dy * dy <= r2 && w.owner[i] === NONE) w.owner[i] = player;
    }
}

/** Is (x, y) within `d` tiles (in both axes, around the torus) of any player's starting burrow centre? */
function nearBurrow(w: World, centres: Array<{ x: number; y: number }>, x: number, y: number, d: number) {
  return centres.some((c) => Math.abs(torusDelta(w.width, c.x, x)) <= d && Math.abs(torusDelta(w.height, c.y, y)) <= d);
}

export function placeNode(w: World, nodeId: string, x: number, y: number): Entity {
  if (!w.content.nodes.has(nodeId)) throw new Error(`unknown node "${nodeId}"`);
  return addEntity(w, { def: nodeId, x, y, rot: 0, owner: NONE });
}

export interface CreateWorldOptions {
  content: CheckedContent;
  width: number;
  height: number;
  seed: number;
  /** Burrow centres, one per player. */
  players: Array<{ x: number; y: number }>;
  /** Altars to place (centres), frozen until a player's maypoles reach them. */
  altars?: Array<{ def: string; x: number; y: number }>;
  /** Scatter resource nodes (default true). Tests turn this off and place nodes by hand. */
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
  const gems = content.gems.slice();
  for (let i = gems.length - 1; i > 0; i--) {
    const j = r.int(i + 1);
    [gems[i], gems[j]] = [gems[j]!, gems[i]!];
  }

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
  // Keep nodes off the ring of tiles around altars too, where the delivery road goes.
  const clearings = [...opts.players, ...(opts.altars ?? [])];

  // Nodes keep clear of the tiles right around each burrow, where the first roads go.
  if (opts.generateNodes ?? true) {
    const nodeIds = [...content.nodes.keys()];
    // A guaranteed handful of every node type in each territory, then light scatter elsewhere.
    opts.players.forEach((p) => {
      for (const id of nodeIds)
        for (let k = 0; k < 2; k++)
          for (let tries = 0; tries < 50; tries++) {
            const x = p.x + r.int(towerRadius * 2 + 1) - towerRadius;
            const y = p.y + r.int(towerRadius * 2 + 1) - towerRadius;
            if (areaFree(w, x, y, 1, 1) && w.owner[tileIndex(w, x, y)] !== NONE && !nearBurrow(w, clearings, x, y, 2)) {
              placeNode(w, id, x, y);
              break;
            }
          }
    });
    for (let i = 0; i < size; i++) {
      if (r.int(100) >= 3) continue;
      const x = i % w.width;
      const y = Math.floor(i / w.width);
      if (areaFree(w, x, y, 1, 1) && !nearBurrow(w, clearings, x, y, 2)) placeNode(w, nodeIds[r.int(nodeIds.length)]!, x, y);
    }
  }
  return w;
}
