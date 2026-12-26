import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SIM_RULES } from '@groundhog/sim';
import { api } from '../../convex/_generated/api';
import { MAX_SEATS, NEW_WORLD_CONTENT } from '../../convex/game';
import { UNUSED_SEAT_MS } from '../../convex/limits';
import type { Id } from '../../convex/_generated/dataModel';
import { allowGuests, backend, newWorld, refusal, restore, signIn, type Backend } from './setup.ts';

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
    allowGuests();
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
    allowGuests();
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
    allowGuests();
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
  beforeEach(allowGuests);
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
    vi.advanceTimersByTime(UNUSED_SEAT_MS + 1000);
    await t.mutation(api.seats.visit, { worldId, sessionId: 'Bob' });
    await join(t, worldId, 'Cat');
    expect(await names(t)).toEqual(['Cat', 'Bob']);
  });

  it('are found for worlds from before they were copied', async () => {
    const t = backend();
    const worldId = await newWorld(t, { listed: true, seats: 3 });
    await join(t, worldId, 'Ann');
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { roster: undefined }));
    expect(await names(t)).toEqual(['Ann']);
    await join(t, worldId, 'Bob');
    expect(await names(t)).toEqual(['Ann', 'Bob']);
  });
});
