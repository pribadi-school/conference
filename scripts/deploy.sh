#!/bin/bash
set -euo pipefail
umask 022
cd "$(dirname "$0")/.."
source_dir="$PWD"
target="$HOME/conference-app"
mkdir -p "$target/tmp"
if [[ -f "$HOME/.conference-node" ]]; then
  source "$HOME/.conference-node"
fi
if [[ ! -f "$target/.env" ]]; then
  echo "Create $target/.env before deployment. See DEPLOY.md." >&2
  exit 1
fi
node -e 'const [major,minor]=process.versions.node.split(".").map(Number); if(major<20 || (major===20 && minor<19))process.exit(1)'
if [[ -L "$target/node_modules" && ! -d "$target/node_modules" ]]; then
  echo "Broken cPanel module link" >&2
  exit 1
fi
cd "$source_dir"
# npm can replace a cPanel node_modules symlink. Build dependencies separately.
stage="$(mktemp -d "$target/tmp/deps.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
cp package.json package-lock.json "$stage/"
(cd "$stage" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
cp -R src scripts migrations "$stage/"
ln -s "$target/.env" "$stage/.env"
(
  cd "$stage"
  node -e 'if (!require("./src/config").config().production) throw Error("Set NODE_ENV=production"); require("sharp")'
  npm run migrate
)
if [[ -L "$target/node_modules" ]]; then
  # The Node environment can also contain host-managed packages.
  rsync -a "$stage/node_modules/" "$target/node_modules/"
else
  mkdir -p "$target/node_modules"
  rsync -a --delete "$stage/node_modules/" "$target/node_modules/"
fi
# Only mirror files owned by this repository. Never replace .env, uploads or the cPanel module link.
for dir in src public views scripts data migrations; do
  mkdir -p "$target/$dir"
  rsync -a --delete "$dir/" "$target/$dir/"
done
cp app.js package.json package-lock.json "$target/"
cd "$target"
touch tmp/restart.txt
