/** What the Burrowpedia knows about goods, and how it finds them. */
import { ANY_GEM, canMake, chainsOf, type CheckedContent } from '@groundhog/content';
import type { World } from '@groundhog/sim';

/** The gems that are dug up in a world: one for every seat, taken or not. */
export const gemsOf = (w: World): ReadonlySet<string> => new Set(w.players.flatMap((p) => w.content.goodIds[p.gem] ?? []));

/** Goods and how many of each, in the order they first appear. */
export function tally(ids: readonly string[]): Array<[id: string, count: number]> {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts];
}

export const nameOf = (content: CheckedContent, id: string) => (id === ANY_GEM ? 'any gem' : content.goods.find((g) => g.id === id)!.name);

/** Letters without accents, so that "deja" finds Déjà Vu. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export interface Search {
  /** Part of a good's name, or of something it is made from. */
  text?: string;
  /** Leave out what can't be made from these gems. */
  gems?: ReadonlySet<string>;
  /** Only what a workshop with so many places for goods can make. */
  slots?: number;
}

/** The goods that fit a search, by how many steps they take to make, and the cheapest first. */
export function findGoods(content: CheckedContent, { text = '', gems, slots }: Search): Array<[steps: number, ids: string[]]> {
  const chains = chainsOf(content);
  const inputs = new Map(content.recipes.map((r) => [r.output, r.inputs]));
  const wanted = plain(text);
  const named = (id: string) => plain(nameOf(content, id)).includes(wanted);
  const steps = new Map<number, string[]>();
  const all = content.goods.map((g) => g.id).sort((a, b) => content.depth[a]! - content.depth[b]! || content.values[a]! - content.values[b]!);
  for (const id of all) {
    const made = inputs.get(id);
    if (slots !== undefined && !(made && made.length <= slots)) continue;
    if (gems && !canMake(chains.get(id)!, gems)) continue;
    if (!named(id) && !made?.some(named)) continue;
    const at = content.depth[id]!;
    steps.set(at, [...(steps.get(at) ?? []), id]);
  }
  return [...steps];
}
