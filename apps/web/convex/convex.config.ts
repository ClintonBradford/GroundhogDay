import { defineApp } from 'convex/server';
import { v } from 'convex/values';
import auth from '@convex-dev/auth/convex.config.js';
import authDiscord from '@convex-dev/auth/components/discord/convex.config.js';

const app = defineApp({
  env: {
    /** The Discord application's OAuth2 client id and secret (docs/DEPLOY.md, Sign-in). */
    AUTH_DISCORD_CLIENT_ID: v.string(),
    AUTH_DISCORD_CLIENT_SECRET: v.string(),
    /** Origin of the web app, which Discord sign-in returns to. Defaults to the local dev server (auth.ts). */
    SITE_URL: v.optional(v.string()),
    /**
     * `allow` marks a test deployment: anyone can create worlds without signing in, and with a fast clock.
     * For where Discord sign-in can't work (PR previews, whose callback URL Discord doesn't know) and where
     * browser smoke tests run. Never set it on live.
     */
    ANONYMOUS_WORLDS: v.optional(v.literal('allow')),
  },
});

app.use(auth);

// Discord's redirect URI is this deployment's CONVEX_SITE_URL plus the prefix and /callback, e.g.
// https://adamant-echidna-444.convex.site/oauth/discord/callback
app.use(authDiscord, {
  httpPrefix: '/oauth/discord',
  env: {
    CLIENT_ID: app.env.AUTH_DISCORD_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_DISCORD_CLIENT_SECRET,
  },
});

export default app;
