import { goodsTree } from '@groundhog/content/tree';
import { createWorld } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { DepthMap, type Area } from '../src/game/art/contour.ts';
import { hasDrawing } from '../src/game/art/goods.ts';
import { raw } from '../src/game/art/goods/raw.ts';
import { starter } from '../src/game/art/goods/starter.ts';
import { tree } from '../src/game/art/goods/tree.ts';
import { nodeKinds } from '../src/game/art/nodes.ts';
import type { Pt } from '../src/game/art/shapes.ts';
import { LocalGame } from '../src/game/local-game.ts';
import { frozenPencils, ownerColours } from '../src/game/palette.ts';
import { buildScene, previewBuilding } from '../src/game/scene.ts';

/** What new worlds are made of. */
const { content } = new LocalGame(1);

type Rows = readonly (readonly [number, number, number])[];
/** What the eyes of colour-blind people make of linear red, green and blue (Machado et al. 2009). */
const sights: Record<string, Rows> = {
  usual: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  'no red': [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  'no green': [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  'no blue': [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

/** A colour in OKLab, where equal distances look about equally different. */
function lab(colour: number, sight = sights.usual!): number[] {
  const times = (rows: Rows, v: readonly number[]) => rows.map((row) => Math.max(0, row.reduce((sum, k, i) => sum + k * v[i]!, 0)));
  const light = [16, 8, 0].map((s) => {
    const c = ((colour >> s) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const cones = times([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], times(sight, light));
  const [l, m, s] = cones.map(Math.cbrt) as [number, number, number];
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** How different the two most alike colours are. */
function closest(colours: readonly number[], sight = sights.usual!): number {
  const seen = colours.map((c) => lab(c, sight));
  return Math.min(...seen.flatMap((one, i) => seen.slice(i + 1).map((other) => Math.hypot(...one.map((v, k) => v - other[k]!)))));
}

describe('the drawings', () => {
  it('cover every good, resource and building', () => {
    expect(content.goods.map((g) => g.id).filter((id) => !hasDrawing(id))).toEqual([]);
    // The proposed goods are ready to be adopted (docs/GOODS.md). Each is drawn once, and nothing is that nobody asked for.
    const wanted = new Set([...content.goods, ...goodsTree.goods].map((g) => g.id));
    expect([raw, starter, tree].flatMap(Object.keys).sort()).toEqual([...wanted].sort());
    expect(content.nodes.map((n) => n.id).filter((id) => !nodeKinds.includes(id))).toEqual([]);
    const altars = content.buildings.filter((b) => b.kind === 'altar').map((b, i) => ({ def: b.id, x: 24 + i * 10, y: 24 }));
    const w = createWorld({ content, width: 48, height: 48, seed: 1, players: [{ x: 10, y: 10 }], altars });
    // The burrow and the altars come with the world; players build the rest.
    const built = content.buildings.filter((b) => b.kind !== 'burrow' && b.kind !== 'altar').map((b) => b.id);
    expect(built.filter((id) => !previewBuilding(w, id, 0, 0, 1, 0)?.length)).toEqual([]);
    const { floors, standing } = buildScene(w, false);
    const drawn = [...floors, ...standing].map((p) => p.art.name);
    expect(drawn.filter((name) => name.startsWith('burrow'))).toHaveLength(1);
    expect(drawn.filter((name) => name.startsWith('statue'))).toHaveLength(altars.length);
  });

  it('keep frozen resources muted, but easy to tell apart', () => {
    expect(Object.keys(frozenPencils).sort()).toEqual([...nodeKinds].sort());
    const fills = Object.values(frozenPencils).map((p) => p.dark);
    for (const [, a, b] of fills.map((c) => lab(c))) expect(Math.hypot(a!, b!)).toBeLessThan(0.12);
    for (const sight of Object.values(sights)) expect(closest(fills, sight)).toBeGreaterThan(0.06);
  });

  it('give eight players colours that everybody can tell apart', () => {
    expect(ownerColours).toHaveLength(8);
    for (const [name, sight] of Object.entries(sights)) expect(closest(ownerColours, sight), name).toBeGreaterThan(0.055);
  });

  it('outline land in patches just as they would all at once', () => {
    const map = { width: 24, height: 24 };
    // Three round patches of land, one of them across the corner where the map's edges meet, and a hole.
    const near = (x: number, y: number, cx: number, cy: number, r: number) => Math.hypot(((x - cx + 36) % 24) - 12, ((y - cy + 36) % 24) - 12) < r;
    const claimed = (x: number, y: number) => (near(x, y, 9, 10, 5) || near(x, y, 15, 13, 4) || near(x, y, 0, 23, 4)) && !near(x, y, 11, 11, 1.5);
    const crosses = (p: readonly Pt[], x: number, y: number) =>
      p.filter(([ax, ay], i) => { const [bx, by] = p[(i + 1) % p.length]!; return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay); }).length;
    const deep = (area: Area) => {
      const loops = new DepthMap(map, area, claimed).regions(0.5).flatMap((r) => [r.outer, ...r.holes]);
      return (x: number, y: number) => loops.reduce((n, loop) => n + crosses(loop, x, y), 0) % 2 === 1;
    };
    const whole = deep({ x0: 0, y0: 0, x1: 24, y1: 24 });
    let land = 0;
    for (const [x0, y0] of [[0, 0], [12, 0], [0, 12], [12, 12]] as const) {
      const part = deep({ x0, y0, x1: x0 + 12, y1: y0 + 12 });
      for (let y = y0 + 0.03; y < y0 + 12; y += 0.17)
        for (let x = x0 + 0.03; x < x0 + 12; x += 0.17) {
          if (part(x, y) !== whole(x, y)) expect.fail(`differs at ${x}, ${y}`);
          if (part(x, y)) land++;
        }
    }
    expect(land).toBeGreaterThan(1000);
  });
});
