import csv
import re

from django.contrib import admin, messages
from django.http import HttpResponse
from django.utils import timezone
from django.contrib.auth.admin import GroupAdmin as BaseGroupAdmin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group, User
from django.utils.html import format_html
from unfold.admin import ModelAdmin, TabularInline
from unfold.decorators import action, display
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from .dashboard import STATUS_LABEL
from . import payments
from .models import (Coupon, Customer, CustomerToken, DesignImage, DesignRequest, Inquiry, OnlinePayment, Order, OrderEvent,
                     OrderItem, Product, ProductImage, Review, SmsMessage)

PAYMENT_LABEL = {'unpaid': 'default', 'pending': 'warning', 'paid': 'success', 'failed': 'danger',
                 'refunded': 'info', 'partially_refunded': 'info'}

INQUIRY_LABEL = {'new': 'info', 'contacted': 'warning', 'closed': 'success'}


def gel(value):
    """98.00 → '98 ₾', 12.50 → '12.50 ₾' (keeps admin columns on one line)."""
    return f'{value:.0f} ₾' if value == int(value) else f'{value:.2f} ₾'
BADGE_TEXT = {'promo': 'აქცია', 'new': 'ახალი', 'bestseller': 'ბესტსელერი', 'gift': 'საჩუქრად'}


# ------------------------------------------------------------------ products

class ProductImageInline(TabularInline):
    model = ProductImage
    extra = 1
    tab = True
    verbose_name_plural = 'ფოტოები'
    fields = ['preview', 'image', 'color', 'alt', 'sort_order']
    readonly_fields = ['preview']

    @display(description='')
    def preview(self, obj):
        if obj and obj.thumb:
            return format_html('<img src="{}" alt="" style="height:72px;width:72px;object-fit:cover;border-radius:10px">', obj.thumb.url)
        return '—'


@admin.register(Product)
class ProductAdmin(ModelAdmin):
    list_display = ['product', 'code', 'photo', 'category', 'price', 'is_active', 'popularity', 'badge_labels', 'updated_at']
    list_display_links = ['product']
    list_editable = ['price', 'is_active', 'popularity']
    list_filter = ['category', 'is_active', 'has_sizes', 'personalizable']
    list_filter_submit = True
    search_fields = ['code', 'name_ka', 'name_en', 'name_ru', 'slug']
    prepopulated_fields = {'slug': ['name_en']}
    readonly_fields = ['code', 'updated_at']
    warn_unsaved_form = True
    compressed_fields = True
    inlines = [ProductImageInline]
    fieldsets = [
        ('ძირითადი', {'classes': ['tab'], 'fields': ['code', 'name_ka', 'name_en', 'slug', 'category', 'price', 'is_active']}),
        ('ვარიანტები', {'classes': ['tab'], 'fields': ['colors', 'has_sizes', 'personalizable', 'personalization_included']}),
        ('აღწერა', {'classes': ['tab'], 'fields': ['short_ka', 'short_en', 'details_ka', 'details_en', 'care_ka', 'care_en']}),
        ('რუსულად', {'classes': ['tab'], 'fields': ['name_ru', 'short_ru', 'details_ru', 'care_ru']}),
        ('საიტზე ჩვენება', {'classes': ['tab'], 'fields': ['art', 'workshop_photo', 'badges', 'popularity', 'sort_order', 'created_at', 'updated_at']}),
    ]

    @display(description='პროდუქტი', header=True, ordering='name_ka')
    def product(self, obj):
        return obj.name_ka, f'{obj.name_en} · {len(obj.colors or [])} ფერი'

    @display(description='ფოტო')
    def photo(self, obj):
        first = obj.images.first()
        if first and first.thumb:
            return format_html('<img src="{}" alt="" style="height:40px;width:40px;object-fit:cover;border-radius:8px">', first.thumb.url)
        return format_html('<span style="opacity:.5">{}</span>', '—')

    def get_queryset(self, request):
        return super().get_queryset(request).prefetch_related('images')

    @display(description='ნიშანი', label={'promo': 'danger', 'new': 'info', 'bestseller': 'primary', 'gift': 'success'})
    def badge_labels(self, obj):
        # Unfold colours one label per cell — show the product's main badge
        return (obj.badges[0], BADGE_TEXT.get(obj.badges[0], obj.badges[0])) if obj.badges else None


