import { Application, Container, Graphics, type FederatedPointerEvent } from 'pixi.js';
import { builtAt, craneSides, DX, DY, footprint, isDaytime, isMovable, NONE, phaseOf, tileIndex, wrapX, wrapY, type Command, type Dir, type World } from '@groundhog/sim';
import { mix } from './art/brush.ts';
import { rect } from './art/shapes.ts';
import { centre, toTile, vertex } from './iso.ts';
import { Labels, type Label } from './labels.ts';
import { drawPathTile, Ground } from './ground.ts';
import type { DemolishHistory } from './history.ts';
import type { GameSource } from './source.ts';
import { colours, INK, PAPER } from './palette.ts';
import { traceRoutes, type Routes } from './routes.ts';
import { buildScene, comingUp, Cranes, previewBuilding, Walkers, type Placed, type Scene } from './scene.ts';
import { KEEP_MS, Pictures, SpriteLayer } from './sprites.ts';
import { copiesIn, TiledLayer, type View } from './tiled-layer.ts';
import type { Tool } from './tools.ts';
import { Touch } from './touch.ts';

export interface RendererCallbacks {
  onSelect: (entityId: number | null) => void;
  /** The entity under the pointer and the pointer's screen position, or null when over nothing. */
  onHover?: (hover: { id: number; x: number; y: number } | null) => void;
  /** A tile was pointed at, which ends `pointing`. */
  onPointed?: () => void;
}

/** How far above the middle of a burrow its name goes, clear of the flag. */
const BURROW_TOP = 112;

/** Draws the world with Pixi and turns pointer input into commands for the current tool. */
export class Renderer {
  tool: Tool = { kind: 'inspect' };
  /** Where demolitions are recorded for undo; set by the owner. */
  history: DemolishHistory | null = null;
  rot: Dir = 1;
  /** Tiles marked as where to build. */
  hints: ReadonlyArray<readonly [x: number, y: number]> = [];
  /** The next click points at a tile for the other players, whatever tool is in hand. */
  pointing = false;
  selected: number | null = null;

  private camera = new Container();
  // On the ground, from the page up.
  private ground: Ground;
  private shadows = new SpriteLayer();
  private marks = new TiledLayer();
  private groundDusk = new Graphics({ blendMode: 'multiply' });
  // Standing on it.
  private floors = new SpriteLayer();
  private standing = new SpriteLayer();
  private plans = new TiledLayer();
  private ghosts = new SpriteLayer();
  // Over the dark.
  private dusk = new Graphics({ blendMode: 'multiply' });
  private lights = new SpriteLayer();
  private dreams = new SpriteLayer();

