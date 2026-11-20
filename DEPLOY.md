# Deploying Triada

One server runs everything with Docker: PostgreSQL, the shop (Django + the React storefront + the admin) and
Caddy, which gets the HTTPS certificate automatically. This whole setup was rehearsed end to end (HTTPS, orders,
backup → restore) before release.

## Before you start

| You need | Notes |
|---|---|
| A server | Any Ubuntu 22.04 / 24.04 VPS with 2 GB RAM (Hetzner, DigitalOcean, a Georgian host…). You get an IP address and SSH access. |
| A domain | e.g. `triadasell.com`. At your domain registrar create two **A records** pointing to the server's IP: `@` (the domain itself) and `www`. |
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

## Sharing a server with another site (the salon-platform droplet)

The shop runs on the `salon-platform` droplet next to the salon platform, whose Caddy already serves ports 80/443.
There the shop starts **without its own Caddy** (`deploy/shared-proxy.yml`): only the database and the app, which
listens on `172.17.0.1:8100` (the Docker host address — not reachable from the internet). `.env.production` on the
server contains `COMPOSE_FILE=docker-compose.yml:deploy/shared-proxy.yml`, so every `docker compose` command and
`deploy/update.sh` / `backup.sh` use it automatically.

The salon's Caddy forwards the shop's domain. This block is in `/root/salon/deploy/Caddyfile` on the server —
**also add it to the salon project's own copy of that file**, or the next salon redeploy removes it:

```caddyfile
# ---- Triada shop: triadasell.com (main address) — runs in /root/triada, see its DEPLOY.md ----
www.triadasell.com {
	redir https://triadasell.com{uri} permanent
}

triadasell.com {
	@compress not path /api/assistant/*
	encode @compress zstd gzip
	request_body {
		max_size 30MB
	}
	header -Server
	reverse_proxy 172.17.0.1:8100
}

# the shop's first address: forwards every page to triadasell.com
# (only smsoffice.ge delivery reports are still answered here — their callback URL was set with .shop)
triadasell.shop, www.triadasell.shop {
	handle /api/sms/* {
		reverse_proxy 172.17.0.1:8100
	}
	handle {
		redir https://triadasell.com{uri} permanent
	}
}
```

After editing it, load it without downtime (an invalid file is refused and the old configuration keeps running):

```bash
docker cp /root/salon/deploy/Caddyfile beauty-salon-caddy-1:/tmp/Caddyfile.current
docker exec beauty-salon-caddy-1 caddy reload --config /tmp/Caddyfile.current --adapter caddyfile
```

Why the copy: the salon container mounts that one file, and Docker keeps showing the container the file as it was
when the container started if the file was later replaced (editors and uploads usually replace it). Reloading
`/etc/caddy/Caddyfile` inside the container would then silently load the old version ("config is unchanged").
A container restart also picks up the current file, but takes all salon sites offline for a few seconds.

**Updating the shop there** (from your computer, after committing):

```bash
SSH_OPTS="-i ~/.ssh/digitalocean_ed25519" bash deploy/ship.sh root@104.248.240.165
```

DNS for `triadasell.com` (main) and `triadasell.shop` (forwards to .com) is in DigitalOcean (Networking → Domains):
A records `@` and `www` → 104.248.240.165 for both. `.env.production` lists both in `DJANGO_ALLOWED_HOSTS`.

## SMS (smsoffice.ge)

1. In smsoffice.ge: register the sender name **TRIADA** (up to 11 Latin letters/digits) and wait until it's active,
   turn on **API access** on the profile page, top up the balance, and copy the **API key**.
2. On the server, in the project folder (the key is typed hidden, never shown or saved in the shell history):
   ```bash
   bash deploy/set-env.sh SMS_PROVIDER smsoffice
   bash deploy/set-env.sh SMSOFFICE_KEY
   ```
3. Delivery reports: in smsoffice.ge set the callback URL to
   `https://triadasell.com/api/sms/smsoffice/<SMS_CALLBACK_TOKEN>/` (the token is in `.env.production`; the older
   `https://triadasell.shop/…` address keeps working too).
   Each order's SMS then shows ✅ received / ❌ not received in the admin (order page → SMS, and **SMS შეტყობინებები**).

