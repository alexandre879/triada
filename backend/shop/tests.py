from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Inquiry, Order, Product

CUSTOMER = {'firstName': 'ნიკა', 'lastName': 'ბერიძე', 'phone': '555 12 34 56', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}


class ShopAPITests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()  # reset throttling between tests
        self.api = APIClient()

    def order(self, items, shipping='tbilisi', payment='cod', customer=None):
        return self.api.post('/api/orders/', {
            'customer': customer or CUSTOMER, 'shippingMethod': shipping, 'paymentMethod': payment, 'items': items,
        }, format='json')

    # ---------------------------------------------------------------- catalogue
    def test_catalog_returns_products_and_server_config(self):
        data = self.api.get('/api/catalog/').json()
        self.assertEqual(len(data['products']), 13)
        belt = next(p for p in data['products'] if p['id'] == 'belt-classic')
        self.assertEqual(belt['price'], 25)
        self.assertEqual(belt['name']['ka'], 'კლასიკური ტყავის ქამარი')
        self.assertTrue(belt['sizes'])
        self.assertEqual(data['config']['engravingFee'], 5)
        self.assertEqual(self.api.get('/api/products/wallet-bifold/').json()['price'], 45)

    # ---------------------------------------------------------------- orders
    def test_prices_come_from_the_server_not_the_client(self):
        res = self.order([{'id': 'belt-classic', 'color': 'black', 'size': 120, 'text': 'NIKA', 'font': 'block',
                           'qty': 2, 'price': 1, 'unitPrice': 1}])
        self.assertEqual(res.status_code, 201, res.content)
        o = res.json()['order']
        self.assertRegex(o['number'], r'^TR-\d{6}-[A-Z2-9]{4}$')
        self.assertEqual(o['items'][0]['unitPrice'], 30)   # 25 + 5 engraving
        self.assertEqual((o['subtotal'], o['shipping'], o['total']), (60, 5, 65))
        self.assertEqual(o['phone'], '+995555123456')
        self.assertEqual([e['status'] for e in o['events']], ['new'])

    def test_free_delivery_threshold_and_pickup(self):
        big = self.order([{'id': 'bag-cross', 'color': 'black'}], shipping='regions', payment='transfer').json()['order']
        self.assertEqual(big['shipping'], 0)
        pickup = self.order([{'id': 'keychain', 'color': 'red'}], shipping='pickup',
                            customer={'firstName': 'ანა', 'phone': '+995 599 000 111'})
        self.assertEqual(pickup.status_code, 201, pickup.content)
        self.assertEqual(pickup.json()['order']['total'], 12)
        self.assertEqual(pickup.json()['order']['address'], '')

    def test_included_engraving_is_not_charged_twice(self):
        o = self.order([{'id': 'nardi-custom', 'color': 'wenge', 'text': 'ბერიძეები'}]).json()['order']
        self.assertEqual(o['items'][0]['unitPrice'], 250)

    def test_invalid_customer_returns_field_codes(self):
        res = self.order([{'id': 'belt-classic', 'color': 'black', 'size': 120}], payment='card',
                         customer={'firstName': '', 'phone': '123', 'city': 'თბილისი'})
        self.assertEqual(res.status_code, 400)
        fields = res.json()['fields']
        self.assertEqual(fields['customer.firstName'], 'required')
        self.assertEqual(fields['customer.phone'], 'invalid')
        self.assertEqual(fields['paymentMethod'], 'invalid')

    def test_address_required_for_courier(self):
        res = self.order([{'id': 'keychain', 'color': 'red'}], customer={'firstName': 'ანა', 'phone': '599000111'})
        self.assertEqual(res.json()['fields'], {'customer.city': 'required', 'customer.address': 'required'})

    def test_invalid_items_return_indexed_codes(self):
        res = self.order([
            {'id': 'belt-classic', 'color': 'pink', 'size': 999},
            {'id': 'nope', 'color': 'black'},
            {'id': 'wallet-bifold', 'color': 'black', 'text': 'x' * 13, 'qty': 0},
            {'id': 'belt-croc', 'color': 'black'},
        ])
        self.assertEqual(res.json()['fields'], {
            'items.0.color': 'invalid', 'items.0.size': 'invalid', 'items.1.id': 'unavailable',
            'items.2.text': 'too_long', 'items.2.qty': 'invalid', 'items.3.size': 'required',
        })
        self.assertEqual(Order.objects.count(), 0)

    def test_order_lookup_needs_matching_phone(self):
        number = self.order([{'id': 'cardholder', 'color': 'navy'}]).json()['order']['number']
        self.assertEqual(self.api.get(f'/api/orders/{number}/', {'phone': '599999999'}).status_code, 404)
        ok = self.api.get(f'/api/orders/{number.lower()}/', {'phone': '+995 555 12 34 56'})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()['order']['number'], number)

    def test_hidden_products_cannot_be_ordered_and_price_edits_apply(self):
        Product.objects.filter(slug='passport').update(is_active=False)
        Product.objects.filter(slug='belt-classic').update(price=Decimal('29'))
        ids = [p['id'] for p in self.api.get('/api/catalog/').json()['products']]
        self.assertNotIn('passport', ids)
        self.assertEqual(self.order([{'id': 'passport', 'color': 'black'}]).json()['fields'], {'items.0.id': 'unavailable'})
        o = self.order([{'id': 'belt-classic', 'color': 'black', 'size': 110}]).json()['order']
        self.assertEqual(o['total'], 34)

    def test_bad_json_and_unknown_endpoints(self):
        res = self.api.post('/api/orders/', '{nope', content_type='application/json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json(), {'error': 'bad_json'})
        missing = self.api.get('/api/nope/')
        self.assertEqual((missing.status_code, missing.json()), (404, {'error': 'not_found'}))

    def test_status_changes_are_recorded(self):
        number = self.order([{'id': 'cardholder', 'color': 'navy'}]).json()['order']['number']
        order = Order.objects.get(number=number)
        order.status = Order.Status.CONFIRMED
        order.save()
        order.status = Order.Status.SHIPPED
        order.save()
        order.save()  # unchanged → no extra event
        events = self.api.get(f'/api/orders/{number}/', {'phone': '555123456'}).json()['order']['events']
        self.assertEqual([e['status'] for e in events], ['new', 'confirmed', 'shipped'])

    # ---------------------------------------------------------------- corporate
    def test_inquiries(self):
        ok = self.api.post('/api/inquiries/', {'company': 'შპს მაგალითი', 'contactPerson': 'გიორგი', 'phone': '577112233',
                                               'quantity': '50', 'message': 'ლოგოიანი საფულეები'}, format='json')
        self.assertEqual(ok.status_code, 201, ok.content)
        self.assertEqual(Inquiry.objects.get().phone, '+995577112233')
        bad = self.api.post('/api/inquiries/', {}, format='json').json()
        self.assertEqual(bad['fields'], {'company': 'required', 'contactPerson': 'required', 'phone': 'required'})


class AdminTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)
        cls.staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')

    def test_admin_requires_login(self):
        self.assertEqual(self.client.get('/admin/shop/order/').status_code, 302)

    def test_dashboard_and_bulk_status_action(self):
        api = APIClient()
        number = api.post('/api/orders/', {'customer': CUSTOMER, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod',
                                           'items': [{'id': 'keychain', 'color': 'red'}]}, format='json').json()['order']['number']
        self.client.force_login(self.staff)
        index = self.client.get('/admin/')
        self.assertContains(index, 'ახალი შეკვეთა')
        self.assertEqual(index.context['dash']['new_orders'], 1)
        self.assertEqual(index.context['dash']['top_products'][0]['name'], 'ტყავის ბრელოკი')
        self.assertContains(self.client.get('/admin/shop/order/'), number)
        self.assertContains(self.client.get('/admin/shop/product/'), 'კლასიკური ტყავის ქამარი')
        self.assertEqual(self.client.get('/admin/shop/inquiry/').status_code, 200)
        self.assertEqual(self.client.get(f'/admin/shop/order/{Order.objects.get(number=number).pk}/change/').status_code, 200)
        self.assertEqual(self.client.get(f'/admin/shop/product/{Product.objects.first().pk}/change/').status_code, 200)
        self.assertEqual(self.client.get('/admin/auth/user/').status_code, 200)

        order = Order.objects.get(number=number)
        self.client.post('/admin/shop/order/', {'action': 'mark_confirmed', '_selected_action': [order.pk]})
        order.refresh_from_db()
        self.assertEqual(order.status, 'confirmed')
        self.assertEqual(list(order.events.values_list('status', flat=True)), ['new', 'confirmed'])
