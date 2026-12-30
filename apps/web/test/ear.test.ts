import { cycleLength } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { Ear } from '../src/game/ear.ts';
import { LocalGame } from '../src/game/local-game.ts';
import type { GameSource } from '../src/game/source.ts';

/** A practice game on a clock of the test's own. */
function practice() {
  const game = new LocalGame(7);
  let now = 0;
  game.update(now);
  const hops = (n: number) => {
    for (let i = 0; i < n; i++) game.update((now += game.hopMs + 0.001));
  };
  return { game, hops };
}

describe('what there is to hear', () => {
  it("is each thing the player does, once, and whether it couldn't be done", () => {
    const { game, hops } = practice();
    const ear = new Ear(game);
    game.submit({ type: 'path', player: 0, x: 22, y: 22, path: 'dirt' });
    expect(ear.hear()).toEqual(['road']);
    expect(ear.hear()).toEqual([]);
    hops(1);
    expect(ear.hear()).toEqual([]);
    // Far out in the snow.
    game.submit({ type: 'build', player: 0, building: 'home', x: 1, y: 1, rot: 0 });
    expect(ear.hear()).toEqual(['build']);
    hops(1);
    expect(ear.hear()).toEqual(['refused']);
    hops(1);
    expect(ear.hear()).toEqual([]);
  });

  it('is the morning, but not all those that somebody slept through', () => {
    const { game, hops } = practice();
    const ear = new Ear(game);
    const day = cycleLength(game.world);
    hops(day);
    expect(ear.hear()).toEqual(['dawn']);
    hops(3 * day);
    expect(ear.hear()).toEqual([]);
  });

  it('is what the others say and point at, not what was there before or is their own', () => {
    const { game } = practice();
    const messages = [{ n: 1, seat: 1 }];
    const pings = [{ seat: 1, x: 2, y: 3 }];
    const shared = { world: game.world, player: 0, pending: [], pings, messages } as unknown as GameSource;
    const ear = new Ear(shared);
    expect(ear.hear()).toEqual([]);
    messages.push({ n: 2, seat: 0 });
    pings.push({ seat: 0, x: 5, y: 5 });
    expect(ear.hear()).toEqual([]);
    messages.push({ n: 3, seat: 1 });
    pings[0] = { seat: 1, x: 4, y: 4 };
    expect(ear.hear()).toEqual(['ping', 'message']);
    expect(ear.hear()).toEqual([]);
  });

  it('is an altar filled and the world finished, once, though a page that rewinds sees it again', () => {
    const { game } = practice();
    const w = game.world;
    const ear = new Ear(game);
    w.events.push({ tick: w.tick, kind: 'altar_filled', altar: 3 }, { tick: w.tick, kind: 'world_complete' });
    expect(ear.hear().sort()).toEqual(['altar', 'win']);
    w.events = w.events.map((e) => ({ ...e }));
    expect(ear.hear()).toEqual([]);
  });
});
