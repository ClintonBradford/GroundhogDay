import { projectDay, type Command, type World } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { bestRecipe, GUIDE, guideSteps, stillFree } from '../src/game/guide.ts';
import { LocalGame } from '../src/game/local-game.ts';

/** Practice on the guide's map, with a clock that only the test moves. */
function practice() {
  const game = new LocalGame(GUIDE.seed);
  let now = 0;
  game.update(now);
  return {
    w: game.world,
    hops: (n: number) => {
      for (let i = 0; i < n; i++) game.update((now += game.hopMs));
    },
    send: (...cmds: Command[]) => {
      for (const cmd of cmds) game.submit(cmd);
      game.update((now += game.hopMs));
      expect(game.world.events.filter((e) => e.kind === 'rejected')).toEqual([]);
    },
  };
}
const state = (w: World) => guideSteps.slice(0, -1).map((s) => s.done(w));
const upTo = (n: number) => guideSteps.slice(0, -1).map((_, i) => i < n);
const road = (path: string): Command[] => GUIDE.road.map(([x, y]) => ({ type: 'path', player: 0, x, y, path }));
const build = (building: string, [x, y]: readonly [number, number], step: number): Command => ({ type: 'build', player: 0, building, x, y, rot: guideSteps[step]!.facing ?? 1 });

describe('the guide', () => {
  it.each(['dirt', 'flagstone'])('can be followed all the way, with a road of %s and the money practice gives', (path) => {
    const { w, send, hops } = practice();
    for (const step of guideSteps) expect(stillFree(w, step.where)).toEqual(step.where);
    expect(state(w)).toEqual(upTo(0));
    send(...road(path));
    expect(state(w)).toEqual(upTo(1));
    send(build('home', GUIDE.hole, 1));
    expect(state(w)).toEqual(upTo(2));
    hops(10);
    expect(state(w)).toEqual(upTo(3));

    const before = projectDay(w).income[0]!;
    const said = () => guideSteps[3]!.text(w)[0];
    expect(said()).toMatch(/Choose Workshops/);
    send(build('workshop_small', GUIDE.workshop, 3));
    const best = bestRecipe(w)!;
    expect(said()).toContain(`pick ${w.content.src.goods.find((g) => g.id === best)!.name}:`);
    expect(state(w)).toEqual(upTo(3));
    send({ type: 'setRecipe', player: 0, id: w.nextEntityId - 1, recipe: best });
    expect(state(w)).toEqual(upTo(4));
    // It is worth the trouble.
    expect(projectDay(w).income[0]! / before).toBeGreaterThan(1.5);

    send(build('maypole', GUIDE.maypoles[0]!, 4));
    expect(state(w)).toEqual(upTo(5));
    send(build('maypole', GUIDE.maypoles[1]!, 5));
    expect(state(w)).toEqual(upTo(6));
    for (const step of guideSteps) expect(stillFree(w, step.where)).toEqual([]);
    expect(guideSteps.at(-1)!.text(w)[0]).toMatch(/^The altar wants \d+ [A-Z]/);
  });

  it('takes no road that leads nowhere', () => {
    const { w, send } = practice();
    const [first, ...rest] = road('dirt');
    send(...rest);
    expect(state(w)).toEqual(upTo(0));
    send(first!);
    expect(state(w)).toEqual(upTo(1));
  });
});
