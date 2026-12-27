/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as chat from "../chat.js";
import type * as cleanup from "../cleanup.js";
import type * as commands from "../commands.js";
import type * as crons from "../crons.js";
import type * as game from "../game.js";
import type * as limits from "../limits.js";
import type * as schedule from "../schedule.js";
import type * as seats from "../seats.js";
import type * as snapshots from "../snapshots.js";
import type * as users from "../users.js";
import type * as validators from "../validators.js";
import type * as worlds from "../worlds.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  chat: typeof chat;
  cleanup: typeof cleanup;
  commands: typeof commands;
  crons: typeof crons;
  game: typeof game;
  limits: typeof limits;
  schedule: typeof schedule;
  seats: typeof seats;
  snapshots: typeof snapshots;
  users: typeof users;
  validators: typeof validators;
  worlds: typeof worlds;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authDiscord: import("@convex-dev/auth/components/discord/_generated/component.js").ComponentApi<"authDiscord">;
};
