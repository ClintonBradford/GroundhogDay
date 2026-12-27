import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { ACTIVITY_RESOLUTION_MS } from '../../convex/game';
import { UNUSED_SEAT_MS } from '../../convex/limits';
import { allowGuests, backend, newWorld, refusal, restore, signIn, type Backend } from './setup.ts';

afterEach(restore);

/** Somebody at a browser of their own, signed in or not. */
type Person = { as: Pick<Backend, 'query' | 'mutation'>; sessionId: string };
const person = async (t: Backend, name: string): Promise<Person> => ({ as: (await signIn(t, name)).as, sessionId: `${name}'s browser` });
const guest = (t: Backend, name: string): Person => ({ as: t, sessionId: `${name}'s browser` });

const join = ({ as, sessionId }: Person, worldId: Id<'worlds'>, seat?: number) => as.mutation(api.worlds.join, { worldId, sessionId, name: 'Guest', seat });
const leave = ({ as, sessionId }: Person, worldId: Id<'worlds'>) => as.mutation(api.seats.leave, { worldId, sessionId });
const visit = ({ as, sessionId }: Person, worldId: Id<'worlds'>) => as.mutation(api.seats.visit, { worldId, sessionId });
const seats = async ({ as, sessionId }: Person, worldId: Id<'worlds'>) => (await as.query(api.seats.of, { worldId, sessionId }))!;
const build = ({ as, sessionId }: Person, worldId: Id<'worlds'>) => as.mutation(api.commands.submit, { worldId, sessionId, cmd: { type: 'path', x: 11, y: 11, path: 'dirt' } });
const names = async (who: Person, worldId: Id<'worlds'>) => (await seats(who, worldId)).seats.map((s) => s?.name ?? null);

describe('sitting down', () => {
  it('needs a sign-in, but watching does not', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const stranger = guest(t, 'stranger');
    expect(await refusal(join(stranger, worldId))).toBe('Sign in to play');
    expect(await seats(stranger, worldId)).toEqual({ mine: null, claim: null, seats: [null, null], canSit: false, completeAt: null, chat: null });
    expect(await refusal(build(stranger, worldId))).toBe('You have no seat in this world');
  });

  it('gives an account one seat, which is theirs in any browser', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const ann = await person(t, 'Ann');
    const phone = { ...ann, sessionId: 'another' };
    expect(await join(ann, worldId, 1)).toBe(1);
    expect((await seats(phone, worldId)).mine).toBe(1);
    expect(await join(phone, worldId, 0)).toBe(1);
    await build(phone, worldId);
    expect((await t.query(api.commands.after, { worldId, after: { tick: 0, seq: -1 } })).map((c) => c.cmd.player)).toEqual([1]);
    // The browser alone isn't enough, once an account has the seat.
    expect(await refusal(build(guest(t, 'Ann'), worldId))).toBe('You have no seat in this world');
    expect(await names(ann, worldId)).toEqual([null, 'Ann']);
    expect((await phone.as.query(api.worlds.mine, { sessionId: 'another' })).map((w) => w._id)).toEqual([worldId]);
  });

  it('takes the seat asked for, or else the first one free, and none that somebody uses', async () => {
    const t = backend();
    const worldId = await newWorld(t, { seats: 3 });
    const [ann, bob, cat, dan] = await Promise.all(['Ann', 'Bob', 'Cat', 'Dan'].map((n) => person(t, n)));
    expect(await join(ann!, worldId, 1)).toBe(1);
    expect(await refusal(join(bob!, worldId, 1))).toBe('That seat is taken');
    for (const seat of [-1, 3, 0.5, NaN]) expect(await refusal(join(bob!, worldId, seat))).toBe('That seat is taken');
    expect(await join(bob!, worldId)).toBe(0);
    expect(await join(cat!, worldId)).toBe(2);
    expect(await refusal(join(dan!, worldId))).toBe('This world is full');
  });

  it('refuses a missing or oversized session token', async () => {
    allowGuests();
    const t = backend();
    const worldId = await newWorld(t);
    for (const sessionId of ['', 'x'.repeat(65)]) expect(await refusal(join({ as: t, sessionId }, worldId))).toBe('Bad session');
  });

  it('is over once a world is complete, but looking is not', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const [ann, bob] = [await person(t, 'Ann'), await person(t, 'Bob')];
    await join(ann, worldId);
    vi.advanceTimersByTime(60_000);
    await t.run(async (ctx) => ctx.db.patch('worlds', worldId, { completedAt: 1 }));
    expect(await refusal(join(bob, worldId))).toBe('This world is complete');
    expect(await join(ann, worldId)).toBe(0);
    expect((await seats(bob, worldId)).completeAt).toBeLessThan(Date.now());
  });
});

