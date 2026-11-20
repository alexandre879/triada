"""PayPal: offered only once set up, charged in USD at the National Bank of Georgia's rate, paid only when PayPal itself
says so (return page or webhook), declines can be retried, refunds go back through PayPal."""
import json
from decimal import Decimal
from unittest import mock

from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from . import payments
from .models import OnlinePayment, Order
from .payments import rates
from .payments.http import PaymentError
from .testing import signed_in_client

CUSTOMER = {'firstName': 'ნიკა', 'phone': '555 12 34 56', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}
PAYPAL = {'CLIENT_ID': 'pp-client', 'CLIENT_SECRET': 'pp-secret', 'MODE': 'live', 'CURRENCY': 'USD', 'RATE_MARKUP': Decimal('0')}
PAYMENTS = {'PROVIDERS': ['bog', 'tbc'], 'TEST_MODE': False, 'SITE_URL': 'https://triada.example',
            'BOG': {'CLIENT_ID': '', 'CLIENT_SECRET': '', 'API_URL': '', 'AUTH_URL': ''},
            'TBC': {'API_KEY': '', 'CLIENT_ID': '', 'CLIENT_SECRET': '', 'API_URL': ''},
            'PAYPAL': PAYPAL}
NBG = [{'date': '2026-11-19T00:00:00.000Z', 'currencies': [{'code': 'USD', 'quantity': 1, 'rate': 2.5933}]}]
API = 'https://api-m.paypal.com'


class FakePayPal:
    """Answers like PayPal's Orders v2 API (shapes from PayPal's published schema) and records every call."""

    def __init__(self):
        self.calls = []
        self.orders = {}
        self.capture_error = None  # e.g. 'INSTRUMENT_DECLINED'
        self.capture_value = None  # pretend PayPal captured a different amount
        self.webhooks = []
        self.bad_keys = False

    def order_json(self, oid):
        o = self.orders[oid]
        unit = {'reference_id': o['ref'], 'amount': o['amount']}
        if o['captured']:
            refunded = sum(Decimal(r['amount']['value']) for r in o['refunds'])
            status = 'COMPLETED' if not refunded else 'REFUNDED' if refunded >= Decimal(o['amount']['value']) else 'PARTIALLY_REFUNDED'
            unit['payments'] = {'captures': [{'id': f'CAP-{oid}', 'status': status, 'final_capture': True,
                                              'amount': {**o['amount'], 'value': self.capture_value or o['amount']['value']}}],
                                'refunds': o['refunds']}
        return {'id': oid, 'status': o['status'], 'intent': 'CAPTURE', 'purchase_units': [unit],
                'links': [{'rel': 'self', 'href': f'{API}/v2/checkout/orders/{oid}', 'method': 'GET'}]}

    def approve(self, oid=None):
        self.orders[oid or list(self.orders)[-1]]['status'] = 'APPROVED'

    def __call__(self, method, url, *, headers=None, json=None, data=None, timeout=15):
        self.calls.append((method, url, headers or {}, json, data))
        path = url.removeprefix(API)
        if path == '/v1/oauth2/token':
            assert headers['Authorization'].startswith('Basic ') and data == {'grant_type': 'client_credentials'}
            if self.bad_keys:
                raise PaymentError('HTTP 401: {"error":"invalid_client","error_description":"Client Authentication failed"}')
            return {'access_token': 'A21-token', 'token_type': 'Bearer', 'expires_in': 32400}
        assert headers.get('Authorization') == 'Bearer A21-token', url
        if path == '/v2/checkout/orders' and method == 'POST':
            oid = f'5O{len(self.orders) + 1:03d}'
            unit = json['purchase_units'][0]
            self.orders[oid] = {'ref': unit['reference_id'], 'amount': unit['amount'], 'status': 'PAYER_ACTION_REQUIRED',
                                'captured': False, 'refunds': []}
            body = self.order_json(oid)
            body['links'].append({'rel': 'payer-action', 'href': f'https://www.paypal.com/checkoutnow?token={oid}', 'method': 'GET'})
            return body
        if path == '/v1/notifications/webhooks':
            return {'webhooks': [{'id': 'WH-1', 'url': u} for u in self.webhooks]}
        oid = path.split('/')[4] if path.startswith('/v2/checkout/orders/') else None
        if oid and path.endswith('/capture'):
            o = self.orders[oid]
            if o['captured']:
                raise PaymentError('HTTP 422: {"name":"UNPROCESSABLE_ENTITY","details":[{"issue":"ORDER_ALREADY_CAPTURED"}]}')
            if self.capture_error:
                raise PaymentError(f'HTTP 422: {{"name":"UNPROCESSABLE_ENTITY","details":[{{"issue":"{self.capture_error}"}}]}}')
            o['status'], o['captured'] = 'COMPLETED', True
            return self.order_json(oid)
        if oid and method == 'GET':
            return self.order_json(oid)
        if path.startswith('/v2/payments/captures/') and path.endswith('/refund'):
            oid = path.split('/')[4].removeprefix('CAP-')
            o = self.orders[oid]
            value = (json or {}).get('amount', {}).get('value') or o['amount']['value']
            o['refunds'].append({'id': f'REF-{len(o["refunds"]) + 1}', 'status': 'COMPLETED',
                                 'amount': {'currency_code': o['amount']['currency_code'], 'value': value}})
            return o['refunds'][-1]
        raise AssertionError(f'unexpected call {method} {url}')

    def requests_to(self, suffix, method=None):
        return [c for c in self.calls if c[1].endswith(suffix) and (method is None or c[0] == method)]


