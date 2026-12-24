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
  const first = toSnapshot(createWorld({ content, width: layout.width, height: layout.height, seed: 1, players: layout.seats, altars: layout.altars }));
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
        localQueryResult: () => (name === 'commands:after' ? read(args) : { tick: s.latest.tick, hash: s.latest.hash, rules: s.rules }),
        onUpdate: (cb: () => void) => {
          if (name === 'snapshots:latestHash') listeners.add(cb);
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

describe('NetGame and server snapshots', () => {
  it('downloads nothing while it agrees with the server', async () => {
    const { s, game, frame, snapshotAt } = server([path(5, 11), path(DAY + 5, 12)]);
    for (let day = 1; day <= 3; day++) {
      await frame(day * DAY + 20);
      s.announce(snapshotAt(day * DAY));
      await frame(day * DAY + 21);
    }
    expect(s.downloads).toBe(0);
    expect(game.status).toBe('Test · seat 1');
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
    expect(game.status).toContain('1 resync');
    expect(stateHash(game.world)).toBe(snapshotAt(2 * DAY + 22).hash);
  });

  it('downloads one snapshot, not each it missed, after a spell in the background', async () => {
    const { s, game, frame, snapshotAt } = server([path(5, 11), path(4 * DAY + 5, 12)]);
    await frame(20);
    for (let day = 1; day <= 5; day++) s.announce(snapshotAt(day * DAY));
    expect(s.downloads).toBe(0);
    await frame(5 * DAY + 20);
    expect(game.status).toContain('1 resync');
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
    expect(game.status).toBe('Test · seat 1');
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

describe('canPlay', () => {
  it('needs the rules and the content the server uses', () => {
    expect(canPlay({ rules: SIM_RULES, content: NEW_WORLD_CONTENT })).toBe(true);
    expect(canPlay({ rules: SIM_RULES + 1, content: NEW_WORLD_CONTENT })).toBe(false);
    expect(canPlay({ rules: SIM_RULES, content: 'from the future' })).toBe(false);
  });
});
