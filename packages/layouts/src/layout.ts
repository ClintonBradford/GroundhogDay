import type { CheckedContent } from '@groundhog/content';
import { applyCommand, createWorld, type Built, type CreateWorldOptions, type Dir, type World } from '@groundhog/sim';

/** A world and everything its players have built in it, in the order they built it. */
export interface Layout {
  /** The map: what `createWorld` needs besides the content. */
  world: Omit<CreateWorldOptions, 'content'>;
  built: Array<Built & { player: number }>;
}

/**
 * A layout as it is kept in a file. Each thing built is [player, building or path, x, y], and buildings also have
 * their rotation and any recipe.
 */
export interface LayoutFile {
  /** The id of the content set its world runs on. */
  content: string;
  world: Layout['world'];
  built: Array<[player: number, id: string, x: number, y: number, rot?: number, recipe?: string]>;
}

export function toFile(contentId: string, { world, built }: Layout): LayoutFile {
  return {
    content: contentId,
    world,
    built: built.map((b) => {
      if (b.kind === 'path') return [b.player, b.path, b.x, b.y];
      return b.recipe ? [b.player, b.building, b.x, b.y, b.rot, b.recipe] : [b.player, b.building, b.x, b.y, b.rot];
    }),
  };
}

export function fromFile({ world, built }: LayoutFile): Layout {
  return {
    world,
    built: built.map(([player, id, x, y, rot, recipe]) =>
      rot === undefined ? { player, kind: 'path', path: id, x, y } : { player, kind: 'building', building: id, x, y, rot: (rot & 3) as Dir, recipe: recipe ?? null },
    ),
  };
}

export interface Placed {
  world: World;
  /** What each player paid. */
  cost: number[];
  /** Things that couldn't be built, and why. */
  refused: string[];
}

/** Money is no object: `cost` says what it came to. */
const PLENTY = 1e12;

/** Build a layout in a new world, by the same commands that players send. */
export function place(content: CheckedContent, { world: options, built }: Layout): Placed {
  const world = createWorld({ content, ...options });
  for (const p of world.players) p.money = PLENTY;
  const refused: string[] = [];
  for (const { player, ...item } of built) {
    const { x, y } = item;
    const what = item.kind === 'path' ? item.path : item.building;
    const done = applyCommand(world, item.kind === 'path' ? { type: 'path', player, x, y, path: item.path } : { type: 'build', player, building: item.building, x, y, rot: item.rot });
    if (!done.ok) refused.push(`${what} at ${x},${y} for player ${player}: ${done.reason}`);
    else if (item.kind === 'building' && item.recipe) {
      const set = applyCommand(world, { type: 'setRecipe', player, id: world.nextEntityId - 1, recipe: item.recipe });
      if (!set.ok) refused.push(`${item.recipe} in the ${what} at ${x},${y}: ${set.reason}`);
    }
  }
  return { world, cost: world.players.map((p) => PLENTY - p.money), refused };
}
