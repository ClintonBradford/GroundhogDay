import { afterEach, describe, expect, it, vi } from 'vitest';
import { SIM_RULES } from '@groundhog/sim';
import { api } from '../../convex/_generated/api';
import { MAX_SEATS, NEW_WORLD_CONTENT } from '../../convex/game';
import { UNUSED_SEAT_MS } from '../../convex/limits';
import type { Id } from '../../convex/_generated/dataModel';
import { backend, newWorld, refusal, restore, signIn, type Backend } from './setup.ts';

afterEach(restore);

const HOUR = 3_600_000;

describe('worlds.create', () => {
  it('needs a sign-in', async () => {
    const t = backend();
    expect(await refusal(t.mutation(api.worlds.create, { name: 'x', seats: 2 }))).toBe('Sign in to create a world');
    expect(await t.query(api.worlds.anonymousCreate)).toBe(false);
  });

  it('refuses a session that has ended', async () => {
    const t = backend();
    const stranger = t.withIdentity({ subject: 'not-a-session' });
    expect(await refusal(stranger.mutation(api.worlds.create, { name: 'x', seats: 2 }))).toBe('Sign in to create a world');
  });

  it('is open to anyone where ANONYMOUS_WORLDS allows it', async () => {
    vi.stubEnv('ANONYMOUS_WORLDS', 'allow');
    const t = backend();
    await t.mutation(api.worlds.create, { name: 'x', seats: 2 });
    expect(await t.query(api.worlds.anonymousCreate)).toBe(true);
  });

  it('limits each player to 5 worlds an hour', async () => {
    const t = backend();
    const alice = await signIn(t, 'Alice');
    const bob = await signIn(t, 'Bob');
    const create = (who: typeof alice) => who.as.mutation(api.worlds.create, { name: 'x', seats: 1 });
    for (let i = 0; i < 5; i++) await create(alice);
    expect(await refusal(create(alice))).toMatch(/at most 5 worlds an hour/);
    await create(bob);
    vi.advanceTimersByTime(HOUR + 1);
    await create(alice);
  });

  it('takes a fast clock only on test deployments', async () => {
    const t = backend();
    const { as } = await signIn(t);
    const fast = () => as.mutation(api.worlds.create, { name: 'x', seats: 1, hopMs: 100 });
    expect(await refusal(fast())).toMatch(/only for testing/);
    vi.stubEnv('ANONYMOUS_WORLDS', 'allow');
    const world = await t.query(api.worlds.get, { worldId: await fast() });
    expect(world!.hopMs).toBe(100);
  });

  it('refuses a seat count off the scale', async () => {
    const t = backend();
    const { as } = await signIn(t);
    for (const seats of [0, MAX_SEATS + 1, 1.5, NaN]) expect(await refusal(as.mutation(api.worlds.create, { name: 'x', seats }))).toMatch(/seats must be/);
  });
});

describe('the content a world runs on', () => {
  it('is recorded when it is created, and used for everything after', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    await t.mutation(api.worlds.join, { worldId, sessionId: 'ann', name: 'Ann' });
    const set = (content?: string) => t.run(async (ctx) => ctx.db.patch('worlds', worldId, { content }));
    const used = async () => (await t.query(api.worlds.get, { worldId }))!.content;
    const submit = () => t.mutation(api.commands.submit, { worldId, sessionId: 'ann', cmd: { type: 'clear' } });
    expect(await t.run(async (ctx) => (await ctx.db.get('worlds', worldId))!.content)).toBe(NEW_WORLD_CONTENT);
    expect(await used()).toBe(NEW_WORLD_CONTENT);
    await set('elsewhere');
    expect(await used()).toBe('elsewhere');
    await expect(submit()).rejects.toThrow('unknown content elsewhere');
    // Worlds from before it was recorded.
    await set(undefined);
    expect(await used()).toBe('starter');
    await submit();
  });
});

describe('what anyone can read', () => {
  it('leaves out session tokens and who created the world', async () => {
    const t = backend();
    const worldId = await newWorld(t, { listed: true });
    await t.mutation(api.worlds.join, { worldId, sessionId: 'secret-session', name: 'Ann' });
    const world = await t.query(api.worlds.get, { worldId });
    expect(Object.keys(world!).sort()).toEqual(['content', 'hopMs', 'name', 'players', 'rules', 'seats', 'startedAt']);
    expect(world!.players).toEqual([{ seat: 0, name: 'Ann' }]);
    expect(world!.rules).toBe(SIM_RULES);
    const listed = await t.query(api.worlds.list);
    expect(listed).toHaveLength(1);
    expect(JSON.stringify([world, listed])).not.toContain('secret-session');
    expect(listed[0]).not.toHaveProperty('createdBy');
  });
});

