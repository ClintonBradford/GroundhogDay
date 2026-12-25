import addonDocs from '@storybook/addon-docs';
import { definePreview } from '@storybook/tanstack-react';
import { ownerColours } from '#/game/palette.ts';
import '#/styles.css';
import { LookContext } from '../stories/kit/look.ts';
import './preview.css';

export default definePreview({
  addons: [addonDocs()],
  tags: ['autodocs'],
  // In the toolbar, so that they stay as they are from one story to the next.
  globalTypes: {
    player: { toolbar: { title: 'Player', icon: 'user', dynamicTitle: true, items: ownerColours.map((_, i) => ({ value: `${i}`, title: `Player ${i + 1}` })) } },
    time: { toolbar: { title: 'Time', icon: 'sun', dynamicTitle: true, items: [{ value: 'day', title: 'Day' }, { value: 'night', title: 'Night' }] } },
    size: { toolbar: { title: 'Size', icon: 'zoom', dynamicTitle: true, items: ['1', '1.5', '2', '3', '4'].map((size) => ({ value: size, title: `${size}×` })) } },
  },
  initialGlobals: { player: '0', time: 'day', size: '2' },
  decorators: [
    (Story, { globals }) => (
      <LookContext value={{ player: Number(globals.player), night: globals.time === 'night', size: Number(globals.size) }}>
        <Story />
      </LookContext>
    ),
  ],
});
