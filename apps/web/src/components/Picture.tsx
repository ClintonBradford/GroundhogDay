import { useEffect, useRef } from 'react';
import { bake } from '#/game/art/bake.ts';
import { goodSprite } from '#/game/art/goods.ts';
import { chestnutSprite } from '#/game/art/icons.ts';
import type { Placed } from '#/game/scene.ts';

/** Finished pictures by size and what is in them; the same few are shown over and over. */
const finished = new Map<string, HTMLCanvasElement>();

/** Left, top, right and bottom edge of a part, in px at zoom 1. */
export function edges({ art, x, y, size = 1, flip }: Placed) {
  const [left, top, right, bottom] = art.box;
  return [x + (flip ? -right : left) * size, y + top * size, x + (flip ? -left : right) * size, y + bottom * size] as const;
}

/** Draws `parts`, fitted into a rectangle of `width` × `height` screen pixels. */
function draw(parts: readonly Placed[], width: number, height: number): HTMLCanvasElement {
  const key = `${width}×${height} ${nameOf(parts)}`;
  const known = finished.get(key);
  if (known) return known;
  const edge = (i: 0 | 1 | 2 | 3) => (i < 2 ? Math.min : Math.max)(...parts.map((p) => edges(p)[i]));
  const [left, top, right, bottom] = [edge(0), edge(1), edge(2), edge(3)];
  const scale = Math.min(width / (right - left), height / (bottom - top));
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate((width - (right - left) * scale) / 2, (height - (bottom - top) * scale) / 2);
  for (const p of parts) {
    const [l, t, r, b] = p.art.box;
    const k = scale * (p.size ?? 1);
    ctx.save();
    ctx.translate((p.x - left) * scale, (p.y - top) * scale);
    if (p.flip) ctx.scale(-1, 1);
    // Painted no smaller than in the game, so that the ink keeps its shape, then shrunk to fit.
    ctx.drawImage(bake(p.art, Math.max(1, k)), l * k, t * k, (r - l) * k, (b - t) * k);
    ctx.restore();
  }
  finished.set(key, c);
  return c;
}
/** Says all there is to know about a picture: the same name is always the same drawing. */
const nameOf = (parts: readonly Placed[]) => parts.map((p) => `${p.art.name}@${p.x},${p.y},${p.size ?? 1}${p.flip ? ' flipped' : ''}`).join();

interface PictureProps {
  parts: readonly Placed[];
  width: number;
  height?: number;
  faded?: boolean;
  /** Paint it only once it scrolls into view, for long lists. */
  lazy?: boolean;
}

/** The game's own drawings, as a picture in the page. Sizes are in CSS px. */
export function Picture({ parts, width, height = width, faded = false, lazy = false }: PictureProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const names = nameOf(parts);
  useEffect(() => {
    const c = canvas.current!;
    const paint = () => {
      const density = Math.max(1, window.devicePixelRatio);
      c.width = Math.round(width * density);
      c.height = Math.round(height * density);
      c.getContext('2d')!.drawImage(draw(parts, c.width, c.height), 0, 0);
    };
    if (!lazy) return paint();
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      paint();
    });
    seen.observe(c);
    return () => seen.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names, width, height, lazy]);
  return <canvas ref={canvas} className={`picture${faded ? ' faded' : ''}`} style={{ width, height }} aria-hidden="true" />;
}

const alone = (art: Placed['art']) => [{ art, x: 0, y: 0 }];

export const GoodIcon = ({ good, size = 26, ...rest }: { good: string; size?: number } & Pick<PictureProps, 'faded' | 'lazy'>) => <Picture parts={alone(goodSprite(good))} width={size} {...rest} />;

/** The money sign. */
export const Nut = ({ size, lazy }: { size: number } & Pick<PictureProps, 'lazy'>) => <Picture parts={alone(chestnutSprite)} width={size} lazy={lazy} />;
