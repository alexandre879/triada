from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.crypto import get_random_string

from . import constants as C

ORDER_NUMBER_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'  # no 0/O/1/I confusion


class Product(models.Model):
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

    def clean(self):
        errors = {}
        if not isinstance(self.colors, list) or not self.colors or any(c not in C.COLOR_KEYS for c in self.colors):
            errors['colors'] = 'მიუთითეთ სია ამ ფერებიდან: ' + ', '.join(C.COLOR_KEYS)
        if not isinstance(self.badges, list) or any(b not in C.BADGES for b in self.badges):
            errors['badges'] = 'დასაშვებია: ' + ', '.join(C.BADGES)
        for field in ('details_ka', 'details_en'):
            value = getattr(self, field)
            if not isinstance(value, list) or any(not isinstance(v, str) for v in value):
                errors[field] = 'უნდა იყოს ტექსტების სია, მაგ. ["…", "…"]'
        if errors:
            raise ValidationError(errors)


class Order(models.Model):
    class Status(models.TextChoices):
        NEW = 'new', 'ახალი'
        CONFIRMED = 'confirmed', 'დადასტურებული'
        IN_PRODUCTION = 'in_production', 'მზადდება'
        SHIPPED = 'shipped', 'გზაშია'
        DELIVERED = 'delivered', 'მიწოდებულია'
        CANCELLED = 'cancelled', 'გაუქმებული'

    class Shipping(models.TextChoices):
        TBILISI = 'tbilisi', 'კურიერი თბილისში'
        REGIONS = 'regions', 'რეგიონებში'
        PICKUP = 'pickup', 'თვითგატანა'

    class Payment(models.TextChoices):
        COD = 'cod', 'გადახდა მიტანისას'
        TRANSFER = 'transfer', 'საბანკო გადარიცხვა'

    number = models.CharField('ნომერი', max_length=20, unique=True, editable=False)
    status = models.CharField('სტატუსი', max_length=20, choices=Status.choices, default=Status.NEW, db_index=True)
    first_name = models.CharField('სახელი', max_length=60)
    last_name = models.CharField('გვარი', max_length=60, blank=True)
    phone = models.CharField('ტელეფონი', max_length=20, db_index=True)
    email = models.EmailField('ელ-ფოსტა', blank=True)
    city = models.CharField('ქალაქი', max_length=60, blank=True)
    address = models.CharField('მისამართი', max_length=200, blank=True)
    note = models.TextField('კლიენტის კომენტარი', blank=True)
    shipping_method = models.CharField('მიწოდება', max_length=20, choices=Shipping.choices)
    payment_method = models.CharField('გადახდა', max_length=20, choices=Payment.choices)
    subtotal = models.DecimalField('ჯამი', max_digits=10, decimal_places=2)
    shipping_cost = models.DecimalField('მიწოდების ფასი', max_digits=10, decimal_places=2)
    total = models.DecimalField('სულ', max_digits=10, decimal_places=2)
    lang = models.CharField('ენა', max_length=2, default='ka')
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
        super().save(*args, **kwargs)
        # every status change is recorded, so customers see a timeline
        if creating or changed:
            OrderEvent.objects.create(order=self, status=self.status)
        self._loaded_status = self.status

    @property
    def customer_name(self):
        return f'{self.first_name} {self.last_name}'.strip()


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='items', verbose_name='შეკვეთა')
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True, blank=True, verbose_name='პროდუქტი')
    product_slug = models.SlugField('პროდუქტის id', max_length=60)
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
