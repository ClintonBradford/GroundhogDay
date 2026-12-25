import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Sprite as Art } from '../src/game/art/bake.ts';
import { Pictures } from '../src/game/sprites.ts';

const painted = vi.hoisted((): string[] => []);
// Painting needs a browser; which pictures get painted when doesn't.
vi.mock('../src/game/art/bake.ts', () => ({
  bake: ({ name }: Art) => {
    painted.push(name);
    return { width: 8, height: 8 };
  },
}));

const art = (name: string, like?: string): Art => ({ name, like, box: [0, 0, 4, 4], draw: () => {} });
const poses = ['hopping', 'landing', 'carrying'].map((name) => art(name, 'standing'));

describe('when pictures are painted', () => {
  let pictures: Pictures;
  let now: number;
  /** Shows these in one frame, and says which of them were painted for it. */
  const frame = (wanted: Art[], density = 1) => {
    painted.length = 0;
    pictures.startFrame((now += 16));
    for (const a of wanted) expect(pictures.get(a, density)).not.toBeNull();
    return painted.join();
  };
  beforeEach(() => {
    pictures = new Pictures();
    now = 0;
  });

  it('all of them for the first frame', () => {
    expect(frame([art('standing'), ...poses])).toBe('standing,hopping,landing,carrying');
  });

  it('one in three frames while a similar one can stand in', () => {
    frame([art('standing')]);
    expect(Array.from({ length: 10 }, () => frame(poses))).toEqual(['', '', 'hopping', '', '', 'landing', '', '', 'carrying', '']);
  });

  it('one a frame while they are there but too coarse', () => {
    frame(poses);
    expect(Array.from({ length: 4 }, () => frame(poses, 4))).toEqual(['hopping', 'landing', 'carrying', '']);
  });

  it('at once where something would be missing', () => {
    frame([art('standing')]);
    expect(frame([...poses, art('burrow'), art('maypole')])).toBe('burrow,maypole');
  });

  it('with the finest one there is standing in meanwhile', () => {
    frame([art('standing')]);
    frame([art('standing')], 4);
    pictures.startFrame((now += 16));
    expect(pictures.get(poses[0]!, 4)).toBe(pictures.get(art('standing'), 4));
  });
});
