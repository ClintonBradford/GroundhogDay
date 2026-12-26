import { isBuilt, NONE, projectDay, step, workshopInputs, type Entity, type World } from '@groundhog/sim';

export interface ShopReport {
  id: number;
  x: number;
  y: number;
  recipe: string;
  /** The hops on which it finished something. */
  made: number[];
  /** Hops spent with a finished product that nobody had fetched. */
  blocked: number;
  /** When the day ended, what it still needed for its next one. Empty if a product was waiting. */
  lacks: string[];
}

export interface AltarReport {
  id: number;
  name: string;
  wants: Array<{ good: string; count: number; /** The hops on which it got them. */ given: number[] }>;
  /** The hop on which it had everything, or null if it never did. */
  finished: number | null;
}

export interface DayReport {
  /** Whether every altar is finished in the same day, which completes the world. */
  wins: boolean;
  /** The hop on which the last altar is finished, if all are. */
  finishedAt: number | null;
  altars: AltarReport[];
  shops: ShopReport[];
  /** Of each good: how many the workshops made. */
  made: Record<string, number>;
  /** Raw goods left in the ground at the end of the day. */
  unharvested: Record<string, number>;
  /** Goods still being carried around at the end of the day. */
  carried: Record<string, number>;
  /** What the day earns each player. */
  income: number[];
}

/** Watch one whole day of a world from dawn. The world itself is left as it was. */
export function report(world: World): DayReport {
  const w = copy(world);
  const { hopsPerDay } = w.content.src.rules;
  const ids = w.content.goodIds;
  const shops = new Map<number, ShopReport>();
  for (const e of w.entities) if (e?.kind === 'workshop' && e.recipe) shops.set(e.id, { id: e.id, x: e.x, y: e.y, recipe: e.recipe, made: [], blocked: 0, lacks: [] });
  // A workshop can hand over one product and finish the next in the same hop, so catch each as it is set.
  for (const shop of shops.values()) {
    const e = w.entities[shop.id]!;
    let output = NONE;
    Object.defineProperty(e, 'output', {
      get: () => output,
      set: (good: number) => {
        output = good;
        if (good !== NONE) shop.made.push(w.tick);
      },
    });
  }
  const carried: Record<string, number> = {};
  while (w.tick < hopsPerDay) {
    step(w);
    for (const shop of shops.values()) if (w.entities[shop.id]!.output !== NONE) shop.blocked++;
    if (w.tick === hopsPerDay) for (const k of w.walkers) if (k.carry !== NONE) carried[ids[k.carry]!] = (carried[ids[k.carry]!] ?? 0) + 1;
  }
  const made: Record<string, number> = {};
  for (const shop of shops.values()) {
    const e = w.entities[shop.id]!;
    made[w.content.recipes.get(shop.recipe)!.output] = (made[w.content.recipes.get(shop.recipe)!.output] ?? 0) + shop.made.length;
    if (e.output === NONE) shop.lacks = lacking(w, e);
  }
  const unharvested: Record<string, number> = {};
  for (const e of w.entities) if (e?.kind === 'node' && e.stock > 0) unharvested[w.content.nodes.get(e.def)!.good] = (unharvested[w.content.nodes.get(e.def)!.good] ?? 0) + e.stock;

  const day = projectDay(world);
  const altars = world.entities.flatMap((e): AltarReport[] => {
    if (e?.kind !== 'altar') return [];
    const def = world.content.buildings.get(e.def)!;
    return [{ id: e.id, name: def.name, wants: def.wants.map((want, i) => ({ ...want, given: day.offerings[e.id]?.[i] ?? [] })), finished: day.finished[e.id] ?? null }];
  });
  const wins = altars.length > 0 && altars.every((a) => a.finished !== null);
  return { wins, finishedAt: wins ? Math.max(...altars.map((a) => a.finished!)) : null, altars, shops: [...shops.values()], made, unharvested, carried, income: day.income };
}

/** A world of its own to run a day in, starting at dawn. */
function copy(w: World): World {
  return {
    ...w,
    tick: 0,
    entities: w.entities.map((e) => e && { ...e, slots: e.slots.map(() => NONE), slotBy: e.slotBy.map(() => 0), output: NONE, outputBy: 0, delivered: e.delivered.map(() => 0) }),
    players: w.players.map((p) => ({ ...p, owned: { ...p.owned } })),
    walkers: [],
    events: [],
    trails: null,
    completedAt: null,
  };
}

function lacking(w: World, e: Entity): string[] {
  const lacks = workshopInputs(w, e)!.slice();
  for (const good of e.slots) {
    if (good === NONE) continue;
    const id = w.content.goodIds[good]!;
    // What isn't asked for by name went in as any gem.
    const named = lacks.indexOf(id);
    lacks.splice(named >= 0 ? named : lacks.findIndex((g) => !w.content.goodIndex.has(g)), 1);
  }
  return lacks;
}

/** The report as text, for reading in a terminal. */
export function describe(world: World, r: DayReport, cost?: readonly number[]): string {
  const name = (id: string) => world.content.src.goods.find((g) => g.id === id)?.name ?? 'gem';
  const list = (counts: Record<string, number>) => Object.entries(counts).map(([id, n]) => `${n} ${name(id)}`).join(', ') || 'none';
  const lines = [r.wins ? `Every altar is finished by hop ${r.finishedAt} of ${world.content.src.rules.hopsPerDay}.` : 'Not every altar is finished in a day.'];
  for (const a of r.altars) {
    const wants = a.wants.map((w) => `${w.given.length}/${w.count} ${name(w.good)}${w.given.length ? ` (hop ${w.given.join(', ')})` : ''}`);
    lines.push(`  ${a.name}: ${wants.join('; ')}`);
  }
  const counts: Record<string, number> = {};
  for (const e of world.entities) if (e && isBuilt(e.kind)) counts[e.def] = (counts[e.def] ?? 0) + 1;
  for (const p of world.path) if (p) counts[world.content.paths[p - 1]!.id] = (counts[world.content.paths[p - 1]!.id] ?? 0) + 1;
  lines.push(`Built: ${Object.entries(counts).map(([id, n]) => `${n} ${world.content.buildings.get(id)?.name ?? world.content.paths.find((p) => p.id === id)!.name}`).join(', ')}`);
  world.players.forEach((_, i) => lines.push(`  Player ${i + 1}${cost ? ` pays ${cost[i]!.toLocaleString('en')} and` : ''} earns ${r.income[i]!.toLocaleString('en')} a day`));
  lines.push(`Left in the ground: ${list(r.unharvested)}`, `Still being carried at dusk: ${list(r.carried)}`, 'Workshops:');
  for (const s of [...r.shops].sort((a, b) => world.content.src.depth[a.recipe]! - world.content.src.depth[b.recipe]!)) {
    const lacks = s.lacks.length ? `, lacks ${s.lacks.map(name).join(' + ')}` : '';
    lines.push(`  ${name(s.recipe)} at ${s.x},${s.y}: ${s.made.length} (${s.made.length ? `hop ${s.made[0]} to ${s.made.at(-1)}` : 'never'})${s.blocked > 20 ? `, waited ${s.blocked} hops to be emptied` : ''}${lacks}`);
  }
  return lines.join('\n');
}

