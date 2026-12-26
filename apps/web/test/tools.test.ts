import { checkContent, festivalContent, starterContent } from '@groundhog/content';
import { compile } from '@groundhog/sim';
import { describe, expect, it } from 'vitest';
import { drawersOf, openWith, placeIn, pressed, type Tool } from '../src/game/tools.ts';

const drawers = drawersOf(compile(checkContent(festivalContent)));
const drawer = (key: string) => drawers.find((d) => d.key === key)!;
const build = (building: string): Tool => ({ kind: 'build', building });

describe('the drawers of the bottom bar', () => {
  it('hold every path and everything that can be built, once each', () => {
    const tools = drawers.flatMap((d) => d.items.map((i) => i.tool));
    const buildings = festivalContent.buildings.filter((b) => !['burrow', 'altar'].includes(b.kind)).map((b) => build(b.id));
    const paths = festivalContent.paths.map((p): Tool => ({ kind: 'path', path: p.id }));
    const byName = (a: Tool, b: Tool) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);
    expect(tools.sort(byName)).toEqual([{ kind: 'inspect' } as const, { kind: 'demolish' } as const, ...paths, ...buildings].sort(byName));
  });

  it('keep like things together', () => {
    expect(drawers.map((d) => [d.key, d.label, d.items.length])).toEqual([
      ['1', 'Inspect', 1],
      ['2', 'Paths', 2],
      ['3', 'Rails', 1],
      ['4', 'Holes', 1],
      ['5', 'Depots', 3],
      ['6', 'Workshops', 2],
      ['7', 'Cranes', 3],
      ['8', 'Maypoles', 2],
      ['9', 'Demolish', 1],
    ]);
  });

  it('leave out what an older world does not have, and keep the other keys', () => {
    expect(drawersOf(compile(checkContent(starterContent))).map((d) => d.key)).toEqual(['1', '2', '4', '6', '8', '9']);
  });

  it('open with what was last used from them, and go on to the next item when their key is pressed again', () => {
    const depots = drawer('5');
    expect(openWith(depots, [{ kind: 'inspect' }])).toEqual(build('depot'));
    const used = [build('home'), build('depot_fast'), build('depot')];
    expect(openWith(depots, used)).toEqual(build('depot_fast'));
    expect(pressed(depots, build('home'), used)).toEqual(build('depot_fast'));
    expect(pressed(depots, build('depot_fast'), used)).toEqual(build('depot'));
    expect(pressed(drawer('8'), build('maypole'), [])).toEqual(build('maypole_big'));
    expect(pressed(drawer('9'), { kind: 'demolish' }, [])).toEqual({ kind: 'demolish' });
    expect(placeIn(depots, build('home'))).toBe(-1);
  });
});
