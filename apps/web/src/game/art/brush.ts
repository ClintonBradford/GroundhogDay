/**
 * How everything is drawn: simple shapes in watercolour with a bold ink outline. Things on frozen ground are the
 * same drawings in a single coloured pencil, so they keep their outline but stay quiet.
 */
import { INK, PAPER } from '../palette.ts';
import { bounds, ellipse, hash, move, noise, type Outline, type Pt } from './shapes.ts';

/** One coloured pencil: the outline, and the tones that light and dark paint turn into. */
export interface Pencil {
  line: number;
  light: number;
  dark: number;
}

export interface ShapeOptions {
  /** Width of the ink outline; 0 for none. */
  ink?: number;
  inkColour?: number;
  /** One plain wash, with no light or shade. */
  flat?: boolean;
  /** A white glint, for wet and polished things. */
  gloss?: boolean;
  /** Paints more onto the shape before its ink goes on; nothing runs over the edge. */
  inside?: () => void;
}

const TAU = Math.PI * 2;

const rgb = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255] as const;
export const css = (c: number, alpha = 1) => `rgba(${rgb(c).join()},${alpha})`;
export function mix(a: number, b: number, t: number) {
  const [p, q] = [rgb(a), rgb(b)];
  const [r, g, u] = ([0, 1, 2] as const).map((i) => Math.round(p[i] + (q[i] - p[i]) * t)) as [number, number, number];
  return (r << 16) | (g << 8) | u;
}
/** Lighter for t > 0, leaning warm; darker for t < 0, leaning violet, as paint does. */
export const shade = (c: number, t: number) => (t < 0 ? mix(c, mix(mix(c, 0x3a2a6a, 0.55), 0, 0.38), -t) : mix(c, 0xfff8dc, t));

/** Speckled paper showing through the paint: a white tile that repeats, made once. */
let grainTile: HTMLCanvasElement | null = null;
function grain() {
  if (grainTile) return grainTile;
  const size = 160;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const rough = 0.6 * noise(x * 0.35, y * 0.35, 3, 56) + 0.4 * noise(x * 0.8, y * 0.8, 5, 128);
    img.data.set([255, 255, 255, 255 * Math.min(1, Math.max(0, (rough - 0.42) * 3.2))], i * 4);
  }
  ctx.putImageData(img, 0, 0);
  return (grainTile = c);
}

/** The outline with a slight tremble, so no line looks ruled. */
function byHand(o: Outline, amount: number, seed: number): Outline {
  const off = (x: number, y: number, axis: number) => (noise(x * 0.09 + seed * 3.1, y * 0.09 + axis * 7.7, 11) - 0.5) * 2 * amount;
  return { pts: o.pts.map(([x, y]): Pt => [x + off(x, y, 0), y + off(x, y, 1)]), closed: o.closed };
}

export function toPath(o: Outline): Path2D {
  const p = new Path2D();
  o.pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  if (o.closed) p.closePath();
  return p;
}

/** Points every `step` px along an outline, so its ink swells with distance and not with how it was built. */
function evenly(o: Outline, step = 1.2): Pt[] {
  const src = o.closed ? [...o.pts, o.pts[0]!] : o.pts;
  const out: Pt[] = [src[0]!];
  let left = step;
  for (let i = 1; i < src.length; i++) {
    const [x0, y0] = src[i - 1]!;
    const [x1, y1] = src[i]!;
    const len = Math.hypot(x1 - x0, y1 - y0);
    let gone = 0;
    while (len - gone >= left) {
      gone += left;
      out.push([x0 + ((x1 - x0) * gone) / len, y0 + ((y1 - y0) * gone) / len]);
      left = step;
    }
    left -= len - gone;
  }
  if (!o.closed) out.push(src[src.length - 1]!);
  return out;
}

