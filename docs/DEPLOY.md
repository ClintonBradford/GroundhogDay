# Deploying

GroundhogDay runs as one container per environment on the home k3s cluster (Raspberry Pis,
arm64), deployed by Argo CD through GitOps from `bradford-home/kubernetes-apps`, which renders
it with its `container-deploy` chart. The code and images stay in the `ClintonBradford`
account. The game's backend is Convex cloud: each environment has its own Convex deployment,
and its URL is baked into that environment's image.

| | live | dev | PR preview |
| --- | --- | --- | --- |
| URL | https://groundhog.clintonbradford.com | https://groundhog.dev.clintonbradford.com | https://groundhog-&lt;n&gt;.pr.clintonbradford.com |
| Trigger | tag `v1.2.3` | push to `main` | PR labelled `preview` |
| Image tag | `:v1.2.3` | `:main-<YYYYMMDD>-<HHmmss>-<sha>`, and `:main` | `:pr-<n>-<head sha>` |
| Convex project | `groundhog-day` | `groundhog-day-dev` | `groundhog-day-dev` |
| Convex deployment | production, `befitting-wolverine-64` | production, `aromatic-platypus-939` | preview `pr-<n>` |
| GitHub environment, with its own `CONVEX_DEPLOY_KEY` | `live` (release tags only) | `dev` | `preview` |
| Kubernetes namespace | `groundhogday` | `groundhogday-dev` | `groundhogday-pr-<n>` |
| Argo CD Application | `apps-misc-groundhogday-deploy` | `apps-misc-groundhogday-deploy-dev` | `apps-misc-groundhogday-deploy-pr-<n>` |

Images are `ghcr.io/clintonbradford/groundhogday`, and SHAs in tags are full (40 characters).
The hostnames come from `values.yaml` (`app.hostname: groundhog`); `.github/workflows/ci.yml`
writes the same ones (`SITE_HOST`, `SITE_DOMAIN`), so change both together.

## How a build goes

`.github/workflows/ci.yml` typechecks, tests and builds the web app on every push and PR, and
checks that Storybook builds. For the three triggers above, its `image` job then runs in the
event's GitHub environment. It:

1. works out the site's URL, the Convex preview name and the image tag;
2. checks that the environment's `CONVEX_DEPLOY_KEY` is for the expected Convex deployment
   (`CONVEX_LIVE`, `CONVEX_DEV` and `CONVEX_PREVIEW` in the workflow), and stops if not;
3. for live and dev, sets `SITE_URL` on the Convex deployment, where Discord sign-in returns;
4. runs `convex deploy` (typechecked), which pushes the functions and schema and reports the
   deployment's URL;
5. builds the `Dockerfile` for `linux/amd64` and `linux/arm64` with `VITE_CONVEX_URL` set to
   that URL, and pushes one multi-arch image to ghcr.io. Images for dev and previews also
   get Storybook (`STORYBOOK=1`), live ones don't.

Then the cluster takes over:

- **dev and live:** Argo CD Image Updater sees the newest `main-*` tag, or the highest release
  tag, commits it to `kubernetes-apps`
  (`apps/misc/apps/groundhogday/deploy/overlays/<env>/kustomization.yaml`), and Argo CD rolls
  it out.
- **previews:** the pull-request ApplicationSet polls GitHub every 5 minutes and creates an
  Application for each open PR labelled `preview`. Pushing to the PR rebuilds and redeploys
  it; closing the PR or removing the label deletes the preview and its namespace.
- **reports:** Argo CD adds a GitHub deployment (`live`, `dev` or `pr-<n>`) once the
  environment is healthy, and a comment on the PR for previews.

## Day to day

- **Ship to dev:** merge to `main`.
- **Preview a PR:** add the `preview` label. Remove it, or close the PR, to tear it down.
- **Look at the drawings:** Storybook is at `/storybook/` on dev and on every preview.
- **Release:** `git tag v0.1.0 && git push origin v0.1.0` on `main` (repository admins only).
- **Roll back live:** revert on `main`, then tag the next patch version. Image Updater always
  picks the highest version, so an older tag never comes back.
- **Rotate a Convex key:** create a new one (setup step 2), then delete the old one on the
  Convex dashboard.

