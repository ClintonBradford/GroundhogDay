import { Application, Container, Graphics, type FederatedPointerEvent } from 'pixi.js';
import {
  altarFilled,
  altarMelted,
  builtAt,
  footprint,
  NONE,
  tileIndex,
  wrapX,
  wrapY,
  type Command,
  type Dir,
  type Entity,
  type World,
} from '@groundhog/sim';
import { centre, diamond, toTile, vertex } from './iso.ts';
import { Ground } from './ground.ts';
import { Groundhogs } from './groundhogs.ts';
import type { DemolishHistory } from './history.ts';
import type { GameSource } from './source.ts';
import { colours, goodColour, INK, nodeColours } from './palette.ts';
import { TiledLayer, type View } from './tiled-layer.ts';
import type { Tool } from './tools.ts';

export interface RendererCallbacks {
  onSelect: (entityId: number | null) => void;
  /** The entity under the pointer and the pointer's screen position, or null when over nothing. */
  onHover?: (hover: { id: number; x: number; y: number } | null) => void;
}

/** How far the camera zooms out and in. */
const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.5;

/** Draws the world with Pixi and turns pointer input into commands for the current tool. */
export class Renderer {
  tool: Tool = { kind: 'inspect' };
  /** Where demolitions are recorded for undo; set by the owner. */
  history: DemolishHistory | null = null;
  rot: Dir = 1;
  selected: number | null = null;

  private camera = new Container();
  private entitiesLayer = new TiledLayer();
  private ghostsLayer = new TiledLayer();
  private ground: Ground;
  private groundhogs: Groundhogs;
  private entities = this.entitiesLayer.g;
  private ghosts = this.ghostsLayer.g;
  private night = new Graphics();
  private hover: { x: number; y: number } | null = null;
  private drawnWorld: World | null = null;
  private drawnLayout = -1;
  private drawnVersion = -1;
  private pan: { x: number; y: number } | null = null;
  private painting = false;
  /**
   * A building being dragged with the inspect tool: where on it the pointer grabbed it, its rotation
   * (R rotates while dragging), and whether it has been moved or turned yet.
   */
  private moving: { id: number; offX: number; offY: number; rot: Dir; startX: number; startY: number; changed: boolean } | null = null;
  /** Tiles (and, for demolish, entities) already handled in the current drag stroke. */
  private painted = new Set<string>();

  private constructor(
    private app: Application,
    private game: GameSource,
    private cb: RendererCallbacks,
  ) {
    this.ground = new Ground(game.world);
    this.groundhogs = new Groundhogs(app.renderer, MAX_ZOOM);
  }

  static async create(el: HTMLElement, game: GameSource, cb: RendererCallbacks) {
    const app = new Application();
    await app.init({ resizeTo: el, background: colours.sky, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
    el.appendChild(app.canvas);
    const r = new Renderer(app, game, cb);
    r.setup();
    return r;
  }

  private setup() {
    const { app, camera } = this;
    camera.addChild(this.ground.view, this.entitiesLayer.view, this.ghostsLayer.view, this.groundhogs.view);
    // Pointer input goes by tile, so Pixi needn't look for what was hit.
    camera.eventMode = 'none';
    app.stage.addChild(camera, this.night);
    // Start centred on the player's own burrow.
    const w = this.game.world;
    const burrow = w.entities.find((e) => e?.kind === 'burrow' && e.owner === this.game.player);
    const home = burrow ? centre(burrow.x + burrow.w / 2 - 0.5, burrow.y + burrow.h / 2 - 0.5) : centre(w.width / 2, w.height / 2);
    camera.position.set(app.screen.width / 2 - home.x, app.screen.height / 2 - home.y);

    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    app.stage.on('pointerdown', (e) => this.pointerDown(e));
    app.stage.on('pointermove', (e) => this.pointerMove(e));
    app.stage.on('pointerup', () => this.pointerUp());
    app.stage.on('pointerupoutside', () => this.pointerUp());
    app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // A press on the map is a game action: don't let it start a text selection or a native drag.
    app.canvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      window.getSelection()?.removeAllRanges();
      // Clicking the map still takes focus away from HUD controls, so hotkeys work again.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    app.canvas.addEventListener('dragstart', (e) => e.preventDefault());
    app.canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });

    app.ticker.add(() => this.frame());
  }

