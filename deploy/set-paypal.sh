#!/usr/bin/env bash
# Switch PayPal on: asks for the Client ID and the Secret (typed hidden), saves both, restarts the shop and checks
# with PayPal that they work. Run on the server, in the project folder:
#   bash deploy/set-paypal.sh
# Keys: developer.paypal.com → Apps & Credentials → "Live" → your app (see DEPLOY.md "PayPal").
set -euo pipefail
cd "$(dirname "$0")/.."
read -r -p "PayPal Client ID: " CLIENT_ID
CLIENT_ID=$(printf '%s' "$CLIENT_ID" | tr -d '[:space:]')
[ -n "$CLIENT_ID" ] || { echo "No Client ID given — nothing changed."; exit 1; }
read -r -s -p "PayPal Secret (hidden): " SECRET
echo
SECRET=$(printf '%s' "$SECRET" | tr -d '[:space:]')
[ -n "$SECRET" ] || { echo "No Secret given — nothing changed."; exit 1; }

# both keys in one go (one restart), written the same careful way as deploy/set-env.sh
PAYPAL_ID_IN="$CLIENT_ID" PAYPAL_SECRET_IN="$SECRET" python3 - .env.production <<'PY'
import os, sys
path, client_id, secret = sys.argv[1], os.environ['PAYPAL_ID_IN'], os.environ['PAYPAL_SECRET_IN']
wanted = {'PAYPAL_CLIENT_ID': client_id, 'PAYPAL_CLIENT_SECRET': secret, 'PAYPAL_MODE': 'live'}
lines = open(path, encoding='utf-8').read().splitlines()
for i, line in enumerate(lines):
    name = line.split('=', 1)[0]
    if name in wanted:
        lines[i] = f'{name}={wanted.pop(name)}'
lines += [f'{k}={v}' for k, v in wanted.items()]
open(path, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
PY
chmod 600 .env.production
unset SECRET

echo "▸ PayPal keys saved — restarting the shop"
docker compose --env-file .env.production up -d --force-recreate web >/dev/null 2>&1
for _ in $(seq 1 40); do
  if docker compose --env-file .env.production exec -T web python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=3)" >/dev/null 2>&1; then
    docker compose --env-file .env.production exec -T web python backend/manage.py check_paypal
    exit 0
  fi
  sleep 3
done
echo "✗ the shop didn't come back — see: docker compose logs web"; exit 1
