import { burrowSprite, glowSprite, holeSprite, maypoleSprite } from '#/game/art/buildings.ts';
import preview from '../.storybook/preview.tsx';
import { Workshop } from './kit/components.tsx';
import { shelf } from './kit/Drawing.tsx';
import { content, plans, workshop } from './kit/pieces.ts';

const meta = preview.meta({
  title: 'Sprites/Buildings',
  component: Workshop,
  args: { size: 'small', makes: 'clover_tea', filled: 1, done: false },
  argTypes: {
    size: { control: 'inline-radio', options: ['small', 'large', 'thrifty'] },
    makes: { control: { type: 'select', labels: { undefined: 'nothing yet' } }, options: [undefined, ...new Set(content.recipes.map((r) => r.output))] },
    filled: { control: { type: 'range', min: 0, max: 5 } },
  },
});

export const AnyWorkshop = meta.story();

/** Lit windows and sleepers in the doorways show the night: switch it on in the toolbar. */
export const InTheGame = meta.story(
  shelf(({ player, night }) => [
    [burrowSprite(player, night), 'burrow'],
    ...[0, 1, 2, 3].map((rot) => [holeSprite(player, rot, rot, night), 'groundhog hole'] as const),
    [workshop(plans.small, player, 'clover_tea', ['clover', 'dew', null, 'clover_tea'], night), 'small workshop'],
    [workshop(plans.small, player, null, [], night), 'nothing to make yet'],
    [workshop(plans.large, player, 'winter_feast', ['clover', null, 'twig', null, 'dew', 'winter_feast'], night), 'large workshop'],
    [maypoleSprite(player), 'maypole'],
    [glowSprite(), 'lamplight at night'],
  ]),
);
