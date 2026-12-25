# The web image: the TanStack Start server on :8000. The game's backend is Convex cloud;
# CI pushes the functions to the environment's Convex deployment first and passes that
# deployment's URL in as VITE_CONVEX_URL, which Vite bakes into the client. Each image tag
# (:main-<date>-<time>-<sha>, :vX.Y.Z, :pr-<n>-<sha>) is built separately, so each carries its own URL.
#
#   docker build --build-arg VITE_CONVEX_URL=https://<deployment>.convex.cloud .
#
# With --build-arg STORYBOOK=1 it also serves Storybook at /storybook/, as dev and previews do.

# Base images are written out in each FROM (tag@digest), not in ARGs, so that Dependabot
# can keep them current. pnpm's version comes from package.json's packageManager.

# ---- build: client and server bundles ---------------------------------------------------
# Runs on the build host's arch: the bundles are arch-independent.
FROM --platform=$BUILDPLATFORM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS build
ENV CI=true
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
RUN npm install -g "$(node -p 'require("./package.json").packageManager.split("+")[0]')"
COPY apps/web/package.json apps/web/
COPY packages/content/package.json packages/content/
COPY packages/sim/package.json packages/sim/
RUN --mount=type=cache,id=groundhog-pnpm-build,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store
COPY apps/web apps/web
COPY packages packages
ARG VITE_CONVEX_URL
RUN test -n "$VITE_CONVEX_URL" || { echo "build with --build-arg VITE_CONVEX_URL=<Convex deployment URL>" >&2; exit 1; } \
 && VITE_CONVEX_URL="$VITE_CONVEX_URL" pnpm --filter @groundhog/web build
ARG STORYBOOK=
RUN if [ -n "$STORYBOOK" ]; then pnpm --filter @groundhog/web build:storybook; fi

# ---- deps: runtime node_modules, for the target arch -----------------------------------
# The server bundle leaves React, TanStack, Convex's client and Pixi as imports.
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS deps
ARG TARGETARCH
ENV CI=true
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g "$(node -p 'require("./package.json").packageManager.split("+")[0]')"
COPY apps/web/package.json apps/web/
COPY packages/content/package.json packages/content/
COPY packages/sim/package.json packages/sim/
RUN --mount=type=cache,id=groundhog-pnpm-${TARGETARCH},target=/pnpm-store \
    pnpm install --frozen-lockfile --prod --filter "@groundhog/web" --store-dir /pnpm-store

# ---- web ------------------------------------------------------------------------------
FROM node:24-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS web
ENV NODE_ENV=production PORT=8000
COPY --from=deps /app /app
COPY --from=build /src/apps/web/dist /app/apps/web/dist
COPY apps/web/server.mjs /app/apps/web/
WORKDIR /app/apps/web
# uid 1000 ("node"): the chart's default podSecurityContext.
USER 1000
EXPOSE 8000
CMD ["node", "server.mjs"]
