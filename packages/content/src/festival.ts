import { railwayContent } from './railway.ts';
import type { ContentInput } from './schema.ts';

/** The railway set with a big maypole: five times the price of an ordinary one, rising five times as fast, for twice the reach. */
export const festivalContent: ContentInput = {
  ...railwayContent,
  buildings: [
    ...railwayContent.buildings,
    { id: 'maypole_big', name: 'Big Maypole', kind: 'tower', w: 1, h: 1, roles: ['solid'], radius: 14, cost: { base: 20000, step: 20000 } },
  ],
};