describe('seats from before accounts', () => {
  /** A seat taken in Ann's browser by a guest. */
  async function before(t: Backend) {
    const worldId = await newWorld(t);
    allowGuests();
    const ann = guest(t, 'Ann');
    await join(ann, worldId);
    await build(ann, worldId);
    vi.unstubAllEnvs();
    return { worldId, ann };
  }

  it('can be claimed in that browser by signing in, and not in any other', async () => {
    const t = backend();
    const { worldId, ann } = await before(t);
    expect(await seats(ann, worldId)).toMatchObject({ mine: null, claim: 0, canSit: false });
    expect(await refusal(build(ann, worldId))).toMatch(/Sign in and claim/);
    const bob = await person(t, 'Bob');
    expect((await seats(bob, worldId)).claim).toBeNull();
    expect(await refusal(join(bob, worldId, 0))).toBe('That seat is taken');

    const signedIn = await person(t, 'Ann');
    expect(await seats(signedIn, worldId)).toMatchObject({ mine: null, claim: 0, canSit: true });
    // Pages from before this ask for no seat in particular.
    expect(await join(signedIn, worldId)).toBe(0);
    expect(await seats(signedIn, worldId)).toMatchObject({ mine: 0, claim: null });
    expect((await seats(ann, worldId)).claim).toBeNull();
    await build(signedIn, worldId);
  });

  it('count as used when they last built, in worlds that kept no list', async () => {
    const t = backend();
    const { worldId } = await before(t);
    const legacy = () => t.run(async (ctx) => ctx.db.patch('worlds', worldId, { roster: undefined }));
    await legacy();
    const bob = await person(t, 'Bob');
    vi.advanceTimersByTime(UNUSED_SEAT_MS - 1000);
    expect(await refusal(join(bob, worldId, 0))).toBe('That seat is taken');
    await legacy();
    vi.advanceTimersByTime(2000);
    expect(await join(bob, worldId, 0)).toBe(0);
  });
});

describe('leaving', () => {
  it('frees the seat for somebody else, who goes on where its commands and allowance stopped', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const [ann, bob] = [await person(t, 'Ann'), await person(t, 'Bob')];
    await join(ann, worldId, 0);
    const first = await build(ann, worldId);
    const row = () => t.run(async (ctx) => (await ctx.db.query('players').collect()).map(({ seat, nextSeq, tokens }) => ({ seat, nextSeq, tokens })));
    const used = await row();
    await leave(ann, worldId);
    expect(await names(ann, worldId)).toEqual([null, null]);
    expect(await refusal(build(ann, worldId))).toBe('You have no seat in this world');
    expect(await refusal(leave(ann, worldId))).toBe('You have no seat in this world');
    expect((await ann.as.query(api.worlds.mine, { sessionId: ann.sessionId })).length).toBe(0);

    expect(await join(bob, worldId, 0)).toBe(0);
    expect(await row()).toEqual(used);
    // In the same hop, two commands must still differ.
    const second = await build(bob, worldId);
    expect(second.tick).toBe(first.tick);
    expect(second.seq).toBeGreaterThan(first.seq);
    expect(await join(ann, worldId)).toBe(1);
  });
});

describe('a seat nobody uses', () => {
  it('can be taken over after 3 days away, however much was built', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const [ann, bob, cat] = [await person(t, 'Ann'), await person(t, 'Bob'), await person(t, 'Cat')];
    await join(ann, worldId);
    await build(ann, worldId);
    await join(bob, worldId);
    vi.advanceTimersByTime(UNUSED_SEAT_MS - 1000);
    expect(await refusal(join(cat, worldId))).toBe('This world is full');
    // Looking in is enough to keep it.
    await visit(bob, worldId);
    vi.advanceTimersByTime(2000);
    expect(await refusal(join(cat, worldId, 1))).toBe('That seat is taken');
    expect(await join(cat, worldId)).toBe(0);
    expect(await names(cat, worldId)).toEqual(['Cat', 'Bob']);
    expect((await seats(ann, worldId)).mine).toBeNull();
    expect(await refusal(build(ann, worldId))).toBe('You have no seat in this world');
  });

  it('stays with somebody who comes back before anyone wants it', async () => {
    const t = backend();
    const worldId = await newWorld(t, { seats: 1 });
    const [ann, bob] = [await person(t, 'Ann'), await person(t, 'Bob')];
    await join(ann, worldId);
    vi.advanceTimersByTime(2 * UNUSED_SEAT_MS);
    await build(ann, worldId);
    expect(await refusal(join(bob, worldId, 0))).toBe('That seat is taken');
  });
});

describe('visits', () => {
  it('are noted when a player comes, then at most hourly, and those who only watch keep the world but no seat', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const ann = await person(t, 'Ann');
    await join(ann, worldId);
    const world = () => t.run(async (ctx) => (await ctx.db.get('worlds', worldId))!);
    await visit(ann, worldId);
    const { lastActiveAt, roster } = await world();
    const start = roster![0]!.seenAt;
    expect(start).toBeGreaterThanOrEqual(lastActiveAt!);
    vi.advanceTimersByTime(ACTIVITY_RESOLUTION_MS / 2);
    await visit(ann, worldId);
    expect(await world()).toMatchObject({ lastActiveAt, roster: [{ seat: 0, name: 'Ann', seenAt: start }] });
    vi.advanceTimersByTime(ACTIVITY_RESOLUTION_MS);
    // By now she counts as away, as of her last visit.
    await t.finishInProgressScheduledFunctions();
    const left = (await world()).roster![0]!.seenAt;
    await visit(guest(t, 'stranger'), worldId);
    expect((await world()).lastActiveAt).toBeGreaterThan(left);
    expect((await world()).roster![0]!.seenAt).toBe(left);
    await visit(ann, worldId);
    expect((await world()).roster![0]!.seenAt).toBeGreaterThan(left);
  });
});

describe('names', () => {
  it('follow a changed Discord name at the next sign-in', async () => {
    const t = backend();
    const worldId = await newWorld(t);
    const { as, userId } = await signIn(t, 'Ann');
    const ann = { as, sessionId: 'x' };
    await join(ann, worldId, 1);
    const profile = { id: '1', username: 'ann', name: 'Annabel', email: 'a@example.com', emailVerified: true, avatarUrl: 'https://example.com/a.png' };
    await t.mutation(internal.users.onSignIn, { userId, method: { name: 'discord', profile } });
    expect(await names(ann, worldId)).toEqual([null, 'Annabel']);
    expect(await as.query(api.users.me)).toMatchObject({ name: 'Annabel' });
  });
});
