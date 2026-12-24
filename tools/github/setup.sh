#!/usr/bin/env bash
# One-time (and re-runnable) GitHub setup for the deploy pipeline in docs/DEPLOY.md:
#
#   - the "preview" label, which the cluster's pull-request generator watches;
#   - environments live, dev and preview, which hold the Convex deploy keys and list
#     deployments; live only admits release tags (v1.2.3);
#   - a tag ruleset: only repository admins may create, move or delete release tags, since
#     a release tag deploys to production;
#   - a read-only default token for workflows, and secret scanning with push protection.
#
# It does not set secrets: do that by hand (docs/DEPLOY.md, setup step 2), so keys never pass
# through a script or a command line.
#
#   gh auth login            # as a repository admin
#   tools/github/setup.sh [owner/repo]      # default ClintonBradford/GroundhogDay
set -euo pipefail

repo=${1:-ClintonBradford/GroundhogDay}
api() { gh api -H 'X-GitHub-Api-Version: 2022-11-28' "$@"; }

echo "Repository: $repo"
api "repos/$repo" --jq '"  visibility: \(.visibility), admin: \(.permissions.admin)"'

# --- label -------------------------------------------------------------------------------
gh label create preview --repo "$repo" --color 1d76db --force \
  --description 'Deploy this PR to groundhog-<n>.pr.clintonbradford.com' >/dev/null
echo "label: preview"

# --- environments ------------------------------------------------------------------------
# Create an environment, or set its branch policy if it differs. Updating may clear settings the
# request leaves out, so any wait timer and required reviewers are read first and sent back; an
# environment whose policy is already right is not touched at all.
ensure_env() { # name, branch policy: "any" or "custom"
  local env=$1 want=$2 policy=null found state body
  [ "$want" = custom ] && policy='{"protected_branches": false, "custom_branch_policies": true}'
  # List rather than get, so that a failed request stops the script instead of looking like "missing".
  found=$(api --paginate "repos/$repo/environments" --jq '.environments[].name')
  if grep -qxF "$env" <<<"$found"; then
    state=$(api "repos/$repo/environments/$env" --jq '
      .deployment_branch_policy | if . == null then "any" elif .custom_branch_policies then "custom" else "other" end')
    [ "$state" = "$want" ] && return
    body=$(api "repos/$repo/environments/$env" --jq "
      {deployment_branch_policy: $policy}
      + ([.protection_rules[] | select(.wait_timer) | {wait_timer}] | add // {})
      + ([.protection_rules[] | select(.reviewers)
          | {prevent_self_review: (.prevent_self_review // false),
             reviewers: [.reviewers[] | {type, id: .reviewer.id}]}] | add // {})")
  else
    body="{\"deployment_branch_policy\": $policy}"
  fi
  api -X PUT "repos/$repo/environments/$env" --input - >/dev/null <<<"$body"
}

# dev and preview take any ref: the workflow picks them only for main and for labelled PRs
# from this repository (forks get no secrets). Their keys reach dev data and throwaway
# previews; live's key is the one worth fencing.
for env in dev preview; do
  ensure_env "$env" any
  echo "environment: $env (any ref)"
done

ensure_env live custom
existing=$(api "repos/$repo/environments/live/deployment-branch-policies" --jq '.branch_policies[] | "\(.type):\(.name)"')
pattern='v[0-9]*.[0-9]*.[0-9]*'
if ! grep -qxF "tag:$pattern" <<<"$existing"; then
  api -X POST "repos/$repo/environments/live/deployment-branch-policies" \
    -f name="$pattern" -f type=tag >/dev/null
fi
# An earlier version also admitted bare 1.2.3 tags, which the ruleset below doesn't protect.
old=$(api "repos/$repo/environments/live/deployment-branch-policies" \
  --jq '.branch_policies[] | select(.type == "tag" and .name == "[0-9]*.[0-9]*.[0-9]*") | .id')
if [ -n "$old" ]; then
  api -X DELETE "repos/$repo/environments/live/deployment-branch-policies/$old" >/dev/null
fi
echo "environment: live (release tags only)"

# --- release tag ruleset -----------------------------------------------------------------
# Bypass: repository role 5 is Admin.
ruleset=$(cat <<'EOF'
{
  "name": "Release tags",
  "target": "tag",
  "enforcement": "active",
  "conditions": {"ref_name": {"include": ["refs/tags/v[0-9]*"], "exclude": []}},
  "rules": [{"type": "creation"}, {"type": "update"}, {"type": "deletion"}],
  "bypass_actors": [{"actor_id": 5, "actor_type": "RepositoryRole", "bypass_mode": "always"}]
}
EOF
)
id=$(api "repos/$repo/rulesets?includes_parents=false" --jq '.[] | select(.name == "Release tags") | .id')
if [ -n "$id" ]; then
  api -X PUT "repos/$repo/rulesets/$id" --input - >/dev/null <<<"$ruleset"
else
  api -X POST "repos/$repo/rulesets" --input - >/dev/null <<<"$ruleset"
fi
echo "ruleset: Release tags (admins only)"

# --- workflow token and secret scanning --------------------------------------------------
# Workflows get a read-only token unless a job asks for more, and can't approve PRs.
api -X PUT "repos/$repo/actions/permissions/workflow" \
  -f default_workflow_permissions=read -F can_approve_pull_request_reviews=false >/dev/null
echo "workflow token: read-only by default"

# Free on public repositories; a private one without GitHub Secret Protection refuses it.
if api -X PATCH "repos/$repo" --input - >/dev/null <<'EOF'
{"security_and_analysis": {
  "secret_scanning": {"status": "enabled"},
  "secret_scanning_push_protection": {"status": "enabled"}
}}
EOF
then
  echo "secret scanning: on, with push protection"
else
  echo "note: could not turn on secret scanning; see the repository's security settings" >&2
fi

# --- leftovers from the earlier, repository-level secrets ---------------------------------
for name in CONVEX_DEPLOY_KEY_LIVE CONVEX_DEPLOY_KEY_DEV CONVEX_DEPLOY_KEY_PREVIEW; do
  if gh secret list --repo "$repo" --json name --jq '.[].name' | grep -qxF "$name"; then
    echo "note: repository secret $name is no longer used; remove it with: gh secret delete $name --repo $repo"
  fi
done

echo
echo "Now set each environment's CONVEX_DEPLOY_KEY (gh prompts for the value):"
for env in live dev preview; do
  echo "  gh secret set CONVEX_DEPLOY_KEY --repo $repo --env $env"
done
