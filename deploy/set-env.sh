#!/usr/bin/env bash
# Put a secret (API key, password) into .env.production without it showing on screen or in the shell history,
# then restart the shop so it's used. Run on the server, in the project folder:
#   bash deploy/set-env.sh SMSOFFICE_KEY              (asks for the value, typing is hidden)
#   bash deploy/set-env.sh SMS_PROVIDER smsoffice     (non-secret values can be given directly)
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=.env.production
NAME=${1:?usage: bash deploy/set-env.sh NAME [value]}
[[ $NAME =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "Setting names look like SMSOFFICE_KEY"; exit 1; }
if [ $# -ge 2 ]; then VALUE=$2; else read -r -s -p "$NAME (hidden): " VALUE; echo; fi
[[ $VALUE != *$'\n'* ]] || { echo "One line only"; exit 1; }
# rewrite the one line with Python: values may contain characters that would confuse sed (/ & | …)
python3 - "$ENV_FILE" "$NAME" "$VALUE" <<'PY'
import sys
path, name, value = sys.argv[1:4]
lines = open(path, encoding='utf-8').read().splitlines()
done = False
for i, line in enumerate(lines):
    if line.split('=', 1)[0] == name:
        lines[i] = f'{name}={value}'; done = True
if not done:
    lines.append(f'{name}={value}')
open(path, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
PY
chmod 600 "$ENV_FILE"
echo "▸ $NAME saved — restarting the shop"
docker compose --env-file "$ENV_FILE" up -d --force-recreate web >/dev/null 2>&1
for _ in $(seq 1 40); do
  if docker compose --env-file "$ENV_FILE" exec -T web python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=3)" >/dev/null 2>&1; then
    echo "✓ running with the new $NAME"; exit 0
  fi
  sleep 3
done
echo "✗ the shop didn't come back — see: docker compose logs web"; exit 1
