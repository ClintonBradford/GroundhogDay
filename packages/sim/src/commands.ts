import type { Dir } from './geom.ts';
import {
  addEntity,
  areaFree,
  claim,
  footprint,
  isDaytime,
  NONE,
  removeEntity,
  spawnWalkers,
  tileIndex,
  type Player,
  type World,
} from './world.ts';

export type Command =
  | { type: 'build'; player: number; building: string; x: number; y: number; rot: Dir }
  | { type: 'path'; player: number; x: number; y: number; /** Path id, or null to remove. */ path: string | null }
  | { type: 'demolish'; player: number; id: number }
  | { type: 'setRecipe'; player: number; id: number; recipe: string | null };

/** A command placed in the world's timeline by the server. */
export interface Scheduled {
  tick: number;
  /** Server-assigned order; ties within a tick are applied by ascending seq. */
  seq: number;
  cmd: Command;
}

export type RejectReason =
  | 'unknown_player'
  | 'unknown_building'
  | 'not_for_sale'
  | 'unknown_path'
  | 'unknown_recipe'
  | 'out_of_bounds'
  | 'not_your_territory'
  | 'occupied'
  | 'no_change'
  | 'insufficient_funds'
  | 'not_found'
  | 'not_yours'
  | 'cannot_demolish'
  | 'not_a_workshop'
  | 'recipe_too_large'
  | 'world_complete';

export type CommandResult = { ok: true } | { ok: false; reason: RejectReason };

const escalated = (base: number, step: number, count: number) => base + step * count;

function ownsArea(w: World, player: number, x: number, y: number, ww: number, hh: number) {
  for (let ty = y; ty < y + hh; ty++)
    for (let tx = x; tx < x + ww; tx++) if (w.owner[tileIndex(w, tx, ty)] !== player) return false;
  return true;
}

function charge(p: Player, key: string, cost: number): boolean {
  if (p.money < cost) return false;
  p.money -= cost;
  p.owned[key] = (p.owned[key] ?? 0) + 1;
  return true;
}

/**
 * Apply one command to the world. Every check here is deterministic, so all clients reach the same verdict.
 * Structural checks (bounds, territory, occupancy) are also done by the server before a command is accepted;
 * checks that depend on simulated state (money) can only be judged here, when the command takes effect.
 */
export function applyCommand(w: World, cmd: Command): CommandResult {
  const result = apply(w, cmd);
  if (result.ok) w.layoutVersion++;
  return result;
}

function apply(w: World, cmd: Command): CommandResult {
  const p = w.players[cmd.player];
  if (!p) return { ok: false, reason: 'unknown_player' };
  // A world ends when its last altar is filled (RULES §7); after that it can be visited but not changed.
  if (w.completedAt !== null) return { ok: false, reason: 'world_complete' };
  const c = w.content;

  switch (cmd.type) {
    case 'build': {
      const def = c.buildings.get(cmd.building);
      if (!def) return { ok: false, reason: 'unknown_building' };
      if (!def.cost) return { ok: false, reason: 'not_for_sale' };
      const fp = footprint(def, cmd.rot);
      // The world wraps, so any position is on the map; only a footprint bigger than the map cannot fit.
      if (fp.w > w.width || fp.h > w.height) return { ok: false, reason: 'out_of_bounds' };
      if (!ownsArea(w, p.id, cmd.x, cmd.y, fp.w, fp.h)) return { ok: false, reason: 'not_your_territory' };
      if (!areaFree(w, cmd.x, cmd.y, fp.w, fp.h)) return { ok: false, reason: 'occupied' };
      if (!charge(p, def.id, escalated(def.cost.base, def.cost.step, p.owned[def.id] ?? 0)))
        return { ok: false, reason: 'insufficient_funds' };
      const e = addEntity(w, { def: def.id, kind: def.kind, x: cmd.x, y: cmd.y, rot: cmd.rot, owner: p.id, w0: def.w, h0: def.h, roles0: def.roles });
      // A hole built during the day puts its groundhogs out at once (RULES §2).
      if (def.kind === 'home' && isDaytime(w)) spawnWalkers(w, e);
      if (def.kind === 'tower') claim(w, p.id, cmd.x, cmd.y, def.radius);
      return { ok: true };
    }

    case 'path': {
      const i = tileIndex(w, cmd.x, cmd.y);
      if (w.owner[i] !== p.id) return { ok: false, reason: 'not_your_territory' };
      if (w.occ[i] !== NONE) return { ok: false, reason: 'occupied' };
      const current = w.path[i]! - 1;
      if (cmd.path === null) {
        if (current < 0) return { ok: false, reason: 'no_change' };
        const key = `path:${c.paths[current]!.id}`;
        p.owned[key] = Math.max(0, (p.owned[key] ?? 0) - 1);
        w.path[i] = 0;
        return { ok: true };
      }
      const idx = c.pathIndex.get(cmd.path);
      if (idx === undefined) return { ok: false, reason: 'unknown_path' };
      if (idx === current) return { ok: false, reason: 'no_change' };
      const def = c.paths[idx]!;
      const key = `path:${def.id}`;
      if (!charge(p, key, escalated(def.cost.base, def.cost.step, p.owned[key] ?? 0))) return { ok: false, reason: 'insufficient_funds' };
      if (current >= 0) {
        const oldKey = `path:${c.paths[current]!.id}`;
        p.owned[oldKey] = Math.max(0, (p.owned[oldKey] ?? 0) - 1);
      }
      w.path[i] = idx + 1;
      return { ok: true };
    }

    case 'demolish': {
      const e = w.entities[cmd.id];
      if (!e) return { ok: false, reason: 'not_found' };
      if (e.owner !== p.id) return { ok: false, reason: 'not_yours' };
      // Maypoles stay: their melted ground may already hold other buildings and roads.
      if (e.kind === 'burrow' || e.kind === 'tower' || e.kind === 'node' || e.kind === 'altar') return { ok: false, reason: 'cannot_demolish' };
      removeEntity(w, e);
      if (e.kind === 'home') w.walkers = w.walkers.filter((k) => k.home !== e.id);
      p.owned[e.def] = Math.max(0, (p.owned[e.def] ?? 0) - 1);
      return { ok: true };
    }

    case 'setRecipe': {
      const e = w.entities[cmd.id];
      if (!e) return { ok: false, reason: 'not_found' };
      if (e.owner !== p.id) return { ok: false, reason: 'not_yours' };
      if (e.kind !== 'workshop') return { ok: false, reason: 'not_a_workshop' };
      if (cmd.recipe !== null) {
        const recipe = c.recipes.get(cmd.recipe);
        if (!recipe) return { ok: false, reason: 'unknown_recipe' };
        if (recipe.inputs.length > e.slots.length) return { ok: false, reason: 'recipe_too_large' };
      }
      if (cmd.recipe === e.recipe) return { ok: false, reason: 'no_change' };
      e.recipe = cmd.recipe;
      e.slots.fill(NONE);
      e.slotBy.fill(0);
      return { ok: true };
    }
  }
}
