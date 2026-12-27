import { cycleLength, isBuilt, projectDay, type World } from '@groundhog/sim';

/** What one player did for a finished world. */
export interface Share {
  seat: number;
  /** Goods for the altars that their land or workshops had a part in, by good index. */
  gave: Array<{ good: number; n: number }>;
  /** How many that is. */
  given: number;
  income: number;
  buildings: number;
}

export interface Results {
  /** The day it was finished on, counting from 1. */
  days: number;
  /** All that the altars took on that day. */
  wanted: number;
  shares: Share[];
}

/** How a finished world was won, or null while it isn't. Nothing can be built in it any more, so its day is still the winning one. */
export function results(w: World): Results | null {
  if (w.completedAt === null) return null;
  const day = projectDay(w);
  const wanted = w.entities.reduce((sum, e) => sum + (e?.kind === 'altar' ? w.content.buildings.get(e.def)!.wants.reduce((n, want) => n + want.count, 0) : 0), 0);
  const shares = w.players.map((p) => {
    const gave = Object.entries(day.altarSales[p.id]!)
      .map(([good, n]) => ({ good: Number(good), n }))
      .sort((a, b) => w.content.values[b.good]! - w.content.values[a.good]!);
    return {
      seat: p.id,
      gave,
      given: gave.reduce((sum, g) => sum + g.n, 0),
      income: day.income[p.id]!,
      buildings: w.entities.filter((e) => e?.owner === p.id && isBuilt(e.kind)).length,
    };
  });
  return { days: Math.floor(w.completedAt / cycleLength(w)) + 1, wanted, shares };
}

/** A stretch of real time in words, to the largest two units that matter. */
export function duration(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  const parts = [
    [Math.floor(minutes / 1440), 'day'],
    [Math.floor(minutes / 60) % 24, 'hour'],
    [minutes % 60, 'minute'],
  ] as const;
  const from = parts.findIndex(([n]) => n > 0);
  return parts
    .slice(from, from + 2)
    .filter(([n]) => n > 0)
    .map(([n, unit]) => `${n} ${unit}${n === 1 ? '' : 's'}`)
    .join(' and ');
}