Things to know:

- **Functions go out before the image.** For a few minutes the old client talks to the new
  functions, so schema and function changes must accept the previous client (add fields as
  optional, keep old mutations until the next release). This applies to rollbacks too.
- **Worlds in progress outlive a deploy,** so two things need care:
  - Content (goods, recipes, prices and so on): a world keeps the set it started on. Don't edit a set that
    has been released. Add another to `apps/web/convex/game.ts` and start new worlds on it.
  - The simulation itself: raise `SIM_RULES` (`packages/sim/src/version.ts`) with any change to its
    results. Every world then plays by the new rules from its last snapshot on, and pages open at the time
    ask to be reloaded.

  A test fails if either changes without this.
- **Previews expire** 5 days after creation on Convex's free plan (14 on paid plans). The page
  then loads with a dead backend. Push a commit to rebuild it, empty: re-running the old job
  reuses the image tag, which nodes may already have cached.
- **A preview keeps its data between pushes.** If a schema change no longer fits that data,
  the deploy fails. Delete that preview deployment on the Convex dashboard and push again.
- **PRs from forks never get a preview:** they receive no secrets.
- **Watching needs no sign-in,** so anyone can call the public functions. Each player's commands are
  limited (`apps/web/convex/limits.ts`), but refused calls still count towards Convex's quota. Set a
  warning threshold under Usage Limits in each production deployment's settings. A disable threshold
  also caps the cost, but takes the game down until the day or month ends.
- **Dependencies are pinned for Dependabot.** Actions are pinned by commit SHA and the base
  image by `tag@digest`; `.github/dependabot.yml` updates them weekly, along with npm. Node's
  major stays with `devEngines` (^24), and pnpm's version comes from `packageManager`.

## Sign-in

Creating a shared world, or playing in one, needs a Discord sign-in (Convex Auth); watching doesn't.
`apps/web/convex/convex.config.ts` declares these variables, and a deploy fails while a
required one is missing:

| Variable | Live and dev | PR previews |
| --- | --- | --- |
| `AUTH_DISCORD_CLIENT_ID` | the Discord application's client id | any value, e.g. `unused` |
| `AUTH_DISCORD_CLIENT_SECRET` | the Discord application's client secret | any value, e.g. `unused` |
| `SITE_URL` | set by CI to the site's origin | unset |
| `ANONYMOUS_WORLDS` | unset | `allow` (guests can create worlds and play, and use the fast clock) |

Discord sends players back to one fixed address per deployment,
`<CONVEX_SITE_URL>/oauth/discord/callback`. One Discord application can list the redirects of
live, dev and local development together. Previews can't sign in, since each has a new
address. Set `ANONYMOUS_WORLDS=allow` on any other deployment the browser smoke tests run
against, since they play without signing in.

## Credentials

| Who | Credential | Where it lives |
| --- | --- | --- |
| CI pushing images | `GITHUB_TOKEN`, this job only | issued by Actions per run |
| CI pushing Convex functions | one Convex deploy key per environment | GitHub environment secrets `CONVEX_DEPLOY_KEY` |
| The PR generator reading this repo's PRs | GitHub App `bradford-argo`, installed on this account | `argocd/github-app-clintonbradford`, from 1Password `homelab-core` |
| Argo CD's deployment reports | GitHub App `bradford-argo-notifications`, installed on this account | `argocd/argocd-notification-creds`, from 1Password `homelab-core` |
| Image Updater committing to `kubernetes-apps` | GitHub App `bradford-argo-image-updater` (not installed here) | 1Password `homelab-core` |
| Image Updater and the kubelets reading ghcr.io | `read:packages` tokens | items `ghcr-pull` in 1Password `homelab-core` and `homelab-apps` |

The app itself has no secrets on the cluster.

## One-time setup

[DEPLOY-PLAN.md](DEPLOY-PLAN.md) tracks the first rollout. These are the steps to repeat it.
Commands assume Git Bash and an authenticated `gh`.

### 1. Convex

From `apps/web`, logged in to Convex. Commands without a value prompt for it.

