// Load test: eight players in one world with over 500 groundhogs, all building, talking and pointing at once, over a
// slow connection. The backend's figures are for everything it did meanwhile. Reports how late commands arrive, how often pages rewind, and what the backend is asked to do.
// Usage: pnpm load [--seconds 60] [--hop 610] [--lag 60]   (needs `convex dev` running on this computer)
//   --hop  ms per hop, by default as in a normal world. Snapshots come once a day, so see one with --seconds 125, or
//          with a faster clock, though that also gives the computer that much more to do.
//   --lag  ms that every message takes each way, and up to half as much again.
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { fromFile, place, type LayoutFile } from '@groundhog/layouts';
import { advance, applyCommand, cycleLength, fromSnapshot, NONE, tileIndex, toSnapshot, type Command, type Scheduled, type World } from '@groundhog/sim';
import { ConvexHttpClient } from 'convex/browser';
import { ConvexReactClient } from 'convex/react';
import { getFunctionName, type FunctionReference } from 'convex/server';
import { api, internal } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import { contentOf, cycleHops, DEFAULT_HOP_MS, SNAPSHOT_MARGIN_MS, tickAt } from '../../convex/game';
import { pack } from '../../convex/snapshots';
import { measureClockOffset, NetGame } from '../../src/game/net-game.ts';

const SEATS = 8;
const GROUNDHOGS = 520;
const DIRS = [
  [1, 0, 1],
  [-1, 0, 3],
  [0, 1, 2],
  [0, -1, 0],
] as const;

const { values: args } = parseArgs({ options: { seconds: { type: 'string', default: '60' }, hop: { type: 'string', default: String(Math.round(DEFAULT_HOP_MS)) }, lag: { type: 'string', default: '60' } } });
const seconds = Number(args.seconds);
const hopMs = Number(args.hop);
const lag = isMainThread ? Number(args.lag) : (workerData as Page).lag;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const round = (n: number, digits = 0) => Number(n.toFixed(digits));
/** The value that a share `p` of them stay below. */
const at = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(values.length * p))] ?? NaN;

/** A connection on which every message, either way, arrives late but in order. */
class SlowSocket extends WebSocket {
  private out: Array<() => void> = [];
  private in: Array<() => void> = [];
  private later(queue: Array<() => void>, f: () => void) {
    queue.push(f);
    // Whichever timer comes first takes the oldest.
    setTimeout(() => queue.shift()!(), lag * (1 + Math.random() / 2));
  }
  override send(data: Parameters<WebSocket['send']>[0]) {
    this.later(this.out, () => this.readyState === WebSocket.OPEN && super.send(data));
  }
  override set onmessage(f: ((e: MessageEvent) => void) | null) {
    super.onmessage = f && ((e: MessageEvent) => this.later(this.in, () => f(e)));
  }
}

/** The eight-player layout that wins, with more groundhogs, and without what finishes one of its altars. */
function bigWorld() {
  const file = JSON.parse(readFileSync(new URL('../../../../packages/layouts/wins/8-seats.json', import.meta.url), 'utf8')) as LayoutFile;
  const content = contentOf(file);
  const { world } = place(content, fromFile(file));
  for (const p of world.players) p.money = 1e7;
  const homes = () => world.entities.filter((e) => e?.def === 'home').length;
  for (let y = 0; y < world.height; y++)
    for (let x = 0; x < world.width && homes() < GROUNDHOGS; x++) {
      const i = tileIndex(world, x, y);
      if (world.occ[i] !== NONE || world.path[i] || world.owner[i] === NONE) continue;
      const beside = DIRS.find(([dx, dy]) => world.path[tileIndex(world, x + dx, y + dy)]);
      if (beside) applyCommand(world, { type: 'build', player: world.owner[i]!, building: 'home', x, y, rot: beside[2] });
    }
  // A finished world takes no more commands.
  const start = toSnapshot(world);
  for (const shop of world.entities.filter((e) => e?.kind === 'workshop')) {
    const w = fromSnapshot(content, start);
    applyCommand(w, { type: 'demolish', player: shop!.owner, id: shop!.id });
    const after = toSnapshot(w);
    advance(w, [], w.tick + 3 * cycleLength(w));
    if (w.completedAt === null) return { world: fromSnapshot(content, after), homes: homes() };
  }
  throw new Error('every variation finishes the world');
}

