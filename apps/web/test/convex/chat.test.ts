import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, internal } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { WORLD_TTL_MS } from '../../convex/game';
import { AWAY_AFTER_MS, HERE_EVERY_MS, KEEP_MESSAGES, MAX_MESSAGE, SPEAK_BURST, SPEAK_RATE } from '../../convex/limits';
import { allowGuests, backend, newWorld, refusal, restore, type Backend } from './setup.ts';

beforeEach(allowGuests);
afterEach(restore);

/** A world of three seats where Ann and Bob sit, and somebody else watches. */
async function company() {
  const t = backend();
  const worldId = await newWorld(t, { seats: 3 });
  for (const name of ['Ann', 'Bob']) await t.mutation(api.worlds.join, { worldId, sessionId: name, name });
  const say = (sessionId: string, text: string) => t.mutation(api.chat.say, { worldId, sessionId, text });
  const ping = (sessionId: string, x: number, y: number) => t.mutation(api.chat.ping, { worldId, sessionId, x, y });
  const seats = async (sessionId = 'nobody') => (await t.query(api.seats.of, { worldId, sessionId }))!;
  const log = async () => {
    const { chat } = await seats('Ann');
    return chat ? await t.query(api.chat.log, { chatId: chat }) : null;
  };
  return { t, worldId, say, ping, seats, log };
}
const wait = (ms: number) => vi.advanceTimersByTime(ms);

describe('chat', () => {
  it('goes to players, and not to those who only watch', async () => {
    const { say, seats, log } = await company();
    expect(await log()).toBeNull();
    await say('Ann', '  hello\n\tthere ');
    await say('Bob', 'hi');
    expect(await log()).toMatchObject([
      { n: 1, seat: 0, name: 'Ann', text: 'hello there' },
      { n: 2, seat: 1, name: 'Bob', text: 'hi' },
    ]);
    expect((await seats()).chat).toBeNull();
    expect(await refusal(say('nobody', 'let me in'))).toBe('You have no seat in this world');
  });

  it('refuses nothing at all and too much', async () => {
    const { say, log } = await company();
    expect(await refusal(say('Ann', ' \n '))).toBe('Say something');
    expect(await refusal(say('Ann', 'x'.repeat(MAX_MESSAGE + 1)))).toMatch(/At most/);
    await say('Ann', 'x'.repeat(MAX_MESSAGE));
    expect(await log()).toHaveLength(1);
  });

  it('lets each player send a few at once, pings included, then a steady few', async () => {
    const { say, ping } = await company();
    for (let i = 1; i < SPEAK_BURST; i++) await say('Ann', `${i}`);
    await ping('Ann', 1, 1);
    expect(await refusal(say('Ann', 'more'))).toMatch(/Not so fast/);
    expect(await refusal(ping('Ann', 1, 1))).toMatch(/Not so fast/);
    await say('Bob', 'still me');
    // A little over, because the mock backend gives calls made at once slightly different times.
    wait(1000 / SPEAK_RATE + 20);
    await say('Ann', 'more');
    expect(await refusal(say('Ann', 'and more'))).toMatch(/Not so fast/);
  });

  it('keeps the latest messages, under the name their writer had', async () => {
    const { t, worldId, say, log } = await company();
    for (let i = 1; i <= KEEP_MESSAGES + 5; i++) {
      await say('Ann', `${i}`);
      wait(1000 / SPEAK_RATE);
    }
    await t.mutation(api.seats.leave, { worldId, sessionId: 'Ann' });
    await t.mutation(api.worlds.join, { worldId, sessionId: 'Cat', name: 'Cat', seat: 0 });
    await say('Cat', 'new here');
    const { chat } = (await t.query(api.seats.of, { worldId, sessionId: 'Cat' }))!;
    const messages = await t.query(api.chat.log, { chatId: chat! });
    expect(messages).toHaveLength(KEEP_MESSAGES);
    expect(messages.slice(-2)).toMatchObject([{ n: KEEP_MESSAGES + 5, name: 'Ann' }, { n: KEEP_MESSAGES + 6, name: 'Cat', seat: 0 }]);
    expect((await t.query(api.seats.of, { worldId, sessionId: 'Ann' }))!.chat).toBeNull();
    expect(await log()).toBeNull();
  });
});

