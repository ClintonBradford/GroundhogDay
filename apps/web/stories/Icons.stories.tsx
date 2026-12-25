import { bookSprite, chestnutSprite, faceSprite, hammerSprite, magnifierSprite } from '#/game/art/icons.ts';
import preview from '../.storybook/preview.tsx';
import { shelf } from './kit/Drawing.tsx';

const meta = preview.meta({ title: 'Sprites/Icons' });

/** The interface draws tools and goods with the sprites of the map. These are the few it needs besides. */
export const Icons = meta.story(
  shelf(() => [
    [magnifierSprite, 'inspect'],
    [hammerSprite, 'demolish'],
    [chestnutSprite, 'money'],
    [bookSprite, 'Burrowpedia'],
    [faceSprite, 'the title'],
  ]),
);
