# syntax=docker/dockerfile:1
#
# The web image: the TanStack Start server on :8000. The game's backend is Convex cloud;
# CI pushes the functions to the environment's Convex deployment first and passes that
# deployment's URL in as VITE_CONVEX_URL, which Vite bakes into the client. Each image tag
# (:main, :X.Y.Z, :pr-<n>-<sha8>) is built separately, so each carries its own URL.
#
#   docker build --build-arg VITE_CONVEX_URL=https://<deployment>.convex.cloud .

# node:24-bookworm-slim (multi-arch index, pinned 2026-12-21)
ARG NODE_IMAGE=node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
ARG PNPM_VERSION=12.30.1

# ---- build: client and server bundles ---------------------------------------------------
# Runs on the build host's arch: the bundles are arch-independent.
FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
ARG PNPM_VERSION
ENV CI=true
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /src
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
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

# ---- deps: runtime node_modules, for the target arch -----------------------------------
# The server bundle leaves React, TanStack, Convex's client and Pixi as imports.
FROM ${NODE_IMAGE} AS deps
ARG PNPM_VERSION
ARG TARGETARCH
ENV CI=true
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/content/package.json packages/content/
COPY packages/sim/package.json packages/sim/
RUN --mount=type=cache,id=groundhog-pnpm-${TARGETARCH},target=/pnpm-store \
    pnpm install --frozen-lockfile --prod --filter "@groundhog/web" --store-dir /pnpm-store

# ---- web ------------------------------------------------------------------------------
FROM ${NODE_IMAGE} AS web
ENV NODE_ENV=production PORT=8000
COPY --from=deps /app /app
COPY --from=build /src/apps/web/dist /app/apps/web/dist
COPY apps/web/server.mjs /app/apps/web/
WORKDIR /app/apps/web
# uid 1000 ("node"): the chart's default podSecurityContext.
USER 1000
EXPOSE 8000
CMD ["node", "server.mjs"]