# ------------------------------------------------------------------ orders

class OrderItemInline(TabularInline):
    model = OrderItem
    extra = 0
    can_delete = False
    tab = True
    verbose_name_plural = 'ნივთები'
    fields = ['product_code', 'name_ka', 'color_name', 'size', 'engraving', 'font', 'qty', 'unit_price', 'line_total']
    readonly_fields = fields

    @display(description='ფერი')
    def color_name(self, obj):
        return obj.color_name

    def has_add_permission(self, request, obj=None):
        return False


class OnlinePaymentInline(TabularInline):
    model = OnlinePayment
    extra = 0
    can_delete = False
    tab = True
    verbose_name_plural = 'ონლაინ გადახდები'
    fields = ['provider', 'provider_payment_id', 'status', 'amount', 'charged', 'refunded_amount', 'created_at']
    readonly_fields = fields

    @admin.display(description='ჩამოიჭრა')
    def charged(self, obj):
        """PayPal: what the customer actually paid, in dollars/euros, at the National Bank rate of that day."""
        if obj.charged_amount is None or obj.currency == 'GEL':
            return '—'
        return f'{obj.charged_amount} {obj.currency} (1 {obj.currency} = {obj.exchange_rate} ₾)'

    def has_add_permission(self, request, obj=None):
        return False


SMS_STATE = {'queued': '⏳', 'sent': '📤', 'delivered': '✅', 'undelivered': '❌', 'expired': '⌛', 'failed': '⚠️'}


class SmsInline(TabularInline):
    """The customer's SMS for this order and whether each one arrived (delivery reports from smsoffice.ge)."""
    model = SmsMessage
    extra = 0
    can_delete = False
    tab = True
    verbose_name_plural = 'SMS'
    fields = ['created_at', 'event', 'state', 'text', 'error']
    readonly_fields = fields

    @display(description='სტატუსი')
    def state(self, obj):
        return f'{SMS_STATE.get(obj.status, "")} {obj.get_status_display()}'

    def has_add_permission(self, request, obj=None):
        return False


class OrderEventInline(TabularInline):
    model = OrderEvent
    extra = 0
    can_delete = False
    tab = True
    verbose_name_plural = 'სტატუსის ისტორია'
    fields = ['status', 'created_at']
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


def _status_action(new_status, icon):
    label = Order.Status(new_status).label

    def set_status(modeladmin, request, queryset):
        changed = 0
        for order in queryset:
            if order.status != new_status:
                order.status = new_status
                order.save(update_fields=['status', 'updated_at'])  # save() records the history
                changed += 1
        modeladmin.message_user(request, f'განახლდა {changed} შეკვეთა → {label}', messages.SUCCESS)

    # each action needs its own name before decorating (Django keys actions by __name__)
    set_status.__name__ = f'mark_{new_status}'
    return action(description=f'სტატუსი → {label}', icon=icon)(set_status)


