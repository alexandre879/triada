import re
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from django.db.models import Avg, Count, F, Q
from rest_framework import serializers
from rest_framework.exceptions import ErrorDetail

from . import constants as C
from .models import Coupon, Customer, Order, OrderItem, Product, Review

SHOP = settings.SHOP
CENT = Decimal('0.01')


def money(value) -> Decimal:
    return Decimal(value).quantize(CENT, rounding=ROUND_HALF_UP)


def normalize_phone(value: str) -> str | None:
    """Georgian numbers: '555 12 34 56', '+995 555 123 456', '995-555…' → '+995555123456'."""
    digits = re.sub(r'\D', '', value or '')
    if len(digits) == 12 and digits.startswith('995'):
        digits = digits[3:]
    return f'+995{digits}' if len(digits) == 9 else None


def map_point(lat, lng) -> tuple[Decimal, Decimal] | None:
    """A delivery pin inside Georgia, rounded to ~10 cm; None if it's missing or somewhere else."""
    try:
        lat, lng = float(lat), float(lng)
    except (TypeError, ValueError):
        return None
    south, west, north, east = settings.MAP['BOUNDS']
    if not (south <= lat <= north and west <= lng <= east):
        return None
    return Decimal(f'{lat:.6f}'), Decimal(f'{lng:.6f}')


def shipping_cost(method: str, subtotal: Decimal) -> Decimal:
    free_from = SHOP['FREE_SHIPPING_FROM']
    if method == Order.Shipping.PICKUP or (free_from > 0 and subtotal >= free_from):
        return Decimal('0')
    return SHOP['SHIPPING'][method]


def err(code: str) -> ErrorDetail:
    return ErrorDetail(code, code=code)


# ---------------------------------------------------------------- pricing (single source of truth)

def price_lines(items) -> tuple[list[OrderItem], Decimal]:
    """Unsaved order lines priced from the database, plus their subtotal."""
    lines = []
    for item in items:
        product = item['product']
        text = item['text'].strip()
        unit = product.price + (SHOP['ENGRAVING_FEE'] if text and not product.personalization_included else 0)
        lines.append(OrderItem(
            product=product, product_slug=product.slug, product_code=product.code, name_ka=product.name_ka, name_en=product.name_en,
            color=item['color'], size=item['size'], engraving=text, font=item['font'] if text else '',
            qty=item['qty'], unit_price=money(unit), line_total=money(unit * item['qty']),
        ))
    return lines, money(sum((line.line_total for line in lines), Decimal('0')))


def apply_coupon(code: str, subtotal: Decimal) -> tuple[Coupon | None, Decimal, str | None]:
    """(coupon, discount, problem). problem is an error code when the code can't be used."""
    code = (code or '').strip().upper()
    if not code:
        return None, Decimal('0'), None
    coupon = Coupon.objects.filter(code=code).first()
    if not coupon:
        return None, Decimal('0'), 'invalid'
    problem = coupon.problem(subtotal)
    return coupon, (Decimal('0') if problem else coupon.discount_for(subtotal)), problem


def summarize(subtotal: Decimal, discount: Decimal, method: str) -> dict:
    """Free delivery is judged on the amount after the discount."""
    merchandise = money(subtotal - discount)
    ship = money(shipping_cost(method, merchandise))
    return {'subtotal': subtotal, 'discount': money(discount), 'shipping': ship, 'total': money(merchandise + ship)}


def coupon_info(coupon: Coupon | None) -> dict | None:
    if not coupon:
        return None
    return {'code': coupon.code, 'kind': coupon.kind, 'value': coupon.value, 'label': coupon.label,
            'minSubtotal': coupon.min_subtotal}


class PhoneField(serializers.CharField):
    def __init__(self, **kwargs):
        super().__init__(max_length=30, **kwargs)

    def to_internal_value(self, data):
        phone = normalize_phone(super().to_internal_value(data))
        if not phone:
            raise serializers.ValidationError(err('invalid'))
        return phone


# ---------------------------------------------------------------- catalogue

