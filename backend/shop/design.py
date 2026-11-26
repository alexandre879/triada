""""Your own design": customers send a logo, sketch or photo for one of the shop's items; the workshop prices it in the
admin; the customer confirms on a private link (/design/<number>?k=<token>) and it becomes a normal order.

    POST /api/design/                      new request (multipart: fields + up to 3 images)
    GET  /api/design/<number>/?k=…         the request, its pictures and the workshop's price
    POST /api/design/<number>/accept/      confirm the price → an order (delivery + payment chosen here)
    POST /api/design/<number>/decline/     no thanks
"""
from decimal import Decimal
from html import escape
from pathlib import PurePosixPath

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.utils.crypto import constant_time_compare
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers, status
from rest_framework.exceptions import NotFound
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import notify, sms
from .auth import current_customer
from .models import DesignImage, DesignRequest, Order, OrderItem, Product
from .serializers import OrderPublicSerializer, err, map_point, money, normalize_phone, summarize

MAX_IMAGES = 3
IMAGE_EXT = {'.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'}
LANGS = ('ka', 'en', 'ru')


def _check_image(f):
    if f.size > settings.MAX_IMAGE_UPLOAD_MB * 1024 * 1024:
        raise serializers.ValidationError(err('too_large'))
    if PurePosixPath(f.name or '').suffix.lower() not in IMAGE_EXT:
        raise serializers.ValidationError(err('invalid_type'))
    try:
        with Image.open(f) as img:
            img.verify()  # a real picture, not something renamed
    except (UnidentifiedImageError, OSError, ValueError, SyntaxError) as exc:
        raise serializers.ValidationError(err('invalid_type')) from exc
    finally:
        f.seek(0)
    return f


class DesignCreateSerializer(serializers.Serializer):
    product = serializers.CharField(required=False, allow_blank=True, max_length=60, default='')
    description = serializers.CharField(min_length=5, max_length=1500)
    color = serializers.CharField(required=False, allow_blank=True, max_length=20, default='')
    qty = serializers.IntegerField(min_value=1, max_value=50, default=1)
    firstName = serializers.CharField(max_length=60)
    lastName = serializers.CharField(max_length=60, required=False, allow_blank=True, default='')
    phone = serializers.CharField(max_length=30)
    email = serializers.EmailField(required=False, allow_blank=True, default='')
    city = serializers.CharField(max_length=60, required=False, allow_blank=True, default='')
    address = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    lat = serializers.FloatField(required=False, allow_null=True, default=None)
    lng = serializers.FloatField(required=False, allow_null=True, default=None)
    lang = serializers.ChoiceField(choices=LANGS, default='ka')
    rights = serializers.BooleanField(default=False)  # "I may use these pictures"
    images = serializers.ListField(child=serializers.FileField(allow_empty_file=False), required=False, default=list)

    def validate_images(self, files):
        if len(files) > MAX_IMAGES:
            raise serializers.ValidationError(err('too_many'))
        return [_check_image(f) for f in files]

    def validate_phone(self, value):
        phone = normalize_phone(value)
        if not phone:
            raise serializers.ValidationError(err('invalid'))
        return phone

    def validate_rights(self, value):
        if value is not True:
            raise serializers.ValidationError(err('required'))
        return value

    def validate(self, data):
        slug = data['product'].strip()
        product = None
        if slug and slug != 'other':
            product = Product.objects.filter(slug=slug, is_active=True).first()
            if not product:
                raise serializers.ValidationError({'product': err('invalid')})
        data['product'] = product
        if data['color'] and (not product or data['color'] not in product.colors):
            data['color'] = ''
        data['location'] = None
        if data['lat'] is not None or data['lng'] is not None:
            data['location'] = map_point(data['lat'], data['lng'])
            if not data['location']:
                raise serializers.ValidationError({'location': err('invalid')})
        return data


def _names(product) -> dict | None:
    if not product:
        return None
    return {'ka': product.name_ka, 'en': product.name_en, **({'ru': product.name_ru} if product.name_ru else {})}


