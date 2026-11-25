"""
Django settings for the Triada store.

Configuration comes from environment variables (or backend/.env in development).
See backend/.env.example for every option.
"""
import os
from decimal import Decimal
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured
from django.templatetags.static import static
from django.urls import reverse_lazy

BASE_DIR = Path(__file__).resolve().parent.parent      # backend/
PROJECT_DIR = BASE_DIR.parent                          # repo root
FRONTEND_DIST = PROJECT_DIR / 'dist'                   # `npm run build` output


def _load_dotenv(path: Path) -> None:
    """Minimal .env loader (KEY=value lines) so no extra dependency is needed."""
    if not path.exists():
        return
    for raw in path.read_text(encoding='utf-8').splitlines():
        line = raw.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        key, value = line.split('=', 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv(BASE_DIR / '.env')


def env_bool(name: str, default: bool = False) -> bool:
    return os.environ.get(name, str(default)).strip().lower() in {'1', 'true', 'yes', 'on'}


def env_list(name: str, default: str = '') -> list[str]:
    return [v.strip() for v in os.environ.get(name, default).split(',') if v.strip()]


DEBUG = env_bool('DJANGO_DEBUG', False)

SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY', '')
if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured('Set DJANGO_SECRET_KEY (see backend/.env.example).')
    SECRET_KEY = 'dev-only-insecure-key-change-me'

ALLOWED_HOSTS = env_list('DJANGO_ALLOWED_HOSTS', 'localhost,127.0.0.1')
ALLOWED_HOSTS += [h for h in ('localhost', '127.0.0.1') if h not in ALLOWED_HOSTS]  # container health checks
CSRF_TRUSTED_ORIGINS = env_list('DJANGO_CSRF_TRUSTED_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173')
# a refused admin form (sent twice, or from an old tab) leads back into the admin instead of a bare 403 page
CSRF_FAILURE_VIEW = 'shop.csrf.csrf_failure'

INSTALLED_APPS = [
    'unfold',                                 # modern admin theme — must precede django.contrib.admin
    'shop',
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'rest_framework',
    'axes',                                   # admin login: lock out password guessing
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'whitenoise.middleware.WhiteNoiseMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
    'axes.middleware.AxesMiddleware',
]

ROOT_URLCONF = 'config.urls'

# ---- Admin login protection (django-axes): 5 wrong passwords → that username is locked from that IP for an hour ----
AUTHENTICATION_BACKENDS = ['axes.backends.AxesStandaloneBackend', 'django.contrib.auth.backends.ModelBackend']
AXES_FAILURE_LIMIT = int(os.environ.get('AXES_FAILURE_LIMIT') or 5)
AXES_COOLOFF_TIME = 1  # hours
AXES_LOCKOUT_PARAMETERS = [['username', 'ip_address']]
AXES_RESET_ON_SUCCESS = True
AXES_LOCKOUT_TEMPLATE = 'shop/admin_locked.html'
# the real visitor IP behind Caddy (X-Forwarded-For), not the proxy's
AXES_IPWARE_PROXY_COUNT = int(os.environ.get('NUM_PROXIES') or 0) or None
AXES_IPWARE_META_PRECEDENCE_ORDER = ['HTTP_X_FORWARDED_FOR', 'REMOTE_ADDR']

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],        # admin dashboard override
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

# SQLite by default; set DATABASE_URL=postgres://… for PostgreSQL in production
DATABASES = {
    'default': dj_database_url.parse(
        os.environ.get('DATABASE_URL') or f'sqlite:///{BASE_DIR / "db.sqlite3"}',  # empty value → SQLite too
        conn_max_age=600,
    )
}

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'ka'               # the admin is always Georgian (no browser-language switching)
LOCALE_PATHS = [BASE_DIR / 'locale']   # Georgian strings for the Unfold admin theme
LANGUAGES = [('ka', 'ქართული'), ('en', 'English')]
TIME_ZONE = 'Asia/Tbilisi'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
# Serve the built React app (dist/) at the site root: /assets/…, /img/…
WHITENOISE_ROOT = FRONTEND_DIST if FRONTEND_DIST.exists() else None
# Vite puts content-hashed bundles in /assets/ → safe to cache forever
WHITENOISE_IMMUTABLE_FILE_TEST = lambda path, url: url.startswith('/assets/')  # noqa: E731
# other files (photos, fonts, icons) keep their names between deploys: cache them for a week
WHITENOISE_MAX_AGE = 0 if DEBUG else 7 * 24 * 3600


