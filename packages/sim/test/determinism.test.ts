import { describe, expect, it } from 'vitest';
import {
  advance,
  createWorld,
  cycleLength,
  fastForward,
  fromSnapshot,
  periodicHash,
  placeNode,
  replay,
  rng,
  stateHash,
  toSnapshot,
  type Command,
  type Dir,
  type Scheduled,
} from '../src/index.ts';
import { content } from './helpers.ts';

const players = [
  { x: 12, y: 12 },
  { x: 28, y: 14 },
];
/** Each player gets a few nodes just outside where their ring road will run. */
function newWorld() {
  const w = createWorld({ content, width: 40, height: 28, seed: 42, players, generateNodes: false });
  for (const p of players) {
    placeNode(w, 'shrub', p.x, p.y - 3);
    placeNode(w, 'rock', p.x + 3, p.y);
    placeNode(w, 'clover_patch', p.x, p.y + 3);
    placeNode(w, 'vein', p.x + 3, p.y + 2);
  }
  return w;
}

/** A working economy for each player: a flagstone ring around the burrow, fed by one home. */
function setupLog(): Scheduled[] {
  const cmds: Command[] = [];
  players.forEach((p, player) => {
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++)
        if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) cmds.push({ type: 'path', player, x: p.x + dx, y: p.y + dy, path: 'flagstone' });
    cmds.push({ type: 'build', player, building: 'home', x: p.x - 3, y: p.y, rot: 1 });
  });
  return cmds.map((cmd, seq) => ({ tick: 0, seq: seq - 1000, cmd }));
}

/** A random but reproducible command log during day 0: lots of paths, some homes, workshops and recipes. */
function randomLog(seed: number): Scheduled[] {
  const r = rng(seed);
  const log: Scheduled[] = setupLog();
  const recipes = ['mulch', 'clover_tea', 'mortar', 'trinket', 'burrow_brick'];
  for (let seq = 0; seq < 400; seq++) {
    const player = r.int(2);
    const p = players[player]!;
    const x = p.x + r.int(15) - 7;
    const y = p.y + r.int(15) - 7;
    const roll = r.int(20);
    let cmd: Command;
    if (roll < 14) cmd = { type: 'path', player, x, y, path: r.int(2) ? 'dirt' : 'flagstone' };
    else if (roll < 17) cmd = { type: 'build', player, building: 'home', x, y, rot: r.int(4) as Dir };
    else if (roll < 18) cmd = { type: 'build', player, building: 'workshop_small', x, y, rot: r.int(4) as Dir };
    else cmd = { type: 'setRecipe', player, id: r.int(60), recipe: recipes[r.int(recipes.length)]! };
    log.push({ tick: 1 + Math.floor(seq / 4), seq, cmd });
  }
  return log;
}

describe('determinism', () => {
  const log = randomLog(7);
  const end = cycleLength(newWorld()) * 3;

  it('the same commands always give the same state', () => {
    const a = newWorld();
    const b = newWorld();
    advance(a, log, end);
    advance(b, log, end);
    expect(stateHash(a)).toBe(stateHash(b));
    // The scenario actually exercises the economy.
    expect(a.players.some((p) => p.lastDayIncome > 0)).toBe(true);
  });

  it('resuming from a snapshot matches a full run', () => {
    const full = newWorld();
    advance(full, log, end);

    const part = newWorld();
    advance(part, log, 61);
    const resumed = fromSnapshot(content, JSON.parse(JSON.stringify(toSnapshot(part))));
    advance(resumed, log, end);
    expect(stateHash(resumed)).toBe(stateHash(full));
  });

  it('with no new commands, every day repeats exactly', () => {
    const w = newWorld();
    const cycle = cycleLength(w);
    advance(w, log, cycle); // all commands land during day 0
    const samples: number[][] = [];
    for (let day = 1; day <= 3; day++) {
      const marks: number[] = [];
      for (const phase of [0, 37, 100, 147, 150]) {
        advance(w, [], day * cycle + phase + 1);
        marks.push(periodicHash(w));
      }
      advance(w, [], (day + 1) * cycle + 1);
      marks.push(w.players[0]!.lastDayIncome, w.players[1]!.lastDayIncome);
      samples.push(marks);
    }
    expect(samples[0]!.slice(-2).some((income) => income > 0)).toBe(true);
    expect(samples[1]).toEqual(samples[0]);
    expect(samples[2]).toEqual(samples[0]);
  });
});

describe('fastForward', () => {
  it('matches stepping every hop, from any starting point to any target', () => {
    const log = randomLog(11);
    const cycle = cycleLength(newWorld());
    for (const [from, to] of [
      [cycle, cycle * 9],
      [cycle + 37, cycle * 7 + 5],
      [cycle * 2 + 150, cycle * 4],
      [cycle + 1, cycle + 90],
    ] as const) {
      const slow = newWorld();
      const fast = newWorld();
      advance(slow, log, from);
      advance(fast, log, from);
      advance(slow, [], to);
      fastForward(fast, to);
      expect(fast.tick).toBe(to);
      expect(stateHash(fast)).toBe(stateHash(slow));
    }
  });
});

describe('replay', () => {
  const cycle = cycleLength(newWorld());
  // Quiet gaps of several days, commands mid-day, at a dawn and at night, and two on one tick.
  const late: Scheduled[] = [
    { tick: 9 * cycle + 37, seq: 0, cmd: { type: 'path', player: 0, x: 14, y: 10, path: null } },
    { tick: 9 * cycle + 37, seq: 1, cmd: { type: 'path', player: 0, x: 14, y: 10, path: 'dirt' } },
    { tick: 15 * cycle, seq: 2, cmd: { type: 'build', player: 1, building: 'home', x: 31, y: 14, rot: 1 } },
    { tick: 22 * cycle - 1, seq: 3, cmd: { type: 'path', player: 1, x: 30, y: 12, path: null } },
  ];

  for (const seed of [7, 8, 9])
    it(`gives the same state as stepping every hop (seed ${seed})`, () => {
      const log = [...randomLog(seed), ...late];
      for (const to of [9 * cycle + 37, 15 * cycle, 30 * cycle + 5]) {
        const slow = newWorld();
        const fast = newWorld();
        advance(slow, log, to);
        replay(fast, log, to);
        expect(fast.tick).toBe(to);
        expect(stateHash(fast)).toBe(stateHash(slow));
      }
    });

  it('crosses a very long quiet gap before a command quickly', () => {
    const w = newWorld();
    const tick = 200_000 * cycle + 5;
    const started = performance.now();
    replay(w, [...setupLog(), { tick, seq: 0, cmd: { type: 'clear', player: 0 } }], tick + 10);
    expect(w.tick).toBe(tick + 10);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
