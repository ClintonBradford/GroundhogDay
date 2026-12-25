/** Smooth outlines around groups of tiles, for painting land that spreads over a grid but shouldn't look like one. */
import { noise, type Pt } from './shapes.ts';

/** An area with whatever holes it has, in tile coordinates. */
export interface Region {
  outer: Pt[];
  holes: Pt[][];
}

/** Part of a map, in tiles: from (x0, y0) up to but not including (x1, y1). */
export interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Samples per tile; even, so that they line up with tile centres. */
const N = 6;

/**
 * How deep inside a set of tiles each point of an area lies: 0 well outside, 0.5 on the border and 1 well inside,
 * with a hand-drawn waver. The map wraps, and the samples run a little past the area's edges so that areas side by
 * side join up.
 */
export class DepthMap {
  private readonly cols: number;
  private readonly values: Float32Array;
  /** Squares of samples (by their first) that an outline might cross: around the edges of the set, and of the area. */
  private readonly near: number[] = [];

  constructor({ width, height }: { width: number; height: number }, private readonly area: Area, inside: (x: number, y: number) => boolean) {
    const { x0, y0, x1, y1 } = area;
    // One sample more than the area on every side, inside a ring that counts as far outside, so every outline closes.
    const cols = (this.cols = (x1 - x0) * N + 5);
    const rows = (y1 - y0) * N + 5;
    const values = (this.values = new Float32Array(cols * rows).fill(-1e6));
    const waver = waverFor(width, height);
    const on = (x: number, y: number) => (inside((x + width) % width, (y + height) % height) ? 1 : 0);
    // Squares of N samples between four tile centres.
    for (let ty = y0 - 1; ty < y1; ty++)
      for (let tx = x0 - 1; tx < x1; tx++) {
        const [a, b, c, d] = [on(tx, ty), on(tx + 1, ty), on(tx, ty + 1), on(tx + 1, ty + 1)];
        const mixed = a !== b || b !== c || c !== d;
        const i0 = (tx - x0 + 0.5) * N + 2;
        const j0 = (ty - y0 + 0.5) * N + 2;
        for (let j = Math.max(1, j0); j < Math.min(rows - 1, j0 + N); j++)
          for (let i = Math.max(1, i0); i < Math.min(cols - 1, i0 + N); i++) {
            const k = j * cols + i;
            if (mixed) {
              const u = (i - i0) / N;
              const top = a + (b - a) * u;
              values[k] = top + (c + (d - c) * u - top) * ((j - j0) / N) + waver(x0 * N + i - 2, y0 * N + j - 2);
            } else values[k] = a;
            if (mixed || i === cols - 2 || j === rows - 2) this.near.push(k);
          }
      }
    for (let i = 0; i < cols - 1; i++) this.near.push(i);
    for (let j = 1; j < rows - 1; j++) this.near.push(j * cols);
  }

  /** The areas deeper than `level`, by marching squares. */
  regions(level: number): Region[] {
    const { cols, values } = this;
    const { x0, y0 } = this.area;
    // Every place where the outline crosses between two samples, and the one that follows it.
    const next = new Map<number, number>();
    const place = (crossing: number): Pt => {
      const k = crossing >> 1;
      const sideways = !(crossing & 1);
      const a = values[k]!;
      const t = (level - a) / (values[sideways ? k + 1 : k + cols]! - a);
      return [x0 + ((k % cols) + (sideways ? t : 0) - 2) / N, y0 + (Math.floor(k / cols) + (sideways ? 0 : t) - 2) / N];
    };
    for (const k of this.near) {
      const shape = (values[k]! > level ? 1 : 0) | (values[k + 1]! > level ? 2 : 0) | (values[k + cols + 1]! > level ? 4 : 0) | (values[k + cols]! > level ? 8 : 0);
      if (shape === 0 || shape === 15) continue;
      const edges = [k * 2, (k + 1) * 2 + 1, (k + cols) * 2, k * 2 + 1];
      for (const [from, to] of TURNS[shape]!) next.set(edges[from]!, edges[to]!);
    }
    const outers: Region[] = [];
    const holes: Pt[][] = [];
    for (const start of next.keys()) {
      const loop: Pt[] = [];
      for (let at: number | undefined = start; at !== undefined && next.has(at); ) {
        loop.push(place(at));
        const to = next.get(at);
        next.delete(at);
        at = to;
      }
      if (loop.length < 3) continue;
      if (area(loop) > 0) outers.push({ outer: loop, holes: [] });
      else holes.push(loop);
    }
    // A hole belongs to the smallest area around it.
    outers.sort((a, b) => area(a.outer) - area(b.outer));
    for (const h of holes) outers.find((r) => contains(r.outer, h[0]!))?.holes.push(h);
    return outers;
  }
}

/** The waver at every sample of a map this big, by column and row; each is worked out where it is first needed. */
function waverFor(width: number, height: number) {
  const [cols, rows] = [width * N, height * N];
  const size = `${width}×${height}`;
  if (wavers?.size !== size) wavers = { size, values: new Float32Array(cols * rows).fill(NaN) };
  const { values } = wavers;
  return (i: number, j: number) => {
    const [col, row] = [(i + cols) % cols, (j + rows) % rows];
    const k = row * cols + col;
    if (Number.isNaN(values[k]!)) {
      const [x, y] = [col / N, row / N];
      values[k] = 0.17 * (noise(x, y, 21, width, height) - 0.5) + 0.05 * (noise(x * 5, y * 5, 8, width * 5, height * 5) - 0.5);
    }
    return values[k]!;
  };
}
let wavers: { size: string; values: Float32Array } | null = null;

/**
 * Which edges of a square (0 top, 1 right, 2 bottom, 3 left) the outline joins, keeping the inside on its right,
 * by which corners are inside (1 top left, 2 top right, 4 bottom right, 8 bottom left).
 */
const TURNS: Record<number, ReadonlyArray<readonly [from: number, to: number]>> = {
  1: [[0, 3]],
  2: [[1, 0]],
  3: [[1, 3]],
  4: [[2, 1]],
  5: [[0, 3], [2, 1]],
  6: [[2, 0]],
  7: [[2, 3]],
  8: [[3, 2]],
  9: [[0, 2]],
  10: [[1, 0], [3, 2]],
  11: [[1, 2]],
  12: [[3, 1]],
  13: [[0, 1]],
  14: [[3, 0]],
};

/** Signed area; positive when the inside is on the right going round (y points down). */
function area(p: readonly Pt[]) {
  let sum = 0;
  p.forEach(([x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]!;
    sum += x * v - u * y;
  });
  return sum / 2;
}

function contains(p: readonly Pt[], [x, y]: Pt) {
  let inside = false;
  p.forEach(([ax, ay], i) => {
    const [bx, by] = p[(i + 1) % p.length]!;
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) inside = !inside;
  });
  return inside;
}