def _revalidate(headers, path, url):
    """The service worker, app manifest and raw index must be re-checked on every visit so updates reach installed apps."""
    if url in ('/sw.js', '/manifest.webmanifest', '/index.html') or url.startswith('/.well-known/'):
        headers['Cache-Control'] = 'no-cache'


WHITENOISE_ADD_HEADERS_FUNCTION = _revalidate

# Uploaded product photos. Local disk by default (needs a persistent volume in production);
# set S3_BUCKET to use S3 / Cloudflare R2 / DigitalOcean Spaces instead.
MEDIA_URL = '/media/'
MEDIA_ROOT = Path(os.environ.get('MEDIA_ROOT', BASE_DIR / 'media'))
S3_BUCKET = os.environ.get('S3_BUCKET', '')
STORAGES = {
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
    'staticfiles': {
        'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage' if DEBUG
        else 'whitenoise.storage.CompressedManifestStaticFilesStorage',
    },
}
if S3_BUCKET:
    STORAGES['default'] = {
        'BACKEND': 'storages.backends.s3.S3Storage',
        'OPTIONS': {
            'bucket_name': S3_BUCKET,
            'endpoint_url': os.environ.get('S3_ENDPOINT_URL') or None,      # R2 / Spaces endpoint
            'region_name': os.environ.get('S3_REGION') or None,
            'access_key': os.environ.get('S3_ACCESS_KEY_ID', ''),
            'secret_key': os.environ.get('S3_SECRET_ACCESS_KEY', ''),
            'custom_domain': os.environ.get('S3_PUBLIC_DOMAIN') or None,     # e.g. media.triadasell.com
            'querystring_auth': False,
            'file_overwrite': False,
            'object_parameters': {'CacheControl': 'public, max-age=31536000, immutable'},
        },
    }
MAX_IMAGE_UPLOAD_MB = 15
# customers' review videos: the web server in front refuses requests over 30 MB, so stay under it
MAX_VIDEO_UPLOAD_MB = int(os.environ.get('MAX_VIDEO_UPLOAD_MB') or 28)

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# the only login is the admin's — never fall through to /accounts/profile/
LOGIN_URL = 'admin:login'
LOGIN_REDIRECT_URL = 'admin:index'
# a less obvious admin address keeps password-guessing bots away (e.g. ADMIN_URL=manage-7f3k/)
ADMIN_URL = (os.environ.get('ADMIN_URL') or 'admin').strip('/') + '/'

# Cache: rate limits and bank tokens must be shared by all server processes in production
CACHES = {
    'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'} if DEBUG
    else {'BACKEND': 'django.core.cache.backends.db.DatabaseCache', 'LOCATION': 'django_cache'},
}

REST_FRAMEWORK = {
    # Customers sign in with phone + SMS code (shop/auth.py); staff work in the Django admin.
    'DEFAULT_AUTHENTICATION_CLASSES': ['shop.auth.CustomerAuthentication'],
    'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.AllowAny'],
    'DEFAULT_PARSER_CLASSES': ['rest_framework.parsers.JSONParser'],
    'DEFAULT_RENDERER_CLASSES': ['rest_framework.renderers.JSONRenderer']
    + (['rest_framework.renderers.BrowsableAPIRenderer'] if DEBUG else []),
    'COERCE_DECIMAL_TO_STRING': False,
    'EXCEPTION_HANDLER': 'shop.exceptions.api_exception_handler',
    'DEFAULT_THROTTLE_RATES': {
        'orders': os.environ.get('THROTTLE_ORDERS', '20/hour'),
        'lookup': os.environ.get('THROTTLE_LOOKUP', '120/hour'),
        'quote': os.environ.get('THROTTLE_QUOTE', '600/hour'),
        # per IP; generous because many Georgian mobile users share carrier IPs — per-number limits are in ACCOUNTS
        'auth_code': os.environ.get('THROTTLE_AUTH_CODE', '30/hour'),
        'auth_verify': os.environ.get('THROTTLE_AUTH_VERIFY', '60/hour'),
        'geo': os.environ.get('THROTTLE_GEO', '120/hour'),
        'reviews': os.environ.get('THROTTLE_REVIEWS', '30/hour'),
        'design': os.environ.get('THROTTLE_DESIGN', '10/hour'),  # "your own design" requests
        'assistant': os.environ.get('THROTTLE_ASSISTANT', '40/hour'),  # chat messages per visitor
    },
    'NUM_PROXIES': int(os.environ['NUM_PROXIES']) if os.environ.get('NUM_PROXIES') else None,
}

