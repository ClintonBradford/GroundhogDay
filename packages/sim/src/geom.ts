/** Directions, clockwise: 0 north (y-1), 1 east (x+1), 2 south (y+1), 3 west (x-1). */
export type Dir = 0 | 1 | 2 | 3;

export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export const right = (d: Dir): Dir => ((d + 1) & 3) as Dir;
export const left = (d: Dir): Dir => ((d + 3) & 3) as Dir;
export const back = (d: Dir): Dir => ((d + 2) & 3) as Dir;

/** Where a groundhog facing each way looks first, second and third: ahead, right, left. */
export const LOOK: Record<Dir, readonly [Dir, Dir, Dir]> = { 0: [0, 1, 3], 1: [1, 2, 0], 2: [2, 3, 1], 3: [3, 0, 2] };

/** Rotate a row-major w×h grid clockwise `rot` times. Returns the placed width, height and cells. */
export function rotateGrid<T>(cells: readonly T[], w: number, h: number, rot: number): { w: number; h: number; cells: T[] } {
  let cur = cells.slice();
  let cw = w;
  let ch = h;
  for (let r = 0; r < (rot & 3); r++) {
    const next = new Array<T>(cur.length);
    // (x, y) in a cw×ch grid moves to (ch-1-y, x) in a ch×cw grid.
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) next[x * ch + (ch - 1 - y)] = cur[y * cw + x]!;
    cur = next;
    [cw, ch] = [ch, cw];
  }
  return { w: cw, h: ch, cells: cur };
}
