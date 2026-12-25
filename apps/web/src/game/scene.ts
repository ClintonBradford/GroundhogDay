/** What stands where: the drawings that make up a world, placed on the base copy of the map. */
import type { BuildingDef } from '@groundhog/content';
import { altarMelted, back, footprint, NONE, tileIndex, torusDelta, wrapX, wrapY, type Dir, type Entity, type Walker, type World } from '@groundhog/sim';
import type { Sprite } from './art/bake.ts';
import { boardSprite, burrowSprite, dishRest, glowSprite, holeSprite, kitchenSprite, maypoleSprite, paintboxSprite, planterSprite, snoozeSprite, statueSprite, type AltarState } from './art/buildings.ts';
import { cartSprite, chimney, puffSprite, rigOf, seat } from './art/carts.ts';
import { goodSprite } from './art/goods.ts';
import { hogSprite, puzzledSprite, shadowSprite } from './art/hogs.ts';
import { frozenNodeSprite, nodeSprite } from './art/nodes.ts';
import { alongLane } from './art/roads.ts';
import { at } from './art/shapes.ts';
import { stationSprite } from './art/stations.ts';
import { centre, vertex } from './iso.ts';
import { SHADOW } from './palette.ts';
import { isRail, wayOut } from './routes.ts';

/** A drawing and where it goes, in px on the map at zoom 1. */
export interface Placed {
  art: Sprite;
  x: number;
  y: number;
  /** Where it stands, as a height on the screen: things further down are nearer and drawn later. Usually `y`. */
  depth?: number;
  size?: number;
  /** Turned (radians), stretched, or mirrored for walking left, all about its foot. */
  turn?: number;
  stretch?: readonly [x: number, y: number];
  flip?: boolean;
  alpha?: number;
  tint?: number;
}

/** Everything but the groundhogs, in the layers it is drawn in. */
export interface Scene {
  /** Floors, which nothing is ever behind. */
  floors: Placed[];
  standing: Placed[];
  /** Lit windows and the Zs of sleepers, over the dark of the night. */
  lights: Placed[];
  dreams: Placed[];
  /** Shadows on the ground of all that: centre, half width and half height. */
  shadows: Array<readonly [x: number, y: number, rx: number, ry: number]>;
}

/** The groundhogs and carts, and their shadows. */
type Company = Record<'standing' | 'shadows', Placed[]>;

export function buildScene(w: World, night: boolean): Scene {
  const s: Scene = { floors: [], standing: [], lights: [], dreams: [], shadows: [] };
  for (const e of w.entities) if (e) place(s, w, e, night);
  return s;
}

/** Every drawing this world is going to want within a day, so that they can be painted in good time. */
export function* comingUp(w: World, night: boolean): Generator<Sprite> {
  for (const dark of [night, !night]) {
    const { floors, standing, lights, dreams } = buildScene(w, dark);
    for (const layer of [floors, standing, lights, dreams]) for (const { art } of layer) yield art;
  }
  yield* [shadowSprite(), puzzledSprite(), puffSprite(), ...w.content.goodIds.map(goodSprite)];
  for (const e of w.entities) {
    if (e?.kind !== 'home') continue;
    const who = { home: e.id, player: e.owner, carrying: false };
    if (isRail(e.def)) for (const heading of [0, 2]) yield cartSprite({ ...who, rig: rigOf(e.def), heading });
    else for (const back of [false, true]) for (const carrying of [false, true]) yield hogSprite({ ...who, back, carrying, air: 0 });
  }
}

