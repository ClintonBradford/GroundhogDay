import { defineMain } from '@storybook/tanstack-react/node';

export default defineMain({
  framework: '@storybook/tanstack-react',
  stories: ['../stories/**/*.stories.tsx'],
  addons: ['@storybook/addon-docs'],
  storySorts: [{ order: ['Sprites', ['Groundhogs', 'Carts', 'Roads and rails', 'Buildings', 'Altars', 'Resources', 'Goods', 'Planned buildings', 'Icons'], 'Scenes'] }],
  core: { disableTelemetry: true },
});
