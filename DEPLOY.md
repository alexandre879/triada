# Deploying Triada

One server runs everything with Docker: PostgreSQL, the shop (Django + the React storefront + the admin) and
Caddy, which gets the HTTPS certificate automatically. This whole setup was rehearsed end to end (HTTPS, orders,
backup → restore) before release.

## Before you start

| You need | Notes |
|---|---|
| A server | Any Ubuntu 22.04 / 24.04 VPS with 2 GB RAM (Hetzner, DigitalOcean, a Georgian host…). You get an IP address and SSH access. |
| A domain | e.g. `triada.ge`. At your domain registrar create two **A records** pointing to the server's IP: `@` (the domain itself) and `www`. |
| SMS provider | For the sign-in codes. smsoffice.ge or gosms.ge are cheapest for Georgian numbers; Twilio also works. Register the sender name `TRIADA`. Without it the setup turns on guest checkout until you add SMS. |
| Telegram bot (optional) | A message for every new order: create a bot with @BotFather, put its token and your chat ID in `.env.production`. |
| Bank credentials (later) | Card payments switch on by themselves once `BOG_*` / `TBC_*` are filled in (README → card payments). |

## 1. Set up the server (one command)

```bash
ssh root@YOUR-SERVER-IP
apt-get update && apt-get install -y git
git clone https://github.com/alexandre879/triada.git && cd triada
sudo bash deploy/setup.sh
```

The repository is private: when `git clone` asks for a password, use a GitHub **personal access token** (GitHub →
Settings → Developer settings → Fine-grained tokens, read-only access to this repository), or add the server's SSH
key as a **deploy key** and clone `git@github.com:alexandre879/triada.git`.

`setup.sh` installs Docker, opens only SSH/HTTP/HTTPS in the firewall, asks for your domain, SMS provider and
WhatsApp number, **generates every password and secret itself**, starts the shop and schedules a nightly backup.
At the end it prints the admin address (a private path) and the admin password — write them down.
Everything is stored in `.env.production` on the server (readable only by root; never commit it).

Open `https://your-domain` — the HTTPS certificate is issued automatically on the first visit once DNS points to the
server (allow a minute). Database migrations run on every start.

## 2. Check before announcing

1. Admin: log in, **change the password**, set real prices, upload product photos (phone photos are fine — they're resized and converted automatically).
2. On your phone: open the shop, sign in with your number (the SMS code must arrive), place a cash-on-delivery order, pin the location on the map.
3. In the admin: open the order, use "📍 Google Maps" and **ბეჭდვა** (printable slip), change the status and see the customer's timeline update.
4. Fill in README → "Still to fill in" (contact details, legal name and ID).

## Updating

```bash
cd triada && bash deploy/update.sh
```

Takes a backup, pulls the latest version from GitHub, rebuilds, restarts and checks that the shop answers.
Every push to GitHub is checked first (tests, lint, app bundles, Docker build — the **checks** tab on GitHub);
update the server only when those are green.

## Backups

A backup of the database and the product photos runs every night at 03:30 into `~/triada-backups` (14 days kept);
run `bash deploy/backup.sh` any time for an extra one. **Copy them off the server** regularly (or store photos in
Cloudflare R2 / S3 with the `S3_*` settings).

Restore the database from a backup:

```bash
gunzip -c ~/triada-backups/db-2026-11-20_0330.sql.gz | docker compose exec -T db psql -U triada triada
```

## Settings worth knowing

| Setting | What it does |
|---|---|
| `ORDERS_REQUIRE_LOGIN=1` | Orders need phone sign-in (verified numbers, no fake orders). `0` = guest checkout, e.g. while SMS isn't set up yet. |
| `AUTH_DAILY_SMS_LIMIT` | Most sign-in codes sent per day for the whole shop (caps SMS cost if someone abuses the form). |
| `PAYMENT_TEST_MODE` | Must stay `0` on the live site. |
| `AXES_FAILURE_LIMIT` | Admin login: wrong passwords allowed before that username is locked from that IP for an hour (default 5). Locked yourself out? `docker compose exec web python backend/manage.py axes_reset` |
| `MAP_TILES_URL` | Map tiles for the checkout map. Empty = OpenStreetMap (free). For heavy traffic use a tile service with a key (e.g. MapTiler). |
| `ANTHROPIC_API_KEY` | Turns on the AI shopping assistant (Claude). It answers from the live catalogue, prices and help pages, shows product cards and order status, in the language selected on the site. Without a key the button doesn't appear. Set a monthly spend limit in the Anthropic console. |
| `ASSISTANT_DAILY_LIMIT` | Most assistant replies per day for the whole shop (default 2000); each visitor can also send at most 40 messages an hour. |
| `SENTRY_DSN` | Error reports by email (sentry.io). |

## Mobile app

See [mobile/README.md](mobile/README.md). In short: set the shop's address in `mobile/eas.json`, build the Android
file with `eas build -p android --profile apk`, put it on the site as `public/download/triada.apk`, set
`CONFIG.app.apk = '/download/triada.apk'` in `src/data.js` and redeploy. The "get the app" offer on phones then
links to it. Google Play and the App Store need developer accounts ($25 once / $99 per year).