function place(s: Scene, w: World, e: Entity, night: boolean) {
  const { x, y } = middle(e);
  const shadow = (dx: number, dy: number, rx: number, ry: number) => s.shadows.push([x + dx, y + dy, rx, ry]);
  const lit = (dx: number, dy: number, size: number, alpha = 1) => night && s.lights.push({ art: glowSprite(), x: x + dx, y: y + dy, size, alpha });
  switch (e.kind) {
    case 'node': {
      const owner = w.owner[tileIndex(w, e.x, e.y)]!;
      if (owner === NONE) s.standing.push({ art: frozenNodeSprite(e.def), x, y });
      else {
        s.standing.push({ art: nodeSprite(e.def, e.stock, w.content.goodIds[w.players[owner]!.gem]!), x, y });
        shadow(3, 3, 22, 9.5);
      }
      return;
    }
    case 'burrow':
      s.standing.push({ art: burrowSprite(e.owner, night), x, y });
      shadow(9, 8, 72, 31);
      for (const side of [-43, 43]) lit(side, -14, 1.9);
      lit(0, 0, 1.2);
      return;
    case 'home': {
      s.standing.push({ art: homeSprite(w.content.buildings.get(e.def)!, e.owner, e.rot, e.id, night), x, y });
      shadow(4, 3, 25, 11);
      if (!night) return;
      const side = Math.sign(centre(FACING[e.rot][0], FACING[e.rot][1]).x - centre(0, 0).x);
      lit(side * 9, e.rot === 1 || e.rot === 2 ? 0 : -18, 1.3, 0.5);
      s.dreams.push({ art: snoozeSprite(), x: x + side * 14, y: y - (e.rot === 1 || e.rot === 2 ? 16 : 34) });
      return;
    }
    case 'tower':
      s.standing.push({ art: maypoleSprite(e.owner), x, y });
      shadow(6, 3, 25, 10);
      return;
    case 'altar': {
      const a = altarState(w, e);
      s.floors.push({ art: paintboxSprite(a), x, y });
      s.standing.push({ art: statueSprite(a), x, y });
      return;
    }
    case 'workshop': {
      const makes = e.recipe && (w.content.recipes.get(e.recipe)?.output ?? null);
      placeWorkshop(s, e, e.owner, makes, night);
      if (e.w === 3) for (const dx of [-13, 13]) lit(dx, -2, 0.9);
      let slot = 0;
      e.roles.forEach((role, i) => {
        const good = role === 'in' ? e.slots[slot++]! : role === 'out' ? e.output : NONE;
        if (good === NONE) return;
        const [dx, dy] = dishRest(e, i);
        s.standing.push({ art: goodSprite(w.content.goodIds[good]!), x: x + dx, y: y + dy, depth: depthOf(e, i), size: role === 'out' ? 1.08 : 0.92 });
      });
      return;
    }
  }
}

const homeSprite = (def: Pick<BuildingDef, 'id' | 'walkers'>, owner: number, rot: Dir, id: number, night: boolean) =>
  isRail(def.id) ? stationSprite(rigOf(def.id), owner, rot, id, night) : holeSprite(owner, rot, id, night, def.walkers > 1 ? 'twins' : 'single');

/** Middle of a footprint. */
const middle = (e: { x: number; y: number; w: number; h: number }) => centre(e.x + e.w / 2 - 0.5, e.y + e.h / 2 - 0.5);
/** The middle of tile `i` of a footprint, for depth. */
const depthOf = (e: { x: number; y: number; w: number }, i: number) => centre(e.x + (i % e.w), e.y + Math.floor(i / e.w)).y;
/** Which way (dx, dy) in tiles a rotation faces. */
const FACING = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

type Plot = Pick<Entity, 'x' | 'y' | 'w' | 'h' | 'roles'>;

function placeWorkshop(s: Pick<Scene, 'floors' | 'standing'>, e: Plot, owner: number, makes: string | null, night: boolean) {
  const { x, y } = middle(e);
  s.floors.push({ art: boardSprite(e, owner), x, y });
  s.standing.push({ art: kitchenSprite(e, makes, night), x, y });
  // Idle tiles hold a pot of flowers, except the one in the middle, where the kitchen is.
  e.roles.forEach((role, i) => {
    if (role !== 'solid' || i === (e.roles.length - 1) / 2) return;
    const [dx, dy] = at((i % e.w) + 0.5 - e.w / 2, Math.floor(i / e.w) + 0.5 - e.h / 2);
    s.standing.push({ art: planterSprite(), x: x + dx, y: y + dy });
  });
}

/** What a building would look like before it is built, or null for an unknown one. */
export function previewBuilding(w: World, building: string, x: number, y: number, rot: Dir, owner: number, makes: string | null = null): Placed[] | null {
  const def = w.content.buildings.get(building);
  if (!def) return null;
  const { w: width, h: height, cells } = footprint(def, rot);
  const e = { x, y, w: width, h: height, roles: cells };
  const at = middle(e);
  if (def.kind === 'home') return [{ art: homeSprite(def, owner, rot, 0, false), ...at }];
  if (def.kind === 'tower') return [{ art: maypoleSprite(owner), ...at }];
  if (def.kind !== 'workshop') return null;
  const s = { floors: [], standing: [] };
  placeWorkshop(s, e, owner, makes, false);
  return [...s.floors, ...s.standing];
}

export function altarState(w: World, e: Entity): AltarState {
  const { wants } = w.content.buildings.get(e.def)!;
  return {
    def: e.def,
    melted: altarMelted(w, e),
    offerings: wants.flatMap((want, i) => Array.from({ length: want.count }, (_, k) => ({ good: want.good, given: k < e.delivered[i]! }))),
  };
}

// ---------- groundhogs and carts ----------

/** Going from one tile to the next. */
interface Step {
  /** The tiles, not wrapped, so that a step across the map's edge stays one tile long. */
  from: readonly [x: number, y: number];
  to: readonly [x: number, y: number];
  /** Which side of `from` it had come in by, and which way it went on to `to`. */
  enter: Dir;
  dir: Dir;
  start: number;
  dur: number;
}

