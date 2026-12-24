# Deployment plan: from `ClintonBradford/GroundhogDay`

Written 2026-12-23. Status on 2026-12-24:

- **Step 1:** done in the working tree, not committed. The image builds and runs locally (amd64).
- **Steps 2 and 3:** done. The live and dev keys were replaced after the first run; the key
  check in `ci.yml` will confirm all three on their first use.
- **Step 4 onwards:** not started. `main` was pushed once, before step 1: that run failed
  before deploying any functions or building an image.

This replaces the setup steps in [DEPLOY.md](DEPLOY.md), which move the repository to
`bradford-home`. That is no longer needed: `kubernetes-apps` now accepts apps from other
GitHub owners, and `clintonbradford` is already listed in its `owners.yaml`. The repository
stays where it is and deploys from `main`. Step 1 rewrites DEPLOY.md to match, and this file
can be deleted once step 8 passes.

## Target

| | live | dev | PR preview |
| --- | --- | --- | --- |
| URL | https://groundhog.clintonbradford.com | https://groundhog.dev.clintonbradford.com | https://groundhog-&lt;n&gt;.pr.clintonbradford.com |
| Trigger | tag `vX.Y.Z` | push to `main` | PR labelled `preview` |
| Image tag | `:vX.Y.Z` | `:main-<YYYYMMDD>-<HHmmss>-<sha40>`, and `:main` | `:pr-<n>-<head sha40>` |
| Convex project | `groundhog-day` (exists) | `groundhog-day-dev` (new) | `groundhog-day-dev` |
| Convex deployment | production, `befitting-wolverine-64` | that project's production | preview `pr-<n>`, created by CI |
| GitHub environment | `live` | `dev` | `preview` |
| Namespace | `groundhogday` | `groundhogday-dev` | `groundhogday-pr-<n>` |
| World creation | Discord sign-in | Discord sign-in | anyone |

All images are `ghcr.io/clintonbradford/groundhogday`. For each trigger, CI pushes the Convex
functions, then builds an image with that deployment's URL baked in. Argo CD does the rest.

## What was checked

| Check | Result |
| --- | --- |
| `origin` | Still the 2018 project on `master`. Local `main` has never been pushed and shares no history with it. No environments, secrets, rulesets or `preview` label yet. |
| Typecheck and tests on `main` | Pass |
| Chart render with the new `source:` block (scratch clone) | Works; every kustomization builds |
| DNS, gateway listeners for the three hostnames | In place |
| Secret stores `onepassword-core`, `onepassword-apps` | Valid |
| Argo CD credentials for `ClintonBradford` | **Missing** (step 4) |
| Convex `groundhog-day` production | Exists, with no environment variables set |
| Current `ci.yml` against the cluster's contract | **Out of date** (step 1) |

Not checked: a full container build, whether the cluster's `ghcr-pull` tokens can read
`ClintonBradford` packages, and whether the two GitHub Apps are installed on that account.

## Decide first: the repository is public

The first push of `main` publishes its whole history, including `inspiration/recipedia/`:
someone else's archived JavaScript and Leap Day's icon sheets, with no licence to
redistribute them. The wiki pages are CC BY-SA and attributed, so they are fine.

**Recommended:** remove `inspiration/recipedia/` from history before the first push, and keep
the files locally, git-ignored. Only 17 unpushed commits are affected, so this is cheap now
and disruptive later. `tools/research/extract.py` keeps working locally.

The alternative, making the repository private, costs more: on a free personal account,
private repositories have no GitHub environments, which this design uses to keep the
production key away from PR builds.

## Step 1. Update this repository (no pushes)

**`values.yaml`**: add the source owner, and correct the tag formats in the comments.

```yaml
source:
  owner: clintonbradford   # key in kubernetes-apps/owners.yaml
  repo: GroundhogDay
```

**`.github/workflows/ci.yml`**

1. Image tags. Dev follows only `main-<date>-<time>-<sha40>`, and previews look for the full
   SHA, so today's `:main` and `:pr-<n>-<sha8>` would never deploy.

   ```yaml
   env:
     IMAGE: ghcr.io/clintonbradford/groundhogday   # ghcr.io needs lowercase
     DOCKER_METADATA_SHORT_SHA_LENGTH: '40'
     DOCKER_METADATA_PR_HEAD_SHA: 'true'
   # in docker/metadata-action:
   images: ${{ env.IMAGE }}
   tags: |
     type=raw,value=main-{{date 'YYYYMMDD-HHmmss'}}-{{sha}},enable=${{ github.ref == 'refs/heads/main' && github.event_name != 'pull_request' }}
     type=raw,value=main,priority=100,enable=${{ github.ref == 'refs/heads/main' && github.event_name != 'pull_request' }}
     type=semver,pattern=v{{version}}
     type=raw,value=pr-${{ github.event.pull_request.number }}-{{sha}},enable=${{ github.event_name == 'pull_request' }}
   ```

