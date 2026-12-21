import { ANY_SPECIAL, type ContentInput } from './schema.ts';

/**
 * A small, original starter set for developing and testing the engine.
 * The full recipe tree is Phase 3 work (see docs/PLAN.md and docs/research/recipedia-analysis.md).
 */
export const starterContent: ContentInput = {
  goods: [
    { id: 'twig', name: 'Twig', kind: 'common', value: 15, description: 'Snapped from a low branch.' },
    { id: 'pebble', name: 'Pebble', kind: 'common', value: 18, description: 'Smooth and round, perfect for a burrow wall.' },
    { id: 'dew', name: 'Dew', kind: 'common', value: 5, description: 'Collected at first light.' },
    { id: 'clover', name: 'Clover', kind: 'common', value: 10, description: 'Three leaves, occasionally four.' },
    { id: 'quartz', name: 'Quartz', kind: 'special', value: 40 },
    { id: 'mica', name: 'Mica', kind: 'special', value: 40 },
    { id: 'garnet', name: 'Garnet', kind: 'special', value: 50 },
    { id: 'jasper', name: 'Jasper', kind: 'special', value: 45 },
    { id: 'mulch', name: 'Mulch', kind: 'crafted' },
    { id: 'clover_tea', name: 'Clover Tea', kind: 'crafted' },
    { id: 'mortar', name: 'Mortar', kind: 'crafted' },
    { id: 'burrow_brick', name: 'Burrow Brick', kind: 'crafted' },
    { id: 'trinket', name: 'Trinket', kind: 'crafted' },
    { id: 'lantern', name: 'Burrow Lantern', kind: 'crafted' },
    { id: 'winter_feast', name: 'Winter Feast', kind: 'crafted' },
  ],
  recipes: [
    { id: 'mulch', output: 'mulch', variants: [{ minLevel: 0, inputs: ['twig', 'clover'], multiplierPct: 150 }] },
    { id: 'clover_tea', output: 'clover_tea', variants: [{ minLevel: 0, inputs: ['dew', 'clover'], multiplierPct: 150 }] },
    {
      id: 'mortar',
      output: 'mortar',
      variants: [
        { minLevel: 0, inputs: ['pebble', 'dew', 'pebble'], multiplierPct: 150 },
        { minLevel: 15, inputs: ['pebble', 'dew'], multiplierPct: 190 },
      ],
    },
    { id: 'burrow_brick', output: 'burrow_brick', variants: [{ minLevel: 0, inputs: ['mortar', 'pebble', 'twig'], multiplierPct: 170 }] },
    { id: 'trinket', output: 'trinket', variants: [{ minLevel: 0, inputs: [ANY_SPECIAL, ANY_SPECIAL, 'twig'], multiplierPct: 200 }] },
    { id: 'lantern', output: 'lantern', variants: [{ minLevel: 0, inputs: ['burrow_brick', 'trinket', 'clover_tea'], multiplierPct: 180 }] },
    {
      id: 'winter_feast',
      output: 'winter_feast',
      variants: [{ minLevel: 0, inputs: ['mulch', 'clover_tea', 'clover', 'clover', 'dew'], multiplierPct: 220 }],
    },
  ],
  buildings: [
    { id: 'burrow', name: 'Burrow', kind: 'burrow', w: 3, h: 3, roles: ['sell', 'sell', 'sell', 'sell', 'solid', 'sell', 'sell', 'sell', 'sell'] },
    { id: 'home', name: 'Groundhog Hole', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, cost: { base: 1000, step: 200 } },
    { id: 'workshop_small', name: 'Small Workshop', kind: 'workshop', w: 2, h: 2, roles: ['in', 'in', 'in', 'out'], cost: { base: 10000, step: 0 } },
    {
      id: 'workshop_large',
      name: 'Large Workshop',
      kind: 'workshop',
      w: 3,
      h: 3,
      roles: ['in', 'in', 'in', 'in', 'solid', 'in', 'solid', 'out', 'solid'],
      cost: { base: 50000, step: 0 },
    },
    { id: 'heat_tower', name: 'Heat Lamp', kind: 'tower', w: 1, h: 1, roles: ['solid'], radius: 7, cost: { base: 185000, step: 20000 } },
  ],
  paths: [
    { id: 'dirt', name: 'Dirt Track', hops: 2, cost: { base: 60, step: 5 } },
    { id: 'flagstone', name: 'Flagstone Run', hops: 1, cost: { base: 100, step: 7 } },
  ],
  nodes: [
    { id: 'shrub', name: 'Shrub', good: 'twig', yield: 3 },
    { id: 'rock', name: 'Rock', good: 'pebble', yield: 3 },
    { id: 'puddle', name: 'Puddle', good: 'dew', yield: 3 },
    { id: 'clover_patch', name: 'Clover Patch', good: 'clover', yield: 3 },
    { id: 'vein', name: 'Glittering Vein', good: ANY_SPECIAL, yield: 2 },
  ],
  rules: {
    hopsPerDay: 148,
    nightHops: 16,
    speedupPenaltyHops: 1,
    maxStack: 2,
    clearWorkshopsAtDawn: true,
    payoutHops: 8,
    startingMoney: 20000,
    specialInputValue: 40,
  },
};
