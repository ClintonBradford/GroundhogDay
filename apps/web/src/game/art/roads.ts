/**
 * Roads and rails, one tile at a time. A tile is drawn from the ways that lead through it (see routes.ts): each
 * is a strip of its own that sweeps round its bend, so lanes side by side stay apart and a side road can be seen
 * to curve into the one it joins.
 */
import { stub, way, WAYS } from '../routes.ts';
import { hash, type Pt } from './shapes.ts';

/** One shape of a tile of road, in tiles from the tile's corner. Lower ones are painted first, over the whole map. */
export interface Piece {
  level: number;
  colour: number;
  pts: Pt[];
}

/**
 * What lies on what. Everything up to `under` goes beneath the paint of every road, so that no outline crosses
 * where one tile meets the next.
 */
const LEVEL = { shade: 0, rim: 1, side: 2, tieInk: 3, tie: 4, railInk: 5, under: 5, bed: 6, stone: 7, mergeBed: 8, mergeStone: 9, dotInk: 10, dot: 11, steel: 12 };
export const isUnder = (p: Piece) => p.level <= LEVEL.under;

/** Half the width of a road, and of its ink outline outside that, in tiles. */
const HALF = 0.355;
const RIM = 0.052;
/** How far strips run on past the edge of their tile, so that no gap shows between two. */
const LAP = 0.012;

const DIRT = { ink: 0x8a5a3c, bed: 0xe0ab66, trail: 0xf6d595, pebble: 0xfdebc8, pebbleInk: 0xb98249 };
const FLAGSTONE = { ink: 0x64505f, side: 0x9b8494, bed: 0xb39ca6, stones: [0xf7ecdc, 0xeee3f1, 0xe1e9f7, 0xf8e2d4, 0xfaf4e6] };
const RAIL = { ink: 0x4a2f45, ties: [0xf3c97c, 0xcf8f57], steel: 0xc9c5dd, beam: 0xf0523f, stripe: 0xfff6e0 };

/** A point on a way: how far along it, from 0 at one side of the tile to 1 at the other, and how far off its middle. */
type Lane = (along: number, off: number) => Pt;

const OUT = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
/** The corner that a turn from side `k` to the next one goes round. */
const CORNER = [[1, 0], [1, 1], [0, 1], [0, 0]] as const;

function straight(from: number): Lane {
  const [ox, oy] = OUT[from]!;
  return (t, off) => [0.5 + ox * (0.5 - t) - oy * off, 0.5 + oy * (0.5 - t) + ox * off];
}
/** On a bend, `off` counts outwards. */
function bend(from: number): Lane {
  const [cx, cy] = CORNER[from]!;
  return (t, off) => {
    const on = Math.min(1, Math.max(0, t));
    const a = Math.PI * (1 + from / 2 - on / 2);
    const [ox, oy] = OUT[t < 0 ? from : (from + 1) & 3]!;
    const past = Math.abs(t - on);
    return [cx + (0.5 + off) * Math.cos(a) + ox * past, cy + (0.5 + off) * Math.sin(a) + oy * past];
  };
}
/** The middle of the lane between two sides of a tile, `t` of the way along it from 0 to 1. With nowhere to go, it ends halfway. */
export function alongLane(enter: number, leave: number | undefined, t: number): Pt {
  if (leave === undefined) return straight(enter)(Math.min(t, 0.5), 0);
  if (((enter ^ leave) & 1) === 0) return straight(enter)(t, 0);
  return ((leave - enter) & 3) === 1 ? bend(enter)(t, 0) : bend(leave)(1 - t, 0);
}

/** Steps that an edge along a lane is drawn in. */
const stepsFor = (lane: Lane, from: number, to: number) => {
  const [[ax, ay], [bx, by], [mx, my]] = [lane(from, 0), lane(to, 0), lane((from + to) / 2, 0)];
  return Math.hypot((ax + bx) / 2 - mx, (ay + by) / 2 - my) < 1e-6 ? 1 : Math.max(2, Math.ceil(Math.abs(to - from) * 9));
};

