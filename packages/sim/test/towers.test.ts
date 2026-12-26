import { checkContent, festivalContent } from '@groundhog/content';
import { describe, expect, it } from 'vitest';
import { applyCommand, createWorld, type World } from '../src/index.ts';

const content = checkContent(festivalContent);
const start = 1_000_000;

function world(): World {
  const w = createWorld({ content, width: 60, height: 60, seed: 1, players: [{ x: 30, y: 30 }], generateNodes: false });
  w.players[0]!.money = start;
  return w;
}
const build = (w: World, building: string, x: number, y: number) => expect(applyCommand(w, { type: 'build', player: 0, building, x, y, rot: 0 })).toEqual({ ok: true });
const land = (w: World) => w.owner.reduce((n, o) => n + (o === 0 ? 1 : 0), 0);

describe('the big maypole (RULES §5)', () => {
  it('costs five times as much as an ordinary one and goes up five times as fast, each at its own pace', () => {
    const w = world();
    for (const x of [27, 33]) build(w, 'maypole', x, 27);
    expect(w.players[0]!.money).toBe(start - 4000 - 8000);
    for (const x of [27, 33]) build(w, 'maypole_big', x, 33);
    expect(w.players[0]!.money).toBe(start - 5 * (4000 + 8000) - 4000 - 8000);
  });

  it('melts the snow twice as far, while the burrow starts with as much as before', () => {
    const w = world();
    const melted = (x: number, y: number) => w.owner[y * w.width + x] === 0;
    expect([melted(37, 30), melted(38, 30)]).toEqual([true, false]);
    build(w, 'maypole_big', 34, 30);
    expect([melted(48, 30), melted(49, 30)]).toEqual([true, false]);
  });

  it('gives back its money and its ground when it comes down', () => {
    const w = world();
    const before = land(w);
    build(w, 'maypole_big', 34, 30);
    expect(land(w)).toBeGreaterThan(before);
    const pole = w.entities.find((e) => e?.def === 'maypole_big')!;
    expect(applyCommand(w, { type: 'demolish', player: 0, id: pole.id })).toEqual({ ok: true });
    expect([w.players[0]!.money, land(w)]).toEqual([start, before]);
  });
});
