# ტრიადა • Triad — online store

Storefront for Triad's handmade Georgian leather goods. It has a **React** frontend (Vite) with a dark luxury design, a **Django + Django REST Framework** API, and a Georgian admin panel (Django admin with the [Unfold](https://unfoldadmin.com) theme) for running the shop.

```
src/                 React storefront (components, pages, data.js = texts & starter catalogue)
public/              Photos, fonts (incl. Triada Mtavruli), app icons, rendered product art, service worker
backend/config/      Django settings and URLs
backend/shop/        Models, DRF API, accounts, payments, SMS, admin, tests
mobile/              React Native (Expo) app for Android and iPhone — see mobile/README.md
scripts/             Fonts, icons, product art, catalogue export
deploy/, Dockerfile  Production (see DEPLOY.md)
```

Georgian headings and labels are set in **Mtavruli** (same-height capitals) with "Triada Mtavruli", a version of
Noto Georgian made by `scripts/build-mtavruli.py`. The page text itself stays ordinary Georgian, so search engines,
copy-paste and screen readers see normal words.

## Run locally

Needs Node 20+ and Python 3.12+.

```bash
npm install
npm run setup:api                                   # venv, dependencies, migrations, starter products
backend/.venv/bin/python backend/manage.py createsuperuser
npm run dev                                         # React on :5173, Django on :8000
```

- Shop: http://localhost:5173
- Admin: http://localhost:8000/admin/

For local development, create `backend/.env` containing `DJANGO_DEBUG=1`. Every other setting is listed in [backend/.env.example](backend/.env.example).

## Pages

| URL | What it is |
|---|---|
| `/` | Home: showcase, categories, best-sellers, promo, personalisation, TikTok |
| `/shop`, `/shop/<category>` | Catalogue with search, colour, price and personalisation filters (kept in the URL, so they can be shared) |
| `/product/<id>` | Product page: options, engraving preview, related products, recently viewed |
| `/personalize` | Personalisation studio |
| `/corporate` | Corporate gifts and request form |
| `/about`, `/help`, `/terms`, `/privacy` | Story, help centre (delivery, payment, returns, sizing, care, FAQ, contact), legal pages |
| `/wishlist`, `/checkout`, `/order` | Saved items, checkout with promo codes and a delivery map, order tracking |
| `/account` | Phone sign-in, my orders, saved details |
| `/app` | Install the app (Android / iPhone steps, store links once published) |

## What runs where

