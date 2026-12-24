# Deploying

GroundhogDay runs as one container per environment on the home k3s cluster (Raspberry Pi
4, arm64), deployed by Argo CD through GitOps from `kubernetes-apps`, which renders it with
its `container-deploy` chart. The game's backend is Convex cloud: each environment has its
own Convex deployment, and its URL is baked into that environment's image.

| | live | dev | PR preview |
| --- | --- | --- | --- |
| URL | https://groundhog.clintonbradford.com | https://groundhog.dev.clintonbradford.com | https://groundhog-&lt;n&gt;.pr.clintonbradford.com |
| Trigger | tag `v1.2.3` or `1.2.3` | push to `main` | PR labelled `preview` |
| Image | `ghcr.io/bradford-home/groundhogday:1.2.3` | `:main` (pinned by digest) | `:pr-<n>-<head sha8>` |
| Convex | production deployment of project `groundhogday` | production deployment of project `groundhogday-dev` | preview deployment `pr-<n>` of `groundhogday` |
| GitHub environment | `live` (release tags only) | `dev` | `preview` |
| Its secret | `CONVEX_DEPLOY_KEY`: production key of `groundhogday` | `CONVEX_DEPLOY_KEY`: production key of `groundhogday-dev` | `CONVEX_DEPLOY_KEY`: preview key of `groundhogday` |
| Kubernetes namespace | `groundhogday` | `groundhogday-dev` | `groundhogday-pr-<n>` |
| Argo CD Application | `apps-misc-groundhogday-deploy` | `apps-misc-groundhogday-deploy-dev` | `apps-misc-groundhogday-deploy-pr-<n>` |

The hostnames come from `values.yaml` (`app.hostname: groundhog`); `app.name` stays
`groundhogday` because the chart requires it to equal the repository name, and it names the
image, namespaces and Argo CD objects. `.github/workflows/ci.yml` writes the same hostnames
(`SITE_HOST`, `SITE_DOMAIN`): change both together.

## How a build goes

`.github/workflows/ci.yml` typechecks and tests every push and PR. For the three triggers
above, its `image` job then runs in the event's GitHub environment, which gives it that
environment's `CONVEX_DEPLOY_KEY` and records a GitHub deployment linking to the site. It:

1. works out the site's URL, the Convex preview name (`pr-<n>`) and, with
   `docker/metadata-action`, the image tag and the OCI labels;
2. for live and dev, sets `SITE_URL` on the Convex deployment to the site's URL, if it
   differs (Discord sign-in returns there);
3. runs `convex deploy` (typechecked), which pushes the functions and schema and reports the
   deployment's URL;
4. builds the `Dockerfile` for `linux/amd64` and `linux/arm64` with `VITE_CONVEX_URL` set
   to that URL, and pushes one multi-arch image to ghcr.io with the job's own
   `GITHUB_TOKEN` (`packages: write`). The Pis pull the arm64 variant.

Then the cluster takes over, with no further action from CI:

- **dev:** Argo CD Image Updater sees the new `:main` digest, commits it to
  `kubernetes-apps` (`apps/misc/apps/groundhogday/deploy/overlays/dev/kustomization.yaml`)
  as the `bradford-argo-image-updater` GitHub App, and Argo CD rolls it out.
- **live:** the same, for the highest release tag.
- **previews:** the pull-request ApplicationSet polls GitHub every 5 minutes as the
  `bradford-argo` GitHub App, and creates an Application for each open PR labelled
  `preview`, using image `:pr-<n>-<head sha8>`. Pushing to the PR rebuilds and redeploys it;
  closing the PR or removing the label deletes the preview and its namespace.
- **notifications:** for dev and previews, Argo CD's notifications controller (as the
  `bradford-argo-notifications` GitHub App) adds a commit status, a `pr-<n>` deployment and
  a "PR Preview Deployed" comment once the environment is healthy.

Releasing is:

```bash
git tag v0.1.0 && git push origin v0.1.0
```

Things to know:

- **Functions go out before the image.** For a few minutes the old image talks to the new
  functions, so schema and function changes must accept the previous client (add fields
  as optional, keep old mutations until the next release).
- **Live runs `:main` until the first release**, and that image points at the dev Convex
  deployment, whose sign-in returns to the dev site. Tag a release before sharing the live
  URL.
- **Preview deployments expire** 5 days after creation on Convex's free plan (14 on paid).
  A preview older than that shows a dead backend until the PR is pushed again, which
  recreates it empty.
- **PRs from forks never build**: they get no secrets and cannot push packages. Only org
  members with triage or write access can add the `preview` label.
