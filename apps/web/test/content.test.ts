import { hashString } from '@groundhog/sim';
import { expect, it } from 'vitest';
import { CONTENT } from '../convex/game';

/**
 * Hashes of each set of content that worlds run on, leaving out what is only for show. If this fails, worlds
 * already running on a set would change under their players. So add the new content as another set in
 * convex/game.ts, start new worlds on it, and add a line here. To change running worlds on purpose, edit the
 * line and raise SIM_RULES (packages/sim/src/version.ts), so that pages open at the time know to reload.
 */
const RELEASED: Record<string, number> = {
  starter: 3268698683931434,
  railway: 6028828254879720,
  festival: 7263832926568985,
  tree: 5033900294500991,
  goals: 5021229113655894,
};

const forShow = new Set(['name', 'description']);

it('content that worlds run on stays as it was released', () => {
  const hashes = Object.entries(CONTENT).map(([id, content]) => [id, hashString(JSON.stringify(content, (key, value) => (forShow.has(key) ? undefined : value)))]);
  expect(Object.fromEntries(hashes)).toEqual(RELEASED);
});
