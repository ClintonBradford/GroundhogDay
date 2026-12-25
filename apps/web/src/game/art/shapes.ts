/**
 * Geometry for the drawn art. Everything is in px at zoom 1, y down, with the origin on the ground under the
 * middle of the thing being drawn.
 */
import { vertex } from '../iso.ts';

export type Pt = readonly [x: number, y: number];

/** A line through points: the edge of a shape when closed, a stroke when open. */
export interface Outline {
  readonly pts: readonly Pt[];
  readonly closed: boolean;
}

const TAU = Math.PI * 2;
/** Height of one tile, so that things as tall as a tile is wide look it. */
const TILE_HEIGHT = 39.2;

/** A Catmull-Rom curve through points. */
function smooth(p: readonly Pt[], closed: boolean): Outline {
  const n = p.length;
  const steps = 7;
  const at = (i: number) => p[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))]!;
  const pts: Pt[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const along = (j: 0 | 1) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t ** 2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      pts.push([along(0), along(1)]);
    }
  }
  if (!closed) pts.push(p[n - 1]!);
  return { pts, closed };
}

/** A rounded shape through points. */
export const blob = (...p: Pt[]) => smooth(p, true);
/** A rounded shape, the same on both sides, through the points of its right half from top to bottom. */
export const both = (...p: Pt[]) => smooth([...p, ...p.filter(([x]) => x !== 0).map(([x, y]): Pt => [-x, y]).reverse()], true);
/** A curved stroke through points. */
export const curve = (...p: Pt[]) => smooth(p, false);
/** A straight-sided stroke through points. */
export const line = (...p: Pt[]): Outline => ({ pts: p, closed: false });

/** A straight-sided shape with corners rounded by `r`. */
export function poly(p: readonly Pt[], r = 0): Outline {
  if (!r) return { pts: p, closed: true };
  const n = p.length;
  const pts: Pt[] = [];
  p.forEach((b, i) => {
    const a = p[(i + n - 1) % n]!;
    const c = p[(i + 1) % n]!;
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1;
    const k = Math.min(r, la / 2, lc / 2);
    const from: Pt = [b[0] + ((a[0] - b[0]) / la) * k, b[1] + ((a[1] - b[1]) / la) * k];
    const to: Pt = [b[0] + ((c[0] - b[0]) / lc) * k, b[1] + ((c[1] - b[1]) / lc) * k];
    for (let j = 0; j <= 5; j++) {
      const t = j / 5;
      const along = (q: 0 | 1) => (1 - t) ** 2 * from[q] + 2 * t * (1 - t) * b[q] + t * t * to[q];
      pts.push([along(0), along(1)]);
    }
  });
  return { pts, closed: true };
}

export const rect = (x: number, y: number, w: number, h: number, r = 0) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r);

/** Part of an ellipse as a stroke, clockwise between two angles in radians (0 is to the right). */
export function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number): Outline {
  const n = 24;
  return { pts: Array.from({ length: n + 1 }, (_, i): Pt => { const t = from + ((to - from) * i) / n; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; }), closed: false };
}

export function ellipse(cx: number, cy: number, rx: number, ry = rx, turn = 0): Outline {
  const n = 34;
  const pts = Array.from({ length: n }, (_, i): Pt => [rx * Math.cos((i / n) * TAU), ry * Math.sin((i / n) * TAU)]);
  return move({ pts, closed: true }, cx, cy, turn);
}

/** An ellipse with a puffy edge of `bumps` bumps: leaves, tails, smoke. */
export function fluff(cx: number, cy: number, rx: number, ry: number, bumps: number, depth = 0.14, turn = 0): Outline {
  const n = bumps * 9;
  const pts = Array.from({ length: n }, (_, i): Pt => {
    const a = (i / n) * TAU;
    const r = 1 - depth + depth * Math.sqrt(Math.abs(Math.sin(((a - turn) * bumps) / 2)));
    return [cx + rx * r * Math.cos(a), cy + ry * r * Math.sin(a)];
  });
  return { pts, closed: true };
}

/** The outline turned (radians) and scaled about the origin, then shifted. */
export function move(o: Outline, dx: number, dy: number, turn = 0, sx = 1, sy = sx): Outline {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { pts: o.pts.map(([x, y]): Pt => [dx + (x * c - y * s) * sx, dy + (x * s + y * c) * sy]), closed: o.closed };
}

/** A point given in tiles from the middle of the thing drawn, `z` tiles up. */
export function at(x: number, y: number, z = 0): Pt {
  const v = vertex(x, y);
  return [v.x, v.y - z * TILE_HEIGHT];
}
/** A flat shape through corners given in tiles. */
export const tiles = (corners: ReadonlyArray<readonly [x: number, y: number, z?: number]>, r = 0) => poly(corners.map(([x, y, z]) => at(x, y, z)), r);
/** A circle of radius `r` tiles lying flat. */
export function disc(x: number, y: number, z: number, r: number): Outline {
  const [cx, cy] = at(x, y, z);
  return ellipse(cx, cy, r * 45.25, r * 22.63);
}
/** The side of an upright drum standing at (x, y): base radius `r0` at height `z0`, top radius `r1` at `z1`. */
export function drum(x: number, y: number, z0: number, z1: number, r0: number, r1 = r0): Outline {
  const [ax, ay] = at(x, y, z0);
  const [bx, by] = at(x, y, z1);
  return { pts: [...arc(ax, ay, r0 * 45.25, r0 * 22.63, 0, Math.PI).pts, ...arc(bx, by, r1 * 45.25, r1 * 22.63, Math.PI, 0).pts], closed: true };
}

/** The tightest shape without dents around some points. */
export function hull(points: readonly Pt[]): Outline {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Pt[]) => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2]!, out[out.length - 1]!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return { pts: [...half(sorted), ...half(sorted.reverse())], closed: true };
}

/** Left, top, right and bottom of an outline. */
export function bounds(o: Outline): [number, number, number, number] {
  const xs = o.pts.map((p) => p[0]);
  const ys = o.pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** A steady random number in [0, 1) for these numbers. */
export function hash(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) {
    h = Math.imul(h ^ (Math.floor(v * 1000) | 0), 16777619);
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
    h ^= h >>> 15;
  }
  return (h >>> 0) / 4294967296;
}

/** Smooth noise in [0, 1), about one bump per unit. Given periods, it repeats every that many units along x and y. */
export function noise(x: number, y: number, seed = 0, periodX = 0, periodY = periodX): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = (x - xi) ** 2 * (3 - 2 * (x - xi));
  const v = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const wrap = (i: number, period: number) => (period ? ((i % period) + period) % period : i);
  const corner = (i: number, j: number) => hash(wrap(xi + i, periodX), wrap(yi + j, periodY), seed);
  const top = corner(0, 0) + (corner(1, 0) - corner(0, 0)) * u;
  const bottom = corner(0, 1) + (corner(1, 1) - corner(0, 1)) * u;
  return top + (bottom - top) * v;
}