# ---- Shop rules (the server is the source of truth for every price) ----
SHOP = {
    'ENGRAVING_FEE': Decimal(os.environ.get('SHOP_ENGRAVING_FEE', '5')),
    # free courier delivery from this order amount; 0 = off (every delivery costs its price below)
    'FREE_SHIPPING_FROM': Decimal(os.environ.get('SHOP_FREE_SHIPPING_FROM') or '0'),
    # delivery prices (₾), in the order the customer sees them; days: SHIPPING_DAYS
    'SHIPPING': {
        'tbilisi_express': Decimal(os.environ.get('SHOP_SHIPPING_TBILISI_EXPRESS') or '10'),  # Tbilisi, next day
        'tbilisi': Decimal(os.environ.get('SHOP_SHIPPING_TBILISI') or '6'),                    # Tbilisi, within a week
        'regions': Decimal(os.environ.get('SHOP_SHIPPING_REGIONS') or '8'),                    # a city in the regions
        'village': Decimal(os.environ.get('SHOP_SHIPPING_VILLAGE') or '13'),
        'township': Decimal(os.environ.get('SHOP_SHIPPING_TOWNSHIP') or '13'),                 # დაბა
        'pickup': Decimal('0'),
    },
    'SHIPPING_DAYS': {'tbilisi_express': 1, 'tbilisi': 7, 'regions': 7, 'village': 7, 'township': 7, 'pickup': 0},
    # the courier company: shown to the customer (order page + SMS) once the order is handed over
    'COURIER': {
        'NAME': os.environ.get('COURIER_NAME', ''),
        'PHONE': os.environ.get('COURIER_PHONE', ''),                # hotline for customers
        'TRACKING_URL': os.environ.get('COURIER_TRACKING_URL', ''),  # e.g. https://courier.ge/track?code={code}
    },
    # Terms and Conditions every customer accepts at checkout; change together with LEGAL_UPDATED in src/legal.js
    'TERMS_VERSION': '2026-11-25',
    # ways to pay outside the site: cod = cash, hand to hand (courier or pick-up), transfer = bank transfer.
    # Online: PayPal (PAYMENTS['PAYPAL']) and bank cards (PAYMENTS['PROVIDERS']) appear once their keys are set.
    'PAYMENT_METHODS': [m for m in env_list('PAYMENT_METHODS', 'cod') if m in ('cod', 'transfer')],
    'BELT_SIZES': list(range(110, 151, 5)),
    'MAX_ENGRAVING': 12,
    'WHATSAPP': os.environ.get('SHOP_WHATSAPP') or '995592007786',  # +995 592 00 77 86
    'TELEGRAM_BOT_TOKEN': os.environ.get('TELEGRAM_BOT_TOKEN', ''),
    'TELEGRAM_CHAT_ID': os.environ.get('TELEGRAM_CHAT_ID', ''),
}

# ---- Customer accounts: phone number + one-time SMS code, no passwords (shop/auth.py) ----
ACCOUNTS = {
    'REQUIRE_FOR_ORDERS': env_bool('ORDERS_REQUIRE_LOGIN', True),  # a verified phone for every order
    'CODE_TTL': 300,          # seconds a code stays valid
    'RESEND_AFTER': 60,       # seconds before another code can be sent to the same number
    'CODES_PER_HOUR': 5,      # per phone number
    'CODES_PER_DAY': 10,      # per phone number
    'MAX_ATTEMPTS': 5,        # wrong guesses before a code stops working
    'DAILY_LIMIT': int(os.environ.get('AUTH_DAILY_SMS_LIMIT') or 1000),  # all numbers together: caps SMS spend if abused
    'SESSION_DAYS': int(os.environ.get('AUTH_SESSION_DAYS') or 180),     # stay signed in (renewed while used)
    'COOKIE': 'triada_auth',
    # development without an SMS provider: the code is returned to the page instead of texted
    'DEV_CODES': DEBUG,
}

