import uuid
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.crypto import get_random_string

from . import constants as C

ORDER_NUMBER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'  # no 0/O/1/I confusion


class Product(models.Model):
    # unique product code, given automatically when the product is created (e.g. BLT-1001) and never changed
    code = models.CharField('პროდუქტის კოდი', max_length=12, unique=True, editable=False,
                            help_text='ავტომატურად ენიჭება ახალ პროდუქტს')
    slug = models.SlugField('იდენტიფიკატორი (URL)', max_length=60, unique=True)
    category = models.CharField('კატეგორია', max_length=20, choices=C.CATEGORY_CHOICES)
    art = models.CharField('ილუსტრაცია', max_length=20, choices=C.ART_CHOICES,
                           help_text='საიტზე დახატული გამოსახულების ტიპი')
    name_ka = models.CharField('სახელი (ქართ.)', max_length=120)
    name_en = models.CharField('სახელი (ინგლ.)', max_length=120)
    short_ka = models.TextField('მოკლე აღწერა (ქართ.)', blank=True)
    short_en = models.TextField('მოკლე აღწერა (ინგლ.)', blank=True)
    details_ka = models.JSONField('დეტალები (ქართ.)', default=list, blank=True, help_text='["100% ნატურალური ტყავი", "…"]')
    details_en = models.JSONField('დეტალები (ინგლ.)', default=list, blank=True)
    care_ka = models.TextField('მოვლა (ქართ.)', blank=True)
    care_en = models.TextField('მოვლა (ინგლ.)', blank=True)
    # Russian (the site's third language); empty fields show the English text instead
    name_ru = models.CharField('სახელი (რუს.)', max_length=120, blank=True)
    short_ru = models.TextField('მოკლე აღწერა (რუს.)', blank=True)
    details_ru = models.JSONField('დეტალები (რუს.)', default=list, blank=True)
    care_ru = models.TextField('მოვლა (რუს.)', blank=True)
    price = models.DecimalField('ფასი (₾)', max_digits=9, decimal_places=2, validators=[MinValueValidator(0)])
    colors = models.JSONField('ფერები', default=list, help_text='ხელმისაწვდომი: ' + ', '.join(C.COLOR_KEYS))
    has_sizes = models.BooleanField('აქვს ზომები (ქამარი)', default=False)
    personalizable = models.BooleanField('შესაძლებელია ქარგვა/გრავირება', default=True)
    personalization_included = models.BooleanField('ქარგვა ფასში შედის', default=False)
    badges = models.JSONField('ნიშნები', default=list, blank=True, help_text='promo, new, bestseller, gift')
    workshop_photo = models.CharField('ფოტო სახელოსნოდან', max_length=120, blank=True,
                                      help_text='ფაილის სახელი public/img-ში, მაგ. tt-wallets.jpg')
    popularity = models.PositiveIntegerField('პოპულარობა', default=50, help_text='0–100, დალაგებისთვის')
    is_active = models.BooleanField('ჩანს საიტზე', default=True)
    sort_order = models.PositiveIntegerField('რიგი', default=0)
    created_at = models.DateTimeField('დამატების თარიღი', default=timezone.now)
    updated_at = models.DateTimeField('განახლდა', auto_now=True)

    class Meta:
        ordering = ['sort_order', 'id']
        verbose_name = 'პროდუქტი'
        verbose_name_plural = 'პროდუქტები'

    def __str__(self):
        return self.name_ka

    @staticmethod
    def next_code(category: str) -> str:
        """Category prefix + the next number across all products: BLT-1001, WLT-1002, …"""
        numbers = [int(c.rsplit('-', 1)[-1]) for c in Product.objects.values_list('code', flat=True)
                   if c and c.rsplit('-', 1)[-1].isdigit()]
        return f"{C.CODE_PREFIX.get(category, 'TRD')}-{max(numbers, default=1000) + 1}"

    def save(self, *args, **kwargs):
        if self.code:
            return super().save(*args, **kwargs)
        from django.db import IntegrityError, transaction
        for attempt in range(5):  # two products created at the same moment: the second takes the next number
            self.code = self.next_code(self.category)
            try:
                with transaction.atomic():
                    return super().save(*args, **kwargs)
            except IntegrityError:
                if attempt == 4 or Product.objects.filter(code=self.code).count() == 0:
                    raise
                self.code = ''

    def clean(self):
        errors = {}
        if not isinstance(self.colors, list) or not self.colors or any(c not in C.COLOR_KEYS for c in self.colors):
            errors['colors'] = 'მიუთითეთ სია ამ ფერებიდან: ' + ', '.join(C.COLOR_KEYS)
        if not isinstance(self.badges, list) or any(b not in C.BADGES for b in self.badges):
            errors['badges'] = 'დასაშვებია: ' + ', '.join(C.BADGES)
        for field in ('details_ka', 'details_en', 'details_ru'):
            value = getattr(self, field)
            if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
                errors[field] = 'უნდა იყოს ტექსტების სია, მაგ. ["…", "…"]'
        if errors:
            raise ValidationError(errors)


