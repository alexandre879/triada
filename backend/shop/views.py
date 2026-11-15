from django.conf import settings
from django.db import transaction
from django.db.models import Prefetch
from django.http import FileResponse, HttpResponse
from django.utils.html import escape
from rest_framework import generics, status, viewsets
from rest_framework.decorators import api_view
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from . import notify
from .models import Order, OrderEvent, OrderItem, Product
from . import constants as C
from .serializers import (InquirySerializer, OrderCreateSerializer, OrderPublicSerializer, ProductSerializer,
                          QuoteSerializer, normalize_phone)

SHOP = settings.SHOP


def public_config():
    """Prices/fees the storefront displays — always the server's values."""
    return {
        'engravingFee': SHOP['ENGRAVING_FEE'],
        'freeShipFrom': SHOP['FREE_SHIPPING_FROM'],
        'shipping': SHOP['SHIPPING'],
        'beltSizes': SHOP['BELT_SIZES'],
        'maxEngraving': SHOP['MAX_ENGRAVING'],
        'paymentMethods': [c for c, _ in Order.Payment.choices],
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
