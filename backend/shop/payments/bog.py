"""Bank of Georgia — Payments API v1 (https://api.bog.ge/docs/en/payments/introduction)."""
import base64
import uuid

from django.conf import settings

from . import http
from .base import Provider, cached_token, dec

# order_status.key → our status (None = leave as is, e.g. a refund still being processed)
STATUS = {
    'created': 'pending', 'processing': 'pending', 'auth_requested': 'pending', 'blocked': 'pending',
    'completed': 'paid', 'partial_completed': 'paid',
    'rejected': 'failed',
    'refund_requested': None,
    'refunded': 'refunded', 'refunded_partially': 'partially_refunded',
}


class BOG(Provider):
    name = 'bog'

    @property
    def cfg(self):
        return settings.PAYMENTS['BOG']

    def configured(self) -> bool:
        return bool(self.cfg['CLIENT_ID'] and self.cfg['CLIENT_SECRET'])

    def _token(self) -> str:
        def fetch():
            basic = base64.b64encode(f"{self.cfg['CLIENT_ID']}:{self.cfg['CLIENT_SECRET']}".encode()).decode()
            data = http.request('POST', self.cfg['AUTH_URL'], data={'grant_type': 'client_credentials'},
                                headers={'Authorization': f'Basic {basic}', 'Content-Type': 'application/x-www-form-urlencoded'})
            return data['access_token'], data.get('expires_in', 300)
        return cached_token('bog', fetch)

    def _headers(self, **extra):
        return {'Authorization': f'Bearer {self._token()}', 'Content-Type': 'application/json', **extra}

    def create(self, order, payment, urls):
        body = {
            'callback_url': urls['callback'],
            'external_order_id': order.number,
            'ttl': 30,
            'redirect_urls': {'success': urls['return'], 'fail': urls['return']},
            'purchase_units': {
                'currency': 'GEL',
                'total_amount': float(order.total),
                'total_discount_amount': float(order.discount),
                'delivery': {'amount': float(order.shipping_cost)},
                'basket': [
                    {'product_id': i.product_slug, 'description': i.name_ka, 'quantity': i.qty, 'unit_price': float(i.unit_price)}
                    for i in order.items.all()
                ],
            },
        }
        data = http.request('POST', f"{self.cfg['API_URL']}/ecommerce/orders", json=body,
                            headers=self._headers(**{'Idempotency-Key': str(payment.uuid), 'Accept-Language': order.lang}))
        return data['id'], data['_links']['redirect']['href'], data

    def fetch(self, payment):
        data = http.request('GET', f"{self.cfg['API_URL']}/receipt/{payment.provider_payment_id}", headers=self._headers())
        key = (data.get('order_status') or {}).get('key')
        units = data.get('purchase_units') or {}
        return STATUS.get(key), dec(units.get('transfer_amount')), dec(units.get('refund_amount')), data

    def refund(self, payment, amount=None):
        body = {'amount': float(amount)} if amount else {}
        return http.request('POST', f"{self.cfg['API_URL']}/payment/refund/{payment.provider_payment_id}", json=body,
                            headers=self._headers(**{'Idempotency-Key': str(uuid.uuid4())}))

    def callback_payment_id(self, data):
        return ((data or {}).get('body') or {}).get('order_id')
