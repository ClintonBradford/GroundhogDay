import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkContent, starterContent } from '@groundhog/content';
import { advance, fromSnapshot, SIM_RULES, SNAPSHOT_VERSION, stateHash, unpackSnapshot } from '@groundhog/sim';
import { api, internal } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { CONTENT, contentOf, cycleHops as cycleHopsOf, DEFAULT_HOP_MS, NEW_WORLD_CONTENT, snapshotRunAt, SNAPSHOT_MARGIN_MS, snapshotTarget, tickAt } from '../../convex/game';
import { allowGuests, backend, newWorld, refusal, restore, type Backend } from './setup.ts';

beforeEach(allowGuests);
afterEach(restore);

const content = contentOf({ content: NEW_WORLD_CONTENT });
const cycleHops = cycleHopsOf({ content: NEW_WORLD_CONTENT });
const CYCLE_MS = cycleHops * DEFAULT_HOP_MS;
const path = (x = 11, y = 11) => ({ type: 'path' as const, x, y, path: 'dirt' });

async function seated(t: Backend) {
  const worldId = await newWorld(t, { seats: 1 });
  await t.mutation(api.worlds.join, { worldId, sessionId: 'ann', name: 'Ann' });
  return worldId;
}
const submit = (t: Backend, worldId: Id<'worlds'>, x = 11, y = 11) => t.mutation(api.commands.submit, { worldId, sessionId: 'ann', cmd: path(x, y) });
const world = (t: Backend, worldId: Id<'worlds'>) => t.run(async (ctx) => (await ctx.db.get('worlds', worldId))!);
const snapshots = (t: Backend, worldId: Id<'worlds'>) =>
  t.run(async (ctx) => await ctx.db.query('snapshots').withIndex('by_world_tick', (q) => q.eq('worldId', worldId)).collect());
/** A stand-in state for snapshots whose contents don't matter. */
const data = '{}';
const commands = (t: Backend, worldId: Id<'worlds'>) =>
  t.run(async (ctx) => await ctx.db.query('commands').withIndex('by_world_tick', (q) => q.eq('worldId', worldId)).collect());

/** Let time pass and any job that falls due run to its end. */
async function pass(t: Backend, ms: number) {
  vi.advanceTimersByTime(ms);
  await t.finishInProgressScheduledFunctions();
}

describe('snapshot timing', () => {
  it('runs once the boundary after the command has settled', () => {
    const w = { startedAt: 1000, hopMs: DEFAULT_HOP_MS };
    for (const tick of [0, 1, cycleHops - 1, cycleHops, cycleHops * 7 + 3]) {
      const at = snapshotRunAt(w, tick);
      expect(snapshotTarget(w, at)).toBe((Math.floor(tick / cycleHops) + 1) * cycleHops);
      expect(tickAt(w, at - SNAPSHOT_MARGIN_MS)).toBeGreaterThanOrEqual(snapshotTarget(w, at));
    }
  });
});

