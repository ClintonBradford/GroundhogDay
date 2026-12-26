/// <reference types="vite/client" />
import authTest from '@convex-dev/auth/test';
import { componentsGeneric, mutationGeneric, type FunctionReference } from 'convex/server';
import { v } from 'convex/values';
import { convexTest } from 'convex-test';
import { vi } from 'vitest';
import { api } from '../../convex/_generated/api';
import type { Id } from '../../convex/_generated/dataModel';
import schema from '../../convex/schema';

const modules = import.meta.glob(['../../convex/**/*.ts', '../../convex/_generated/*.js']);

/** Added to the real auth component, so that tests can start a session without going through Discord. */
const startSession = mutationGeneric({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => await ctx.db.insert('sessions', { userId, component: 'authDiscord' }),
});

/** A fresh backend. Time is faked, starting at a fixed moment, so tests can cross day boundaries. */
export function backend() {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  const t = convexTest(schema, modules);
  t.registerComponent('auth', authTest.schema, {
    ...authTest.modules,
    '../component/testing.ts': async () => ({ startSession }),
  });
  return t;
}

export type Backend = ReturnType<typeof backend>;

/** Let people play without signing in, as on test deployments: for tests that aren't about who somebody is. */
export const allowGuests = () => vi.stubEnv('ANONYMOUS_WORLDS', 'allow');

/** Undo `backend` and any stubbed environment variables; call it after each test. */
export function restore() {
  vi.useRealTimers();
  vi.unstubAllEnvs();
}

/** Create a user and act as them. */
export async function signIn(t: Backend, name = 'Alice') {
  const { auth } = componentsGeneric() as unknown as { auth: { testing: { startSession: FunctionReference<'mutation', 'internal'> } } };
  const { userId, sessionId } = await t.run(async (ctx) => {
    const userId = await ctx.db.insert('users', { name });
    const sessionId: string = await ctx.runMutation(auth.testing.startSession, { userId });
    return { userId, sessionId };
  });
  return { userId, as: t.withIdentity({ subject: sessionId }) };
}

/** A world made by a signed-in player, with nobody in it yet. */
export async function newWorld(t: Backend, args: { seats?: number; listed?: boolean } = {}): Promise<Id<'worlds'>> {
  const { as } = await signIn(t);
  return await as.mutation(api.worlds.create, { name: 'Test world', seats: 2, ...args });
}

/** The message of the ConvexError a call is refused with. Anything else, including success, fails the test. */
export async function refusal(call: Promise<unknown>): Promise<string> {
  try {
    await call;
  } catch (e) {
    const data = (e as { data?: unknown }).data;
    if (typeof data === 'string') return data;
    throw e;
  }
  throw new Error('expected the call to be refused, but it succeeded');
}
