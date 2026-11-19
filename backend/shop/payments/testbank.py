"""A pretend bank for development and demos — enabled by PAYMENT_TEST_MODE (on with DJANGO_DEBUG)."""
from django.conf import settings

from .base import Provider, dec


class TestBank(Provider):
    name = 'test'

    def configured(self) -> bool:
        # PAYMENT_TEST_BANK=0 hides it while keeping test mode (e.g. to try PayPal's sandbox on its own)
        return bool(settings.PAYMENTS['TEST_MODE']) and settings.PAYMENTS.get('TEST_BANK', True)

    def create(self, order, payment, urls):
        return f'test-{payment.uuid.hex[:16]}', f"{urls['site']}/api/payments/test/{payment.uuid}/", {'test_status': 'pending'}

    def fetch(self, payment):
        status = payment.raw.get('test_status', 'pending')
        paid = payment.amount if status in ('paid', 'refunded') else dec(0)
        refunded = payment.amount if status == 'refunded' else dec(0)
        return status, paid, refunded, payment.raw

    def refund(self, payment, amount=None):
        payment.raw = {**payment.raw, 'test_status': 'refunded'}
        payment.save(update_fields=['raw'])
        return payment.raw

    def callback_payment_id(self, data):
        return (data or {}).get('id')
