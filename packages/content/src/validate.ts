import { ANY_SPECIAL, Content, type ContentInput, type Recipe } from './schema.ts';

export class ContentError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Invalid content:\n- ${problems.join('\n- ')}`);
  }
}

/** Content after validation, with derived values. */
export interface CheckedContent extends Content {
  /** Sale value of every good at mastery level 0. */
  values: Record<string, number>;
  /** Steps from raw goods: 0 for raw, 1 + deepest input for crafted. */
  depth: Record<string, number>;
}

/** The variant of a recipe in force at a mastery level. */
export function variantAt(recipe: Recipe, level: number) {
  let best = recipe.variants[0]!;
  for (const v of recipe.variants) if (v.minLevel <= level && v.minLevel >= best.minLevel) best = v;
  return best;
}

/** Parse and check content: references, uniqueness, footprints, one recipe per crafted good, no cycles. */
export function checkContent(input: ContentInput): CheckedContent {
  const content = Content.parse(input);
  const problems: string[] = [];
  const dupes = (label: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) problems.push(`duplicate ${label} id "${id}"`);
      seen.add(id);
    }
  };
  dupes('good', content.goods.map((g) => g.id));
  dupes('recipe', content.recipes.map((r) => r.id));
  dupes('building', content.buildings.map((b) => b.id));
  dupes('path', content.paths.map((p) => p.id));
  dupes('node', content.nodes.map((n) => n.id));

  const goods = new Map(content.goods.map((g) => [g.id, g]));
  for (const g of content.goods) {
    if (g.kind !== 'crafted' && g.value === undefined) problems.push(`raw good "${g.id}" needs a value`);
    if (g.kind === 'crafted' && g.value !== undefined) problems.push(`crafted good "${g.id}" must not set a value`);
  }

  const recipeFor = new Map<string, Recipe>();
  for (const r of content.recipes) {
    const out = goods.get(r.output);
    if (!out) problems.push(`recipe "${r.id}" outputs unknown good "${r.output}"`);
    else if (out.kind !== 'crafted') problems.push(`recipe "${r.id}" outputs raw good "${r.output}"`);
    if (recipeFor.has(r.output)) problems.push(`good "${r.output}" has more than one recipe`);
    recipeFor.set(r.output, r);
    if (!r.variants.some((v) => v.minLevel === 0)) problems.push(`recipe "${r.id}" has no level-0 variant`);
    for (const v of r.variants)
      for (const i of v.inputs)
        if (i !== ANY_SPECIAL && !goods.has(i)) problems.push(`recipe "${r.id}" uses unknown good "${i}"`);
  }
  for (const g of content.goods)
    if (g.kind === 'crafted' && !recipeFor.has(g.id)) problems.push(`crafted good "${g.id}" has no recipe`);

  for (const b of content.buildings) {
    if (b.roles.length !== b.w * b.h) problems.push(`building "${b.id}" needs ${b.w * b.h} roles, has ${b.roles.length}`);
    if (b.kind === 'workshop') {
      if (!b.roles.includes('out')) problems.push(`workshop "${b.id}" has no output tile`);
      if (!b.roles.includes('in')) problems.push(`workshop "${b.id}" has no input tiles`);
    }
  }
  for (const n of content.nodes)
    if (n.good !== ANY_SPECIAL && !goods.has(n.good)) problems.push(`node "${n.id}" yields unknown good "${n.good}"`);

  if (problems.length) throw new ContentError(problems);

  // Derive values and depth in dependency order, detecting cycles (level-0 variants define the tree).
  const values: Record<string, number> = {};
  const depth: Record<string, number> = {};
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string, trail: string[]): void => {
    if (state.get(id) === 'done') return;
    if (state.get(id) === 'visiting') {
      problems.push(`recipe cycle: ${[...trail, id].join(' -> ')}`);
      return;
    }
    const good = goods.get(id)!;
    if (good.kind !== 'crafted') {
      values[id] = good.value!;
      depth[id] = 0;
      state.set(id, 'done');
      return;
    }
    state.set(id, 'visiting');
    const v = variantAt(recipeFor.get(id)!, 0);
    let sum = 0;
    let deepest = 0;
    for (const i of v.inputs) {
      if (i === ANY_SPECIAL) {
        sum += content.rules.specialInputValue;
        continue;
      }
      visit(i, [...trail, id]);
      sum += values[i] ?? 0;
      deepest = Math.max(deepest, depth[i] ?? 0);
    }
    values[id] = Math.floor((sum * v.multiplierPct) / 100);
    depth[id] = deepest + 1;
    state.set(id, 'done');
  };
  for (const g of content.goods) visit(g.id, []);
  if (problems.length) throw new ContentError(problems);

  return { ...content, values, depth };
}
