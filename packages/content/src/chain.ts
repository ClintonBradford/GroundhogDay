import { ANY_GEM } from './schema.ts';
import type { CheckedContent } from './validate.ts';

/** What it takes to make one of a good from nothing, all the way down. */
export interface Chain {
  /** Raw goods in one, by id. Gems of any kind are counted under ANY_GEM. */
  raw: Record<string, number>;
  /** How many different gems, and so how many players, it needs. */
  gems: number;
  /** The gems that it, or something it is made from, asks for by name. */
  named: ReadonlySet<string>;
}

const known = new WeakMap<CheckedContent, Map<string, Chain>>();

/** The chain of every good, by id. */
export function chainsOf(content: CheckedContent): ReadonlyMap<string, Chain> {
  const hit = known.get(content);
  if (hit) return hit;
  const goods = new Map(content.goods.map((g) => [g.id, g]));
  const inputs = new Map(content.recipes.map((r) => [r.output, r.inputs]));
  const chains = new Map<string, Chain>([[ANY_GEM, { raw: { [ANY_GEM]: 1 }, gems: 1, named: new Set() }]]);
  const visit = (id: string): Chain => {
    const done = chains.get(id);
    if (done) return done;
    const made = inputs.get(id);
    const chain = made ? join(made) : { raw: { [id]: 1 }, gems: 0, named: new Set(goods.get(id)!.kind === 'gem' ? [id] : []) };
    chain.gems = Math.max(chain.gems, chain.named.size);
    chains.set(id, chain);
    return chain;
  };
  const join = (made: string[]) => {
    const parts = made.map(visit);
    const raw: Record<string, number> = {};
    for (const part of parts) for (const [id, n] of Object.entries(part.raw)) raw[id] = (raw[id] ?? 0) + n;
    // Gems of any kind must differ within a recipe, but the same ones will do again in the next.
    const here = made.filter((id) => id === ANY_GEM).length;
    return { raw, gems: Math.max(here, ...parts.map((p) => p.gems)), named: new Set(parts.flatMap((p) => [...p.named])) };
  };
  for (const g of content.goods) visit(g.id);
  known.set(content, chains);
  return chains;
}

/** Whether players who dig up these gems between them can make a good. */
export const canMake = (chain: Chain, gems: ReadonlySet<string>) => chain.gems <= gems.size && [...chain.named].every((id) => gems.has(id));
