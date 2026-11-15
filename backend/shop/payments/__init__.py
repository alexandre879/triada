"""
Online card payments. One adapter per bank; the order flow is the same for all:

  start_payment(order)  → create the payment at the bank, return the page to send the customer to
  sync_payment(payment) → ask the bank for the real status (callbacks are never trusted on their own)
  refund_payment(...)   → give the money back through the bank
"""
import logging

from django.conf import settings
from django.db import transaction

from .base import NAMES, PaymentError
from .bog import BOG
from .tbc import TBC
from .testbank import TestBank

log = logging.getLogger('shop')
ADAPTERS = {'bog': BOG, 'tbc': TBC, 'test': TestBank}
ORDER_PRIORITY = ['paid', 'partially_refunded', 'refunded', 'pending', 'failed']

__all__ = ['PaymentError', 'enabled_providers', 'get_provider', 'public_providers', 'start_payment', 'sync_payment', 'refund_payment']


def enabled_providers() -> list[str]:
    """Banks the shop accepts right now (configured with credentials), test bank last."""
    names = [n for n in settings.PAYMENTS['PROVIDERS'] if n in ('bog', 'tbc') and ADAPTERS[n]().configured()]
    if TestBank().configured():
        names.append('test')
    return names


def get_provider(name: str):
    if name not in enabled_providers():
        raise PaymentError(f'payment provider "{name}" is not enabled')
    return ADAPTERS[name]()


def public_providers() -> list[dict]:
    return [{'id': n, 'name': NAMES[n], 'test': n == 'test'} for n in enabled_providers()]


def _urls(order, provider: str) -> dict:
    site = settings.PAYMENTS['SITE_URL']
    return {
        'site': site,
        'return': f'{site}/order/{order.number}?payment=return',
        'callback': f'{site}/api/payments/{provider}/callback/',
    }


def start_payment(order):
    from ..models import OnlinePayment, Order
    provider = get_provider(order.payment_provider)
    payment = OnlinePayment.objects.create(order=order, provider=provider.name, amount=order.total)
    try:
        pid, redirect_url, raw = provider.create(order, payment, _urls(order, provider.name))
    except (PaymentError, KeyError, TypeError) as exc:
        payment.status = OnlinePayment.Status.FAILED
        payment.raw = {'error': str(exc)[:500]}
        payment.save(update_fields=['status', 'raw', 'updated_at'])
        log.warning('payment start failed for %s via %s: %s', order.number, provider.name, exc)
        raise PaymentError(str(exc)) from exc
    payment.provider_payment_id = pid
    payment.redirect_url = redirect_url
    payment.raw = raw
    payment.save(update_fields=['provider_payment_id', 'redirect_url', 'raw', 'updated_at'])
    if order.payment_status in (Order.PaymentStatus.UNPAID, Order.PaymentStatus.FAILED):
        order.payment_status = Order.PaymentStatus.PENDING
        order.save(update_fields=['payment_status', 'updated_at'])
    return payment


def refresh_order_status(order):
    statuses = set(order.online_payments.values_list('status', flat=True))
    for status in ORDER_PRIORITY:
        if status in statuses:
            if order.payment_status != status:
                order.payment_status = status
                order.save(update_fields=['payment_status', 'updated_at'])
            return


def sync_payment(payment):
    """Update one payment from the bank's own records."""
    from .. import notify
    provider = ADAPTERS[payment.provider]()
    status, paid, refunded, raw = provider.fetch(payment)
    with transaction.atomic():
        payment.refresh_from_db()
        was_paid = payment.status == 'paid'
        if status:
            payment.status = status
        payment.refunded_amount = refunded
        if payment.provider != 'test':
            payment.raw = raw
        payment.save(update_fields=['status', 'refunded_amount', 'raw', 'updated_at'])
        refresh_order_status(payment.order)
    if not was_paid and payment.status == 'paid':
        from .. import sms
        log.info('payment received for %s (%s ₾ via %s)', payment.order.number, paid, payment.provider)
        transaction.on_commit(lambda: notify.send_async(notify.paid_message(payment)))
        transaction.on_commit(lambda: sms.notify(payment.order, 'created'))
    return payment


def refund_payment(payment, amount=None):
    provider = ADAPTERS[payment.provider]()
    provider.refund(payment, amount)
    return sync_payment(payment)
