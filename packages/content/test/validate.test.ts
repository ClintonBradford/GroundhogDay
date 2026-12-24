import { describe, expect, it } from 'vitest';
import { checkContent, ContentError, starterContent, type ContentInput } from '../src/index.ts';

const clone = (): ContentInput => structuredClone(starterContent);

describe('checkContent', () => {
  it('accepts the starter content and derives values by the value rule', () => {
    const c = checkContent(starterContent);
    // mulch = (twig 15 + clover 10) * 150%
    expect(c.values.mulch).toBe(37);
    // mortar = (18 + 5 + 18) * 150%
    expect(c.values.mortar).toBe(61);
    // trinket = (gem 40 + gem 40 + twig 15) * 200%
    expect(c.values.trinket).toBe(190);
    expect(c.depth.twig).toBe(0);
    expect(c.depth.burrow_brick).toBe(2);
    expect(c.depth.lantern).toBe(3);
  });

  it('checks altars: offering tiles, known wanted goods, never for sale', () => {
    const c = clone();
    const altar = c.buildings.find((b) => b.kind === 'altar')!;
    altar.roles = altar.roles.map(() => 'solid');
    altar.wants = [{ good: 'acorn', count: 1 }];
    altar.cost = { base: 1, step: 0 };
    try {
      checkContent(c);
      expect.unreachable();
    } catch (e) {
      const problems = (e as ContentError).problems.join('\n');
      expect(problems).toMatch(/no offering tiles/);
      expect(problems).toMatch(/wants unknown good "acorn"/);
      expect(problems).toMatch(/cannot be bought/);
    }
  });

  it('refuses a building and a resource with the same id', () => {
    const c = clone();
    c.nodes[0]!.id = 'home';
    expect(() => checkContent(c)).toThrow(/duplicate building or node id "home"/);
  });

  it('requires gem goods to be worth more than gem-free goods of the same depth', () => {
    const c = clone();
    c.recipes.find((r) => r.id === 'mulch')!.multiplierPct = 900;
    expect(() => checkContent(c)).toThrow(/gem good "trinket" \(190\) must be worth more than "mulch" \(225\)/);
  });

  it('rejects recipe cycles', () => {
    const c = clone();
    c.recipes.find((r) => r.id === 'mortar')!.inputs = ['burrow_brick', 'dew'];
    expect(() => checkContent(c)).toThrow(/cycle/);
  });

  it('rejects unknown goods, missing recipes and bad footprints', () => {
    const c = clone();
    c.recipes[0]!.inputs = ['acorn'];
    c.goods.push({ id: 'orphan', name: 'Orphan', kind: 'crafted' });
    c.buildings[1]!.roles = [];
    try {
      checkContent(c);
      expect.unreachable();
    } catch (e) {
      const problems = (e as ContentError).problems.join('\n');
      expect(problems).toMatch(/unknown good "acorn"/);
      expect(problems).toMatch(/"orphan" has no recipe/);
      expect(problems).toMatch(/needs 1 roles, has 0/);
    }
  });
});