class ProductSerializer(serializers.ModelSerializer):
    """Shape matches the frontend's product objects (src/data.js)."""
    id = serializers.CharField(source='slug')
    cat = serializers.CharField(source='category')
    name = serializers.SerializerMethodField()
    short = serializers.SerializerMethodField()
    details = serializers.SerializerMethodField()
    care = serializers.SerializerMethodField()
    sizes = serializers.BooleanField(source='has_sizes')
    personal = serializers.BooleanField(source='personalizable')
    personalIncluded = serializers.BooleanField(source='personalization_included')
    pop = serializers.IntegerField(source='popularity')
    added = serializers.SerializerMethodField()
    photo = serializers.CharField(source='workshop_photo')
    images = serializers.SerializerMethodField()
    rating = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ['id', 'code', 'cat', 'art', 'price', 'colors', 'sizes', 'personal', 'personalIncluded',
                  'badges', 'pop', 'added', 'photo', 'images', 'name', 'short', 'details', 'care', 'rating']

    def get_rating(self, obj):
        """Average of published reviews ({avg, count}); querysets annotate it via with_ratings()."""
        count = getattr(obj, 'rating_count', None)
        if count is None:
            agg = obj.reviews.filter(is_published=True).aggregate(avg=Avg('rating'), count=Count('id'))
            count, avg = agg['count'], agg['avg']
        else:
            avg = obj.rating_avg
        return {'avg': round(float(avg), 1) if count else None, 'count': count}

    def get_images(self, obj):
        return [{'url': i.image.url, 'thumb': (i.thumb or i.image).url, 'color': i.color, 'alt': i.alt,
                 'w': i.width, 'h': i.height} for i in obj.images.all()]

    @staticmethod
    def _pair(obj, field):
        """{ka, en, ru}; Russian only when it's filled in (the site shows English otherwise)."""
        out = {'ka': getattr(obj, f'{field}_ka'), 'en': getattr(obj, f'{field}_en')}
        ru = getattr(obj, f'{field}_ru', None)
        if ru:
            out['ru'] = ru
        return out

    def get_name(self, obj):
        return self._pair(obj, 'name')

    def get_short(self, obj):
        return self._pair(obj, 'short')

    def get_details(self, obj):
        return self._pair(obj, 'details')

    def get_care(self, obj):
        return self._pair(obj, 'care')

    def get_added(self, obj):
        return int(obj.created_at.timestamp())


# ---------------------------------------------------------------- orders (input)

class OrderItemInputSerializer(serializers.Serializer):
    id = serializers.SlugField(max_length=60)
    color = serializers.CharField(max_length=20)
    size = serializers.IntegerField(required=False, allow_null=True)
    text = serializers.CharField(required=False, allow_blank=True, default='', max_length=SHOP['MAX_ENGRAVING'])
    font = serializers.ChoiceField(choices=C.ENGRAVING_FONTS, required=False, default='classic')
    qty = serializers.IntegerField(min_value=1, max_value=99, default=1)

    def validate(self, data):
        product = Product.objects.filter(slug=data['id'], is_active=True).first()
        if not product:
            raise serializers.ValidationError({'id': err('unavailable')})
        errors = {}
        if data['color'] not in product.colors:
            errors['color'] = err('invalid')
        if product.has_sizes:
            if data.get('size') is None:
                errors['size'] = err('required')
            elif data['size'] not in SHOP['BELT_SIZES']:
                errors['size'] = err('invalid')
        else:
            data['size'] = None
        if errors:
            raise serializers.ValidationError(errors)
        if not product.personalizable:
            data['text'] = ''
        data['product'] = product
        return data


class CustomerSerializer(serializers.Serializer):
    firstName = serializers.CharField(max_length=60)
    lastName = serializers.CharField(max_length=60, required=False, allow_blank=True, default='')
    phone = PhoneField(required=False, allow_blank=True)  # a signed-in customer's verified number is used instead
    email = serializers.EmailField(max_length=120, required=False, allow_blank=True, default='')
    city = serializers.CharField(max_length=60, required=False, allow_blank=True, default='')
    address = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    note = serializers.CharField(max_length=500, required=False, allow_blank=True, default='')
    # optional pin from the checkout map
    lat = serializers.FloatField(required=False, allow_null=True, default=None)
    lng = serializers.FloatField(required=False, allow_null=True, default=None)

    def validate(self, data):
        if data['lat'] is None and data['lng'] is None:
            data['location'] = None
        else:
            data['location'] = map_point(data['lat'], data['lng'])
            if not data['location']:
                raise serializers.ValidationError({'location': err('invalid')})
        return data