2. Release tags: accept only `vX.Y.Z`. Argo CD reports live deployments against the Git tag
   `v<version>`, so a bare `1.2.3` would point at nothing.
3. Label handling, an existing bug. Adding any label starts a run that cancels the one in
   progress and then skips the tests, so a PR opened with labels may never be tested, and a
   preview can be built from a commit whose tests failed. Fix:

   ```yaml
   concurrency:
     # An unrelated label gets its own group, so it can't cancel a real run.
     group: ci-${{ github.event.pull_request.number || github.ref }}${{ github.event.action == 'labeled' && github.event.label.name != 'preview' && format('-{0}', github.run_id) || '' }}
   jobs:
     test:
       if: github.event.action != 'labeled' || github.event.label.name == 'preview'
     image:
       needs: test      # and drop always() and the needs.test.result checks from its if:
   ```

4. Add a web build with a placeholder `VITE_CONVEX_URL` to the `test` job, so that
   unlabelled PRs also prove the app builds.
5. Before anything touches Convex, check that the key belongs to the expected target, and
   fail if not. The part of a key before `|` names it and isn't secret: live must be
   `prod:befitting-wolverine-64`, dev `prod:aromatic-platypus-939`, and previews
   `preview:clinton-bradford:groundhog-day-dev`. The first run on `main` (2026-12-24) had
   live's key in the `dev` environment and set live's `SITE_URL` to the dev site.

**`apps/web/package.json`**: add `typescript` to `devDependencies` and update the lockfile.
`convex deploy --typecheck enable` looks for it only in `apps/web/node_modules`, but it is
installed at the workspace root, so every deploy fails with "No `tsc` binary found".

**`tools/github/setup.sh`**: default to `ClintonBradford/GroundhogDay`; drop the bare `1.2.3`
patterns from the `live` environment and the tag ruleset.

**Docs and comments**: rewrite DEPLOY.md for this plan; fix the tag formats in the
`Dockerfile` header and the workflow name in `apps/web/src/router.tsx`.

Then check the image locally:
`podman build --platform linux/arm64 --build-arg VITE_CONVEX_URL=https://example.convex.cloud .`

## Step 2. Convex

Run from `apps/web`, logged in to Convex. Commands without a value prompt for it.

1. Create the dev project and its production deployment. It is a separate project so that
   dev's worlds and users never mix with live's, as Convex recommends for staging. PR
   previews go in it too: PRs merge into dev, and then no key or setting that PR builds use
   belongs to the live project.

   ```bash
   pnpm exec convex project create groundhog-day-dev
   pnpm exec convex deployment create clinton-bradford:groundhog-day-dev:production --type prod --default
   ```
2. Set the Discord credentials on both production deployments. A deploy fails without them.

   ```bash
   for d in groundhog-day:prod groundhog-day-dev:prod; do
     pnpm exec convex env set AUTH_DISCORD_CLIENT_ID --deployment $d
     pnpm exec convex env set AUTH_DISCORD_CLIENT_SECRET --deployment $d
   done
   ```

   Leave `SITE_URL` to CI, and leave `ANONYMOUS_WORLDS` unset.
3. Set the defaults that every new preview starts with, in the dev project:

   ```bash
   pnpm exec convex env default set AUTH_DISCORD_CLIENT_ID unused --type preview --project groundhog-day-dev
   pnpm exec convex env default set AUTH_DISCORD_CLIENT_SECRET unused --type preview --project groundhog-day-dev
   pnpm exec convex env default set ANONYMOUS_WORLDS allow --type preview --project groundhog-day-dev
   ```

4. In the Discord application, add one redirect for each production deployment:
   `<CONVEX_SITE_URL>/oauth/discord/callback`. Get the URL with
   `pnpm exec convex env get CONVEX_SITE_URL --deployment <d>`.
5. In `groundhog-day-dev`'s project settings on the dashboard, generate a **preview deploy key**.
   Preview deployments are a beta feature, so confirm here that your plan offers them.

## Step 3. GitHub

```bash
R=ClintonBradford/GroundhogDay
git push origin refs/remotes/origin/master:refs/tags/archive/2018-master   # keep the old project
tools/github/setup.sh $R                                                   # label, environments, ruleset

cd apps/web    # the keys go straight to GitHub, never to the screen
pnpm exec convex deployment token create github-live --deployment groundhog-day:prod |
  gh secret set CONVEX_DEPLOY_KEY --repo $R --env live
pnpm exec convex deployment token create github-dev --deployment groundhog-day-dev:prod |
  gh secret set CONVEX_DEPLOY_KEY --repo $R --env dev
gh secret set CONVEX_DEPLOY_KEY --repo $R --env preview                    # paste the preview key
```

If you create the live and dev keys on the dashboard instead, allow deploying plus viewing
and writing environment variables: CI also sets `SITE_URL`.

## Step 4. Cluster credentials (`kubernetes-core`)

