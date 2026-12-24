import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../convex/_generated/api';
import { backend, newWorld, refusal, restore, signIn } from './setup.ts';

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

  it('refuses a seat count off the scale', async () => {
    const t = backend();
    const { as } = await signIn(t);
    for (const seats of [0, 5, 1.5, NaN]) expect(await refusal(as.mutation(api.worlds.create, { name: 'x', seats }))).toMatch(/seats must be/);
  });
});

describe('what anyone can read', () => {
  it('leaves out session tokens and who created the world', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    await t.mutation(api.worlds.join, { worldId, sessionId: 'secret-session', name: 'Ann' });
    const world = await t.query(api.worlds.get, { worldId });
    expect(Object.keys(world!).sort()).toEqual(['hopMs', 'name', 'players', 'seats', 'startedAt']);
    expect(world!.players).toEqual([{ seat: 0, name: 'Ann' }]);
    const listed = await t.query(api.worlds.list);
    expect(listed).toHaveLength(1);
    expect(JSON.stringify([world, listed])).not.toContain('secret-session');
    expect(listed[0]).not.toHaveProperty('createdBy');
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
