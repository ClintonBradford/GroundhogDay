/**
 * Everything the proposed goods tree adds (docs/GOODS.md). The game leaves it out of what players download until a
 * world uses it: then `goods.ts` can start out with all of these.
 */
import { early } from './early.ts';
import type { Goods } from './kit.ts';
import { late } from './late.ts';
import { middle } from './middle.ts';

export const tree: Goods = { ...early, ...middle, ...late };