  select(id: number | null) {
    this.selected = id;
    this.drawnVersion = -1;
  }

  destroy() {
    this.app.destroy(true, { children: true });
  }

  // ---------- input ----------

  /** The tile under the pointer, wrapped onto the map. */
  private tileAt(e: FederatedPointerEvent) {
    const p = this.camera.toLocal(e.global);
    const t = toTile(p.x, p.y);
    const w = this.game.world;
    return { x: wrapX(w, Math.floor(t.x)), y: wrapY(w, Math.floor(t.y)) };
  }

  private pointerDown(e: FederatedPointerEvent) {
    if (e.button === 2 || e.button === 1) {
      this.cb.onHover?.(null);
      this.pan = { x: e.global.x, y: e.global.y };
      return;
    }
    const t = this.tileAt(e);
    if (this.tool.kind === 'inspect') this.startMove(t.x, t.y);
    this.painting = this.tool.kind === 'path' || this.tool.kind === 'demolish';
    this.painted.clear();
    if (this.tool.kind === 'demolish') this.history?.begin();
    this.apply(t.x, t.y);
  }

  private pointerMove(e: FederatedPointerEvent) {
    if (this.pan) {
      this.camera.x += e.global.x - this.pan.x;
      this.camera.y += e.global.y - this.pan.y;
      this.pan = { x: e.global.x, y: e.global.y };
      return;
    }
    const t = this.tileAt(e);
    this.hover = t;
    const w = this.game.world;
    const id = w.occ[tileIndex(w, t.x, t.y)]!;
    this.cb.onHover?.(id === NONE || this.moving ? null : { id, x: e.global.x, y: e.global.y });
    if (this.moving && (t.x !== this.moving.startX || t.y !== this.moving.startY)) this.moving.changed = true;
    if (this.painting) this.apply(t.x, t.y);
  }

  private pointerUp() {
    this.pan = null;
    this.finishMove();
    if (this.painting && this.tool.kind === 'demolish') this.history?.end();
    this.painting = false;
  }

  private wheel(e: WheelEvent) {
    e.preventDefault();
    const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.camera.scale.x * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const before = { x: (sx - this.camera.x) / this.camera.scale.x, y: (sy - this.camera.y) / this.camera.scale.y };
    this.camera.scale.set(scale);
    this.camera.position.set(sx - before.x * scale, sy - before.y * scale);
  }

  /** Movable: the player's own holes and workshops. Maypoles stay where they were built. */
  private movable(id: number) {
    const e = this.game.world.entities[id];
    return !!e && e.owner === this.game.player && (e.kind === 'home' || e.kind === 'workshop');
  }

  private startMove(x: number, y: number) {
    const w = this.game.world;
    const id = w.occ[tileIndex(w, x, y)]!;
    if (id === NONE || !this.movable(id)) return;
    const e = w.entities[id]!;
    this.moving = { id, offX: wrapX(w, x - e.x), offY: wrapY(w, y - e.y), rot: e.rot, startX: x, startY: y, changed: false };
  }

  /** Where the dragged building would go: the hovered tile minus the grab offset (clamped to its footprint). */
  private moveTarget() {
    const m = this.moving!;
    const w = this.game.world;
    const e = w.entities[m.id]!;
    const fp = footprint(w.content.buildings.get(e.def)!, m.rot);
    const h = this.hover ?? { x: m.startX, y: m.startY };
    return { x: wrapX(w, h.x - Math.min(m.offX, fp.w - 1)), y: wrapY(w, h.y - Math.min(m.offY, fp.h - 1)), rot: m.rot };
  }

  private finishMove() {
    const m = this.moving;
    this.moving = null;
    if (!m || !m.changed || !this.game.world.entities[m.id]) return;
    const t = this.moveTargetFor(m);
    this.game.submit({ type: 'move', player: this.game.player, id: m.id, x: t.x, y: t.y, rot: t.rot });
  }

  private moveTargetFor(m: NonNullable<Renderer['moving']>) {
    const keep = this.moving;
    this.moving = m;
    const t = this.moveTarget();
    this.moving = keep;
    return t;
  }

  /** Rotate the building being dragged, if any. Returns whether there was one. */
  rotateMove(delta: 1 | 3): boolean {
    if (!this.moving) return false;
    this.moving.rot = ((this.moving.rot + delta) & 3) as Dir;
    this.moving.changed = true;
    return true;
  }

