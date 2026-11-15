from django.conf import settings
from django.db import transaction
from django.db.models import Prefetch
import logging

from django.http import FileResponse, Http404, HttpResponse, HttpResponseRedirect
from django.shortcuts import get_object_or_404
from django.utils.html import escape
from django.views.decorators.csrf import csrf_exempt
from rest_framework import generics, status, viewsets
from rest_framework.decorators import api_view
from rest_framework.parsers import FormParser, JSONParser
from rest_framework.views import APIView
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from . import notify, payments
from .models import OnlinePayment, Order, OrderEvent, OrderItem, Product
from . import constants as C
from .serializers import (InquirySerializer, OrderCreateSerializer, OrderPublicSerializer, ProductSerializer,
                          QuoteSerializer, normalize_phone)

SHOP = settings.SHOP
log = logging.getLogger('shop')


def public_config():
    """Prices/fees the storefront displays — always the server's values."""
    return {
        'engravingFee': SHOP['ENGRAVING_FEE'],
        'freeShipFrom': SHOP['FREE_SHIPPING_FROM'],
        'shipping': SHOP['SHIPPING'],
        'beltSizes': SHOP['BELT_SIZES'],
        'maxEngraving': SHOP['MAX_ENGRAVING'],
        'paymentMethods': [c for c, _ in Order.Payment.choices],
        'paymentProviders': payments.public_providers(),
        'whatsapp': SHOP['WHATSAPP'],
    }


@api_view(['GET'])
def health(request):
    return Response({'ok': True})


@api_view(['GET'])
def catalog(request):
    """Everything the storefront needs in one request."""
    products = Product.objects.filter(is_active=True)
    return Response({'products': ProductSerializer(products, many=True).data, 'config': public_config()})


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Product.objects.filter(is_active=True)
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

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = _order_queryset().get(pk=serializer.save().pk)
        transaction.on_commit(lambda: notify.send_async(notify.order_message(order)))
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
    """Customers track an order with its number + the phone used at checkout."""
    serializer_class = OrderPublicSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def get_object(self):
        phone = normalize_phone(self.request.query_params.get('phone', ''))
        order = _order_queryset().filter(number=self.kwargs['number'].upper()).first()
        if not order or not phone or order.phone != phone:
            raise NotFound()
        return order

    def retrieve(self, request, *args, **kwargs):
        return Response({'order': self.get_serializer(self.get_object()).data})


def _customer_order(number, phone):
    """An order the caller has proven is theirs (order number + the phone used at checkout)."""
    phone = normalize_phone(phone or '')
    order = _order_queryset().filter(number=str(number).upper()).first()
    if not order or not phone or order.phone != phone:
        raise NotFound()
    return order


class OrderPayView(APIView):
    """Start (or retry) a card payment → URL of the bank's secure payment page."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def post(self, request, number):
        order = _customer_order(number, request.data.get('phone'))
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


class OrderPaymentStatusView(APIView):
    """Called when the customer returns from the bank: refresh the status from the bank itself."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def post(self, request, number):
        order = _customer_order(number, request.data.get('phone'))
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
<title>სატესტო ბანკი</title><link rel="icon" href="/img/logo-original.jpg"><style>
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

STATIC_PAGES = ['/', '/shop', '/personalize', '/corporate', '/about', '/help', '/terms', '/privacy']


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
    lines = ['User-agent: *', 'Allow: /', 'Disallow: /admin/', 'Disallow: /api/', 'Disallow: /checkout',
             'Disallow: /order', '', f'Sitemap: {base}/sitemap.xml']
    return HttpResponse('\n'.join(lines) + '\n', content_type='text/plain; charset=utf-8')


def spa(request, *args, **kwargs):
    """Serve the built React app for every non-API URL (production)."""
    index = settings.FRONTEND_DIST / 'index.html'
    if index.exists():
        return FileResponse(index.open('rb'), content_type='text/html; charset=utf-8')
    return HttpResponse(
        '<p style="font-family:sans-serif">Frontend is not built. In development open '
        '<a href="http://localhost:5173">http://localhost:5173</a>, or run <code>npm run build</code>.</p>',
        status=404,
    )