def product_image_path(instance, filename):
    return f'products/{instance.product.slug}/{uuid.uuid4().hex[:12]}-{filename}'


class ProductImage(models.Model):
    """A real photo of a product. Optional colour → shown when the customer picks that colour."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='images', verbose_name='პროდუქტი')
    image = models.ImageField('ფოტო', upload_to=product_image_path,
                              help_text='JPG, PNG, WebP ან HEIC (iPhone). ავტომატურად სწორდება, მცირდება და გადადის WebP-ში.')
    thumb = models.ImageField('მინიატურა', upload_to=product_image_path, blank=True, editable=False)
    width = models.PositiveIntegerField(default=0, editable=False)
    height = models.PositiveIntegerField(default=0, editable=False)
    color = models.CharField('ფერი', max_length=20, blank=True, choices=[(k, v['ka']) for k, v in C.COLOR_NAMES.items()],
                             help_text='რომელი ფერის ნივთია ფოტოზე (არასავალდებულო)')
    alt = models.CharField('აღწერა (alt)', max_length=160, blank=True, help_text='მოკლე აღწერა ეკრანის მკითხველებისა და Google-ისთვის')
    sort_order = models.PositiveIntegerField('რიგი', default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['sort_order', 'id']
        verbose_name = 'ფოტო'
        verbose_name_plural = 'ფოტოები'

    def __str__(self):
        return f'{self.product.name_ka} #{self.pk}'

    def clean(self):
        from django.conf import settings
        f = self.image
        if f and getattr(f, 'size', 0) > settings.MAX_IMAGE_UPLOAD_MB * 1024 * 1024:
            raise ValidationError({'image': f'ფაილი ძალიან დიდია (მაქს. {settings.MAX_IMAGE_UPLOAD_MB} MB)'})

    def save(self, *args, **kwargs):
        from .images import process
        new_upload = self.image and not getattr(self.image, '_committed', True)
        if new_upload:
            full, thumb, (self.width, self.height) = process(self.image.file)
            self.image.save(full.name, full, save=False)
            self.thumb.save(thumb.name, thumb, save=False)
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        image, thumb = self.image, self.thumb
        super().delete(*args, **kwargs)
        for f in (image, thumb):
            if f:
                f.storage.delete(f.name)


class Customer(models.Model):
    """A shopper. There are no passwords: the phone number is the identity, proven with a one-time SMS code."""
    phone = models.CharField('ტელეფონი', max_length=20, unique=True, help_text='+995XXXXXXXXX')
    first_name = models.CharField('სახელი', max_length=60, blank=True)
    last_name = models.CharField('გვარი', max_length=60, blank=True)
    email = models.EmailField('ელ-ფოსტა', blank=True)
    city = models.CharField('ქალაქი', max_length=60, blank=True)
    address = models.CharField('მისამართი', max_length=200, blank=True)
    location_lat = models.DecimalField('განედი', max_digits=9, decimal_places=6, null=True, blank=True)
    location_lng = models.DecimalField('გრძედი', max_digits=9, decimal_places=6, null=True, blank=True)
    wishlist = models.JSONField('რჩეულები', default=list, blank=True, help_text='პროდუქტების id-ები (საიტი და აპლიკაცია იზიარებენ)')
    is_active = models.BooleanField('აქტიური', default=True, help_text='გამორთვის შემდეგ კლიენტი ვეღარ შევა და ვეღარ შეუკვეთავს')
    created_at = models.DateTimeField('რეგისტრაცია', auto_now_add=True)
    last_login = models.DateTimeField('ბოლო შესვლა', null=True, blank=True)

    # lets Django REST framework treat a signed-in customer as request.user
    is_authenticated = True
    is_anonymous = False

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'კლიენტი'
        verbose_name_plural = 'კლიენტები'

    def __str__(self):
        return f'{self.full_name} ({self.phone})' if self.full_name else self.phone

    @property
    def full_name(self):
        return f'{self.first_name} {self.last_name}'.strip()


class PhoneCode(models.Model):
    """A one-time sign-in code sent by SMS. Only a keyed hash of the code is stored."""
    phone = models.CharField(max_length=20, db_index=True)
    code_hash = models.CharField(max_length=64)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    used = models.BooleanField(default=False)
    ip = models.GenericIPAddressField(null=True, blank=True)


class CustomerToken(models.Model):
    """One signed-in device (a browser or the mobile app). Only the token's SHA-256 is stored."""
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='tokens')
    key_hash = models.CharField(max_length=64, unique=True)
    client = models.CharField(max_length=10, default='web')  # web | app
    user_agent = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_used = models.DateTimeField(default=timezone.now)