@admin.register(Order)
class OrderAdmin(ModelAdmin):
    # status is changed with the bulk actions or on the order page — the list stays clean
    list_display = ['order', 'status_label', 'payment_label', 'total_display', 'phone_link', 'shipping_method', 'payment_method', 'created_at']
    list_display_links = ['order']
    list_filter = ['status', 'payment_status', 'payment_method', 'shipping_method', 'created_at']
    list_filter_submit = True
    search_fields = ['number', 'phone', 'first_name', 'last_name', 'email']
    list_per_page = 50
    inlines = [OrderItemInline, OnlinePaymentInline, OrderEventInline, SmsInline]
    actions = [_status_action(s, i) for s, i in [
        ('confirmed', 'task_alt'), ('shipped', 'local_shipping'), ('cancelled', 'cancel'),
    ]] + ['print_slips', 'sync_payments', 'refund_payments', 'export_csv']
    readonly_fields = ['number', 'created_at', 'updated_at', 'subtotal', 'coupon_code', 'discount', 'shipping_cost', 'total', 'lang',
                       'payment_provider', 'customer', 'map_link', 'terms_accepted_at', 'terms_version']
    warn_unsaved_form = True
    compressed_fields = True
    fieldsets = [
        ('შეკვეთა', {'fields': ['number', 'status', 'created_at', 'admin_note']}),
        ('კლიენტი', {'fields': ['customer', 'first_name', 'last_name', 'phone', 'email', 'note', 'is_gift', 'gift_message']}),
        ('მიწოდება და გადახდა', {'fields': ['shipping_method', 'city', 'address', 'map_link', 'payment_method', 'payment_provider', 'payment_status']}),
        # filled with the default courier (COURIER_NAME / COURIER_PHONE) when the status becomes "გამოგზავნილია"; the customer
        # sees them on the order page and in the SMS — add the parcel's tracking code before switching to "გამოგზავნილია"
        ('კურიერი', {'fields': ['courier_name', 'courier_phone', 'tracking_code']}),
        ('თანხა', {'fields': ['subtotal', 'coupon_code', 'discount', 'shipping_cost', 'total', 'lang', 'updated_at']}),
        ('წესები და პირობები', {'fields': ['terms_accepted_at', 'terms_version']}),
    ]

    @display(description='მდებარეობა რუკაზე')
    def map_link(self, obj):
        if not obj.map_url:
            return 'კლიენტს რუკაზე არ მოუნიშნავს'
        return format_html('<a href="{}" target="_blank" rel="noopener" class="font-semibold text-primary-600">📍 Google Maps-ში გახსნა</a>'
                           ' <span class="text-base-400">({}, {})</span>', obj.map_url, obj.location_lat, obj.location_lng)

    @display(description='გადახდა', ordering='payment_status', label=PAYMENT_LABEL)
    def payment_label(self, obj):
        if obj.payment_method != Order.Payment.CARD and obj.payment_status == Order.PaymentStatus.UNPAID:
            return None  # cash / transfer: nothing to show until marked paid
        return obj.payment_status, obj.get_payment_status_display()

    @action(description='ბეჭდვა (სახელოსნოსა და კურიერისთვის)', icon='print')
    def print_slips(self, request, queryset):
        """One A5 page per order: what to make (embroidery text large) and where to deliver (QR to the map pin)."""
        import segno
        from django.shortcuts import render
        orders = list(queryset.prefetch_related('items').order_by('created_at')[:200])
        for o in orders:
            # omitsize → a viewBox instead of fixed pixels, so the code scales to the printed size
            o.qr = segno.make(o.map_url, error='m').svg_inline(border=1, omitsize=True) if o.map_url else ''
            o.phone_display = re.sub(r'^\+995(\d{3})(\d{2})(\d{2})(\d{2})$', r'+995 \1 \2 \3 \4', o.phone)
        return render(request, 'shop/order_slips.html', {'orders': orders})

    @action(description='გადახდის სტატუსის განახლება (ბანკიდან)', icon='sync')
    def sync_payments(self, request, queryset):
        done = failed = 0
        for p in OnlinePayment.objects.filter(order__in=queryset).exclude(provider_payment_id=''):
            try:
                payments.sync_payment(p)
                done += 1
            except payments.PaymentError:
                failed += 1
        self.message_user(request, f'განახლდა {done} გადახდა' + (f', ბანკთან კავშირი ვერ მოხერხდა: {failed}' if failed else ''),
                          messages.WARNING if failed else messages.SUCCESS)

    @action(description='თანხის დაბრუნება ბანკით (მხოლოდ გაუქმებული შეკვეთები)', icon='currency_exchange')
    def refund_payments(self, request, queryset):
        # safety gate: cancel the order first, then refund it
        paid = OnlinePayment.objects.filter(order__in=queryset.filter(status=Order.Status.CANCELLED), status=OnlinePayment.Status.PAID)
        done, errors = 0, []
        for p in paid:
            try:
                payments.refund_payment(p)
                done += 1
            except payments.PaymentError as exc:
                errors.append(f'{p.order.number}: {exc}')
        skipped = queryset.exclude(status=Order.Status.CANCELLED).count()
        msg = f'დაბრუნდა {done} გადახდა.'
        if skipped:
            msg += f' {skipped} შეკვეთა გამოტოვებულია — ჯერ გააუქმეთ შეკვეთა.'
        if errors:
            msg += ' შეცდომა: ' + '; '.join(errors)
        self.message_user(request, msg, messages.WARNING if (skipped or errors) else messages.SUCCESS)

    @action(description='CSV ექსპორტი (Excel)', icon='download')
    def export_csv(self, request, queryset):
        response = HttpResponse(content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = f'attachment; filename="triada-orders-{timezone.localdate():%Y-%m-%d}.csv"'
        response.write('\ufeff')  # BOM so Excel shows Georgian correctly
        writer = csv.writer(response)
        writer.writerow(['ნომერი', 'თარიღი', 'სტატუსი', 'კლიენტი', 'ტელეფონი', 'ქალაქი', 'მისამართი', 'ნივთები',
                         'ჯამი', 'პრომო კოდი', 'ფასდაკლება', 'მიწოდება', 'სულ', 'მიწოდების ტიპი', 'გადახდა', 'გადახდის სტატუსი', 'კომენტარი'])
        for o in queryset.prefetch_related('items'):
            items = '; '.join(
                f'{i.name_ka} ({i.color_name}{f", {i.size} სმ" if i.size else ""}{f", „{i.engraving}“" if i.engraving else ""}) ×{i.qty}'
                for i in o.items.all())
            writer.writerow([o.number, timezone.localtime(o.created_at).strftime('%Y-%m-%d %H:%M'), o.get_status_display(),
                             o.customer_name, o.phone, o.city, o.address, items, o.subtotal, o.coupon_code, o.discount,
                             o.shipping_cost, o.total, o.get_shipping_method_display(), o.get_payment_method_display(),
                             o.get_payment_status_display(), o.note])
        return response

    @display(description='შეკვეთა', header=True, ordering='created_at')
    def order(self, obj):
        return obj.number, obj.customer_name

    @display(description='სტატუსი', ordering='status', label=STATUS_LABEL)
    def status_label(self, obj):
        return obj.status, obj.get_status_display()

    @display(description='ტელეფონი')
    def phone_link(self, obj):
        return format_html('<a href="tel:{}">{}</a>', obj.phone, obj.phone)

    @display(description='სულ', ordering='total')
    def total_display(self, obj):
        return gel(obj.total)

    def has_add_permission(self, request):
        return False  # orders come from the storefront


# ------------------------------------------------------------------ promo codes

class CustomerOrderInline(TabularInline):
    model = Order
    fields = ['number', 'status', 'total', 'payment_method', 'created_at']
    readonly_fields = fields
    extra = 0
    can_delete = False
    show_change_link = True
    verbose_name_plural = 'შეკვეთები'

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Customer)
class CustomerAdmin(ModelAdmin):
    """Shoppers. They sign in with their phone number + an SMS code; there are no passwords to manage."""
    list_display = ['phone', 'full_name', 'orders_count', 'spent', 'devices', 'created_at', 'last_login', 'is_active']
    search_fields = ['phone', 'first_name', 'last_name', 'email']
    list_filter = ['is_active', 'created_at']
    list_filter_submit = True
    readonly_fields = ['phone', 'created_at', 'last_login']
    fieldsets = [
        ('კლიენტი', {'fields': ['phone', 'first_name', 'last_name', 'email', 'is_active']}),
        ('მიწოდების მისამართი', {'fields': ['city', 'address']}),
        ('აქტივობა', {'fields': ['created_at', 'last_login']}),
    ]
    inlines = [CustomerOrderInline]
    actions = ['sign_out_everywhere']

    def get_queryset(self, request):
        from django.db.models import Count, Q, Sum
        return super().get_queryset(request).annotate(
            n_orders=Count('orders', distinct=True),
            n_tokens=Count('tokens', distinct=True),
            total_spent=Sum('orders__total', filter=~Q(orders__status=Order.Status.CANCELLED)))

    def has_add_permission(self, request):
        return False  # accounts are created by signing in with a phone number

    @display(description='სახელი')
    def full_name(self, obj):
        return obj.full_name or '—'

    @display(description='შეკვეთები', ordering='n_orders')
    def orders_count(self, obj):
        return obj.n_orders

    @display(description='დახარჯა', ordering='total_spent')
    def spent(self, obj):
        return gel(obj.total_spent) if obj.total_spent else '—'

    @display(description='მოწყობილობები', ordering='n_tokens')
    def devices(self, obj):
        return obj.n_tokens

    @action(description='გამოსვლა ყველა მოწყობილობიდან', icon='logout')
    def sign_out_everywhere(self, request, queryset):
        deleted, _ = CustomerToken.objects.filter(customer__in=queryset).delete()
        self.message_user(request, f'გამოსულია {deleted} მოწყობილობიდან', messages.SUCCESS)


