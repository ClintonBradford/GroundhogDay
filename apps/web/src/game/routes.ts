/**
 * Where groundhogs walk. Path tiles that touch are not always joined: a groundhog goes straight on, else right,
 * else left (RULES §3), so it passes a side road by and never crosses over to the lane beside its own. Roads are
 * drawn from the ways worked out here, so that what looks joined is joined.
 */
import { back, DX, DY, left, NONE, right, tileIndex, type Dir, type World } from '@groundhog/sim';

/** A way from one side of a tile to the middle, where a groundhog stops or sets off. Ways are bits, to be combined. */
export const stub = (side: number) => 1 << side;

/** A way from one side of a tile to another; the same in both directions. Sides are numbered like directions. */
export function way(a: number, b: number): number {
  if (((a ^ b) & 1) === 0) return 16 << (a & 1);
  // A turn goes by whichever of its sides has the other one next to it, clockwise.
  return 64 << (((b - a) & 3) === 1 ? a : b);
}

/** Every way across a tile, with the sides it joins: two straights, then four turns. */
export const WAYS = ([[0, 2], [1, 3], [0, 1], [1, 2], [2, 3], [3, 0]] as const).map(([from, to]) => ({ bit: way(from, to), from, to }));

/** Which way a groundhog goes on that has come to a tile with these ways heading `d`: straight, else right, else left. */
export const wayOut = (ways: number, d: Dir): Dir | undefined => [d, right(d), left(d)].find((c) => ways & way(back(d), c));

export interface Routes {
  /** The ways across every tile. A path tile with none lies on its own. */
  ways: Uint16Array;
  /** The path to draw on every tile, numbered as in `World.path`. It runs on under a hole, to where groundhogs come out. */
  path: Uint8Array;
}

/** Whether a path is for carts, or a building is where they come from. Carts keep to rails, and groundhogs to roads. */
export const isRail = (id: string) => id.startsWith('rail');

const ROADS = 1;
const RAILS = 2;
const SIDES = [0, 1, 2, 3] as const;

/** Works out every way there is through the roads and rails of a world. */
export function traceRoutes(w: World): Routes {
  const size = w.width * w.height;
  const ways = new Uint16Array(size);
  const path = Uint8Array.from(w.path, (p, i) => (w.occ[i] === NONE ? p : 0));
  /** Which tiles can lead to each other: those with the same number, other than 0. */
  let net = Uint8Array.from(path, (p) => (!p ? 0 : isRail(w.content.paths[p - 1]!.id) ? RAILS : ROADS));

  /** The four tiles around every tile. */
  const around = new Int32Array(size * 4);
  for (let i = 0; i < size; i++) for (const d of SIDES) around[i * 4 + d] = tileIndex(w, (i % w.width) + DX[d], Math.floor(i / w.width) + DY[d]);
  const step = (i: number, d: Dir) => around[i * 4 + d]!;
  const wayOn = (i: number, d: Dir, on = net[i]!) => (net[step(i, d)] === on ? d : net[step(i, right(d))] === on ? right(d) : net[step(i, left(d))] === on ? left(d) : undefined);
  /** Follows a groundhog that has just come to tile `i` heading `d`, for as long as `visit` wants to go on. */
  const follow = (i: number, d: Dir, visit: (i: number, d: Dir, on: Dir | undefined) => boolean) => {
    for (let on = wayOn(i, d); visit(i, d, on) && on !== undefined; on = wayOn(i, d)) {
      i = step(i, on);
      d = on;
    }
  };
  /** By tile and heading: where a groundhog has been already. */
  const walked = new Uint8Array(size * 4);
  const walk = (i: number, d: Dir) =>
    follow(i, d, (at, heading, on) => {
      if (walked[at * 4 + heading]) return false;
      walked[at * 4 + heading] = 1;
      ways[at]! |= on === undefined ? stub(back(heading)) : way(back(heading), on);
      return true;
    });

  // First the groundhogs there are, out of every hole.
  for (const e of w.entities) {
    if (e?.kind !== 'home') continue;
    const i = tileIndex(w, e.x, e.y);
    const on = wayOn(i, e.rot, isRail(e.def) ? RAILS : ROADS);
    if (on === undefined) continue;
    ways[i] = stub(on);
    path[i] = path[step(i, on)]!;
    walk(step(i, on), on);
  }

  // Then those there could be: any that set off from a loose end, and any that go round and round. Roads that this
  // leaves out are ones that no groundhog would turn into, so they are looked at again by themselves.
  for (;;) {
    const tiles = [...net.keys()].filter((i) => net[i]);
    if (!tiles.length) break;
    /** By tile and heading: the first place that led there. */
    const cameFrom = new Int32Array(size * 4).fill(NONE);
    for (const i of tiles) {
      const beside = SIDES.filter((d) => net[step(i, d)] === net[i]);
      if (beside.length === 1) {
        ways[i]! |= stub(beside[0]!);
        walk(step(i, beside[0]!), beside[0]!);
      }
      for (const d of beside) {
        const start = i * 4 + d;
        follow(i, d, (at, heading) => {
          const place = at * 4 + heading;
          if (cameFrom[place] === start) walk(at, heading);
          if (cameFrom[place] !== NONE) return false;
          cameFrom[place] = start;
          return true;
        });
      }
    }
    net = net.map((kind, i) => (ways[i] || !SIDES.some((d) => net[step(i, d)] === kind) ? 0 : kind));
  }

  // Leave out stubs that are part of a longer way.
  for (let i = 0; i < size; i++) for (const { bit, from, to } of WAYS) if (ways[i]! & bit) ways[i]! &= ~(stub(from) | stub(to));
  return { ways, path };
}
