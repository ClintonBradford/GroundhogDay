/**
 * A drawing of the whole map, kept as pictures like the tiles of a web map. The ground takes many layers of paint, too
 * many to lay over the whole screen for every frame, so a tile is painted once, and again only where something on it
 * has changed.
 */
import { Container, Matrix, RenderTexture, Sprite, type Renderer } from 'pixi.js';
import { copiesIn, type TiledLayer, type View } from './tiled-layer.ts';

/** Pixels painted per px at zoom 1. */
const DENSITIES = [0.5, 0.7, 1, 1.4, 2, 2.8, 4, 5.6];
/** Tiles to repaint in one frame after zooming; the others show their old picture, larger or smaller, until their turn. */
const AT_ONCE = 3;
/** Tiles nobody has looked at for this long are thrown away. */
const KEEP_MS = 20_000;
/** How far each tile runs on under the next, in px at zoom 1, so that no gap shows between them. */
const LAP = 2;

export class MapTiles {
  readonly view = new Container();
  private readonly paper = new Container();
  /** Size of a tile, in px at zoom 1. */
  private readonly w: number;
  private readonly h: number;
  private readonly tiles = new Map<number, { texture: RenderTexture; density: number; stale: boolean; seen: number }>();
  private readonly shown: Sprite[] = [];
  /** Where a tile is painted before it is copied to its own texture. Smooth edges take several times the memory while painting, so all tiles share it. */
  private readonly easel = new Sprite();

  constructor(private readonly map: { width: number; height: number }, private readonly layers: readonly TiledLayer[], private readonly background: number) {
    this.paper.addChild(...layers.map((l) => l.view));
    // Tiles fit a whole number of times into the map in both directions, so its copies are covered by the same ones.
    const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
    const side = gcd(map.width, map.height);
    const size = side / Math.max(1, Math.round(side / 13));
    [this.w, this.h] = [size * 32, size * 16];
  }

  /** The same number for a tile in every copy of the map. */
  private key(ix: number, iy: number) {
    const wrap = (at: number, side: number) => { const n = (side * 64) / this.w; return ((at % n) + n) % n; };
    return Math.round(wrap(ix + iy, this.map.width)) * 0x10000 + Math.round(wrap(iy - ix, this.map.height));
  }

  /** Every tile that touches an area, by where it is. */
  private *covering({ left, top, right, bottom }: Pick<View, 'left' | 'top' | 'right' | 'bottom'>) {
    for (let iy = Math.floor(top / this.h); iy * this.h < bottom; iy++)
      for (let ix = Math.floor(left / this.w); ix * this.w < right; ix++) yield { x: ix * this.w, y: iy * this.h, key: this.key(ix, iy) };
  }

  /** Something has changed in this area of the map. */
  touch(left: number, top: number, right: number, bottom: number) {
    for (const { key } of this.covering({ left: left - LAP, top: top - LAP, right, bottom })) {
      const tile = this.tiles.get(key);
      if (tile) tile.stale = true;
    }
  }

  /** Shows the tiles in view, painting those that are new or out of date. */
  show(view: View, renderer: Renderer, now: number) {
    const { density } = view;
    // Fine enough to stay sharp when moved by less than a pixel, and at most about twice as fine as the screen.
    const wanted = DENSITIES.find((d) => d >= Math.min(density * 1.6, density + 0.6)) ?? DENSITIES.at(-1)!;
    let turns = AT_ONCE;
    let n = 0;
    for (const { x, y, key } of this.covering(view)) {
      let tile = this.tiles.get(key);
      const rough = tile && tile.density !== wanted;
      if (!tile || tile.stale || (rough && turns-- > 0)) {
        const texture = this.paint(x, y, wanted, renderer, rough ? undefined : tile?.texture);
        if (rough) tile!.texture.destroy(true);
        this.tiles.set(key, (tile = { texture, density: wanted, stale: false, seen: now }));
      }
      tile.seen = now;
      const s = (this.shown[n++] ??= this.view.addChild(new Sprite()));
      s.visible = true;
      s.texture = tile.texture;
      s.position.set(x, y);
    }
    for (; n < this.shown.length; n++) this.shown[n]!.visible = false;
    for (const [key, tile] of this.tiles) {
      if (now - tile.seen < KEEP_MS) continue;
      tile.texture.destroy(true);
      this.tiles.delete(key);
    }
  }

  private paint(left: number, top: number, density: number, renderer: Renderer, over?: RenderTexture): RenderTexture {
    const [width, height] = [this.w + LAP, this.h + LAP];
    const area = { left, top, right: left + width, bottom: top + height };
    const copies = copiesIn(this.map, area);
    for (const layer of this.layers) layer.layout({ ...area, copies, density });
    if (this.easel.texture.source.resolution !== density || !(this.easel.texture instanceof RenderTexture)) {
      if (this.easel.texture instanceof RenderTexture) this.easel.texture.destroy(true);
      this.easel.texture = RenderTexture.create({ width, height, resolution: density, antialias: true });
    }
    renderer.render({ container: this.paper, target: this.easel.texture, transform: new Matrix().translate(-left, -top), clearColor: this.background });
    const texture = over ?? RenderTexture.create({ width, height, resolution: density });
    renderer.render({ container: this.easel, target: texture });
    return texture;
  }

  /** Throws every tile away, so that they are all painted afresh. */
  forget() {
    for (const { texture } of this.tiles.values()) texture.destroy(true);
    this.tiles.clear();
  }
}
