"""Delivery pin from the checkout map: validation, storage, admin/courier link, address lookup."""
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings

from .models import Customer, Order
from .testing import signed_in_client

CUSTOMER = {'firstName': 'ნიკა', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 37'}
VAKE = {'lat': 41.709123456, 'lng': 44.7556}


class MapPinTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()

    def order(self, shipping='tbilisi', **pin):
        return self.api.post('/api/orders/', {'customer': {**CUSTOMER, **pin}, 'acceptTerms': True, 'shippingMethod': shipping, 'paymentMethod': 'cod',
                                              'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')

    def test_pin_is_stored_and_shown(self):
        res = self.order(**VAKE)
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()['order']['location'], {'lat': 41.709123, 'lng': 44.7556})
        order = Order.objects.get()
        self.assertEqual(order.map_url, 'https://www.google.com/maps/search/?api=1&query=41.709123,44.755600')
        me = Customer.objects.get()
        self.assertEqual((float(me.location_lat), float(me.location_lng)), (41.709123, 44.7556))  # remembered for next time
        self.assertEqual(self.api.get('/api/account/').json()['customer']['lat'], 41.709123)

    def test_pin_is_optional(self):
        res = self.order()
        self.assertIsNone(res.json()['order']['location'])
        self.assertEqual(Order.objects.get().map_url, '')

    def test_pin_must_be_in_georgia(self):
        for pin in [{'lat': 48.85, 'lng': 2.35}, {'lat': 41.7, 'lng': None}]:  # Paris; half a pin
            res = self.order(**pin)
            self.assertEqual(res.status_code, 400, pin)
            self.assertEqual(res.json()['fields'], {'customer.location': 'invalid'})
        self.assertEqual(self.order(lat='x', lng=44.7).json()['fields'], {'customer.lat': 'invalid'})
        self.assertFalse(Order.objects.exists())

    def test_pickup_ignores_the_pin(self):
        self.order(shipping='pickup', **VAKE)
        self.assertIsNone(Order.objects.get().location_lat)

    def test_courier_link_in_admin(self):
        self.order(**VAKE)
        staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')
        self.client.force_login(staff)
        page = self.client.get(f'/{settings.ADMIN_URL}shop/order/{Order.objects.get().pk}/change/')
        self.assertContains(page, 'https://www.google.com/maps/search/?api=1&amp;query=41.709123,44.755600')

    def test_printable_slips_for_workshop_and_courier(self):
        self.api.post('/api/orders/', {'customer': {**CUSTOMER, **VAKE}, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod',
                                       'items': [{'id': 'belt-classic', 'color': 'black', 'size': 120, 'text': 'NIKA'}]}, format='json')
        self.order(shipping='pickup')
        staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')
        self.client.force_login(staff)
        res = self.client.post(f'/{settings.ADMIN_URL}shop/order/', {'action': 'print_slips', '_selected_action': list(Order.objects.values_list('pk', flat=True))})
        html = res.content.decode()
        self.assertEqual(html.count('class="slip"'), 2)
        self.assertIn('<span class="engrave">NIKA</span>', html)
        self.assertIn('120 სმ', html)
        self.assertIn('გადასახდელი მიტანისას', html)
        self.assertEqual(html.count('<svg'), 1)  # QR only for the order with a map pin

    def test_gift_orders_carry_the_card_message_to_the_slip(self):
        res = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod', 'gift': True,
                                             'giftMessage': 'გილოცავ დაბადების დღეს!', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual((res.json()['order']['gift'], res.json()['order']['giftMessage']), (True, 'გილოცავ დაბადების დღეს!'))
        plain = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod', 'gift': False,
                                               'giftMessage': 'ignored', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual(plain.json()['order']['giftMessage'], '')  # a message only for gifts
        staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')
        self.client.force_login(staff)
        gift = Order.objects.get(is_gift=True)
        html = self.client.post(f'/{settings.ADMIN_URL}shop/order/', {'action': 'print_slips', '_selected_action': [gift.pk]}).content.decode()
        self.assertIn('ყუთში ფასი არ ჩადოთ', html)
        self.assertIn('გილოცავ დაბადების დღეს!', html)
        self.assertEqual(self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod', 'gift': True,
                                                        'giftMessage': 'x' * 201, 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json').json()['fields'],
                         {'giftMessage': 'too_long'})

    def test_catalog_carries_colours_and_categories_for_the_app(self):
        config = self.api.get('/api/catalog/').json()['config']
        self.assertEqual(config['colors']['cognac'], {'ka': 'კონიაკისფერი', 'en': 'Cognac', 'ru': 'Коньячный', 'hex': '#8c4b22'})
        self.assertEqual(config['categories'][0], {'id': 'belts', 'ka': 'ქამრები', 'en': 'Belts', 'ru': 'Ремни'})

    def test_map_settings_reach_the_storefront(self):
        config = self.api.get('/api/catalog/').json()['config']['map']
        self.assertIn('{z}/{x}/{y}', config['tiles'])
        self.assertEqual(config['bounds'], [41.0, 39.9, 43.7, 46.8])


class FakeNominatim:
    status_code = 200

    def raise_for_status(self):
        pass

    def json(self):
        return {'address': {'road': 'ილია ჭავჭავაძის გამზირი', 'house_number': '37', 'city': 'თბილისი', 'country': 'საქართველო'}}


class ReverseGeocodeTests(TestCase):
    def setUp(self):
        cache.clear()

    def test_address_for_a_pin_is_looked_up_once_and_cached(self):
        with mock.patch('shop.geo.requests.get', return_value=FakeNominatim()) as get:
            first = self.client.get('/api/geo/reverse/', {'lat': '41.70912', 'lng': '44.75561'}).json()
            again = self.client.get('/api/geo/reverse/', {'lat': '41.709125', 'lng': '44.755612'}).json()  # a few metres away
        self.assertEqual(first, {'address': 'ილია ჭავჭავაძის გამზირი 37', 'city': 'თბილისი'})
        self.assertEqual(again, first)
        self.assertEqual(get.call_count, 1)
        kwargs = get.call_args.kwargs
        self.assertTrue(kwargs['headers']['User-Agent'].startswith('TriadaShop/'))
        self.assertEqual(kwargs['headers']['Accept-Language'], 'ka')

    def test_outside_georgia_is_refused(self):
        with mock.patch('shop.geo.requests.get') as get:
            res = self.client.get('/api/geo/reverse/', {'lat': '48.85', 'lng': '2.35'})
        self.assertEqual(res.status_code, 400)
        get.assert_not_called()

    def test_lookup_failure_still_answers(self):
        with mock.patch('shop.geo.requests.get', side_effect=OSError('down')):
            res = self.client.get('/api/geo/reverse/', {'lat': '41.7', 'lng': '44.8'})
        self.assertEqual(res.json(), {'address': '', 'city': ''})

    @override_settings(MAP={**settings.MAP, 'TILES': 'https://{s}.tiles.example.com/{z}/{x}/{y}.png'})
    def test_csp_allows_the_tile_server(self):
        dist = __import__('tempfile').mkdtemp()
        __import__('pathlib').Path(dist, 'index.html').write_text('<html><head></head><body></body></html>')
        with override_settings(FRONTEND_DIST=__import__('pathlib').Path(dist)):
            csp = self.client.get('/checkout')['Content-Security-Policy']
        self.assertIn('img-src', csp)
        self.assertIn('https://*.tiles.example.com', csp)
