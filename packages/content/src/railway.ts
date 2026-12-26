import type { ContentInput } from './schema.ts';
import { starterContent } from './starter.ts';

/**
 * The starter set with rails, trains and cranes (RULES §3 and §5). Prices start at the original's where they are known,
 * and at our own for jump and fast trains. Those of roads and rails rise about half as fast as in the original.
 */
export const railwayContent: ContentInput = {
  ...starterContent,
  paths: [
    { id: 'dirt', name: 'Dirt Track', hops: 2, cost: { base: 60, step: 3 } },
    { id: 'flagstone', name: 'Flagstone Run', hops: 1, cost: { base: 100, step: 4 } },
    { id: 'rail', name: 'Rails', hops: 1, rail: true, cost: { base: 1000, step: 50 } },
  ],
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
