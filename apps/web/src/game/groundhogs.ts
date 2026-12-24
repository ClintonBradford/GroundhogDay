import { Container, Graphics, Rectangle, Sprite, type Renderer, type Texture } from 'pixi.js';
import { NONE, torusDelta, wrapX, wrapY, type World } from '@groundhog/sim';
import { centre } from './iso.ts';
import { colours, goodColour, INK } from './palette.ts';
import type { GameSource } from './source.ts';
import type { View } from './tiled-layer.ts';

/** A hop in progress: from one tile to the next, over `dur` ms. */
interface Hop {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  start: number;
  dur: number;
}

/** What a picture covers, relative to the middle of the groundhog's tile. The shadow's is the same size. */
const FRAME = new Rectangle(-12, -46, 24, 54);

/**
 * The groundhogs, as sprites. They move on every frame, and drawing each one's dozen shapes afresh took most of
 * a frame's time in a busy world. Instead a picture is made once for each good they can carry.
 */
export class Groundhogs {
  readonly view = new Container();
  private hops = new Map<number, Hop>();
  /** A shadow and a groundhog, in turn, for each one on screen. Spare ones are hidden. */
  private sprites: Sprite[] = [];
  /** By the good carried, or NONE. */
  private pictures = new Map<number, Texture>();
  private shadow: Texture | null = null;

  constructor(
    private renderer: Renderer,
    /** The closest the camera zooms in, at which pictures must still be sharp. */
    private maxZoom: number,
  ) {
    // The browser can take the graphics context away and give back a new one, say after sleep. Pixi then restores
    // what it can, but not pictures it had drawn itself.
    renderer.runners.contextChange.add({ contextChange: () => this.forget() });
  }

  draw(game: GameSource, now: number, view: View) {
    const w = game.world;
    const placed = this.place(game, now);
    let used = 0;
    for (const copy of view.copies)
      for (const p of placed) {
        const x = copy.x + p.x;
        const y = copy.y + p.y;
        if (x + FRAME.right < view.left || x + FRAME.left > view.right || y + FRAME.bottom < view.top || y - p.lift + FRAME.top > view.bottom) continue;
        this.show(used++, this.shadowPicture(), x, y);
        this.show(used++, this.picture(w, p.carry), x, y - p.lift);
      }
    for (let i = used; i < this.sprites.length; i++) this.sprites[i]!.visible = false;
  }

  /** Where every groundhog is at this moment, those further back first. */
  private place(game: GameSource, now: number) {
    const w = game.world;
    const hopMs = game.hopMs / Math.max(game.speed, 0.0001);
    const seen = new Set<number>();
    const placed = [...w.walkers]
      .sort((a, b) => a.x + a.y - (b.x + b.y))
      .map((k) => {
        seen.add(k.id);
        let a = this.hops.get(k.id);
        if (!a) {
          a = { fx: k.x, fy: k.y, tx: k.x, ty: k.y, start: now, dur: 1 };
          this.hops.set(k.id, a);
        } else if (wrapX(w, a.tx) !== k.x || wrapY(w, a.ty) !== k.y) {
          // Animate the short way round, so a hop across an edge stays one tile long.
          a.fx = wrapX(w, a.tx);
          a.fy = wrapY(w, a.ty);
          a.tx = a.fx + torusDelta(w.width, a.fx, k.x);
          a.ty = a.fy + torusDelta(w.height, a.fy, k.y);
          a.start = game.lastHopAt;
          a.dur = (k.cd + 1) * hopMs;
        }
        const t = game.speed === 0 ? 1 : Math.min(1, (now - a.start) / a.dur);
        return { ...centre(a.fx + (a.tx - a.fx) * t, a.fy + (a.ty - a.fy) * t), lift: Math.sin(Math.PI * t) * 10, carry: k.carry };
      });
    for (const id of this.hops.keys()) if (!seen.has(id)) this.hops.delete(id);
    return placed;
  }

  private show(i: number, texture: Texture, x: number, y: number) {
    let s = this.sprites[i];
    if (!s) {
      s = this.view.addChild(new Sprite({ texture, anchor: { x: -FRAME.x / FRAME.width, y: -FRAME.y / FRAME.height } }));
      this.sprites.push(s);
    }
    s.texture = texture;
    s.visible = true;
    s.position.set(x, y);
  }

  private picture(w: World, carry: number) {
    let t = this.pictures.get(carry);
    if (!t) this.pictures.set(carry, (t = this.make(drawGroundhog(carry === NONE ? null : goodColour(w.content.goodIds[carry]!)))));
    return t;
  }

  private shadowPicture() {
    return (this.shadow ??= this.make(new Graphics().ellipse(0, 2, 10, 4).fill({ color: 0x000000, alpha: 0.2 })));
  }

  /** Drop every picture, to be made again when next needed. */
  private forget() {
    for (const s of this.sprites) s.destroy();
    this.sprites = [];
    for (const t of this.pictures.values()) t.destroy(true);
    this.pictures.clear();
    this.shadow?.destroy(true);
    this.shadow = null;
  }

  private make(target: Graphics) {
    // A power of two, so that one of the smaller copies (mipmaps) made for zooming out fits normal zoom exactly.
    const scale = 2 ** Math.ceil(Math.log2(this.maxZoom));
    const texture = this.renderer.generateTexture({
      target,
      frame: FRAME,
      resolution: scale * this.renderer.resolution,
      antialias: true,
      textureSourceOptions: { autoGenerateMipmaps: true },
    });
    target.destroy();
    return texture;
  }
}

/** A groundhog standing on the middle of its tile at (0, 0), with what it carries on its head. */
function drawGroundhog(carrying: number | null) {
  const g = new Graphics();
  const y = -10;
  const ink = { width: 1.5, color: INK };
  g.circle(-5, y - 18, 2.5).fill(colours.hog).stroke(ink);
  g.circle(5, y - 18, 2.5).fill(colours.hog).stroke(ink);
  g.ellipse(0, y, 9, 11).fill(colours.hog).stroke(ink);
  g.ellipse(0, y + 3, 5, 6).fill(colours.hogBelly);
  g.circle(0, y - 12, 7).fill(colours.hog).stroke(ink);
  g.circle(-2.5, y - 13, 1.2).fill(0x000000);
  g.circle(2.5, y - 13, 1.2).fill(0x000000);
  g.ellipse(0, y - 9, 2.5, 1.8).fill(0xffffff);
  if (carrying !== null) g.circle(0, y - 27, 6).fill(carrying).stroke(ink);
  return g;
}
