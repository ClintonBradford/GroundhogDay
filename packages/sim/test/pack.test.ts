import { describe, expect, it } from 'vitest';
import { fromSnapshot, packSnapshot, SNAPSHOT_VERSION, stateHash, step, toSnapshot, unpackSnapshot } from '../src/index.ts';
import { goldenContent } from './golden-content.ts';

/**
 * A small world as `packSnapshot` stored it: midday, with a workshop halfway through a recipe, a groundhog carrying
 * a good and a rock partly used. Worlds are stored like this, so it has to keep loading as the same state.
 */
const STORED = {
  version: 3,
  width: 14,
  height: 12,
  tick: 121,
  nextEntityId: 8,
  nextWalkerId: 4,
  owner: [-1, 1, 0, 9, -1, 4, 0, 11, -1, 3, 0, 12, -1, 1, 0, 13, -1, 1, 0, 13, -1, 1, 0, 27, -1, 1, 0, 13, -1, 1, 0, 13, -1, 1, 0, 12, -1, 4, 0, 9, -1, 6, 0, 7, -1, 5],
  path: [0, 45, 2, 7, 0, 7, 2, 1, 0, 5, 2, 1, 0, 7, 2, 1, 0, 5, 2, 1, 0, 7, 2, 1, 0, 5, 2, 1, 0, 7, 2, 1, 0, 5, 2, 1, 0, 7, 2, 7, 0, 46],
  entities: [
    [0, 0, 4, 4, 0, 0],
    [1, 1, 10, 9, 0, -1],
    [2, 2, 2, 6, 0, -1, { stock: 1 }],
    [3, 3, 2, 8, 0, -1],
    [4, 4, 13, 1, 0, -1],
    [5, 5, 7, 6, 0, 0, { recipe: 'mortar', slots: [-1, -1, 1], slotBy: [0, 0, 1] }],
    [6, 6, 2, 4, 1, 0],
    [7, 7, 10, 4, 1, 0],
  ],
  players: [{ id: 0, money: 53268, owned: { 'path:stone': 22, small: 1, den: 1, large: 1 }, gem: 4, paidToday: 5, lastDayIncome: 80 }],
  walkers: [{ id: 2, x: 7, y: 8, dir: 1, cd: 0, carry: -1, carryBy: 0, home: 6 }, { id: 3, x: 6, y: 8, dir: 1, cd: 0, carry: 1, carryBy: 1, home: 6 }],
  completedAt: null,
  defs: ['burrow', 'far_altar', 'rock', 'puddle', 'vein', 'small', 'den', 'large'],
};
const HASH = 4410747592973604;

const load = (data: string) => fromSnapshot(goldenContent, unpackSnapshot(goldenContent, data));

describe('packed snapshots', () => {
  it('that are already stored keep loading', () => {
    const w = load(JSON.stringify(STORED));
    expect(stateHash(w)).toBe(HASH);
    expect(JSON.parse(packSnapshot(goldenContent, toSnapshot(w)))).toEqual(STORED);
  });

  it('are read alongside the plain ones stored before them', () => {
    const plain = toSnapshot(load(JSON.stringify(STORED)));
    expect(plain.version).toBe(SNAPSHOT_VERSION);
    const w = load(JSON.stringify(plain));
    expect(stateHash(w)).toBe(HASH);
    step(w);
    expect(w.tick).toBe(STORED.tick + 1);
  });

  it('are refused when they make no sense', () => {
    expect(() => load(JSON.stringify({ ...STORED, version: 4 }))).toThrow('unsupported packed snapshot version 4');
    expect(() => load(JSON.stringify({ ...STORED, path: [0, 5] }))).toThrow('snapshot covers 5 tiles, not 168');
    expect(() => load(JSON.stringify({ ...STORED, defs: ['burrow', 'castle'] }))).toThrow('unknown building or node "castle"');
  });
});