The dashboard shows the SMS balance (red below `SMS_LOW_BALANCE`) and failed SMS; if the balance runs out or the key
or sender name is wrong, a Telegram alert is sent (when Telegram is set up). Every order SMS is fitted into one
160-character message.

## PayPal

PayPal appears at checkout as its own option as soon as its two keys are set. PayPal has no lari, so the customer is
charged in US dollars (or euros) at the National Bank of Georgia's official rate of the day; checkout shows the
approximate amount, PayPal shows the exact one, and the admin shows what was charged (order → ონლაინ გადახდები).

1. A **PayPal Business** account for the shop (paypal.com → Sign up → Business), verified, with a card or bank account
   for withdrawals. Georgia is supported for sending, receiving and withdrawing.
2. **developer.paypal.com** → sign in with that account → **Apps & Credentials** → switch to **Live** → **Create App**
   ("Triada", type Merchant) → copy the **Client ID** and the **Secret**.
3. On the server, in the project folder — one command; it asks for the Client ID and the Secret (typed hidden), saves
   them, restarts the shop and checks with PayPal that everything works:
   ```bash
   bash deploy/set-paypal.sh
   ```
   It ends with ✓ lines: keys accepted by PayPal, today's dollar rate, PayPal offered at checkout, webhook registered.
   Check again any time (nothing is charged or changed):
   `docker compose --env-file .env.production exec web python backend/manage.py check_paypal`
4. Recommended — **webhook** (finishes a payment even if the customer closes the window right after paying): in the
   same app → **Webhooks → Add webhook** → URL `https://triadasell.com/api/payments/paypal/callback/` → events
   *Checkout order approved*, *Payment capture completed*, *Payment capture denied*, *Payment capture refunded*.
   The shop never trusts a webhook's content: it always asks PayPal for the real status.
5. Optional: `PAYPAL_CURRENCY=EUR` instead of dollars; `PAYPAL_RATE_MARKUP=3` adds 3 % on top of the rate (PayPal
   keeps a fee on each payment and converts when you withdraw).

Refunds: cancel the order, then Admin → შეკვეთები → select it → **თანხის დაბრუნება** — the money goes back
through PayPal in the same currency. Test mode: `PAYPAL_MODE=sandbox` with sandbox keys works only together with
`PAYMENT_TEST_MODE=1` (local testing), so test money can never be taken on the live shop.

## Settings worth knowing

| Setting | What it does |
|---|---|
| `ORDERS_REQUIRE_LOGIN=1` | Orders need phone sign-in (verified numbers, no fake orders). `0` = guest checkout, e.g. while SMS isn't set up yet. |
| `AUTH_DAILY_SMS_LIMIT` | Most sign-in codes sent per day for the whole shop (caps SMS cost if someone abuses the form). |
| `SHOP_SHIPPING_*` | Delivery prices: Tbilisi next day (`_TBILISI_EXPRESS`, 10) / within a week (`_TBILISI`, 6); regions within a week: city (`_REGIONS`, 8), village (`_VILLAGE`, 13), township (`_TOWNSHIP`, 13). `SHOP_FREE_SHIPPING_FROM` = free delivery from that amount (0 = off). |
| `COURIER_NAME`, `COURIER_PHONE`, `COURIER_TRACKING_URL` | The courier company. When an order is set to **გამოგზავნილია** the customer gets an SMS and sees the courier, its hotline and the parcel's tracking code/link on the order page. Enter each parcel's tracking code on the order (section **კურიერი**) before switching it to გამოგზავნილია. |
| `SMS_EVENTS` | Which steps send the customer an SMS — by default the three steps and a cancellation: `created,confirmed,shipped,cancelled`. Needs an SMS provider. |
| `MAX_VIDEO_UPLOAD_MB` | Largest review video (default 28 MB; the web server refuses anything over 30 MB). Videos show on the site only after you approve them (Admin → შეფასებები → filter "ვიდეო"). |
| `PAYMENT_METHODS` | Ways to pay outside the site. Default `cod` = cash, hand to hand (to the courier or at pick-up). `cod,transfer` adds bank transfer. PayPal is added automatically once its keys are set. |
| `PAYMENT_PROVIDERS` | Bank card payments (BOG / TBC) — off (empty) by default. `bog,tbc` plus the bank's keys turns them back on; update the payment lines in Terms (`src/legal.js`) then too. |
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
