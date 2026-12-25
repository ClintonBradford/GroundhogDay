/** The ground, a page of a colouring book: pencilled paper where it is frozen, painted in where someone has claimed it. */
import { CanvasSource, Matrix, Texture, type FillInput, type Graphics, type Renderer } from 'pixi.js';
import { NONE, tileIndex, wrapX, wrapY, type World } from '@groundhog/sim';
import { css, toPath } from './art/brush.ts';
import { DepthMap, type Area } from './art/contour.ts';
import { isUnder, roadPieces, type Piece } from './art/roads.ts';
import { at, ellipse, hash, noise, rect, type Pt } from './art/shapes.ts';
import { centre, toTile } from './iso.ts';
import { MapTiles } from './map-tiles.ts';
import { INK, meadow, PAPER, SHADOW } from './palette.ts';
import type { Routes } from './routes.ts';
import type { Scene } from './scene.ts';
import { TiledLayer, type View } from './tiled-layer.ts';

const PENCIL = 0xd3dfee;
/** The cold blue left on the paper around claimed land. */
const THAW = 0xe3effb;

/** Points in tiles, as the flat list of px that Pixi draws. */
const px = (pts: readonly Pt[]) => pts.flatMap(([x, y]) => at(x, y));
/** Points already in px. */
const flat = (pts: readonly Pt[], dx = 0, dy = 0) => pts.flatMap(([x, y]) => [x + dx, y + dy]);

/** Shapes to fill together, in one colour. */
class Pass {
  private readonly shapes: number[][] = [];
  add(...shapes: number[][]) {
    this.shapes.push(...shapes);
  }
  paint(g: Graphics, fill: FillInput) {
    if (!this.shapes.length) return;
    for (const s of this.shapes) g.poly(s);
    g.fill(fill);
  }
}

/** The ground is painted in patches of about this many tiles each way, so that a change only costs the ones it touches. */
const PATCH = 12;

/** Keeps the drawn ground up to date with a world, repainting only what has changed. */
export class Ground {
  private readonly across: number;
  private readonly down: number;
  // From the page up: each layer's patches lie wholly over those of the one before.
  private readonly land: TiledLayer;
  private readonly turf: TiledLayer;
  private readonly roads: TiledLayer;
  private readonly shade: TiledLayer;
  private readonly tiles: MapTiles;
  /** What each tile showed when it was last painted. */
  private painted: { owner: Int16Array; occ: Int32Array; road: Int32Array } | null = null;

  constructor(private readonly map: { width: number; height: number }) {
    this.across = Math.ceil(map.width / PATCH);
    this.down = Math.ceil(map.height / PATCH);
    const layer = () => new TiledLayer(this.across * this.down);
    [this.land, this.turf, this.roads, this.shade] = [layer(), layer(), layer(), layer()];
    this.tiles = new MapTiles(map, [this.land, this.turf, this.roads, this.shade], PAPER);
  }

  get view() {
    return this.tiles.view;
  }

