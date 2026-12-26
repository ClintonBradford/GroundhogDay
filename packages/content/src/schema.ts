import { z } from 'zod';

/** Lower-snake identifiers, shared by goods, recipes, buildings, paths and nodes. */
export const Id = z.string().regex(/^[a-z][a-z0-9_]*$/);

/** Recipe input token meaning "any gem"; N of them in one recipe must be N different gems. */
export const ANY_GEM = '@gem';

export const Good = z.object({
  id: Id,
  name: z.string(),
  description: z.string().default(''),
  /** common: harvested by everyone. gem: one per player (dug from veins). crafted: made in workshops. */
  kind: z.enum(['common', 'gem', 'crafted']),
  /** Sale value for raw goods. Crafted values are derived from recipes. */
  value: z.number().int().positive().optional(),
});

/** One recipe per crafted good. There are no mastery levels or alternative variants. */
export const Recipe = z.object({
  id: Id,
  output: Id,
  inputs: z.array(z.union([Id, z.literal(ANY_GEM)])).min(1).max(5),
  /** Value multiplier in percent; integers keep the simulation float-free. */
  multiplierPct: z.number().int().positive(),
});

/**
 * Footprint roles, row-major for rotation 0:
 * solid: blocks movement, no interaction. in: workshop input slot. out: workshop output tile.
 * sell: accepts any good for sale. spawn: where walkers appear. offer: an altar tile that takes wanted goods.
 * crane: takes goods from walkers on one side and gives them to walkers on another (`takes`).
 */
export const TileRole = z.enum(['solid', 'in', 'out', 'sell', 'spawn', 'offer', 'crane']);

export const Cost = z.object({
  /** Cost of the first one. */
  base: z.number().int().min(0),
  /** Added for each one the player already has. */
  step: z.number().int().min(0),
});

export const BuildingDef = z.object({
  id: Id,
  name: z.string(),
  /**
   * tower: a maypole, which melts (claims) the ground around it. altar: placed by the world, never bought.
   * crane: passes goods from one walker to another.
   */
  kind: z.enum(['home', 'workshop', 'burrow', 'tower', 'altar', 'crane']),
  w: z.number().int().min(1).max(5),
  h: z.number().int().min(1).max(5),
  roles: z.array(TileRole),
  /** Omitted cost: the building cannot be bought (for example the starting burrow). */
  cost: Cost.optional(),
  /** Walkers spawned at dawn (homes). */
  walkers: z.number().int().min(0).default(0),
  /** On a home whose walkers are trains, which keep to rails and can't harvest resources. Left out, they are groundhogs, which keep to roads. */
  train: z
    .object({
      /** Tiles it crosses in a hop. */
      speed: z.number().int().min(1).max(8),
      /** Whether it jumps over oncoming trains. Others wait until the rails ahead are clear. */
      jumps: z.boolean().default(false),
    })
    .optional(),
  /** On a crane: which side it takes from, in quarter turns clockwise from the side it faces, which it gives to. */
  takes: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  /** Territory radius in tiles (towers). */
  radius: z.number().int().min(0).default(0),
  /** Goods an altar wants delivered, and how many of each. */
  wants: z.array(z.object({ good: Id, count: z.number().int().min(1) })).default([]),
  /**
   * What an altar gives from the moment it gets everything it wants in a day until that day ends, so
   * finishing sooner gives more. salePct: percentage on top of every good sold at a burrow, for every player.
   * restock: goods added to every resource node's stock.
   */
  reward: z
    .object({ salePct: z.number().int().min(0).default(0), restock: z.number().int().min(0).default(0) })
    .default({ salePct: 0, restock: 0 }),
  /** Players whose different gems an altar's wants need, for choosing altars that suit a world. */
  heirs: z.number().int().min(1).default(1),
});

export const PathDef = z.object({
  id: Id,
  name: z.string(),
  /** Hops to cross one tile. Always 1 on rails, where trains go at their own speed. */
  hops: z.number().int().min(1),
  /** Rails are for trains only, and every other path for groundhogs only. */
  rail: z.boolean().optional(),
  cost: Cost,
});

export const NodeDef = z.object({
  id: Id,
  name: z.string(),
  /** The good harvested, or ANY_GEM for veins that yield the territory owner's gem good. */
  good: z.union([Id, z.literal(ANY_GEM)]),
  /** Goods available per day; restocked at dawn. */
  yield: z.number().int().min(1),
});

export const Rules = z.object({
  hopsPerDay: z.number().int().positive(),
  nightHops: z.number().int().min(0),
  /** Extra hops when stepping onto a faster path than the current one. */
  speedupPenaltyHops: z.number().int().min(0),
  /** Most walkers that can share a tile (they hop on top of each other). */
  maxStack: z.number().int().min(1),
  /** Income is paid out every this many hops, prorated from the reconciled day. */
  payoutHops: z.number().int().positive(),
  startingMoney: z.number().int().min(0),
  /** Value used for an ANY_GEM recipe input when deriving crafted values. */
  gemInputValue: z.number().int().positive(),
  /**
   * Percentage on top of a good's value paid for delivering it to an altar that wants it (up to what the
   * altar wants that day), to every player whose resources went into it.
   */
  altarBonusPct: z.number().int().min(0),
});

export const Content = z.object({
  goods: z.array(Good),
  recipes: z.array(Recipe),
  buildings: z.array(BuildingDef),
  paths: z.array(PathDef),
  nodes: z.array(NodeDef),
  rules: Rules,
});

export type Good = z.infer<typeof Good>;
export type Recipe = z.infer<typeof Recipe>;
export type TileRole = z.infer<typeof TileRole>;
export type Cost = z.infer<typeof Cost>;
export type BuildingDef = z.infer<typeof BuildingDef>;
export type PathDef = z.infer<typeof PathDef>;
export type NodeDef = z.infer<typeof NodeDef>;
export type Rules = z.infer<typeof Rules>;
export type Content = z.infer<typeof Content>;
export type ContentInput = z.input<typeof Content>;