  private pictures = new Pictures();
  private lookedAhead = -Infinity;
  private scene: Scene | null = null;
  private routes: Routes | null = null;
  private walkers = new Walkers();
  private cranes = new Cranes();
  private hover: { x: number; y: number } | null = null;
  private drawnWorld: World | null = null;
  private drawnLayout = -1;
  private drawnVersion = -1;
  /** The last tile of road planned, and how it would join up. */
  private planned: { key: string; w: World; ways: number } | null = null;
  /** How far the camera still has to go, in screen pixels (`lookAt`). */
  private glide: { x: number; y: number; at: number } | null = null;
  private pan: { x: number; y: number } | null = null;
  private painting = false;
  private touch = new Touch({
    drags: (x, y) => this.worksByDragging(this.tileAt({ x, y })),
    press: (x, y) => {
      this.hover = this.tileAt({ x, y });
      this.press(this.hover);
      this.pointAt({ x, y });
    },
    drag: (x, y) => this.dragTo({ x, y }),
    release: () => {
      this.pointerUp();
      // A finger that is gone points at nothing, so no plan is left where it was.
      this.hover = null;
    },
    pan: (dx, dy) => this.camera.position.set(this.camera.x + dx, this.camera.y + dy),
    zoom: (by, x, y) => this.zoom(by, x, y),
  });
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
    private labels: Labels,
  ) {
    this.ground = new Ground(game.world);
  }

  static async create(el: HTMLElement, game: GameSource, cb: RendererCallbacks) {
    const app = new Application();
    await app.init({ resizeTo: el, background: PAPER, antialias: true, autoDensity: true, resolution: window.devicePixelRatio });
    el.appendChild(app.canvas);
    const r = new Renderer(app, game, cb, new Labels(el));
    r.setup();
    return r;
  }

  private setup() {
    const { app, camera } = this;
    this.lights.view.blendMode = 'add';
    for (const layer of [
      this.ground, this.shadows, this.marks, this.groundDusk,
      this.floors, this.standing, this.plans, this.ghosts, this.dusk, this.lights, this.dreams,
    ]) camera.addChild(layer instanceof Graphics ? layer : layer.view);
    // The stage takes all input: don't search every sprite for a listener whenever the pointer moves.
    camera.eventMode = 'none';
    app.stage.addChild(camera);
    // Start centred on the player's own burrow.
    const w = this.game.world;
    const burrow = w.entities.find((e) => e?.kind === 'burrow' && e.owner === this.game.player);
    const home = burrow ? vertex(burrow.x + burrow.w / 2, burrow.y + burrow.h / 2) : vertex(w.width / 2, w.height / 2);
    camera.position.set(app.screen.width / 2 - home.x, app.screen.height / 2 - home.y);

    app.stage.eventMode = 'static';
    app.stage.hitArea = app.screen;
    app.stage.on('pointerdown', (e) => this.pointerDown(e));
    app.stage.on('pointermove', (e) => this.pointerMove(e));
    for (const type of ['pointerup', 'pointerupoutside'] as const)
      app.stage.on(type, (e) => {
        if (e.pointerType === 'touch') this.touch.up(e.pointerId);
        else this.pointerUp();
      });
    app.canvas.addEventListener('pointercancel', (e) => this.touch.cancel(e.pointerId));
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

    // Paintings made on the graphics card are gone if it is reset.
    app.renderer.runners.contextChange.add({ contextChange: () => this.ground.forget() });

    app.ticker.add(() => this.frame());
  }

  select(id: number | null) {
    this.selected = id;
  }

  /** Move the camera to a tile, by the shortest way there. */
  lookAt(x: number, y: number) {
    const { camera } = this;
    const { width, height } = this.app.screen;
    const s = camera.scale.x;
    const to = this.nearest(this.game.world, centre(x, y));
    this.glide = { x: width / 2 - (camera.x + to.x * s), y: height / 2 - (camera.y + to.y * s), at: performance.now() };
  }

  destroy() {
    this.labels.destroy();
    this.pictures.destroy();
    this.ground.forget();
    this.app.destroy(true, { children: true });
  }

  // ---------- input ----------

  /** The tile at a place on the screen, wrapped onto the map. */
  private tileAt(at: { x: number; y: number }) {
    const p = this.camera.toLocal(at);
    const t = toTile(p.x, p.y);
    const w = this.game.world;
    return { x: wrapX(w, Math.floor(t.x)), y: wrapY(w, Math.floor(t.y)) };
  }

  private pointerDown(e: FederatedPointerEvent) {
    this.glide = null;
    if (e.pointerType === 'touch') {
      this.cb.onHover?.(null);
      this.touch.down(e.pointerId, e.global.x, e.global.y);
      return;
    }
    if (e.button === 2 || e.button === 1) {
      this.cb.onHover?.(null);
      this.pan = { x: e.global.x, y: e.global.y };
      return;
    }
    this.press(this.tileAt(e.global));
  }

  /** Whether dragging from a tile does something with the tool in hand. By touch, only the selected building can be dragged. */
  private worksByDragging(t: { x: number; y: number }) {
    if (this.pointing || this.game.player === null) return false;
    const w = this.game.world;
    const id = w.occ[tileIndex(w, t.x, t.y)]!;
    return this.tool.kind === 'path' || this.tool.kind === 'demolish' || (this.tool.kind === 'inspect' && id !== NONE && id === this.selected && this.movable(id));
  }

  private press(t: { x: number; y: number }) {
    if (this.pointing) {
      this.game.point(t.x, t.y);
      this.cb.onPointed?.();
      return;
    }
    if (this.tool.kind === 'inspect') this.startMove(t.x, t.y);
    this.painting = this.tool.kind === 'path' || this.tool.kind === 'demolish';
    this.painted.clear();
    if (this.tool.kind === 'demolish') this.history?.begin();
    this.apply(t.x, t.y);
  }

  private pointerMove(e: FederatedPointerEvent) {
    if (e.pointerType === 'touch') {
      this.touch.move(e.pointerId, e.global.x, e.global.y);
      return;
    }
    if (this.pan) {
      this.camera.x += e.global.x - this.pan.x;
      this.camera.y += e.global.y - this.pan.y;
      this.pan = { x: e.global.x, y: e.global.y };
      return;
    }
    this.dragTo(e.global);
  }

  /** Tell the interface what is at a place on the screen. */
  private pointAt(at: { x: number; y: number }) {
    const t = this.tileAt(at);
    const w = this.game.world;
    const id = w.occ[tileIndex(w, t.x, t.y)]!;
    this.cb.onHover?.(id === NONE || this.moving ? null : { id, x: at.x, y: at.y });
  }

  private dragTo(at: { x: number; y: number }) {
    const t = this.tileAt(at);
    this.hover = t;
    this.pointAt(at);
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
    this.glide = null;
    const rect = this.app.canvas.getBoundingClientRect();
    this.zoom(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - rect.left, e.clientY - rect.top);
  }

  /** Make the map `by` times as big, leaving what is at (sx, sy) on the screen where it is. */
  private zoom(by: number, sx: number, sy: number) {
    const scale = Math.min(2.5, Math.max(0.35, this.camera.scale.x * by));
    const before = { x: (sx - this.camera.x) / this.camera.scale.x, y: (sy - this.camera.y) / this.camera.scale.y };
    this.camera.scale.set(scale);
    this.camera.position.set(sx - before.x * scale, sy - before.y * scale);
  }

  /** Movable: the player's own buildings, except that maypoles stay where they were built. */
  private movable(id: number) {
    const e = this.game.world.entities[id];
    return !!e && e.owner === this.game.player && isMovable(e.kind);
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
    const { player } = this.game;
    if (player === null || !m || !m.changed || !this.game.world.entities[m.id]) return;
    const t = this.moveTargetFor(m);
    this.game.submit({ type: 'move', player, id: m.id, x: t.x, y: t.y, rot: t.rot });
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
    // Whoever only watches can look at things, but not touch them.
    if (tool.kind === 'inspect' || player === null) {
      const id = w.occ[i]!;
      this.select(id === NONE ? null : id);
      this.cb.onSelect(this.selected);
      return;
    }
    if (this.painting) {
      // A multi-tile building counts once per stroke, however many of its tiles the drag crosses.
      const key = tool.kind === 'demolish' && w.occ[i] !== NONE ? `e${w.occ[i]}` : `t${i}`;
      if (this.painted.has(key)) return;
      this.painted.add(key);
    }
    switch (tool.kind) {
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
    const { game } = this;
    game.update(now);
    const w = game.world;
    const night = !isDaytime(w);
    // A networked game can swap in a new world object (rollback or resync), so check identity too.
    const rebuilt = this.drawnWorld !== w || this.drawnLayout !== w.layoutVersion;
    if (!this.scene || rebuilt || this.drawnVersion !== game.getVersion()) {
      this.scene = buildScene(w, night);
      this.drawnVersion = game.getVersion();
    }
    if (rebuilt) {
      this.routes = traceRoutes(w);
      this.ground.update(w, this.routes, this.scene.shadows);
      this.drawnLayout = w.layoutVersion;
      this.drawnWorld = w;
    }
    const clock = { now, lastHopAt: game.lastHopAt, hopMs: game.hopMs / Math.max(game.speed, 0.0001), paused: game.speed === 0 };
    const hogs = this.walkers.place(w, this.routes!.ways, clock);
    const cranes = this.cranes.place(w, this.scene.cranes, clock);
    const plans = this.drawPlans(w);
    this.drawMarks(w);

    this.goOn(now);
    const view = this.wrapView(w);
    this.drawLabels(w, view);
    this.ground.show(view, this.app.renderer, now);
    for (const layer of [this.marks, this.plans]) layer.layout(view);
    this.drawDusk(w, view);
    // The most important first, in case there is no time to paint them all in this frame.
    const { pictures, scene } = this;
    pictures.startFrame(now);
    this.floors.show(scene.floors, view, pictures);
    this.standing.show([...scene.standing, ...cranes, ...hogs.standing], view, pictures);
    this.shadows.show(hogs.shadows, view, pictures);
    this.ghosts.show(plans, view, pictures);
    this.lights.show(scene.lights, view, pictures);
    this.dreams.show(scene.dreams, view, pictures);
    // Now and then again though nothing has changed, so that no picture this world needs is thrown away.
    if (rebuilt || now - this.lookedAhead > KEEP_MS / 2) {
      pictures.paintAhead(comingUp(w, night));
      this.lookedAhead = now;
    }
  }

  /** Glide on to where `lookAt` said. */
  private goOn(now: number) {
    const g = this.glide;
    if (!g) return;
    const part = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 1 - Math.exp((g.at - now) / 90);
    this.camera.position.set(this.camera.x + g.x * part, this.camera.y + g.y * part);
    this.glide = part < 1 && Math.hypot(g.x, g.y) > 0.5 ? { x: g.x * (1 - part), y: g.y * (1 - part), at: now } : null;
  }

  /** The copy of a place on the map that is nearest to the middle of the screen. */
  private nearest(w: World, p: { x: number; y: number }) {
    const { camera, app } = this;
    const mid = toTile((app.screen.width / 2 - camera.x) / camera.scale.x, (app.screen.height / 2 - camera.y) / camera.scale.y);
    const t = toTile(p.x, p.y);
    return vertex(t.x + Math.round((mid.x - t.x) / w.width) * w.width, t.y + Math.round((mid.y - t.y) / w.height) * w.height);
  }

  /** Names over the burrows, and where players point. */
  private drawLabels(w: World, view: View) {
    const { people, pings, player } = this.game;
    if (!people) return;
    const s = this.camera.scale.x;
    const onScreen = (p: { x: number; y: number }) => ({ x: this.camera.x + p.x * s, y: this.camera.y + p.y * s });
    const names: Label[] = [];
    for (const e of w.entities) {
      if (e?.kind !== 'burrow') continue;
      const who = people[e.owner];
      const c = vertex(e.x + e.w / 2, e.y + e.h / 2);
      for (const copy of view.copies) names.push({ seat: e.owner, text: who ? who.name : `Seat ${e.owner + 1} · free`, here: who?.online || e.owner === player, ...onScreen({ x: c.x + copy.x, y: c.y + copy.y - BURROW_TOP }) });
    }
    this.labels.names(names, this.app.screen);
    this.labels.pings(
      pings.map((p) => ({
        seat: p.seat,
        text: p.seat === player ? 'You' : (people[p.seat]?.name ?? `Seat ${p.seat + 1}`),
        here: true,
        ...onScreen(this.nearest(w, centre(p.x, p.y))),
        go: () => this.lookAt(p.x, p.y),
      })),
      this.app.screen,
    );
  }

  /**
   * Keep the camera over the base copy of the map (shifting it by whole periods, which looks the same),
   * then work out what is in view and which copies of the map fill it.
   */
  private wrapView(w: World): View {
    const { camera, app } = this;
    const s = camera.scale.x;
    const local = (sx: number, sy: number) => ({ x: (sx - camera.x) / s, y: (sy - camera.y) / s });
    const middle = local(app.screen.width / 2, app.screen.height / 2);
    const mid = toTile(middle.x, middle.y);
    const kx = Math.floor(mid.x / w.width);
    const ky = Math.floor(mid.y / w.height);
    if (kx || ky) {
      const o = vertex(kx * w.width, ky * w.height);
      camera.position.set(camera.x + o.x * s, camera.y + o.y * s);
    }
    const { x: left, y: top } = local(0, 0);
    const { x: right, y: bottom } = local(app.screen.width, app.screen.height);
    const sight = { left, top, right, bottom };
    return { ...sight, copies: copiesIn(w, sight), density: s * app.renderer.resolution };
  }

  /** The tiles' outline, grown by `by` tiles all round, with rounded corners. */
  private outline(g: Graphics, x: number, y: number, ww = 1, hh = 1, by = 0) {
    return g.poly(rect(x - by, y - by, ww + by * 2, hh + by * 2, 0.14 + Math.max(0, by)).pts.flatMap(([u, v]) => { const p = vertex(u, v); return [p.x, p.y]; }));
  }

  /** What lies on the ground under everything: where to build, a ring around the selected thing, and the tile under the pointer. */
  private drawMarks(w: World) {
    const g = this.marks.g.clear();
    for (const [x, y] of this.hints) this.outline(g, x, y, 1, 1, -0.1).fill({ color: colours.selected, alpha: 0.65 }).stroke({ width: 2.4, color: INK, alpha: 0.7 });
    const e = this.selected === null ? undefined : w.entities[this.selected];
    if (e) {
      this.outline(g, e.x, e.y, e.w, e.h, 0.12).stroke({ width: 7.4, color: INK });
      this.outline(g, e.x, e.y, e.w, e.h, 0.12).stroke({ width: 4, color: colours.selected });
    }
    if (this.hover && !this.moving?.changed && (this.pointing || this.tool.kind === 'inspect')) this.outline(g, this.hover.x, this.hover.y, 1, 1, -0.04).stroke({ width: 2, color: INK, alpha: 0.55 });
  }

  /** Marks the tiles of everything planned (commands on their way, and what a click would do now), and returns its buildings. */
  private drawPlans(w: World): Placed[] {
    const g = this.plans.g.clear();
    const plans: Placed[] = [];
    for (const cmd of this.game.pending) plans.push(...this.plan(g, w, cmd, 0.5));
    const player = this.game.player;
    if (player === null || this.pointing) return plans;
    const { hover: h, tool } = this;
    if (this.moving?.changed && w.entities[this.moving.id]) plans.push(...this.plan(g, w, { type: 'move', player, id: this.moving.id, ...this.moveTarget() }, 0.75));
    else if (!h) return plans;
    else if (tool.kind === 'path') plans.push(...this.plan(g, w, { type: 'path', player, x: h.x, y: h.y, path: tool.path }, 0.75));
    else if (tool.kind === 'build') plans.push(...this.plan(g, w, { type: 'build', player, building: tool.building, x: h.x, y: h.y, rot: this.rot }, 0.75));
    else if (tool.kind === 'demolish') this.outline(g, h.x, h.y, 1, 1, -0.04).fill({ color: colours.bad, alpha: 0.3 }).stroke({ width: 2.6, color: colours.bad });
    return plans;
  }

  /** Marks the tiles of one command, red where it cannot go, and returns the building it would put there. */
  private plan(g: Graphics, w: World, cmd: Command, alpha: number): Placed[] {
    // A moving building may overlap its own current tiles.
    const moving = cmd.type === 'move' ? w.entities[cmd.id] : undefined;
    const ok = (x: number, y: number, needEmpty: boolean) => {
      const i = tileIndex(w, x, y);
      return w.owner[i] === cmd.player && (w.occ[i] === NONE || w.occ[i] === moving?.id) && (!needEmpty || w.path[i] === 0);
    };
    if (cmd.type === 'path') {
      if (cmd.path !== null && ok(cmd.x, cmd.y, false)) drawPathTile(g, cmd.x, cmd.y, cmd.path, this.waysWith(w, cmd.x, cmd.y, cmd.path), alpha);
      else this.outline(g, cmd.x, cmd.y, 1, 1, -0.05).fill({ color: colours.bad, alpha });
      return [];
    }
    const building = cmd.type === 'build' ? cmd.building : moving?.def;
    if (!building || (cmd.type !== 'build' && cmd.type !== 'move')) return [];
    const def = w.content.buildings.get(building);
    if (!def) return [];
    const { w: width, cells } = footprint(def, cmd.rot);
    let fits = true;
    cells.forEach((role, i) => {
      const [x, y] = [cmd.x + (i % width), cmd.y + Math.floor(i / width)];
      const good = ok(x, y, true);
      fits &&= good;
      this.outline(g, x, y, 1, 1, -0.05).fill({ color: !good ? colours.bad : role === 'in' ? colours.input : role === 'out' ? colours.output : colours.free, alpha });
    });
    if (def.takes) {
      // Which of its neighbours it takes goods from, and which it gives them to.
      const { from, to } = craneSides(w, { def: building, rot: cmd.rot });
      for (const [side, color] of [[from, colours.input], [to, colours.output]] as const)
        this.outline(g, cmd.x + DX[side], cmd.y + DY[side], 1, 1, -0.05).fill({ color, alpha: alpha * 0.8 });
    }
    const makes = (moving?.recipe && w.content.recipes.get(moving.recipe)?.output) || null;
    const parts = previewBuilding(w, building, cmd.x, cmd.y, cmd.rot, cmd.player, makes) ?? [];
    return parts.map((p) => ({ ...p, alpha, tint: fits ? 0xffffff : colours.badTint }));
  }

  /** The ways there would be through a tile if it had this path. */
  private waysWith(w: World, x: number, y: number, path: string) {
    const i = tileIndex(w, x, y);
    const key = `${i} ${path} ${w.layoutVersion}`;
    if (this.planned?.key !== key || this.planned.w !== w) {
      const paths = w.path.slice();
      paths[i] = w.content.pathIndex.get(path)! + 1;
      this.planned = { key, w, ways: traceRoutes({ ...w, path: paths }).ways[i]! };
    }
    return this.planned.ways;
  }

  /** Evening falls over the last hops of the day. The ground takes most of the dark, so what stands on it keeps its colour. */
  private drawDusk(w: World, { left, top, right, bottom }: View) {
    const rules = w.content.src.rules;
    const dark = Math.min(1, Math.max(0, (phaseOf(w) - (rules.hopsPerDay - 12)) / 12));
    for (const [g, night] of [[this.groundDusk, colours.nightGround], [this.dusk, colours.night]] as const) {
      g.clear();
      if (dark) g.rect(left, top, right - left, bottom - top).fill(mix(0xffffff, night, dark));
    }
  }
}