  /** `shadows` are those of everything that stays where it is. */
  update(w: World, routes: Routes, shadows: Scene['shadows']) {
    const last = this.painted;
    const now = { owner: w.owner.slice(), occ: w.occ.slice(), road: Int32Array.from(routes.path, (p, i) => (routes.ways[i]! << 8) | p) };
    const land = new Set<number>();
    const built = new Set<number>();
    for (let i = 0; i < now.owner.length; i++) {
      const claimed = now.owner[i] !== last?.owner[i];
      if (!claimed && now.occ[i] === last?.occ[i] && now.road[i] === last?.road[i]) continue;
      const [x, y] = [i % w.width, Math.floor(i / w.width)];
      built.add(this.patchAt(x, y));
      // The edge of someone's land wavers into the next tile.
      if (claimed) for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) land.add(this.patchAt(wrapX(w, x + dx), wrapY(w, y + dy)));
      // So do shadows.
      const c = centre(x, y);
      this.tiles.touch(c.x - 100, c.y - 52, c.x + 100, c.y + 52);
    }
    for (const p of land) drawLand(this.land.parts[p]!, w, this.area(p));
    for (const p of built) drawPatch(this.turf.parts[p]!, this.roads.parts[p]!, w, routes, this.area(p));
    if (built.size) this.drawShadows(w, shadows, built);
    this.painted = now;
  }

  private drawShadows(w: World, shadows: Scene['shadows'], patches: ReadonlySet<number>) {
    for (const p of patches) this.shade.parts[p]!.clear();
    for (const [x, y, rx, ry] of shadows) {
      const t = toTile(x, y);
      const p = this.patchAt(wrapX(w, Math.floor(t.x)), wrapY(w, Math.floor(t.y)));
      if (patches.has(p)) this.shade.parts[p]!.ellipse(x, y, rx, ry).fill(SHADOW);
    }
  }

  show(view: View, renderer: Renderer, now: number) {
    this.tiles.show(view, renderer, now);
  }

  /** Paints everything afresh, after the graphics card has lost it. */
  forget() {
    this.tiles.forget();
  }

  private patchAt(x: number, y: number) {
    return Math.floor((y * this.down) / this.map.height) * this.across + Math.floor((x * this.across) / this.map.width);
  }

  private area(patch: number): Area {
    const { across, down, map } = this;
    const [px, py] = [patch % across, Math.floor(patch / across)];
    const [x, y] = [(k: number) => Math.ceil((k * map.width) / across), (k: number) => Math.ceil((k * map.height) / down)];
    return { x0: x(px), y0: y(py), x1: x(px + 1), y1: y(py + 1) };
  }
}

// ---------- land ----------

/** The page with its pencilled tiles, and every player's land painted over it. */
function drawLand(g: Graphics, w: World, area: Area) {
  const wash = watercolour(w);
  g.clear();
  pencilTiles(g, w, area);
  let thawed = false;
  for (const p of playersIn(w, area)) {
    // Each player's land with that of everyone after them, who then paint over it: neighbours meet without a gap.
    const land = new DepthMap(w, area, (x, y) => w.owner[y * w.width + x]! >= p);
    const fill = (depth: number, style: FillInput) => {
      for (const { outer, holes } of land.regions(depth)) {
        g.poly(px(outer)).fill(style);
        for (const h of holes) g.poly(px(h));
        if (holes.length) g.cut();
      }
    };
    const { grass, edge, line } = meadow(p);
    if (!thawed) fill(0.2, THAW);
    thawed = true;
    fill(0.41, line);
    fill(0.5, edge);
    fill(0.6, { color: grass, ...wash });
  }
}

/** Everyone with land in an area or right next to it, in order. */
function playersIn(w: World, { x0, y0, x1, y1 }: Area) {
  const found = new Set<number>();
  for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1; x++) found.add(w.owner[tileIndex(w, x, y)]!);
  found.delete(NONE);
  return [...found].sort((a, b) => a - b);
}

/** Faint tile lines on frozen ground, drawn along each row and column with a slight tremble. */
function pencilTiles(g: Graphics, w: World, { x0, y0, x1, y1 }: Area) {
  const frozen = (x: number, y: number) => w.owner[tileIndex(w, x, y)] === NONE;
  const tremble = (x: number, y: number, k: number) => 0.035 * (hash(x, y, k) - 0.5);
  const rule = (from: number, to: number, isDrawn: (i: number) => boolean, point: (i: number) => Pt) => {
    for (let i = from; i < to; i++) {
      if (!isDrawn(i)) continue;
      g.moveTo(...at(...point(i)));
      while (i < to && isDrawn(i)) g.lineTo(...at(...point(++i)));
    }
  };
  for (let y = y0; y < y1; y++) rule(x0, x1, (x) => frozen(x, y) || frozen(x, y - 1), (x) => [x, y + tremble(x % w.width, y, 1)]);
  for (let x = x0; x < x1; x++) rule(y0, y1, (y) => frozen(x, y) || frozen(x - 1, y), (y) => [x + tremble(x, y % w.height, 2), y]);
  g.stroke({ width: 1, color: PENCIL });
}

/**
 * The uneven tint of a big watercolour wash, as a white picture to colour in. It repeats a whole number of times
 * over the map, so it runs on across the map's edges.
 */