class VideoWaitingFilter(admin.SimpleListFilter):
    title = 'ვიდეო'
    parameter_name = 'video'

    def lookups(self, request, model_admin):
        return [('waiting', '⏳ ელოდება დამტკიცებას'), ('approved', '✅ საიტზეა'), ('any', 'ვიდეოთი')]

    def queryset(self, request, queryset):
        with_video = queryset.exclude(video='')
        return {'waiting': with_video.filter(video_approved=False), 'approved': with_video.filter(video_approved=True),
                'any': with_video}.get(self.value(), queryset)


@admin.register(Review)
class ReviewAdmin(ModelAdmin):
    """Reviews from verified buyers. They appear on the site straight away; hide any that shouldn't, or reply.
    A customer's video appears only after you watch it and tick "ვიდეო დამტკიცებულია" (or use the approve action)."""
    list_display = ['product', 'stars', 'excerpt', 'author_display', 'video_state', 'replied', 'is_published', 'created_at']
    list_filter = ['is_published', VideoWaitingFilter, 'rating', 'product', 'created_at']
    list_filter_submit = True
    list_editable = ['is_published']
    search_fields = ['text', 'customer__phone', 'customer__first_name', 'product__name_ka', 'product__code']
    readonly_fields = ['product', 'customer', 'order', 'rating', 'text', 'lang', 'created_at', 'updated_at', 'video_player']
    fieldsets = [
        ('შეფასება', {'fields': ['product', 'rating', 'text', 'is_published']}),
        ('ვიდეო', {'fields': ['video_player', 'video_approved']}),
        ('პასუხი', {'fields': ['reply']}),
        ('ვინ და როდის', {'fields': ['customer', 'order', 'lang', 'created_at', 'updated_at']}),
    ]
    actions = ['approve_videos', 'hide', 'publish']

    @display(description='ვიდეო')
    def video_state(self, obj):
        if not obj.video:
            return '—'
        return '✅ საიტზე' if obj.video_approved else '⏳ ელოდება'

    @display(description='ვიდეო')
    def video_player(self, obj):
        if not obj.video:
            return 'ვიდეო არ არის'
        return format_html('<video src="{}" controls preload="metadata" style="max-width:420px;max-height:420px;border-radius:12px"></video>',
                           obj.video.url)

    @action(description='ვიდეოს დამტკიცება (საიტზე გამოჩნდება)', icon='check_circle')
    def approve_videos(self, request, queryset):
        n = queryset.exclude(video='').update(video_approved=True)
        self.message_user(request, f'დამტკიცდა ვიდეო: {n}', messages.SUCCESS)

    def has_add_permission(self, request):
        return False  # only customers write reviews

    @display(description='შეფასება', ordering='rating')
    def stars(self, obj):
        return '★' * obj.rating + '☆' * (5 - obj.rating)

    @display(description='ტექსტი')
    def excerpt(self, obj):
        return (obj.text[:80] + '…') if len(obj.text) > 80 else (obj.text or '—')

    @display(description='ავტორი')
    def author_display(self, obj):
        return f'{obj.author or "—"} ({obj.customer.phone})'

    @display(description='პასუხი', boolean=True)
    def replied(self, obj):
        return bool(obj.reply)

    @action(description='დამალვა საიტიდან', icon='visibility_off')
    def hide(self, request, queryset):
        self.message_user(request, f'დაიმალა: {queryset.update(is_published=False)}', messages.SUCCESS)

    @action(description='გამოქვეყნება', icon='visibility')
    def publish(self, request, queryset):
        self.message_user(request, f'გამოქვეყნდა: {queryset.update(is_published=True)}', messages.SUCCESS)


