import { beforeEach, describe, expect, it } from 'vitest';
import { Touch } from '../src/game/touch.ts';

describe('fingers on the map', () => {
  let did: string[];
  let toolDrags: boolean;
  let touch: Touch;
  beforeEach(() => {
    did = [];
    toolDrags = false;
    touch = new Touch({
      drags: () => toolDrags,
      press: (x, y) => did.push(`press ${x},${y}`),
      drag: (x, y) => did.push(`drag ${x},${y}`),
      release: () => did.push('release'),
      pan: (dx, dy) => did.push(`pan ${dx},${dy}`),
      zoom: (by, x, y) => did.push(`zoom ${by} at ${x},${y}`),
    });
  });

  it('press where they tap, once they are lifted, even if they shake a little', () => {
    touch.down(1, 100, 100);
    touch.move(1, 104, 103);
    expect(did).toEqual([]);
    touch.up(1);
    expect(did).toEqual(['press 100,100', 'release']);
  });

  it('move the map, or draw with a tool that is made for it', () => {
    touch.down(1, 100, 100);
    touch.move(1, 120, 100);
    touch.move(1, 125, 90);
    touch.up(1);
    expect(did).toEqual(['pan 20,0', 'pan 5,-10']);

    did = [];
    toolDrags = true;
    touch.down(2, 100, 100);
    touch.move(2, 120, 100);
    touch.up(2);
    expect(did).toEqual(['press 100,100', 'drag 120,100', 'release']);
  });

  it('zoom and move the map when there are two, without building anything', () => {
    toolDrags = true;
    touch.down(1, 100, 100);
    touch.down(2, 200, 100);
    touch.move(2, 300, 100);
    expect(did).toEqual(['pan 50,0', 'zoom 2 at 200,100']);
    did = [];
    // The one that is left does nothing until it is lifted too.
    touch.up(2);
    touch.move(1, 0, 0);
    touch.up(1);
    expect(did).toEqual([]);
    touch.down(3, 5, 5);
    touch.up(3);
    expect(did).toEqual(['press 5,5', 'release']);
  });

  it('stop drawing when a second one comes, or the system takes over', () => {
    toolDrags = true;
    touch.down(1, 100, 100);
    touch.move(1, 120, 100);
    touch.down(2, 300, 300);
    touch.move(1, 130, 100);
    expect(did.slice(0, 3)).toEqual(['press 100,100', 'drag 120,100', 'release']);
    expect(did.slice(3).every((d) => /^(pan|zoom)/.test(d))).toBe(true);
    touch.up(1);
    touch.up(2);

    did = [];
    touch.down(1, 100, 100);
    touch.cancel(1);
    expect(did).toEqual([]);
  });
});
