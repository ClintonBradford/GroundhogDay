import { checkContent, starterContent } from '@groundhog/content';
import { projectDay } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { describe as text, fromFile, place, report, toFile, type Layout } from '../src/index.ts';

const content = checkContent(starterContent);
const world = { width: 40, height: 40, seed: 3, players: [{ x: 20, y: 20 }], altars: [], generateNodes: false };

/** A ring road round the burrow with one groundhog hole on it, and a workshop that nobody feeds. */
function ring(): Layout {
  const built: Layout['built'] = [];
  const path = (x: number, y: number) => built.push({ player: 0, kind: 'path', path: 'dirt', x, y });
  for (let i = -2; i < 2; i++) {
    path(20 + i, 18);
    path(22, 20 + i);
    path(20 - i, 22);
    path(18, 20 - i);
  }
  built.push({ player: 0, kind: 'building', building: 'home', x: 20, y: 17, rot: 2, recipe: null });
  built.push({ player: 0, kind: 'building', building: 'workshop_small', x: 23, y: 19, rot: 0, recipe: content.recipes[0]!.id });
  return { world, built };
}

describe('layouts', () => {
  it('builds with the commands players send, and adds up what it cost', () => {
    const { world: w, cost, refused } = place(content, ring());
    expect(refused).toEqual([]);
    const dirt = content.paths.find((p) => p.id === 'dirt')!.cost;
    const road = Array.from({ length: 16 }, (_, i) => dirt.base + i * dirt.step).reduce((a, b) => a + b, 0);
    const price = (id: string) => content.buildings.find((b) => b.id === id)!.cost!.base;
    expect(cost).toEqual([road + price('home') + price('workshop_small')]);
    expect(w.walkers).toHaveLength(1);
  });

  it('says what could not be built', () => {
    const layout = ring();
    layout.built.push({ player: 0, kind: 'path', path: 'dirt', x: 0, y: 0 });
    expect(place(content, layout).refused).toEqual(['dirt at 0,0 for player 0: not_your_territory']);
  });

  it('comes back from a file as it went in', () => {
    const file = JSON.parse(JSON.stringify(toFile('starter', ring()))) as ReturnType<typeof toFile>;
    expect(fromFile(file)).toEqual(ring());
  });
});

describe('report', () => {
  it('names what a workshop is short of, and leaves the world as it was', () => {
    const { world: w } = place(content, ring());
    const before = JSON.stringify([w.tick, w.walkers, w.entities]);
    const r = report(w);
    expect(r.shops).toEqual([expect.objectContaining({ recipe: content.recipes[0]!.id, made: [], lacks: content.recipes[0]!.inputs })]);
    expect(r.wins).toBe(false);
    expect(r.income).toEqual(projectDay(w).income);
    expect(JSON.stringify([w.tick, w.walkers, w.entities])).toBe(before);
    expect(text(w, r)).toContain('Not every altar is finished in a day.');
  });
});
