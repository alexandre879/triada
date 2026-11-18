"""'My orders' remembered on a customer's device: the server only answers for number + matching phone."""
from unittest import mock

from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Order
from .testing import signed_in_client

URL = '/api/orders/saved/'
GUEST = {**settings.ACCOUNTS, 'REQUIRE_FOR_ORDERS': False}


@override_settings(ACCOUNTS=GUEST)
class SavedOrdersTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        patcher = mock.patch('shop.views.notify.send_async')
        patcher.start()
        self.addCleanup(patcher.stop)

    def place(self, phone, api=None):
        res = (api or APIClient()).post('/api/orders/', {
            'customer': {'firstName': 'ნიკა', 'phone': phone, 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'},
            'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['order']['number']

    def saved(self, pairs, api=None):
        return (api or APIClient()).post(URL, {'orders': pairs}, format='json')

    def test_returns_only_orders_whose_phone_matches_newest_first(self):
        first = self.place('555 11 22 33')
        second = self.place('555112233')
        other = self.place('599000000')
        res = self.saved([{'number': first, 'phone': '+995 555 11 22 33'}, {'number': second.lower(), 'phone': '555112233'},
                          {'number': other, 'phone': '555112233'},                      # someone else's order
                          {'number': 'TR-000000-NONE', 'phone': '555112233'}])         # doesn't exist
        self.assertEqual(res.status_code, 200)
        orders = res.json()['orders']
        self.assertEqual([o['number'] for o in orders], [second, first])
        self.assertEqual(orders[0]['status'], 'new')
        self.assertEqual(orders[0]['items'][0]['productId'], 'keychain')

    def test_signed_in_owner_needs_no_phone_for_their_own_orders(self):
        api = signed_in_client('+995555000111')
        mine = self.place('555000111', api=api)
        res = self.saved([{'number': mine, 'phone': '555999999'}], api=api)
        self.assertEqual([o['number'] for o in res.json()['orders']], [mine])
        self.assertEqual(self.saved([{'number': mine, 'phone': '555999999'}]).json()['orders'], [])  # not signed in

    def test_rejects_bad_requests(self):
        for body in [{}, {'orders': 'TR-1'}, {'orders': ['TR-1']}, {'orders': [{'number': 'x', 'phone': '1'}] * 31}]:
            self.assertEqual(APIClient().post(URL, body, format='json').status_code, 400, body)
        self.assertEqual(self.saved([]).json(), {'orders': []})
        self.assertEqual(self.saved([{'number': '', 'phone': ''}, {'number': 'TR-1'}]).json(), {'orders': []})

    def test_counts_against_the_lookup_rate_limit(self):
        with mock.patch('rest_framework.throttling.ScopedRateThrottle.allow_request', return_value=False), \
             mock.patch('rest_framework.throttling.ScopedRateThrottle.wait', return_value=60):
            self.assertEqual(self.saved([]).status_code, 429)
        self.assertTrue(Order.objects.count() == 0)
