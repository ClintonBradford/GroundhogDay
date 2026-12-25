import { holeSprite } from '#/game/art/buildings.ts';
import { crayonSprite, easelSprite, flingSprite, handoffSprite, messagePostSprite } from '#/game/art/planned.ts';
import preview from '../.storybook/preview.tsx';
import { shelf } from './kit/Drawing.tsx';
import { plans, workshop } from './kit/pieces.ts';

const DIRS = [0, 1, 2, 3] as const;

const meta = preview.meta({
  title: 'Sprites/Planned buildings',
  parameters: { docs: { description: { component: 'Drawn, but waiting for rules. `docs/ART.md` says what each of them still needs.' } } },
});

/** Holes for two, and for haulers. */
export const Holes = meta.story(
  shelf(({ player, night }) => (['twins', 'hauler'] as const).flatMap((who) => DIRS.map((rot) => [holeSprite(player, rot, rot, night, who), who] as const))),
);

/** Two ingredients instead of three, for a product that is worth less. */
export const ThriftyWorkshop = meta.story(shelf(({ player, night }) => [[workshop(plans.thrifty, player, 'yarn', ['hay', 'twine', null], night)]]));

/** An arm that passes goods from the side it takes from to the side it gives to. */
export const HandOff = meta.story(
  shelf(({ player }) => [...[1, 2, 3, 4, 5].map((heading) => [handoffSprite(player, 1, 5, heading, 'dew')] as const), [handoffSprite(player, 0, 2, 2, null), 'round a corner']]),
);

/** Throws goods over whatever is in the way. */
export const Fling = meta.story(shelf(({ player }) => (['ready', 'loaded', 'thrown'] as const).map((state) => [flingSprite(player, 1, state, 'hay'), state] as const)));

export const MessagePost = meta.story(
  shelf(({ player }) => [
    [messagePostSprite(player, false), 'nothing new'],
    [messagePostSprite(player, true), 'unread'],
  ]),
);

export const Shrine = meta.story(shelf(() => [0, 1, 2, 3].map((given) => [easelSprite('syrup', 3, given), `${given} of 3`] as const)));

/** For more harvest, more worth, more reach, or hush. */
export const Totems = meta.story(shelf(({ player }) => (['harvest', 'worth', 'reach', 'hush'] as const).map((kind) => [crayonSprite(kind, player, 'hay'), kind] as const)));
