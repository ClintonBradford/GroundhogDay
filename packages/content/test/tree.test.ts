import { describe, expect, it } from 'vitest';
import { ANY_GEM, canMake, chainsOf, checkContent, treeContent } from '../src/index.ts';

// The promises docs/GOODS.md makes about the tree, so a tuning change that breaks one is noticed.
const content = checkContent(treeContent);
const chains = chainsOf(content);
const crafted = content.goods.filter((g) => g.kind === 'crafted').map((g) => g.id);
const depths = [...new Set(crafted.map((id) => content.depth[id]!))].sort((a, b) => a - b);

/** Raw goods in one unit, by material; every gem counts as 'gem'. */
function raw(id: string): Record<string, number> {
  const total: Record<string, number> = {};
  for (const [k, n] of Object.entries(chains.get(id)!.raw)) {
    const material = content.goods.find((g) => g.id === k)?.kind === 'common' ? k : 'gem';
    total[material] = (total[material] ?? 0) + n;
  }
  return total;
}
const rawTotal = (id: string) => Object.values(raw(id)).reduce((a, b) => a + b, 0);
/** Different gems, and so different players, a good needs. */
const gems = (id: string) => chains.get(id)!.gems;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)]! + s[Math.ceil((s.length - 1) / 2)]!) / 2;
};

describe('goods tree', () => {
  it('has the size and shape it was designed to', () => {
    expect(content.goods.filter((g) => g.kind === 'common')).toHaveLength(4);
    // One for each player of an eight-seat world.
    expect(content.goods.filter((g) => g.kind === 'gem')).toHaveLength(8);
    expect(depths.map((d) => crafted.filter((id) => content.depth[id] === d).length)).toEqual([15, 25, 30, 17, 12, 11, 8, 5, 3, 2, 2]);
    for (const g of content.goods) expect(g.description, g.id).not.toBe('');
  });

  it('never gives two goods the same recipe', () => {
    const recipes = content.recipes.map((r) => [...r.inputs].sort().join(' '));
    expect(recipes.filter((r, i) => recipes.indexOf(r) !== i)).toEqual([]);
  });

  it('shares no word with anything players build', () => {
    const words = (name: string) => name.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 3);
    const built = new Set([...content.buildings, ...content.paths].flatMap((b) => words(b.name)));
    // Pieces docs/RULES.md plans to add.
    for (const w of ['path', 'post', 'station', 'cart', 'shrine', 'totem']) built.add(w);
    expect(content.goods.map((g) => g.name).filter((name) => words(name).some((w) => built.has(w)))).toEqual([]);
  });

  it('gets dearer to make and worth more with every step of depth', () => {
    const at = (d: number, f: (id: string) => number) => median(crafted.filter((id) => content.depth[id] === d).map(f));
    for (const d of depths.slice(1)) {
      expect(at(d, (id) => content.values[id]!), `value at depth ${d}`).toBeGreaterThan(at(d - 1, (id) => content.values[id]!));
      expect(at(d, rawTotal), `raw goods at depth ${d}`).toBeGreaterThan(at(d - 1, rawTotal));
    }
    // Some deep goods sell for less than their parts, but never lose more than a quarter.
    for (const r of content.recipes) expect(r.multiplierPct, r.id).toBeGreaterThanOrEqual(75);
  });

  it('can be made from one day of the smallest world with enough gems', () => {
    // Raw goods a day, of each common material and of gems, averaged over worlds from the generator:
    // practice (48x48), then 4 seats (52x52), 6 (78x52) and 8 (104x52). Nothing carries over to the next day.
    const harvest = (n: number) => (n <= 1 ? { common: 46, gem: 30 } : n <= 4 ? { common: 71, gem: 46 } : n <= 6 ? { common: 105, gem: 69 } : { common: 140, gem: 91 });
    for (const id of crafted) {
      const { gem, common } = harvest(gems(id));
      for (const [k, n] of Object.entries(raw(id))) expect(n / (k === 'gem' ? gem : common), `${id}: ${k}`).toBeLessThanOrEqual(0.85);
    }
  });

  it('ends in a good for every size of group, and nowhere else', () => {
    const used = new Set(content.recipes.flatMap((r) => r.inputs));
    expect(Object.fromEntries(crafted.filter((id) => !used.has(id)).map((id) => [id, gems(id)]))).toEqual({
      winter_feast: 0,
      blue_ribbon: 1,
      perfect_nap: 1,
      snow_day: 2,
      time_loop: 3,
      early_spring: 4,
      grand_finale: 5,
      may_day: 8,
    });
  });

  it('knows what goes into each good, all the way down', () => {
    // Worked out by hand: a lantern is a torch and two trinkets.
    expect(chains.get('lantern')).toEqual({ raw: { twig: 5, dew: 1, clover: 1, [ANY_GEM]: 4 }, gems: 2, named: new Set() });
    expect(chains.get('winter_dancers')!.named).toEqual(new Set(['quartz', 'mica', 'moonstone', 'lapis']));
    // The chain that names all eight gems, and asks for five of any kind on the way.
    expect(chains.get('may_day')!.gems).toBe(8);
    const winter = new Set(['quartz', 'mica', 'moonstone', 'lapis']);
    expect(canMake(chains.get('winter_dancers')!, winter)).toBe(true);
    // Four gems, but not the right ones.
    expect(canMake(chains.get('spring_dancers')!, winter)).toBe(false);
    expect(canMake(chains.get('rainbow')!, winter)).toBe(false);
  });
});
