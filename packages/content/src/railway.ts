import type { ContentInput } from './schema.ts';
import { starterContent } from './starter.ts';

/**
 * The starter set with rails, trains and cranes (RULES §3 and §5). Prices are the original's where they are known:
 * those of the jump and fast trains are placeholders until Phase 3 balancing.
 */
export const railwayContent: ContentInput = {
  ...starterContent,
  paths: [...starterContent.paths, { id: 'rail', name: 'Rails', hops: 1, rail: true, cost: { base: 1000, step: 100 } }],
  buildings: [
    ...starterContent.buildings,
    { id: 'depot', name: 'Train Depot', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, train: { speed: 2 }, cost: { base: 2000, step: 500 } },
    { id: 'depot_jump', name: 'Jump Train Depot', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, train: { speed: 2, jumps: true }, cost: { base: 4000, step: 1000 } },
    { id: 'depot_fast', name: 'Fast Train Depot', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, train: { speed: 4 }, cost: { base: 8000, step: 2000 } },
    { id: 'crane', name: 'Crane', kind: 'crane', w: 1, h: 1, roles: ['crane'], takes: 2, cost: { base: 10000, step: 1000 } },
    // Turning one round doesn't make it swing the other way, so there is one for each.
    { id: 'crane_right', name: 'Right-Angle Crane (clockwise)', kind: 'crane', w: 1, h: 1, roles: ['crane'], takes: 3, cost: { base: 10000, step: 1000 } },
    { id: 'crane_left', name: 'Right-Angle Crane (anticlockwise)', kind: 'crane', w: 1, h: 1, roles: ['crane'], takes: 1, cost: { base: 10000, step: 1000 } },
  ],
};
