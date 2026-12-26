import type { BuildingDef } from '@groundhog/content';
import type { Compiled } from '@groundhog/sim';

export type Tool =
  | { kind: 'inspect' }
  | { kind: 'path'; path: string }
  | { kind: 'build'; building: string }
  | { kind: 'demolish' };

/** Something to choose from a drawer. */
export interface Item {
  label: string;
  hint: string;
  tool: Tool;
}

/** One kind of thing in the bottom bar. Its key stays the same in every world, whatever else that world has. */
export interface Drawer {
  key: string;
  label: string;
  hint: string;
  items: Item[];
  /** Whether what is in it can face different ways. */
  turns: boolean;
}

const plural = (n: number, thing: string) => `${n} ${thing}${n === 1 ? '' : 's'}`;

function hintOf(def: BuildingDef): string {
  switch (def.kind) {
    case 'home': {
      if (!def.train) return `${plural(def.walkers, 'groundhog')} ${def.walkers === 1 ? 'comes' : 'come'} out each morning (R to rotate)`;
      const { speed, jumps } = def.train;
      return `Its train crosses ${plural(speed, 'tile')} a hop, and ${jumps ? 'jumps over oncoming trains' : 'waits for trains in its way'}. It can't harvest resources (R to rotate)`;
    }
    case 'workshop':
      return `${plural(def.roles.filter((r) => r === 'in').length, 'input')} (R to rotate)`;
    case 'crane':
      return `Passes goods between groundhogs and trains, ${def.takes === 2 ? 'straight across' : 'round a corner'}, but not into or out of buildings (R to rotate)`;
    case 'tower':
      return `Melts the snow for ${plural(def.radius, 'tile')} around it to claim new ground`;
    case 'burrow':
    case 'altar':
      return '';
  }
}

/** The bottom bar for a world. Drawers that it has nothing for are left out: older worlds have no trains or cranes. */
export function drawersOf(content: Compiled): Drawer[] {
  const paths = (rail: boolean): Item[] =>
    content.paths
      .filter((p) => (p.rail ?? false) === rail)
      .map((p) => ({ label: p.name, hint: rail ? 'For trains only' : `${plural(p.hops, 'hop')} per tile`, tool: { kind: 'path', path: p.id } }));
  const buildings = (belongs: (def: BuildingDef) => boolean): Item[] =>
    [...content.buildings.values()].filter(belongs).map((def) => ({ label: def.name, hint: hintOf(def), tool: { kind: 'build', building: def.id } }));
  const drawers: Drawer[] = [
    { key: '1', label: 'Inspect', hint: 'Select a building', items: [{ label: 'Inspect', hint: '', tool: { kind: 'inspect' } }], turns: false },
    { key: '2', label: 'Paths', hint: 'Roads for groundhogs', items: paths(false), turns: false },
    { key: '3', label: 'Rails', hint: 'Tracks for trains', items: paths(true), turns: false },
    { key: '4', label: 'Holes', hint: 'Where groundhogs live', items: buildings((d) => d.kind === 'home' && !d.train), turns: true },
    { key: '5', label: 'Depots', hint: 'Where trains come from', items: buildings((d) => d.train !== undefined), turns: true },
    { key: '6', label: 'Workshops', hint: 'Turn goods into better ones', items: buildings((d) => d.kind === 'workshop'), turns: true },
    { key: '7', label: 'Cranes', hint: 'Pass goods from one road or track to another', items: buildings((d) => d.kind === 'crane'), turns: true },
    { key: '8', label: 'Maypoles', hint: 'Claims new ground', items: buildings((d) => d.kind === 'tower'), turns: false },
    {
      key: '9',
      label: 'Demolish',
      hint: 'Remove buildings, paths and rails',
      items: [{ label: 'Demolish', hint: 'Click or drag over buildings, paths and rails to remove them, for a full refund (Ctrl+Z undoes)', tool: { kind: 'demolish' } }],
      turns: false,
    },
  ];
  return drawers.filter((d) => d.items.length > 0);
}

export const sameTool = (a: Tool, b: Tool) => JSON.stringify(a) === JSON.stringify(b);

/** Where a tool is in a drawer, or -1. */
export const placeIn = (drawer: Drawer, tool: Tool) => drawer.items.findIndex((item) => sameTool(item.tool, tool));

/** What opening a drawer puts in hand: what was last used from it, or else its first item. `used` has the latest first. */
export const openWith = (drawer: Drawer, used: readonly Tool[]): Tool => used.find((tool) => placeIn(drawer, tool) >= 0) ?? drawer.items[0]!.tool;

/** What pressing a drawer's key puts in hand. Pressing it again goes on to the next item. */
export function pressed(drawer: Drawer, tool: Tool, used: readonly Tool[]): Tool {
  const at = placeIn(drawer, tool);
  return at < 0 ? openWith(drawer, used) : drawer.items[(at + 1) % drawer.items.length]!.tool;
}
