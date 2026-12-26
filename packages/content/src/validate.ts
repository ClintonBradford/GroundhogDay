import { ANY_GEM, Content, type ContentInput, type Recipe } from './schema.ts';

export class ContentError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(`Invalid content:\n- ${problems.join('\n- ')}`);
    this.problems = problems;
  }
}

/** Content after validation, with derived values. */
export interface CheckedContent extends Content {
  /** Sale value of every good. */
  values: Record<string, number>;
  /** Steps from raw goods: 0 for raw, 1 + deepest input for crafted. */
  depth: Record<string, number>;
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
  // Things on the map are known by one id, whichever they are.
  dupes('building or node', [...content.buildings, ...content.nodes].map((d) => d.id));
  dupes('path', content.paths.map((p) => p.id));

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
    for (const i of r.inputs) if (i !== ANY_GEM && !goods.has(i)) problems.push(`recipe "${r.id}" uses unknown good "${i}"`);
  }
  for (const g of content.goods)
    if (g.kind === 'crafted' && !recipeFor.has(g.id)) problems.push(`crafted good "${g.id}" has no recipe`);

  for (const b of content.buildings) {
    if (b.roles.length !== b.w * b.h) problems.push(`building "${b.id}" needs ${b.w * b.h} roles, has ${b.roles.length}`);
    if (b.kind === 'workshop') {
      if (!b.roles.includes('out')) problems.push(`workshop "${b.id}" has no output tile`);
      if (!b.roles.includes('in')) problems.push(`workshop "${b.id}" has no input tiles`);
    }
    if (b.kind === 'altar') {
      if (!b.roles.includes('offer')) problems.push(`altar "${b.id}" has no offering tiles`);
      if (!b.wants.length) problems.push(`altar "${b.id}" wants nothing`);
      if (b.cost) problems.push(`altar "${b.id}" cannot be bought`);
      for (const want of b.wants) if (!goods.has(want.good)) problems.push(`altar "${b.id}" wants unknown good "${want.good}"`);
    } else if (b.wants.length) problems.push(`only altars want goods ("${b.id}")`);
    if (b.train && b.kind !== 'home') problems.push(`only homes have trains ("${b.id}")`);
    if (b.train && !content.paths.some((p) => p.rail)) problems.push(`trains from "${b.id}" have no rails to run on`);
    if (b.kind === 'crane') {
      if (b.w !== 1 || b.h !== 1 || b.roles[0] !== 'crane') problems.push(`crane "${b.id}" must be a single crane tile`);
      if (!b.takes) problems.push(`crane "${b.id}" needs a side to take from`);
    } else if (b.takes || b.roles.includes('crane')) problems.push(`"${b.id}" is not a crane`);
  }
  for (const p of content.paths) if (p.rail && p.hops !== 1) problems.push(`rails "${p.id}" must take 1 hop: trains go at their own speed`);
  for (const n of content.nodes)
    if (n.good !== ANY_GEM && !goods.has(n.good)) problems.push(`node "${n.id}" yields unknown good "${n.good}"`);

  if (problems.length) throw new ContentError(problems);

  // Derive values and depth in dependency order, detecting cycles.
  const values: Record<string, number> = {};
  const depth: Record<string, number> = {};
  /** Whether a good is, or is made from, a gem. */
  const hasGem: Record<string, boolean> = {};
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
      hasGem[id] = good.kind === 'gem';
      state.set(id, 'done');
      return;
    }
    state.set(id, 'visiting');
    const v = recipeFor.get(id)!;
    let sum = 0;
    let deepest = 0;
    for (const i of v.inputs) {
      if (i === ANY_GEM) {
        sum += content.rules.gemInputValue;
        continue;
      }
      visit(i, [...trail, id]);
      sum += values[i] ?? 0;
      deepest = Math.max(deepest, depth[i] ?? 0);
    }
    values[id] = Math.floor((sum * v.multiplierPct) / 100);
    depth[id] = deepest + 1;
    hasGem[id] = v.inputs.some((i) => i === ANY_GEM || hasGem[i]);
    state.set(id, 'done');
  };
  for (const g of content.goods) visit(g.id, []);

  // Gem goods need several players' gems, so they must be worth more than any gem-free good of the same
  // depth (RULES §6): collaboration on big goods should pay.
  if (!problems.length) {
    const crafted = content.goods.filter((g) => g.kind === 'crafted');
    for (const g of crafted) {
      if (!hasGem[g.id]) continue;
      for (const plain of crafted)
        if (!hasGem[plain.id] && depth[plain.id] === depth[g.id] && values[plain.id]! >= values[g.id]!)
          problems.push(`gem good "${g.id}" (${values[g.id]}) must be worth more than "${plain.id}" (${values[plain.id]}) at depth ${depth[g.id]}`);
    }
  }
  if (problems.length) throw new ContentError(problems);

  return { ...content, values, depth };
}