describe('snapshots', () => {
  it('are not taken for a world nobody plays', async () => {
    const t = backend();
    const worldId = await seated(t);
    await pass(t, 5 * CYCLE_MS);
    expect((await world(t, worldId)).snapshotDue).toBeUndefined();
    expect((await snapshots(t, worldId)).map((s) => s.tick)).toEqual([0]);
  });

  it('match a replay of the log, then stop when the commands do', async () => {
    const t = backend();
    const worldId = await seated(t);
    const first = await t.query(api.snapshots.latest, { worldId });
    await submit(t, worldId, 11, 11);
    vi.advanceTimersByTime(2000);
    await submit(t, worldId, 12, 11);
    // One pending job, however many commands arrive before it runs.
    expect(await t.run(async (ctx) => await ctx.db.system.query('_scheduled_functions').collect())).toHaveLength(1);

    await pass(t, CYCLE_MS + SNAPSHOT_MARGIN_MS + 1000);
    const [, taken] = await snapshots(t, worldId);
    expect(taken!.tick).toBe(cycleHops);
    const replayed = fromSnapshot(content, JSON.parse(first!.data));
    advance(replayed, await t.query(api.commands.after, { worldId, after: { tick: 0, seq: -1 } }), cycleHops);
    expect(replayed.path.filter((p) => p > 0)).toHaveLength(2);
    expect(taken!.hash).toBe(stateHash(replayed));
    const latest = (await t.query(api.snapshots.latest, { worldId }))!;
    expect(latest).toMatchObject({ tick: cycleHops, hash: taken!.hash });
    expect(stateHash(fromSnapshot(content, JSON.parse(latest.data)))).toBe(latest.hash);
    // What clients stay subscribed to leaves the state out.
    expect(await t.query(api.snapshots.latestHash, { worldId })).toEqual({ tick: cycleHops, hash: taken!.hash, rules: SIM_RULES });

    expect((await world(t, worldId)).snapshotDue).toBeUndefined();
    await pass(t, 3 * CYCLE_MS);
    expect(await snapshots(t, worldId)).toHaveLength(2);
  });

  it('are packed, except for pages too old to read that', async () => {
    const t = backend();
    const worldId = await seated(t);
    const packed = (await t.query(api.snapshots.latest, { worldId, packed: true }))!;
    const plain = (await t.query(api.snapshots.latest, { worldId }))!;
    expect(JSON.parse(plain.data)).toMatchObject({ version: SNAPSHOT_VERSION, tick: 0 });
    expect(stateHash(fromSnapshot(content, JSON.parse(plain.data)))).toBe(plain.hash);
    expect(JSON.stringify(unpackSnapshot(content, packed.data))).toBe(plain.data);
    expect(packed.data.length).toBeLessThan(plain.data.length / 5);
  });

  it('carry on from a plain one stored before they were packed', async () => {
    const t = backend();
    const worldId = await seated(t);
    const { data: plain } = (await t.query(api.snapshots.latest, { worldId }))!;
    await t.run(async (ctx) => ctx.db.patch('snapshotData', (await ctx.db.query('snapshotData').first())!._id, { data: plain }));
    for (const packed of [true, undefined]) expect((await t.query(api.snapshots.latest, { worldId, packed }))!.data).toBe(plain);
    await submit(t, worldId);
    await pass(t, CYCLE_MS + SNAPSHOT_MARGIN_MS + 1000);
    const replayed = fromSnapshot(content, JSON.parse(plain));
    advance(replayed, await t.query(api.commands.after, { worldId, after: { tick: 0, seq: -1 } }), cycleHops);
    expect((await snapshots(t, worldId)).at(-1)).toMatchObject({ tick: cycleHops, hash: stateHash(replayed) });
  });

  it('keep the latest three, and the commands those need', async () => {
    const t = backend();
    const worldId = await seated(t);
    for (let day = 0; day < 6; day++) {
      await submit(t, worldId, 5 + day, 11);
      await pass(t, CYCLE_MS + SNAPSHOT_MARGIN_MS + 1000);
      await pass(t, 0);
    }
    const kept = (await snapshots(t, worldId)).map((s) => s.tick);
    expect(kept).toHaveLength(3);
    expect(await t.run(async (ctx) => (await ctx.db.query('snapshotData').collect()).length)).toBe(3);
    const log = await commands(t, worldId);
    expect(log.length).toBeGreaterThan(0);
    expect(Math.min(...log.map((c) => c.tick))).toBeGreaterThanOrEqual(kept[0]!);
  });

  it('are refused, and tried again, when a command turns up that the replay did not see', async () => {
    const t = backend();
    const worldId = await seated(t);
    await submit(t, worldId);
    const { snapshotDue: due } = await world(t, worldId);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await t.mutation(internal.snapshots.save, {
      worldId,
      due: due!,
      snapshot: { tick: cycleHops, hash: 1, data, completedAt: null, completesAt: null, recheckFrom: 0, recent: 0 },
    });
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
    expect(await snapshots(t, worldId)).toHaveLength(1);
    const { snapshotDue: retry } = await world(t, worldId);
    expect(Math.abs(retry! - (Date.now() + 5000))).toBeLessThan(100);
  });

  it('are ignored from a job that has been replaced', async () => {
    const t = backend();
    const worldId = await seated(t);
    await submit(t, worldId);
    const { snapshotDue: due } = await world(t, worldId);
    const save = { tick: cycleHops, hash: 1, data, completedAt: null, completesAt: null, recheckFrom: 0, recent: 1 };
    await t.mutation(internal.snapshots.save, { worldId, due: due! - 1, snapshot: save });
    expect(await snapshots(t, worldId)).toHaveLength(1);
    expect((await world(t, worldId)).snapshotDue).toBe(due);
  });

  it('still load, and carry on, from before their state moved to a document of its own', async () => {
    const t = backend();
    const worldId = await seated(t);
    const start = (await t.query(api.snapshots.latest, { worldId }))!;
    await t.run(async (ctx) => {
      const [s] = await ctx.db.query('snapshots').collect();
      await ctx.db.delete('snapshotData', s!.dataId!);
      await ctx.db.replace('snapshots', s!._id, { worldId, ...start });
    });
    expect(await t.query(api.snapshots.latest, { worldId })).toEqual(start);
    expect(await t.query(api.snapshots.latestHash, { worldId })).toEqual({ tick: 0, hash: start.hash, rules: SIM_RULES });
    for (let day = 0; day < 3; day++) {
      await submit(t, worldId, 5 + day, 11);
      await pass(t, CYCLE_MS + SNAPSHOT_MARGIN_MS + 1000);
      await pass(t, 0);
    }
    const kept = await snapshots(t, worldId);
    expect(kept).toHaveLength(3);
    expect(kept.every((s) => s.dataId && s.data === undefined)).toBe(true);
  });

  it('are scheduled afresh when the pending job is long overdue', async () => {
    const t = backend();
    const worldId = await seated(t);
    const stale = Date.now() - 10 * 60_000;
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { snapshotDue: stale }));
    await submit(t, worldId);
    expect((await world(t, worldId)).snapshotDue).toBeGreaterThan(Date.now());
  });
});