/** The part of a lane between two points along it and two offsets from its middle. */
function strip(lane: Lane, from: number, to: number, inner: number, outer: number): Pt[] {
  const n = stepsFor(lane, from, to);
  const along = Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
  return [...along.map((t) => lane(t, outer)), ...along.reverse().map((t) => lane(t, inner))];
}

/** The same with rounded corners and a gap of half a joint all round: a paving stone, a tie. */
function slab(lane: Lane, from: number, to: number, inner: number, outer: number, joint: number, round: number): Pt[] {
  const mid = (inner + outer) / 2;
  // How long the lane is here, so that corners come out round and joints even.
  const [[ax, ay], [bx, by]] = [lane((from + to) / 2 - 0.05, mid), lane((from + to) / 2 + 0.05, mid)];
  const long = Math.hypot(bx - ax, by - ay) / 0.1;
  const [t0, t1, o0, o1] = [from + joint / long, to - joint / long, inner + joint, outer - joint];
  const r = Math.min(round, (o1 - o0) / 2, ((t1 - t0) * long) / 2);
  const pts: Pt[] = [];
  const corner = (t: number, o: number, turn: number) => {
    for (let k = 0; k <= 3; k++) {
      const a = turn + (k * Math.PI) / 6;
      pts.push(lane(t + (r / long) * Math.cos(a), o + r * Math.sin(a)));
    }
  };
  const n = stepsFor(lane, t0, t1);
  const edge = (a: number, b: number, o: number) => {
    for (let k = 1; k < n; k++) pts.push(lane(a + ((b - a) * k) / n, o));
  };
  const [a, b] = [t0 + r / long, t1 - r / long];
  corner(b, o1 - r, 0);
  edge(b, a, o1);
  corner(a, o1 - r, Math.PI / 2);
  corner(a, o0 + r, Math.PI);
  edge(a, b, o0);
  corner(b, o0 + r, Math.PI * 1.5);
  return pts;
}

const circle = (r: number, from = 0, to = Math.PI * 2): Pt[] => {
  const n = Math.max(4, Math.ceil((to - from) * 4));
  return Array.from({ length: n + 1 }, (_, i): Pt => [0.5 + r * Math.cos(from + ((to - from) * i) / n), 0.5 + r * Math.sin(from + ((to - from) * i) / n)]);
};
const shift = (pts: Pt[], by: number): Pt[] => pts.map(([x, y]): Pt => [x + by, y + by]);

