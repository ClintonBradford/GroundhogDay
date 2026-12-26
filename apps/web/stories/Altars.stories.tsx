import preview from '../.storybook/preview.tsx';
import { Altar } from './kit/components.tsx';
import { shelf } from './kit/Drawing.tsx';
import { altar } from './kit/pieces.ts';

const meta = preview.meta({
  title: 'Sprites/Altars',
  component: Altar,
  args: { def: 'frost_altar', melted: true, given: 4 },
  argTypes: { def: { control: 'inline-radio', options: ['frost_altar', 'twin_altar', 'jewel_altar', 'thaw_altar', 'aurora_altar', 'winter_altar', 'spring_altar'] }, given: { control: { type: 'range', min: 0, max: 9 } } },
});

export const AnyOfThem = meta.story();
export const FromFrozenToFinished = meta.story(
  shelf(() => [
    [altar('frost_altar', false, 0), 'frozen'],
    [altar('frost_altar', true, 0), 'melted'],
    [altar('frost_altar', true, 4), 'some given'],
    [altar('frost_altar', true, 9), 'finished'],
    [altar('twin_altar', true, 2), 'twin altar'],
  ]),
);
