import { crossingSprite, roadSprite } from '#/game/art/icons.ts';
import { stub, WAYS } from '#/game/routes.ts';
import preview from '../.storybook/preview.tsx';
import { Road, ways } from './kit/components.tsx';
import { shelf } from './kit/Drawing.tsx';

const meta = preview.meta({
  title: 'Sprites/Roads and rails',
  component: Road,
  args: { path: 'flagstone', ways: ['north–south', 'east–south'] },
  argTypes: {
    path: { control: 'inline-radio', options: ['dirt', 'flagstone', 'rail'] },
    ways: { control: 'inline-check', options: [...ways.keys()] },
  },
});

/** All a tile can look like: on its own, a loose end, one way across it, or any two together. */
const shapes = [0, ...[0, 1, 2, 3].map(stub), ...WAYS.map((w) => w.bit), ...WAYS.flatMap((a, i) => WAYS.slice(i + 1).map((b) => a.bit | b.bit))];
const allOf = (path: string) => shelf(() => shapes.map((shape) => [roadSprite(path, shape)] as const));

export const AnyTile = meta.story();
export const DirtTrack = meta.story(allOf('dirt'));
export const Flagstones = meta.story(allOf('flagstone'));
/** Not in the game yet. */
export const Rails = meta.story(allOf('rail'));
/** Not in the game yet. */
export const LevelCrossings = meta.story(shelf(() => ['dirt', 'flagstone'].flatMap((road) => ([0, 1] as const).map((side) => [crossingSprite(road, side)] as const))));
