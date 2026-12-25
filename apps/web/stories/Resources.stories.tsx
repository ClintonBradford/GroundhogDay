import { frozenNodeSprite, nodeKinds, nodeSprite } from '#/game/art/nodes.ts';
import preview from '../.storybook/preview.tsx';
import { Resource } from './kit/components.tsx';
import { shelf } from './kit/Drawing.tsx';
import { content, gems } from './kit/pieces.ts';

const meta = preview.meta({
  title: 'Sprites/Resources',
  component: Resource,
  args: { kind: 'shrub', frozen: false, left: 3, gem: gems[0]! },
  argTypes: { kind: { control: 'inline-radio', options: nodeKinds }, left: { control: { type: 'range', min: 0, max: 3 } }, gem: { control: 'inline-radio', options: gems } },
});

export const AnyOfThem = meta.story();
export const Frozen = meta.story(shelf(() => nodeKinds.map((kind) => [frozenNodeSprite(kind), content.nodes.find((n) => n.id === kind)?.name] as const)));
export const FromFullToPickedBare = meta.story(shelf(() => nodeKinds.flatMap((kind) => (kind === 'vein' ? [2, 1, 0] : [3, 2, 1, 0]).map((left) => [nodeSprite(kind, left, gems[0]!)] as const))));
/** Every player's veins give a gem of their own. The game has Quartz, Mica, Garnet and Jasper; the others are for worlds with up to eight players. */
export const Gems = meta.story(shelf(() => gems.map((gem) => [nodeSprite('vein', 2, gem), content.goods.find((g) => g.id === gem)!.name] as const)));