class OrderCreateSerializer(serializers.Serializer):
    customer = CustomerSerializer()
    items = OrderItemInputSerializer(many=True, allow_empty=False, max_length=50)
    shippingMethod = serializers.ChoiceField(choices=Order.Shipping.choices)
    paymentMethod = serializers.ChoiceField(choices=Order.Payment.choices)
    paymentProvider = serializers.CharField(max_length=10, required=False, allow_blank=True, default='')
    couponCode = serializers.CharField(max_length=30, required=False, allow_blank=True, default='')
    lang = serializers.ChoiceField(choices=['ka', 'en', 'ru'], required=False, default='ka')
    gift = serializers.BooleanField(required=False, default=False)
    giftMessage = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    # the customer ticked "I accept the Terms and Conditions" — no order without it
    acceptTerms = serializers.BooleanField(required=False, default=False)

    def validate_acceptTerms(self, value):
        if value is not True:
            raise serializers.ValidationError(err('required'))
        return value

    def validate(self, data):
        from .payments import enabled_providers
        if data['paymentMethod'] != Order.Payment.CARD and data['paymentMethod'] not in settings.SHOP['PAYMENT_METHODS']:
            raise serializers.ValidationError({'paymentMethod': err('invalid')})  # e.g. bank transfer while it's switched off
        if data['paymentMethod'] == Order.Payment.CARD:
            if data['paymentProvider'] not in enabled_providers():
                raise serializers.ValidationError({'paymentProvider': err('invalid')})
        else:
            data['paymentProvider'] = ''
        customer = data['customer']
        account = self.context.get('account')
        if account:
            customer['phone'] = account.phone  # orders always carry the verified number of the account
        elif not customer.get('phone'):
            raise serializers.ValidationError({'customer': {'phone': err('required')}})
        if data['shippingMethod'] == Order.Shipping.PICKUP:
            customer['city'] = customer['address'] = ''
            customer['location'] = None
        else:
            missing = {f: err('required') for f in ('city', 'address') if not customer[f]}
            if missing:
                raise serializers.ValidationError({'customer': missing})
        lines, subtotal = price_lines(data['items'])
        coupon, discount, problem = apply_coupon(data['couponCode'], subtotal)
        if problem:
            raise serializers.ValidationError({'couponCode': err(problem)})
        data['_pricing'] = (lines, subtotal, coupon, discount)
        return data

    @transaction.atomic
    def create(self, validated):
        c = validated['customer']
        lines, subtotal, coupon, discount = validated['_pricing']
        if coupon:
            # count the use atomically so a limited code can't be over-used by parallel orders
            used = (Coupon.objects.filter(pk=coupon.pk)
                    .filter(Q(max_uses__isnull=True) | Q(used_count__lt=F('max_uses')))
                    .update(used_count=F('used_count') + 1))
            if not used:
                raise serializers.ValidationError({'couponCode': err('used_up')})
        totals = summarize(subtotal, discount, validated['shippingMethod'])
        account = self.context.get('account')
        order = Order.objects.create(
            customer=account,
            first_name=c['firstName'], last_name=c['lastName'], phone=c['phone'], email=c['email'],
            city=c['city'], address=c['address'], note=c['note'],
            location_lat=c['location'][0] if c['location'] else None, location_lng=c['location'][1] if c['location'] else None,
            shipping_method=validated['shippingMethod'], payment_method=validated['paymentMethod'],
            payment_provider=validated['paymentProvider'],
            subtotal=subtotal, coupon_code=coupon.code if coupon else '', discount=totals['discount'],
            shipping_cost=totals['shipping'], total=totals['total'], lang=validated['lang'],
            is_gift=validated['gift'], gift_message=validated['giftMessage'].strip() if validated['gift'] else '',
            terms_accepted_at=timezone.now(), terms_version=SHOP['TERMS_VERSION'],
        )
        for line in lines:
            line.order = order
        OrderItem.objects.bulk_create(lines)
        if account:  # remember the details for next time
            remember = {k: c[k] for k in ('email', 'city', 'address') if c[k]}
            if c['location']:
                remember.update(location_lat=c['location'][0], location_lng=c['location'][1])
            Customer.objects.filter(pk=account.pk).update(first_name=c['firstName'], last_name=c['lastName'], **remember)
        return order


