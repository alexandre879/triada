"""Card payments: full flow through the test bank, and the BOG / TBC adapters against simulated bank APIs."""
from unittest import mock

from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .testing import signed_in_client

from .models import OnlinePayment, Order

CUSTOMER = {'firstName': 'ნიკა', 'phone': '555 12 34 56', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}
PAYMENTS = {
    'PROVIDERS': ['bog', 'tbc'], 'TEST_MODE': True, 'SITE_URL': 'https://triada.example',
    'BOG': {'CLIENT_ID': 'bog-id', 'CLIENT_SECRET': 'bog-secret', 'API_URL': 'https://bog.test/payments/v1', 'AUTH_URL': 'https://bog.test/token'},
    'TBC': {'API_KEY': 'tbc-key', 'CLIENT_ID': 'tbc-id', 'CLIENT_SECRET': 'tbc-secret', 'API_URL': 'https://tbc.test/v1/tpay'},
}


class FakeBanks:
    """Answers like the real APIs do (shapes from the banks' documentation) and records every call."""

    def __init__(self):
        self.calls = []
        self.bog_status = 'completed'
        self.tbc_status = 'Succeeded'

    def __call__(self, method, url, *, headers=None, json=None, data=None, timeout=15):
        self.calls.append((method, url, headers or {}, json, data))
        if url == 'https://bog.test/token':
            return {'access_token': 'bog-jwt', 'token_type': 'Bearer', 'expires_in': 300}
        if url == 'https://bog.test/payments/v1/ecommerce/orders':
            return {'id': 'bog-order-1', '_links': {'redirect': {'href': 'https://payment.bog.ge/?order_id=bog-order-1'}}}
        if url == 'https://bog.test/payments/v1/receipt/bog-order-1':
            return {'order_id': 'bog-order-1', 'order_status': {'key': self.bog_status},
                    'purchase_units': {'transfer_amount': '66.00', 'refund_amount': '66.00' if self.bog_status == 'refunded' else '0'}}
        if url == 'https://bog.test/payments/v1/payment/refund/bog-order-1':
            self.bog_status = 'refunded'
            return {'key': 'request_received', 'message': 'ok', 'action_id': 'a1'}
        if url == 'https://tbc.test/v1/tpay/access-token':
            return {'access_token': 'tbc-token', 'expires_in': 86400}
        if url == 'https://tbc.test/v1/tpay/payments':
            return {'payId': 'tpay-abc', 'status': 'Created', 'links': [
                {'uri': 'https://api.tbcbank.ge/v1/tpay/payments/tpay-abc', 'method': 'GET', 'rel': 'self'},
                {'uri': 'https://tpay.tbcbank.ge/checkout/choose-payment-method/tpay-abc', 'method': 'REDIRECT', 'rel': 'approval_url'}]}
        if url == 'https://tbc.test/v1/tpay/payments/tpay-abc':
            return {'payId': 'tpay-abc', 'status': self.tbc_status, 'amount': 66}
        raise AssertionError(f'unexpected call {method} {url}')


