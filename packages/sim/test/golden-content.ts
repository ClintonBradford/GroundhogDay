import { ANY_GEM, checkContent } from '@groundhog/content';

/**
 * Content for golden.test.ts only. It is separate from the game's, so that tuning the game doesn't disturb the
 * recorded results. Change it only along with them. Altars want little, so that some worlds are completed.
 */
export const goldenContent = checkContent({
  goods: [
    { id: 'twig', name: 'Twig', kind: 'common', value: 15 },
    { id: 'pebble', name: 'Pebble', kind: 'common', value: 18 },
    { id: 'dew', name: 'Dew', kind: 'common', value: 5 },
    { id: 'quartz', name: 'Quartz', kind: 'gem', value: 40 },
    { id: 'garnet', name: 'Garnet', kind: 'gem', value: 50 },
    { id: 'mortar', name: 'Mortar', kind: 'crafted' },
    { id: 'charm', name: 'Charm', kind: 'crafted' },
    { id: 'brick', name: 'Brick', kind: 'crafted' },
    { id: 'crown', name: 'Crown', kind: 'crafted' },
    { id: 'cake', name: 'Cake', kind: 'crafted' },
  ],
  recipes: [
    { id: 'mortar', output: 'mortar', inputs: ['pebble', 'dew'], multiplierPct: 150 },
    { id: 'charm', output: 'charm', inputs: [ANY_GEM, 'twig'], multiplierPct: 210 },
    { id: 'brick', output: 'brick', inputs: ['mortar', 'twig'], multiplierPct: 170 },
    { id: 'crown', output: 'crown', inputs: [ANY_GEM, ANY_GEM], multiplierPct: 300 },
    // Too big for any workshop here.
    { id: 'cake', output: 'cake', inputs: ['twig', 'twig', 'dew', 'dew'], multiplierPct: 200 },
  ],
  buildings: [
    { id: 'burrow', name: 'Burrow', kind: 'burrow', w: 3, h: 3, roles: ['sell', 'sell', 'sell', 'sell', 'solid', 'sell', 'sell', 'sell', 'sell'] },
    { id: 'home', name: 'Hole', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, cost: { base: 1000, step: 200 } },
    { id: 'den', name: 'Den', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 2, cost: { base: 3000, step: 500 } },
    { id: 'small', name: 'Small Workshop', kind: 'workshop', w: 2, h: 2, roles: ['in', 'in', 'in', 'out'], cost: { base: 10000, step: 0 } },
    { id: 'large', name: 'Large Workshop', kind: 'workshop', w: 3, h: 2, roles: ['in', 'in', 'in', 'solid', 'out', 'solid'], cost: { base: 20000, step: 1000 } },
    { id: 'train', name: 'Train', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, train: { speed: 2 }, cost: { base: 2000, step: 100 } },
    { id: 'jumper', name: 'Jump Train', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, train: { speed: 2, jumps: true }, cost: { base: 2000, step: 100 } },
    { id: 'express', name: 'Fast Train', kind: 'home', w: 1, h: 1, roles: ['spawn'], walkers: 1, train: { speed: 4 }, cost: { base: 2000, step: 100 } },
    { id: 'crane', name: 'Crane', kind: 'crane', w: 1, h: 1, roles: ['crane'], takes: 2, cost: { base: 1500, step: 100 } },
    { id: 'elbow', name: 'Elbow', kind: 'crane', w: 1, h: 1, roles: ['crane'], takes: 1, cost: { base: 1500, step: 100 } },
    { id: 'maypole', name: 'Maypole', kind: 'tower', w: 1, h: 1, roles: ['solid'], radius: 7, cost: { base: 4000, step: 4000 } },
    {
      id: 'near_altar',
      name: 'Near Altar',
      kind: 'altar',
      w: 3,
      h: 3,
      roles: ['offer', 'offer', 'offer', 'offer', 'solid', 'offer', 'offer', 'offer', 'offer'],
      wants: [{ good: 'twig', count: 2 }],
      reward: { salePct: 25, restock: 1 },
    },
    {
      id: 'far_altar',
      name: 'Far Altar',
      kind: 'altar',
      w: 2,
      h: 2,
      roles: ['offer', 'offer', 'offer', 'offer'],
      heirs: 2,
      wants: [
        { good: 'pebble', count: 1 },
        { good: 'dew', count: 1 },
      ],
      reward: { salePct: 0, restock: 2 },
    },
  ],
  paths: [
    { id: 'dirt', name: 'Dirt', hops: 2, cost: { base: 60, step: 5 } },
    { id: 'stone', name: 'Stone', hops: 1, cost: { base: 100, step: 7 } },
    { id: 'rail', name: 'Rail', hops: 1, rail: true, cost: { base: 150, step: 5 } },
  ],
  nodes: [
    { id: 'shrub', name: 'Shrub', good: 'twig', yield: 3 },
    { id: 'rock', name: 'Rock', good: 'pebble', yield: 3 },
    { id: 'puddle', name: 'Puddle', good: 'dew', yield: 3 },
    { id: 'vein', name: 'Vein', good: ANY_GEM, yield: 2 },
  ],
  rules: { hopsPerDay: 100, nightHops: 12, speedupPenaltyHops: 1, maxStack: 2, payoutHops: 8, startingMoney: 90000, gemInputValue: 40, altarBonusPct: 20 },
});