- **Dependencies are pinned for Dependabot.** Actions are pinned by commit SHA with the
  version in a comment, and the base image by `tag@digest` in each `FROM`.
  `.github/dependabot.yml` updates them weekly, along with npm. Node's major stays with
  `devEngines` (^24), and pnpm's version comes from `packageManager`.

## Credentials

Everything uses a GitHub App or a token scoped to a single job, except the registry pull,
which keeps the cluster's existing read-only PATs (ghcr.io doesn't accept GitHub App
installation tokens).

| Who | Credential | Scope | Where it lives |
| --- | --- | --- | --- |
| CI pushing images | `GITHUB_TOKEN` | `contents: read`, `packages: write`, this job only | issued by Actions per run |
| CI pushing Convex functions | Convex deploy keys | one Convex deployment each | GitHub environment secrets `CONVEX_DEPLOY_KEY` |
| Argo CD reading `kubernetes-apps`; the PR generator reading this repo's PRs | GitHub App `bradford-argo` (`bradford-home-github-creds`) | Contents, Metadata, Pull requests: read; all org repos | sealed in `kubernetes-core` |
| Image Updater committing to `kubernetes-apps` | GitHub App `bradford-argo-image-updater` (`deploy-repo-write-creds`) | Contents, Pull requests: write; selected repositories (`kubernetes-apps`), not this one | 1Password `homelab-core` |
| Argo CD notifications | GitHub App `bradford-argo-notifications` (`argocd-notification-creds`) | Deployments, Statuses, Pull requests: write; all org repos | 1Password `homelab-core` |
| Image Updater reading ghcr.io | classic PAT, `read:packages` | `argocd/github-registry-pat` | 1Password `homelab-core`, item `ghcr-pull` |
| Kubelet pulling the image | classic PAT, `read:packages` | `github-registry-pat` in each app namespace | 1Password `homelab-apps`, item `ghcr-pull` |

None of these is new. The Apps that need this repo (`bradford-argo` and
`bradford-argo-notifications`) are installed on all of `bradford-home`'s repositories, so
they cover it as soon as it moves there. The app has no secrets of its own, so it needs no
1Password item.

## One-time setup

Do these in order. Commands assume Git Bash (or any bash) and an authenticated `gh` with
admin rights on the repository and owner rights in `bradford-home`.

### 1. Move the repository to `bradford-home`

The chart takes the app's repo, its images and `kubernetes-apps` from one GitHub owner,
`bradford-home`, and requires the repo name to equal `app.name`. The repository is now
`ClintonBradford/GroundhogDay` (the old name `ClintonWB` still redirects), and its default
branch `master` holds an unrelated project from 2018. This project's history is the local
`main`, which has never been pushed.

Don't push `main` yet: its first push deploys to dev, which needs steps 2 to 6 first
(step 7 pushes it).

1. Decide what to keep of the old `master`. To keep it as a tag:

   ```bash
   git push origin refs/remotes/origin/master:refs/tags/archive/2018-master
   ```

2. Transfer the repository and rename it to lowercase (GitHub ignores case, so
   `GroundhogDay` would also work, but lowercase matches the image and Argo CD names):

   ```bash
   gh api -X POST repos/ClintonBradford/GroundhogDay/transfer \
     -f new_owner=bradford-home -f new_name=groundhogday
   git remote set-url origin git@github.com:bradford-home/groundhogday.git
   ```

   Check that the org's GitHub Apps can see it: the org's **Settings → GitHub Apps** should
   show `bradford-argo` and `bradford-argo-notifications` with **All repositories**.

3. In the org's **Settings → Actions → General**, check that Actions may run here and that
   **Workflow permissions** allows jobs to ask for more than the default (the workflow
   requests `packages: write` itself; read-only as the default is fine).

### 2. Convex projects and deploy keys