/** A brush-pen line of about width `w`: it swells and thins a little, and open ends taper by `taper`. */
function inkPath(o: Outline, w: number, seed: number, taper = 0.35): Path2D {
  const pts = evenly(o);
  const n = pts.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)]!;
    const b = pts[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len;
    const ny = (b[0] - a[0]) / len;
    const end = o.closed ? 1 : Math.min(1, Math.min(i, n - 1 - i) / Math.max(2, n * 0.22));
    const h = (w / 2) * (1 + 0.36 * (noise(i * 0.075 + seed * 7.3, seed, 5) - 0.5)) * (1 - taper * (1 - end) ** 1.5);
    const [x, y] = pts[i]!;
    left.push([x + nx * h, y + ny * h]);
    right.push([x - nx * h, y - ny * h]);
  }
  if (!o.closed) return toPath({ pts: [...left, ...right.reverse()], closed: true });
  const p = toPath({ pts: left, closed: true });
  p.addPath(toPath({ pts: right.reverse(), closed: true }));
  return p;
}

export class Brush {
  /** Counts the strokes, so each one trembles in its own way but always the same way. */
  private strokes: number;

  constructor(
    readonly ctx: CanvasRenderingContext2D,
    private readonly scale: number,
    readonly pencil: Pencil | null = null,
    seed = 1,
  ) {
    this.strokes = seed * 17;
    ctx.lineCap = ctx.lineJoin = 'round';
  }

  /** What a paint colour looks like here: itself, or the pencil's tone for it. */
  private tone(colour: number) {
    if (!this.pencil) return colour;
    const [r, g, b] = rgb(colour);
    // Stretched, so that bark and leaf, or gem and rock, stay apart in one colour.
    const light = Math.min(1, Math.max(0, ((0.3 * r + 0.59 * g + 0.11 * b) / 255 - 0.45) * 2.4));
    return mix(this.pencil.dark, this.pencil.light, light);
  }

  /** A painted shape with an ink outline. */
  shape(o: Outline, colour: number, { ink = 1.5, inkColour = INK, flat = false, gloss = false, inside }: ShapeOptions = {}) {
    const { ctx, pencil } = this;
    const seed = this.strokes++;
    const edge = byHand(o, 0.3, seed);
    const path = toPath(edge);
    if (pencil) this.shadeIn(path, bounds(edge), this.tone(colour), flat || !ink);
    else this.wash(path, bounds(edge), colour, flat, gloss, seed);
    if (inside) {
      ctx.save();
      ctx.clip(path);
      inside();
      ctx.restore();
    }
    if (!ink) return;
    ctx.fillStyle = css(pencil ? pencil.line : inkColour);
    ctx.fill(inkPath(edge, pencil ? ink * 0.92 : ink, seed));
  }

  /** Watercolour: a wash that stops just short of the ink at the upper left, and a second one in the shade. */
  private wash(path: Path2D, [x0, y0, x1, y1]: readonly [number, number, number, number], colour: number, flat: boolean, gloss: boolean, seed: number) {
    const { ctx, scale } = this;
    const w = x1 - x0;
    const h = y1 - y0;
    const size = Math.min(w, h);
    ctx.save();
    ctx.clip(path);
    ctx.fillStyle = css(PAPER);
    ctx.fillRect(x0, y0, w, h);
    if (flat) {
      ctx.fillStyle = css(colour);
      ctx.fillRect(x0, y0, w, h);
      ctx.restore();
      return;
    }
    const gap = Math.min(1.5, 0.45 + size * 0.03);
    ctx.translate(gap, gap);
    ctx.clip(path);
    ctx.translate(-gap, -gap);
    ctx.fillStyle = css(shade(colour, -0.34));
    ctx.fillRect(x0, y0, w, h);
    const dx = Math.min(4, w * 0.09);
    const dy = Math.min(5.5, h * 0.15);
    ctx.translate(-dx, -dy);
    ctx.fillStyle = css(colour);
    ctx.fill(path);
    ctx.strokeStyle = css(shade(colour, -0.5), 0.35);
    ctx.lineWidth = Math.min(1, size * 0.05);
    ctx.stroke(path);
    ctx.translate(dx, dy);
    // Pigment gathers towards the edges and pools here and there.
    for (const [width, alpha] of [[0.3, 0.07], [0.18, 0.08], [0.09, 0.1]] as const) {
      ctx.strokeStyle = css(shade(colour, -0.6), alpha);
      ctx.lineWidth = Math.min(14, size) * width * 2;
      ctx.stroke(path);
    }
    if (size > 12)
      for (let i = 0; i < 3; i++) {
        const r = Math.max(w, h) * (0.2 + 0.2 * hash(seed, i, 3));
        const x = x0 + w * hash(seed, i, 1);
        const y = y0 + h * hash(seed, i, 2);
        const pool = ctx.createRadialGradient(x, y, 0, x, y, r);
        const tint = shade(colour, i % 2 ? -0.22 : 0.42);
        pool.addColorStop(0, css(tint, 0.34));
        pool.addColorStop(0.75, css(tint, 0.2));
        pool.addColorStop(1, css(tint, 0));
        ctx.fillStyle = pool;
        ctx.fillRect(x0, y0, w, h);
      }
    const paper = ctx.createPattern(grain(), 'repeat')!;
    paper.setTransform(new DOMMatrix().scale(1 / scale));
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = paper;
    ctx.fillRect(x0, y0, w, h);
    ctx.globalAlpha = 1;
    if (gloss) {
      ctx.fillStyle = css(0xffffff, 0.85);
      ctx.fill(toPath(move(ellipse(0, 0, Math.min(6, w * 0.16), Math.min(3.4, h * 0.09)), x0 + w * 0.32, y0 + h * 0.26, -0.6)));
    }
    ctx.restore();
  }

