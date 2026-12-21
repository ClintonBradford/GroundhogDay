import { z } from 'zod';

/** Lower-snake identifiers, shared by goods, recipes, buildings, paths and nodes. */
export const Id = z.string().regex(/^[a-z][a-z0-9_]*$/);

/** Recipe input token meaning "any special good"; N of them in one recipe must be N different specials. */
export const ANY_SPECIAL = '@special';

export const Good = z.object({
  id: Id,
  name: z.string(),
  description: z.string().default(''),
  /** common: harvested by everyone. special: one per player (the original's gems). crafted: made in workshops. */
  kind: z.enum(['common', 'special', 'crafted']),
  /** Sale value for raw goods. Crafted values are derived from recipes. */
  value: z.number().int().positive().optional(),
});

export const RecipeVariant = z.object({
  /** The variant applies from this mastery level up (recipedia levels: 0, 5, 15, 30). */
  minLevel: z.number().int().min(0),
  inputs: z.array(z.union([Id, z.literal(ANY_SPECIAL)])).min(1).max(5),
  /** Value multiplier in percent; integers keep the simulation float-free. */
  multiplierPct: z.number().int().positive(),
});

export const Recipe = z.object({
  id: Id,
  output: Id,
  variants: z.array(RecipeVariant).min(1),
});

/**
 * Footprint roles, row-major for rotation 0:
 * solid: blocks movement, no interaction. in: workshop input slot. out: workshop output tile.
 * sell: accepts any good for sale. spawn: where walkers appear.
 */
export const TileRole = z.enum(['solid', 'in', 'out', 'sell', 'spawn']);

export const Cost = z.object({
  /** Cost of the first one. */
  base: z.number().int().min(0),
  /** Added for each one the player already has. */
  step: z.number().int().min(0),
});

export const BuildingDef = z.object({
  id: Id,
  name: z.string(),
  kind: z.enum(['home', 'workshop', 'burrow', 'tower']),
  w: z.number().int().min(1).max(5),
  h: z.number().int().min(1).max(5),
  roles: z.array(TileRole),
  /** Omitted cost: the building cannot be bought (for example the starting burrow). */
  cost: Cost.optional(),
  /** Walkers spawned at dawn (homes). */
  walkers: z.number().int().min(0).default(0),
  /** Territory radius in tiles (towers). */
  radius: z.number().int().min(0).default(0),
});

export const PathDef = z.object({
  id: Id,
  name: z.string(),
  /** Hops to cross one tile. */
  hops: z.number().int().min(1),
  cost: Cost,
});

export const NodeDef = z.object({
  id: Id,
  name: z.string(),
  /** The good harvested, or ANY_SPECIAL for veins that yield the territory owner's special good. */
  good: z.union([Id, z.literal(ANY_SPECIAL)]),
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
  clearWorkshopsAtDawn: z.boolean(),
  /** Income is paid out every this many hops, prorated from the reconciled day. */
  payoutHops: z.number().int().positive(),
  startingMoney: z.number().int().min(0),
  /** Value used for an ANY_SPECIAL recipe input when deriving crafted values. */
  specialInputValue: z.number().int().positive(),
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
export type RecipeVariant = z.infer<typeof RecipeVariant>;
export type Recipe = z.infer<typeof Recipe>;
export type TileRole = z.infer<typeof TileRole>;
export type Cost = z.infer<typeof Cost>;
export type BuildingDef = z.infer<typeof BuildingDef>;
export type PathDef = z.infer<typeof PathDef>;
export type NodeDef = z.infer<typeof NodeDef>;
export type Rules = z.infer<typeof Rules>;
export type Content = z.infer<typeof Content>;
export type ContentInput = z.input<typeof Content>;
