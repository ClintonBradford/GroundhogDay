import { readdirSync, readFileSync } from 'node:fs';
import { fromFile, place, report, type LayoutFile } from '@groundhog/layouts';
import { describe, expect, it } from 'vitest';
import { contentOf, layoutFor, NEW_WORLD_CONTENT } from '../convex/game';

/** Layouts that finish every altar in one day, so that new worlds are known to be winnable. */
const wins = new URL('../../../packages/layouts/wins/', import.meta.url);
const files = readdirSync(wins).map((name) => [name, JSON.parse(readFileSync(new URL(name, wins), 'utf8')) as LayoutFile] as const);

describe('winning layouts', () => {
  it('cover worlds of 1, 2, 4 and 8 seats', () => {
    expect(files.map(([, f]) => f.world.players.length).sort((a, b) => a - b)).toEqual([1, 2, 4, 8]);
  });

  it.each(files)('%s wins on a map that a new world can have', (_, file) => {
    expect(file.content).toBe(NEW_WORLD_CONTENT);
    const { seed, ...map } = file.world;
    expect(seed).toBeGreaterThan(0);
    expect(map).toEqual(layoutFor(map.players.length));

    const { world, refused } = place(contentOf(file), fromFile(file));
    expect(refused).toEqual([]);
    const r = report(world);
    expect(r.altars.flatMap((a) => a.wants.filter((w) => w.given.length < w.count))).toEqual([]);
    expect(r.wins).toBe(true);
  });
});
