import { starterContent } from '@groundhog/content';
import { goodSprite } from '#/game/art/goods.ts';
import preview from '../.storybook/preview.tsx';
import { Good } from './kit/components.tsx';
import { Shelf, shelf } from './kit/Drawing.tsx';
import { content } from './kit/pieces.ts';

const depths = [...new Set(content.goods.map((g) => content.depth[g.id]!))].sort((a, b) => a - b);

const meta = preview.meta({
  title: 'Sprites/Goods',
  component: Good,
  args: { good: 'clover_tea' },
  argTypes: { good: { control: 'select', options: content.goods.map((g) => g.id) } },
});

export const AnyOfThem = meta.story();
export const InTheGame = meta.story(shelf(() => starterContent.goods.map((g) => [goodSprite(g.id), g.name] as const)));

/** The whole goods tree of docs/GOODS.md, by how many steps it takes to make them. Most of it isn't in the game yet. */
export const WholeTree = meta.story({
  render: () => (
    <>
      {depths.map((depth) => (
        <Shelf key={depth} title={depth ? `${depth} ${depth > 1 ? 'steps' : 'step'}` : 'Picked'} of={() => content.goods.filter((g) => content.depth[g.id] === depth).map((g) => [goodSprite(g.id), g.name] as const)} />
      ))}
    </>
  ),
  parameters: { controls: { disable: true } },
});
