"""TBC Bank — TBC Checkout / TPay (https://developers.tbcbank.ge/docs/checkout-api-overview)."""
from django.conf import settings

from . import http
from .base import Provider, cached_token, dec

STATUS = {
    'Created': 'pending', 'Processing': 'pending', 'WaitingConfirm': 'pending', 'PaymentCompletionProcessing': 'pending',
    'Succeeded': 'paid',
    'Failed': 'failed', 'Expired': 'failed',
    'CancelPaymentProcessing': None,
    'Returned': 'refunded', 'PartialReturned': 'partially_refunded',
}


class TBC(Provider):
    name = 'tbc'

    @property
    def cfg(self):
        return settings.PAYMENTS['TBC']

    def configured(self) -> bool:
        return bool(self.cfg['API_KEY'] and self.cfg['CLIENT_ID'] and self.cfg['CLIENT_SECRET'])

    def _token(self) -> str:
        def fetch():
            data = http.request('POST', f"{self.cfg['API_URL']}/access-token",
                                data={'client_id': self.cfg['CLIENT_ID'], 'client_secret': self.cfg['CLIENT_SECRET']},
                                headers={'apikey': self.cfg['API_KEY'], 'Content-Type': 'application/x-www-form-urlencoded'})
            return data['access_token'], data.get('expires_in', 3600)
        return cached_token('tbc', fetch)

    def _headers(self):
        return {'apikey': self.cfg['API_KEY'], 'Authorization': f'Bearer {self._token()}', 'Content-Type': 'application/json'}

    def create(self, order, payment, urls):
        body = {
            'amount': {'currency': 'GEL', 'total': float(order.total)},
            'returnurl': urls['return'],
            'callbackUrl': urls['callback'],
            'merchantPaymentId': order.number,
            'extra': order.number[:25],
            'description': f'Triada {order.number}'[:30],
            'language': 'EN' if order.lang == 'en' else 'KA',
            'expirationMinutes': 30,
        }
        data = http.request('POST', f"{self.cfg['API_URL']}/payments", json=body, headers=self._headers())
        approval = next((link['uri'] for link in data.get('links', []) if link.get('rel') == 'approval_url'), None)
        if not approval:
            raise http.PaymentError('TBC response has no approval_url')
        return data['payId'], approval, data

    def fetch(self, payment):
        data = http.request('GET', f"{self.cfg['API_URL']}/payments/{payment.provider_payment_id}", headers=self._headers())
        status = STATUS.get(data.get('status'))
        paid = dec(data.get('confirmedAmount') or data.get('amount')) if status in ('paid', 'refunded', 'partially_refunded') else dec(0)
        return status, paid, dec(data.get('returnAmount')), data

    def refund(self, payment, amount=None):
        body = {'amount': float(amount)} if amount else {}
        return http.request('POST', f"{self.cfg['API_URL']}/payments/{payment.provider_payment_id}/cancel", json=body, headers=self._headers())

    def callback_payment_id(self, data):
        data = data or {}
        return data.get('PaymentId') or data.get('paymentId') or data.get('payId')
