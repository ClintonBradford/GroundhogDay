import type { Scheduled } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { CommandFeed, type Cursor } from '../src/game/command-feed.ts';

const PAGE = 4;
const row = (tick: number, seq = 0): Scheduled => ({ tick, seq, cmd: { type: 'clear', player: 0 } });
const order = (a: Cursor, b: Cursor) => a.tick - b.tick || a.seq - b.seq;

/** A stand-in for the server's log and its live `after` queries. */
function setup(initial: Scheduled[]) {
  let log = [...initial].sort(order);
  let settled = 0;
  const live = new Set<() => void>();
  const got = new Set<string>();
  const feed = new CommandFeed({
    pageSize: PAGE,
    watch: (after) => ({
      localQueryResult: () => log.filter((r) => order(r, after) > 0).slice(0, PAGE),
      onUpdate: (cb) => {
        live.add(cb);
        return () => live.delete(cb);
      },
    }),
    settledTick: () => settled,
    onRows: (rows) => rows.forEach((r) => got.add(`${r.tick}:${r.seq}`)),
    onError: (e) => {
      throw e;
    },
  });
  const notify = () => [...live].forEach((cb) => live.has(cb) && cb());
  feed.start({ tick: 0, seq: -1 });
  return {
    feed,
    live,
    commit: (...rows: Scheduled[]) => {
      log = [...log, ...rows].sort(order);
      notify();
    },
    prune: (before: number) => {
      log = log.filter((r) => r.tick >= before);
      notify();
    },
    settle: (tick: number) => (settled = tick),
    missing: () => log.filter((r) => !got.has(`${r.tick}:${r.seq}`)),
  };
}

describe('CommandFeed', () => {
  it('follows the log over many pages', () => {
    const s = setup(Array.from({ length: 23 }, (_, i) => row(i + 1)));
    expect(s.missing()).toEqual([]);
    s.commit(row(30), row(31));
    expect(s.missing()).toEqual([]);
  });

  it('receives a command that commits after a full page but sorts before its end', () => {
    const s = setup([row(10), row(11), row(12), row(13, 5)]);
    s.commit(row(13, 1)); // same tick, higher priority
    s.commit(row(12, 9)); // earlier tick
    expect(s.missing()).toEqual([]);
  });

  it('receives several late commands that overflow the page they land in', () => {
    const s = setup([row(10), row(11), row(12), row(13, 9), row(14)]);
    s.commit(row(13, 1), row(13, 2), row(13, 3), row(13, 4), row(13, 5), row(13, 6));
    expect(s.missing()).toEqual([]);
  });

  it('drops pages once they settle, and stops them all', () => {
    const s = setup(Array.from({ length: 20 }, (_, i) => row(i + 1)));
    const before = s.live.size;
    expect(before).toBeGreaterThan(2);
    s.settle(1000);
    s.commit(row(1001));
    expect(s.live.size).toBeLessThan(before);
    expect(s.live.size).toBe(1);
    s.feed.stop();
    expect(s.live.size).toBe(0);
  });

  it('keeps up when old commands are pruned', () => {
    const s = setup(Array.from({ length: 20 }, (_, i) => row(i + 1)));
    s.prune(7);
    s.commit(row(8, 3), row(21));
    expect(s.missing()).toEqual([]);
  });
});