export interface Clock {
  now: number;
  /** When the current hop of the game began, and how long one lasts at this speed. */
  lastHopAt: number;
  hopMs: number;
  paused: boolean;
}

/** Somebody on the move, in tiles. `over` counts how far up it is over others that it passes. */
interface Mover {
  k: Walker;
  t: number;
  x: number;
  y: number;
  over: number;
  /** In eighths of a turn clockwise from north. */
  heading: number;
  /** From 0 to 1 as it comes out of its door. */
  size: number;
}

/** Follows groundhogs and carts between hops, and places them on their way. */
export class Walkers {
  private readonly steps = new Map<number, Step>();

  /** `ways` are the ways across every tile (see routes.ts), so that everyone keeps to the lane as it is drawn. */
  place(w: World, ways: ArrayLike<number>, { now, lastHopAt, hopMs, paused }: Clock): Company {
    const seen = new Set<number>();
    const movers = w.walkers.map((k): Mover => {
      seen.add(k.id);
      let step = this.steps.get(k.id);
      if (!step) this.steps.set(k.id, (step = { from: [k.x, k.y], to: [k.x, k.y], enter: back(k.dir), dir: k.dir, start: 0, dur: 1 }));
      else if (wrapX(w, step.to[0]) !== k.x || wrapY(w, step.to[1]) !== k.y) {
        const [x, y] = [wrapX(w, step.to[0]), wrapY(w, step.to[1])];
        const to = [x + torusDelta(w.width, x, k.x), y + torusDelta(w.height, y, k.y)] as const;
        // Whoever comes out of a door goes straight ahead.
        const out = w.occ[tileIndex(w, x, y)] !== NONE;
        step = { from: [x, y], to, enter: back(out ? k.dir : step.dir), dir: k.dir, start: lastHopAt, dur: (k.cd + 1) * hopMs };
        this.steps.set(k.id, step);
      }
      const t = paused ? 1 : Math.min(1, (now - step.start) / step.dur);
      const inDoor = (i: number) => w.occ[i] !== NONE;
      const size = inDoor(tileIndex(w, k.x, k.y)) ? 0 : inDoor(tileIndex(w, ...step.from)) ? Math.min(1, 0.25 + t * 1.5) : 1;
      return { k, t, over: 0, size, ...(isRail(w.entities[k.home]?.def ?? '') ? roll : hop)(step, wayOut(ways[tileIndex(w, k.x, k.y)]!, k.dir), t) };
    });
    for (const id of this.steps.keys()) if (!seen.has(id)) this.steps.delete(id);
    leapfrog(w, movers);

    const s: Company = { standing: [], shadows: [] };
    for (const m of movers) {
      if (!m.size) continue;
      const rail = isRail(w.entities[m.k.home]?.def ?? '');
      const load = (rail ? placeCart : placeHog)(s, w, m, now, ways);
      if (m.k.carry !== NONE) s.standing.push({ art: goodSprite(w.content.goodIds[m.k.carry]!), size: 1.12 * m.size, ...load });
    }
    return s;
  }
}

/** Groundhogs hop from the middle of one tile's lane to the middle of the next one's. */
function hop({ from, to, enter, dir }: Step, next: Dir | undefined, t: number) {
  const a = alongLane(enter, dir, 0.5);
  const b = alongLane(back(dir), next, 0.5);
  return { x: (from[0] + a[0]) * (1 - t) + (to[0] + b[0]) * t, y: (from[1] + a[1]) * (1 - t) + (to[1] + b[1]) * t, heading: dir * 2 };
}

/** Carts roll along the rails at an even speed: the second half of one tile, then the first half of the next. */
function roll({ from, to, enter, dir }: Step, next: Dir | undefined, t: number) {
  const half = (a: Dir, b: Dir | undefined) => (b !== undefined && (a ^ b) & 1 ? Math.PI / 8 : 0.5);
  const [first, second] = [half(enter, dir), half(back(dir), next)];
  const gone = t * (first + second);
  const [tile, a, b, along] = gone < first ? [from, enter, dir, 0.5 + (0.5 * gone) / first] as const : [to, back(dir), next, (0.5 * (gone - first)) / second] as const;
  const [x, y] = alongLane(a, b, along);
  /** Turning left or right, in eighths, by the end of the tile. */
  const turn = b === undefined ? 0 : ((b - back(a) + 5) % 4) - 1;
  return { x: tile[0] + x, y: tile[1] + y, heading: (Math.round(back(a) * 2 + turn * 2 * along) + 8) % 8 };
}

