import type { ContentInput } from './schema.ts';
import { treeContent } from './tree.ts';

type BuildingInput = ContentInput['buildings'][number];

/** Altars that ask for less than in the tree set, whose longest chains nobody has fitted into a day (docs/GOODS.md). */
const eased: Record<string, Pick<BuildingInput, 'heirs' | 'wants'>> = {
  thaw_altar: { heirs: 1, wants: [{ good: 'rain_gauge', count: 1 }] },
  aurora_altar: { heirs: 5, wants: [{ good: 'rain_gauge', count: 1 }, { good: 'fireworks', count: 1 }] },
};

const eight = treeContent.buildings.find((b) => b.id === 'eight_altar')!;

/** Something to wear, and a gem from each of a team of four. */
const outfit = (...gems: string[]) => [{ good: 'glad_rags', count: 1 }, ...gems.map((good) => ({ good, count: 1 }))];

/** Eight players work as two teams, each with an altar of its own, and between them need every gem. */
const teams: BuildingInput[] = [
  { ...eight, id: 'winter_altar', name: 'Winter Altar', heirs: 4, wants: outfit('quartz', 'mica', 'moonstone', 'lapis'), reward: { restock: 2 } },
  { ...eight, id: 'spring_altar', name: 'Spring Altar', heirs: 4, wants: outfit('garnet', 'jasper', 'peridot', 'sunstone'), reward: { salePct: 50 } },
];

/** The full goods tree again, with altars that can be filled in a day (packages/layouts/wins). */
export const goalsContent: ContentInput = {
  ...treeContent,
  buildings: [...treeContent.buildings.filter((b) => b.id !== 'eight_altar').map((b) => ({ ...b, ...eased[b.id] })), ...teams],
};
