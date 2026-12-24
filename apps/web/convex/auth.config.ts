import type { AuthConfig } from 'convex/server';
import { convexAuthProvider } from '@convex-dev/auth/server';

/** Accept the access tokens Convex Auth issues; the deployment signs them itself, so there are no keys to set. */
export default { providers: [convexAuthProvider()] } satisfies AuthConfig;
