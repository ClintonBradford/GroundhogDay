import type { World } from '@groundhog/sim';
import { hammerSprite, magnifierSprite, roadSprite } from '#/game/art/icons.ts';
import { previewBuilding, type Placed } from '#/game/scene.ts';
import type { Tool } from '#/game/tools.ts';
import { Picture } from './Picture.tsx';

/** What a tool does or builds, as it looks on the map. */
export function ToolIcon({ tool, w, player }: { tool: Tool; w: World; player: number }) {
  return <Picture parts={partsOf(tool, w, player)} width={72} height={48} />;
}

function partsOf(tool: Tool, w: World, player: number): Placed[] {
  switch (tool.kind) {
    case 'inspect':
      return [{ art: magnifierSprite, x: 0, y: 0 }];
    case 'path':
      return [{ art: roadSprite(tool.path), x: 0, y: 0 }];
    case 'demolish':
      return [{ art: hammerSprite, x: 0, y: 0 }];
    case 'build':
      return previewBuilding(w, tool.building, 0, 0, 1, player) ?? [];
  }
}
