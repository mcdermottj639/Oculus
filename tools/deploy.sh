#!/usr/bin/env bash
# Publishes the site to GitHub Pages (gh-pages branch).
#   tools/deploy.sh --retire-lab  replace only the legacy bookmark with a static notice after approval.
#   tools/deploy.sh --production  production deploy: replaces the site root with origin/main. Only with Jack's approval.
# Production always comes from origin/main. Keep experimental code in the private Office test.
# Cache-busting: each deploy stamps ?v=<commit> on the page's script and every relative .js import,
# so the Quest browser loads the new code instead of a cached copy.
set -euo pipefail
if [ "$#" -ne 1 ] || [[ "$1" != --production && "$1" != --retire-lab ]]; then
  echo "Test Spatial HQ in the private Office under Test apps. No public lab is published." >&2
  echo "Usage after approval: tools/deploy.sh --retire-lab | --production" >&2
  exit 2
fi
mode=$1
cd "$(git rev-parse --show-toplevel)"
for b in main gh-pages; do git fetch -q --depth=1 origin "+refs/heads/$b:refs/remotes/origin/$b"; done
# stamp <dir> <ver>: add ?v=<ver> to index.html's module script and all './x.js' imports in src/
stamp() {
  sed -i "s#src=\"src/main\.js\"#src=\"src/main.js?v=$2\"#" "$1/index.html"
  for f in "$1"/src/*.js; do sed -i "s#from '\./\([A-Za-z0-9_-]*\)\.js'#from './\1.js?v=$2'#g" "$f"; done
}
tmp=$(mktemp -d)
trap 'git worktree remove --force "$tmp" 2>/dev/null || true' EXIT
git worktree add -q --detach "$tmp" origin/gh-pages
if [ "$mode" = --production ]; then
  git -C "$tmp" rm -rqf -- . >/dev/null
  git archive origin/main | tar -x -C "$tmp"
  if [ -e "$tmp/lab" ] || [ -L "$tmp/lab" ]; then
    echo "ABORTED: main contains a reserved lab path." >&2
    exit 1
  fi
  stamp "$tmp" "$(git rev-parse --short origin/main)"
  touch "$tmp/.nojekyll"
  msg="Deploy production: root main@$(git rev-parse --short origin/main)"
else
  git -C "$tmp" rm -rqf --ignore-unmatch -- lab >/dev/null
  msg="Retire the old Spatial HQ lab bookmark"
fi
# Old /lab/, /lab/index.html and ?look= bookmarks resolve here. Never
# forward parameters, read device data or expose a private destination.
mkdir "$tmp/lab"
cat > "$tmp/lab/index.html" <<'HTML'
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta name="referrer" content="no-referrer">
<title>Spatial HQ testing has moved</title>
<style>
body{background:#0b1421;color:#edf5ff;font:1.1rem/1.55 system-ui;margin:0}
main{max-width:30rem;margin:12vh auto;padding:1.5rem}
h1{font-size:1.65rem;line-height:1.2}
a{display:inline-block;color:#081624;background:#9aebd5;padding:.75rem 1rem;border-radius:.6rem;font-weight:650}
</style>
<main>
<h1>Spatial HQ testing has moved</h1>
<p>Open the private Office and choose <strong>Test apps → Spatial HQ</strong> to try upcoming changes.</p>
<a href="../">Open live Spatial HQ</a>
</main>
</html>
HTML
git -C "$tmp" add -A
if git -C "$tmp" diff --cached --quiet; then echo "Nothing to deploy."; exit 0; fi
if [ "$mode" = --retire-lab ]; then
  outside=$(git -C "$tmp" diff --cached --name-only | grep -v '^lab/' || true)
  if [ -n "$outside" ]; then
    echo "ABORTED: retiring the lab would change production files:" >&2; echo "$outside" | head -20 >&2; exit 1
  fi
fi
git -C "$tmp" commit -q -m "$msg"
git -C "$tmp" -c push.negotiate=true push -q origin HEAD:gh-pages
echo "$msg"