| Area | How it works |
|---|---|
| Products & prices | Stored in the database and edited in the admin (**პროდუქტები**). The storefront loads them from `/api/catalog/`. If the API can't be reached, it falls back to the copy bundled in `src/data.js`. |
| Checkout | `POST /api/cart/quote/` shows live totals; `POST /api/orders/` places the order. The server recalculates every price, the engraving fee, discounts and the delivery cost, so prices sent from the browser are ignored. |
| Card payments | Bank of Georgia and TBC. The customer pays on the bank's secure page; our server then asks the bank for the result (callbacks are never trusted on their own), and the order is marked **paid** automatically. Admin: payment status column, **ონლაინ გადახდები** tab, "sync with bank" and "refund" actions (refunds only for cancelled orders). |
| Promo codes | Admin → **პრომო კოდები**: percentage or fixed amount, minimum order, start/end dates and a usage limit (counted safely even with simultaneous orders). Customers enter the code at checkout. |
| Customer accounts | No passwords: customers sign in with their phone number and a one-time SMS code; one account per number. Placing an order requires sign-in (`ORDERS_REQUIRE_LOGIN`), so every order has a verified number. Website: HttpOnly cookie; app: Bearer token. Admin → **კლიენტები**. |
| Delivery map | Optional pin at checkout (OpenStreetMap + Leaflet, "use my location"); the street is filled in automatically. The admin and the Telegram alert link the pin to Google Maps for the courier. |
| Reviews | Only customers whose delivered order contained the product can review it (one per product, editable). Stars on cards and product pages, and in Google results (structured data). Admin → **შეფასებები**: hide or reply. The "delivered" SMS invites a review. |
| Wishlist | Saved on the account when signed in, so the website and the app share it. |
| AI assistant | Glowing button bottom-right (Claude). Answers from the live catalogue, prices, fees and help pages, in the language selected on the site; shows product cards; checks order status (signed-in customers' own orders, or number + phone). Appears only once `ANTHROPIC_API_KEY` is set; per-visitor and daily limits cap the cost. Code: `backend/shop/assistant/`. After editing help texts in `src/data.js`, run `node scripts/export-assistant-knowledge.mjs`. |
| Gifts | "This is a gift" at checkout with an optional card message; the slip says "no price in the box". |
| Delivery | Tbilisi next day 10 ₾ or within a week 6 ₾; regions within a week: city 8 ₾, village 13 ₾, township 13 ₾; workshop pick-up free. Prices in `.env.production` (`SHOP_SHIPPING_*`); optional free delivery from an amount. |
| Order updates | Three steps — შეკვეთა მიღებულია → დადასტურებულია → გამოგზავნილია (received → confirmed → shipped) — each with an SMS (shipped: courier, tracking code, hotline), plus cancelled. The order page refreshes its status by itself and shows the courier box. |
| Product codes | Every product gets a unique code automatically (`BLT-1001`, `WLT-1002`, …; category prefix + running number), shown on the product page, in orders, slips and admin search, and searchable on the site. |
| Terms at checkout | The Terms and Conditions are shown in the checkout (key points + full text) and must be ticked; the server refuses orders without it and stores when and which version was accepted. |
| Review videos | Buyers can add a video (MP4/MOV/WebM, ≤ 28 MB) to their review; it appears after approval in Admin → შეფასებები. Videos stream with byte ranges (iPhone playback). |
| Printing | Admin → Orders → select → **ბეჭდვა**: one A5 slip per order for the workshop (embroidery text large) and the courier (address, QR code to the map pin, amount to collect). |
| Self-service | Customers can cancel an order while it's new and unpaid, and "order again" in one tap. |
| Search | Understands Georgian typed in Latin letters ("qamari", "safule", "chanta") as well as English. |
| Order tracking | Signed-in customers see all their orders in `/account`. Anyone can also track one with the order number + phone (`/order`). |
| Installable app | The website installs to the home screen (manifest + service worker, browsing works offline). Phones and tablets get a dismissible "get the app" offer. The native app is in `mobile/`. |
| Admin dashboard | `/admin/`: today's and 30-day sales, a 14-day revenue chart, orders by status, recent orders and top sellers. The sidebar shows badges for new orders and requests. |
| Order handling | Admin → **შეკვეთები**: filter, search, change status (bulk actions or on the order page), export to CSV/Excel. Each change is recorded and shown to the customer. |
| SEO | Per-page titles and descriptions, product structured data, `/sitemap.xml` and `/robots.txt`. |
| Corporate requests | Form on the home page → `POST /api/inquiries/` → admin → **კორპორატიული მოთხოვნები**. |
| Alerts | Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` to receive a Telegram message for every new order or request. |
| Abuse protection | Rate limits on orders, requests and order lookups (DRF throttling), plus input validation on every field. |

### API

| Method | URL | Purpose |
|---|---|---|
| GET | `/api/catalog/` | Active products and the shop's fees and options |
| GET | `/api/products/`, `/api/products/<id>/` | Products |
| POST | `/api/cart/quote/` | Cart totals (items, delivery method, promo code) |
| POST | `/api/orders/` | Place an order |
| POST | `/api/orders/<number>/pay/` | Start a card payment → bank payment page URL |
| POST | `/api/orders/<number>/payment/` | Re-check payment status with the bank |
| POST | `/api/payments/<bog\|tbc>/callback/` | Bank notifications |
| GET | `/api/orders/<number>/?phone=` | Track an order (the signed-in owner needs no phone) |
| POST | `/api/auth/code/`, `/api/auth/verify/` | Sign in: SMS code → session (website) or token (app, `client: "app"`) |
| POST | `/api/auth/logout/` | Sign out (`all: true` = every device) |
| GET / PATCH | `/api/account/`, GET `/api/account/orders/` | Profile, my orders |
| GET | `/api/geo/reverse/?lat=&lng=` | Street name for a map pin |
| GET / POST / DELETE | `/api/products/<id>/reviews/` | Reviews and rating summary; write/edit/delete your own (verified buyers) |
| GET | `/api/account/reviewable/` | Delivered items you haven't reviewed yet |
| GET / PUT | `/api/account/wishlist/` | Saved items (shared by the website and the app) |
| POST | `/api/orders/<number>/cancel/` | Cancel your own new, unpaid order |
| POST | `/api/inquiries/` | Corporate request |
| POST | `/api/assistant/chat/` | AI assistant: the conversation in, the reply streamed back (server-sent events) |
| GET | `/api/health/` | Health check |

Validation errors come back as `{"error": "validation", "fields": {"customer.phone": "invalid", "items.0.size": "required"}}`.

## Going live with card payments

1. Sign a merchant (e-commerce) agreement with **Bank of Georgia** and/or **TBC**.
2. Put the site on its real domain with HTTPS and set `SITE_URL`, e.g. `https://triadasell.com`.
3. Add the credentials (see `backend/.env.example`):
   - **BOG**: `BOG_CLIENT_ID`, `BOG_CLIENT_SECRET`
   - **TBC**: `TBC_API_KEY`, `TBC_CLIENT_ID`, `TBC_CLIENT_SECRET`. Also register `<SITE_URL>/api/payments/tbc/callback/` as the callback URL in the TBC merchant dashboard.
4. Keep `PAYMENT_TEST_MODE=0` in production. The test bank exists only for development and demos.
5. Make one small real payment, then refund it from the admin (cancel the order first, then use the refund action).

Each bank appears at checkout only once its credentials are set. If both are enabled, the customer chooses which bank's payment page to use. Liberty Bank can be added the same way (`shop/payments/`) once they provide their integration specification.

## Admin translations

Unfold doesn't ship Georgian, so its interface strings are translated in `backend/locale/ka/LC_MESSAGES/django.po`. After editing that file, run `python manage.py build_locale`. This compiles it without needing GNU gettext installed.

## Tests

```bash
npm run test:api        # Django: 92 tests
npm run lint            # storefront code
cd mobile && npx expo lint && npx expo-doctor
```

## Deploy

Step by step in **[DEPLOY.md](DEPLOY.md)**: Docker Compose on one server (PostgreSQL + the shop + Caddy for HTTPS),
the settings to fill in, checks before launch, updates and backups.

## Still to fill in

- Real prices. Only the belts' 25 ₾ comes from TikTok; change the rest in the admin.
- Delivery fees, engraving fee and free-delivery threshold: `SHOP_*` variables.
- WhatsApp number (`SHOP_WHATSAPP` — this also turns on the floating WhatsApp button), plus phone, email and address in `src/data.js` → `CONFIG`.
- Terms and privacy pages (`src/legal.js`) are a starting template that matches how the store works. Have them reviewed and add your registered business name and ID (`CONFIG.legalName`, `CONFIG.legalId`). Banks ask for these pages before enabling card payments.
- SMS provider (required for sign-in) and the bank credentials for card payments — see DEPLOY.md.
- The domain is `triadasell.com` (in `.env.production.example`, `mobile/eas.json` and the CI app build); `triadasell.shop` forwards to it.
- App store accounts if you want the app in Google Play / the App Store (`mobile/README.md`).