/** Everything one tile of road is painted with. `x` and `y` only settle which stones and pebbles it gets. */
export function roadPieces(path: string, ways: number, x = 0, y = 0): Piece[] {
  const through = WAYS.filter((w) => ways & w.bit).map((w) => ({ ...w, turns: ((w.to - w.from) & 1) === 1, lane: ((w.to - w.from) & 1) === 1 ? bend(w.from) : straight(w.from) }));
  const stubs = OUT.flatMap((_, side) => (ways & stub(side) ? [straight(side)] : []));
  const pieces: Piece[] = [];
  const put = (level: number, colour: number, pts: Pt[]) => pieces.push({ level, colour, pts });
  /** Every strip of the road `grow` wider than its middle line. */
  const surface = (half: number, lap: number): Pt[][] => [
    ...through.map((w) => strip(w.lane, -lap, 1 + lap, -half, half)),
    ...stubs.map((lane) => strip(lane, -lap, 0.5, -half, half)),
    ...(through.length ? [] : [circle(half)]),
  ];
  const luck = (k: number) => hash(x, y, k);

  if (path === 'dirt') {
    for (const s of surface(HALF + RIM, 0)) put(LEVEL.rim, DIRT.ink, s);
    for (const s of surface(HALF, LAP)) put(LEVEL.bed, DIRT.bed, s);
    for (const s of surface(HALF * 0.56, LAP)) put(LEVEL.stone, DIRT.trail, s);
    // A few pebbles, kicked to the side.
    for (let k = 0; k < 3; k++) {
      const w = through[Math.floor(luck(k + 1) * through.length)];
      const off = (luck(k + 4) < 0.5 ? -1 : 1) * (0.2 + 0.1 * luck(k + 7));
      const [px, py] = w ? w.lane(0.12 + 0.28 * k + 0.2 * luck(k + 10), off) : [0.5 + off, 0.3 + 0.2 * k];
      for (const [level, colour, r] of [[LEVEL.dotInk, DIRT.pebbleInk, 0.044], [LEVEL.dot, DIRT.pebble, 0.028]] as const) put(level, colour, circle(r).map(([u, v]): Pt => [px + u - 0.5, py + v - 0.5]));
    }
    return pieces;
  }

  if (path === 'flagstone') {
    for (const s of surface(HALF + RIM, 0)) {
      put(LEVEL.shade, FLAGSTONE.ink, shift(s, 0.05));
      put(LEVEL.rim, FLAGSTONE.ink, s);
    }
    for (const s of surface(HALF, 0)) put(LEVEL.side, FLAGSTONE.side, shift(s, 0.04));
    for (const s of surface(HALF, LAP)) put(LEVEL.bed, FLAGSTONE.bed, s);
    let n = 0;
    const lay = (level: number, pts: Pt[]) => put(level, FLAGSTONE.stones[Math.floor(luck(20 + n++) * FLAGSTONE.stones.length)]!, pts);
    const edge = HALF - 0.004;
    const paved = (lane: Lane, level: number, rows: ReadonlyArray<readonly [inner: number, outer: number, cuts: readonly number[]]>) => {
      for (const [inner, outer, cuts] of rows) for (let i = 1; i < cuts.length; i++) lay(level, slab(lane, cuts[i - 1]!, cuts[i]!, inner, outer, 0.016, 0.07));
    };
    const cross = through.filter((w) => !w.turns).length === 2;
    if (cross) {
      // A round stone in the middle of a crossroads, and one towards every corner.
      const lane = straight(0);
      for (const [a, b] of [[-edge, 0], [0, edge]] as const) for (const [c, d] of [[-edge, 0], [0, edge]] as const) lay(LEVEL.stone, slab(lane, 0.5 + a, 0.5 + b, c, d, 0.016, 0.07));
      for (let side = 0; side < 4; side++) paved(straight(side), LEVEL.stone, [[-edge, 0, [0, 0.5 - edge]], [0, edge, [0, 0.5 - edge]]]);
      put(LEVEL.dotInk, FLAGSTONE.bed, circle(0.17));
      put(LEVEL.dot, FLAGSTONE.stones[3]!, circle(0.14));
    }
    for (const w of through) {
      if (w.turns) {
        const merges = through.length > 1;
        if (merges) put(LEVEL.mergeBed, FLAGSTONE.bed, strip(w.lane, 0, 1, -HALF, HALF + 0.03));
        const [a, b] = [luck(11) * 0.06, luck(12) * 0.06];
        paved(w.lane, merges ? LEVEL.mergeStone : LEVEL.stone, [[0, edge, [0, 0.31 + a, 0.64 + b, 1]], [-edge, 0, [0, 0.47 + a, 1]]]);
      } else if (!cross) paved(w.lane, LEVEL.stone, [[0, edge, [0, 0.36 + luck(13) * 0.24, 1]], [-edge, 0, [0, 0.42 + luck(14) * 0.24, 1]]]);
    }
    for (const lane of stubs) paved(lane, LEVEL.stone, [[0, edge, [0, 0.5]], [-edge, 0, [0, 0.5]]]);
    if (!through.length) {
      // The rounded end of a road: half a disc across it, or a whole one for a tile on its own.
      const side = OUT.findIndex((_, s) => ways & stub(s));
      const wedge = (from: number, to: number) => {
        const lane: Lane = (t, off) => [0.5 + off * Math.cos(from + (to - from) * t), 0.5 + off * Math.sin(from + (to - from) * t)];
        lay(LEVEL.stone, slab((t, off) => lane(t, off), 0, 1, 0.012, edge, 0.016, 0.06));
      };
      const start = side < 0 ? 0 : (side * Math.PI) / 2;
      const parts = side < 0 ? 4 : 2;
      for (let i = 0; i < parts; i++) wedge(start + (i * Math.PI) / 2, start + ((i + 1) * Math.PI) / 2);
    }
    return pieces;
  }

  // Rails: ties fan out round a bend, and those of a side line make way for the line it joins.
  let ties = Math.floor(luck(30) * 2);
  const tie = (lane: Lane, t: number, inner = -0.36) => {
    const wide = 0.052;
    put(LEVEL.tieInk, RAIL.ink, slab(lane, t - wide - 0.034, t + wide + 0.034, inner - 0.034, 0.394, 0, 0.05));
    put(LEVEL.tie, RAIL.ties[ties++ % 2]!, slab(lane, t - wide, t + wide, inner, 0.36, 0, 0.03));
  };
  const line = (lane: Lane, from: number, to: number) => {
    for (const side of [-1, 1]) {
      const at = side * 0.215;
      put(LEVEL.railInk, RAIL.ink, strip(lane, from, to, at - 0.07, at + 0.07));
      put(LEVEL.steel, RAIL.steel, strip(lane, from - (from <= 0 ? LAP : 0), to + (to >= 1 ? LAP : 0), at - 0.036, at + 0.036));
    }
  };
  const main = through.filter((w) => !w.turns);
  const joins = (side: number) => main.some((w) => w.from === side || w.to === side);
  for (const { lane } of main) {
    // Where two lines cross, ties show only on the way in and out.
    for (const t of main.length > 1 ? [0.1, 0.9] : [0.125, 0.375, 0.625, 0.875]) tie(lane, t);
    line(lane, 0, 1);
  }
  for (const { lane, from, to, turns } of through) {
    if (!turns) continue;
    for (const [side, t] of [[from, 1 / 6], [null, 1 / 2], [to, 5 / 6]] as const) if (side === null ? !main.length : !joins(side)) tie(lane, t, -0.3);
    line(lane, 0, 1);
  }
  for (const lane of stubs) {
    for (const t of [0.125, 0.375]) tie(lane, t);
    line(lane, 0, 0.56);
    if (through.length) continue;
    // A striped beam across the end of the line.
    put(LEVEL.dotInk, RAIL.ink, slab(lane, 0.51, 0.69, -0.4, 0.4, 0, 0.05));
    put(LEVEL.dot, RAIL.beam, slab(lane, 0.54, 0.66, -0.37, 0.37, 0, 0.03));
    for (const at of [-0.18, 0.18]) put(LEVEL.steel, RAIL.stripe, slab(lane, 0.54, 0.66, at - 0.07, at + 0.07, 0, 0.01));
  }
  if (!ways) {
    for (const t of [0.36, 0.64]) tie(straight(0), t);
    line(straight(0), 0.2, 0.8);
  }
  return pieces;
}