def nbg(payload=None, fail=False):
    response = mock.Mock()
    response.json.return_value = payload or NBG
    response.raise_for_status.side_effect = __import__('requests').HTTPError('503') if fail else None
    return response


@override_settings(PAYMENTS=PAYMENTS)
class PayPalTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()  # +995555123456
        self.paypal = FakePayPal()
        self.nbg = mock.patch('shop.payments.rates.requests.get', return_value=nbg()).start()
        mock.patch('shop.payments.http.request', self.paypal).start()
        self.telegram = mock.patch('shop.notify.send_async').start()  # the shop's Telegram alerts
        self.addCleanup(mock.patch.stopall)

    def place(self, lang='ka', qty=2):
        res = self.api.post('/api/orders/', {
            'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'card',
            'paymentProvider': 'paypal', 'lang': lang, 'items': [{'id': 'keychain', 'color': 'red', 'qty': qty}]}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['order']

    def pay(self, number):
        return self.api.post(f'/api/orders/{number}/pay/', {'phone': '555123456'}, format='json')

    def back(self, number):
        """The customer returns from PayPal; the order page asks the shop, which asks PayPal."""
        with self.captureOnCommitCallbacks(execute=True):
            return self.api.post(f'/api/orders/{number}/payment/', {'phone': '555123456'}, format='json').json()['order']

    def providers(self):
        return {p['id']: p for p in APIClient().get('/api/catalog/').json()['config']['paymentProviders']}

    # ------------------------------------------------------------ when it's offered
    @override_settings(PAYMENTS={**PAYMENTS, 'PAYPAL': {**PAYPAL, 'CLIENT_ID': '', 'CLIENT_SECRET': ''}})
    def test_not_offered_until_the_keys_are_set(self):
        self.assertNotIn('paypal', self.providers())
        res = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'card',
                                             'paymentProvider': 'paypal', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual(res.json()['fields'], {'paymentProvider': 'invalid'})

    def test_offered_with_the_dollar_rate_for_checkout(self):
        self.assertEqual(self.providers()['paypal'], {'id': 'paypal', 'name': {'ka': 'PayPal', 'en': 'PayPal'}, 'test': False,
                                                      'currency': 'USD', 'rate': 2.5933, 'markup': 0.0})

    def test_test_money_never_on_the_live_shop(self):
        sandbox = {**PAYPAL, 'MODE': 'sandbox'}
        with override_settings(PAYMENTS={**PAYMENTS, 'PAYPAL': sandbox}):
            self.assertNotIn('paypal', self.providers())  # PAYMENT_TEST_MODE is off on the live shop
        with override_settings(PAYMENTS={**PAYMENTS, 'TEST_MODE': True, 'PAYPAL': sandbox}):
            self.assertTrue(self.providers()['paypal']['test'])
            self.paypal_api = 'https://api-m.sandbox.paypal.com'
            with mock.patch('shop.payments.http.request') as sandbox_api:
                sandbox_api.side_effect = lambda method, url, **kw: self.paypal(method, url.replace('sandbox.', ''), **kw)
                self.pay(self.place()['number'])
            self.assertTrue(all('api-m.sandbox.paypal.com' in c.args[1] for c in sandbox_api.call_args_list))

    def test_not_offered_without_an_exchange_rate(self):
        self.nbg.return_value = nbg(fail=True)
        self.assertNotIn('paypal', self.providers())
        order = self.place()
        self.assertEqual(self.pay(order['number']).json(), {'error': 'payment_unavailable'})
        self.assertEqual(self.paypal.requests_to('/v2/checkout/orders'), [])

    # ------------------------------------------------------------ paying
    def test_full_payment_in_dollars(self):
        order = self.place()
        self.assertEqual(float(order['total']), 30.0)  # 2 × 12 ₾ + 6 ₾ delivery
        res = self.pay(order['number']).json()
        self.assertEqual(res['redirectUrl'], 'https://www.paypal.com/checkoutnow?token=5O001')

        _, _, headers, body, _ = self.paypal.requests_to('/v2/checkout/orders', 'POST')[0]
        unit = body['purchase_units'][0]
        self.assertEqual(unit['amount'], {'currency_code': 'USD', 'value': '11.57'})  # 30 ₾ ÷ 2.5933
        self.assertEqual(unit['custom_id'], order['number'])
        self.assertTrue(unit['invoice_id'].startswith(order['number'] + '-'))
        ctx = body['payment_source']['paypal']['experience_context']
        self.assertEqual(ctx['return_url'], f"https://triada.example/order/{order['number']}?payment=return")
        self.assertEqual(ctx['cancel_url'], f"https://triada.example/order/{order['number']}?payment=cancel")
        self.assertEqual((ctx['shipping_preference'], ctx['user_action'], ctx['locale']), ('NO_SHIPPING', 'PAY_NOW', 'en-US'))
        self.assertIn('PayPal-Request-Id', headers)
        payment = OnlinePayment.objects.get(order__number=order['number'])
        self.assertEqual((payment.currency, payment.charged_amount, payment.exchange_rate), ('USD', Decimal('11.57'), Decimal('2.5933')))
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'pending')

        self.assertEqual(self.back(order['number'])['paymentStatus'], 'pending')  # not approved on PayPal yet: nothing taken
        self.assertEqual(self.paypal.requests_to('/capture'), [])

        self.paypal.approve()
        done = self.back(order['number'])
        self.assertEqual(done['paymentStatus'], 'paid')
        self.assertEqual(done['charged'], {'currency': 'USD', 'amount': '11.57'})
        self.assertEqual(OnlinePayment.objects.get(order__number=order['number']).status, 'paid')
        self.assertIn('11.57 USD', self.telegram.call_args.args[0])
        self.back(order['number'])
        self.assertEqual(len(self.paypal.requests_to('/capture')), 1)  # captured once only
        self.assertEqual(self.pay(order['number']).json(), {'error': 'already_paid'})

    def test_russian_customers_see_paypal_in_russian(self):
        self.pay(self.place(lang='ru')['number'])
        body = self.paypal.requests_to('/v2/checkout/orders', 'POST')[0][3]
        self.assertEqual(body['payment_source']['paypal']['experience_context']['locale'], 'ru-RU')

    def test_webhook_finishes_a_payment_when_the_customer_closed_the_window(self):
        order = self.place()
        self.pay(order['number'])
        self.paypal.approve('5O001')
        event = {'id': 'WH-1', 'event_type': 'CHECKOUT.ORDER.APPROVED', 'resource': {'id': '5O001', 'status': 'APPROVED'}}
        with self.captureOnCommitCallbacks(execute=True):
            res = APIClient().post('/api/payments/paypal/callback/', event, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'paid')
        capture_event = {'event_type': 'PAYMENT.CAPTURE.COMPLETED',
                         'resource': {'id': 'CAP-5O001', 'supplementary_data': {'related_ids': {'order_id': '5O001'}}}}
        self.assertEqual(APIClient().post('/api/payments/paypal/callback/', capture_event, format='json').status_code, 200)
        self.assertEqual(len(self.paypal.requests_to('/capture')), 1)

    def test_a_forged_webhook_cannot_mark_anything_paid(self):
        order = self.place()
        self.pay(order['number'])  # created on PayPal, but the customer never approved it
        fake = {'event_type': 'PAYMENT.CAPTURE.COMPLETED', 'resource': {'status': 'COMPLETED',
                'supplementary_data': {'related_ids': {'order_id': '5O001'}}}}
        APIClient().post('/api/payments/paypal/callback/', fake, format='json')
        APIClient().post('/api/payments/paypal/callback/', {'event_type': 'CHECKOUT.ORDER.APPROVED', 'resource': {'id': 'NOPE'}}, format='json')
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'pending')
        self.assertEqual(self.paypal.requests_to('/capture'), [])

    def test_declined_card_can_be_paid_again(self):
        order = self.place()
        self.pay(order['number'])
        self.paypal.approve()
        self.paypal.capture_error = 'INSTRUMENT_DECLINED'
        self.assertEqual(self.back(order['number'])['paymentStatus'], 'failed')
        self.paypal.capture_error = None
        self.assertEqual(self.pay(order['number']).json()['redirectUrl'], 'https://www.paypal.com/checkoutnow?token=5O002')
        invoices = [c[3]['purchase_units'][0]['invoice_id'] for c in self.paypal.requests_to('/v2/checkout/orders', 'POST')]
        self.assertNotEqual(invoices[0], invoices[1])  # PayPal refuses a repeated invoice id
        self.paypal.approve('5O002')
        self.assertEqual(self.back(order['number'])['paymentStatus'], 'paid')

    def test_capture_that_already_happened_counts_as_paid(self):
        order = self.place()
        self.pay(order['number'])
        self.paypal.approve()
        self.paypal.orders['5O001']['captured'] = True  # e.g. the webhook captured it a moment earlier
        self.assertEqual(self.back(order['number'])['paymentStatus'], 'paid')

    def test_a_wrong_amount_is_never_marked_paid(self):
        order = self.place()
        self.pay(order['number'])
        self.paypal.approve()
        self.paypal.capture_value = '1.00'
        with self.assertLogs('shop', 'WARNING'):
            self.assertEqual(self.back(order['number'])['paymentStatus'], 'pending')

    def test_the_ai_assistant_knows_about_paypal(self):
        from .assistant.prompt import _rules
        rules = _rules()
        self.assertIn('PayPal', rules)
        self.assertIn('USD', rules)
        self.assertNotIn("bank's secure page", rules)  # PayPal alone doesn't mean bank cards are on

    # ------------------------------------------------------------ refunds
    def test_full_and_partial_refunds(self):
        order = self.place()
        self.pay(order['number'])
        self.paypal.approve()
        self.back(order['number'])
        payment = OnlinePayment.objects.get(order__number=order['number'])

        payments.refund_payment(payment, Decimal('15.00'))  # half of 30 ₾ → half of $11.57
        self.assertEqual(self.paypal.requests_to('/refund')[0][3], {'amount': {'currency_code': 'USD', 'value': '5.79'}})
        payment.refresh_from_db()
        self.assertEqual((payment.status, payment.refunded_amount), ('partially_refunded', Decimal('15.01')))

        order2 = self.place()
        self.pay(order2['number'])
        self.paypal.approve()
        self.back(order2['number'])
        payment2 = OnlinePayment.objects.get(order__number=order2['number'])
        payments.refund_payment(payment2)
        self.assertEqual(self.paypal.requests_to('/refund')[1][3], {})  # everything back
        payment2.refresh_from_db()
        self.assertEqual((payment2.status, payment2.refunded_amount), ('refunded', Decimal('30.00')))
        self.assertEqual(Order.objects.get(number=order2['number']).payment_status, 'refunded')