class Order(models.Model):
    class Status(models.TextChoices):
        # three steps: შეკვეთა მიღებულია → დადასტურებულია → გამოგზავნილია (+ cancelled)
        NEW = 'new', 'მიღებულია'
        CONFIRMED = 'confirmed', 'დადასტურებულია'
        SHIPPED = 'shipped', 'გამოგზავნილია'
        CANCELLED = 'cancelled', 'გაუქმებული'

    class Shipping(models.TextChoices):
        # prices: settings.SHOP['SHIPPING']
        TBILISI_EXPRESS = 'tbilisi_express', 'თბილისი — მეორე დღეს'
        TBILISI = 'tbilisi', 'თბილისი — კვირის განმავლობაში'
        REGIONS = 'regions', 'რეგიონი — ქალაქი'
        VILLAGE = 'village', 'რეგიონი — სოფელი'
        TOWNSHIP = 'township', 'რეგიონი — დაბა'
        PICKUP = 'pickup', 'თვითგატანა'

    class Payment(models.TextChoices):
        COD = 'cod', 'გადახდა მიტანისას'
        TRANSFER = 'transfer', 'საბანკო გადარიცხვა'
        CARD = 'card', 'ბარათით ონლაინ'

    class PaymentStatus(models.TextChoices):
        UNPAID = 'unpaid', 'გადასახდელი'
        PENDING = 'pending', 'ელოდება გადახდას'
        PAID = 'paid', 'გადახდილი'
        FAILED = 'failed', 'გადახდა ვერ შესრულდა'
        REFUNDED = 'refunded', 'დაბრუნებული'
        PARTIALLY_REFUNDED = 'partially_refunded', 'ნაწილობრივ დაბრუნებული'

    number = models.CharField('ნომერი', max_length=20, unique=True, editable=False)
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='orders',
                                 verbose_name='კლიენტი')
    status = models.CharField('სტატუსი', max_length=20, choices=Status.choices, default=Status.NEW, db_index=True)
    first_name = models.CharField('სახელი', max_length=60)
    last_name = models.CharField('გვარი', max_length=60, blank=True)
    phone = models.CharField('ტელეფონი', max_length=20, db_index=True)
    email = models.EmailField('ელ-ფოსტა', blank=True)
    city = models.CharField('ქალაქი', max_length=60, blank=True)
    address = models.CharField('მისამართი', max_length=200, blank=True)
    # the pin the customer dropped on the map at checkout (optional) — the courier opens it in Google Maps
    location_lat = models.DecimalField('განედი', max_digits=9, decimal_places=6, null=True, blank=True)
    location_lng = models.DecimalField('გრძედი', max_digits=9, decimal_places=6, null=True, blank=True)
    note = models.TextField('კლიენტის კომენტარი', blank=True)
    is_gift = models.BooleanField('საჩუქარია', default=False, help_text='ყუთში ფასი არ ჩადოთ')
    gift_message = models.CharField('ბარათის ტექსტი', max_length=200, blank=True)
    shipping_method = models.CharField('მიწოდება', max_length=20, choices=Shipping.choices)
    payment_method = models.CharField('გადახდა', max_length=20, choices=Payment.choices)
    payment_provider = models.CharField('ბანკი', max_length=10, blank=True, help_text='ონლაინ გადახდისას: bog / tbc')
    payment_status = models.CharField('გადახდის სტატუსი', max_length=20, choices=PaymentStatus.choices,
                                      default=PaymentStatus.UNPAID, db_index=True)
    subtotal = models.DecimalField('ჯამი', max_digits=10, decimal_places=2)
    coupon_code = models.CharField('პრომო კოდი', max_length=30, blank=True)
    discount = models.DecimalField('ფასდაკლება', max_digits=10, decimal_places=2, default=0)
    shipping_cost = models.DecimalField('მიწოდების ფასი', max_digits=10, decimal_places=2)
    total = models.DecimalField('სულ', max_digits=10, decimal_places=2)
    lang = models.CharField('ენა', max_length=2, default='ka')
    # proof that the customer accepted the Terms and Conditions at checkout (required for every order)
    terms_accepted_at = models.DateTimeField('პირობებს დაეთანხმა', null=True, blank=True)
    terms_version = models.CharField('პირობების ვერსია', max_length=20, blank=True)
    # courier: filled with the default courier when the order is marked "shipped"; editable per order
    courier_name = models.CharField('საკურიერო სამსახური', max_length=60, blank=True)
    courier_phone = models.CharField('კურიერის ცხელი ხაზი', max_length=30, blank=True)
    tracking_code = models.CharField('თრექინგ კოდი', max_length=60, blank=True,
                                     help_text='კურიერის გზავნილის ნომერი — კლიენტი ნახავს შეკვეთის გვერდზე და SMS-ში')
    admin_note = models.TextField('შიდა შენიშვნა', blank=True)
    created_at = models.DateTimeField('შეიქმნა', auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField('განახლდა', auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'შეკვეთა'
        verbose_name_plural = 'შეკვეთები'

    def __str__(self):
        return self.number

    @classmethod
    def from_db(cls, db, field_names, values):
        instance = super().from_db(db, field_names, values)
        instance._loaded_status = instance.__dict__.get('status')
        return instance

    @staticmethod
    def generate_number() -> str:
        date = timezone.localdate().strftime('%y%m%d')
        while True:
            number = f'TR-{date}-{get_random_string(4, ORDER_NUMBER_ALPHABET)}'
            if not Order.objects.filter(number=number).exists():
                return number

    def save(self, *args, **kwargs):
        creating = self._state.adding
        if creating and not self.number:
            self.number = self.generate_number()
        changed = not creating and getattr(self, '_loaded_status', self.status) != self.status
        if changed and self.status == self.Status.SHIPPED and self.shipping_method != self.Shipping.PICKUP:
            courier = settings.SHOP['COURIER']
            self.courier_name = self.courier_name or courier['NAME']
            self.courier_phone = self.courier_phone or courier['PHONE']
            if kwargs.get('update_fields') is not None:  # e.g. the admin's bulk status buttons save only the status
                kwargs['update_fields'] = {*kwargs['update_fields'], 'courier_name', 'courier_phone'}
        super().save(*args, **kwargs)
        # every status change is recorded, so customers see a timeline
        if creating or changed:
            OrderEvent.objects.create(order=self, status=self.status)
        if changed:
            from django.db import transaction
            from . import sms
            status = self.status
            transaction.on_commit(lambda: sms.notify(self, status))
        self._loaded_status = self.status

    @property
    def customer_name(self):
        return f'{self.first_name} {self.last_name}'.strip()

    @property
    def map_url(self) -> str:
        """Google Maps link to the delivery pin (opens the navigation app on the courier's phone)."""
        if self.location_lat is None or self.location_lng is None:
            return ''
        return f'https://www.google.com/maps/search/?api=1&query={self.location_lat},{self.location_lng}'


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items', verbose_name='შეკვეთა')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='პროდუქტი')
    product_slug = models.SlugField('პროდუქტის id', max_length=60)
    product_code = models.CharField('პროდუქტის კოდი', max_length=12, blank=True)
    name_ka = models.CharField('სახელი', max_length=120)
    name_en = models.CharField('სახელი (ინგლ.)', max_length=120)
    color = models.CharField('ფერი', max_length=20)
    size = models.PositiveSmallIntegerField('ზომა (სმ)', null=True, blank=True)
    engraving = models.CharField('ქარგვის ტექსტი', max_length=40, blank=True)
    font = models.CharField('შრიფტი', max_length=20, blank=True)
    qty = models.PositiveSmallIntegerField('რაოდენობა')
    unit_price = models.DecimalField('ერთეულის ფასი', max_digits=10, decimal_places=2)
    line_total = models.DecimalField('ჯამი', max_digits=10, decimal_places=2)

    class Meta:
        ordering = ['id']
        verbose_name = 'შეკვეთის ნივთი'
        verbose_name_plural = 'ნივთები'

    def __str__(self):
        return f'{self.name_ka} × {self.qty}'

    @property
    def color_name(self):
        return C.COLOR_NAMES.get(self.color, {}).get('ka', self.color)


class SmsMessage(models.Model):
    """Every order SMS sent to a customer, with the provider's answer and (smsoffice.ge) the delivery report.
    Sign-in codes are not stored here."""
    class Status(models.TextChoices):
        QUEUED = 'queued', 'იგზავნება'
        SENT = 'sent', 'გაიგზავნა'
        DELIVERED = 'delivered', 'მიიღო'
        UNDELIVERED = 'undelivered', 'ვერ მიიღო'
        EXPIRED = 'expired', 'ვადა გაუვიდა'
        FAILED = 'failed', 'ვერ გაიგზავნა'

    order = models.ForeignKey(Order, on_delete=models.CASCADE, null=True, blank=True, related_name='sms', verbose_name='შეკვეთა')
    phone = models.CharField('ტელეფონი', max_length=20)
    event = models.CharField('ეტაპი', max_length=20)
    text = models.TextField('ტექსტი')
    reference = models.CharField('იდენტიფიკატორი', max_length=20, unique=True)
    status = models.CharField('სტატუსი', max_length=12, choices=Status.choices, default=Status.QUEUED, db_index=True)
    error = models.CharField('მიზეზი', max_length=200, blank=True)
    created_at = models.DateTimeField('გაიგზავნა', auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField('განახლდა', auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'SMS'
        verbose_name_plural = 'SMS შეტყობინებები'

    def __str__(self):
        return f'{self.phone} · {self.event}'


class OrderEvent(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='events')
    status = models.CharField('სტატუსი', max_length=20, choices=Order.Status.choices)
    created_at = models.DateTimeField('დრო', auto_now_add=True)

    class Meta:
        ordering = ['id']
        verbose_name = 'სტატუსის ცვლილება'
        verbose_name_plural = 'სტატუსის ისტორია'

    def __str__(self):
        return f'{self.order.number}: {self.get_status_display()}'


def review_video_path(instance, filename):
    ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else 'mp4'
    return f'reviews/{instance.product.slug}/{uuid.uuid4().hex[:16]}.{ext}'


class Review(models.Model):
    """A rating from a customer who actually received the product (verified purchase). One per customer and product."""
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='reviews', verbose_name='პროდუქტი')
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='reviews', verbose_name='კლიენტი')
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name='reviews', verbose_name='შეკვეთა')
    rating = models.PositiveSmallIntegerField('შეფასება', validators=[MinValueValidator(1), MaxValueValidator(5)])
    text = models.TextField('ტექსტი', max_length=1000, blank=True)
    lang = models.CharField('ენა', max_length=2, default='ka')
    is_published = models.BooleanField('გამოქვეყნებული', default=True, help_text='მოხსენით, რომ შეფასება საიტზე აღარ გამოჩნდეს')
    # a customer's video of the product: shown on the site only after the shop approves it
    video = models.FileField('ვიდეო', upload_to=review_video_path, blank=True)
    video_approved = models.BooleanField('ვიდეო დამტკიცებულია', default=False,
                                         help_text='მონიშნეთ, როცა ვიდეოს ნახავთ — მხოლოდ ამის შემდეგ გამოჩნდება საიტზე')
    reply = models.TextField('ტრიადას პასუხი', max_length=1000, blank=True, help_text='გამოჩნდება შეფასების ქვეშ')
    created_at = models.DateTimeField('დაიწერა', auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField('განახლდა', auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        constraints = [models.UniqueConstraint(fields=['product', 'customer'], name='one_review_per_customer_and_product')]
        verbose_name = 'შეფასება'
        verbose_name_plural = 'შეფასებები'

    def __str__(self):
        return f'{self.product} — {self.rating}★'

    @property
    def author(self) -> str:
        """First name + initial only, e.g. 'ნიკა ბ.' — never the phone number."""
        c = self.customer
        if not c.first_name:
            return ''
        return f'{c.first_name} {c.last_name[:1]}.' if c.last_name else c.first_name


class Inquiry(models.Model):
    class Status(models.TextChoices):
        NEW = 'new', 'ახალი'
        CONTACTED = 'contacted', 'დაკავშირებული'
        CLOSED = 'closed', 'დახურული'

    company = models.CharField('კომპანია', max_length=100)
    contact_person = models.CharField('საკონტაქტო პირი', max_length=80)
    phone = models.CharField('ტელეფონი', max_length=20)
    email = models.EmailField('ელ-ფოსტა', blank=True)
    interest = models.CharField('ინტერესი', max_length=60, blank=True)
    quantity = models.CharField('რაოდენობა', max_length=40, blank=True)
    message = models.TextField('შეტყობინება', blank=True)
    status = models.CharField('სტატუსი', max_length=20, choices=Status.choices, default=Status.NEW, db_index=True)
    created_at = models.DateTimeField('შეიქმნა', auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'კორპორატიული მოთხოვნა'
        verbose_name_plural = 'კორპორატიული მოთხოვნები'

    def __str__(self):
        return f'{self.company} — {self.contact_person}'


class Coupon(models.Model):
    """Promo codes (e.g. TIKTOK10) — validated and applied on the server."""

    class Kind(models.TextChoices):
        PERCENT = 'percent', 'პროცენტი (%)'
        FIXED = 'fixed', 'ფიქსირებული თანხა (₾)'

    code = models.CharField('კოდი', max_length=30, unique=True, help_text='მაგ. TIKTOK10 — მომხმარებელი წერს ამ კოდს კალათაში')
    kind = models.CharField('ტიპი', max_length=10, choices=Kind.choices, default=Kind.PERCENT)
    value = models.DecimalField('ფასდაკლება', max_digits=8, decimal_places=2, validators=[MinValueValidator(Decimal('0.01'))],
                                help_text='10 = 10% ან 10 ₾, ტიპის მიხედვით')
    min_subtotal = models.DecimalField('მინიმალური ჯამი (₾)', max_digits=10, decimal_places=2, default=0)
    is_active = models.BooleanField('აქტიური', default=True)
    starts_at = models.DateTimeField('იწყება', null=True, blank=True)
    ends_at = models.DateTimeField('მთავრდება', null=True, blank=True)
    max_uses = models.PositiveIntegerField('გამოყენების ლიმიტი', null=True, blank=True, help_text='ცარიელი = შეუზღუდავი')
    used_count = models.PositiveIntegerField('გამოყენებულია', default=0)
    note = models.CharField('შენიშვნა', max_length=120, blank=True, help_text='მაგ. TikTok live, 15 ნოემბერი')
    created_at = models.DateTimeField('შეიქმნა', auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'პრომო კოდი'
        verbose_name_plural = 'პრომო კოდები'

    def __str__(self):
        return self.code

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def clean(self):
        if self.kind == self.Kind.PERCENT and self.value and self.value > 100:
            raise ValidationError({'value': 'პროცენტი არ შეიძლება იყოს 100-ზე მეტი'})
        if self.starts_at and self.ends_at and self.ends_at <= self.starts_at:
            raise ValidationError({'ends_at': 'დასრულება უნდა იყოს დაწყების შემდეგ'})

    @property
    def label(self) -> str:
        value = f'{self.value:.0f}' if self.value == int(self.value) else f'{self.value}'
        return f'-{value}%' if self.kind == self.Kind.PERCENT else f'-{value} ₾'

    def problem(self, subtotal: Decimal) -> str | None:
        """Why this code can't be used right now (None = usable)."""
        now = timezone.now()
        if not self.is_active:
            return 'inactive'
        if self.starts_at and now < self.starts_at:
            return 'not_started'
        if self.ends_at and now >= self.ends_at:
            return 'expired'
        if self.max_uses is not None and self.used_count >= self.max_uses:
            return 'used_up'
        if subtotal < self.min_subtotal:
            return 'min_subtotal'
        return None

    def discount_for(self, subtotal: Decimal) -> Decimal:
        raw = subtotal * self.value / 100 if self.kind == self.Kind.PERCENT else min(self.value, subtotal)
        return Decimal(raw).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


class OnlinePayment(models.Model):
    """One attempt to pay an order by card through a bank (BOG / TBC)."""

    class Status(models.TextChoices):
        PENDING = 'pending', 'მოლოდინში'
        PAID = 'paid', 'გადახდილი'
        FAILED = 'failed', 'წარუმატებელი'
        REFUNDED = 'refunded', 'დაბრუნებული'
        PARTIALLY_REFUNDED = 'partially_refunded', 'ნაწილობრივ დაბრუნებული'

    uuid = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='online_payments', verbose_name='შეკვეთა')
    provider = models.CharField('ბანკი', max_length=10)
    provider_payment_id = models.CharField('ბანკის გადახდის ID', max_length=80, blank=True, db_index=True)
    status = models.CharField('სტატუსი', max_length=20, choices=Status.choices, default=Status.PENDING)
    amount = models.DecimalField('თანხა', max_digits=10, decimal_places=2)
    refunded_amount = models.DecimalField('დაბრუნებული', max_digits=10, decimal_places=2, default=0)
    # PayPal has no lari: what the customer was actually charged, and the National Bank rate used
    currency = models.CharField('ვალუტა', max_length=3, default='GEL')
    charged_amount = models.DecimalField('ჩამოჭრილი თანხა (ვალუტაში)', max_digits=10, decimal_places=2, null=True, blank=True)
    exchange_rate = models.DecimalField('კურსი (₾ ერთეულზე)', max_digits=10, decimal_places=4, null=True, blank=True)
    redirect_url = models.URLField('გადახდის გვერდი', max_length=500, blank=True)
    raw = models.JSONField('ბანკის ბოლო პასუხი', default=dict, blank=True)
    created_at = models.DateTimeField('შეიქმნა', auto_now_add=True)
    updated_at = models.DateTimeField('განახლდა', auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'ონლაინ გადახდა'
        verbose_name_plural = 'ონლაინ გადახდები'
        constraints = [models.UniqueConstraint(fields=['provider', 'provider_payment_id'],
                                               condition=~models.Q(provider_payment_id=''), name='uniq_provider_payment')]

    def __str__(self):
        return f'{self.order.number} · {self.provider} · {self.get_status_display()}'


# ---------------------------------------------------------------- "Your own design" (custom design requests)

def _design_token() -> str:
    return get_random_string(16, 'abcdefghijkmnpqrstuvwxyz23456789')


class DesignRequest(models.Model):
    """A customer's own design — a logo, sketch or photo — to be made into one of the shop's items.
    The workshop sets the price; the customer confirms it on their private link, and it becomes a normal order."""

    class Status(models.TextChoices):
        NEW = 'new', 'ახალი — ფასს ელოდება'
        QUOTED = 'quoted', 'ფასი გაეგზავნა'
        ACCEPTED = 'accepted', 'შეკვეთილია'
        DECLINED = 'declined', 'კლიენტმა უარი თქვა'
        REJECTED = 'rejected', 'ვერ დავამზადებთ'

    number = models.CharField('ნომერი', max_length=20, unique=True, editable=False)
    token = models.CharField('საიდუმლო ბმულის კოდი', max_length=24, default=_design_token, editable=False)
    status = models.CharField('სტატუსი', max_length=12, choices=Status.choices, default=Status.NEW, db_index=True)
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='ნივთი',
                                help_text='ცარიელი = „სხვა ნივთი“ (კლიენტმა აღწერაში ახსნა)')
    description = models.TextField('რა უნდა კლიენტს')
    color = models.CharField('ფერი', max_length=20, blank=True)
    qty = models.PositiveSmallIntegerField('რაოდენობა', default=1, validators=[MinValueValidator(1), MaxValueValidator(50)])
    first_name = models.CharField('სახელი', max_length=60)
    last_name = models.CharField('გვარი', max_length=60, blank=True)
    phone = models.CharField('ტელეფონი', max_length=20, db_index=True)
    email = models.EmailField('ელ-ფოსტა', blank=True)
    city = models.CharField('ქალაქი', max_length=60, blank=True)
    address = models.CharField('მისამართი', max_length=200, blank=True)
    # the delivery pin the customer dropped on the map (optional) — carried over to the order
    location_lat = models.DecimalField('განედი', max_digits=9, decimal_places=6, null=True, blank=True)
    location_lng = models.DecimalField('გრძედი', max_digits=9, decimal_places=6, null=True, blank=True)
    customer = models.ForeignKey(Customer, on_delete=models.SET_NULL, null=True, blank=True, related_name='design_requests',
                                 verbose_name='კლიენტის ანგარიში')
    lang = models.CharField('ენა', max_length=2, default='ka')
    # the workshop's answer
    quote_price = models.DecimalField('ფასი ერთ ცალზე (₾)', max_digits=9, decimal_places=2, null=True, blank=True,
                                      validators=[MinValueValidator(0)],
                                      help_text='ჩაწერეთ ფასი და შეინახეთ — კლიენტს ეგზავნება ბმული, სადაც ნახავს და დაადასტურებს')
    make_days = models.PositiveSmallIntegerField('დამზადების ვადა (დღე)', null=True, blank=True)
    quote_note = models.TextField('შეტყობინება კლიენტს', blank=True, help_text='ჩანს კლიენტის გვერდზე ფასთან ერთად')
    admin_note = models.TextField('შიდა შენიშვნა', blank=True)
    order = models.ForeignKey(Order, on_delete=models.SET_NULL, null=True, blank=True, related_name='design_requests',
                              verbose_name='შეკვეთა')
    quoted_at = models.DateTimeField('ფასი გაეგზავნა', null=True, blank=True)
    answered_at = models.DateTimeField('კლიენტმა უპასუხა', null=True, blank=True)
    created_at = models.DateTimeField('შეიქმნა', auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField('განახლდა', auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'დიზაინის მოთხოვნა'
        verbose_name_plural = 'შენი დიზაინი — მოთხოვნები'

    def __str__(self):
        return self.number

    @staticmethod
    def generate_number() -> str:
        date = timezone.localdate().strftime('%y%m%d')
        while True:
            number = f'D-{date}-{get_random_string(4, ORDER_NUMBER_ALPHABET)}'
            if not DesignRequest.objects.filter(number=number).exists():
                return number

    @property
    def customer_name(self):
        return f'{self.first_name} {self.last_name}'.strip()

    @property
    def link(self) -> str:
        """The customer's private page: the request, the workshop's price, confirm or decline."""
        return f"{settings.PAYMENTS['SITE_URL']}/design/{self.number}?k={self.token}"

    def save(self, *args, **kwargs):
        if not self.number:
            self.number = self.generate_number()
        # the workshop entered a price: the customer is told (SMS when it's switched on; the admin also has a WhatsApp button)
        just_quoted = self.status == self.Status.NEW and self.quote_price is not None and self.pk is not None
        if just_quoted:
            self.status = self.Status.QUOTED
            self.quoted_at = timezone.now()
            if kwargs.get('update_fields') is not None:
                kwargs['update_fields'] = {*kwargs['update_fields'], 'status', 'quoted_at'}
        super().save(*args, **kwargs)
        if just_quoted:
            from django.db import transaction
            from . import sms
            transaction.on_commit(lambda: sms.notify_design(self))


def design_image_path(instance, filename):
    return f'design/{instance.request.number}/{uuid.uuid4().hex[:12]}-{filename}'


class DesignImage(models.Model):
    """A picture the customer attached: their logo, sketch or photo (stored as WebP, like product photos)."""
    request = models.ForeignKey(DesignRequest, on_delete=models.CASCADE, related_name='images', verbose_name='მოთხოვნა')
    image = models.ImageField('სურათი', upload_to=design_image_path)
    thumb = models.ImageField('მინიატურა', upload_to=design_image_path, blank=True, editable=False)
    width = models.PositiveIntegerField(default=0, editable=False)
    height = models.PositiveIntegerField(default=0, editable=False)
    original_name = models.CharField('ფაილის სახელი', max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']
        verbose_name = 'სურათი'
        verbose_name_plural = 'კლიენტის სურათები'

    def __str__(self):
        return f'{self.request.number} #{self.pk}'

    def save(self, *args, **kwargs):
        from .images import process
        if self.image and not getattr(self.image, '_committed', True):
            self.original_name = (getattr(self.image, 'name', '') or '')[:120]
            full, thumb, (self.width, self.height) = process(self.image.file)
            self.image.save(full.name, full, save=False)
            self.thumb.save(thumb.name, thumb, save=False)
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        image, thumb = self.image, self.thumb
        super().delete(*args, **kwargs)
        for f in (image, thumb):
            if f:
                f.storage.delete(f.name)
