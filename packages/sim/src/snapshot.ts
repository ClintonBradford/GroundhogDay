import type { CheckedContent } from '@groundhog/content';
import { hashString } from './rng.ts';
import { compile, NONE, tileIndex, type Entity, type Player, type Walker, type World } from './world.ts';

export const SNAPSHOT_VERSION = 2;

/** A JSON-safe copy of all world state except content and diagnostics. */
export interface Snapshot {
  version: number;
  width: number;
  height: number;
  tick: number;
  nextEntityId: number;
  nextWalkerId: number;
  owner: number[];
  path: number[];
  entities: Entity[];
  players: Player[];
  walkers: Walker[];
  completedAt: number | null;
}

export function toSnapshot(w: World): Snapshot {
  return structuredClone({
    version: SNAPSHOT_VERSION,
    width: w.width,
    height: w.height,
    tick: w.tick,
    nextEntityId: w.nextEntityId,
    nextWalkerId: w.nextWalkerId,
    owner: Array.from(w.owner),
    path: Array.from(w.path),
    entities: w.entities.filter((e): e is Entity => e !== undefined),
    players: w.players,
    walkers: w.walkers,
    completedAt: w.completedAt,
  });
}

export function fromSnapshot(content: CheckedContent, s: Snapshot): World {
  if (s.version !== SNAPSHOT_VERSION) throw new Error(`unsupported snapshot version ${s.version}`);
  const snap = structuredClone(s);
  const w: World = {
    content: compile(content),
    width: snap.width,
    height: snap.height,
    tick: snap.tick,
    nextEntityId: snap.nextEntityId,
    nextWalkerId: snap.nextWalkerId,
    owner: Int16Array.from(snap.owner),
    path: Uint8Array.from(snap.path),
    occ: new Int32Array(snap.width * snap.height).fill(NONE),
    entities: [],
    players: snap.players,
    walkers: snap.walkers,
    events: [],
    layoutVersion: 0,
    ledger: null,
    sales: null,
    altarSales: null,
    finished: null,
    saleBonus: null,
    saleBoost: 0,
    offerings: null,
    completedAt: snap.completedAt,
  };
  for (const e of snap.entities) {
    w.entities[e.id] = e;
    for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) w.occ[tileIndex(w, x, y)] = e.id;
  }
  return w;
}

/** Hash of the full world state, for desync detection. */
export function stateHash(w: World): number {
  return hashString(JSON.stringify(toSnapshot(w)));
}

/**
 * Hash of the state that should repeat from one day to the next when no commands arrive:
 * everything except the clock, running totals and id counters.
 */
export function periodicHash(w: World): number {
  const s = toSnapshot(w);
  return hashString(
    JSON.stringify({
      phase: s.tick % (w.content.src.rules.hopsPerDay + w.content.src.rules.nightHops),
      path: s.path,
      owner: s.owner,
      entities: s.entities,
      walkers: s.walkers.map(({ id: _id, ...rest }) => rest),
      players: s.players.map((p) => ({ owned: p.owned, gem: p.gem })),
    }),
  );
}
