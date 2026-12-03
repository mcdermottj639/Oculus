#!/usr/bin/env bash
# Publishes the site to GitHub Pages (gh-pages branch).
#   site root  = origin/main     (production: only what Jack has approved)
#   /lab/      = origin/realism  (the lab: experiments, never at the root)
# Push your branch first; this script publishes what is on GitHub, not your working tree.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
for b in main realism gh-pages; do git fetch -q --depth=1 origin "+refs/heads/$b:refs/remotes/origin/$b"; done
tmp=$(mktemp -d)
trap 'git worktree remove --force "$tmp" 2>/dev/null || true' EXIT
git worktree add -q --detach "$tmp" origin/gh-pages
git -C "$tmp" rm -rqf . >/dev/null
git archive origin/main | tar -x -C "$tmp"
mkdir -p "$tmp/lab"
git archive origin/realism | tar -x -C "$tmp/lab"
touch "$tmp/.nojekyll"
git -C "$tmp" add -A
if git -C "$tmp" diff --cached --quiet; then echo "Nothing to deploy."; exit 0; fi
git -C "$tmp" commit -q -m "Deploy: root main@$(git rev-parse --short origin/main), lab realism@$(git rev-parse --short origin/realism)"
git -C "$tmp" -c push.negotiate=true push -q origin HEAD:gh-pages
echo "Deployed: root main@$(git rev-parse --short origin/main), /lab/ realism@$(git rev-parse --short origin/realism)"
