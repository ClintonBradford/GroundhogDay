/** Turning drawings into pixels. */
import { INK } from '../palette.ts';
import { Brush, css, type Pencil } from './brush.ts';

/** A drawing and the room it needs. */
export interface Sprite {
  /** Names the picture: the same name always means the same drawing. */
  name: string;
  /** The name of a similar drawing, to show until there has been time to paint this one. */
  like?: string;
  /** Left, top, right and bottom edges in px at zoom 1, from the point it stands on. */
  box: readonly [left: number, top: number, right: number, bottom: number];
  draw: (b: Brush) => void;
  /** Drawn first and left out of the bold contour. */
  under?: (b: Brush) => void;
  /** Draw it in this coloured pencil instead of in paint. */
  pencil?: Pencil | undefined;
  /** Leave the bold contour off: for light, which has no edge. */
  soft?: boolean;
}

/** Extra ink all round a drawing, in px at zoom 1, so that its silhouette is its boldest line; pencils press more lightly. */
const CONTOUR = 0.8;
const PENCIL_CONTOUR = 0.5;

/** Draw a sprite on a canvas of its own, at `scale` px to one px at zoom 1. */
export function bake({ box, draw, under, pencil, soft }: Sprite, scale: number): HTMLCanvasElement {
  const [left, top, right, bottom] = box;
  const width = Math.ceil((right - left) * scale);
  const height = Math.ceil((bottom - top) * scale);
  const sheet = () => {
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c.getContext('2d')!;
  };
  const paint = (ctx: CanvasRenderingContext2D, how: (b: Brush) => void) => {
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    how(new Brush(ctx, scale, pencil));
    ctx.restore();
  };

  const art = sheet();
  paint(art, draw);
  if (soft) return art.canvas;
  const contour = sheet();
  const steps = 16;
  const reach = (pencil ? PENCIL_CONTOUR : CONTOUR) * scale;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    contour.drawImage(art.canvas, Math.cos(a) * reach, Math.sin(a) * reach);
  }
  contour.globalCompositeOperation = 'source-in';
  contour.fillStyle = css(pencil ? pencil.line : INK);
  contour.fillRect(0, 0, width, height);

  const out = sheet();
  if (under) paint(out, under);
  out.drawImage(contour.canvas, 0, 0);
  out.drawImage(art.canvas, 0, 0);
  return out.canvas;
}