@override_settings(PAYMENTS=PAYMENTS)
class CardPaymentTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()
        self.bank = FakeBanks()
        patcher = mock.patch('shop.payments.http.request', self.bank)
        patcher.start()
        self.addCleanup(patcher.stop)

    def card_order(self, provider):
        res = self.api.post('/api/orders/', {
            'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'card', 'paymentProvider': provider,
            'items': [{'id': 'belt-classic', 'color': 'black', 'size': 120, 'text': 'NIKA', 'qty': 2}]}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['order']

    def pay(self, number, phone='555123456'):
        return self.api.post(f'/api/orders/{number}/pay/', {'phone': phone}, format='json')

    # --------------------------------------------------------------- shared rules
    def test_catalog_lists_enabled_banks(self):
        ids = [p['id'] for p in self.api.get('/api/catalog/').json()['config']['paymentProviders']]
        self.assertEqual(ids, ['bog', 'tbc', 'test'])

    def test_card_needs_an_enabled_bank(self):
        res = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'card',
                                             'paymentProvider': 'liberty', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual(res.json()['fields'], {'paymentProvider': 'invalid'})

    @override_settings(PAYMENTS={**PAYMENTS, 'PROVIDERS': [], 'TEST_MODE': False})
    def test_no_card_payments_until_a_bank_is_configured(self):
        self.assertEqual(self.api.get('/api/catalog/').json()['config']['paymentProviders'], [])
        res = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'card',
                                             'paymentProvider': 'bog', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_pay_requires_the_customers_phone_and_a_card_order(self):
        order = self.card_order('test')
        stranger = APIClient()  # not the owner: needs the order's phone
        self.assertEqual(stranger.post(f"/api/orders/{order['number']}/pay/", {'phone': '599000000'}, format='json').status_code, 404)
        self.assertEqual(stranger.post(f"/api/orders/{order['number']}/pay/", {'phone': '555123456'}, format='json').status_code, 200)
        cash = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod',
                                              'items': [{'id': 'keychain', 'color': 'red'}]}, format='json').json()['order']
        self.assertEqual(self.pay(cash['number']).json(), {'error': 'not_card'})

    # --------------------------------------------------------------- test bank: the whole customer journey
    def test_full_flow_with_the_test_bank(self):
        order = self.card_order('test')
        self.assertEqual(order['paymentStatus'], 'unpaid')
        redirect = self.pay(order['number']).json()['redirectUrl']
        self.assertTrue(redirect.startswith('https://triada.example/api/payments/test/'))

        page = self.client.get(redirect.replace('https://triada.example', ''))
        self.assertContains(page, str(Order.objects.get(number=order['number']).total))
        back = self.client.post(redirect.replace('https://triada.example', ''), {'result': 'paid'})
        self.assertEqual(back['Location'], f"https://triada.example/order/{order['number']}?payment=return")

        status = self.api.post(f"/api/orders/{order['number']}/payment/", {'phone': '555123456'}, format='json').json()['order']
        self.assertEqual(status['paymentStatus'], 'paid')
        self.assertEqual(self.pay(order['number']).json(), {'error': 'already_paid'})

    def test_declined_payment_can_be_retried(self):
        order = self.card_order('test')
        redirect = self.pay(order['number']).json()['redirectUrl'].replace('https://triada.example', '')
        self.client.post(redirect, {'result': 'failed'})
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'failed')
        retry = self.pay(order['number']).json()['redirectUrl'].replace('https://triada.example', '')
        self.client.post(retry, {'result': 'paid'})
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'paid')
        self.assertEqual(OnlinePayment.objects.filter(order__number=order['number']).count(), 2)

    # --------------------------------------------------------------- Bank of Georgia
    def test_bog_creates_order_with_server_amounts(self):
        order = self.card_order('bog')
        self.assertEqual(self.pay(order['number']).json()['redirectUrl'], 'https://payment.bog.ge/?order_id=bog-order-1')
        token_call = next(c for c in self.bank.calls if c[1] == 'https://bog.test/token')
        self.assertTrue(token_call[2]['Authorization'].startswith('Basic '))
        self.assertEqual(token_call[4], {'grant_type': 'client_credentials'})
        create = next(c for c in self.bank.calls if c[1].endswith('/ecommerce/orders'))
        body = create[3]
        self.assertEqual(create[2]['Authorization'], 'Bearer bog-jwt')
        self.assertEqual(body['external_order_id'], order['number'])
        self.assertEqual(body['callback_url'], 'https://triada.example/api/payments/bog/callback/')
        self.assertEqual(body['purchase_units']['total_amount'], 66.0)          # 2 × (25 + 5 engraving) + 6 delivery
        self.assertEqual(body['purchase_units']['basket'][0]['unit_price'], 30.0)
        self.assertEqual(body['purchase_units']['delivery']['amount'], 6.0)

    def test_bog_callback_is_verified_against_the_api(self):
        order = self.card_order('bog')
        self.pay(order['number'])
        self.bank.bog_status = 'rejected'
        # even a callback claiming success can't override what the bank's API says
        self.api.post('/api/payments/bog/callback/', {'event': 'order_payment', 'body': {'order_id': 'bog-order-1',
                      'order_status': {'key': 'completed'}}}, format='json')
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'failed')
        self.bank.bog_status = 'completed'
        res = self.api.post('/api/payments/bog/callback/', {'event': 'order_payment', 'body': {'order_id': 'bog-order-1'}}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'paid')

    def test_bog_refund_from_admin_needs_a_cancelled_order(self):
        from django.conf import settings
        from django.contrib.auth import get_user_model
        order = self.card_order('bog')
        self.pay(order['number'])
        self.api.post('/api/payments/bog/callback/', {'body': {'order_id': 'bog-order-1'}}, format='json')
        staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')
        self.client.force_login(staff)
        obj = Order.objects.get(number=order['number'])
        self.client.post(f'/{settings.ADMIN_URL}shop/order/', {'action': 'refund_payments', '_selected_action': [obj.pk]})
        self.assertFalse(any('/refund/' in c[1] for c in self.bank.calls))  # not cancelled → no refund
        obj.status = Order.Status.CANCELLED
        obj.save()
        self.client.post(f'/{settings.ADMIN_URL}shop/order/', {'action': 'refund_payments', '_selected_action': [obj.pk]})
        self.assertTrue(any(c[1].endswith('/payment/refund/bog-order-1') for c in self.bank.calls))
        obj.refresh_from_db()
        self.assertEqual(obj.payment_status, 'refunded')

    # --------------------------------------------------------------- TBC
    def test_tbc_flow(self):
        order = self.card_order('tbc')
        self.assertEqual(self.pay(order['number']).json()['redirectUrl'], 'https://tpay.tbcbank.ge/checkout/choose-payment-method/tpay-abc')
        token = next(c for c in self.bank.calls if c[1].endswith('/access-token'))
        self.assertEqual(token[2]['apikey'], 'tbc-key')
        self.assertEqual(token[4], {'client_id': 'tbc-id', 'client_secret': 'tbc-secret'})
        create = next(c for c in self.bank.calls if c[1] == 'https://tbc.test/v1/tpay/payments')
        self.assertEqual(create[3]['amount'], {'currency': 'GEL', 'total': 66.0})
        self.assertEqual(create[3]['merchantPaymentId'], order['number'])
        self.assertEqual(create[2]['Authorization'], 'Bearer tbc-token')
        res = self.api.post('/api/payments/tbc/callback/', {'PaymentId': 'tpay-abc'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Order.objects.get(number=order['number']).payment_status, 'paid')

    def test_bank_outage_is_reported_cleanly(self):
        order = self.card_order('tbc')
        from shop.payments.http import PaymentError
        with mock.patch('shop.payments.http.request', side_effect=PaymentError('down')):
            res = self.pay(order['number'])
        self.assertEqual((res.status_code, res.json()), (502, {'error': 'payment_unavailable'}))
        self.assertEqual(OnlinePayment.objects.get().status, 'failed')