# ---- Delivery map (checkout pin). OpenStreetMap by default: free, no API key. Any XYZ tile service works. ----
MAP = {
    'TILES': os.environ.get('MAP_TILES_URL') or 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    'ATTRIBUTION': os.environ.get('MAP_ATTRIBUTION') or '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    # address lookup for a pin (reverse geocoding), called by our server and cached
    'GEOCODER_URL': (os.environ.get('GEOCODER_URL') or 'https://nominatim.openstreetmap.org').rstrip('/'),
    'GEOCODER_EMAIL': os.environ.get('GEOCODER_EMAIL', ''),  # Nominatim asks heavy users for a contact address
    # pins must be inside Georgia (south, west, north, east)
    'BOUNDS': (41.0, 39.9, 43.7, 46.8),
}

# ---- AI shopping assistant (Claude, shop/assistant/). Shown on the site only once an API key is set. ----
ASSISTANT = {
    'API_KEY': os.environ.get('ANTHROPIC_API_KEY', ''),
    'ENABLED': bool(os.environ.get('ANTHROPIC_API_KEY')) and env_bool('ASSISTANT_ENABLED', True),
    'MODEL': os.environ.get('ASSISTANT_MODEL') or 'claude-opus-5-5',
    'EFFORT': os.environ.get('ASSISTANT_EFFORT') or 'low',   # short shop answers: fast and cheap
    'MAX_TOKENS': 8000,
    'DAILY_LIMIT': int(os.environ.get('ASSISTANT_DAILY_LIMIT') or 2000),  # chat turns per day, whole shop: caps the bill
}

# ---- Online card payments (BOG / TBC). A bank is used only once its credentials are set. ----
PAYMENTS = {
    # bank card payments (BOG / TBC): off by default — the shop takes cash and PayPal. e.g. PAYMENT_PROVIDERS=bog,tbc
    'PROVIDERS': env_list('PAYMENT_PROVIDERS', ''),
    # pretend bank for development and demos — never enable on the live site
    'TEST_MODE': env_bool('PAYMENT_TEST_MODE', DEBUG),
    'TEST_BANK': env_bool('PAYMENT_TEST_BANK', True),  # the pretend bank, shown only in test mode
    # public address of the shop: the bank sends customers back here and posts payment results to it
    'SITE_URL': os.environ.get('SITE_URL', 'http://localhost:5173').rstrip('/'),
    'BOG': {
        'CLIENT_ID': os.environ.get('BOG_CLIENT_ID', ''),
        'CLIENT_SECRET': os.environ.get('BOG_CLIENT_SECRET', ''),
        'API_URL': os.environ.get('BOG_API_URL', 'https://api.bog.ge/payments/v1').rstrip('/'),
        'AUTH_URL': os.environ.get('BOG_AUTH_URL', 'https://oauth2.bog.ge/auth/realms/bog/protocol/openid-connect/token'),
    },
    'TBC': {
        'API_KEY': os.environ.get('TBC_API_KEY', ''),
        'CLIENT_ID': os.environ.get('TBC_CLIENT_ID', ''),
        'CLIENT_SECRET': os.environ.get('TBC_CLIENT_SECRET', ''),
        'API_URL': os.environ.get('TBC_API_URL', 'https://api.tbcbank.ge/v1/tpay').rstrip('/'),
    },
    # PayPal (shop/payments/paypal.py): on as soon as both keys are set. PayPal has no lari, so the customer is charged
    # in PAYPAL_CURRENCY at the National Bank of Georgia's official rate (+ PAYPAL_RATE_MARKUP %, e.g. to cover fees).
    # PAYPAL_MODE=sandbox (PayPal's test money) only works together with PAYMENT_TEST_MODE, so never on the live shop.
    'PAYPAL': {
        'CLIENT_ID': os.environ.get('PAYPAL_CLIENT_ID', ''),
        'CLIENT_SECRET': os.environ.get('PAYPAL_CLIENT_SECRET', ''),
        'MODE': 'live' if os.environ.get('PAYPAL_MODE', 'live').strip().lower() == 'live' else 'sandbox',
        'CURRENCY': 'EUR' if os.environ.get('PAYPAL_CURRENCY', '').strip().upper() == 'EUR' else 'USD',
        'RATE_MARKUP': Decimal(os.environ.get('PAYPAL_RATE_MARKUP') or '0'),
        'API_URL': os.environ.get('PAYPAL_API_URL', '').rstrip('/'),  # only for local tests against a stand-in PayPal
    },
}