@override_settings(PAYMENTS={**PAYMENTS, 'PAYPAL': {**PAYPAL, 'CLIENT_ID': '', 'CLIENT_SECRET': ''}})
class PaymentMethodTests(TestCase):
    """The shop takes cash (hand to hand) and PayPal; bank transfer and bank cards are switched off."""

    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()
        mock.patch('shop.notify.send_async').start()
        mock.patch('shop.payments.rates.requests.get', return_value=nbg()).start()
        self.addCleanup(mock.patch.stopall)

    def order(self, method, provider=''):
        return self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi',
                                              'paymentMethod': method, 'paymentProvider': provider,
                                              'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')

    def config(self):
        return APIClient().get('/api/catalog/').json()['config']

    def test_cash_only_until_paypal_is_set_up(self):
        self.assertEqual(self.config()['paymentMethods'], ['cod'])
        self.assertEqual(self.order('cod').status_code, 201)

    def test_bank_transfer_is_refused(self):
        res = self.order('transfer')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['fields'], {'paymentMethod': 'invalid'})

    def test_bank_transfer_can_be_switched_back_on(self):
        with mock.patch.dict(settings.SHOP, {'PAYMENT_METHODS': ['cod', 'transfer']}):
            self.assertEqual(self.config()['paymentMethods'], ['cod', 'transfer'])
            self.assertEqual(self.order('transfer').status_code, 201)

    def test_bank_cards_stay_off_even_with_bank_keys(self):
        banks = {**PAYMENTS, 'PROVIDERS': [], 'PAYPAL': {**PAYPAL, 'CLIENT_ID': ''},
                 'TBC': {'API_KEY': 'k', 'CLIENT_ID': 'i', 'CLIENT_SECRET': 's', 'API_URL': 'https://tbc.test'}}
        with override_settings(PAYMENTS=banks):
            self.assertEqual(self.config()['paymentProviders'], [])
            self.assertEqual(self.order('card', 'tbc').json()['fields'], {'paymentProvider': 'invalid'})

    def test_with_paypal(self):
        with override_settings(PAYMENTS=PAYMENTS):
            self.assertEqual(self.config()['paymentMethods'], ['cod', 'card'])
            self.assertEqual([p['id'] for p in self.config()['paymentProviders']], ['paypal'])

    def test_the_ai_assistant_offers_only_what_is_on(self):
        from .assistant.prompt import _rules
        rules = _rules()
        self.assertIn('cash, hand to hand', rules)
        self.assertNotIn('bank transfer', rules)
        self.assertNotIn('PayPal', rules)