def public(dr: DesignRequest) -> dict:
    """What the customer sees on their private page."""
    quoted = dr.quote_price is not None and dr.status in (dr.Status.QUOTED, dr.Status.ACCEPTED)
    return {
        'number': dr.number, 'status': dr.status, 'createdAt': dr.created_at,
        'product': dr.product.slug if dr.product else '', 'productName': _names(dr.product),
        'description': dr.description, 'color': dr.color, 'qty': dr.qty,
        'firstName': dr.first_name, 'lastName': dr.last_name, 'phone': dr.phone, 'email': dr.email, 'city': dr.city,
        'address': dr.address,
        'location': {'lat': float(dr.location_lat), 'lng': float(dr.location_lng)} if dr.location_lat is not None else None,
        'images': [{'url': i.image.url, 'thumb': (i.thumb or i.image).url} for i in dr.images.all()],
        'quote': {
            'price': str(dr.quote_price), 'total': str(money(dr.quote_price * dr.qty)),
            'makeDays': dr.make_days, 'note': dr.quote_note,
        } if quoted else None,
        'order': dr.order.number if dr.order else None,
    }


def _get(number: str, token: str) -> DesignRequest:
    dr = DesignRequest.objects.select_related('product', 'order').prefetch_related('images').filter(
        number=str(number).upper()[:20]).first()
    if not dr or not token or not constant_time_compare(str(token), dr.token):
        raise NotFound()
    return dr


class DesignCreateView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'design'

    def post(self, request):
        serializer = DesignCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        account = current_customer(request)
        with transaction.atomic():
            dr = DesignRequest.objects.create(
                product=d['product'], description=d['description'].strip(), color=d['color'], qty=d['qty'],
                first_name=d['firstName'].strip(), last_name=d['lastName'].strip(), phone=d['phone'], email=d['email'],
                city=d['city'].strip(), address=d['address'].strip(), lang=d['lang'], customer=account,
                location_lat=d['location'][0] if d['location'] else None, location_lng=d['location'][1] if d['location'] else None)
            for f in d['images']:
                DesignImage.objects.create(request=dr, image=f)
        transaction.on_commit(lambda: notify.send_async(notify.design_message(dr)))
        dr = _get(dr.number, dr.token)
        return Response({'number': dr.number, 'token': dr.token, 'request': public(dr)}, status=status.HTTP_201_CREATED)


class DesignDetailView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def get(self, request, number):
        return Response({'request': public(_get(number, request.query_params.get('k')))})


class DesignAcceptSerializer(serializers.Serializer):
    k = serializers.CharField(max_length=40)
    shippingMethod = serializers.ChoiceField(choices=Order.Shipping.choices)
    paymentMethod = serializers.ChoiceField(choices=Order.Payment.choices)
    paymentProvider = serializers.CharField(max_length=10, required=False, allow_blank=True, default='')
    city = serializers.CharField(max_length=60, required=False, allow_blank=True, default='')
    address = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')
    # the delivery pin on the map (optional, as at checkout) — the courier opens it in Google Maps
    lat = serializers.FloatField(required=False, allow_null=True, default=None)
    lng = serializers.FloatField(required=False, allow_null=True, default=None)
    acceptTerms = serializers.BooleanField(default=False)

    def validate_acceptTerms(self, value):
        if value is not True:
            raise serializers.ValidationError(err('required'))
        return value

    def validate(self, data):
        from .payments import enabled_providers
        method = data['paymentMethod']
        if method != Order.Payment.CARD and method not in settings.SHOP['PAYMENT_METHODS']:
            raise serializers.ValidationError({'paymentMethod': err('invalid')})
        if method == Order.Payment.CARD:
            if data['paymentProvider'] not in enabled_providers():
                raise serializers.ValidationError({'paymentProvider': err('invalid')})
        else:
            data['paymentProvider'] = ''
        data['location'] = None
        if data['shippingMethod'] == Order.Shipping.PICKUP:
            data['city'] = data['address'] = ''
        else:
            missing = {f: err('required') for f in ('city', 'address') if not data[f].strip()}
            if missing:
                raise serializers.ValidationError(missing)
            if data['lat'] is not None or data['lng'] is not None:
                data['location'] = map_point(data['lat'], data['lng'])
                if not data['location']:  # outside Georgia, or only half a point
                    raise serializers.ValidationError({'location': err('invalid')})
        return data


