"""PayPal — Orders API v2 (https://developer.paypal.com/docs/api/orders/v2/).

Flow: create a PayPal order → the customer approves it on PayPal's page → back on the shop (or PayPal's webhook)
we read the order from PayPal and capture it → paid. Nothing the browser or a webhook says is trusted on its own.
PayPal has no lari, so the order total is converted at the National Bank of Georgia's rate (payments/rates.py);
the amounts reported back to the shop are in lari again.
"""
import base64
import hashlib
from decimal import ROUND_HALF_UP, Decimal

from django.conf import settings

from . import http, rates
from .base import Provider, cached_token, dec

API = {'live': 'https://api-m.paypal.com', 'sandbox': 'https://api-m.sandbox.paypal.com'}
CAPTURE_STATUS = {
    'COMPLETED': 'paid', 'PENDING': 'pending', 'DECLINED': 'failed', 'FAILED': 'failed',
    'REFUNDED': 'refunded', 'PARTIALLY_REFUNDED': 'partially_refunded',
}
WAITING = {'CREATED', 'SAVED', 'PAYER_ACTION_REQUIRED', 'APPROVED'}  # not paid yet, nothing has gone wrong either
OFF = {'CLIENT_ID': '', 'CLIENT_SECRET': '', 'MODE': 'live', 'CURRENCY': 'USD', 'RATE_MARKUP': Decimal('0')}


