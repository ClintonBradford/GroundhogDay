import { checkContent, starterContent } from '@groundhog/content';
import { createWorld, NONE, placeNode, tileIndex, type Dir, type World } from '../src/index.ts';

export const content = checkContent(starterContent);

/** A 20×20 world with one player whose burrow is centred at (10,10), owning every tile, and no nodes. */
export function testWorld(): World {
  const w = createWorld({ content, width: 20, height: 20, seed: 1, players: [{ x: 10, y: 10 }], generateNodes: false });
  w.owner.fill(0);
  return w;
}

export function lay(w: World, path: 'dirt' | 'flagstone', tiles: Array<[number, number]>) {
  const idx = w.content.pathIndex.get(path)! + 1;
  for (const [x, y] of tiles) w.path[tileIndex(w, x, y)] = idx;
}

export function row(y: number, x0: number, x1: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let x = x0; x <= x1; x++) out.push([x, y]);
  return out;
}

/** A walker placed by hand. `carryBy` is the contributor bitmask of what it carries (default: player 0). */
/** The tiles of a rectangular loop from (x0, y0) to (x1, y1) inclusive (coordinates may run past the edge). */
export function ring(x0: number, y0: number, x1: number, y1: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let x = x0; x <= x1; x++) out.push([x, y0], [x, y1]);
  for (let y = y0 + 1; y < y1; y++) out.push([x0, y], [x1, y]);
  return out;
}

export function addWalker(w: World, x: number, y: number, dir: Dir, carry: string | null = null, carryBy = 1) {
  const k = { id: w.nextWalkerId++, x, y, dir, cd: 0, carry: carry ? w.content.goodIndex.get(carry)! : NONE, carryBy: carry ? carryBy : 0, home: NONE };
  w.walkers.push(k);
  return k;
}

export { placeNode };