/** What of a log entry matters here. Entries of other kinds lack most of it. */
interface Completion {
  kind: string;
  identifier: string;
  cachedResult: boolean;
  /** In seconds. */
  executionTime: number;
  error: string | null;
  usageStats: { databaseReadBytes: number; databaseWriteBytes: number };
}

interface Usage {
  runs: number;
  cached: number;
  failed: number;
  readKB: number;
  writtenKB: number;
  ms: number[];
}

/** What a local backend says its functions did, from its own log. */
class Meter {
  private cursor = 0;
  byFunction = new Map<string, Usage>();
  constructor(private url: string, private key: string) {}
  async read(count = true) {
    for (let more = true; more; ) {
      // It waits for news, so give up soon.
      const reply = await fetch(`${this.url}/api/stream_function_logs?cursor=${this.cursor}`, { headers: { Authorization: `Convex ${this.key}` }, signal: AbortSignal.timeout(1500) }).catch(() => null);
      if (!reply) return;
      const { entries, newCursor } = (await reply.json()) as { entries: Completion[]; newCursor: number };
      this.cursor = newCursor;
      more = entries.length > 0;
      if (!count) continue;
      for (const e of entries) {
        if (e.kind !== 'Completion') continue;
        const u = this.byFunction.get(e.identifier) ?? { runs: 0, cached: 0, failed: 0, readKB: 0, writtenKB: 0, ms: [] };
        this.byFunction.set(e.identifier, u);
        u.runs++;
        if (e.cachedResult) u.cached++;
        else u.ms.push(e.executionTime * 1000);
        if (e.error) u.failed++;
        u.readKB += e.usageStats.databaseReadBytes / 1024;
        u.writtenKB += e.usageStats.databaseWriteBytes / 1024;
      }
    }
  }
}

/** Somebody who never stops building: a stretch of road, a hole beside it, then away with it all again. */
async function build(game: NetGame, until: number, report: { sent: number }) {
  const seat = game.player!;
  const send = async (cmd: Command) => {
    game.submit(cmd);
    report.sent++;
    // About as fast as a drag of the mouse lays them.
    await sleep(60 + Math.random() * 60);
  };
  const empty = (w: World, x: number, y: number) => {
    const i = tileIndex(w, x, y);
    return w.owner[i] === seat && w.occ[i] === NONE && !w.path[i];
  };
  while (Date.now() < until) {
    const w = game.world;
    const x = Math.floor(Math.random() * w.width);
    const y = Math.floor(Math.random() * w.height);
    const road = [0, 1, 2, 3, 4, 5].map((k) => [(x + k) % w.width, y] as const);
    if (!road.every(([tx, ty]) => empty(w, tx, ty)) || !empty(w, x, (y + 1) % w.height)) {
      await sleep(1);
      continue;
    }
    for (const [tx, ty] of road) await send({ type: 'path', player: seat, x: tx, y: ty, path: 'dirt' });
    await send({ type: 'build', player: seat, building: 'home', x, y: (y + 1) % w.height, rot: 0 });
    game.point(x, y);
    await sleep(3000 + Math.random() * 3000);
    const hole = game.world.occ[tileIndex(game.world, x, (y + 1) % w.height)]!;
    if (hole !== NONE) await send({ type: 'demolish', player: seat, id: hole });
    for (const [tx, ty] of road) await send({ type: 'path', player: seat, x: tx, y: ty, path: null });
    await sleep(1000 + Math.random() * 2000);
  }
}

/** One player's page, in a thread of its own as it would have a computer of its own. */
interface Page {
  seat: number;
  sessionId: string;
  url: string;
  worldId: Id<'worlds'>;
  hopMs: number;
  lag: number;
}

interface PageReport {
  sent: number;
  /** How long each command took to be accepted, in ms. */
  accepted: number[];
  /** How long before its tick each command reached this page, in ms. Below 0, the page has to rewind. */
  early: number[];
  /** How long each turn of work took, in ms. */
  work: number[];
  rewinds: number;
  resyncs: number;
  problems: string[];
  /** State hashes by tick. */
  hashes: Array<[tick: number, hash: number]>;
}

const heard = (from: Worker | NonNullable<typeof parentPort>) => new Promise<unknown>((done) => from.once('message', done));

