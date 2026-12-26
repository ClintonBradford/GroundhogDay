import { ANY_GEM, checkContent, treeContent } from '@groundhog/content';
import { expect, it } from 'vitest';
import { applyCommand, createWorld, NONE, step } from '../src/index.ts';
import { addWalker, row } from './helpers.ts';

const content = checkContent(treeContent);

it('groundhogs can bring a workshop all it needs for every recipe of the tree, and take away the product', () => {
  const w = createWorld({ content, width: 40, height: 20, seed: 1, players: [{ x: 30, y: 12 }], generateNodes: false });
  w.owner.fill(0);
  w.players[0]!.money = 1e9;
  // Roads on every side of a large workshop.
  const road = w.content.pathIndex.get('flagstone')! + 1;
  const lay = (tiles: Array<[number, number]>) => tiles.forEach(([x, y]) => (w.path[y * w.width + x] = road));
  lay([...row(4, 2, 12), ...row(8, 2, 12), [4, 5], [4, 6], [4, 7], [8, 5], [8, 6], [8, 7]]);
  expect(applyCommand(w, { type: 'build', player: 0, building: 'workshop_large', x: 5, y: 5, rot: 0 }).ok).toBe(true);
  const shop = w.entities[w.nextEntityId - 1]!;
  const gems = w.content.gems.map((g) => w.content.goodIds[g]!);
  w.tick = 1;
  for (const recipe of content.recipes) {
    expect(applyCommand(w, { type: 'setRecipe', player: 0, id: shop.id, recipe: recipe.id }).ok, recipe.id).toBe(true);
    let gem = 0;
    // Three along the top, whoever is in front first, and one down each side.
    const stops = [[6, 4, 1], [5, 4, 1], [4, 4, 1], [4, 5, 2], [8, 5, 2]] as const;
    recipe.inputs.forEach((id, i) => {
      const [x, y, dir] = stops[i]!;
      addWalker(w, x, y, dir, id === ANY_GEM ? gems[gem++]! : id);
    });
    step(w);
    expect(w.walkers.map((k) => k.carry), recipe.id).toEqual(recipe.inputs.map(() => NONE));
    w.walkers = [];
    addWalker(w, 5, 8, 1);
    step(w);
    expect(w.content.goodIds[w.walkers[0]!.carry], recipe.id).toBe(recipe.output);
    w.walkers = [];
    w.tick = 1;
  }
});