class QuoteSerializer(serializers.Serializer):
    """Cart totals exactly as the server will charge them (checkout summary, promo codes)."""
    items = OrderItemInputSerializer(many=True, allow_empty=False, max_length=50)
    shippingMethod = serializers.ChoiceField(choices=Order.Shipping.choices, required=False, default=Order.Shipping.TBILISI)
    couponCode = serializers.CharField(max_length=30, required=False, allow_blank=True, default='')

    def quote(self) -> dict:
        data = self.validated_data
        _, subtotal = price_lines(data['items'])
        coupon, discount, problem = apply_coupon(data['couponCode'], subtotal)
        return {**summarize(subtotal, discount, data['shippingMethod']),
                'coupon': coupon_info(coupon), 'couponError': problem,
                'freeShipFrom': SHOP['FREE_SHIPPING_FROM']}


# ---------------------------------------------------------------- orders (output)

class OrderItemPublicSerializer(serializers.ModelSerializer):
    productId = serializers.CharField(source='product_slug')
    productCode = serializers.CharField(source='product_code')
    name = serializers.SerializerMethodField()
    unitPrice = serializers.DecimalField(source='unit_price', max_digits=10, decimal_places=2)
    lineTotal = serializers.DecimalField(source='line_total', max_digits=10, decimal_places=2)

    class Meta:
        model = OrderItem
        fields = ['productId', 'productCode', 'name', 'color', 'size', 'engraving', 'font', 'qty', 'unitPrice', 'lineTotal']

    def get_name(self, obj):
        name = {'ka': obj.name_ka, 'en': obj.name_en}
        if obj.product_id and obj.product and obj.product.name_ru:
            name['ru'] = obj.product.name_ru
        return name


class OrderPublicSerializer(serializers.ModelSerializer):
    """What a customer may see about their own order."""
    createdAt = serializers.DateTimeField(source='created_at')
    firstName = serializers.CharField(source='first_name')
    lastName = serializers.CharField(source='last_name')
    shippingMethod = serializers.CharField(source='shipping_method')
    paymentMethod = serializers.CharField(source='payment_method')
    paymentProvider = serializers.CharField(source='payment_provider')
    paymentStatus = serializers.CharField(source='payment_status')
    shipping = serializers.DecimalField(source='shipping_cost', max_digits=10, decimal_places=2)
    couponCode = serializers.CharField(source='coupon_code')
    items = OrderItemPublicSerializer(many=True)
    events = serializers.SerializerMethodField()
    location = serializers.SerializerMethodField()
    gift = serializers.BooleanField(source='is_gift')
    giftMessage = serializers.CharField(source='gift_message')
    courier = serializers.SerializerMethodField()
    charged = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ['number', 'status', 'createdAt', 'firstName', 'lastName', 'phone', 'city', 'address', 'note',
                  'shippingMethod', 'paymentMethod', 'paymentProvider', 'paymentStatus',
                  'subtotal', 'couponCode', 'discount', 'shipping', 'total', 'items', 'events', 'location', 'gift', 'giftMessage',
                  'courier', 'charged']

    def get_charged(self, obj):
        """Paid with PayPal: the amount actually charged in dollars/euros (PayPal has no lari)."""
        if obj.payment_provider != 'paypal':
            return None
        p = obj.online_payments.filter(status__in=['paid', 'refunded', 'partially_refunded']).exclude(currency='GEL').first()
        return {'currency': p.currency, 'amount': str(p.charged_amount)} if p and p.charged_amount is not None else None

    def get_courier(self, obj):
        """Once the order is with the courier: who has it, their hotline and the parcel's tracking link."""
        if obj.status != Order.Status.SHIPPED or not (obj.courier_name or obj.courier_phone or obj.tracking_code):
            return None
        template = settings.SHOP['COURIER']['TRACKING_URL']
        url = template.replace('{code}', obj.tracking_code) if template and obj.tracking_code else ''
        return {'name': obj.courier_name, 'phone': obj.courier_phone, 'trackingCode': obj.tracking_code, 'trackingUrl': url}

    def get_location(self, obj):
        return {'lat': float(obj.location_lat), 'lng': float(obj.location_lng)} if obj.location_lat is not None else None

    def get_events(self, obj):
        return [{'status': e.status, 'at': e.created_at} for e in obj.events.all()]


