"""Admin dashboard (Unfold DASHBOARD_CALLBACK) and sidebar badges."""
import json
from datetime import timedelta
from decimal import Decimal

from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import TruncDate
from django.urls import reverse
from django.utils import timezone
from django.utils.html import format_html

from .models import Customer, Inquiry, Order, OrderItem, Review

MONTHS_KA = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ']
WEEKDAYS_KA = ['ორშაბათი', 'სამშაბათი', 'ოთხშაბათი', 'ხუთშაბათი', 'პარასკევი', 'შაბათი', 'კვირა']
STATUS_LABEL = {
    'new': 'info', 'confirmed': 'primary', 'in_production': 'warning',
    'shipped': 'default', 'delivered': 'success', 'cancelled': 'danger',
}


def new_orders_badge(request):
    n = Order.objects.filter(status=Order.Status.NEW).count()
    return n or None


def reviews_badge(request):
    """Needs attention: low ratings (3★ or less) nobody has replied to yet, and videos waiting for approval."""
    n = (Review.objects.filter(rating__lte=3, reply='', is_published=True).count()
         + Review.objects.exclude(video='').filter(video_approved=False).count())
    return n or None


def failed_sms_badge(request):
    """SMS that didn't go out or didn't arrive in the last 7 days."""
    from .models import SmsMessage
    since = timezone.now() - timedelta(days=7)
    n = SmsMessage.objects.filter(created_at__gte=since, status__in=['failed', 'undelivered']).count()
    return n or None


def new_inquiries_badge(request):
    n = Inquiry.objects.filter(status=Inquiry.Status.NEW).count()
    return n or None


def _money(value) -> str:
    value = Decimal(value or 0).quantize(Decimal('1'))
    return f'{value:,} ₾'.replace(',', ' ')


def _change(current, previous):
    """'+12%' style comparison with the previous period (None when there is nothing to compare)."""
    if not previous:
        return None
    pct = round((Decimal(current) - Decimal(previous)) / Decimal(previous) * 100)
    return f'{"+" if pct >= 0 else ""}{pct}% წინა 30 დღესთან', 'up' if pct >= 0 else 'down'


def _status_label(order):
    from django.template.loader import render_to_string
    return render_to_string('unfold/helpers/label.html', {'text': order.get_status_display(), 'variant': STATUS_LABEL[order.status]})


def _reviews_kpi():
    agg = Review.objects.filter(is_published=True).aggregate(avg=Avg('rating'), n=Count('id'),
                                                             waiting=Count('id', filter=Q(rating__lte=3, reply='')))
    url = reverse('admin:shop_review_changelist')
    if not agg['n']:
        return {'icon': 'star', 'label': 'შეფასებები', 'value': '—', 'note': 'ჯერ არ არის', 'href': url}
    return {'icon': 'star', 'label': 'შეფასებები', 'value': f"{agg['avg']:.1f} ★",
            'note': f"{agg['waiting']} დაბალი, უპასუხო" if agg['waiting'] else f"{agg['n']} შეფასება",
            'tone': 'hot' if agg['waiting'] else '', 'href': url + ('?rating__lte=3' if agg['waiting'] else '')}


def _sms_kpi(now):
    """SMS: balance on smsoffice.ge (red when low) and failed SMS in the last 7 days. Hidden until SMS is set up."""
    from django.conf import settings
    from . import sms
    from .models import SmsMessage
    if not sms.enabled():
        return None
    url = reverse('admin:shop_smsmessage_changelist')
    failed = SmsMessage.objects.filter(created_at__gte=now - timedelta(days=7), status__in=['failed', 'undelivered']).count()
    left = sms.balance()
    low = left is not None and left < settings.SMS['LOW_BALANCE']
    return {'icon': 'sms', 'label': 'SMS ბალანსი', 'value': '—' if left is None else left,
            'note': f'{failed} ვერ გაიგზავნა (7 დღე)' if failed else ('შეავსეთ ბალანსი' if low else 'ყველა SMS გაიგზავნა'),
            'tone': 'hot' if failed or low else '', 'href': url + ('?status__exact=failed' if failed else '')}


def _customers_kpi(now):
    total = Customer.objects.count()
    new = Customer.objects.filter(created_at__gte=now - timedelta(days=30)).count()
    return {'icon': 'group', 'label': 'კლიენტები', 'value': total, 'note': f'+{new} ბოლო 30 დღეში',
            'href': reverse('admin:shop_customer_changelist')}


