import { puffSprite, type Rig } from '#/game/art/carts.ts';
import { looks } from '#/game/art/hogs.ts';
import { stationSprite } from '#/game/art/stations.ts';
import preview from '../.storybook/preview.tsx';
import { Cart } from './kit/components.tsx';
import { shelf } from './kit/Drawing.tsx';
import { cart, content, gems } from './kit/pieces.ts';

const meta = preview.meta({
  title: 'Sprites/Carts',
  component: Cart,
  args: { rig: 'tub', heading: 3, home: 0, good: undefined },
  argTypes: {
    rig: { control: 'inline-radio', options: ['tub', 'engine', 'springer'] },
    heading: { control: { type: 'range', min: 0, max: 7 } },
    home: { control: { type: 'range', min: 0, max: looks.length - 1 } },
    good: { control: { type: 'select', labels: { undefined: 'nothing' } }, options: [undefined, ...content.goods.map((g) => g.id)] },
  },
});

/** The shed facing each way, then the cart in all its headings, every other one loaded. */
const fleet = (rig: Rig, first: number) =>
  shelf(({ player, night }) => [
    ...[0, 1, 2, 3].map((rot) => [stationSprite(rig, player, rot, first, night)] as const),
    ...[2, 3, 4, 5, 6, 7, 0, 1].map((heading, i) => [cart(rig, first * 4 + i, player, heading, i % 2 ? gems[i] : undefined)] as const),
    ...(rig === 'engine' ? [[puffSprite()] as const] : []),
  ]);

export const AnyOfThem = meta.story();
export const Tubs = meta.story(fleet('tub', 0));
export const Engines = meta.story(fleet('engine', 1));
export const Springers = meta.story(fleet('springer', 2));