function watercolour(w: World) {
  const size = 512;
  if (!washTexture) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size / 2;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = css(0xffffff);
    ctx.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 40; i++) {
      const r = 24 + 60 * hash(i, 3);
      const tint = [0xdcdcdc, 0xf4e6cc, 0xe4e4e4, 0xd6dce0][i % 4]!;
      const edge = Array.from({ length: 40 }, (_, k): Pt => {
        const a = (k / 40) * Math.PI * 2;
        const far = r * (0.62 + 0.76 * noise(Math.cos(a) * 1.3 + i * 5, Math.sin(a) * 1.3, 9));
        return [c.width * hash(i, 1) + Math.cos(a) * far, c.height * hash(i, 2) + Math.sin(a) * far * 0.62];
      });
      for (const dx of [-c.width, 0, c.width])
        for (const dy of [-c.height, 0, c.height]) {
          const pool = toPath({ pts: edge.map(([x, y]): Pt => [x + dx, y + dy]), closed: true });
          ctx.fillStyle = css(tint, 0.26);
          ctx.fill(pool);
          // Paint dries a little darker at the rim.
          ctx.strokeStyle = css(tint, 0.3);
          ctx.lineWidth = 2.4;
          ctx.stroke(pool);
        }
    }
    washTexture = new Texture({ source: new CanvasSource({ resource: c, addressMode: 'repeat', autoGenerateMipmaps: true }) });
  }
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const tiles = gcd(w.width, w.height);
  const repeat = tiles / Math.max(1, Math.round(tiles / 16));
  return { texture: washTexture, textureSpace: 'global' as const, matrix: new Matrix().scale((repeat * 32) / size, (repeat * 16) / (size / 2)) };
}
let washTexture: Texture | null = null;

// ---------- what lies on it ----------

const PETALS = [0xffffff, 0xff9db8, 0xffdc55, 0xc3a8f4];

/** Roads and rails, and under them the flowers and grass that grow where nothing has been built. */
function drawPatch(turf: Graphics, roads: Graphics, w: World, routes: Routes, area: Area) {
  drawTurf(turf.clear(), w, area);
  drawRoads(turf, roads.clear(), w, routes, area);
}

function drawTurf(g: Graphics, w: World, { x0, y0, x1, y1 }: Area) {
  const checks = w.players.map(() => new Pass());
  const blades = w.players.map(() => new Pass());
  const [flakes, ink, stalks, petals, hearts, caps] = [new Pass(), new Pass(), new Pass(), PETALS.map(() => new Pass()), new Pass(), new Pass()];
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * w.width + x;
      const owner = w.owner[i]!;
      if (owner !== NONE && (x + y) % 2) checks[owner]!.add(px(rect(x + 0.07, y + 0.07, 0.86, 0.86, 0.14).pts));
      if (w.path[i] || w.occ[i] !== NONE) continue;
      const luck = hash(x, y, 77);
      const [sx, sy] = at(x + 0.26 + 0.48 * hash(x, y, 1), y + 0.26 + 0.48 * hash(x, y, 2));
      if (owner === NONE) {
        if (luck < 0.06) flakes.add(...snowflake(sx, sy));
        continue;
      }
      if (luck < 0.13) {
        const kind = Math.floor(luck * 1000) % PETALS.length;
        blades[owner]!.add(...tuft(sx - 3.6, sy + 2, 0.8));
        for (let k = 0; k < 5; k++) {
          const a = k * 1.257 + 0.3;
          const [fx, fy] = [sx + 2.7 * Math.cos(a), sy - 3 + 2.3 * Math.sin(a)];
          ink.add(flat(ellipse(fx, fy, 2.9, 2.6).pts));
          petals[kind]!.add(flat(ellipse(fx, fy, 2.05, 1.8).pts));
        }
        hearts.add(flat(ellipse(sx, sy - 3, 1.5, 1.3).pts));
      } else if (luck < 0.155) {
        ink.add(flat(rect(sx - 2.7, sy - 5.6, 5.4, 7.4, 1.6).pts), flat(cap(sx, sy, 0.9)));
        stalks.add(flat(rect(sx - 1.8, sy - 5, 3.6, 5.9, 1.2).pts));
        caps.add(flat(cap(sx, sy, 0)));
        petals[0]!.add(flat(ellipse(sx - 2.2, sy - 7.2, 1.1, 0.9).pts), flat(ellipse(sx + 2, sy - 5.8, 0.9, 0.7).pts));
      } else if (luck < 0.5) {
        blades[owner]!.add(...tuft(sx, sy, 1.1));
        if (luck > 0.38) blades[owner]!.add(...tuft(sx + 6, sy + 2.4, 0.8));
      }
    }
  flakes.paint(g, 0xc2d6ec);
  checks.forEach((c, p) => c.paint(g, { color: meadow(p).edge, alpha: 0.42 }));
  blades.forEach((b, p) => b.paint(g, meadow(p).blade));
  ink.paint(g, INK);
  stalks.paint(g, 0xfff2d4);
  petals.slice(1).forEach((p, k) => p.paint(g, PETALS[k + 1]!));
  caps.paint(g, 0xf0523f);
  petals[0]!.paint(g, PETALS[0]!);
  hearts.paint(g, 0xffc533);
}