@admin.register(Coupon)
class CouponAdmin(ModelAdmin):
    list_display = ['code_display', 'state', 'uses', 'min_subtotal', 'ends_at', 'is_active']
    list_display_links = ['code_display']
    list_editable = ['is_active']
    list_filter = ['is_active', 'kind']
    search_fields = ['code', 'note']
    readonly_fields = ['used_count', 'created_at']
    compressed_fields = True
    fieldsets = [
        ('კოდი', {'fields': ['code', 'kind', 'value', 'note', 'is_active']}),
        ('პირობები', {'fields': ['min_subtotal', 'starts_at', 'ends_at', 'max_uses', 'used_count', 'created_at']}),
    ]

    @display(description='კოდი', header=True, ordering='code')
    def code_display(self, obj):
        return obj.code, f'{obj.label}{f" · {obj.note}" if obj.note else ""}'

    @display(description='მდგომარეობა', label={'ok': 'success', 'inactive': 'default', 'not_started': 'info',
                                               'expired': 'danger', 'used_up': 'warning'})
    def state(self, obj):
        problem = obj.problem(obj.min_subtotal)
        text = {None: 'მოქმედებს', 'inactive': 'გამორთული', 'not_started': 'ჯერ არ დაწყებულა',
                'expired': 'ვადაგასული', 'used_up': 'ამოწურული'}
        return (problem or 'ok'), text.get(problem, problem)

    @display(description='გამოყენება')
    def uses(self, obj):
        return f'{obj.used_count} / {obj.max_uses}' if obj.max_uses else f'{obj.used_count} / ∞'


