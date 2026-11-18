from decimal import Decimal
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from .testing import signed_in_client

from datetime import timedelta

from django.utils import timezone

from .models import Coupon, Inquiry, Order, Product

CUSTOMER = {'firstName': 'ნიკა', 'lastName': 'ბერიძე', 'phone': '555 12 34 56', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}


class ShopAPITests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()  # reset throttling between tests
        self.api = signed_in_client()

    def order(self, items, shipping='tbilisi', payment='cod', customer=None):
        return self.api.post('/api/orders/', {
            'customer': customer or CUSTOMER, 'acceptTerms': True, 'shippingMethod': shipping, 'paymentMethod': payment, 'items': items,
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
        self.assertEqual((o['subtotal'], o['shipping'], o['total']), (60, 6, 66))   # Tbilisi within a week: 6 ₾
        self.assertEqual(o['phone'], '+995555123456')
        self.assertEqual([e['status'] for e in o['events']], ['new'])

    def test_delivery_prices_and_pickup(self):
        # Tbilisi next day 10, within a week 6; regions (within a week): city 8, village 13, township 13; pick-up free
        prices = {'tbilisi_express': 10, 'tbilisi': 6, 'regions': 8, 'village': 13, 'township': 13}
        for method, fee in prices.items():
            o = self.order([{'id': 'bag-cross', 'color': 'black'}], shipping=method, payment='transfer').json()['order']
            self.assertEqual((o['shippingMethod'], o['shipping'], o['total']), (method, fee, 120 + fee))  # no free delivery by default
        self.assertEqual(self.api.get('/api/catalog/').json()['config']['shippingDays']['tbilisi_express'], 1)
        pickup = self.order([{'id': 'keychain', 'color': 'red'}], shipping='pickup',
                            customer={'firstName': 'ანა', 'phone': '+995 599 000 111'})
        self.assertEqual(pickup.status_code, 201, pickup.content)
        self.assertEqual(pickup.json()['order']['total'], 12)
        self.assertEqual(pickup.json()['order']['address'], '')

    def test_included_engraving_is_not_charged_twice(self):
        o = self.order([{'id': 'nardi-custom', 'color': 'wenge', 'text': 'ბერიძეები'}]).json()['order']
        self.assertEqual(o['items'][0]['unitPrice'], 250)

    def test_invalid_customer_returns_field_codes(self):
        res = self.order([{'id': 'belt-classic', 'color': 'black', 'size': 120}], payment='bitcoin',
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
        stranger = APIClient()  # not signed in as the owner
        self.assertEqual(stranger.get(f'/api/orders/{number}/', {'phone': '599999999'}).status_code, 404)
        self.assertEqual(stranger.get(f'/api/orders/{number}/').status_code, 404)
        self.assertEqual(self.api.get(f'/api/orders/{number}/').status_code, 200)  # the signed-in owner
        ok = stranger.get(f'/api/orders/{number.lower()}/', {'phone': '+995 555 12 34 56'})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()['order']['number'], number)

    def test_hidden_products_cannot_be_ordered_and_price_edits_apply(self):
        Product.objects.filter(slug='passport').update(is_active=False)
        Product.objects.filter(slug='belt-classic').update(price=Decimal('29'))
        ids = [p['id'] for p in self.api.get('/api/catalog/').json()['products']]
        self.assertNotIn('passport', ids)
        self.assertEqual(self.order([{'id': 'passport', 'color': 'black'}]).json()['fields'], {'items.0.id': 'unavailable'})
        o = self.order([{'id': 'belt-classic', 'color': 'black', 'size': 110}]).json()['order']
        self.assertEqual(o['total'], 35)   # 29 + 6 delivery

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


class CouponAndQuoteTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)
        Coupon.objects.create(code='tiktok10', kind='percent', value=10)
        Coupon.objects.create(code='MINUS5', kind='fixed', value=5, min_subtotal=40)
        Coupon.objects.create(code='OLD', kind='percent', value=50, ends_at=timezone.now() - timedelta(days=1))
        Coupon.objects.create(code='OFF', kind='percent', value=50, is_active=False)
        Coupon.objects.create(code='ONCE', kind='fixed', value=3, max_uses=1)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()

    def quote(self, items, code='', ship='tbilisi'):
        return self.api.post('/api/cart/quote/', {'items': items, 'couponCode': code, 'shippingMethod': ship}, format='json')

    def test_codes_are_stored_uppercase_and_matched_case_insensitively(self):
        self.assertTrue(Coupon.objects.filter(code='TIKTOK10').exists())
        q = self.quote([{'id': 'wallet-bifold', 'color': 'black'}], code=' TikTok10 ').json()
        self.assertEqual((q['subtotal'], q['discount'], q['shipping'], q['total']), (45, 4.5, 6, 46.5))
        self.assertEqual(q['coupon']['label'], '-10%')
        self.assertIsNone(q['couponError'])

    def test_quote_reports_why_a_code_cannot_be_used(self):
        item = [{'id': 'keychain', 'color': 'red'}]
        for code, problem in [('NOPE', 'invalid'), ('OLD', 'expired'), ('OFF', 'inactive'), ('MINUS5', 'min_subtotal')]:
            q = self.quote(item, code).json()
            self.assertEqual(q['couponError'], problem, code)
            self.assertEqual(q['discount'], 0)
            self.assertEqual(q['total'], 18)  # 12 + 6 delivery
        self.assertEqual(self.quote(item, 'MINUS5').json()['coupon']['minSubtotal'], 40)

    def test_optional_free_delivery_is_judged_after_the_discount(self):
        # off by default; with SHOP_FREE_SHIPPING_FROM=100: 2 × 45 = 90 (<100) → fee; 120 − 10% = 108 (≥100) → free
        self.assertEqual(self.quote([{'id': 'bag-cross', 'color': 'black'}]).json()['shipping'], 6)
        with mock.patch.dict(settings.SHOP, {'FREE_SHIPPING_FROM': Decimal('100')}):
            self.assertEqual(self.quote([{'id': 'wallet-bifold', 'color': 'black', 'qty': 2}]).json()['shipping'], 6)
            q = self.quote([{'id': 'bag-cross', 'color': 'black'}], 'TIKTOK10').json()
            self.assertEqual((q['discount'], q['shipping'], q['total']), (12, 0, 108))

    def test_order_with_coupon_and_usage_limit(self):
        body = {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'pickup', 'paymentMethod': 'cod',
                'items': [{'id': 'keychain', 'color': 'red'}], 'couponCode': 'once'}
        first = self.api.post('/api/orders/', body, format='json')
        self.assertEqual(first.status_code, 201, first.content)
        o = first.json()['order']
        self.assertEqual((o['couponCode'], o['discount'], o['total']), ('ONCE', 3, 9))
        self.assertEqual(Coupon.objects.get(code='ONCE').used_count, 1)
        second = self.api.post('/api/orders/', body, format='json')
        self.assertEqual(second.json()['fields'], {'couponCode': 'used_up'})
        self.assertEqual(Order.objects.count(), 1)

    def test_invalid_coupon_blocks_the_order(self):
        res = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod',
                                             'items': [{'id': 'keychain', 'color': 'red'}], 'couponCode': 'OLD'}, format='json')
        self.assertEqual(res.json()['fields'], {'couponCode': 'expired'})

    def test_quote_validates_items(self):
        res = self.quote([{'id': 'belt-classic', 'color': 'black'}])
        self.assertEqual(res.json()['fields'], {'items.0.size': 'required'})

    def test_sitemap_and_robots(self):
        xml = self.client.get('/sitemap.xml')
        self.assertEqual(xml['Content-Type'], 'application/xml; charset=utf-8')
        self.assertContains(xml, '/product/belt-classic</loc>')
        self.assertContains(xml, '/shop/nardi</loc>')
        robots = self.client.get('/robots.txt').content.decode()
        if settings.ADMIN_URL == 'admin/':
            self.assertIn('Disallow: /admin/', robots)
        else:  # a custom admin address must never be advertised
            self.assertNotIn(settings.ADMIN_URL, robots)
        self.assertIn('/sitemap.xml', robots)


class AdminTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)
        cls.staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')

    def test_admin_requires_login(self):
        self.assertEqual(self.client.get(f'/{settings.ADMIN_URL}shop/order/').status_code, 302)

    def test_dashboard_and_bulk_status_action(self):
        api = signed_in_client()
        number = api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod',
                                           'items': [{'id': 'keychain', 'color': 'red'}]}, format='json').json()['order']['number']
        self.client.force_login(self.staff)
        index = self.client.get(f'/{settings.ADMIN_URL}')
        self.assertContains(index, 'ახალი შეკვეთა')
        self.assertEqual(index.context['dash']['new_orders'], 1)
        self.assertEqual(index.context['dash']['top_products'][0]['name'], 'ტყავის ბრელოკი')
        self.assertContains(self.client.get(f'/{settings.ADMIN_URL}shop/order/'), number)
        self.assertContains(self.client.get(f'/{settings.ADMIN_URL}shop/product/'), 'კლასიკური ტყავის ქამარი')
        self.assertEqual(self.client.get(f'/{settings.ADMIN_URL}shop/inquiry/').status_code, 200)
        self.assertEqual(self.client.get(f'/{settings.ADMIN_URL}shop/order/{Order.objects.get(number=number).pk}/change/').status_code, 200)
        self.assertEqual(self.client.get(f'/{settings.ADMIN_URL}shop/product/{Product.objects.first().pk}/change/').status_code, 200)
        self.assertEqual(self.client.get(f'/{settings.ADMIN_URL}auth/user/').status_code, 200)

        order = Order.objects.get(number=number)
        self.client.post(f'/{settings.ADMIN_URL}shop/order/', {'action': 'mark_confirmed', '_selected_action': [order.pk]})
        order.refresh_from_db()
        self.assertEqual(order.status, 'confirmed')
        self.assertEqual(list(order.events.values_list('status', flat=True)), ['new', 'confirmed'])

        csv_response = self.client.post(f'/{settings.ADMIN_URL}shop/order/', {'action': 'export_csv', '_selected_action': [order.pk]})
        self.assertEqual(csv_response['Content-Type'], 'text/csv; charset=utf-8')
        body = csv_response.content.decode('utf-8-sig')
        self.assertIn(number, body)
        self.assertIn('ტყავის ბრელოკი', body)
        self.assertEqual(self.client.get(f'/{settings.ADMIN_URL}shop/coupon/').status_code, 200)


