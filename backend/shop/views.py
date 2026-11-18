from django.conf import settings
from django.db import transaction
from django.db.models import F, Prefetch
import html as html_lib
import logging
import re

from django.http import Http404, HttpResponse, HttpResponseRedirect, StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils.html import escape
from django.db import connection
from django.views.decorators.csrf import csrf_exempt
from django.views.static import serve as static_serve
from rest_framework import generics, status, viewsets
from rest_framework.decorators import api_view
from rest_framework.parsers import FormParser, JSONParser
from rest_framework.views import APIView
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from . import notify, payments, sms
from .auth import IsCustomer, current_customer
from .models import Coupon, OnlinePayment, Order, OrderEvent, OrderItem, Product
from . import constants as C
from .serializers import (InquirySerializer, OrderCreateSerializer, OrderPublicSerializer, ProductSerializer,
                          QuoteSerializer, normalize_phone, with_ratings)

SHOP = settings.SHOP
log = logging.getLogger('shop')


def public_config():
    """Prices/fees the storefront displays — always the server's values."""
    return {
        'engravingFee': SHOP['ENGRAVING_FEE'],
        'freeShipFrom': SHOP['FREE_SHIPPING_FROM'],  # 0 = no free delivery
        'shipping': SHOP['SHIPPING'],
        'shippingDays': SHOP['SHIPPING_DAYS'],
        'courier': {'name': SHOP['COURIER']['NAME'], 'phone': SHOP['COURIER']['PHONE']},
        'termsVersion': SHOP['TERMS_VERSION'],
        'videoMaxMb': settings.MAX_VIDEO_UPLOAD_MB,
        'beltSizes': SHOP['BELT_SIZES'],
        'maxEngraving': SHOP['MAX_ENGRAVING'],
        'paymentMethods': [c for c, _ in Order.Payment.choices],
        'paymentProviders': payments.public_providers(),
        'whatsapp': SHOP['WHATSAPP'],
        'requireLogin': settings.ACCOUNTS['REQUIRE_FOR_ORDERS'],
        'assistant': settings.ASSISTANT['ENABLED'],
        'map': {'tiles': settings.MAP['TILES'], 'attribution': settings.MAP['ATTRIBUTION'], 'bounds': settings.MAP['BOUNDS']},
        # vocabularies for clients that don't ship the website's data.js (the mobile app)
        'colors': C.COLOR_NAMES,
        'categories': C.CATEGORIES,
    }


@api_view(['GET'])
def health(request):
    """For uptime monitors / load balancers: app and database are reachable."""
    try:
        connection.ensure_connection()
        db = True
    except Exception:  # noqa: BLE001
        db = False
    return Response({'ok': db, 'db': db}, status=200 if db else 503)


@api_view(['GET'])
def catalog(request):
    """Everything the storefront needs in one request."""
    products = with_ratings(Product.objects.filter(is_active=True)).prefetch_related('images')
    return Response({'products': ProductSerializer(products, many=True).data, 'config': public_config()})


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = with_ratings(Product.objects.filter(is_active=True)).prefetch_related('images')
    serializer_class = ProductSerializer
    lookup_field = 'slug'
    pagination_class = None


def _order_queryset():
    return Order.objects.prefetch_related(
        Prefetch('items', queryset=OrderItem.objects.order_by('id')),
        Prefetch('events', queryset=OrderEvent.objects.order_by('id')),
    )


class OrderCreateView(generics.CreateAPIView):
    serializer_class = OrderCreateSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'orders'

    def get_serializer_context(self):
        return {**super().get_serializer_context(), 'account': current_customer(self.request)}

    def create(self, request, *args, **kwargs):
        if settings.ACCOUNTS['REQUIRE_FOR_ORDERS'] and not current_customer(request):
            return Response({'error': 'login_required'}, status=status.HTTP_401_UNAUTHORIZED)
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = _order_queryset().get(pk=serializer.save().pk)
        transaction.on_commit(lambda: notify.send_async(notify.order_message(order)))
        if order.payment_method != Order.Payment.CARD:  # card orders: SMS once the payment succeeds
            transaction.on_commit(lambda: sms.notify(order, 'created'))
        return Response({'order': OrderPublicSerializer(order).data}, status=status.HTTP_201_CREATED)