# ------------------------------------------------------------------ corporate

@admin.register(Inquiry)
class InquiryAdmin(ModelAdmin):
    list_display = ['company_display', 'status_label', 'phone_link', 'interest', 'quantity', 'created_at']
    list_display_links = ['company_display']
    actions = ['mark_contacted', 'mark_closed']
    list_filter = ['status', 'created_at']
    list_filter_submit = True
    search_fields = ['company', 'contact_person', 'phone', 'email', 'message']
    readonly_fields = ['created_at']
    compressed_fields = True

    @display(description='კომპანია', header=True, ordering='company')
    def company_display(self, obj):
        return obj.company, obj.contact_person

    @display(description='სტატუსი', ordering='status', label=INQUIRY_LABEL)
    def status_label(self, obj):
        return obj.status, obj.get_status_display()

    @display(description='ტელეფონი')
    def phone_link(self, obj):
        return format_html('<a href="tel:{}">{}</a>', obj.phone, obj.phone)

    @action(description='სტატუსი → დაკავშირებული', icon='call')
    def mark_contacted(self, request, queryset):
        self.message_user(request, f'განახლდა {queryset.update(status=Inquiry.Status.CONTACTED)} მოთხოვნა', messages.SUCCESS)

    @action(description='სტატუსი → დახურული', icon='task_alt')
    def mark_closed(self, request, queryset):
        self.message_user(request, f'განახლდა {queryset.update(status=Inquiry.Status.CLOSED)} მოთხოვნა', messages.SUCCESS)