describe('a world on other content than new worlds get', () => {
  const short = checkContent({
    ...starterContent,
    paths: [...starterContent.paths, { id: 'plank', name: 'Plank', hops: 1, cost: { base: 1, step: 0 } }],
    rules: { ...starterContent.rules, hopsPerDay: 60 },
  });
  const cycle = 60 + starterContent.rules.nightHops;
  beforeEach(() => {
    CONTENT.short = short;
  });
  afterEach(() => {
    delete CONTENT.short;
  });

  it('checks commands and simulates with its own', async () => {
    const t = backend();
    const worldId = await seated(t);
    const plank = () => t.mutation(api.commands.submit, { worldId, sessionId: 'ann', cmd: { ...path(), path: 'plank' } });
    expect(await refusal(plank())).toBe('unknown path');
    // The state at the very start is the same under both.
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { content: 'short' }));
    const start = (await t.query(api.snapshots.latest, { worldId }))!;
    await plank();
    await pass(t, cycle * DEFAULT_HOP_MS + SNAPSHOT_MARGIN_MS + 1000);
    const taken = (await t.query(api.snapshots.latest, { worldId }))!;
    expect(taken.tick).toBe(cycle);
    const replayed = fromSnapshot(short, JSON.parse(start.data));
    advance(replayed, await t.query(api.commands.after, { worldId, after: { tick: 0, seq: -1 } }), cycle);
    expect(replayed.path.filter((p) => p > 0)).toHaveLength(1);
    expect(taken.hash).toBe(stateHash(replayed));
  });
});

describe('the completion prediction', () => {
  it('is dropped by a command in time to change it', async () => {
    const t = backend();
    const worldId = await seated(t);
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { completesAt: 1_000_000 }));
    await submit(t, worldId);
    expect((await world(t, worldId)).completesAt).toBeUndefined();
  });

  it('is stored with the rules it was made under', async () => {
    const t = backend();
    const worldId = await seated(t);
    await submit(t, worldId);
    const due = (await world(t, worldId)).snapshotDue!;
    const { data } = (await t.query(api.snapshots.latest, { worldId }))!;
    const snapshot = { tick: cycleHops, hash: 1, data, completedAt: null, completesAt: 5 * cycleHops, predictedBy: 7, recheckFrom: cycleHops, recent: 0 };
    await t.mutation(internal.snapshots.save, { worldId, due, snapshot });
    expect(await world(t, worldId)).toMatchObject({ completesAt: 5 * cycleHops, predictedBy: 7 });
  });

  it('is marked with the rules in force when a snapshot is taken', async () => {
    const t = backend();
    const worldId = await seated(t);
    // As if the last altar had been filled: a world's completion is then its own prediction.
    await t.run(async (ctx) => {
      const s = (await ctx.db.query('snapshotData').first())!;
      await ctx.db.patch('snapshotData', s._id, { data: JSON.stringify({ ...JSON.parse(s.data), completedAt: 0 }) });
    });
    await submit(t, worldId);
    await pass(t, CYCLE_MS + SNAPSHOT_MARGIN_MS + 1000);
    expect(await world(t, worldId)).toMatchObject({ completedAt: 0, completesAt: 0, predictedBy: SIM_RULES });
  });

  it('counts for nothing once the simulation rules have changed', async () => {
    const t = backend();
    const worldId = await seated(t);
    const { tick } = await submit(t, worldId);
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { completesAt: tick - 1, predictedBy: SIM_RULES + 1, listed: true }));
    expect((await t.query(api.worlds.list, {}))[0]!.completeAt).toBeNull();
    await submit(t, worldId, 12, 11);
    expect((await world(t, worldId)).completesAt).toBeUndefined();
    // Completion that a snapshot has recorded stands whatever the rules.
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { completedAt: tick - 1, predictedBy: SIM_RULES + 1 }));
    expect(await refusal(submit(t, worldId, 13, 11))).toBe('This world is complete');
  });

  for (const field of ['completesAt', 'completedAt'] as const)
    it(`closes the world to commands once it has passed (${field})`, async () => {
      const t = backend();
      const worldId = await seated(t);
      const { tick } = await submit(t, worldId);
      const before = await world(t, worldId);
      const complete = (at: number) => t.run(async (ctx) => ctx.db.patch('worlds', worldId, { [field]: at, predictedBy: SIM_RULES }));
      // A command on the very tick it completes still comes first, as in the simulation.
      await complete(tick);
      await submit(t, worldId, 12, 11);
      await complete(tick - 1);
      expect(await refusal(submit(t, worldId, 13, 11))).toBe('This world is complete');
      expect(await commands(t, worldId)).toHaveLength(2);
      expect((await world(t, worldId)).snapshotDue).toBe(before.snapshotDue);
    });
});