```bash
pnpm exec convex project create groundhog-day-dev
pnpm exec convex deployment create clinton-bradford:groundhog-day-dev:production --type prod --default

for d in groundhog-day:prod groundhog-day-dev:prod; do
  pnpm exec convex env set AUTH_DISCORD_CLIENT_ID --deployment $d
  pnpm exec convex env set AUTH_DISCORD_CLIENT_SECRET --deployment $d
  pnpm exec convex env get CONVEX_SITE_URL --deployment $d    # add <this>/oauth/discord/callback to Discord's redirects
done

# What every new preview starts with
pnpm exec convex env default set AUTH_DISCORD_CLIENT_ID unused --type preview --project groundhog-day-dev
pnpm exec convex env default set AUTH_DISCORD_CLIENT_SECRET unused --type preview --project groundhog-day-dev
pnpm exec convex env default set ANONYMOUS_WORLDS allow --type preview --project groundhog-day-dev
```

A replaced deployment has a new name: update `CONVEX_LIVE` or `CONVEX_DEV` in `ci.yml`.

### 2. GitHub

`tools/github/setup.sh` creates the `preview` label, the three environments (`live` only
admits release tags, so no branch or PR can read its key) and a ruleset that lets only
repository admins push release tags. It also makes the workflow token read-only by default and
turns on secret scanning with push protection. It is safe to re-run. Then, from `apps/web`:

```bash
R=ClintonBradford/GroundhogDay
pnpm exec convex deployment token create github-live --deployment groundhog-day:prod |
  gh secret set CONVEX_DEPLOY_KEY --repo $R --env live
pnpm exec convex deployment token create github-dev --deployment groundhog-day-dev:prod |
  gh secret set CONVEX_DEPLOY_KEY --repo $R --env dev
gh secret set CONVEX_DEPLOY_KEY --repo $R --env preview    # paste a preview key from groundhog-day-dev's settings
```

To approve each release by hand, add yourself under **Required reviewers** in the `live`
environment's settings.

### 3. Cluster credentials

Install `bradford-argo` and `bradford-argo-notifications` on the account for this repository,
put their installation IDs in 1Password, and add them to `kubernetes-core`. DEPLOY-PLAN.md,
step 4, has the details and the order, which matters.

### 4. The app on the cluster

```bash
cd ../cluster/kubernetes-apps && git pull
scripts/render-app.sh ../../GroundhogDay/values.yaml
```

Before the first commit, pin each environment's image in its
`deploy/overlays/<env>/kustomization.yaml` (DEPLOY-PLAN.md, step 6). Otherwise live starts on
`:main`, which talks to dev's Convex deployment. Re-render after changing `values.yaml`.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| "CONVEX_DEPLOY_KEY is not set" or "is not for ..." | The GitHub environment has no key, or another deployment's. Set it again (setup step 2). |
| A tag's run waits, or never starts on `live` | The tag isn't `v1.2.3`, or it is waiting for a required reviewer. |
| `convex deploy` fails on missing environment variables | See Sign-in for what each deployment needs. |
| `convex deploy` says "No `tsc` binary found" | `typescript` is missing from `apps/web`'s own `devDependencies`. |
| Pods stuck in `ImagePullBackOff` | No image for that tag yet, or the `ghcr-pull` tokens can't read the package. |
| No preview for a labelled PR | The PR is from a fork, its `image` job failed, or the generator hasn't polled yet. Check the ApplicationSet `apps-misc-groundhogday-pr`. |
| Discord says the redirect URI is invalid | That deployment's redirect is missing from the Discord application. |
| Sign-in returns to the wrong site | `SITE_URL` on that Convex deployment; CI resets it on the environment's next build. |
| The site loads but the game can't connect | An expired preview: push a commit to the PR. |

## Building and running locally

```bash
pnpm --filter @groundhog/web build     # uses VITE_CONVEX_URL from apps/web/.env.local
pnpm --filter @groundhog/web start     # node server.mjs on :8000, /healthz for probes

podman build --build-arg VITE_CONVEX_URL=https://<deployment>.convex.cloud -t groundhogday .
podman run --rm -p 8000:8000 groundhogday
```

The image runs as uid 1000 (`node`), serves `dist/client` (with `/assets/*` cached for a
year, since Vite fingerprints them) and hands everything else to the TanStack Start handler.
