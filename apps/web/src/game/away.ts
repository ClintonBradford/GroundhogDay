import { altarMelted, cycleLength, isBuilt, NONE, projectDay, type World } from '@groundhog/sim';

/** What a player saw when they last had the world open. Kept in their browser. */
export interface Seen {
  /** The real time, in ms. */
  at: number;
  tick: number;
  money: number;
  /** By seat. */
  buildings: number[];
  roads: number[];
  /** Entity ids of altars that had melted, and that got all they want in a day. */
  melted: number[];
  filled: number[];
}

/** Somebody who was gone for less than this hasn't missed anything. */
export const AWAY_MS = 30 * 60_000;

export function look(w: World, player: number, at: number): Seen {
  const buildings = w.players.map(() => 0);
  const roads = w.players.map(() => 0);
  for (const e of w.entities) if (e && isBuilt(e.kind)) buildings[e.owner]!++;
  w.path.forEach((p, i) => p && w.owner[i] !== NONE && roads[w.owner[i]!]!++);
  const altars = w.entities.flatMap((e) => (e?.kind === 'altar' ? [e] : []));
  const finished = altars.some((e) => altarMelted(w, e)) ? projectDay(w).finished : {};
  return {
    at,
    tick: w.tick,
    money: w.players[player]!.money,
    buildings,
    roads,
    melted: altars.filter((e) => altarMelted(w, e)).map((e) => e.id),
    filled: altars.filter((e) => e.id in finished).map((e) => e.id),
  };
}

export interface Missed {
  /** Real time, in ms, and the days of the world that went by in it. */
  gone: number;
  days: number;
  earned: number;
  /** What there is more of on other players' land, by seat. */
  built: Array<{ seat: number; buildings: number; roads: number }>;
  /** Altars that have melted since, and that now get all they want each day. */
  melted: number[];
  filled: number[];
}

/** What has changed since a player last looked, or null if they weren't gone for long. */
export function missed(then: Seen, now: Seen, player: number, w: World): Missed | null {
  if (now.at - then.at < AWAY_MS || now.tick <= then.tick) return null;
  const more = (a: number[], b: number[], seat: number) => Math.max(0, b[seat]! - (a[seat] ?? 0));
  return {
    gone: now.at - then.at,
    days: Math.round((now.tick - then.tick) / cycleLength(w)),
    earned: Math.max(0, now.money - then.money),
    built: w.players
      .filter((p) => p.id !== player)
      .map((p) => ({ seat: p.id, buildings: more(then.buildings, now.buildings, p.id), roads: more(then.roads, now.roads, p.id) }))
      .filter((b) => b.buildings || b.roads),
    melted: now.melted.filter((id) => !then.melted.includes(id)),
    filled: now.filled.filter((id) => !then.filled.includes(id)),
  };
}