describe('finding worlds', () => {
  it('lists only those whose creator chose to', async () => {
    const t = backend();
    await newWorld(t);
    const open = await newWorld(t, { listed: true });
    expect((await t.query(api.worlds.list)).map((w) => w._id)).toEqual([open]);
  });

  it("shows people the worlds they sit in or created, newest first, and nobody else's", async () => {
    const t = backend();
    const alice = await signIn(t, 'Alice');
    const mine = (who: Pick<typeof t, 'query'>, sessionId: string) => who.query(api.worlds.mine, { sessionId }).then((ws) => ws.map((w) => w._id));
    const created = await alice.as.mutation(api.worlds.create, { name: 'a', seats: 2 });
    vi.advanceTimersByTime(1000);
    const joined = await newWorld(t);
    await t.mutation(api.worlds.join, { worldId: joined, sessionId: 'alice', name: 'Alice' });
    await t.mutation(api.worlds.join, { worldId: created, sessionId: 'alice', name: 'Alice' });
    expect(await mine(alice.as, 'alice')).toEqual([joined, created]);
    expect(await mine(alice.as, 'another browser')).toEqual([created]);
    expect(await mine(t, 'alice')).toEqual([joined, created]);
    expect(await mine(t, 'stranger')).toEqual([]);
  });
});

describe("players' names in the lobby", () => {
  const names = async (t: Backend) => (await t.query(api.worlds.list))[0]!.players;
  const join = (t: Backend, worldId: Id<'worlds'>, name: string) => t.mutation(api.worlds.join, { worldId, sessionId: name, name });

  it("don't come from the players' own rows, which change with every command", async () => {
    const t = backend();
    const worldId = await newWorld(t, { listed: true, seats: 3 });
    expect(await names(t)).toEqual([]);
    await join(t, worldId, 'Ann');
    await join(t, worldId, 'Bob');
    await t.run(async (ctx) => {
      for (const p of await ctx.db.query('players').collect()) await ctx.db.patch('players', p._id, { name: 'changed' });
    });
    expect(await names(t)).toEqual(['Ann', 'Bob']);
  });

  it('follow a seat to its new player', async () => {
    const t = backend();
    const worldId = await newWorld(t, { listed: true, seats: 2 });
    await join(t, worldId, 'Ann');
    await join(t, worldId, 'Bob');
    await t.mutation(api.commands.submit, { worldId, sessionId: 'Bob', cmd: { type: 'clear' } });
    vi.advanceTimersByTime(UNUSED_SEAT_MS + 1000);
    await join(t, worldId, 'Cat');
    expect(await names(t)).toEqual(['Cat', 'Bob']);
  });

  it('are found for worlds from before they were copied', async () => {
    const t = backend();
    const worldId = await newWorld(t, { listed: true, seats: 3 });
    await join(t, worldId, 'Ann');
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { playerNames: undefined }));
    expect(await names(t)).toEqual(['Ann']);
    await join(t, worldId, 'Bob');
    expect(await names(t)).toEqual(['Ann', 'Bob']);
  });
});

describe('worlds.join', () => {
  it('hands out seats in order, and gives a returning session its own seat back', async () => {
    const t = backend();
    const worldId = await newWorld(t, { seats: 2 });
    const join = (sessionId: string) => t.mutation(api.worlds.join, { worldId, sessionId, name: sessionId });
    expect(await join('ann')).toBe(0);
    expect(await join('bob')).toBe(1);
    expect(await join('ann')).toBe(0);
    expect(await refusal(join('cat'))).toBe('This world is full');
    expect((await t.query(api.worlds.get, { worldId }))!.players).toHaveLength(2);
  });

  it('gives a seat nobody has used for a day to a newcomer, but never one that has been played', async () => {
    const t = backend();
    const worldId = await newWorld(t, { seats: 2 });
    const join = (sessionId: string) => t.mutation(api.worlds.join, { worldId, sessionId, name: sessionId });
    await join('player');
    await join('squatter');
    await t.mutation(api.commands.submit, { worldId, sessionId: 'player', cmd: { type: 'path', x: 11, y: 11, path: 'dirt' } });
    vi.advanceTimersByTime(UNUSED_SEAT_MS - 1000);
    expect(await refusal(join('newcomer'))).toBe('This world is full');
    vi.advanceTimersByTime(2000);
    expect(await join('newcomer')).toBe(1);
    expect(await refusal(join('squatter'))).toBe('This world is full');
    expect(await join('player')).toBe(0);
  });

  it("keeps every seat in worlds from before players' rows recorded whether they had built", async () => {
    const t = backend();
    const worldId = await newWorld(t, { seats: 1 });
    await t.mutation(api.worlds.join, { worldId, sessionId: 'builder', name: 'x' });
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { nextSeq: 12 }));
    vi.advanceTimersByTime(2 * UNUSED_SEAT_MS);
    expect(await refusal(t.mutation(api.worlds.join, { worldId, sessionId: 'newcomer', name: 'x' }))).toBe('This world is full');
  });

  it('refuses a missing or oversized session token', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    for (const sessionId of ['', 'x'.repeat(65)]) expect(await refusal(t.mutation(api.worlds.join, { worldId, sessionId, name: 'x' }))).toBe('Bad session');
  });

  it('counts as activity, at most hourly', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const lastActiveAt = () => t.run(async (ctx) => (await ctx.db.get('worlds', worldId))!.lastActiveAt!);
    const created = await lastActiveAt();
    vi.advanceTimersByTime(HOUR / 2);
    await t.mutation(api.worlds.join, { worldId, sessionId: 'ann', name: 'Ann' });
    expect(await lastActiveAt()).toBe(created);
    vi.advanceTimersByTime(HOUR);
    await t.mutation(api.worlds.join, { worldId, sessionId: 'ann', name: 'Ann' });
    expect(await lastActiveAt()).toBe(Date.now());
  });
});