  /** Coloured pencil: a pale tint with the strokes showing. */
  private shadeIn(path: Path2D, [x0, y0, x1, y1]: readonly [number, number, number, number], tone: number, plain: boolean) {
    const { ctx } = this;
    ctx.fillStyle = css(tone);
    ctx.fill(path);
    if (plain || !this.pencil || Math.min(x1 - x0, y1 - y0) < 9) return;
    ctx.save();
    ctx.clip(path);
    ctx.strokeStyle = css(this.pencil.dark, 0.55);
    ctx.lineWidth = 1;
    const rise = y1 - y0;
    ctx.beginPath();
    for (let x = x0 - rise * 0.6; x < x1; x += 3.1) {
      ctx.moveTo(x, y1);
      ctx.lineTo(x + rise * 0.6, y0);
    }
    ctx.stroke();
    ctx.restore();
  }

  /** A stroke of ink, or of colour if given one. */
  line(o: Outline, { w = 1.3, colour, taper }: { w?: number; colour?: number; taper?: number } = {}) {
    const { ctx, pencil } = this;
    const seed = this.strokes++;
    ctx.fillStyle = css(pencil ? (colour === undefined ? pencil.line : this.tone(colour)) : (colour ?? INK));
    ctx.fill(inkPath(byHand(o, 0.25, seed), w, seed, taper));
  }

  /** Sticks and stems: strokes of colour that share one ink outline where they meet. */
  tubes(strokes: ReadonlyArray<readonly [Outline, number]>, colour: number, ink = 1.5) {
    const { ctx, pencil } = this;
    const paths = strokes.map(([o, w]) => [toPath(byHand(o, 0.2, this.strokes++)), w] as const);
    const pass = (c: number, grow: number) => {
      ctx.strokeStyle = css(c);
      for (const [p, w] of paths) {
        ctx.lineWidth = w + grow;
        ctx.stroke(p);
      }
    };
    pass(pencil ? pencil.line : INK, ink * 2);
    pass(this.tone(shade(colour, -0.2)), 0);
    ctx.save();
    ctx.translate(-0.4, -0.5);
    pass(this.tone(colour), -0.9);
    ctx.restore();
  }

  /** A plain spot of colour with no outline. */
  dab(x: number, y: number, rx: number, colour: number, ry = rx) {
    const { ctx } = this;
    ctx.fillStyle = css(this.tone(colour));
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }

  /** Another brush for the same picture, that draws everything in one coloured pencil. */
  sketch(pencil: Pencil) {
    return new Brush(this.ctx, this.scale, pencil);
  }

  /** Draw something shifted, turned and scaled. */
  at(x: number, y: number, turn: number, scale: number, draw: () => void) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.scale(scale, scale);
    draw();
    ctx.restore();
  }
}