# ---- Production hardening ----
X_FRAME_OPTIONS = 'DENY'
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = 'strict-origin-when-cross-origin'
if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_SSL_REDIRECT = env_bool('DJANGO_SECURE_SSL_REDIRECT', True)
    SECURE_REDIRECT_EXEMPT = [r'^api/health/$']  # internal health checks talk plain HTTP
    SECURE_HSTS_SECONDS = int(os.environ.get('DJANGO_HSTS_SECONDS', '0'))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = env_bool('DJANGO_HSTS_INCLUDE_SUBDOMAINS', True)  # every subdomain goes through Caddy's HTTPS
    # Browser preload list: effectively permanent, so it is an explicit opt-in (DJANGO_HSTS_PRELOAD=1)
    SECURE_HSTS_PRELOAD = env_bool('DJANGO_HSTS_PRELOAD', False)
    if not SECURE_HSTS_PRELOAD:
        SILENCED_SYSTEM_CHECKS = ['security.W021']
    if env_bool('DJANGO_BEHIND_PROXY', False):
        SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')

# ---- SMS to customers (order received / shipped). Off until a provider is set. ----
SMS = {
    'PROVIDER': os.environ.get('SMS_PROVIDER', ''),            # smsoffice | gosms | twilio
    'SENDER': os.environ.get('SMS_SENDER', 'TRIADA'),           # sender name shown on the phone
    # which moments send the customer an SMS: the three steps (received, confirmed, shipped) and a cancellation
    'EVENTS': env_list('SMS_EVENTS', 'created,confirmed,shipped,cancelled'),
    'LATIN': env_bool('SMS_LATIN', True),                       # Latin letters: 160 chars per SMS instead of 70
    # smsoffice.ge "urgent": delivered even to numbers that block promotional SMS — the sender name must be
    # registered and active in smsoffice.ge, otherwise every SMS is refused
    'URGENT': env_bool('SMS_URGENT', True),
    # delivery reports: smsoffice.ge calls https://<site>/api/sms/smsoffice/<SMS_CALLBACK_TOKEN>/ (set it in their profile)
    'CALLBACK_TOKEN': os.environ.get('SMS_CALLBACK_TOKEN', ''),
    'LOW_BALANCE': int(os.environ.get('SMS_LOW_BALANCE') or 100),  # dashboard turns red below this many SMS
    'SMSOFFICE_KEY': os.environ.get('SMSOFFICE_KEY', ''),
    'GOSMS_KEY': os.environ.get('GOSMS_KEY', ''),
    'TWILIO_ACCOUNT_SID': os.environ.get('TWILIO_ACCOUNT_SID', ''),
    'TWILIO_AUTH_TOKEN': os.environ.get('TWILIO_AUTH_TOKEN', ''),
}

# ---- Error monitoring (optional) ----
if os.environ.get('SENTRY_DSN'):
    import sentry_sdk
    sentry_sdk.init(
        dsn=os.environ['SENTRY_DSN'],
        environment=os.environ.get('SENTRY_ENVIRONMENT', 'production'),
        traces_sample_rate=float(os.environ.get('SENTRY_TRACES_SAMPLE_RATE', '0')),
        send_default_pii=False,
    )

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'loggers': {
        'shop': {'handlers': ['console'], 'level': os.environ.get('SHOP_LOG_LEVEL', 'INFO')},
        'django.request': {'handlers': ['console'], 'level': 'ERROR', 'propagate': False},
    },
}