The PR generator and the deployment reports need the two existing GitHub Apps on this account.

1. Install **`bradford-argo`** and **`bradford-argo-notifications`** on `ClintonBradford`, for
   the `GroundhogDay` repository only. Note each installation's ID (the number in its
   settings URL).
2. In 1Password `homelab-core`:
   - new item `github-app-clintonbradford` with `githubAppID`, `githubAppPrivateKey` (both as
     in `github-app-ui-cetl`) and `githubAppInstallationID` (`bradford-argo`'s ID here);
   - new field `installationID-clintonbradford` on `argocd-notifications-github-app`
     (`bradford-argo-notifications`' ID here).
3. **First commit** (pull first, the local clone is one behind), in
   `applications/argocd/base/external-secrets/`: add `github-app-clintonbradford.yaml`, a copy
   of the `ui-cetl` one with `url: https://github.com/ClintonBradford`; list it in
   `kustomization.yaml`; and add `githubAppInstallationID_clintonbradford` to
   `argocd-notification-creds.yaml`. Push, then confirm that both ExternalSecrets are
   `SecretSynced` and the new key exists.
4. **Second commit**, only after that check: in `overlays/live/values.yaml`, add
   `service.github.github-clintonbradford` and `defaultTriggers.github-clintonbradford`,
   copied from the `ui-cetl` entries.

The two commits must stay separate: a notification service whose installation ID is missing
stops notifications for every app on the cluster.

## Step 5. First builds

The images come before the cluster knows about the app, so nothing starts without one.

1. **Dev:** `git push -u origin main`, then
   `gh repo edit ClintonBradford/GroundhogDay --default-branch main`. The run pushes functions
   to `groundhog-day-dev` and publishes `main-…-<sha40>`. Dependabot starts opening PRs once
   `main` is the default branch.
2. **Package:** make `groundhogday` public in its package settings. The source is public and
   the image holds no secrets, and it removes any doubt about the cluster's pull tokens.
3. Run the image with podman and check that it loads and reaches Convex.
4. **Live:** `git tag v0.1.0 && git push origin v0.1.0`.

## Step 6. Add the app to the cluster (`kubernetes-apps`)

```bash
cd ../cluster/kubernetes-apps && git pull
scripts/render-app.sh ../../GroundhogDay/values.yaml
```

This also recreates the `apps/misc` scope, which no longer exists. Before committing, pin the
first images by appending to `deploy/overlays/live/kustomization.yaml`, and likewise for
`dev` with its `main-…` tag:

```yaml
images:
  - name: ghcr.io/clintonbradford/groundhogday
    newTag: v0.1.0
```

Without the pin, live first starts on `:main`, which talks to **dev's** Convex deployment.
Image Updater maintains these lines from then on. Commit `apps/misc` and push.

## Step 7. First preview

Open a small PR from a branch in this repository and add the `preview` label. CI creates the
Convex deployment `pr-<n>` and the image; within about 5 minutes of that, Argo CD creates the
environment and comments on the PR.

## Step 8. Done when

- [ ] `/healthz` answers `ok` on live, dev and the preview.
- [ ] Discord sign-in works on live and dev, and returns to the same site.
- [ ] The preview creates a world without signing in.
- [ ] A world made on dev does not appear on live.
- [ ] A second push to `main` reaches dev with no manual step, and one to the PR reaches the preview.
- [ ] GitHub shows Argo CD's deployments for `live`, `dev` and `pr-<n>`.
- [ ] Closing the PR deletes `groundhogday-pr-<n>`.

## Who does what

| Yours (accounts and secrets) | Claude can do, with your go-ahead for each push |
| --- | --- |
| The `inspiration/recipedia/` decision | Step 1, and the history clean-up if you choose it |
| Discord credentials and redirects, preview key (2.2, 2.4, 2.5) | The rest of steps 2 and 3 |
| GitHub App installs and 1Password (4.1, 4.2) | The `kubernetes-core` commits (4.3, 4.4) |
| Package visibility (5.2) | Steps 5 to 8 |

Steps 2, 3 and 4 are independent of each other. Steps 5 to 8 run in order, after them.

## Living with it

- **Functions deploy before the image**, so for a few minutes the old client talks to the new
  functions. Keep schema and function changes compatible with the previous release.
- **Previews expire** 5 days after creation on Convex's free plan (14 on paid plans). The page
  then loads with a dead backend. Push a commit to rebuild it, empty: re-running the old job
  reuses the image tag, which nodes may already have cached.
- **A preview's data survives pushes.** If a schema change no longer fits that data, the deploy
  fails; delete that preview deployment on the Convex dashboard and re-run the job.
- **Rolling back live:** revert on `main` and tag the next patch version. Image Updater always
  picks the highest version.
- **PRs from forks never get a preview**, because they receive no secrets.
- **Removing the app:** delete `apps/misc/apps/groundhogday` in `kubernetes-apps`. Game data
  lives in Convex and is not affected.