  /** Apply the current tool to a tile. */
  private apply(x: number, y: number) {
    const w = this.game.world;
    const i = tileIndex(w, x, y);
    const player = this.game.player;
    const tool = this.tool;
    if (this.painting) {
      // A multi-tile building counts once per stroke, however many of its tiles the drag crosses.
      const key = tool.kind === 'demolish' && w.occ[i] !== NONE ? `e${w.occ[i]}` : `t${i}`;
      if (this.painted.has(key)) return;
      this.painted.add(key);
    }
    switch (tool.kind) {
      case 'inspect': {
        const id = w.occ[i]!;
        this.select(id === NONE ? null : id);
        this.cb.onSelect(this.selected);
        return;
      }
      case 'path': {
        const want = w.content.pathIndex.get(tool.path)! + 1;
        if (w.path[i] !== want && w.occ[i] === NONE && w.owner[i] === player) this.game.submit({ type: 'path', player, x, y, path: tool.path });
        return;
      }
      case 'build':
        this.game.submit({ type: 'build', player, building: tool.building, x, y, rot: this.rot });
        return;
      case 'demolish': {
        // Buildings first, then the path on a tile; only the player's own things.
        const what = builtAt(w, player, x, y);
        if (!what) return;
        if (what.kind === 'path') this.game.submit({ type: 'path', player, x, y, path: null });
        else this.game.submit({ type: 'demolish', player, id: w.occ[i]! });
        this.history?.record(what);
        return;
      }
    }
  }

  // ---------- drawing ----------

  private frame() {
    const now = performance.now();
    this.game.update(now);
    const w = this.game.world;
    // A networked game can swap in a new world object (rollback or resync), so check identity too.
    if (this.drawnWorld !== w || this.drawnLayout !== w.layoutVersion) {
      this.ground.draw(w);
      this.drawnLayout = w.layoutVersion;
      this.drawnVersion = -1;
      this.drawnWorld = w;
    }
    if (this.drawnVersion !== this.game.getVersion()) {
      this.drawEntities(w);
      this.drawnVersion = this.game.getVersion();
    }
    this.drawGhosts(w);
    this.drawNight(w);
    const view = this.wrapView(w);
    this.ground.layout(view);
    this.entitiesLayer.layout(view.copies);
    this.ghostsLayer.layout(view.copies);
    this.groundhogs.draw(this.game, now, view);
  }

