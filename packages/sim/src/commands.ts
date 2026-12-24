import type { Cost } from '@groundhog/content';
import type { Dir } from './geom.ts';
import {
  addEntity,
  areaFree,
  claim,
  footprint,
  isDaytime,
  NONE,
  recomputeTerritory,
  removeEntity,
  spawnWalkers,
  tileIndex,
  type Entity,
  type Player,
  type World,
} from './world.ts';

/** Something a player built, as recorded for undo and restored by a `rebuild` command. */
export type Built =
  | { kind: 'building'; building: string; x: number; y: number; rot: Dir; recipe: string | null }
  | { kind: 'path'; x: number; y: number; path: string };

export type Command =
  | { type: 'build'; player: number; building: string; x: number; y: number; rot: Dir }
  | { type: 'path'; player: number; x: number; y: number; /** Path id, or null to remove. */ path: string | null }
  | { type: 'demolish'; player: number; id: number }
  | { type: 'setRecipe'; player: number; id: number; recipe: string | null }
  /** Move (and/or rotate) one of the player's holes or workshops, for free. Maypoles and paths cannot be moved. */
  | { type: 'move'; player: number; id: number; x: number; y: number; rot: Dir }
  /** Remove every home, workshop, maypole and path the player owns, refunding them all: a clean slate. */
  | { type: 'clear'; player: number }
  /** Build a list of things again, in order (undoing a demolition). Items that no longer fit are skipped. */
  | { type: 'rebuild'; player: number; items: Built[] };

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
  | 'world_complete'
  | 'territory_in_use'
  | 'nothing_to_do'
  | 'cannot_move';

/**
 * Most items one rebuild command may carry. Kept small so a command stays a few KB: clients page through
 * the command log, and a page must stay well inside the server's per-query read limit. Larger undos are
 * sent as several rebuild commands in a row (see `rebuildCommands`).
 */
export const MAX_REBUILD = 100;

/** Whether (x, y) is a tile of the map as stored: whole numbers, not wrapped. Commands must use these. */
export function onMap(w: { width: number; height: number }, x: number, y: number) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < w.width && y < w.height;
}

/** One undo, as rebuild commands of at most MAX_REBUILD items each, in order. */
export function rebuildCommands(player: number, items: Built[]): Command[] {
  const out: Command[] = [];
  for (let i = 0; i < items.length; i += MAX_REBUILD) out.push({ type: 'rebuild', player, items: items.slice(i, i + MAX_REBUILD) });
  return out;
}

export type CommandResult = { ok: true } | { ok: false; reason: RejectReason };

const escalated = (base: number, step: number, count: number) => base + step * count;

/** What `player` would pay now for their next building (by id) or path (by id), or null if it is not for sale. */
export function priceOf(w: World, player: number, item: { building: string } | { path: string }): number | null {
  const p = w.players[player];
  if (!p) return null;
  if ('building' in item) {
    const cost = w.content.buildings.get(item.building)?.cost;
    return cost ? escalated(cost.base, cost.step, p.owned[item.building] ?? 0) : null;
  }
  const idx = w.content.pathIndex.get(item.path);
  if (idx === undefined) return null;
  const cost = w.content.paths[idx]!.cost;
  return escalated(cost.base, cost.step, p.owned[`path:${item.path}`] ?? 0);
}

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
 * Give back the most recent price paid for one of `key`: what the next one would cost after removing it.
 * Building and removing in any order therefore always nets to zero, and escalating costs stay consistent.
 */
function refund(p: Player, key: string, cost: Cost | undefined) {
  const n = p.owned[key] ?? 0;
  if (n <= 0) return;
  p.owned[key] = n - 1;
  if (cost) p.money += escalated(cost.base, cost.step, n - 1);
}

function removePath(w: World, p: Player, i: number) {
  const def = w.content.paths[w.path[i]! - 1]!;
  refund(p, `path:${def.id}`, def.cost);
  w.path[i] = 0;
}

function removeBuilding(w: World, p: Player, e: Entity) {
  removeEntity(w, e);
  if (e.kind === 'home') w.walkers = w.walkers.filter((k) => k.home !== e.id);
  refund(p, e.def, w.content.buildings.get(e.def)!.cost);
}