async function page({ seat, sessionId, url, worldId }: Page) {
  const client = new ConvexReactClient(url, { webSocketConstructor: SlowSocket, logger: false });
  const report: PageReport = { sent: 0, accepted: [], early: [], work: [], rewinds: 0, resyncs: 0, problems: [], hashes: [] };
  const timed = <T>(f: () => T) => {
    const t = performance.now();
    const result = f();
    report.work.push(performance.now() - t);
    return result;
  };
  const calls = client as unknown as { mutation: (f: FunctionReference<'mutation'>, a: object) => Promise<unknown> };
  const mutate = calls.mutation.bind(client);
  calls.mutation = async (f, a) => {
    const t = performance.now();
    const result = await mutate(f, a);
    if (getFunctionName(f) === 'commands:submit') report.accepted.push(performance.now() - t);
    return result;
  };

  const clockOffset = await measureClockOffset(client);
  const snapshot = (await client.query(api.snapshots.latest, { worldId, packed: true }))!;
  const info = (await client.query(api.worlds.get, { worldId }))!;
  const game = new NetGame({ client, worldId, sessionId, seat, world: info, snapshot, clockOffset });
  const inner = game as unknown as { receive: (rows: readonly Scheduled[]) => void; seen: Set<string> };
  const receive = inner.receive.bind(game);
  inner.receive = (rows) => {
    const now = Date.now() + clockOffset;
    for (const r of rows) if (game.upToDate && !inner.seen.has(`${r.tick}:${r.seq}`)) report.early.push(info.startedAt + r.tick * info.hopMs - now);
    timed(() => receive(rows));
  };
  setInterval(() => {
    timed(() => game.update(performance.now()));
    if (game.status && !report.problems.includes(game.status)) report.problems.push(game.status);
  }, 16);
  const here = () => void client.mutation(api.seats.visit, { worldId, sessionId });
  here();
  setInterval(here, 30_000);
  while (!game.upToDate) await sleep(50);

  parentPort!.postMessage('ready');
  const until = (await heard(parentPort!)) as number;
  report.work = [];
  const talk = async () => {
    // Everybody says something every 20 seconds, but not all at once.
    await sleep((seat / SEATS) * 20_000);
    for (let n = 1; Date.now() < until; n++) {
      await client.mutation(api.chat.say, { worldId, sessionId, text: `Message ${n} of somebody with a lot to say about roads` });
      await sleep(20_000);
    }
  };
  await Promise.all([build(game, until, report), Promise.race([talk(), sleep(until - Date.now())])]);
  // Long enough for the last commands to arrive everywhere.
  await sleep(4000);
  for (let tick = Math.floor(game.world.tick / 16) * 16 - 16, k = 0; k < 4; tick -= 16, k++) {
    const hash = game.hashAt(tick);
    if (hash !== null) report.hashes.push([tick, hash]);
  }
  parentPort!.postMessage({ ...report, rewinds: game.rollbacks, resyncs: game.resyncs });
}

