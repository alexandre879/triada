# Deploying Triada

One server runs everything with Docker: PostgreSQL, the shop (Django + the React storefront + the admin) and
Caddy, which gets the HTTPS certificate automatically. A small VPS (2 GB RAM, Ubuntu 24.04) is plenty.

## Before you start

| You need | Notes |
|---|---|
| A domain | e.g. `triada.ge`. Point two DNS **A records** at the server's IP: `triada.ge` and `www.triada.ge`. |
| An SMS provider account | **Required.** Customers sign in with an SMS code, and placing an order needs sign-in. smsoffice.ge or gosms.ge are cheapest for Georgian numbers; Twilio also works. Register the sender name `TRIADA` with the provider. |
| Telegram bot (optional) | Get a message for every new order: create a bot with @BotFather, put its token and your chat ID in the settings. |
| Bank credentials (later) | Card payments switch on by themselves once `BOG_*` / `TBC_*` are filled in (see README → card payments). |

## 1. Install

```bash
# on the server
curl -fsSL https://get.docker.com | sh
git clone git@github.com:alexandre879/triada.git && cd triada      # private repo: add the server's SSH key to GitHub (Deploy keys)
cp .env.production.example .env.production
nano .env.production
```

Fill in at least:

| Setting | Value |
|---|---|
| `DOMAIN`, `SITE_URL` | `triada.ge`, `https://triada.ge` |
| `DJANGO_SECRET_KEY` | run `python3 -c "import secrets; print(secrets.token_urlsafe(50))"` |
| `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS` | your domain (already prepared for `triada.ge`) |
| `ADMIN_URL` | a private path only you know, e.g. `manage-k7q2/` → admin at `https://triada.ge/manage-k7q2/` |
| `POSTGRES_PASSWORD` | a long random password |
| `DJANGO_SUPERUSER_USERNAME`, `DJANGO_SUPERUSER_PASSWORD` | your first admin login (created on the first start) |
| `SMS_PROVIDER` + its key | `smsoffice` + `SMSOFFICE_KEY`, or `gosms` + `GOSMS_KEY`, or `twilio` + `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` |
| `SHOP_WHATSAPP` | your WhatsApp number, e.g. `995555123456` (also shows the WhatsApp button) |
| `GEOCODER_EMAIL` | your email — OpenStreetMap asks for a contact for the address lookup on the checkout map |

Never commit `.env.production` (it's in `.gitignore`).

## 2. Start

```bash
docker compose --env-file .env.production up -d --build
docker compose logs -f web          # wait for "Listening at: http://0.0.0.0:8000", then Ctrl+C
```

Open `https://triada.ge` — the certificate is issued on the first visit (allow a minute).
On every start the app applies database migrations and adds the starter products if the catalogue is empty.

## 3. Check before announcing

1. Admin (`/<ADMIN_URL>`): log in, change the password, set real prices, upload product photos (phone photos are fine — they're resized and converted automatically).
2. On your phone: open the shop, sign in with your number (the SMS code must arrive), place a cash-on-delivery order, pin the location on the map.
3. Check the order in the admin: the "📍 Google Maps" link opens the pin; change its status and see the customer's timeline update.
4. Fill in the remaining items in README → "Still to fill in" (contact details, legal name and ID).

## Updating

```bash
cd triada && git pull
docker compose --env-file .env.production up -d --build
```

## Backups (do this from day one)

```bash
# database → a dated file; run daily from cron and copy the files off the server
docker compose exec -T db pg_dump -U triada triada | gzip > ~/backups/triada-$(date +%F).sql.gz

# uploaded product photos
docker run --rm -v triada_media:/media -v ~/backups:/backup alpine tar czf /backup/media-$(date +%F).tgz -C /media .
```

(The volume prefix is the project folder name — check with `docker volume ls`.) To store photos in Cloudflare R2 / S3
instead of the server disk, set the `S3_*` settings.

## Settings worth knowing

| Setting | What it does |
|---|---|
| `ORDERS_REQUIRE_LOGIN=1` | Orders need phone sign-in (verified numbers, no fake orders). `0` = guest checkout, e.g. while SMS isn't set up yet. |
| `AUTH_DAILY_SMS_LIMIT` | Most sign-in codes sent per day for the whole shop (caps SMS cost if someone abuses the form). |
| `PAYMENT_TEST_MODE` | Must stay `0` on the live site. |
| `AXES_FAILURE_LIMIT` | Admin login: wrong passwords allowed before that username is locked from that IP for an hour (default 5). Locked yourself out? `docker compose exec web python backend/manage.py axes_reset` |
| `MAP_TILES_URL` | Map tiles for the checkout map. Empty = OpenStreetMap (free). For heavy traffic use a tile service with a key (e.g. MapTiler). |
| `SENTRY_DSN` | Error reports by email (sentry.io). |

## Mobile app

See [mobile/README.md](mobile/README.md). In short: set the shop's address in `mobile/eas.json`, build the Android
file with `eas build -p android --profile apk`, put it on the site as `public/download/triada.apk`, set
`CONFIG.app.apk = '/download/triada.apk'` in `src/data.js` and redeploy. The "get the app" offer on phones then
links to it. Google Play and the App Store need developer accounts ($25 once / $99 per year).
