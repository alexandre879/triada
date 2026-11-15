from django.conf import settings
from django.db import transaction
from django.db.models import Prefetch
from django.http import FileResponse, HttpResponse
from rest_framework import generics, status, viewsets
from rest_framework.decorators import api_view
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle

from . import notify
from .models import Order, OrderEvent, OrderItem, Product
from .serializers import (InquirySerializer, OrderCreateSerializer, OrderPublicSerializer, ProductSerializer,
                          normalize_phone)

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