/** Things a player owns that would sit on ground they no longer hold. */
function strandedBy(w: World, player: number, before: Int16Array) {
  for (let i = 0; i < before.length; i++) {
    if (before[i] !== player || w.owner[i] === player) continue;
    if (w.path[i] !== 0) return true;
    const id = w.occ[i]!;
    if (id !== NONE && w.entities[id]!.owner === player) return true;
  }
  return false;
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
      if (!onMap(w, cmd.x, cmd.y)) return { ok: false, reason: 'out_of_bounds' };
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

    case 'move': {
      const e = w.entities[cmd.id];
      if (!e) return { ok: false, reason: 'not_found' };
      if (e.owner !== p.id) return { ok: false, reason: 'not_yours' };
      // Maypoles stay put: moving one would shift territory, and contested ground goes to the oldest claim,
      // so a moved maypole could take ground (and what stands on it) from a neighbour.
      if (e.kind !== 'home' && e.kind !== 'workshop') return { ok: false, reason: 'cannot_move' };
      if (!onMap(w, cmd.x, cmd.y)) return { ok: false, reason: 'out_of_bounds' };
      const def = c.buildings.get(e.def)!;
      const fp = footprint(def, cmd.rot);
      if (fp.w > w.width || fp.h > w.height) return { ok: false, reason: 'out_of_bounds' };
      if (cmd.x === e.x && cmd.y === e.y && cmd.rot === e.rot) return { ok: false, reason: 'no_change' };
      const old = { x: e.x, y: e.y, rot: e.rot, w: e.w, h: e.h, roles: e.roles };
      const occupy = (id: number) => {
        for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) w.occ[tileIndex(w, x, y)] = id;
      };
      const restore = (reason: RejectReason): CommandResult => {
        occupy(NONE);
        Object.assign(e, { x: old.x, y: old.y, rot: old.rot, w: old.w, h: old.h, roles: old.roles });
        occupy(e.id);
        return { ok: false, reason };
      };
      // Lift it off the map, then check the new spot as if building there.
      occupy(NONE);
      if (!ownsArea(w, p.id, cmd.x, cmd.y, fp.w, fp.h)) return restore('not_your_territory');
      if (!areaFree(w, cmd.x, cmd.y, fp.w, fp.h)) return restore('occupied');
      Object.assign(e, { x: cmd.x, y: cmd.y, rot: cmd.rot, w: fp.w, h: fp.h, roles: fp.cells });
      occupy(e.id);
      if (e.kind === 'workshop') {
        // A moved workshop keeps its recipe but starts empty.
        e.slots.fill(NONE);
        e.slotBy.fill(0);
        e.output = NONE;
        e.outputBy = 0;
      }
      if (e.kind === 'home') {
        // Its groundhogs start again from the new spot, as for a hole built mid-day.
        w.walkers = w.walkers.filter((k) => k.home !== e.id);
        if (isDaytime(w)) spawnWalkers(w, e);
      }
      return { ok: true };
    }

    case 'clear': {
      let removed = 0;
      for (const e of w.entities)
        if (e && e.owner === p.id && (e.kind === 'home' || e.kind === 'workshop' || e.kind === 'tower')) {
          removeBuilding(w, p, e);
          removed++;
        }
      for (let i = 0; i < w.path.length; i++)
        if (w.path[i] !== 0 && w.owner[i] === p.id) {
          removePath(w, p, i);
          removed++;
        }
      if (!removed) return { ok: false, reason: 'nothing_to_do' };
      recomputeTerritory(w);
      return { ok: true };
    }

    case 'rebuild': {
      if (cmd.items.length > MAX_REBUILD) return { ok: false, reason: 'nothing_to_do' };
      let done = 0;
      for (const item of cmd.items) {
        if (item.kind === 'path') {
          if (apply(w, { type: 'path', player: p.id, x: item.x, y: item.y, path: item.path }).ok) done++;
          continue;
        }
        if (!apply(w, { type: 'build', player: p.id, building: item.building, x: item.x, y: item.y, rot: item.rot }).ok) continue;
        done++;
        const e = w.entities[w.nextEntityId - 1]!;
        if (item.recipe && e.kind === 'workshop') apply(w, { type: 'setRecipe', player: p.id, id: e.id, recipe: item.recipe });
      }
      return done ? { ok: true } : { ok: false, reason: 'nothing_to_do' };
    }

    case 'path': {
      if (!onMap(w, cmd.x, cmd.y)) return { ok: false, reason: 'out_of_bounds' };
      const i = tileIndex(w, cmd.x, cmd.y);
      if (w.owner[i] !== p.id) return { ok: false, reason: 'not_your_territory' };
      if (w.occ[i] !== NONE) return { ok: false, reason: 'occupied' };
      const current = w.path[i]! - 1;
      if (cmd.path === null) {
        if (current < 0) return { ok: false, reason: 'no_change' };
        removePath(w, p, i);
        return { ok: true };
      }
      const idx = c.pathIndex.get(cmd.path);
      if (idx === undefined) return { ok: false, reason: 'unknown_path' };
      if (idx === current) return { ok: false, reason: 'no_change' };
      const def = c.paths[idx]!;
      const key = `path:${def.id}`;
      if (!charge(p, key, escalated(def.cost.base, def.cost.step, p.owned[key] ?? 0))) return { ok: false, reason: 'insufficient_funds' };
      // Replacing one kind of path with another refunds the old one in full.
      if (current >= 0) removePath(w, p, i);
      w.path[i] = idx + 1;
      return { ok: true };
    }

    case 'demolish': {
      const e = w.entities[cmd.id];
      if (!e) return { ok: false, reason: 'not_found' };
      if (e.owner !== p.id) return { ok: false, reason: 'not_yours' };
      if (e.kind === 'burrow' || e.kind === 'node' || e.kind === 'altar') return { ok: false, reason: 'cannot_demolish' };
      if (e.kind === 'tower') {
        // The ground it melted refreezes, unless another burrow or maypole holds it. Refuse if that would
        // strand any of the player's roads or buildings.
        const before = w.owner.slice();
        removeEntity(w, e);
        recomputeTerritory(w);
        if (strandedBy(w, p.id, before)) {
          w.entities[e.id] = e;
          for (let y = e.y; y < e.y + e.h; y++) for (let x = e.x; x < e.x + e.w; x++) w.occ[tileIndex(w, x, y)] = e.id;
          w.owner.set(before);
          return { ok: false, reason: 'territory_in_use' };
        }
        refund(p, e.def, c.buildings.get(e.def)!.cost);
        return { ok: true };
      }
      removeBuilding(w, p, e);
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

function builtEntity(e: Entity): Built {
  return { kind: 'building', building: e.def, x: e.x, y: e.y, rot: e.rot, recipe: e.recipe };
}

/**
 * What a demolish at tile (x, y) by `player` would remove, as a rebuildable record (null if nothing of theirs
 * that can be demolished is there). A building comes before the path under it would.
 */
export function builtAt(w: World, player: number, x: number, y: number): Built | null {
  const i = tileIndex(w, x, y);
  const id = w.occ[i]!;
  if (id !== NONE) {
    const e = w.entities[id]!;
    return e.owner === player && (e.kind === 'home' || e.kind === 'workshop' || e.kind === 'tower') ? builtEntity(e) : null;
  }
  if (w.path[i] !== 0 && w.owner[i] === player) return { kind: 'path', x: x, y: y, path: w.content.paths[w.path[i]! - 1]!.id };
  return null;
}

/**
 * Everything a `clear` by `player` would remove, in an order that rebuilds cleanly: maypoles first (they
 * melt the ground the rest stands on), then buildings, then paths.
 */
export function builtBy(w: World, player: number): Built[] {
  const mine = w.entities.filter((e): e is Entity => !!e && e.owner === player && (e.kind === 'home' || e.kind === 'workshop' || e.kind === 'tower'));
  const paths: Built[] = [];
  for (let i = 0; i < w.path.length; i++)
    if (w.path[i] !== 0 && w.owner[i] === player)
      paths.push({ kind: 'path', x: i % w.width, y: Math.floor(i / w.width), path: w.content.paths[w.path[i]! - 1]!.id });
  return [...mine.filter((e) => e.kind === 'tower').map(builtEntity), ...mine.filter((e) => e.kind !== 'tower').map(builtEntity), ...paths];
}