class DesignAcceptView(APIView):
    """The customer confirms the workshop's price → a normal order (one line: the custom item)."""
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'orders'

    def post(self, request, number):
        serializer = DesignAcceptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        _get(number, d['k'])  # 404 for a wrong link before anything else
        with transaction.atomic():
            dr = DesignRequest.objects.select_for_update().select_related('product').get(number=str(number).upper())
            if dr.status != DesignRequest.Status.QUOTED or dr.quote_price is None:
                return Response({'error': 'not_quoted' if dr.status == DesignRequest.Status.NEW else 'closed'},
                                status=status.HTTP_409_CONFLICT)
            p = dr.product
            unit = money(dr.quote_price)
            subtotal = money(unit * dr.qty)
            totals = summarize(subtotal, Decimal('0'), d['shippingMethod'])
            order = Order.objects.create(
                customer=current_customer(request) or dr.customer,
                first_name=dr.first_name, last_name=dr.last_name, phone=dr.phone, email=dr.email,
                city=d['city'].strip(), address=d['address'].strip(),
                location_lat=d['location'][0] if d['location'] else None, location_lng=d['location'][1] if d['location'] else None,
                note='\n'.join(filter(None, [d['note'].strip(), f'შენი დიზაინი: {dr.number}'])),
                shipping_method=d['shippingMethod'], payment_method=d['paymentMethod'], payment_provider=d['paymentProvider'],
                subtotal=subtotal, discount=totals['discount'], shipping_cost=totals['shipping'], total=totals['total'],
                lang=dr.lang, terms_accepted_at=timezone.now(), terms_version=settings.SHOP['TERMS_VERSION'],
            )
            OrderItem.objects.create(
                order=order, product=p, product_slug=p.slug if p else 'custom', product_code=p.code if p else '',
                name_ka=f"შენი დიზაინი — {p.name_ka if p else 'ინდივიდუალური ნივთი'}"[:120],
                name_en=f"Your design — {p.name_en if p else 'custom item'}"[:120],
                color=dr.color, qty=dr.qty, unit_price=unit, line_total=subtotal,
            )
            dr.status, dr.order, dr.answered_at = DesignRequest.Status.ACCEPTED, order, timezone.now()
            dr.save(update_fields=['status', 'order', 'answered_at', 'updated_at'])
        from .views import _order_queryset
        order = _order_queryset().get(pk=order.pk)
        transaction.on_commit(lambda: notify.send_async(notify.order_message(order)))
        if order.payment_method != Order.Payment.CARD:  # card / PayPal orders: SMS once paid, as with any order
            transaction.on_commit(lambda: sms.notify(order, 'created'))
        account = current_customer(request)
        return Response({'order': OrderPublicSerializer(order, context={'account': account}).data},
                        status=status.HTTP_201_CREATED)


class DesignDeclineView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'lookup'

    def post(self, request, number):
        dr = _get(number, request.data.get('k'))
        if dr.status not in (DesignRequest.Status.NEW, DesignRequest.Status.QUOTED):
            return Response({'error': 'closed'}, status=status.HTTP_409_CONFLICT)
        dr.status, dr.answered_at = DesignRequest.Status.DECLINED, timezone.now()
        dr.save(update_fields=['status', 'answered_at', 'updated_at'])
        transaction.on_commit(lambda: notify.send_async(f'🎨 <b>{dr.number}</b> — კლიენტმა უარი თქვა ({escape(dr.customer_name)}, {dr.phone})'))
        return Response({'request': public(_get(dr.number, dr.token))})
