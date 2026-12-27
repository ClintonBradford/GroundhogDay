import { readdirSync, readFileSync } from 'node:fs';
import { fromFile, place, type LayoutFile } from '@groundhog/layouts';
import { advance, applyCommand, cycleLength, type World } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { contentOf } from '../convex/game';
import { AWAY_MS, look, missed } from '../src/game/away.ts';
import { duration, results } from '../src/game/results.ts';

const wins = new URL('../../../packages/layouts/wins/', import.meta.url);
/** Worlds with everything built that wins them, by how many play, a day later. */
const won = readdirSync(wins).map((name): [number, World] => {
  const file = JSON.parse(readFileSync(new URL(name, wins), 'utf8')) as LayoutFile;
  const { world } = place(contentOf(file), fromFile(file));
  advance(world, [], cycleLength(world) + 5);
  return [world.players.length, world];
});

describe('the results of a world', () => {
  it.each(won)('say what each of %i players had a part in', (players, w) => {
    const r = results(w)!;
    expect(r.days).toBe(1);
    expect(r.shares).toHaveLength(players);
    for (const s of r.shares) {
      expect(s.given).toBeLessThanOrEqual(r.wanted);
      expect(s.income).toBeGreaterThan(0);
      expect(s.buildings).toBeGreaterThan(0);
    }
    // Nothing gets to an altar without somebody.
    expect(r.shares.reduce((sum, s) => sum + s.given, 0)).toBeGreaterThanOrEqual(r.wanted);
    if (players === 1) expect(r.shares[0]!.given).toBe(r.wanted);
  });

  it('wait until there are any', () => {
    const [, w] = won[0]!;
    expect(results({ ...w, completedAt: null })).toBeNull();
  });
});

describe('a stretch of time in words', () => {
  it.each([
    [5_000, '1 minute'],
    [59 * 60_000, '59 minutes'],
    [60 * 60_000, '1 hour'],
    [90 * 60_000, '1 hour and 30 minutes'],
    [26 * 3600_000 + 60_000, '1 day and 2 hours'],
    [48 * 3600_000 + 5 * 60_000, '2 days'],
  ])('%i ms is %s', (ms, words) => expect(duration(ms)).toBe(words));
});

describe('while a player was away', () => {
  /** The two-player win, before the second player builds the last of theirs. */
  function twoPlayers() {
    const file = readdirSync(wins).map((name) => JSON.parse(readFileSync(new URL(name, wins), 'utf8')) as LayoutFile).find((f) => f.world.players.length === 2)!;
    const all = fromFile(file);
    const theirs = all.built.filter((b) => b.player === 1);
    const rest = theirs.slice(-3);
    const { world } = place(contentOf(file), { ...all, built: all.built.filter((b) => !rest.includes(b)) });
    return { world, rest };
  }

  it('says what they earned and what others built, and nothing after a short break', () => {
    const { world: w, rest } = twoPlayers();
    advance(w, [], 100);
    const then = look(w, 0, 0);
    for (const b of rest) expect(applyCommand(w, b.kind === 'path' ? { type: 'path', player: 1, x: b.x, y: b.y, path: b.path } : { type: 'build', player: 1, building: b.building, x: b.x, y: b.y, rot: b.rot }).ok).toBe(true);
    advance(w, [], 100 + 3 * cycleLength(w));
    expect(missed(then, look(w, 0, AWAY_MS - 1), 0, w)).toBeNull();
    const m = missed(then, look(w, 0, AWAY_MS), 0, w)!;
    expect(m).toMatchObject({ gone: AWAY_MS, days: 3, earned: w.players[0]!.money - then.money, melted: [] });
    expect(m.earned).toBeGreaterThan(0);
    const roads = rest.filter((b) => b.kind === 'path').length;
    expect(m.built).toEqual([{ seat: 1, buildings: rest.length - roads, roads }]);
  });

  it('says which altars have melted and get all they want', () => {
    const { world: w } = twoPlayers();
    advance(w, [], 100);
    const now = look(w, 0, AWAY_MS);
    const altars = w.entities.flatMap((e) => (e?.kind === 'altar' ? [e.id] : []));
    expect(now.melted).toEqual(altars);
    const then = { ...now, at: 0, tick: 0, melted: [], filled: [] };
    expect(missed(then, now, 0, w)).toMatchObject({ earned: 0, built: [], melted: altars, filled: now.filled });
  });
});