describe('pings', () => {
  it('show where each player last pointed', async () => {
    const { t, worldId, ping } = await company();
    await ping('Ann', 1, 2);
    await ping('Bob', 3, 4);
    wait(5000);
    await ping('Ann', 5, 6);
    expect(await t.query(api.chat.pings, { worldId })).toMatchObject([
      { seat: 0, x: 5, y: 6, at: Date.now() },
      { seat: 1, x: 3, y: 4 },
    ]);
    for (const [x, y] of [[-1, 0], [0, 1000], [0.5, 0], [NaN, 0]] as const) expect(await refusal(ping('Bob', x, y))).toMatch(/tile on the map/);
    expect(await refusal(ping('nobody', 1, 1))).toBe('You have no seat in this world');
  });
});

describe('who is online', () => {
  const online = async (seats: Awaited<ReturnType<typeof company>>['seats']) => (await seats()).seats.map((s) => s?.online ?? null);
  const visit = (t: Backend, worldId: Id<'worlds'>, sessionId: string) => t.mutation(api.seats.visit, { worldId, sessionId });
  /** Time passes in steps, so that what is scheduled on the way runs at its own moment. */
  const pass = async (t: Backend, ms: number) => {
    for (let i = 0; i < ms; i += 5000) {
      wait(5000);
      await t.finishInProgressScheduledFunctions();
    }
  };

  it('is whoever has the world open, until a while after they close it', async () => {
    const { t, worldId, seats } = await company();
    expect(await online(seats)).toEqual([false, false, null]);
    await visit(t, worldId, 'Ann');
    await visit(t, worldId, 'nobody');
    expect(await online(seats)).toEqual([true, false, null]);
    let last = 0;
    for (let i = 0; i < 10; i++) {
      await pass(t, HERE_EVERY_MS);
      await visit(t, worldId, 'Ann');
      last = Date.now();
      expect(await online(seats)).toEqual([true, false, null]);
    }
    await pass(t, AWAY_AFTER_MS + 5000);
    expect(await online(seats)).toEqual([false, false, null]);
    expect((await seats()).seats[0]!.seenAt).toBe(last);
    // Nothing is left running, and coming back works as before.
    expect(await t.run(async (ctx) => (await ctx.db.system.query('_scheduled_functions').collect()).filter((f) => f.state.kind === 'pending' && f.name.includes('away')))).toEqual([]);
    await visit(t, worldId, 'Ann');
    expect(await online(seats)).toEqual([true, false, null]);
  });

  it('checks on each player once at a time, and writes the world only when that changes', async () => {
    const { t, worldId } = await company();
    const world = () => t.run(async (ctx) => ctx.db.get('worlds', worldId));
    await visit(t, worldId, 'Ann');
    const before = await world();
    await visit(t, worldId, 'Ann');
    await pass(t, HERE_EVERY_MS);
    await visit(t, worldId, 'Ann');
    expect(await world()).toEqual(before);
    expect(await t.run(async (ctx) => (await ctx.db.system.query('_scheduled_functions').collect()).filter((f) => f.state.kind === 'pending' && f.name.includes('away')).length)).toBe(1);
  });

  it('does not take somebody new in the seat for the player before', async () => {
    const { t, worldId, seats } = await company();
    await visit(t, worldId, 'Ann');
    await t.mutation(api.seats.leave, { worldId, sessionId: 'Ann' });
    await t.mutation(api.worlds.join, { worldId, sessionId: 'Cat', name: 'Cat', seat: 0 });
    expect(await online(seats)).toEqual([false, false, null]);
    await visit(t, worldId, 'Cat');
    await pass(t, HERE_EVERY_MS);
    await visit(t, worldId, 'Cat');
    await pass(t, HERE_EVERY_MS);
    expect(await online(seats)).toEqual([true, false, null]);
  });
});

it('all goes when the world does', async () => {
  const { t, say, ping } = await company();
  await say('Ann', 'hello');
  await ping('Ann', 1, 1);
  wait(WORLD_TTL_MS + 60_000);
  await t.mutation(internal.cleanup.reap, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.run(async (ctx) => [await ctx.db.query('worlds').collect(), await ctx.db.query('chats').collect(), await ctx.db.query('pings').collect()])).toEqual([[], [], []]);
});