In the [Convex dashboard](https://dashboard.convex.dev), on the team you use:

1. **Project `groundhogday`** (live and previews). If you already develop against a Convex
   project (your local `apps/web/.env.local` points at one), you can use it. Otherwise create
   it. From its **Production** deployment's **Settings → URL & Deploy Key**, generate a
   **production deploy key**, and from the project's **Settings**, a **preview deploy key**.
2. **Project `groundhogday-dev`** (dev). Create a second project, so dev's worlds and users
   never mix with live's, and generate its **production deploy key**.
3. **Discord credentials on both production deployments.** Every deployment must have the
   variables declared in `apps/web/convex/convex.config.ts`, or `convex deploy` fails. In
   each production deployment's **Settings → Environment Variables** set
   `AUTH_DISCORD_CLIENT_ID` and `AUTH_DISCORD_CLIENT_SECRET` (step 5 says where they come
   from). Don't set `SITE_URL`, since CI sets it, or `ANONYMOUS_WORLDS`.
4. **Defaults for previews.** In project `groundhogday`'s **Settings → Environment
   Variables**, add these as defaults for **preview** deployments, so every new preview
   deploys and lets anyone create worlds:

   | Variable | Value |
   | --- | --- |
   | `AUTH_DISCORD_CLIENT_ID` | `unused` |
   | `AUTH_DISCORD_CLIENT_SECRET` | `unused` |
   | `ANONYMOUS_WORLDS` | `allow` |

Keep the three keys open for step 4, and don't save them anywhere else: each can be
regenerated.

### 3. GitHub environments, label and tag ruleset

```bash
tools/github/setup.sh bradford-home/groundhogday
```

It is safe to re-run. It creates:

- the **`preview` label** the cluster watches;
- environments **`live`**, **`dev`** and **`preview`**. `live` may only be used by the
  release tags `v1.2.3` and `1.2.3`, so no branch or PR workflow can read the production
  key. `dev` and `preview` accept any ref: the workflow chooses them only for `main` and for
  labelled PRs from this repository, and Argo CD's own `dev` deployments must not be
  blocked by a branch rule;
- a **tag ruleset, "Release tags"**: only repository admins may create, move or delete tags
  starting `v<digit>` or a digit, since pushing one deploys to production.

If you'd like each release to wait for your approval, add yourself under **Required
reviewers** in the `live` environment's settings. Every live deploy then pauses until you
approve it in the Actions run.

### 4. Deploy keys

```bash
gh secret set CONVEX_DEPLOY_KEY --repo bradford-home/groundhogday --env live     # groundhogday production key
gh secret set CONVEX_DEPLOY_KEY --repo bradford-home/groundhogday --env dev      # groundhogday-dev production key
gh secret set CONVEX_DEPLOY_KEY --repo bradford-home/groundhogday --env preview  # groundhogday preview key
```

`gh` prompts for each value, so the keys don't land in your shell history. If an earlier
setup left repository secrets `CONVEX_DEPLOY_KEY_LIVE`, `_DEV` or `_PREVIEW`, the setup script
lists them. Delete them: nothing reads them any more.

### 5. Discord application

Create the game's application in the
[Discord Developer Portal](https://discord.com/developers/applications). Under **OAuth2**,
copy the **Client ID** and **Client Secret** into step 2.3, then add one **Redirect** per
deployment that signs in:

```
https://<deployment>.convex.site/oauth/discord/callback
```

`<deployment>.convex.site` is the deployment's **HTTP Actions URL**, shown in its Settings
(or `pnpm --filter @groundhog/web exec convex env get CONVEX_SITE_URL` with that deployment's
deploy key in `CONVEX_DEPLOY_KEY`). Add those of `groundhogday` production,
`groundhogday-dev` production and your local development deployment. Previews can't sign in
(each has a new address); they use `ANONYMOUS_WORLDS=allow` instead.

### 6. Cluster

Nothing outside `kubernetes-apps` changes: the hostnames already resolve (wildcard records
to `home.clintonbradford.com`), the gateways' wildcard certificates already cover
`*.clintonbradford.com`, `*.dev.clintonbradford.com` and `*.pr.clintonbradford.com`, and
the `ghcr-pull` items already exist in both 1Password vaults.

From `kubernetes-apps` (needs `helm` and `kubectl`):

```bash
cd ../cluster/kubernetes-apps
git pull
scripts/render-app.sh ../../GroundhogDay/values.yaml
git status        # apps/misc/apps/groundhogday/ only: misc already has other apps
git add apps/misc/apps/groundhogday
git commit -m "Add groundhogday"
git push
```

The script builds every kustomization as a check and lists the 1Password items the app
needs (just `ghcr-pull`). Within a few minutes Argo CD shows
`apps-misc-groundhogday-deploy` and `-deploy-dev` (both stuck on `ImagePullBackOff` until
the first images exist) and the ApplicationSet `apps-misc-groundhogday-pr`.

### 7. First deploys

1. **dev:** push `main`, make it the default branch, and drop the old branches once you no
   longer need them:

   ```bash
   git push -u origin main
   gh repo edit bradford-home/groundhogday --default-branch main
   git push origin --delete master new/interaction     # optional
   ```

   Watch the `image` job, then within about 5 minutes Image Updater commits the digest to
   `kubernetes-apps` and https://groundhog.dev.clintonbradford.com loads.
2. **a preview:** open a PR from a branch in this repository and add the `preview` label.
   About 5 minutes after its image is pushed, the PR gets a "PR Preview Deployed" comment and
   https://groundhog-&lt;n&gt;.pr.clintonbradford.com works.
3. **live:** `git tag v0.1.0 && git push origin v0.1.0`. The `live` environment's run
   deploys to Convex production, and Image Updater moves live to `0.1.0`.

### 8. Check

- [ ] https://groundhog.clintonbradford.com/healthz, `.dev.` and a preview answer `ok`.
- [ ] Signing in with Discord works on live and dev and lands back on the same site.
- [ ] A preview creates a world without signing in.
- [ ] The repository's **Environments** page lists `live`, `dev` and `preview` deployments
      with their URLs.
- [ ] `kubectl -n groundhogday get pods` shows one pod running the release tag.
- [ ] Closing the preview PR deletes `groundhogday-pr-<n>` within about 5 minutes.

## Day to day

- **Ship to dev:** merge to `main`.
- **Preview a PR:** add the `preview` label. Remove it, or close the PR, to tear it down.
- **Release:** tag `vX.Y.Z` on `main` and push the tag (repository admins only).
- **Roll back live:** Image Updater always moves live to the highest tag, so roll forward:
  revert on `main`, then tag the next patch version. The new release pushes its functions
  too, so the same backward-compatibility rule applies in reverse.
- **Rotate a Convex key:** regenerate it in the Convex dashboard, then run its
  `gh secret set` from step 4 again.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `image` job fails with "CONVEX_DEPLOY_KEY is not set" | The environment's secret is missing (step 4). |
| A tag's run waits with "deployment protection rules" or never starts on `live` | The tag isn't `v1.2.3`/`1.2.3`, or required reviewers are set and waiting for approval. |
| `convex deploy` fails on missing environment variables | Step 2.3 or 2.4 is incomplete for that deployment. |
| `image` job fails to push with `denied` | The repository isn't in `bradford-home` yet, or org Actions policy forbids `packages: write`. |
| Pods stuck in `ImagePullBackOff` | No image yet for that tag, or the `ghcr-pull` PAT's owner can't read the `groundhogday` package (it inherits access from this repository by default). |
| No preview for a labelled PR | The PR is from a fork, its image job failed, or the generator hasn't polled yet (up to 5 minutes). Check the `apps-misc-groundhogday-pr` ApplicationSet's conditions in Argo CD. |
| Discord says the redirect URI is invalid | Step 5's redirect for that deployment is missing. |
| Sign-in returns to the wrong site | `SITE_URL` on that Convex deployment; CI resets it on the next build of that environment. |
| The site loads but the game can't connect | A preview older than its Convex expiry: push to the PR to recreate it. |

The notifications controller finds dev's commit from image tags shaped like
`main-<date>-<time>-<sha8>`. This repository pushes `:main` as the chart's CI contract asks,
so dev may get no commit status or deployment from Argo CD. Previews use the PR's head SHA
and are unaffected.

## Sign-in

Creating a shared world needs a Discord sign-in (Convex Auth); joining and playing don't.
Every Convex deployment declares these variables (`apps/web/convex/convex.config.ts`), and a
deploy fails while a required one is missing:

| Variable | Live and dev | PR previews |
| --- | --- | --- |
| `AUTH_DISCORD_CLIENT_ID` | the Discord application's client id | any value, e.g. `unused` |
| `AUTH_DISCORD_CLIENT_SECRET` | the Discord application's client secret | any value, e.g. `unused` |
| `SITE_URL` | set by CI to the site's origin, e.g. `https://groundhog.clintonbradford.com` | unset |
| `ANONYMOUS_WORLDS` | unset | `allow` |

Discord sends players back to one fixed address per deployment,
`<CONVEX_SITE_URL>/oauth/discord/callback` (setup step 5). One Discord application can list
the redirects of live, dev and local development together. Set `ANONYMOUS_WORLDS=allow` on
any other deployment the browser smoke tests run against, since they create worlds without
signing in.

## Building and running locally

```bash
pnpm --filter @groundhog/web build     # uses VITE_CONVEX_URL from apps/web/.env.local
pnpm --filter @groundhog/web start     # node server.mjs on :8000, /healthz for probes

podman build --build-arg VITE_CONVEX_URL=https://<deployment>.convex.cloud -t groundhogday .
podman run --rm -p 8000:8000 groundhogday
```

The image runs as uid 1000 (`node`), serves `dist/client` (with `/assets/*` cached for a
year, since Vite fingerprints them) and hands everything else to the TanStack Start handler.
