#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu server (22.04 / 24.04) for the Triada shop.
# Run from the project folder on the server:   sudo bash deploy/setup.sh
#
# It installs Docker, opens only SSH + web ports, writes .env.production (generating every secret),
# starts the shop and schedules a nightly backup. Safe to run again: existing settings are kept.
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=.env.production

say() { printf '\n\033[1;33m▸ %s\033[0m\n' "$*"; }
# random letters+digits from the kernel's random source (no pipe that could be cut short)
secret() { head -c 600 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c1-"$1"; }
ask() { local prompt=$1 default=${2-} answer; read -r -p "$prompt${default:+ [$default]}: " answer; echo "${answer:-$default}"; }
set_env() { # set KEY=value in .env.production (value may contain / : . - _ @)
  local key=$1 value=$2
  if grep -q "^${key}=" "$ENV_FILE"; then
    sed -i.bak "s|^${key}=.*|${key}=${value}|" "$ENV_FILE" && rm -f "$ENV_FILE.bak"
  else
    echo "${key}=${value}" >>"$ENV_FILE"
  fi
}

write_env() {
  if [ -f "$ENV_FILE" ]; then
    say "$ENV_FILE already exists — keeping it (delete it to start over)"
    return
  fi
  say "Shop settings"
  local domain
  while :; do
    domain=$(ask "Domain (without https://)" "triadasell.shop")
    [[ $domain =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] && break
    echo "  That doesn't look like a domain, e.g. triadasell.shop"
  done
  local sms_provider sms_key="" whatsapp email
  sms_provider=$(ask "SMS provider for sign-in codes: smsoffice / gosms / twilio (empty = set later)" "")
  case "$sms_provider" in
    smsoffice) sms_key=$(ask "smsoffice.ge API key" "") ;;
    gosms) sms_key=$(ask "gosms.ge API key" "") ;;
    twilio) ;;
    "") ;;
    *) echo "  Unknown provider — leaving SMS off for now"; sms_provider="" ;;
  esac
  whatsapp=$(ask "WhatsApp number for the shop, e.g. 995555123456 (empty = none)" "")
  email=$(ask "Your email (for the map service and the admin account)" "")

  cp .env.production.example "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  local admin_path
  admin_path="manage-$(secret 10 | tr '[:upper:]' '[:lower:]')/"
  ADMIN_PASSWORD=$(secret 20)
  set_env DOMAIN "$domain"
  set_env SITE_URL "https://$domain"
  set_env DJANGO_SECRET_KEY "$(secret 60)"
  set_env DJANGO_ALLOWED_HOSTS "$domain,www.$domain"
  set_env DJANGO_CSRF_TRUSTED_ORIGINS "https://$domain,https://www.$domain"
  set_env ADMIN_URL "$admin_path"
  set_env POSTGRES_PASSWORD "$(secret 32)"
  set_env DJANGO_SUPERUSER_USERNAME owner
  set_env DJANGO_SUPERUSER_PASSWORD "$ADMIN_PASSWORD"
  set_env DJANGO_SUPERUSER_EMAIL "$email"
  set_env GEOCODER_EMAIL "$email"
  set_env SHOP_WHATSAPP "$whatsapp"
  set_env SMS_PROVIDER "$sms_provider"
  [ "$sms_provider" = smsoffice ] && set_env SMSOFFICE_KEY "$sms_key"
  [ "$sms_provider" = gosms ] && set_env GOSMS_KEY "$sms_key"
  if [ "$sms_provider" = twilio ]; then
    set_env TWILIO_ACCOUNT_SID "$(ask 'Twilio Account SID' '')"
    set_env TWILIO_AUTH_TOKEN "$(ask 'Twilio Auth Token' '')"
  fi
  if [ -z "$sms_provider" ]; then
    # without SMS nobody can sign in, so take guest orders until SMS is configured
    set_env ORDERS_REQUIRE_LOGIN 0
    echo "  No SMS yet: guest checkout is on (ORDERS_REQUIRE_LOGIN=0). Add SMS later in $ENV_FILE and set it back to 1."
  fi
  NEW_ADMIN_URL="https://$domain/$admin_path"
}

install_docker() {
  if command -v docker >/dev/null 2>&1; then return; fi
  say "Installing Docker"
  curl -fsSL https://get.docker.com | sh
}

firewall() {
  command -v ufw >/dev/null 2>&1 || return 0
  say "Firewall: only SSH, HTTP and HTTPS"
  ufw allow OpenSSH >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
  ufw allow 443/udp >/dev/null   # HTTP/3
  ufw --force enable >/dev/null
}

check_dns() {
  local domain ip_dns ip_server
  domain=$(grep '^DOMAIN=' "$ENV_FILE" | cut -d= -f2)
  ip_dns=$(getent ahostsv4 "$domain" | awk 'NR==1 {print $1}' || true)
  ip_server=$(curl -fsS -4 --max-time 5 https://api.ipify.org || true)
  if [ -n "$ip_server" ] && [ "$ip_dns" != "$ip_server" ]; then
    say "Note: $domain points to '${ip_dns:-nothing}', this server is $ip_server."
    echo "  Point the domain's A records (@ and www) to $ip_server — HTTPS starts working once DNS has updated."
  fi
}

start() {
  say "Building and starting the shop (first time takes a few minutes)"
  docker compose --env-file "$ENV_FILE" up -d --build
  say "Waiting for the shop to answer"
  for _ in $(seq 1 60); do
    if docker compose --env-file "$ENV_FILE" exec -T web python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health/', timeout=3)" >/dev/null 2>&1; then
      echo "  ✓ running"
      return
    fi
    sleep 3
  done
  echo "  The shop didn't answer yet — check: docker compose logs web"
}

schedule_backups() {
  say "Nightly backup at 03:30 (keeps 14 days in ~/triada-backups)"
  local line
  line="30 3 * * * cd $(pwd) && bash deploy/backup.sh >>/var/log/triada-backup.log 2>&1"
  (crontab -l 2>/dev/null | grep -v 'deploy/backup.sh'; echo "$line") | crontab -
}

if [ "${1-}" = "--env-only" ]; then   # just write .env.production (e.g. on your own computer first)
  write_env
  [ -n "${NEW_ADMIN_URL:-}" ] && echo "Admin: $NEW_ADMIN_URL  login: owner / $ADMIN_PASSWORD"
  exit 0
fi
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo: sudo bash deploy/setup.sh"; exit 1; }
install_docker
firewall
write_env
check_dns
start
schedule_backups

say "Done"
if [ -n "${NEW_ADMIN_URL:-}" ]; then
  echo "  Admin:    $NEW_ADMIN_URL"
  echo "  Login:    owner / $ADMIN_PASSWORD"
  echo "  Write these down now and change the password after the first login."
  echo "  (Everything is stored in $ENV_FILE on this server — keep that file private.)"
fi
echo "  Updates:  bash deploy/update.sh      Backups: bash deploy/backup.sh"
