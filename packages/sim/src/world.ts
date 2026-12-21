import {
  ANY_SPECIAL,
  variantAt,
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
  goodKind: Array<'common' | 'special' | 'crafted'>;
  /** Sale value at mastery level 0, by good index. */
  values: number[];
  /** Special goods, in content order. */
  specials: number[];
  buildings: Map<string, BuildingDef>;
  /** Grid path values are index + 1; 0 means no path. */
  paths: PathDef[];
  pathIndex: Map<string, number>;
  nodes: Map<string, NodeDef>;
  recipes: Map<string, Recipe>;
}

export function compile(src: CheckedContent): Compiled {
  const goodIds = src.goods.map((g) => g.id);
  return {
    src,
    goodIds,
    goodIndex: new Map(goodIds.map((id, i) => [id, i])),
    goodKind: src.goods.map((g) => g.kind),
    values: goodIds.map((id) => src.values[id]!),
    specials: src.goods.flatMap((g, i) => (g.kind === 'special' ? [i] : [])),
    buildings: new Map(src.buildings.map((b) => [b.id, b])),
    paths: src.paths,
    pathIndex: new Map(src.paths.map((p, i) => [p.id, i])),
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
  /** Mastery level, which selects recipe variants. */
  level: number;
  /** The good index of this player's special good. */
  special: number;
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
  /** Workshop input slot contents (good index or NONE), one per 'in' tile in row-major order. */
  slots: number[];
  /** Workshop product waiting on the output tile, or NONE. */
  output: number;
  /** Node goods left today. */
  stock: number;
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
  home: number;
}

export type SimEvent = { tick: number; kind: 'rejected'; player: number; command: string; reason: string };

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
  /** Bumped by every applied command; keys the income projection cache. Not hashed. */
  layoutVersion: number;
  /** When set, sales are tallied here per player (used by the reconciled-day simulation in ledger.ts). */
  ledger: number[] | null;
}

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

/** Recipe inputs in force for a workshop, using its owner's mastery level. */
export function workshopInputs(w: World, e: Entity): string[] | null {
  if (!e.recipe) return null;
  const recipe = w.content.recipes.get(e.recipe);
  if (!recipe) return null;
  return variantAt(recipe, w.players[e.owner]?.level ?? 0).inputs;
}

/** Could this workshop accept `good` right now? Only goods its recipe still needs; specials must differ. */
export function workshopAccepts(w: World, e: Entity, good: number): boolean {
  if (e.output !== NONE) return false;
  const inputs = workshopInputs(w, e);
  if (!inputs) return false;
  const remaining = inputs.slice();
  const usedSpecials = new Set<number>();
  for (const g of e.slots) {
    if (g === NONE) continue;
    const exact = remaining.indexOf(w.content.goodIds[g]!);
    if (exact >= 0) remaining.splice(exact, 1);
    else {
      remaining.splice(remaining.indexOf(ANY_SPECIAL), 1);
      usedSpecials.add(g);
    }
  }
  if (remaining.includes(w.content.goodIds[good]!)) return true;
  return w.content.goodKind[good] === 'special' && remaining.includes(ANY_SPECIAL) && !usedSpecials.has(good);
}

export function addEntity(
  w: World,
  init: Pick<Entity, 'def' | 'kind' | 'x' | 'y' | 'rot' | 'owner'> & { w0: number; h0: number; roles0: TileRole[]; stock?: number },
): Entity {
  const fp = rotateGrid(init.roles0, init.w0, init.h0, init.rot);
  const e: Entity = {
    id: w.nextEntityId++,
    def: init.def,
    kind: init.kind,
    // The anchor (top-left at rotation 0) is stored normalised; the footprint may run across an edge.
    x: wrapX(w, init.x),
    y: wrapY(w, init.y),
    w: fp.w,
    h: fp.h,
    rot: init.rot,
    owner: init.owner,
    roles: fp.cells,
    recipe: null,
    slots: fp.cells.filter((r) => r === 'in').map(() => NONE),
    output: NONE,
    stock: init.stock ?? 0,
  };
  w.entities[e.id] = e;
  for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) w.occ[tileIndex(w, x, y)] = e.id;
  return e;
}

/** Put a home's groundhogs out on its tile, facing its exit. */
export function spawnWalkers(w: World, home: Entity) {
  const n = w.content.buildings.get(home.def)?.walkers ?? 0;
  for (let k = 0; k < n; k++) w.walkers.push({ id: w.nextWalkerId++, x: home.x, y: home.y, dir: home.rot, cd: 0, carry: NONE, home: home.id });
}

export function removeEntity(w: World, e: Entity) {
  for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) w.occ[tileIndex(w, x, y)] = NONE;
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
  const def = w.content.nodes.get(nodeId);
  if (!def) throw new Error(`unknown node "${nodeId}"`);
  return addEntity(w, { def: nodeId, kind: 'node', x, y, rot: 0, owner: NONE, w0: 1, h0: 1, roles0: ['solid'], stock: def.yield });
}

export interface CreateWorldOptions {
  content: CheckedContent;
  width: number;
  height: number;
  seed: number;
  /** Burrow centres, one per player. */
  players: Array<{ x: number; y: number }>;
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
    layoutVersion: 0,
    ledger: null,
  };
  const r = rng(opts.seed);
  const burrow = [...content.buildings.values()].find((b) => b.kind === 'burrow');
  if (!burrow) throw new Error('content has no burrow building');
  const towerRadius = [...content.buildings.values()].find((b) => b.kind === 'tower')?.radius ?? 7;

  // Deal special goods to players in a seeded order.
  const specials = content.specials.slice();
  for (let i = specials.length - 1; i > 0; i--) {
    const j = r.int(i + 1);
    [specials[i], specials[j]] = [specials[j]!, specials[i]!];
  }

  opts.players.forEach((p, id) => {
    w.players.push({
      id,
      money: content.src.rules.startingMoney,
      owned: {},
      level: 0,
      special: specials.length ? specials[id % specials.length]! : NONE,
      paidToday: 0,
      lastDayIncome: 0,
    });
    const bx = p.x - Math.floor(burrow.w / 2);
    const by = p.y - Math.floor(burrow.h / 2);
    if (!areaFree(w, bx, by, burrow.w, burrow.h)) throw new Error(`player ${id} burrow does not fit at ${p.x},${p.y}`);
    addEntity(w, { def: burrow.id, kind: 'burrow', x: bx, y: by, rot: 0, owner: id, w0: burrow.w, h0: burrow.h, roles0: burrow.roles });
    claim(w, id, p.x, p.y, towerRadius);
  });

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
            if (areaFree(w, x, y, 1, 1) && w.owner[tileIndex(w, x, y)] !== NONE && !nearBurrow(w, opts.players, x, y, 2)) {
              placeNode(w, id, x, y);
              break;
            }
          }
    });
    for (let i = 0; i < size; i++) {
      if (r.int(100) >= 3) continue;
      const x = i % w.width;
      const y = Math.floor(i / w.width);
      if (areaFree(w, x, y, 1, 1) && !nearBurrow(w, opts.players, x, y, 2)) placeNode(w, nodeIds[r.int(nodeIds.length)]!, x, y);
    }
  }
  return w;
}
