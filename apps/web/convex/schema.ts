import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { storedCommand } from './validators';

export default defineSchema({
  /** A shared world. Its clock: tick = floor((now - startedAt) / hopMs). */
  worlds: defineTable({
    name: v.string(),
    seed: v.number(),
    width: v.number(),
    height: v.number(),
    /** Burrow centres, one per seat. */
    seats: v.array(v.object({ x: v.number(), y: v.number() })),
    startedAt: v.number(),
    hopMs: v.number(),
    /** Next command sequence number. Read and bumped by every submit, so commands are totally ordered. */
    nextSeq: v.number(),
    /** Tick on which the last altar was filled, once the authoritative snapshot shows it. */
    completedAt: v.optional(v.number()),
  }),

  /** A person sitting in one of a world's seats. Identified by a random session token kept in the browser. */
  players: defineTable({
    worldId: v.id('worlds'),
    seat: v.number(),
    name: v.string(),
    sessionId: v.string(),
  })
    .index('by_world', ['worldId', 'seat'])
    .index('by_session', ['sessionId', 'worldId']),

  /** The command log: every client replays it in (tick, seq) order. */
  commands: defineTable({
    worldId: v.id('worlds'),
    seq: v.number(),
    tick: v.number(),
    cmd: storedCommand,
  }).index('by_world_tick', ['worldId', 'tick', 'seq']),

  /** Authoritative world state at a cycle boundary, covering every command with tick < snapshot tick. */
  snapshots: defineTable({
    worldId: v.id('worlds'),
    tick: v.number(),
    hash: v.number(),
    /** JSON of @groundhog/sim's Snapshot. */
    data: v.string(),
  }).index('by_world_tick', ['worldId', 'tick']),
});