# ------------------------------------------------------------------ staff accounts (Unfold styling)

admin.site.unregister(User)
admin.site.unregister(Group)


@admin.register(User)
class UserAdmin(BaseUserAdmin, ModelAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    change_password_form = AdminPasswordChangeForm


@admin.register(Group)
class GroupAdmin(BaseGroupAdmin, ModelAdmin):
    pass


@admin.register(SmsMessage)
class SmsMessageAdmin(ModelAdmin):
    """Every order SMS: what was sent, when, and whether it reached the phone. Failures say why (e.g. no balance)."""
    list_display = ['created_at', 'state', 'phone', 'event', 'order', 'error']
    list_filter = ['status', 'event', 'created_at']
    list_filter_submit = True
    search_fields = ['phone', 'order__number', 'text']
    readonly_fields = ['order', 'phone', 'event', 'text', 'reference', 'status', 'error', 'created_at', 'updated_at']
    list_per_page = 50

    @display(description='სტატუსი', ordering='status')
    def state(self, obj):
        return f'{SMS_STATE.get(obj.status, "")} {obj.get_status_display()}'

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False


# ---------------------------------------------------------------- "your own design" requests

DESIGN_LABEL = {'new': 'warning', 'quoted': 'info', 'accepted': 'success', 'declined': 'default', 'rejected': 'danger'}
DESIGN_WHATSAPP = {
    'ka': 'გამარჯობა, {name}! ტრიადა გწერთ: თქვენი დიზაინის ({number}) ფასია {price} ₾/ც. ნახეთ და დაადასტურეთ აქ: {link}',
    'en': 'Hello {name}! This is Triada: your design ({number}) is {price} GEL each. See and confirm it here: {link}',
    'ru': 'Здравствуйте, {name}! Это Триада: ваш дизайн ({number}) стоит {price} ₾/шт. Посмотреть и подтвердить: {link}',
}


class DesignImageInline(TabularInline):
    model = DesignImage
    extra = 0
    can_delete = False
    tab = True
    verbose_name_plural = 'კლიენტის სურათები'
    fields = ['preview', 'original_name']
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False

    @display(description='სურათი (დააჭირეთ — სრული ზომით)')
    def preview(self, obj):
        return format_html('<a href="{}" target="_blank" rel="noopener"><img src="{}" alt="" style="max-height:260px;max-width:360px;border-radius:12px"></a>',
                           obj.image.url, (obj.thumb or obj.image).url)


@admin.register(DesignRequest)
class DesignRequestAdmin(ModelAdmin):
    """Customers' own designs (logo, sketch, photo). Look at the pictures, write the price per item and save:
    the customer gets their private link — by SMS when SMS is on, or press "WhatsApp" to send it yourself.
    When they confirm, it becomes a normal order (Orders)."""
    list_display = ['number', 'status_label', 'item', 'qty', 'full_name', 'phone', 'quote_price', 'pictures', 'created_at']
    list_filter = ['status', 'created_at']
    list_filter_submit = True
    search_fields = ['number', 'phone', 'first_name', 'last_name', 'email', 'description']
    readonly_fields = ['number', 'status', 'product', 'color', 'qty', 'description', 'full_name', 'phone', 'email', 'city', 'address', 'map_link',
                       'lang', 'customer', 'order_link', 'send_whatsapp', 'customer_link', 'quoted_at', 'answered_at', 'created_at']
    fieldsets = [
        ('მოთხოვნა', {'fields': ['number', 'status', 'product', 'color', 'qty', 'description']}),
        ('ფასი კლიენტს', {'fields': ['quote_price', 'make_days', 'quote_note', 'send_whatsapp', 'customer_link']}),
        ('კლიენტი', {'fields': ['full_name', 'phone', 'email', 'city', 'address', 'map_link', 'lang', 'customer']}),
        ('შედეგი', {'fields': ['order_link', 'quoted_at', 'answered_at', 'admin_note', 'created_at']}),
    ]
    inlines = [DesignImageInline]
    actions = ['mark_rejected']

    def has_add_permission(self, request):
        return False  # requests come from the website

    def get_readonly_fields(self, request, obj=None):
        fields = list(super().get_readonly_fields(request, obj))
        if obj and obj.status in (DesignRequest.Status.ACCEPTED, DesignRequest.Status.DECLINED, DesignRequest.Status.REJECTED):
            fields += ['quote_price', 'make_days', 'quote_note']  # answered: the price can't change any more
        return fields

    @display(description='სტატუსი', ordering='status', label=DESIGN_LABEL)
    def status_label(self, obj):
        return obj.status, obj.get_status_display()

    @display(description='სახელი, გვარი')
    def full_name(self, obj):
        return obj.customer_name

    @display(description='რუკაზე')
    def map_link(self, obj):
        if obj.location_lat is None:
            return '—'
        url = f'https://www.google.com/maps/search/?api=1&query={obj.location_lat},{obj.location_lng}'
        return format_html('<a href="{}" target="_blank" rel="noopener">Google Maps-ში გახსნა</a>', url)

    @display(description='ნივთი')
    def item(self, obj):
        return obj.product.name_ka if obj.product else 'სხვა ნივთი'

    @display(description='სურათები')
    def pictures(self, obj):
        return obj.images.count() or '—'

    @display(description='კლიენტის ბმული')
    def customer_link(self, obj):
        return format_html('<a href="{0}" target="_blank" rel="noopener">{0}</a>', obj.link)

    @display(description='გაუგზავნეთ კლიენტს')
    def send_whatsapp(self, obj):
        if obj.quote_price is None:
            return 'ჯერ ჩაწერეთ ფასი და შეინახეთ — შემდეგ აქ გამოჩნდება WhatsApp-ის ღილაკი'
        from urllib.parse import quote
        price = f'{obj.quote_price:.2f}'.rstrip('0').rstrip('.')
        text = DESIGN_WHATSAPP.get(obj.lang, DESIGN_WHATSAPP['ka']).format(name=obj.first_name, number=obj.number, price=price, link=obj.link)
        phone = re.sub(r'\D', '', obj.phone)
        return format_html('<a class="button" href="https://wa.me/{}?text={}" target="_blank" rel="noopener" '
                           'style="display:inline-block;padding:8px 16px;border-radius:8px;background:#25d366;color:#fff;font-weight:600">'
                           'WhatsApp — ფასის და ბმულის გაგზავნა</a>', phone, quote(text))

    @display(description='შეკვეთა')
    def order_link(self, obj):
        if not obj.order_id:
            return '—'
        from django.urls import reverse
        return format_html('<a href="{}">{}</a>', reverse('admin:shop_order_change', args=[obj.order_id]), obj.order.number)

    def save_model(self, request, obj, form, change):
        was_new = change and DesignRequest.objects.filter(pk=obj.pk, status=DesignRequest.Status.NEW).exists()
        super().save_model(request, obj, form, change)
        if was_new and obj.status == DesignRequest.Status.QUOTED:
            from . import sms
            how = 'კლიენტს SMS-ით გაეგზავნა ბმული' if sms.enabled() else 'გაუგზავნეთ კლიენტს ბმული WhatsApp-ის ღილაკით (ქვემოთ)'
            self.message_user(request, f'ფასი შენახულია. {how}.', messages.SUCCESS)

    @action(description='ვერ დავამზადებთ (უარი)', icon='block')
    def mark_rejected(self, request, queryset):
        n = queryset.filter(status__in=[DesignRequest.Status.NEW, DesignRequest.Status.QUOTED]).update(
            status=DesignRequest.Status.REJECTED, answered_at=timezone.now())
        self.message_user(request, f'უარი: {n} მოთხოვნა. კლიენტს თავის გვერდზე უჩანს — სასურველია დაურეკოთ ან მისწეროთ მიზეზი.')