class QuoteView(generics.GenericAPIView):
    """POST items (+ shippingMethod, couponCode) → server-calculated totals for the cart/checkout."""
    serializer_class = QuoteSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'quote'

    def post(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(serializer.quote())


class OrderLookupView(generics.RetrieveAPIView):
    """Track an order: signed-in owners directly, anyone else with the number + the phone used at checkout."""
    serializer_class = OrderPublicSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def get_object(self):
        return _customer_order(self.request, self.kwargs['number'], self.request.query_params.get('phone'))

    def retrieve(self, request, *args, **kwargs):
        return Response({'order': self.get_serializer(self.get_object()).data})


SAVED_ORDERS_MAX = 30


class SavedOrdersView(APIView):
    """POST {orders: [{number, phone}, …]} → current state of the orders a customer's device remembers ("My orders"
    without signing in). Only orders whose number AND phone match are returned — the same proof as order tracking."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def post(self, request):
        raw = request.data.get('orders') if isinstance(request.data, dict) else None
        if not isinstance(raw, list) or len(raw) > SAVED_ORDERS_MAX or not all(isinstance(o, dict) for o in raw):
            return Response({'error': 'validation'}, status=status.HTTP_400_BAD_REQUEST)
        wanted = {}
        for o in raw:
            number, phone = str(o.get('number') or '').strip().upper()[:20], normalize_phone(str(o.get('phone') or ''))
            if number and phone:
                wanted[number] = phone
        account = current_customer(request)
        orders = [o for o in _order_queryset().filter(number__in=list(wanted))
                  if o.phone == wanted[o.number] or (account and o.customer_id == account.pk)]
        orders.sort(key=lambda o: o.created_at, reverse=True)
        return Response({'orders': OrderPublicSerializer(orders, many=True).data})


def _customer_order(request, number, phone):
    """An order the caller has proven is theirs: their account's order, or order number + the phone used at checkout."""
    order = _order_queryset().filter(number=str(number).upper()).first()
    account = current_customer(request)
    if order and account and order.customer_id == account.pk:
        return order
    phone = normalize_phone(phone or '')
    if not order or not phone or order.phone != phone:
        raise NotFound()
    return order


class OrderPayView(APIView):
    """Start (or retry) a card payment → URL of the bank's secure payment page."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def post(self, request, number):
        order = _customer_order(request, number, request.data.get('phone'))
        if order.payment_method != Order.Payment.CARD:
            return Response({'error': 'not_card'}, status=status.HTTP_400_BAD_REQUEST)
        if order.payment_status in (Order.PaymentStatus.PAID, Order.PaymentStatus.REFUNDED, Order.PaymentStatus.PARTIALLY_REFUNDED):
            return Response({'error': 'already_paid'}, status=status.HTTP_409_CONFLICT)
        if order.status == Order.Status.CANCELLED:
            return Response({'error': 'cancelled'}, status=status.HTTP_409_CONFLICT)
        try:
            payment = payments.start_payment(order)
        except payments.PaymentError:
            return Response({'error': 'payment_unavailable'}, status=status.HTTP_502_BAD_GATEWAY)
        return Response({'redirectUrl': payment.redirect_url})


class OrderCancelView(APIView):
    """The signed-in owner cancels an order that is still new and unpaid (before the workshop starts on it)."""
    permission_classes = [IsCustomer]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def post(self, request, number):
        order = _customer_order(request, number, None)
        if order.status != Order.Status.NEW or order.payment_status in (Order.PaymentStatus.PAID, Order.PaymentStatus.PENDING):
            return Response({'error': 'not_cancellable'}, status=status.HTTP_409_CONFLICT)
        with transaction.atomic():
            order.status = Order.Status.CANCELLED
            order.admin_note = (order.admin_note + '\n' if order.admin_note else '') + 'გააუქმა კლიენტმა საიტიდან/აპიდან'
            order.save()
            if order.coupon_code:  # give the promo-code use back
                Coupon.objects.filter(code=order.coupon_code, used_count__gt=0).update(used_count=F('used_count') - 1)
        transaction.on_commit(lambda: notify.send_async(f'❌ <b>კლიენტმა გააუქმა შეკვეთა {order.number}</b> — {order.total} ₾'))
        return Response({'order': OrderPublicSerializer(_order_queryset().get(pk=order.pk)).data})


class OrderPaymentStatusView(APIView):
    """Called when the customer returns from the bank: refresh the status from the bank itself."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def post(self, request, number):
        order = _customer_order(request, number, request.data.get('phone'))
        latest = order.online_payments.exclude(provider_payment_id='').first()
        if latest and latest.status == OnlinePayment.Status.PENDING:
            try:
                payments.sync_payment(latest)
            except payments.PaymentError as exc:
                log.warning('payment sync failed for %s: %s', order.number, exc)
            order = _order_queryset().get(pk=order.pk)
        return Response({'order': OrderPublicSerializer(order).data})


class PaymentCallbackView(APIView):
    """Server-to-server notice from the bank. Its content is only used to find the payment;
    the status always comes from the bank's API, so a forged callback can't mark anything paid."""
    parser_classes = [JSONParser, FormParser]

    def post(self, request, provider):
        if provider not in payments.enabled_providers():
            raise NotFound()
        payment_id = payments.ADAPTERS[provider]().callback_payment_id(request.data if isinstance(request.data, dict) else {})
        payment = OnlinePayment.objects.filter(provider=provider, provider_payment_id=payment_id or '-').first()
        if payment is None:
            log.warning('callback from %s for unknown payment %r', provider, payment_id)
            return Response({'ok': True})
        try:
            payments.sync_payment(payment)
        except payments.PaymentError as exc:
            log.warning('callback sync failed for %s: %s', payment_id, exc)
            return Response({'error': 'retry'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response({'ok': True})


TEST_BANK_PAGE = """<!doctype html><html lang="ka"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>სატესტო ბანკი</title><link rel="icon" href="/icons/favicon-48.png"><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0908;color:#f3ece2;font:16px/1.6 system-ui,sans-serif}
.card{width:min(420px,92vw);padding:32px;border-radius:24px;background:#15110e;border:1px solid rgba(243,236,226,.12);text-align:center}
.tag{display:inline-block;padding:4px 12px;border-radius:99px;background:rgba(240,117,101,.12);color:#ffb3a9;font-size:12px;font-weight:700;letter-spacing:.08em}
h1{margin:16px 0 4px;font-size:22px}.amount{font-size:44px;font-weight:600;color:#f1dcb4;margin:8px 0 24px}
button{width:100%;height:52px;border:0;border-radius:99px;font:600 15px system-ui;cursor:pointer;margin-top:10px}
.ok{background:#f3ece2;color:#0b0908}.no{background:transparent;color:#f3ece2;border:1px solid rgba(243,236,226,.3)}
p{color:#9a8e80;font-size:13px}</style></head><body><form class="card" method="post">
<span class="tag">TEST MODE · სატესტო რეჟიმი</span><h1>შეკვეთა {number}</h1><div class="amount">{amount} ₾</div>
<button class="ok" name="result" value="paid">გადახდა (წარმატებული)</button>
<button class="no" name="result" value="failed">უარყოფა (წარუმატებელი)</button>
<p>ეს არის სატესტო ბანკი — ნამდვილი თანხა არ ჩამოიჭრება.</p></form></body></html>"""


@csrf_exempt
def test_bank(request, payment_uuid):
    """The pretend bank's payment page (development / demos only)."""
    if 'test' not in payments.enabled_providers():
        raise Http404()
    payment = get_object_or_404(OnlinePayment, uuid=payment_uuid, provider='test')
    if request.method == 'POST' and payment.status == OnlinePayment.Status.PENDING:
        result = 'paid' if request.POST.get('result') == 'paid' else 'failed'
        payment.raw = {**payment.raw, 'test_status': result}
        payment.save(update_fields=['raw', 'updated_at'])
        payments.sync_payment(payment)
        return HttpResponseRedirect(f"{settings.PAYMENTS['SITE_URL']}/order/{payment.order.number}?payment=return")
    return HttpResponse(TEST_BANK_PAGE.replace('{number}', escape(payment.order.number)).replace('{amount}', str(payment.amount)))


class InquiryCreateView(generics.CreateAPIView):
    serializer_class = InquirySerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'inquiries'

    def perform_create(self, serializer):
        inquiry = serializer.save()
        transaction.on_commit(lambda: notify.send_async(notify.inquiry_message(inquiry)))


# ---------------------------------------------------------------- SEO

STATIC_PAGES = ['/', '/shop', '/personalize', '/corporate', '/about', '/help', '/app', '/terms', '/privacy']


def sitemap(request):
    base = request.build_absolute_uri('/').rstrip('/')
    urls = [(base + path, None) for path in STATIC_PAGES]
    urls += [(f'{base}/shop/{cat}', None) for cat, _ in C.CATEGORY_CHOICES]
    urls += [(f'{base}/product/{p.slug}', p.updated_at.date().isoformat()) for p in Product.objects.filter(is_active=True)]
    body = ''.join(
        f'<url><loc>{escape(loc)}</loc>{f"<lastmod>{mod}</lastmod>" if mod else ""}</url>' for loc, mod in urls
    )
    xml = f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>'
    return HttpResponse(xml, content_type='application/xml; charset=utf-8')


def robots(request):
    base = request.build_absolute_uri('/').rstrip('/')
    lines = ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /checkout', 'Disallow: /order', 'Disallow: /account']
    if settings.ADMIN_URL == 'admin/':  # never advertise a custom (secret) admin address
        lines.append('Disallow: /admin/')
    lines += ['', f'Sitemap: {base}/sitemap.xml']
    return HttpResponse('\n'.join(lines) + '\n', content_type='text/plain; charset=utf-8')


RANGE = re.compile(r'^bytes=(\d*)-(\d*)$')


def media(request, path):
    """Uploaded photos and review videos from local disk (when S3 isn't used). Names are unique, so cache forever.
    Videos are sent in pieces when the browser asks for a byte range — iPhones won't play a video otherwise."""
    rng = RANGE.match(request.headers.get('Range', '').strip())
    if rng and (rng.group(1) or rng.group(2)):
        from django.utils._os import safe_join
        import mimetypes
        import os
        try:
            full = safe_join(str(settings.MEDIA_ROOT), path)
        except Exception:  # noqa: BLE001 — a path outside the media folder
            raise Http404
        if not os.path.isfile(full):
            raise Http404
        size = os.path.getsize(full)
        if rng.group(1):
            start = int(rng.group(1))
            end = min(int(rng.group(2)) if rng.group(2) else size - 1, size - 1)
        else:  # "bytes=-500": the last 500 bytes
            start, end = max(0, size - int(rng.group(2))), size - 1
        if start >= size or start > end:
            response = HttpResponse(status=416)
            response['Content-Range'] = f'bytes */{size}'
            return response

        def chunks(f, left):
            with f:
                f.seek(start)
                while left > 0:
                    block = f.read(min(64 * 1024, left))
                    if not block:
                        break
                    left -= len(block)
                    yield block

        response = StreamingHttpResponse(chunks(open(full, 'rb'), end - start + 1), status=206,
                                         content_type=mimetypes.guess_type(full)[0] or 'application/octet-stream')
        response['Content-Range'] = f'bytes {start}-{end}/{size}'
        response['Content-Length'] = str(end - start + 1)
    else:
        response = static_serve(request, path, document_root=settings.MEDIA_ROOT)
    response['Accept-Ranges'] = 'bytes'
    response['Cache-Control'] = 'public, max-age=31536000, immutable'
    return response


# ---------------------------------------------------------------- storefront HTML (link previews + CSP)

PAGE_META = {
    '/': ('', 'ხელნაკეთი ქართული ტყავის ქამრები, საფულეები, ჩანთები და ნარდი. სახელის ქარგვა, კორპორატიული საჩუქრები.'),
    '/shop': ('მაღაზია', 'ქართული ტყავის ნაწარმი — ქამრები 25 ₾-დან, საფულეები, ნარდი და სასაჩუქრე ნაკრებები.'),
    '/personalize': ('პერსონალიზაციის სტუდია', 'შექმენი საკუთარი ნივთი — სახელი, ინიციალები ან ლოგო ნებისმიერ ტყავის ნივთზე.'),
    '/corporate': ('კორპორატიული საჩუქრები', 'ქამრები, საფულეები და ნარდი თქვენი კომპანიის ლოგოთი. ფასდაკლება რაოდენობის მიხედვით.'),
    '/about': ('ჩვენ შესახებ', 'ტრიადა — ქართული ტყავის სახელოსნო. შევიძინოთ მხოლოდ ქართული, არაფერი ქართულის გარდა!'),
    '/help': ('დახმარება', 'მიწოდება, გადახდა, დაბრუნება, ქამრის ზომა და ტყავის მოვლა.'),
    '/terms': ('წესები და პირობები', 'ტრიადას ონლაინ მაღაზიის წესები და პირობები.'),
    '/privacy': ('კონფიდენციალურობის პოლიტიკა', 'როგორ ვიყენებთ და ვიცავთ თქვენს მონაცემებს.'),
    '/app': ('აპლიკაცია', 'დააყენე ტრიადას აპლიკაცია ტელეფონზე — Android და iPhone.'),
}
_index_cache = {}


def _index_html() -> str | None:
    index = settings.FRONTEND_DIST / 'index.html'
    if not index.exists():
        return None
    mtime = index.stat().st_mtime
    if _index_cache.get('mtime') != mtime:
        _index_cache.update(mtime=mtime, html=index.read_text(encoding='utf-8'))
    return _index_cache['html']


def _absolute(request, url: str) -> str:
    return url if url.startswith('http') else request.build_absolute_uri(url)


def page_meta(request, path: str) -> dict:
    """Title, description and preview image for the page being shared."""
    default_image = _absolute(request, '/img/og-default.jpg')
    if m := re.match(r'^/product/([\w-]+)$', path):
        product = Product.objects.filter(slug=m[1], is_active=True).prefetch_related('images').first()
        if product:
            first = product.images.first()
            image = (_absolute(request, first.image.url) if first
                     else _absolute(request, f'/img/{product.workshop_photo}') if product.workshop_photo else default_image)
            price = f'{product.price:.0f}' if product.price == int(product.price) else f'{product.price}'
            return {'title': f'{product.name_ka} — {price} ₾', 'description': product.short_ka, 'image': image, 'type': 'product'}
    if m := re.match(r'^/shop/([\w-]+)$', path):
        name = dict(C.CATEGORY_CHOICES).get(m[1])
        if name:
            return {'title': name, 'description': PAGE_META['/shop'][1], 'image': default_image, 'type': 'website'}
    title, description = PAGE_META.get(path, PAGE_META['/'])
    return {'title': title, 'description': description, 'image': default_image, 'type': 'website'}


def render_index(page: str, meta: dict, url: str) -> str:
    esc = lambda v: html_lib.escape(v or '', quote=True)  # noqa: E731
    title = f"{meta['title']} — ტრიადა • Triad" if meta['title'] else 'ტრიადა • Triad — ქართული ტყავის ნაწარმი'
    page = re.sub(r'<title>.*?</title>', f'<title>{esc(title)}</title>', page, count=1, flags=re.S)
    page = re.sub(r'\s*<meta (name="description"|property="og:[^"]+"|name="twitter:[^"]+")[^>]*>', '', page)
    page = re.sub(r'\s*<link rel="canonical"[^>]*>', '', page)
    tags = (
        f'<meta name="description" content="{esc(meta["description"])}">'
        f'<link rel="canonical" href="{esc(url)}">'
        f'<meta property="og:type" content="{meta["type"]}"><meta property="og:site_name" content="ტრიადა • Triad">'
        f'<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(meta["description"])}">'
        f'<meta property="og:image" content="{esc(meta["image"])}"><meta property="og:url" content="{esc(url)}">'
        f'<meta property="og:locale" content="ka_GE"><meta name="twitter:card" content="summary_large_image">'
    )
    return page.replace('</head>', f'{tags}</head>', 1)


def _origin(url: str) -> str:
    """'https://{s}.tile.example.com/{z}/…' → 'https://*.tile.example.com' (for the CSP)."""
    from urllib.parse import urlsplit
    host = urlsplit(url.replace('{s}.', 'SUB.')).netloc.replace('SUB.', '*.')
    return f'https://{host}' if host else ''


def storefront_csp() -> str:
    uploads = ' '.join(filter(None, [f"https://{d}" for d in [settings.STORAGES['default'].get('OPTIONS', {}).get('custom_domain')] if d]))
    media = ' '.join(filter(None, [uploads, _origin(settings.MAP['TILES'])]))  # map tiles on the checkout
    return '; '.join([
        "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
        "font-src 'self'", f"img-src 'self' data: blob: {media}".strip(),
        f"media-src 'self' blob: {uploads}".strip(),   # review videos (blob: = preview before uploading)
        "connect-src 'self'",
        "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'",
    ])


def spa(request, *args, **kwargs):
    """Serve the built React app for every non-API URL, with page-specific link-preview tags."""
    page = _index_html()
    if page:
        path = request.path.rstrip('/') or '/'
        url = request.build_absolute_uri(path)
        response = HttpResponse(render_index(page, page_meta(request, path), url), content_type='text/html; charset=utf-8')
        response['Content-Security-Policy'] = storefront_csp()
        response['Cache-Control'] = 'no-cache'
        return response
    return HttpResponse(
        '<p style="font-family:sans-serif">Frontend is not built. In development open '
        '<a href="http://localhost:5173">http://localhost:5173</a>, or run <code>npm run build</code>.</p>',
        status=404,
    )


# ---------------------------------------------------------------- SMS delivery reports (smsoffice.ge)

def sms_report(request, token):
    """smsoffice.ge calls this for every status of a sent SMS (?reference=…&status=Delivered|Undelivered|…).
    The secret token in the address keeps strangers from faking reports. smsoffice.ge expects the answer "OK"."""
    from django.utils.crypto import constant_time_compare
    expected = settings.SMS.get('CALLBACK_TOKEN', '')
    if not expected or not constant_time_compare(token, expected):
        raise Http404
    params = request.GET if request.method == 'GET' else request.POST
    sms.record_report(params.get('reference', ''), params.get('status', ''), params.get('reason', ''))
    return HttpResponse('OK', content_type='text/plain')
