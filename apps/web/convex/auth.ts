import { setupConvexAuth } from '@convex-dev/auth/server';
import { setupDiscord } from '@convex-dev/auth/methods/discord/server';
import { components, internal } from './_generated/api';
import { env } from './_generated/server';

/** The web app's origin, which sign-in returns to. Set SITE_URL on every deployment but local development. */
const SITE_URL = env.SITE_URL ?? 'http://localhost:3000';

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

export const { startSignInWithDiscord, completeSignInWithDiscord } = setupDiscord(auth, {
  component: components.authDiscord,
  allowedRedirectOrigins: [SITE_URL],
}).attachUserCallbacks({ createUser: internal.users.createUser, onSignIn: internal.users.onSignIn });