class PayPal(Provider):
    name = 'paypal'

    @property
    def cfg(self):
        # no PAYPAL section at all = PayPal off
        return {**OFF, **settings.PAYMENTS.get('PAYPAL', {})}

    @property
    def api(self) -> str:
        if self.cfg.get('API_URL') and self.sandbox:  # a local stand-in for PayPal (tests/demos); never with live money
            return self.cfg['API_URL']
        return API[self.cfg['MODE']]

    @property
    def sandbox(self) -> bool:
        return self.cfg['MODE'] != 'live'

    def configured(self) -> bool:
        keys = bool(self.cfg['CLIENT_ID'] and self.cfg['CLIENT_SECRET'])
        return keys and (not self.sandbox or settings.PAYMENTS['TEST_MODE'])  # test money never on the live shop

    # ------------------------------------------------------------ API helpers
    def _token(self) -> str:
        def fetch():
            basic = base64.b64encode(f"{self.cfg['CLIENT_ID']}:{self.cfg['CLIENT_SECRET']}".encode()).decode()
            data = http.request('POST', f'{self.api}/v1/oauth2/token', data={'grant_type': 'client_credentials'},
                                headers={'Authorization': f'Basic {basic}', 'Content-Type': 'application/x-www-form-urlencoded'})
            return data['access_token'], data.get('expires_in', 3600)
        # the cache name includes the keys, so new keys never reuse the old account's token
        keys = hashlib.sha256(f"{self.cfg['CLIENT_ID']}:{self.cfg['CLIENT_SECRET']}".encode()).hexdigest()[:16]
        return cached_token(f'paypal-{self.cfg["MODE"]}-{keys}', fetch)

    def webhook_urls(self) -> list[str]:
        """The webhook addresses registered on this PayPal app (for check_paypal)."""
        data = http.request('GET', f'{self.api}/v1/notifications/webhooks', headers=self._headers())
        return [w.get('url', '') for w in data.get('webhooks', [])]

    def _headers(self, request_id: str = '') -> dict:
        headers = {'Authorization': f'Bearer {self._token()}', 'Content-Type': 'application/json', 'Prefer': 'return=representation'}
        if request_id:  # PayPal answers a repeated request with the first result instead of doing it twice
            headers['PayPal-Request-Id'] = request_id
        return headers

    def quote(self, total_gel) -> tuple[str, Decimal, Decimal] | None:
        """(currency, amount to charge, rate) for an order total in lari — None while no exchange rate is known."""
        currency = self.cfg['CURRENCY']
        rate = rates.gel_rate(currency)
        if not rate:
            return None
        return currency, rates.from_gel(total_gel, rate, self.cfg['RATE_MARKUP']), rate

    # ------------------------------------------------------------ Provider interface
    def create(self, order, payment, urls):
        quote = self.quote(order.total)
        if not quote:
            raise http.PaymentError('no exchange rate for PayPal (National Bank of Georgia unreachable)')
        currency, value, rate = quote
        payment.currency, payment.charged_amount, payment.exchange_rate = currency, value, rate
        body = {
            'intent': 'CAPTURE',
            'purchase_units': [{
                'reference_id': order.number,
                'custom_id': order.number,
                'invoice_id': f'{order.number}-{payment.uuid.hex[:8]}',  # unique per attempt: a retry is a new invoice
                'description': f'Triada order {order.number}',
                'soft_descriptor': 'TRIADA',
                'amount': {'currency_code': currency, 'value': f'{value:.2f}'},
            }],
            'payment_source': {'paypal': {'experience_context': {
                'brand_name': 'Triada',
                'locale': 'ru-RU' if order.lang == 'ru' else 'en-US',  # PayPal has no Georgian
                'landing_page': 'NO_PREFERENCE',
                'shipping_preference': 'NO_SHIPPING',  # the delivery address is the one given at checkout
                'user_action': 'PAY_NOW',
                'payment_method_preference': 'IMMEDIATE_PAYMENT_REQUIRED',
                'return_url': urls['return'],
                'cancel_url': urls['cancel'],
            }}},
        }
        data = http.request('POST', f'{self.api}/v2/checkout/orders', json=body, headers=self._headers(f'create-{payment.uuid}'))
        link = next((link['href'] for link in data.get('links', []) if link.get('rel') in ('payer-action', 'approve')), None)
        if not data.get('id') or not link:
            raise http.PaymentError('PayPal response has no approval link')
        return data['id'], link, data

    def fetch(self, payment):
        order_url = f'{self.api}/v2/checkout/orders/{payment.provider_payment_id}'
        data = http.request('GET', order_url, headers=self._headers())
        if data.get('status') == 'APPROVED':  # the customer said yes on PayPal: take the money now
            try:
                data = http.request('POST', f'{order_url}/capture', json={}, headers=self._headers(f'capture-{payment.uuid}'))
            except http.PaymentError as exc:
                if 'ORDER_ALREADY_CAPTURED' in str(exc):
                    data = http.request('GET', order_url, headers=self._headers())
                elif str(exc).startswith('HTTP 422'):  # e.g. INSTRUMENT_DECLINED: the customer can pay again
                    return 'failed', dec(0), dec(0), {'id': payment.provider_payment_id, 'status': 'CAPTURE_FAILED', 'error': str(exc)[:500]}
                else:
                    raise
        return self._read(payment, data)

    def _read(self, payment, data):
        if data.get('status') == 'VOIDED':
            return 'failed', dec(0), dec(0), data
        unit = (data.get('purchase_units') or [{}])[0]
        captures = (unit.get('payments') or {}).get('captures') or []
        if not captures:
            return ('pending' if data.get('status') in WAITING else None), dec(0), dec(0), data
        capture = captures[0]
        status = CAPTURE_STATUS.get(capture.get('status'))
        amount = capture.get('amount') or {}
        if payment.charged_amount is not None and (amount.get('currency_code') != payment.currency
                                                   or dec(amount.get('value')) != payment.charged_amount):
            raise http.PaymentError(f"PayPal captured {amount.get('value')} {amount.get('currency_code')}, "
                                    f'expected {payment.charged_amount} {payment.currency}')
        refunds = (unit.get('payments') or {}).get('refunds') or []
        refunded = sum((dec((r.get('amount') or {}).get('value')) for r in refunds if r.get('status') == 'COMPLETED'), dec(0))
        paid = payment.amount if status in ('paid', 'refunded', 'partially_refunded') else dec(0)
        return status, paid, self._to_gel(payment, refunded), data

    def _to_gel(self, payment, foreign: Decimal) -> Decimal:
        if not foreign or not payment.charged_amount:
            return dec(0)
        if foreign >= payment.charged_amount:
            return payment.amount
        return (payment.amount * foreign / payment.charged_amount).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)

    def refund(self, payment, amount=None):
        unit = (payment.raw.get('purchase_units') or [{}])[0]
        captures = (unit.get('payments') or {}).get('captures') or []
        if not captures:
            raise http.PaymentError('no PayPal capture to refund')
        body = {}
        if amount and payment.charged_amount and Decimal(str(amount)) < payment.amount:  # part of it, in PayPal's currency
            part = (payment.charged_amount * Decimal(str(amount)) / payment.amount).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
            body = {'amount': {'currency_code': payment.currency, 'value': f'{part:.2f}'}}
        return http.request('POST', f"{self.api}/v2/payments/captures/{captures[0]['id']}/refund", json=body,
                            headers=self._headers(f"refund-{payment.uuid}-{body.get('amount', {}).get('value', 'full')}"))

    def callback_payment_id(self, data):
        """PayPal webhook → the PayPal order id (the shop then asks PayPal for the real status)."""
        data = data or {}
        resource = data.get('resource') or {}
        if str(data.get('event_type', '')).startswith('CHECKOUT.ORDER'):
            return resource.get('id')
        return ((resource.get('supplementary_data') or {}).get('related_ids') or {}).get('order_id')