/**
 * Planned: a line going straight over a straight road, which runs the other way. Boards carry the road across, with the
 * rails sunk into them, so that groundhogs and carts can both see that their way goes on. `side` is one the line enters by.
 */
export function crossingPieces(road: string, side: 0 | 1, x = 0, y = 0): Piece[] {
  const lane = straight(side);
  const pieces = roadPieces(road, way(1 - side, 3 - side), x, y).filter((p) => p.level < LEVEL.dotInk);
  const put = (level: number, colour: number, pts: Pt[]) => pieces.push({ level, colour, pts });
  const [from, to] = [0.5 - HALF, 0.5 + HALF];
  put(LEVEL.mergeBed, RAIL.ink, slab(lane, from, to, -0.4, 0.4, 0, 0.03));
  [[-0.375, -0.29], [-0.14, -0.012], [0.012, 0.14], [0.29, 0.375]].forEach(([inner, outer], i) => put(LEVEL.mergeStone, RAIL.ties[i % 2]!, slab(lane, from + 0.02, to - 0.02, inner!, outer!, 0, 0.02)));
  for (const off of [-0.215, 0.215]) {
    put(LEVEL.dotInk, RAIL.ink, strip(lane, 0, 1, off - 0.07, off + 0.07));
    put(LEVEL.steel, RAIL.steel, strip(lane, -LAP, 1 + LAP, off - 0.036, off + 0.036));
  }
  return pieces;
}