# ---- Admin theme (django-unfold) ----
UNFOLD = {
    'SITE_TITLE': 'ტრიადა',
    'SITE_HEADER': 'ტრიადა',
    'SITE_SUBHEADER': 'მართვის პანელი',
    'SITE_URL': '/',
    'SITE_SYMBOL': 'storefront',
    # the logo with its original near-black "▷" on the light admin, the ivory one on the dark admin (src/logo.js)
    'SITE_ICON': {'light': lambda request: static('shop/logo-light.svg'), 'dark': lambda request: static('shop/logo.svg')},
    # browser tab: the same dark tile as the shop's favicon, readable on light and dark tabs
    'SITE_FAVICONS': [{'rel': 'icon', 'sizes': '48x48', 'type': 'image/png', 'href': lambda request: '/icons/favicon-48.png'}],
    'SHOW_HISTORY': True,
    'SHOW_VIEW_ON_SITE': True,
    'BORDER_RADIUS': '10px',
    'DASHBOARD_CALLBACK': 'shop.dashboard.dashboard_callback',
    'STYLES': [lambda request: static('shop/admin.css')],
    'COLORS': {
        # warm "stone" neutrals
        'base': {
            '50': 'oklch(98.5% .001 106.4)', '100': 'oklch(97% .001 106.4)', '200': 'oklch(92.3% .003 48.7)',
            '300': 'oklch(86.9% .005 56.4)', '400': 'oklch(70.9% .01 56.3)', '500': 'oklch(55.3% .013 58.1)',
            '600': 'oklch(44.4% .011 73.6)', '700': 'oklch(37.4% .01 67.6)', '800': 'oklch(26.8% .007 34.3)',
            '900': 'oklch(21.6% .006 56)', '950': 'oklch(14.7% .004 49.3)',
        },
        # champagne gold → cognac, matching the storefront
        'primary': {
            '50': 'oklch(97.6% .016 82)', '100': 'oklch(94.6% .036 81)', '200': 'oklch(89.4% .062 79)',
            '300': 'oklch(83% .088 77)', '400': 'oklch(76.5% .105 74)', '500': 'oklch(70% .115 70)',
            '600': 'oklch(61% .115 63)', '700': 'oklch(52% .105 57)', '800': 'oklch(43.5% .088 53)',
            '900': 'oklch(36% .07 50)', '950': 'oklch(25% .05 48)',
        },
    },
    'SIDEBAR': {
        'show_search': True,
        'show_all_applications': False,
        'navigation': [
            {
                'title': 'მაღაზია',
                'items': [
                    {'title': 'მიმოხილვა', 'icon': 'space_dashboard', 'link': reverse_lazy('admin:index')},
                    {'title': 'შეკვეთები', 'icon': 'shopping_bag', 'link': reverse_lazy('admin:shop_order_changelist'),
                     'badge': 'shop.dashboard.new_orders_badge'},
                    {'title': 'შენი დიზაინი', 'icon': 'palette', 'link': reverse_lazy('admin:shop_designrequest_changelist'),
                     'badge': 'shop.dashboard.design_badge'},
                    {'title': 'კლიენტები', 'icon': 'group', 'link': reverse_lazy('admin:shop_customer_changelist')},
                    {'title': 'შეფასებები', 'icon': 'star', 'link': reverse_lazy('admin:shop_review_changelist'),
                     'badge': 'shop.dashboard.reviews_badge'},
                    {'title': 'პროდუქტები', 'icon': 'inventory_2', 'link': reverse_lazy('admin:shop_product_changelist')},
                    {'title': 'პრომო კოდები', 'icon': 'sell', 'link': reverse_lazy('admin:shop_coupon_changelist')},
                    {'title': 'SMS შეტყობინებები', 'icon': 'sms', 'link': reverse_lazy('admin:shop_smsmessage_changelist'),
                     'badge': 'shop.dashboard.failed_sms_badge'},
                ],
            },
            {
                'title': 'წვდომა',
                'separator': True,
                'collapsible': True,
                'items': [
                    {'title': 'მომხმარებლები', 'icon': 'person', 'link': reverse_lazy('admin:auth_user_changelist')},
                    {'title': 'ჯგუფები', 'icon': 'group', 'link': reverse_lazy('admin:auth_group_changelist')},
                ],
            },
        ],
    },
}