def dashboard_callback(request, context):
    now = timezone.localtime()
    today = now.date()
    orders = Order.objects.all()
    paid = orders.exclude(status=Order.Status.CANCELLED)
    last30 = paid.filter(created_at__gte=now - timedelta(days=30))
    prev30 = paid.filter(created_at__gte=now - timedelta(days=60), created_at__lt=now - timedelta(days=30))

    rev30 = last30.aggregate(s=Sum('total'))['s'] or 0
    rev_prev = prev30.aggregate(s=Sum('total'))['s'] or 0
    n30 = last30.count()
    aov = (Decimal(rev30) / n30) if n30 else 0
    today_qs = paid.filter(created_at__date=today)
    new_orders = orders.filter(status=Order.Status.NEW).count()
    new_inquiries = Inquiry.objects.filter(status=Inquiry.Status.NEW).count()
    orders_url = reverse('admin:shop_order_changelist')

    change = _change(rev30, rev_prev)
    kpis = [
        {'icon': 'notifications_active', 'label': 'ახალი შეკვეთა', 'value': new_orders,
         'note': 'დასადასტურებელი' if new_orders else 'ყველაფერი დამუშავებულია', 'tone': 'hot' if new_orders else '',
         'href': f'{orders_url}?status__exact=new'},
        {'icon': 'today', 'label': 'დღეს', 'value': today_qs.count(),
         'note': _money(today_qs.aggregate(s=Sum('total'))['s']), 'href': orders_url},
        {'icon': 'payments', 'label': 'შემოსავალი · 30 დღე', 'value': _money(rev30),
         'note': change[0] if change else f'{n30} შეკვეთა', 'tone': change[1] if change else '', 'href': orders_url},
        {'icon': 'shopping_cart', 'label': 'საშუალო შეკვეთა', 'value': _money(aov), 'note': 'ბოლო 30 დღე', 'href': orders_url},
        _reviews_kpi(),
        _customers_kpi(now),
        _sms_kpi(now),
        {'icon': 'apartment', 'label': 'კორპორატიული მოთხოვნა', 'value': new_inquiries,
         'note': 'ახალი' if new_inquiries else 'ახალი არ არის', 'tone': 'hot' if new_inquiries else '',
         'href': reverse('admin:shop_inquiry_changelist') + '?status__exact=new'},
    ]

    # revenue per day, last 14 days (Tbilisi time)
    start = today - timedelta(days=13)
    per_day = {
        row['day']: row for row in
        paid.filter(created_at__date__gte=start).annotate(day=TruncDate('created_at'))
        .values('day').annotate(revenue=Sum('total'), n=Count('id'))
    }
    days = [start + timedelta(days=i) for i in range(14)]
    chart = {
        'labels': [f'{d.day} {MONTHS_KA[d.month - 1]}' for d in days],
        'datasets': [
            {'label': 'შემოსავალი (₾)', 'data': [float(per_day.get(d, {}).get('revenue') or 0) for d in days],
             'backgroundColor': 'var(--color-primary-600)', 'borderRadius': 6, 'maxBarThickness': 34},
        ],
    }

    counts = dict(orders.values_list('status').annotate(n=Count('id')))
    total = sum(counts.values()) or 1
    statuses = [
        {'label': label, 'count': counts.get(key, 0), 'percent': round(counts.get(key, 0) / total * 100)}
        for key, label in Order.Status.choices
    ]

    recent = orders.order_by('-created_at')[:7]
    recent_table = {
        'headers': ['შეკვეთა', 'კლიენტი', 'თანხა', 'სტატუსი'],
        'rows': [[
            format_html('<a class="td-link" href="{}">{}</a>', reverse('admin:shop_order_change', args=[o.pk]), o.number),
            o.customer_name, _money(o.total), _status_label(o),
        ] for o in recent],
    }

    top = (OrderItem.objects.filter(order__in=last30).values('name_ka')
           .annotate(qty=Sum('qty'), revenue=Sum('line_total')).order_by('-qty')[:5])
    top_max = max([t['qty'] for t in top], default=1)
    top_products = [{'name': t['name_ka'], 'qty': t['qty'], 'revenue': _money(t['revenue']),
                     'percent': round(t['qty'] / top_max * 100)} for t in top]

    context.update({
        'dash': {
            'today_label': f'{WEEKDAYS_KA[today.weekday()]}, {today.day} {MONTHS_KA[today.month - 1]}',
            'new_orders': new_orders,
            'kpis': [k for k in kpis if k],
            'chart': json.dumps(chart, ensure_ascii=False),
            'has_revenue': any(chart['datasets'][0]['data']),
            'statuses': statuses,
            'recent': recent_table,
            'top_products': top_products,
        }
    })
    return context
