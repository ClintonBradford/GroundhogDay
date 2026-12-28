import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { storedCommand } from './validators';

export default defineSchema({
  /** A signed-in person (Convex Auth keeps their Discord account; this row is the app's own). */
  users: defineTable({
    /** Discord display name, as of their last sign-in. */
    name: v.string(),
  }),

  /** A shared world. Its clock: tick = floor((now - startedAt) / hopMs). */
  worlds: defineTable({
    name: v.string(),
    seed: v.number(),
    width: v.number(),
    height: v.number(),
    /** Burrow centres, one per seat. */
    seats: v.array(v.object({ x: v.number(), y: v.number() })),
    /** Id of the content it runs on, for good (`contentOf` in game.ts); unset on worlds from before this was recorded. */
    content: v.optional(v.string()),
    startedAt: v.number(),
    hopMs: v.number(),
    /** Tick on which the last altar was filled, once an authoritative snapshot shows it. */
    completedAt: v.optional(v.number()),
    /**
     * Tick on which the last altar will fill if nothing changes, predicted by the latest snapshot by
     * fast-forwarding (unset: not within the prediction horizon, or a later command may change it). Lets the lobby show completion without
     * the server simulating a quiet world.
     */
    completesAt: v.optional(v.number()),
    /** The SIM_RULES that predicted it: under any others it doesn't count (`completionTick` in game.ts). */
    predictedBy: v.optional(v.number()),
    /** Run time of the one pending snapshot job, or unset when none is pending (schedule.ts). */
    snapshotDue: v.optional(v.number()),
    /** Last command or visit, refreshed at most hourly. Worlds quiet for WORLD_TTL_MS are deleted. */
    lastActiveAt: v.optional(v.number()),
    /** Who created it, when they were signed in. */
    createdBy: v.optional(v.id('users')),
    /**
     * Who sits in it, in seat order, and when they were last here, refreshed at most hourly. Kept here because a
     * player's own row changes with every command, which would send every open lobby and page its lists again.
     * Unset on worlds where nobody has sat down since this was added (`rosterOf` in seats.ts).
     */
    roster: v.optional(
      v.array(
        v.object({
          seat: v.number(),
          name: v.string(),
          seenAt: v.number(),
          /** They have the world open now. Written only when that changes (`visit` and `away` in seats.ts). */
          online: v.optional(v.boolean()),
        }),
      ),
    ),
    /** What its players have said to each other, once somebody has. Only players are told this id, and it is all it takes to read it. */
    chatId: v.optional(v.id('chats')),
    /** Shown to everyone in the lobby. Otherwise only people given its link can find it. */
    listed: v.optional(v.boolean()),
    /** Legacy: what came before `roster`, the old shared command counter and idle flag, left on older worlds. */
    playerNames: v.optional(v.array(v.string())),
    nextSeq: v.optional(v.number()),
    snapshotsIdle: v.optional(v.boolean()),
  })
    .index('by_creator', ['createdBy'])
    .index('by_listed', ['listed'])
    .index('by_last_active', ['lastActiveAt']),

  /**
   * One of a world's seats, from when somebody first sits in it. It belongs to an account or, where guests may play
   * and on seats from before accounts, to a random token kept in the browser; to neither once its player has left.
   */
  players: defineTable({
    worldId: v.id('worlds'),
    seat: v.number(),
    name: v.string(),
    userId: v.optional(v.id('users')),
    sessionId: v.optional(v.string()),
    /** This seat's next command sequence number (see SEQ_SPAN in game.ts). */
    nextSeq: v.optional(v.number()),
    /** What was left of its command allowance at `tokensAt` (limits.ts); unset until they first use it. */
    tokens: v.optional(v.number()),
    tokensAt: v.optional(v.number()),
    /** The same for messages and pings (`speak` in limits.ts). */
    words: v.optional(v.number()),
    wordsAt: v.optional(v.number()),
    /** When their page last said that it is open, and when the one pending check on that runs (seats.ts). */
    hereAt: v.optional(v.number()),
    awayDue: v.optional(v.number()),
  })
    .index('by_world', ['worldId', 'seat'])
    .index('by_user', ['userId', 'worldId'])
    .index('by_session', ['sessionId', 'worldId']),

  /** The latest messages of one world, oldest first: few and short, so one document holds them (chat.ts). */
  chats: defineTable({
    messages: v.array(
      v.object({
        /** Counts up from 1 in each world. */
        n: v.number(),
        seat: v.number(),
        /** What the player was called then: somebody else may have the seat now. */
        name: v.string(),
        text: v.string(),
        at: v.number(),
      }),
    ),
  }),

  /** The last place on the map that each seat's player pointed at. */
  pings: defineTable({
    worldId: v.id('worlds'),
    seat: v.number(),
    x: v.number(),
    y: v.number(),
    at: v.number(),
  }).index('by_world', ['worldId', 'seat']),

  /**
   * The command log: every client replays it in (tick, seq) order, seq ordering commands within a tick.
   * Commands older than the oldest kept snapshot are pruned.
   */
  commands: defineTable({
    worldId: v.id('worlds'),
    seq: v.number(),
    tick: v.number(),
    cmd: storedCommand,
  })
    .index('by_world_tick', ['worldId', 'tick', 'seq']),

  /**
   * Authoritative world state at a cycle boundary, covering every command with tick < snapshot tick. The state
   * itself is several KB and rarely needed, so it is a document of its own: reading a snapshot's tick and hash
   * doesn't read it.
   */
  snapshots: defineTable({
    worldId: v.id('worlds'),
    tick: v.number(),
    hash: v.number(),
    dataId: v.optional(v.id('snapshotData')),
    /** Legacy: the state itself, on snapshots from before `dataId`. */
    data: v.optional(v.string()),
  }).index('by_world_tick', ['worldId', 'tick']),

  /**
   * A snapshot's state, as `packSnapshot` in @groundhog/sim writes it; ones from before that are a plain Snapshot's
   * JSON. Created and deleted with its row in `snapshots`.
   */
  snapshotData: defineTable({ data: v.string() }),
});
