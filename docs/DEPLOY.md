# Deploying

GroundhogDay runs as one container per environment on the home k3s cluster (Raspberry Pi
4, arm64), deployed by Argo CD from `kubernetes-apps` with its `container-deploy` chart. The
game's backend is Convex cloud: each environment has its own Convex deployment, and its URL
is baked into that environment's image.

| | live | dev | PR preview |
| --- | --- | --- | --- |
| Trigger | tag `v1.2.3` or `1.2.3` | push to `main` | PR labelled `preview` |
| Image | `ghcr.io/bradford-home/groundhogday:1.2.3` | `:main` (pinned by digest) | `:pr-<n>-<head sha8>` |
| Convex | project's production deployment | dev deployment | preview deployment `pr-<n>` |
| GitHub secret | `CONVEX_DEPLOY_KEY_LIVE` | `CONVEX_DEPLOY_KEY_DEV` | `CONVEX_DEPLOY_KEY_PREVIEW` |
| URL | groundhogday.clintonbradford.com | groundhogday.dev.clintonbradford.com | groundhogday-&lt;n&gt;.pr.clintonbradford.com |

## How a build goes

`.github/workflows/ci.yml` tests every push and PR. For the three triggers above it then:

1. picks the Convex deploy key for the event, and has `docker/metadata-action` work out
   the image tag and the OCI labels (source, revision, version, created, licenses);
2. runs `convex deploy` with that key (typechecked), which pushes the functions and schema
   and reports the deployment's URL;
3. builds the `Dockerfile` for `linux/amd64` and `linux/arm64` with `VITE_CONVEX_URL` set
   to that URL, and pushes one multi-arch image to ghcr.io. The Pis pull the arm64 variant;
   Intel and AMD machines pull amd64.

Argo CD Image Updater then moves dev to the new `:main` and live to the highest release
tag; the pull-request generator deploys each labelled PR's image. Releasing is:

```bash
git tag v0.1.0 && git push origin v0.1.0
```

Things to know:

- **Dependencies are pinned for Dependabot.** Actions are pinned by commit SHA with the
  version in a comment, and the base image by `tag@digest` in each `FROM`.
  `.github/dependabot.yml` updates them weekly, along with npm. Node's major stays with
  `devEngines` (^24), and pnpm's version comes from `packageManager`.
- **Functions go out before the image.** For a few minutes the old image talks to the new
  functions, so schema and function changes must accept the previous client (add fields
  as optional, keep old mutations until the next release).
- **Live runs `:main` until the first release**, and that image points at the dev Convex
  deployment. Tag a release before sharing the live URL.
- **Preview deployments expire** 5 days after creation on Convex's free plan (14 on paid).
  A preview older than that shows a dead backend until the PR is pushed again, which
  recreates it empty.
- PRs from forks never build: they get no secrets and cannot push packages.

## One-time setup

1. **Repository.** The chart takes the app's repo, images and `kubernetes-apps` from one
   GitHub owner, `bradford-home`, and requires the repo name to equal `app.name`. Transfer
   this repo to `bradford-home/groundhogday` (GitHub ignores case, so `GroundhogDay` also
   works). The workflow pushes images under whatever owner runs it.
2. **Convex.** In the Convex dashboard, create a project for the game. Then add these
   repository secrets:
   - `CONVEX_DEPLOY_KEY_LIVE`: a production deploy key from the project's settings.
   - `CONVEX_DEPLOY_KEY_DEV`: a deploy key for a long-lived deployment the dev environment
     owns. The simplest is a second project (e.g. `groundhogday-dev`) and its production
     deploy key. That way dev's worlds never mix with live's.
   - `CONVEX_DEPLOY_KEY_PREVIEW`: a preview deploy key from the live project's settings.
3. **Cluster.** From `kubernetes-apps`:

   ```bash
   scripts/render-app.sh ../../GroundhogDay/values.yaml
   ```

   Commit the rendered `apps/misc/apps/groundhogday`. The app has no secrets of its own, so
   no 1Password items are needed beyond the shared `ghcr-pull`.
4. **First images.** Push to `main` (dev), then tag a release (live).

## Building and running locally

```bash
pnpm --filter @groundhog/web build     # uses VITE_CONVEX_URL from apps/web/.env.local
pnpm --filter @groundhog/web start     # node server.mjs on :8000, /healthz for probes

podman build --build-arg VITE_CONVEX_URL=https://<deployment>.convex.cloud -t groundhogday .
podman run --rm -p 8000:8000 groundhogday
```

The image runs as uid 1000 (`node`), serves `dist/client` (with `/assets/*` cached for a
year, since Vite fingerprints them) and hands everything else to the TanStack Start handler.
