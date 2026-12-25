import preview from '../.storybook/preview.tsx';
import { ModelRailway } from './kit/ModelRailway.tsx';

const meta = preview.meta({
  title: 'Scenes/Model railway',
  component: ModelRailway,
  // It runs for as long as it is shown, so not among others on a page.
  tags: ['!autodocs'],
  parameters: { controls: { disable: true } },
});

export const ToPaintOn = meta.story();