class AdminLoginProtectionTests(TestCase):
    def setUp(self):
        get_user_model().objects.create_superuser('owner', 'o@example.com', 'right-pass-12345!')

    def login(self, password):
        return self.client.post(f'/{settings.ADMIN_URL}login/', {'username': 'owner', 'password': password,
                                                                  'next': f'/{settings.ADMIN_URL}'})

    def test_password_guessing_is_locked_out(self):
        for _ in range(4):
            self.assertEqual(self.login('wrong').status_code, 200)  # form shown again with an error
        self.assertEqual(self.login('right-pass-12345!').status_code, 302)  # success resets the counter
        for _ in range(5):
            self.login('wrong')
        locked = self.login('right-pass-12345!')                     # even the right password is refused now
        self.assertIn(locked.status_code, (403, 429))
        self.assertContains(locked, 'შესვლა დროებით შეზღუდულია', status_code=locked.status_code)


class AdminRefusedFormTests(TestCase):
    """A login sent twice (Enter + click): the first signs in and replaces the CSRF token, the second is refused —
    that must land in the admin, not on a bare 403 page."""

    def setUp(self):
        from django.test import Client
        get_user_model().objects.create_superuser('owner', 'o@example.com', 'right-pass-12345!')
        self.browser = Client(enforce_csrf_checks=True)
        self.url = f'/{settings.ADMIN_URL}login/'

    def post_login(self, token, next_url=None):
        next_url = next_url or f'/{settings.ADMIN_URL}'
        return self.browser.post(f'{self.url}?next={next_url}', {'username': 'owner', 'password': 'right-pass-12345!',
                                                                'next': next_url, 'csrfmiddlewaretoken': token})

    def test_double_submitted_login_ends_in_the_admin(self):
        self.browser.get(self.url)
        old_token = self.browser.cookies['csrftoken'].value
        first = self.post_login(old_token)
        self.assertEqual(first.status_code, 302)                      # signed in (token rotated)
        second = self.post_login(old_token)                           # the duplicate
        self.assertEqual(second.status_code, 302)
        self.assertEqual(second['Location'], f'/{settings.ADMIN_URL}')
        self.assertEqual(self.browser.get(second['Location']).status_code, 200)

    def test_goes_on_to_the_admin_page_they_asked_for_but_never_off_site(self):
        self.browser.get(self.url)
        old = self.browser.cookies['csrftoken'].value
        self.post_login(old)
        orders = f'/{settings.ADMIN_URL}shop/order/'
        self.assertEqual(self.post_login(old, orders)['Location'], orders)
        self.assertEqual(self.post_login(old, 'https://evil.example/')['Location'], f'/{settings.ADMIN_URL}')

    def test_not_signed_in_gets_a_fresh_login_form(self):
        res = self.browser.post(self.url, {'username': 'owner', 'password': 'x'})   # no token at all
        self.assertEqual(res.status_code, 302)
        self.assertEqual(res['Location'], self.url)
        self.assertEqual(self.browser.get(self.url).status_code, 200)

    def test_outside_the_admin_the_normal_403_stays(self):
        from django.test import RequestFactory
        from .csrf import csrf_failure
        self.assertEqual(csrf_failure(RequestFactory().post('/api/orders/'), 'x').status_code, 403)
