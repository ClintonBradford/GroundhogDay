/** Everything the goods tree (docs/GOODS.md) has besides the goods of the starter set. */
import { early } from './early.ts';
import type { Goods } from './kit.ts';
import { late } from './late.ts';
import { middle } from './middle.ts';

export const tree: Goods = { ...early, ...middle, ...late };
