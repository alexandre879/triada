from django.contrib import admin, messages
from django.contrib.auth.admin import GroupAdmin as BaseGroupAdmin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from django.contrib.auth.models import Group, User
from django.utils.html import format_html
from unfold.admin import ModelAdmin, TabularInline
from unfold.decorators import action, display
from unfold.forms import AdminPasswordChangeForm, UserChangeForm, UserCreationForm

from .dashboard import STATUS_LABEL
from .models import Inquiry, Order, OrderEvent, OrderItem, Product

INQUIRY_LABEL = {'new': 'info', 'contacted': 'warning', 'closed': 'success'}


def gel(value):
    """98.00 → '98 ₾', 12.50 → '12.50 ₾' (keeps admin columns on one line)."""
    return f'{value:.0f} ₾' if value == int(value) else f'{value:.2f} ₾'
BADGE_TEXT = {'promo': 'აქცია', 'new': 'ახალი', 'bestseller': 'ბესტსელერი', 'gift': 'საჩუქრად'}


# ------------------------------------------------------------------ products

@admin.register(Product)
class ProductAdmin(ModelAdmin):
    list_display = ['product', 'category', 'price', 'is_active', 'popularity', 'badge_labels', 'updated_at']
    list_display_links = ['product']
    list_editable = ['price', 'is_active', 'popularity']
    list_filter = ['category', 'is_active', 'has_sizes', 'personalizable']
    list_filter_submit = True
    search_fields = ['name_ka', 'name_en', 'slug']
    prepopulated_fields = {'slug': ['name_en']}
    readonly_fields = ['updated_at']
    warn_unsaved_form = True
    compressed_fields = True
    fieldsets = [
        ('ძირითადი', {'classes': ['tab'], 'fields': ['name_ka', 'name_en', 'slug', 'category', 'price', 'is_active']}),
        ('ვარიანტები', {'classes': ['tab'], 'fields': ['colors', 'has_sizes', 'personalizable', 'personalization_included']}),
        ('აღწერა', {'classes': ['tab'], 'fields': ['short_ka', 'short_en', 'details_ka', 'details_en', 'care_ka', 'care_en']}),
        ('საიტზე ჩვენება', {'classes': ['tab'], 'fields': ['art', 'workshop_photo', 'badges', 'popularity', 'sort_order', 'created_at', 'updated_at']}),
    ]

    @display(description='პროდუქტი', header=True, ordering='name_ka')
    def product(self, obj):
        return obj.name_ka, f'{obj.name_en} · {len(obj.colors or [])} ფერი'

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
    fields = ['name_ka', 'color_name', 'size', 'engraving', 'font', 'qty', 'unit_price', 'line_total']
    readonly_fields = fields

    @display(description='ფერი')
    def color_name(self, obj):
        return obj.color_name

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
    list_display = ['order', 'status_label', 'total_display', 'phone_link', 'shipping_method', 'payment_method', 'created_at']
    list_display_links = ['order']
    list_filter = ['status', 'shipping_method', 'payment_method', 'created_at']
    list_filter_submit = True
    search_fields = ['number', 'phone', 'first_name', 'last_name', 'email']
    list_per_page = 50
    inlines = [OrderItemInline, OrderEventInline]
    actions = [_status_action(s, i) for s, i in [
        ('confirmed', 'task_alt'), ('in_production', 'construction'), ('shipped', 'local_shipping'),
        ('delivered', 'inventory'), ('cancelled', 'cancel'),
    ]]
    readonly_fields = ['number', 'created_at', 'updated_at', 'subtotal', 'shipping_cost', 'total', 'lang']
    warn_unsaved_form = True
    compressed_fields = True
    fieldsets = [
        ('შეკვეთა', {'fields': ['number', 'status', 'created_at', 'admin_note']}),
        ('კლიენტი', {'fields': ['first_name', 'last_name', 'phone', 'email', 'note']}),
        ('მიწოდება და გადახდა', {'fields': ['shipping_method', 'city', 'address', 'payment_method']}),
        ('თანხა', {'fields': ['subtotal', 'shipping_cost', 'total', 'lang', 'updated_at']}),
    ]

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
