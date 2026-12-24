import type { Scheduled } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { CommandFeed, type Cursor } from '../src/game/command-feed.ts';

const PAGE = 4;
const CATCH_UP = 10;
const row = (tick: number, seq = 0): Scheduled => ({ tick, seq, cmd: { type: 'clear', player: 0 } });
const order = (a: Cursor, b: Cursor) => a.tick - b.tick || a.seq - b.seq;

/** A stand-in for the server's log and its live `after` queries. */
async function setup(initial: Scheduled[], { settled = 0, fail = false } = {}) {
  let log = [...initial].sort(order);
  const live = new Set<() => void>();
  const got = new Set<string>();
  const errors: unknown[] = [];
  const opened: Cursor[] = [];
  let fetches = 0;
  const read = (after: Cursor, limit: number) => log.filter((r) => order(r, after) > 0).slice(0, limit);
  const feed = new CommandFeed({
    pageSize: { catchUp: CATCH_UP, live: PAGE },
    fetch: async (after, limit) => {
      if (fail) throw new Error('offline');
      fetches++;
      const rows = read(after, limit);
      s.whileFetching?.();
      return rows;
    },
    watch: (after, limit) => (opened.push(after), {
      localQueryResult: () => read(after, limit),
      onUpdate: (cb) => {
        live.add(cb);
        return () => live.delete(cb);
      },
    }),
    settledTick: () => settled,
    onRows: (rows) => rows.forEach((r) => got.add(`${r.tick}:${r.seq}`)),
    onError: (e) => errors.push(e),
  });
  const notify = () => [...live].forEach((cb) => live.has(cb) && cb());
  const commit = (...rows: Scheduled[]) => {
    log = [...log, ...rows].sort(order);
    notify();
  };
  const s = {
    feed,
    live,
    errors,
    opened,
    fetches: () => fetches,
    /** Runs after a catch-up page is read, but before its rows arrive. */
    whileFetching: null as (() => void) | null,
    commit,
    prune: (before: number) => {
      log = log.filter((r) => r.tick >= before);
      notify();
    },
    settle: (tick: number) => (settled = tick),
    missing: () => log.filter((r) => !got.has(`${r.tick}:${r.seq}`)),
    async restart() {
      got.clear();
      feed.start({ tick: 0, seq: -1 });
      await new Promise((done) => setTimeout(done));
    },
  };
  await s.restart();
  return s;
}

describe('CommandFeed', () => {
  it('catches up on what has settled in large pages, then goes live after it', async () => {
    const s = await setup(Array.from({ length: 25 }, (_, i) => row(i + 1)), { settled: 24 });
    expect(s.missing()).toEqual([]);
    expect(s.fetches()).toBe(3);
    // Ticks 24 and 25 could still gain commands, so the live page covers them too.
    expect(s.opened).toEqual([{ tick: 23, seq: 0 }]);
    s.commit(row(24, 5), row(26));
    expect(s.missing()).toEqual([]);
  });

  it('misses nothing that commits while it is catching up, however long that takes', async () => {
    const s = await setup([row(1), row(2), row(3)], { settled: 2 });
    // This sorts among the rows read, which arrive without it, and only once its tick has settled.
    s.whileFetching = () => {
      s.whileFetching = null;
      s.commit(row(2, 7), row(4));
      s.settle(100);
    };
    await s.restart();
    expect(s.whileFetching).toBeNull();
    expect(s.missing()).toEqual([]);
  });

  it('opens nothing if stopped while catching up', async () => {
    const s = await setup([row(1)]);
    expect(s.live.size).toBe(1);
    s.whileFetching = () => s.feed.stop();
    await s.restart();
    expect(s.fetches()).toBe(2);
    expect(s.live.size).toBe(0);
  });

  it('reports a failed catch-up, and follows the log live instead', async () => {
    const s = await setup(Array.from({ length: 9 }, (_, i) => row(i + 1)), { fail: true });
    expect(s.errors).toHaveLength(1);
    expect(s.missing()).toEqual([]);
    s.commit(row(20));
    expect(s.missing()).toEqual([]);
  });

  it('follows the log over many pages', async () => {
    const s = await setup(Array.from({ length: 23 }, (_, i) => row(i + 1)));
    expect(s.missing()).toEqual([]);
    s.commit(row(30), row(31));
    expect(s.missing()).toEqual([]);
  });

  it('receives a command that commits after a full page but sorts before its end', async () => {
    const s = await setup([row(10), row(11), row(12), row(13, 5)]);
    s.commit(row(13, 1)); // same tick, higher priority
    s.commit(row(12, 9)); // earlier tick
    expect(s.missing()).toEqual([]);
  });

  it('receives several late commands that overflow the page they land in', async () => {
    const s = await setup([row(10), row(11), row(12), row(13, 9), row(14)]);
    s.commit(row(13, 1), row(13, 2), row(13, 3), row(13, 4), row(13, 5), row(13, 6));
    expect(s.missing()).toEqual([]);
  });

  it('drops pages once they settle, and stops them all', async () => {
    const s = await setup(Array.from({ length: 20 }, (_, i) => row(i + 1)));
    const before = s.live.size;
    expect(before).toBeGreaterThan(2);
    s.settle(1000);
    s.commit(row(1001));
    expect(s.live.size).toBeLessThan(before);
    expect(s.live.size).toBe(1);
    s.feed.stop();
    expect(s.live.size).toBe(0);
  });

  it('keeps up when old commands are pruned', async () => {
    const s = await setup(Array.from({ length: 20 }, (_, i) => row(i + 1)));
    s.prune(7);
    s.commit(row(8, 3), row(21));
    expect(s.missing()).toEqual([]);
  });
});