  /**
   * Keep the camera over the base copy of the map (shifting it by whole periods, which looks the same), and
   * work out which copies of the map it takes to fill the screen.
   */
  private wrapView(w: World): View {
    const { camera, app } = this;
    const s = camera.scale.x;
    const local = (sx: number, sy: number) => toTile((sx - camera.x) / s, (sy - camera.y) / s);
    const mid = local(app.screen.width / 2, app.screen.height / 2);
    const kx = Math.floor(mid.x / w.width);
    const ky = Math.floor(mid.y / w.height);
    if (kx || ky) {
      const o = vertex(kx * w.width, ky * w.height);
      camera.position.set(camera.x + o.x * s, camera.y + o.y * s);
    }
    const corners = [local(0, 0), local(app.screen.width, 0), local(0, app.screen.height), local(app.screen.width, app.screen.height)];
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    // Margins cover footprints that run past the far edge and things drawn upwards (buildings, hogs).
    const i0 = Math.floor((Math.min(...xs) - 6) / w.width);
    const i1 = Math.floor((Math.max(...xs) + 6) / w.width);
    const j0 = Math.floor((Math.min(...ys) - 6) / w.height);
    const j1 = Math.floor((Math.max(...ys) + 6) / w.height);
    const copies = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) copies.push(vertex(i * w.width, j * w.height));
    return { copies, left: -camera.x / s, right: (app.screen.width - camera.x) / s, top: -camera.y / s, bottom: (app.screen.height - camera.y) / s };
  }

  /** An extruded box over a footprint; returns the top-face offset. */
  private box(g: Graphics, x: number, y: number, ww: number, hh: number, height: number, side: number, top: number) {
    const t = vertex(x, y);
    const r = vertex(x + ww, y);
    const b = vertex(x + ww, y + hh);
    const l = vertex(x, y + hh);
    const ink = { width: 2, color: INK, join: 'round' as const };
    g.poly([l.x, l.y, b.x, b.y, b.x, b.y - height, l.x, l.y - height]).fill(shade(side, 0.8)).stroke(ink);
    g.poly([b.x, b.y, r.x, r.y, r.x, r.y - height, b.x, b.y - height]).fill(side).stroke(ink);
    g.poly([t.x, t.y - height, r.x, r.y - height, b.x, b.y - height, l.x, l.y - height]).fill(top).stroke(ink);
  }

  private drawEntities(w: World) {
    const g = this.entities.clear();
    const list = w.entities.filter((e): e is Entity => !!e);
    list.sort((a, b) => a.x + a.w + a.y + a.h - (b.x + b.w + b.y + b.h));
    for (const e of list) {
      const selected = e.id === this.selected;
      switch (e.kind) {
        case 'burrow': {
          this.box(g, e.x, e.y, e.w, e.h, 14, colours.burrow, colours.burrowTop);
          const c = centre(e.x + e.w / 2 - 0.5, e.y + e.h / 2 - 0.5);
          g.ellipse(c.x, c.y - 14, 14, 7).fill(0x3e2723).stroke({ width: 2, color: INK });
          break;
        }
        case 'home': {
          const c = centre(e.x, e.y);
          g.ellipse(c.x, c.y, 22, 11).fill(colours.home).stroke({ width: 2, color: INK });
          g.ellipse(c.x, c.y - 2, 12, 6).fill(0x2b1b14);
          // A notch towards the exit.
          const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][e.rot]!;
          const ex = centre(e.x + d[0]! * 0.45, e.y + d[1]! * 0.45);
          g.circle(ex.x, ex.y, 3).fill(0xffe082);
          break;
        }
        case 'workshop': {
          const H = 12;
          this.box(g, e.x, e.y, e.w, e.h, H, colours.workshop, colours.workshopTop);
          let slot = 0;
          for (let ty = 0; ty < e.h; ty++)
            for (let tx = 0; tx < e.w; tx++) {
              const role = e.roles[ty * e.w + tx];
              const c = centre(e.x + tx, e.y + ty);
              if (role === 'in') {
                const good = e.slots[slot++]!;
                g.ellipse(c.x, c.y - H, 12, 6).fill(0xb08d57);
                if (good !== NONE) g.circle(c.x, c.y - H - 4, 6).fill(goodColour(w.content.goodIds[good]!));
              } else if (role === 'out') {
                g.ellipse(c.x, c.y - H, 13, 6.5).fill(0x6d4c41);
                if (e.output !== NONE) g.circle(c.x, c.y - H - 5, 8).fill(goodColour(w.content.goodIds[e.output]!)).stroke({ width: 2, color: 0xffffff });
              }
            }
          if (!e.recipe) {
            const c = centre(e.x + e.w / 2 - 0.5, e.y + e.h / 2 - 0.5);
            g.circle(c.x, c.y - H - 16, 6).fill(0xff7043);
          }
          break;
        }
        case 'tower':
          this.drawMaypole(g, e);
          break;
        case 'altar':
          this.drawAltar(g, w, e);
          break;
        case 'node':
          this.drawNode(g, e, w.owner[tileIndex(w, e.x, e.y)] === NONE);
          break;
      }
      if (selected) {
        const t = vertex(e.x, e.y);
        const r = vertex(e.x + e.w, e.y);
        const b = vertex(e.x + e.w, e.y + e.h);
        const l = vertex(e.x, e.y + e.h);
        g.poly([t.x, t.y, r.x, r.y, b.x, b.y, l.x, l.y]).stroke({ width: 3, color: 0xffeb3b });
      }
    }
  }

  /** A maypole: a striped pole with a flower crown and ribbons streaming down. */
  private drawMaypole(g: Graphics, e: Entity) {
    const c = centre(e.x, e.y);
    const ink = { width: 2, color: INK };
    g.ellipse(c.x, c.y, 14, 7).fill({ color: 0x000000, alpha: 0.15 });
    const top = c.y - 58;
    colours.ribbons.forEach((col, i) => {
      const dx = (i - 1) * 16;
      g.moveTo(c.x, top + 4)
        .quadraticCurveTo(c.x + dx * 0.6, top + 20, c.x + dx, c.y - 6)
        .stroke({ width: 3, color: col, cap: 'round' });
    });
    g.roundRect(c.x - 3, top, 6, c.y - top, 2).fill(colours.pole).stroke(ink);
    for (let y = top + 10; y < c.y - 4; y += 12) g.moveTo(c.x - 3, y).lineTo(c.x + 3, y - 5).stroke({ width: 2, color: colours.ribbons[0]! });
    g.circle(c.x, top - 2, 7).fill(0x81c784).stroke(ink);
    for (const [dx, dy, col] of [[-5, -2, 0xffffff], [4, -5, 0xffd54f], [3, 2, 0xf06292]] as const) g.circle(c.x + dx, top - 2 + dy, 2.2).fill(col);
  }

  /** An altar: a low stone dais with a standing stone. Frozen ones are iced over; filled ones glow. */
  private drawAltar(g: Graphics, w: World, e: Entity) {
    const melted = altarMelted(w, e);
    const filled = altarFilled(w, e);
    this.box(g, e.x, e.y, e.w, e.h, 8, colours.altar, colours.altarTop);
    const cx = e.x + (e.w >> 1);
    const cy = e.y + (e.h >> 1);
    this.box(g, cx + 0.15, cy + 0.15, 0.7, 0.7, 40, colours.altar, colours.altarTop);
    const c = centre(cx, cy);
    // A carved groundhog face on the standing stone.
    g.circle(c.x + 6, c.y - 30, 5).stroke({ width: 2, color: INK });
    if (filled) g.circle(c.x, c.y - 58, 10).fill({ color: 0xfff59d, alpha: 0.9 }).stroke({ width: 2, color: INK });
    if (!melted) {
      // Frost: a translucent icy shell over the whole altar.
      const t = vertex(e.x, e.y);
      const r = vertex(e.x + e.w, e.y);
      const b = vertex(e.x + e.w, e.y + e.h);
      const l = vertex(e.x, e.y + e.h);
      g.poly([t.x, t.y - 12, r.x, r.y - 12, b.x, b.y, l.x, l.y]).fill({ color: colours.ice, alpha: 0.6 });
      g.roundRect(c.x - 14, c.y - 50, 28, 50, 10).fill({ color: colours.ice, alpha: 0.6 }).stroke({ width: 1.5, color: 0x90caf9 });
    }
  }

  /** Nodes on unclaimed (frozen) ground are drawn faded under a frost glaze. */
  private drawNode(g: Graphics, e: Entity, frozen: boolean) {
    const c = centre(e.x, e.y);
    const alpha = frozen ? 0.4 : e.stock > 0 ? 1 : 0.35;
    const col = nodeColours[e.def] ?? 0x888888;
    switch (e.def) {
      case 'shrub':
        g.circle(c.x - 7, c.y - 6, 9).fill({ color: col, alpha }).stroke({ width: 1.5, color: INK, alpha });
        g.circle(c.x + 7, c.y - 6, 9).fill({ color: col, alpha }).stroke({ width: 1.5, color: INK, alpha });
        g.circle(c.x, c.y - 13, 10).fill({ color: shade(col, 1.15), alpha }).stroke({ width: 1.5, color: INK, alpha });
        break;
      case 'rock':
        g.poly([c.x - 14, c.y, c.x - 8, c.y - 14, c.x + 6, c.y - 16, c.x + 15, c.y - 2, c.x + 4, c.y + 5]).fill({ color: col, alpha }).stroke({ width: 1.5, color: INK, alpha });
        break;
      case 'puddle':
        g.ellipse(c.x, c.y, 20, 9).fill({ color: col, alpha }).stroke({ width: 1.5, color: INK, alpha });
        break;
      case 'clover_patch':
        for (const [dx, dy] of [[-8, -2], [6, -5], [0, 4], [10, 3]] as const) g.circle(c.x + dx, c.y + dy - 4, 5).fill({ color: col, alpha }).stroke({ width: 1.5, color: INK, alpha });
        break;
      default:
        g.poly([c.x - 10, c.y, c.x - 4, c.y - 20, c.x + 2, c.y]).fill({ color: col, alpha }).stroke({ width: 1.5, color: INK, alpha });
        g.poly([c.x, c.y + 2, c.x + 6, c.y - 14, c.x + 12, c.y + 2]).fill({ color: shade(col, 1.2), alpha }).stroke({ width: 1.5, color: INK, alpha });
    }
    if (frozen) g.ellipse(c.x, c.y - 6, 20, 14).fill({ color: 0xffffff, alpha: 0.45 });
    else if (e.stock > 0) g.circle(c.x + 14, c.y - 16, 5).fill(0xffffff).stroke({ width: 1, color: 0x555555 });
  }

  private drawGhosts(w: World) {
    const g = this.ghosts.clear();
    for (const cmd of this.game.pending) this.ghostFor(g, w, cmd, 0.45);
    if (this.moving?.changed && w.entities[this.moving.id]) {
      const t = this.moveTarget();
      this.ghostFor(g, w, { type: 'move', player: this.game.player, id: this.moving.id, ...t }, 0.6);
      return;
    }
    const h = this.hover;
    if (!h) return;
    const player = this.game.player;
    const tool = this.tool;
    if (tool.kind === 'path') this.ghostFor(g, w, { type: 'path', player, x: h.x, y: h.y, path: tool.path }, 0.6);
    else if (tool.kind === 'build') this.ghostFor(g, w, { type: 'build', player, building: tool.building, x: h.x, y: h.y, rot: this.rot }, 0.6);
    else diamond(g, h.x, h.y).stroke({ width: 2, color: tool.kind === 'demolish' ? colours.ghostBad : 0xffffff, alpha: 0.9 });
  }

  /** Preview of a command: its footprint, red where it cannot go. */
  private ghostFor(g: Graphics, w: World, cmd: Command, alpha: number) {
    // A moving building may overlap its own current tiles.
    const self = cmd.type === 'move' ? cmd.id : NONE;
    const ok = (x: number, y: number, needEmpty: boolean) => {
      const i = tileIndex(w, x, y);
      return w.owner[i] === cmd.player && (w.occ[i] === NONE || w.occ[i] === self) && (!needEmpty || w.path[i] === 0);
    };
    if (cmd.type === 'move') {
      const e = w.entities[cmd.id];
      if (!e) return;
      cmd = { type: 'build', player: cmd.player, building: e.def, x: cmd.x, y: cmd.y, rot: cmd.rot };
    }
    if (cmd.type === 'path') {
      const fill = cmd.path === 'dirt' ? colours.dirt : cmd.path === 'flagstone' ? colours.flagstone : colours.ghostBad;
      diamond(g, cmd.x, cmd.y, 4).fill({ color: ok(cmd.x, cmd.y, false) ? fill : colours.ghostBad, alpha });
    } else if (cmd.type === 'build') {
      const def = w.content.buildings.get(cmd.building);
      if (!def) return;
      const fp = footprint(def, cmd.rot);
      for (let ty = 0; ty < fp.h; ty++)
        for (let tx = 0; tx < fp.w; tx++) {
          const role = fp.cells[ty * fp.w + tx];
          const good = ok(cmd.x + tx, cmd.y + ty, true);
          const colour = !good ? colours.ghostBad : role === 'out' ? 0x6d4c41 : role === 'in' ? 0xe0c48c : role === 'spawn' ? colours.home : colours.ghostOk;
          diamond(g, cmd.x + tx, cmd.y + ty, 2).fill({ color: colour, alpha });
        }
      if (def.kind === 'home') {
        const d = [[0, -1], [1, 0], [0, 1], [-1, 0]][cmd.rot]!;
        const c = centre(cmd.x + d[0]! * 0.45, cmd.y + d[1]! * 0.45);
        g.circle(c.x, c.y, 4).fill({ color: 0xffe082, alpha });
      }
    }
  }

  private drawNight(w: World) {
    const rules = w.content.src.rules;
    const phase = w.tick % (rules.hopsPerDay + rules.nightHops);
    const dusk = rules.hopsPerDay - 12;
    let alpha = 0;
    if (phase >= rules.hopsPerDay) alpha = 0.45;
    else if (phase > dusk) alpha = (0.45 * (phase - dusk)) / 12;
    const g = this.night.clear();
    if (alpha > 0) g.rect(0, 0, this.app.screen.width, this.app.screen.height).fill({ color: colours.night, alpha });
  }
}

function shade(colour: number, f: number) {
  const r = Math.min(255, Math.round(((colour >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((colour >> 8) & 255) * f));
  const b = Math.min(255, Math.round((colour & 255) * f));
  return (r << 16) | (g << 8) | b;
}
