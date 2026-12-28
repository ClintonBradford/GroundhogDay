import { describe, expect, it } from 'vitest';
import { clampTo } from '../src/game/labels.ts';

const screen = { width: 1200, height: 800 };

describe('where a ping shows', () => {
  it('is its own place while that is in view', () => {
    expect(clampTo(screen, 300, 200)).toEqual({ x: 300, y: 200, turn: null });
  });

  it('is the edge on the way there when it is not, clear of the bars', () => {
    expect(clampTo(screen, 5000, 400)).toEqual({ x: 810, y: 400, turn: 0 });
    expect(clampTo(screen, 600, -3000)).toEqual({ x: 600, y: 120, turn: -90 });
    const { x, y, turn } = clampTo(screen, -4000, 5000);
    expect(x).toBeCloseTo(390);
    expect((600 - x) / (y - 400)).toBeCloseTo(1);
    expect(turn).toBeCloseTo(135);
  });

  it('stays on a screen too small for the margins', () => {
    const { x, y } = clampTo({ width: 160, height: 200 }, 900, 900);
    expect([x, y]).toEqual([80, 100]);
  });
});
