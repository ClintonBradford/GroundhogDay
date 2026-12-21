import { describe, expect, it } from 'vitest';
import { checkContent, ContentError, starterContent, variantAt, type ContentInput } from '../src/index.ts';

const clone = (): ContentInput => structuredClone(starterContent);

describe('checkContent', () => {
  it('accepts the starter content and derives values by the value rule', () => {
    const c = checkContent(starterContent);
    // mulch = (twig 15 + clover 10) * 150%
    expect(c.values.mulch).toBe(37);
    // mortar = (18 + 5 + 18) * 150%
    expect(c.values.mortar).toBe(61);
    // trinket = (special 40 + special 40 + twig 15) * 200%
    expect(c.values.trinket).toBe(190);
    expect(c.depth.twig).toBe(0);
    expect(c.depth.burrow_brick).toBe(2);
    expect(c.depth.lantern).toBe(3);
  });

  it('picks the recipe variant for a mastery level', () => {
    const mortar = checkContent(starterContent).recipes.find((r) => r.id === 'mortar')!;
    expect(variantAt(mortar, 0).inputs).toHaveLength(3);
    expect(variantAt(mortar, 14).inputs).toHaveLength(3);
    expect(variantAt(mortar, 15).inputs).toHaveLength(2);
  });

  it('rejects recipe cycles', () => {
    const c = clone();
    c.recipes.find((r) => r.id === 'mortar')!.variants[0]!.inputs = ['burrow_brick', 'dew'];
    expect(() => checkContent(c)).toThrow(/cycle/);
  });

  it('rejects unknown goods, missing recipes and bad footprints', () => {
    const c = clone();
    c.recipes[0]!.variants[0]!.inputs = ['acorn'];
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
