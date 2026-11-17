#!/usr/bin/env bash
# Deploy the latest version from GitHub:   bash deploy/update.sh
# Takes a backup first, rebuilds, restarts (migrations run automatically on start) and checks the shop answers.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=.env.production

echo "▸ Backup before updating"
bash deploy/backup.sh

version() { if [ -d .git ]; then git log -1 --format='%h %s'; else cat .deployed-version 2>/dev/null || echo "?"; fi; }

if [ -d .git ]; then
  echo "▸ Getting the latest code"
  git pull --ff-only
else
  echo "▸ Code was sent from a computer with deploy/ship.sh ($(version))"
fi

echo "▸ Rebuilding and restarting"
docker compose --env-file "$ENV_FILE" up -d --build

for _ in $(seq 1 60); do
  if docker compose --env-file "$ENV_FILE" exec -T web python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=3)" >/dev/null 2>&1; then
    echo "✓ Updated and running ($(version))"
    docker image prune -f >/dev/null   # drop old image layers
    exit 0
  fi
  sleep 3
done
echo "✗ The shop isn't answering — see: docker compose logs web"
echo "  To go back: git checkout <previous commit> && docker compose --env-file $ENV_FILE up -d --build"
exit 1
