#!/usr/bin/env bash
# Deploy from your computer, without GitHub on the server: sends the last commit over SSH, then on the server
# takes a backup, rebuilds, restarts and checks the shop answers (deploy/update.sh).
#
#   bash deploy/ship.sh root@SERVER-IP            (folder on the server: ~/triada)
#   SSH_OPTS="-i ~/.ssh/digitalocean_ed25519" bash deploy/ship.sh root@104.248.240.165
#
# Only committed changes are sent. The server keeps its own .env.production, database and photos.
set -euo pipefail
cd "$(dirname "$0")/.."
TARGET=${1:?usage: bash deploy/ship.sh root@SERVER-IP [folder on the server]}
DIR=${2:-triada}
# keep-alive: a dropped connection ends with an error after ~2 minutes instead of hanging forever
# shellcheck disable=SC2086
remote() { ssh -o ServerAliveInterval=15 -o ServerAliveCountMax=8 ${SSH_OPTS:-} "$TARGET" "$@"; }

if [ -n "$(git status --porcelain)" ]; then
  echo "Note: uncommitted changes are not sent — only the last commit."
fi
VERSION="$(git log -1 --format='%h %s')"
remote "test -f $DIR/.env.production" || {
  echo "✗ $TARGET has no $DIR/.env.production yet — set the server up first (DEPLOY.md)."
  exit 1
}
echo "▸ Sending $VERSION"
git archive --format=tar HEAD | remote "tar -x -C $DIR"
printf '%s\n' "$VERSION" | remote "cat > $DIR/.deployed-version"
remote "cd $DIR && bash deploy/update.sh"