type Placer = (s: Company, w: World, m: Mover, now: number, ways: ArrayLike<number>) => Pick<Placed, 'x' | 'y' | 'depth'>;

/** Up in an arc, stretched in the air, squashed on landing, leaning into the jump. Returns where its load goes. */
const placeHog: Placer = (s, w, { k, t, x, y, over, size }, now, ways) => {
  const { x: sx, y: sy } = vertex(x, y);
  const air = t < 1 ? Math.sin(Math.PI * t) : 0;
  const landing = t < 1 ? (1 - air) ** 5 : 0;
  const tall = (1 + 0.12 * air - 0.17 * landing) * size;
  const lift = air * 10 + over * 31;
  const back = k.dir === 0 || k.dir === 3;
  const flip = k.dir >= 2;
  const carrying = k.carry !== NONE;
  const depth = sy + (over ? 0.4 : 0.1);
  const stuck = t === 1 && wayOut(ways[tileIndex(w, k.x, k.y)]!, k.dir) === undefined;
  const mood = w.completedAt !== null ? 'glad' : stuck ? 'stuck' : undefined;
  s.standing.push({
    art: hogSprite({ home: k.home, player: w.entities[k.home]?.owner ?? 0, back, carrying, air: Math.round(air * 2) as 0 | 1 | 2, mood }),
    x: sx,
    y: sy - lift,
    depth,
    turn: t < 1 ? 0.13 * Math.cos(Math.PI * t) * (back ? 0.6 : 1) * (flip ? -1 : 1) : 0,
    stretch: [size / Math.sqrt(tall / size), tall],
    flip,
  });
  if (stuck && !over) s.standing.push({ art: puzzledSprite(), x: sx + (carrying ? 21 : 17), y: sy - 38 + Math.sin(now / 350 + k.id) * 1.4, depth: depth + 0.2 });
  s.shadows.push({ art: shadowSprite(), x: sx + 1.6, y: sy + 0.4, size: (1 - 0.21 * air) * size, alpha: SHADOW.alpha });
  return { x: sx + (flip ? -0.6 : 0.6), y: sy - lift - 39.5 * tall, depth: depth + 0.1 };
};

const placeCart: Placer = (s, w, { k, t, x, y, over, heading, size }, now) => {
  const { x: sx, y: sy } = vertex(x, y);
  const home = w.entities[k.home]!;
  const rig = rigOf(home.def);
  const [every, high] = { tub: [75, 0.7], engine: [60, 0.6], springer: [150, 3] }[rig] as [number, number];
  const lift = over * 31 + (t < 1 ? Math.abs(Math.sin(now / every + k.id)) * high : 0);
  const depth = sy + (over ? 0.4 : 0.1);
  const art = cartSprite({ rig, home: k.home, player: home.owner, heading, carrying: k.carry !== NONE });
  s.standing.push({ art, x: sx, y: sy - lift, depth, size, flip: art.flip });
  if (rig === 'engine' && t < 1) {
    // Steam, blowing away from the driver's face.
    const [px, py] = chimney(heading);
    for (let i = 0; i < 3; i++) {
      const age = (now / 1100 + k.id * 0.31 + i / 3) % 1;
      s.standing.push({ art: puffSprite(), x: sx + px + (px < 0 ? -1 : 1) * age * (6 + 12 * age), y: sy - lift + py - age * 24, depth: depth + 0.2, size: (0.3 + 0.75 * age) * size, alpha: 1 - age * age });
    }
  }
  s.shadows.push({ art: shadowSprite(), x: sx + 2, y: sy + 1.4, size: 1.45 * size, alpha: SHADOW.alpha });
  const [dx, dy] = seat({ rig, heading });
  return { x: sx + dx * size, y: sy - lift + (dy - 39.5) * size, depth: depth + 0.1 };
};

/** Groundhogs passing through each other hop over: the later one goes above, higher the closer they are. */
function leapfrog(w: World, movers: ReadonlyArray<Mover>) {
  const near = 0.75;
  /** Those already placed, by the tile they are on. */
  const placed = new Map<number, Mover[]>();
  for (const b of movers) {
    const [x, y] = [Math.floor(b.x), Math.floor(b.y)];
    for (const [dx, dy] of AROUND)
      for (const a of placed.get(tileIndex(w, x + dx, y + dy)) ?? []) {
        const far = Math.hypot(torusDelta(w.width, a.x, b.x), torusDelta(w.height, a.y, b.y));
        const t = Math.min(1, Math.max(0, (near - far) / 0.55));
        b.over = Math.max(b.over, (a.over + 1) * t * t * (3 - 2 * t));
      }
    const here = tileIndex(w, x, y);
    placed.set(here, [...(placed.get(here) ?? []), b]);
  }
}
const AROUND = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy] as const));
