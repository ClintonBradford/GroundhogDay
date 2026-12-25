import { snoozeSprite } from '#/game/art/buildings.ts';
import { hogSprite, looks, puzzledSprite, shadowSprite, type HogPose } from '#/game/art/hogs.ts';
import preview from '../.storybook/preview.tsx';
import { Groundhog } from './kit/components.tsx';
import { put, shelf } from './kit/Drawing.tsx';
import { content, laden } from './kit/pieces.ts';

const meta = preview.meta({
  title: 'Sprites/Groundhogs',
  component: Groundhog,
  args: { home: 0, back: false, air: 0, job: 'walker', mood: undefined, good: undefined },
  argTypes: {
    home: { control: { type: 'range', min: 0, max: looks.length - 1 } },
    air: { control: 'inline-radio', options: [0, 1, 2] },
    job: { control: 'inline-radio', options: ['walker', 'hauler', 'driver', 'jumper'] },
    mood: { control: { type: 'inline-radio', labels: { undefined: 'as usual' } }, options: [undefined, 'stuck', 'glad'] },
    good: { control: { type: 'select', labels: { undefined: 'nothing' } }, options: [undefined, ...content.goods.map((g) => g.id)] },
  },
});

export const AnyOfThem = meta.story();

/** All twelve, coming and going. */
export const Looks = meta.story(shelf(({ player }) => looks.flatMap((_, home) => [false, true].map((back) => [hogSprite({ home, player, back, carrying: false, air: 0 })] as const))));

const pose = (player: number, more: Partial<HogPose>): HogPose => ({ home: 0, player, back: false, carrying: false, air: 0, ...more });

export const AtWorkAndAtRest = meta.story(
  shelf(({ player }) => [
    [hogSprite(pose(player, { home: 5 })), 'standing'],
    [hogSprite(pose(player, { home: 5, air: 1 })), 'taking off'],
    [hogSprite(pose(player, { home: 5, air: 2 })), 'in the air'],
    [laden(pose(player, { home: 7, carrying: true }), 'dew'), 'carrying'],
    [laden(pose(player, { home: 4, carrying: true, back: true }), 'sleigh'), 'carrying off'],
    [[put(hogSprite(pose(player, { home: 5, mood: 'stuck' }))), put(puzzledSprite(), 17, -38)], 'nowhere to go'],
    [hogSprite(pose(player, { home: 9, mood: 'glad' })), 'glad'],
    [hogSprite(pose(player, { home: 9, mood: 'glad', back: true })), 'glad'],
    [snoozeSprite(), 'over its hole at night'],
    [shadowSprite(), 'its shadow'],
  ]),
);

/** Drawn, but waiting for rules: haulers carry two goods at once, and the other two drive carts. */
export const Trades = meta.story(
  shelf(({ player }) => [
    [hogSprite(pose(player, { home: 2, job: 'hauler' })), 'hauler'],
    [laden(pose(player, { home: 2, job: 'hauler', carrying: true }), 'snow_globe', 'lantern'), 'with two goods'],
    [hogSprite(pose(player, { home: 7, job: 'driver' })), 'engine driver'],
    [hogSprite(pose(player, { home: 3, job: 'jumper' })), 'springer'],
  ]),
);
