#!/usr/bin/env bash
# Publishes the site to GitHub Pages (gh-pages branch).
#   tools/deploy.sh               lab deploy: replaces /lab/ with origin/realism. Production files are not touched.
#   tools/deploy.sh --production  production deploy: replaces the site root with origin/main. Only with Jack's approval.
# Push your branch first; this script publishes what is on GitHub, not your working tree.
# Safety check: a lab deploy aborts if anything outside /lab/ would change.
set -euo pipefail
mode=lab; [ "${1:-}" = "--production" ] && mode=production
cd "$(git rev-parse --show-toplevel)"
for b in main realism gh-pages; do git fetch -q --depth=1 origin "+refs/heads/$b:refs/remotes/origin/$b"; done
tmp=$(mktemp -d)
trap 'git worktree remove --force "$tmp" 2>/dev/null || true' EXIT
git worktree add -q --detach "$tmp" origin/gh-pages
if [ "$mode" = production ]; then
  # keep /lab/ as it is, replace everything else with main
  git -C "$tmp" ls-files -z | grep -zv '^lab/' | xargs -0 -r git -C "$tmp" rm -qf -- >/dev/null
  git archive origin/main | tar -x -C "$tmp"
  touch "$tmp/.nojekyll"
  msg="Deploy production: root main@$(git rev-parse --short origin/main)"
else
  git -C "$tmp" rm -rqf --ignore-unmatch lab >/dev/null
  mkdir -p "$tmp/lab"
  git archive origin/realism | tar -x -C "$tmp/lab"
  msg="Deploy lab: /lab/ realism@$(git rev-parse --short origin/realism)"
fi
git -C "$tmp" add -A
if git -C "$tmp" diff --cached --quiet; then echo "Nothing to deploy."; exit 0; fi
if [ "$mode" = lab ]; then
  outside=$(git -C "$tmp" diff --cached --name-only | grep -v '^lab/' || true)
  if [ -n "$outside" ]; then
    echo "ABORTED: a lab deploy would change production files:" >&2; echo "$outside" | head -20 >&2; exit 1
  fi
fi
git -C "$tmp" commit -q -m "$msg"
git -C "$tmp" -c push.negotiate=true push -q origin HEAD:gh-pages
echo "$msg"