def with_ratings(queryset):
    """Products with their published-review average and count (one query, used by the catalogue)."""
    published = Q(reviews__is_published=True)
    return queryset.annotate(rating_avg=Avg('reviews__rating', filter=published), rating_count=Count('reviews', filter=published))


# ---------------------------------------------------------------- reviews

class ReviewSerializer(serializers.ModelSerializer):
    """A review as shown on the product page (author = first name + initial; never the phone)."""
    author = serializers.CharField(read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    color = serializers.SerializerMethodField()
    video = serializers.SerializerMethodField()
    videoStatus = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ['id', 'author', 'rating', 'text', 'lang', 'reply', 'createdAt', 'color', 'video', 'videoStatus']

    def get_video(self, obj):
        """Public only after the shop approved it."""
        return obj.video.url if obj.video and obj.video_approved else None

    def get_videoStatus(self, obj):
        """For the author's own review: whether their video is still waiting for approval."""
        if not self.context.get('own') or not obj.video:
            return None
        return 'approved' if obj.video_approved else 'pending'

    def get_color(self, obj):
        """The colour they bought (from the order), e.g. to show "bought: black"."""
        if not obj.order_id:
            return ''
        item = next((i for i in obj.order.items.all() if i.product_id == obj.product_id), None)
        return item.color if item else ''


VIDEO_TYPES = ('mp4', 'mov', 'm4v', 'webm')


def looks_like_video(head: bytes) -> bool:
    """MP4/MOV/M4V files carry an ISO box ('ftyp', …) at byte 4; WebM starts with the EBML magic number."""
    return head[4:8] in (b'ftyp', b'moov', b'mdat', b'wide', b'free') or head[:4] == b'\x1a\x45\xdf\xa3'


class ReviewInputSerializer(serializers.Serializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    text = serializers.CharField(max_length=1000, required=False, allow_blank=True, default='')
    lang = serializers.ChoiceField(choices=['ka', 'en', 'ru'], required=False, default='ka')
    # optional video of the product (phone video: MP4 / MOV / WebM); shown after the shop approves it
    video = serializers.FileField(required=False, allow_null=True, allow_empty_file=False)
    removeVideo = serializers.BooleanField(required=False, default=False)

    def validate_video(self, f):
        if f is None:
            return f
        if f.size > settings.MAX_VIDEO_UPLOAD_MB * 1024 * 1024:
            raise serializers.ValidationError(err('too_large'))
        ext = f.name.rsplit('.', 1)[-1].lower() if '.' in f.name else ''
        head = f.read(12)
        f.seek(0)
        if ext not in VIDEO_TYPES or not looks_like_video(head):
            raise serializers.ValidationError(err('invalid_type'))
        return f


# ---------------------------------------------------------------- customer account

class AccountSerializer(serializers.ModelSerializer):
    """The signed-in customer's own profile (used to pre-fill checkout)."""
    firstName = serializers.CharField(source='first_name', max_length=60, required=False, allow_blank=True)
    lastName = serializers.CharField(source='last_name', max_length=60, required=False, allow_blank=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    lat = serializers.FloatField(source='location_lat', required=False, allow_null=True)
    lng = serializers.FloatField(source='location_lng', required=False, allow_null=True)

    class Meta:
        model = Customer
        fields = ['phone', 'firstName', 'lastName', 'email', 'city', 'address', 'lat', 'lng', 'createdAt']
        read_only_fields = ['phone']

    def validate(self, data):
        if 'location_lat' in data or 'location_lng' in data:
            lat, lng = data.get('location_lat'), data.get('location_lng')
            if lat is None and lng is None:
                return data
            point = map_point(lat, lng)
            if not point:
                raise serializers.ValidationError({'location': err('invalid')})
            data['location_lat'], data['location_lng'] = point
        return data