export async function main(script: string) {
  if (!isMainThread) return await page(workerData as Page);
  const config = JSON.parse(readFileSync(new URL('../../.convex/local/default/config.json', import.meta.url), 'utf8')) as { ports: { cloud: number }; adminKey: string };
  const url = `http://127.0.0.1:${config.ports.cloud}`;
  const guest = new ConvexHttpClient(url, { logger: false });
  const admin = new ConvexHttpClient(url, { logger: false });
  (admin as unknown as { setAdminAuth: (key: string) => void }).setAdminAuth(config.adminKey);
  // As an admin, a client may call internal functions too, though its types don't know it.
  const query = <F extends FunctionReference<'query', 'internal'>>(f: F, a: F['_args']): Promise<F['_returnType']> => admin.query(f as never, a);
  const mutation = <F extends FunctionReference<'mutation', 'internal'>>(f: F, a: F['_args']): Promise<F['_returnType']> => admin.mutation(f as never, a);

  const { world: big, homes } = bigWorld();
  const worldId = await guest.mutation(api.worlds.create, { name: 'Load test', seats: SEATS, hopMs });
  const pages = Array.from({ length: SEATS }, (_, seat): Page => ({ seat, sessionId: crypto.randomUUID(), url, worldId, hopMs, lag }));
  for (const { sessionId, seat } of pages) await guest.mutation(api.worlds.join, { worldId, sessionId, name: `Player ${seat + 1}`, seat });

  // A first command makes the backend expect a snapshot; the big world is handed in as that one.
  await guest.mutation(api.commands.submit, { worldId, sessionId: pages[0]!.sessionId, cmd: { type: 'demolish', id: 0 } });
  await sleep(1000);
  const { world: row } = (await query(internal.snapshots.loadForAdvance, { worldId }))!;
  advance(big, [], Math.max(big.tick, tickAt(row, Date.now())));
  const first = pack(big);
  await mutation(internal.snapshots.save, { worldId, due: row.snapshotDue!, snapshot: { ...first, completedAt: null, completesAt: null, recheckFrom: first.tick, recent: 0 } });

  const workers = pages.map((workerData) => new Worker(script, { workerData }));
  await Promise.all(workers.map(heard));
  const meter = new Meter(url, config.adminKey);
  await meter.read(false);
  const started = Date.now();
  const until = started + seconds * 1000;
  const reports = Promise.all(workers.map((w) => heard(w) as Promise<PageReport>));
  for (const w of workers) w.postMessage(until);
  while (Date.now() < until) await meter.read();
  const ran = (Date.now() - started) / 1000;
  const all = await reports;
  await meter.read();

  const early = all.flatMap((r) => r.early);
  const accepted = all.flatMap((r) => r.accepted);
  const work = all.flatMap((r) => r.work);
  const sent = all.reduce((n, r) => n + r.sent, 0);
  // Threads don't stop on the same hop: compare those that all of them have.
  const ticks = all[0]!.hashes.map(([tick]) => tick).filter((tick) => all.every((r) => r.hashes.some(([t]) => t === tick)));
  const agree = ticks.length > 0 && ticks.every((tick) => new Set(all.map((r) => r.hashes.find(([t]) => t === tick)![1])).size === 1);
  const total = { runs: 0, readKB: 0, writtenKB: 0 };
  const functions = [...meter.byFunction].sort(([, a], [, b]) => b.runs - a.runs).map(([name, u]) => {
    total.runs += u.runs;
    total.readKB += u.readKB;
    total.writtenKB += u.writtenKB;
    return { name, runs: u.runs, cached: u.cached, failed: u.failed, readKB: round(u.readKB), writtenKB: round(u.writtenKB), 'ms (median)': round(at(u.ms, 0.5), 1), 'ms (worst)': round(at(u.ms, 1), 1) };
  });
  const due = until > row.startedAt + cycleHops(row) * hopMs + SNAPSHOT_MARGIN_MS + 5000;
  const snapshot = (await guest.query(api.snapshots.latestHash, { worldId }))!.tick > first.tick;
  const resyncs = all.reduce((n, r) => n + r.resyncs, 0);
  const failed = functions.reduce((n, f) => n + f.failed, 0);
  const problems = [...new Set(all.flatMap((r) => r.problems))];
  console.table(functions);
  console.log(
    JSON.stringify(
      {
        world: { groundhogs: homes, walkers: big.walkers.length, snapshotKB: round(first.data.length / 1024) },
        ran: { seconds: round(ran), hopMs, lag, commands: sent, commandsPerSecond: round(sent / ran, 1) },
        accepted: { medianMs: round(at(accepted, 0.5)), p95Ms: round(at(accepted, 0.95)) },
        arrival: { medianMsEarly: round(at(early, 0.5)), slowest5PercentMsEarly: round(at(early, 0.05)), latePercent: round((100 * early.filter((ms) => ms < 0).length) / early.length, 1) },
        rewindsPerPageAMinute: round((all.reduce((n, r) => n + r.rewinds, 0) / SEATS / ran) * 60, 1),
        workMs: { p99: round(at(work, 0.99), 1), p999: round(at(work, 0.999), 1), worst: round(at(work, 1), 1), over50msPerPageAMinute: round((work.filter((ms) => ms > 50).length / SEATS / ran) * 60, 1) },
        backend: { calls: total.runs, callsPerCommand: round(total.runs / sent, 1), readMB: round(total.readKB / 1024, 1), writtenMB: round(total.writtenKB / 1024, 1), failed },
        tookSnapshot: snapshot,
        resyncs,
        sameStateEverywhere: agree,
        problems,
      },
      null,
      2,
    ),
  );
  process.exitCode = !agree || resyncs || failed || problems.length || (due && !snapshot) ? 1 : 0;
}
