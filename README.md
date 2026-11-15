# ტრიადა • Triad — online store

Storefront for Triad's handmade Georgian leather goods. It has a **React** frontend (Vite) with a dark luxury design, a **Django + Django REST Framework** API, and a Georgian admin panel (Django admin with the [Unfold](https://unfoldadmin.com) theme) for running the shop.

```
src/                 React storefront (components, pages, data.js = texts & starter catalogue)
public/img/          Photos taken from the TikTok account
backend/config/      Django settings and URLs
backend/shop/        Models, DRF API, admin, Telegram alerts, tests
scripts/             export-catalog.mjs (data.js → backend/shop/seed/catalog.json)
```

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
| `/wishlist`, `/checkout`, `/order` | Saved items, checkout with promo codes, order tracking |

## What runs where

| Area | How it works |
|---|---|
| Products & prices | Stored in the database and edited in the admin (**პროდუქტები**). The storefront loads them from `/api/catalog/`. If the API can't be reached, it falls back to the copy bundled in `src/data.js`. |
| Checkout | `POST /api/cart/quote/` shows live totals; `POST /api/orders/` places the order. The server recalculates every price, the engraving fee, discounts and the delivery cost, so prices sent from the browser are ignored. |
| Card payments | Bank of Georgia and TBC. The customer pays on the bank's secure page; our server then asks the bank for the result (callbacks are never trusted on their own), and the order is marked **paid** automatically. Admin: payment status column, **ონლაინ გადახდები** tab, "sync with bank" and "refund" actions (refunds only for cancelled orders). |
| Promo codes | Admin → **პრომო კოდები**: percentage or fixed amount, minimum order, start/end dates and a usage limit (counted safely even with simultaneous orders). Customers enter the code at checkout. |
| Order tracking | `/order` page and `GET /api/orders/<number>/?phone=…`. A customer needs both the order number and the phone number they used. |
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
| GET | `/api/orders/<number>/?phone=` | Track an order |
| POST | `/api/inquiries/` | Corporate request |
| GET | `/api/health/` | Health check |

Validation errors come back as `{"error": "validation", "fields": {"customer.phone": "invalid", "items.0.size": "required"}}`.

## Going live with card payments

1. Sign a merchant (e-commerce) agreement with **Bank of Georgia** and/or **TBC**.
2. Put the site on its real domain with HTTPS and set `SITE_URL`, e.g. `https://triada.ge`.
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
npm run test:api
```

## Deploy (one server)

```bash
npm ci && npm run build                                  # React → dist/
pip install -r backend/requirements.txt
cd backend
python manage.py migrate && python manage.py seed_catalog && python manage.py build_locale && python manage.py collectstatic --noinput
gunicorn config.wsgi -b 0.0.0.0:$PORT
```

Django serves the built React app, the API and the admin together; WhiteNoise handles the static files. In production, set `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS`, and usually `DATABASE_URL` (Postgres) and `DJANGO_BEHIND_PROXY=1`.

## Still to fill in

- Real prices. Only the belts' 25 ₾ comes from TikTok; change the rest in the admin.
- Delivery fees, engraving fee and free-delivery threshold: `SHOP_*` variables.
- WhatsApp number (`SHOP_WHATSAPP` — this also turns on the floating WhatsApp button), plus phone, email and address in `src/data.js` → `CONFIG`.
- Terms and privacy pages (`src/legal.js`) are a starting template that matches how the store works. Have them reviewed and add your registered business name and ID (`CONFIG.legalName`, `CONFIG.legalId`). Banks ask for these pages before enabling card payments.
- Online card payments: connect TBC Pay or BOG iPay once a merchant account is ready (the checkout already shows "card · coming soon").
