/** Boxes and barrels that can stand at any angle, for things that turn: carts, stations, wooden arms. */
import { shade, type Brush, type ShapeOptions } from './brush.ts';
import { at, hull, poly, type Outline, type Pt } from './shapes.ts';

/** Places points given as `u` forwards, `v` to the right and `z` up, in tiles. */
export interface Frame {
  at: (u: number, v: number, z: number) => Pt;
  /** Whether a side facing this way can be seen, and how lit it is. */
  seen: (u: number, v: number) => boolean;
  tone: (colour: number, u: number, v: number) => number;
}

/** `heading` is in eighths of a turn clockwise from north; it may lie between two. */
export function turned(heading: number): Frame {
  const a = ((heading - 2) * Math.PI) / 4;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const x = (u: number, v: number) => u * c - v * s;
  const y = (u: number, v: number) => u * s + v * c;
  return {
    at: (u, v, z) => at(x(u, v), y(u, v), z),
    seen: (u, v) => x(u, v) + y(u, v) > 0.01,
    // The light comes from the left, over our shoulder.
    tone: (colour, u, v) => shade(colour, -0.2 - 0.14 * (x(u, v) - y(u, v))),
  };
}

export interface Box {
  u: readonly [back: number, front: number];
  v: number;
  z: readonly [bottom: number, top: number];
  /** How much further out the top is than the bottom. */
  flare?: number;
}
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** The corners of a box at one height, clockwise from the front left. */
export const level = (f: Frame, { u: [u0, u1], v, flare = 0 }: Box, z: number, out = 0) => {
  const g = flare * out;
  return [f.at(u1 + g, -v - g, z), f.at(u1 + g, v + g, z), f.at(u0 - g, v + g, z), f.at(u0 - g, -v - g, z)] as const;
};

/** The sides of a box that face us; `more` paints onto each, given a way to find points on it (across, up). */
export function sides(b: Brush, f: Frame, box: Box, colour: number, options: ShapeOptions & { round?: number } = {}, more?: (on: (across: number, up: number) => Pt) => void) {
  const low = level(f, box, box.z[0]);
  const high = level(f, box, box.z[1], 1);
  const corners = [[0, 1], [2, 3], [1, 2], [3, 0]] as const;
  // The side on the right goes last, over the edge they share.
  const near = SIDES.map(([u, v], i) => ({ u, v, i })).filter(({ u, v }) => f.seen(u, v));
  for (const { u, v, i } of near) {
    const [j, k] = corners[i]!;
    const [p, q, r, s] = [low[j], low[k], high[k], high[j]];
    const on = (across: number, up: number): Pt => {
      const along = (n: 0 | 1) => (p[n] + (q[n] - p[n]) * across) * (1 - up) + (s[n] + (r[n] - s[n]) * across) * up;
      return [along(0), along(1)];
    };
    b.shape(poly([p, q, r, s], options.round ?? 1.6), f.tone(colour, u, v), { flat: true, ...options, inside: more && (() => more(on)) });
  }
}

/** A round thing lying along `u`: draws its side, and gives the end that faces us, which is the front or the back. */
export function barrel(b: Brush, f: Frame, [u0, u1]: readonly [number, number], z: number, r: number, colour: number, inside?: () => void) {
  const ring = (u: number) => Array.from({ length: 28 }, (_, i): Pt => { const t = (i / 28) * Math.PI * 2; return f.at(u, r * Math.cos(t), z + r * Math.sin(t)); });
  b.shape(hull([...ring(u0), ...ring(u1)]), colour, inside ? { ink: 1.6, inside } : { ink: 1.6 });
  return { end: { pts: ring(f.seen(1, 0) ? u1 : u0), closed: true } satisfies Outline, front: f.seen(1, 0) };
}