@override_settings(PAYMENTS=PAYMENTS)
class CheckPayPalTests(TestCase):
    """`manage.py check_paypal` — what the owner runs (via deploy/set-paypal.sh) after putting in the keys."""

    def setUp(self):
        cache.clear()
        self.paypal = FakePayPal()
        mock.patch('shop.payments.http.request', self.paypal).start()
        self.nbg = mock.patch('shop.payments.rates.requests.get', return_value=nbg()).start()
        self.addCleanup(mock.patch.stopall)

    def run_check(self):
        from io import StringIO
        out = StringIO()
        call_command('check_paypal', stdout=out)
        return out.getvalue()

    def test_ready(self):
        self.paypal.webhooks = ['https://triada.example/api/payments/paypal/callback/']
        out = self.run_check()
        for line in ('keys set (Live', 'PayPal accepted the keys', '1 USD = 2.5933 ₾', 'checkout offers PayPal', 'webhook registered'):
            self.assertIn(line, out)
        self.assertNotIn('pp-secret', out)  # the secret is never printed

    def test_webhook_missing_is_a_warning(self):
        self.assertIn('webhook not registered', self.run_check())

    def test_wrong_keys(self):
        self.paypal.bad_keys = True
        out = self.run_check()
        self.assertIn('PayPal refused the keys', out)
        self.assertNotIn('checkout offers PayPal', out)

    @override_settings(PAYMENTS={**PAYMENTS, 'PAYPAL': {**PAYPAL, 'CLIENT_SECRET': ''}})
    def test_keys_missing(self):
        self.assertIn('PayPal keys not set yet: PAYPAL_CLIENT_SECRET', self.run_check())

    @override_settings(PAYMENTS={**PAYMENTS, 'PAYPAL': {**PAYPAL, 'MODE': 'sandbox'}})
    def test_sandbox_keys_on_the_live_shop(self):
        self.assertIn('sandbox', self.run_check())

    def test_no_exchange_rate(self):
        self.nbg.return_value = nbg(fail=True)
        with self.assertLogs('shop', 'WARNING'):
            self.assertIn('no exchange rate', self.run_check())

    def test_new_keys_never_reuse_the_old_token(self):
        from shop.payments.paypal import PayPal
        PayPal()._token()
        with override_settings(PAYMENTS={**PAYMENTS, 'PAYPAL': {**PAYPAL, 'CLIENT_ID': 'new-client', 'CLIENT_SECRET': 'new-secret'}}):
            PayPal()._token()
        self.assertEqual(len(self.paypal.requests_to('/v1/oauth2/token')), 2)


class RateTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_national_bank_rate_is_cached(self):
        with mock.patch('shop.payments.rates.requests.get', return_value=nbg()) as get:
            self.assertEqual(rates.gel_rate('USD'), Decimal('2.5933'))
            self.assertEqual(rates.gel_rate('USD'), Decimal('2.5933'))
        self.assertEqual(get.call_count, 1)
        self.assertEqual(get.call_args.kwargs['params'], {'currencies': 'USD'})

    def test_rates_quoted_per_several_units(self):
        payload = [{'currencies': [{'code': 'USD', 'quantity': 10, 'rate': 25.933}]}]
        with mock.patch('shop.payments.rates.requests.get', return_value=nbg(payload)):
            self.assertEqual(rates.gel_rate('USD'), Decimal('2.5933'))

    def test_last_known_rate_when_the_bank_is_down(self):
        with mock.patch('shop.payments.rates.requests.get', return_value=nbg()):
            rates.gel_rate('USD')
        cache.delete('payments:rate:USD')  # the fresh copy expired
        with mock.patch('shop.payments.rates.requests.get', return_value=nbg(fail=True)), self.assertLogs('shop', 'WARNING'):
            self.assertEqual(rates.gel_rate('USD'), Decimal('2.5933'))
        cache.clear()
        with mock.patch('shop.payments.rates.requests.get', return_value=nbg(fail=True)), self.assertLogs('shop', 'WARNING'):
            self.assertIsNone(rates.gel_rate('USD'))

    def test_conversion(self):
        self.assertEqual(rates.from_gel(Decimal('30'), Decimal('2.5933')), Decimal('11.57'))
        self.assertEqual(rates.from_gel(Decimal('30'), Decimal('2.5933'), Decimal('3')), Decimal('11.92'))  # +3 % for fees
        self.assertEqual(rates.from_gel(Decimal('0.01'), Decimal('2.5933')), Decimal('0.01'))