const cap = (x: number, y: number, grow: number): Pt[] => [
  [x - 6 - grow, y - 4 + grow],
  [x - 4.6 - grow, y - 8.2 - grow * 0.6],
  [x - 1.6, y - 10.4 - grow],
  [x + 1.6, y - 10.4 - grow],
  [x + 4.6 + grow, y - 8.2 - grow * 0.6],
  [x + 6 + grow, y - 4 + grow],
];

/** Three blades of grass. */
const tuft = (x: number, y: number, size: number) =>
  [[-2.7, 4], [0, 5.8], [2.7, 4]].map(([lean, up]) => {
    const [dx, dy] = [lean! * size, up! * size];
    return [x + dx * 0.35 - 0.95, y, x + dx * 0.35 + 0.95, y, x + dx + 0.45, y - dy, x + dx - 0.45, y - dy];
  });

const snowflake = (x: number, y: number) =>
  [0, 1, 2].map((k) => {
    const [c, s] = [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)];
    const [ax, ay, nx, ny] = [c * 5, s * 3.8, -s * 0.6, c * 0.6];
    return [x - ax + nx, y - ay + ny, x + ax + nx, y + ay + ny, x + ax - nx, y + ay - ny, x - ax - nx, y - ay - ny];
  });

/** Every tile's road, one kind of shape at a time over the whole patch, so that tiles join without a line between them. */
function drawRoads(under: Graphics, over: Graphics, w: World, { ways, path }: Routes, { x0, y0, x1, y1 }: Area) {
  const passes = new Map<number, { piece: Piece; pass: Pass }>();
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * w.width + x;
      if (!path[i]) continue;
      for (const piece of roadPieces(w.content.paths[path[i] - 1]!.id, ways[i]!, x, y)) {
        const key = piece.level * 0x1000000 + piece.colour;
        let entry = passes.get(key);
        if (!entry) passes.set(key, (entry = { piece, pass: new Pass() }));
        entry.pass.add(piece.pts.flatMap(([u, v]) => at(...byHand(w, x + u, y + v))));
      }
    }
  for (const [, { piece, pass }] of [...passes].sort(([a], [b]) => a - b)) pass.paint(isUnder(piece) ? under : over, piece.colour);
}

/** A point of a road, nudged so that no edge looks ruled. Tiles that meet agree on it, across the map's edges too. */
function byHand(w: World, x: number, y: number): Pt {
  const off = (seed: number) => 0.05 * (noise(x * 2, y * 2, seed, w.width * 2, w.height * 2) - 0.5);
  return [x + off(31), y + off(32)];
}

/** One tile of road on its own, for showing where one would go. */
export function drawPathTile(g: Graphics, x: number, y: number, path: string, ways: number, alpha: number) {
  for (const { colour, pts } of roadPieces(path, ways, x, y).sort((a, b) => a.level - b.level)) g.poly(pts.flatMap(([u, v]) => at(x + u, y + v))).fill({ color: colour, alpha });
}
