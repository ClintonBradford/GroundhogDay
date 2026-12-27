import { advance, createWorld, fromSnapshot, packSnapshot, SIM_RULES, stateHash, toSnapshot, type Scheduled } from '@groundhog/sim';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Id } from '../convex/_generated/dataModel';
import { contentOf, cycleHops, DEFAULT_HOP_MS, layoutFor, NEW_WORLD_CONTENT } from '../convex/game';
import { canPlay, NetGame, OUTDATED, type NetGameInit } from '../src/game/net-game.ts';

const content = contentOf({ content: NEW_WORLD_CONTENT });
const START = Date.UTC(2026, 0, 1);
const path = (tick: number, x: number): Scheduled => ({ tick, seq: 0, cmd: { type: 'path', player: 0, x, y: 11, path: 'dirt' } });

/** A server with a command log and snapshots of it, as far as NetGame can tell. */
function server(log: Scheduled[]) {
  const layout = layoutFor(1);
  const first = toSnapshot(createWorld({ content, ...layout, seed: 1 }));
  const snapshotAt = (tick: number) => {
    const w = fromSnapshot(content, first);
    advance(w, log, tick);
    return { tick, hash: stateHash(w), data: packSnapshot(content, toSnapshot(w)) };
  };
  const s = {
    latest: snapshotAt(0),
    /** Times the state itself was asked for. */
    downloads: 0,
    /** Where the client had got to when the state last arrived. */
    tickOnArrival: 0,
    offline: false,
    rules: SIM_RULES,
    people: [{ name: 'Ann', online: true, seenAt: START }],
    /** How many queries are followed, besides the commands. */
    listeners: () => listeners.size,
    /** Queries that fail for now. */
    failing: new Set<string>(),
    pings: [] as Array<{ seat: number; x: number; y: number; at: number }>,
    /** Tell clients about a snapshot. */
    announce: (snap: ReturnType<typeof snapshotAt>) => {
      s.latest = snap;
      for (const cb of listeners) cb();
    },
  };
  const listeners = new Set<() => void>();
  const read = (args: { after: Scheduled; limit: number }) =>
    log.filter((c) => c.tick > args.after.tick || (c.tick === args.after.tick && c.seq > args.after.seq)).slice(0, args.limit);
  const client = {
    query: async (ref: FunctionReference<'query'>, args: never) => {
      if (getFunctionName(ref) === 'commands:after') return read(args);
      expect(args).toEqual({ worldId: 'w', packed: true });
      s.downloads++;
      await Promise.resolve();
      s.tickOnArrival = game.world.tick;
      if (s.offline) throw new Error('offline');
      return s.latest;
    },
    watchQuery: (ref: FunctionReference<'query'>, args: never) => {
      const name = getFunctionName(ref);
      return {
        localQueryResult: () => {
          if (s.failing.has(name)) throw new Error('timed out');
          if (name === 'commands:after') return read(args);
          if (name === 'snapshots:latestHash') return { tick: s.latest.tick, hash: s.latest.hash, rules: s.rules };
          if (name === 'chat:pings') return s.pings;
          return { seats: s.people };
        },
        onUpdate: (cb: () => void) => {
          if (name !== 'commands:after') listeners.add(cb);
          return () => listeners.delete(cb);
        },
      };
    },
  } as unknown as NetGameInit['client'];
  const game: NetGame = new NetGame({
    client,
    worldId: 'w' as Id<'worlds'>,
    sessionId: 's',
    seat: 0,
    world: { name: 'Test', startedAt: START, hopMs: DEFAULT_HOP_MS, content: NEW_WORLD_CONTENT },
    snapshot: s.latest,
    clockOffset: 0,
  });
  /** Let promises settle, then draw a frame at `tick`. */
  const frame = async (tick: number) => {
    vi.setSystemTime(START + tick * DEFAULT_HOP_MS + 1);
    await vi.advanceTimersByTimeAsync(0);
    game.update(0);
    await vi.advanceTimersByTimeAsync(0);
  };
  return { s, snapshotAt, game, frame };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const DAY = cycleHops({ content: NEW_WORLD_CONTENT });

describe('NetGame checkpoints', () => {
  it('are kept for each of the last hops, so that a late command replays only a few, and then every 16', async () => {
    const { game, frame } = server([path(5, 11)]);
    const kept = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter((tick) => game.hashAt(tick) !== null);
    await frame(40);
    expect(kept(33, 40)).toEqual([33, 34, 35, 36, 37, 38, 39, 40]);
    await frame(50);
    expect(kept(1, 34)).toEqual([16, 32]);
    expect(kept(35, 50)).toHaveLength(16);
  });
});

describe('NetGame and server snapshots', () => {
  it('downloads nothing while it agrees with the server', async () => {
    const { s, game, frame, snapshotAt } = server([path(5, 11), path(DAY + 5, 12)]);
    for (let day = 1; day <= 3; day++) {
      await frame(day * DAY + 20);
      s.announce(snapshotAt(day * DAY));
      await frame(day * DAY + 21);
    }
    expect(s.downloads).toBe(0);
    expect([game.status, game.resyncs, game.rollbacks]).toEqual([null, 0, 0]);
    expect(stateHash(game.world)).toBe(snapshotAt(3 * DAY + 21).hash);
  });

  it('starts again from the server when it disagrees', async () => {
    const { s, game, frame, snapshotAt } = server([path(5, 11)]);
    await frame(DAY + 20);
    game.world.players[0]!.money += 1;
    await frame(2 * DAY + 20);
    s.announce(snapshotAt(2 * DAY));
    await frame(2 * DAY + 21);
    await frame(2 * DAY + 22);
    expect(s.downloads).toBe(1);
    expect(game.resyncs).toBe(1);
    expect(stateHash(game.world)).toBe(snapshotAt(2 * DAY + 22).hash);
  });

  it('downloads one snapshot, not each it missed, after a spell in the background', async () => {
    const { s, game, frame, snapshotAt } = server([path(5, 11), path(4 * DAY + 5, 12)]);
    await frame(20);
    for (let day = 1; day <= 5; day++) s.announce(snapshotAt(day * DAY));
    expect(s.downloads).toBe(0);
    await frame(5 * DAY + 20);
    expect(game.resyncs).toBe(1);
    // It waited for the snapshot instead of simulating the days between.
    expect(s.tickOnArrival).toBe(20);
    await frame(5 * DAY + 21);
    expect(s.downloads).toBe(1);
    expect(stateHash(game.world)).toBe(snapshotAt(5 * DAY + 21).hash);
  });

  it('asks for a reload, rather than fighting it, when the server has moved on to other rules', async () => {
    const { s, game, frame, snapshotAt } = server([path(5, 11)]);
    await frame(DAY + 20);
    s.rules = SIM_RULES + 1;
    s.announce({ ...snapshotAt(DAY), hash: 1 });
    await frame(DAY + 21);
    expect(game.status).toContain(OUTDATED);
    expect(s.downloads).toBe(0);
    game.submit({ type: 'clear', player: 0 });
    expect(game.pending).toEqual([]);
    // The deploy was undone, so the page is right again.
    s.rules = SIM_RULES;
    s.announce(snapshotAt(DAY));
    await frame(DAY + 22);
    expect([game.status, game.resyncs, game.rollbacks]).toEqual([null, 0, 0]);
  });

  it('says so and carries on when the snapshot cannot be had', async () => {
    const { s, game, frame, snapshotAt } = server([path(5, 11)]);
    await frame(20);
    s.offline = true;
    s.announce(snapshotAt(3 * DAY));
    await frame(3 * DAY + 20);
    expect(game.status).toContain('resync failed: offline');
    await frame(3 * DAY + 21);
    expect(game.world.tick).toBe(3 * DAY + 21);
    expect(s.downloads).toBe(1);
  });
});

describe('the other players', () => {
  it('are known, and what they pointed at a while ago is over', async () => {
    const { s, game, frame } = server([]);
    s.pings = [
      { seat: 0, x: 1, y: 2, at: START },
      { seat: 1, x: 3, y: 4, at: START + 5000 },
    ];
    s.announce(s.latest);
    await frame(1);
    expect(game.people).toMatchObject([{ name: 'Ann', online: true }]);
    expect(game.pings.map((p) => p.seat)).toEqual([0, 1]);
    vi.setSystemTime(START + 9000);
    expect(game.pings.map((p) => p.seat)).toEqual([1]);
    vi.setSystemTime(START + 14_000);
    expect(game.pings).toEqual([]);
  });
});

describe('a query that fails', () => {
  it('leaves what is known, and is asked again', async () => {
    const { s, game, frame } = server([]);
    await frame(1);
    s.failing.add('seats:of');
    s.announce(s.latest);
    expect(game.people).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10_000);
    s.failing.clear();
    s.people.push({ name: 'Bob', online: false, seenAt: START });
    await vi.advanceTimersByTimeAsync(5000);
    expect(game.people).toMatchObject([{ name: 'Ann' }, { name: 'Bob' }]);
    // Followed again from then on, and only once.
    s.people = [];
    s.announce(s.latest);
    expect(game.people).toEqual([]);
    expect(s.listeners()).toBe(3);
    game.destroy();
    expect(s.listeners()).toBe(0);
  });

  it('is left alone once the page has closed', async () => {
    const { s, game } = server([]);
    s.failing.add('seats:of');
    s.announce(s.latest);
    game.destroy();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.listeners()).toBe(0);
  });
});

describe('canPlay', () => {
  it('needs the rules and the content the server uses', () => {
    expect(canPlay({ rules: SIM_RULES, content: NEW_WORLD_CONTENT })).toBe(true);
    expect(canPlay({ rules: SIM_RULES + 1, content: NEW_WORLD_CONTENT })).toBe(false);
    expect(canPlay({ rules: SIM_RULES, content: 'from the future' })).toBe(false);
  });
});
