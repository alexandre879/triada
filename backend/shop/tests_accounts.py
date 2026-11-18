"""Customer accounts: sign in with a phone number + SMS code, one account per number, orders tied to the account."""
from datetime import timedelta
from unittest import mock

from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from .auth import normalize_mobile
from .models import Customer, CustomerToken, Order, PhoneCode

NO_SMS = {**settings.SMS, 'PROVIDER': ''}
SMS_ON = {**settings.SMS, 'PROVIDER': 'smsoffice', 'SMSOFFICE_KEY': 'k', 'LATIN': True, 'EVENTS': []}
DEV = {**settings.ACCOUNTS, 'DEV_CODES': True, 'REQUIRE_FOR_ORDERS': True}
PAYMENTS = {**settings.PAYMENTS, 'SITE_URL': 'https://triada.ge'}
CHECKOUT = {'firstName': 'ნიკა', 'lastName': 'ბერიძე', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}
ITEMS = [{'id': 'keychain', 'color': 'red'}]


class FakeSms:
    def __init__(self):
        self.status_code, self.headers, self.text = 200, {'content-type': 'application/json'}, ''

    def raise_for_status(self):
        pass

    def json(self):
        return {'Success': True}


@override_settings(ACCOUNTS=DEV, SMS=NO_SMS, PAYMENTS=PAYMENTS)
class PhoneSignInTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = APIClient()

    # ---------------------------------------------------------------- helpers
    def request_code(self, phone='555 12 34 56', api=None):
        return (api or self.api).post('/api/auth/code/', {'phone': phone}, format='json')

    def sign_in(self, phone='555 12 34 56', api=None, client='web'):
        api = api or self.api
        self.age_codes(61)  # as if a minute passed since any earlier code (resend limit)
        code = self.request_code(phone, api).json()['devCode']
        return api.post('/api/auth/verify/', {'phone': phone, 'code': code, 'client': client}, format='json', HTTP_ORIGIN='http://testserver')

    def place_order(self, api=None, **extra):
        return (api or self.api).post('/api/orders/', {'customer': {**CHECKOUT, **extra}, 'acceptTerms': True, 'shippingMethod': 'tbilisi',
                                                       'paymentMethod': 'cod', 'items': ITEMS}, format='json',
                                      HTTP_ORIGIN='http://testserver')

    def age_codes(self, seconds):
        PhoneCode.objects.update(created_at=timezone.now() - timedelta(seconds=seconds))

    # ---------------------------------------------------------------- phone numbers
    def test_only_georgian_mobile_numbers(self):
        self.assertEqual(normalize_mobile('555 12 34 56'), '+995555123456')
        self.assertEqual(normalize_mobile('+995 (599) 00-11-22'), '+995599001122')
        for bad in ['322 12 34 56', '+1 202 555 0100', '55512345', '', None]:
            self.assertIsNone(normalize_mobile(bad), bad)
        res = self.request_code('322 12 34 56')  # Tbilisi landline can't receive SMS
        self.assertEqual((res.status_code, res.json()['fields']), (400, {'phone': 'invalid'}))

    # ---------------------------------------------------------------- codes
    def test_code_is_stored_hashed_and_only_shown_in_development(self):
        body = self.request_code().json()
        self.assertEqual((body['sent'], body['phone'], body['resendIn']), (True, '+995555123456', 60))
        self.assertRegex(body['devCode'], r'^\d{6}$')
        self.assertNotEqual(PhoneCode.objects.get().code_hash, body['devCode'])
        with override_settings(ACCOUNTS={**DEV, 'DEV_CODES': False}):  # live site without an SMS provider
            cache.clear()
            res = self.request_code('599 00 11 22')
            self.assertEqual((res.status_code, res.json()), (503, {'error': 'sms_unavailable'}))

    @override_settings(SMS=SMS_ON)
    def test_code_is_texted_with_autofill_line(self):
        with mock.patch('shop.sms.requests.post', return_value=FakeSms()) as post:
            body = self.request_code().json()
        self.assertNotIn('devCode', body)
        self.assertEqual(post.call_args.args[0], 'https://smsoffice.ge/api/v2/send/')   # POST: the key stays out of URLs
        params = post.call_args.kwargs['data']
        self.assertEqual(params['destination'], '995555123456')
        code = PhoneCode.objects.get()
        text = params['content']
        self.assertRegex(text, r'^triada: shesvlis kodi \d{6}\. aravis gauziarot\.\n\n@triada\.ge #\d{6}$')
        digits = text.split('#')[-1]
        self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': digits}, format='json').status_code, 200)
        self.assertTrue(PhoneCode.objects.get(pk=code.pk).used)

    @override_settings(SMS=SMS_ON)
    def test_provider_failure_is_reported(self):
        with mock.patch('shop.sms.requests.post', side_effect=RuntimeError('down')):
            res = self.request_code()
        self.assertEqual((res.status_code, res.json()), (502, {'error': 'sms_failed'}))

    def test_resend_and_hourly_limits_per_number(self):
        self.assertEqual(self.request_code().status_code, 200)
        again = self.request_code()
        self.assertEqual((again.status_code, again.json()['error']), (429, 'wait'))
        self.assertGreater(again.json()['retryAfter'], 0)
        for _ in range(4):
            self.age_codes(61)
            self.assertEqual(self.request_code().status_code, 200)
        self.age_codes(61)
        self.assertEqual(self.request_code().json()['error'], 'too_many_codes')  # 6th code within the hour
        self.assertEqual(self.request_code('599 00 11 22').status_code, 200)    # other numbers unaffected

    @override_settings(ACCOUNTS={**DEV, 'DAILY_LIMIT': 2})
    def test_daily_cap_for_the_whole_shop(self):
        self.request_code('555 00 00 01')
        self.request_code('555 00 00 02')
        self.assertEqual(self.request_code('555 00 00 03').status_code, 503)

    def test_wrong_codes_lock_the_code(self):
        code = self.request_code().json()['devCode']
        wrong = '000000' if code != '000000' else '111111'
        for _ in range(4):
            self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': wrong}, format='json').json()['error'], 'wrong_code')
        self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': wrong}, format='json').json()['error'], 'too_many_attempts')
        # even the right code no longer works — a new one must be requested
        self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': code}, format='json').json()['error'], 'expired')
        self.assertFalse(Customer.objects.exists())

    def test_expired_reused_and_superseded_codes(self):
        first = self.request_code().json()['devCode']
        self.age_codes(61)
        second = self.request_code().json()['devCode']
        if first != second:  # only the newest code works
            self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': first}, format='json').json()['error'], 'wrong_code')
        self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': second}, format='json').status_code, 200)
        self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': second}, format='json').json()['error'], 'expired')
        self.age_codes(61)
        third = self.request_code().json()['devCode']
        PhoneCode.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
        self.assertEqual(self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': third}, format='json').json()['error'], 'expired')

    # ---------------------------------------------------------------- accounts & sessions
    def test_one_account_per_number(self):
        res = self.sign_in()
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json()['created'])
        self.assertEqual(res.json()['customer']['phone'], '+995555123456')
        cookie = res.cookies[settings.ACCOUNTS['COOKIE']]
        self.assertTrue(cookie['httponly'])
        self.assertEqual((cookie['path'], cookie['samesite']), ('/api/', 'Lax'))
        self.assertNotIn('token', res.json())  # the website never sees the token

        again = self.sign_in('+995 555 123 456', api=APIClient())  # same number written differently, another device
        self.assertFalse(again.json()['created'])
        self.sign_in('599 00 11 22', api=APIClient())
        self.assertEqual(Customer.objects.count(), 2)
        self.assertEqual(CustomerToken.objects.count(), 3)

    def test_app_gets_a_bearer_token(self):
        res = self.sign_in(client='app')
        token = res.json()['token']
        self.assertNotIn(settings.ACCOUNTS['COOKIE'], res.cookies)
        app = APIClient()
        app.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.assertEqual(app.get('/api/account/').json()['customer']['phone'], '+995555123456')
        bad = APIClient()
        bad.credentials(HTTP_AUTHORIZATION='Bearer nope')
        self.assertEqual(bad.get('/api/account/').status_code, 401)

    def test_profile(self):
        self.assertEqual(self.api.get('/api/account/').json(), {'customer': None, 'requireLogin': True})
        self.assertEqual(self.api.patch('/api/account/', {'firstName': 'x'}, format='json').status_code, 401)
        self.sign_in()
        res = self.api.patch('/api/account/', {'firstName': 'ნიკა', 'city': 'ბათუმი', 'phone': '+995599999999'},
                             format='json', HTTP_ORIGIN='http://testserver')
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.json()['customer']['firstName'], res.json()['customer']['phone']), ('ნიკა', '+995555123456'))

    def test_cookie_requests_from_other_sites_are_refused(self):
        self.sign_in()
        res = self.api.patch('/api/account/', {'firstName': 'x'}, format='json', HTTP_ORIGIN='https://evil.example')
        self.assertEqual(res.status_code, 403)
        self.assertEqual(self.api.patch('/api/account/', {'firstName': 'x'}, format='json').status_code, 403)  # no origin at all
        self.assertEqual(self.place_order(api=self.api).status_code, 201)  # our own origin is fine

    def test_logout_and_logout_everywhere(self):
        token = self.sign_in(client='app').json()['token']
        app = APIClient()
        app.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.sign_in(api=self.api)  # a second device (website)
        self.assertEqual(app.post('/api/auth/logout/', {}, format='json').status_code, 200)
        self.assertEqual(app.get('/api/account/').status_code, 401)
        self.assertEqual(CustomerToken.objects.count(), 1)
        self.api.post('/api/auth/logout/', {'all': True}, format='json', HTTP_ORIGIN='http://testserver')
        self.assertEqual(CustomerToken.objects.count(), 0)
        res = self.api.get('/api/account/')
        self.assertIsNone(res.json()['customer'])

    def test_stale_cookie_is_cleared(self):
        self.sign_in()
        CustomerToken.objects.all().delete()  # e.g. signed out everywhere from another device
        res = self.api.get('/api/account/')
        self.assertIsNone(res.json()['customer'])
        self.assertEqual(res.cookies[settings.ACCOUNTS['COOKIE']].value, '')

    def test_disabled_customer_is_locked_out(self):
        token = self.sign_in(client='app').json()['token']
        Customer.objects.update(is_active=False)
        app = APIClient()
        app.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.assertEqual(app.get('/api/account/').status_code, 401)
        self.age_codes(61)
        code = self.request_code().json()['devCode']
        res = self.api.post('/api/auth/verify/', {'phone': '555123456', 'code': code}, format='json')
        self.assertEqual((res.status_code, res.json()['error']), (403, 'account_disabled'))

    def test_sessions_expire_after_long_inactivity(self):
        token = self.sign_in(client='app').json()['token']
        CustomerToken.objects.update(last_used=timezone.now() - timedelta(days=181))
        app = APIClient()
        app.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')
        self.assertEqual(app.get('/api/account/').status_code, 401)
        self.assertFalse(CustomerToken.objects.exists())

    # ---------------------------------------------------------------- orders
    def test_ordering_requires_sign_in(self):
        res = self.place_order(phone='555 12 34 56')
        self.assertEqual((res.status_code, res.json()), (401, {'error': 'login_required'}))
        self.assertTrue(self.api.get('/api/catalog/').json()['config']['requireLogin'])
        with override_settings(ACCOUNTS={**DEV, 'REQUIRE_FOR_ORDERS': False}):
            self.assertEqual(self.place_order(phone='555 12 34 56').status_code, 201)  # guest checkout when switched off
            self.assertEqual(self.place_order().json()['fields'], {'customer.phone': 'required'})

    def test_order_uses_the_verified_number_and_fills_the_profile(self):
        self.sign_in()
        res = self.place_order(phone='599 99 99 99', email='nika@example.com')  # a different number in the form is ignored
        self.assertEqual(res.status_code, 201)
        order = Order.objects.get()
        self.assertEqual((order.phone, order.customer.phone), ('+995555123456', '+995555123456'))
        me = self.api.get('/api/account/').json()['customer']
        self.assertEqual((me['firstName'], me['city'], me['email']), ('ნიკა', 'თბილისი', 'nika@example.com'))

    def test_customers_only_see_their_own_orders(self):
        with override_settings(ACCOUNTS={**DEV, 'REQUIRE_FOR_ORDERS': False}):
            self.place_order(phone='555 12 34 56')  # placed as a guest before the account existed
        self.sign_in()
        self.place_order()
        other = APIClient()
        self.sign_in('599 00 11 22', api=other)
        self.place_order(api=other)

        mine = self.api.get('/api/account/orders/').json()['orders']
        self.assertEqual(len(mine), 2)  # includes the earlier guest order with the same number
        self.assertTrue(all(o['phone'] == '+995555123456' for o in mine))
        theirs = other.get('/api/account/orders/').json()['orders']
        self.assertEqual(len(theirs), 1)
        # the other customer can't open my order without my phone number
        self.assertEqual(other.get(f"/api/orders/{mine[0]['number']}/").status_code, 404)
        self.assertEqual(self.api.get(f"/api/orders/{mine[0]['number']}/").status_code, 200)
        self.assertEqual(APIClient().get('/api/account/orders/').status_code, 401)


@override_settings(ACCOUNTS=DEV, SMS=NO_SMS, PAYMENTS=PAYMENTS)
class WishlistTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def test_saved_items_follow_the_account(self):
        from .testing import signed_in_client
        web = signed_in_client()
        self.assertEqual(web.get('/api/account/wishlist/').json(), {'items': []})
        res = web.put('/api/account/wishlist/', {'items': ['keychain', 'nope', 'belt-classic', 'keychain']}, format='json')
        self.assertEqual(res.json(), {'items': ['keychain', 'belt-classic']})          # unknown and duplicate ids dropped
        app = signed_in_client()                                                        # same number, another device
        self.assertEqual(app.get('/api/account/wishlist/').json()['items'], ['keychain', 'belt-classic'])
        self.assertEqual(signed_in_client('+995599001122').get('/api/account/wishlist/').json()['items'], [])
        self.assertEqual(APIClient().get('/api/account/wishlist/').status_code, 401)
        self.assertEqual(web.put('/api/account/wishlist/', {'items': 'keychain'}, format='json').status_code, 400)


@override_settings(ACCOUNTS=DEV, SMS=NO_SMS, PAYMENTS={**PAYMENTS, 'PROVIDERS': [], 'TEST_MODE': True})
class CancelOrderTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        from .testing import signed_in_client
        self.api = signed_in_client()
        patcher = mock.patch('shop.views.notify.send_async')
        self.telegram = patcher.start()
        self.addCleanup(patcher.stop)

    def place(self, payment='cod', provider='', coupon=''):
        res = self.api.post('/api/orders/', {'customer': CHECKOUT, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': payment,
                                             'paymentProvider': provider, 'couponCode': coupon, 'items': ITEMS}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['order']['number']

    def cancel(self, number, api=None):
        with self.captureOnCommitCallbacks(execute=True):
            return (api or self.api).post(f'/api/orders/{number}/cancel/', {}, format='json')

    def test_owner_cancels_a_new_unpaid_order(self):
        from .models import Coupon
        Coupon.objects.create(code='HELLO', kind='percent', value=10, max_uses=5)
        number = self.place(coupon='HELLO')
        self.assertEqual(Coupon.objects.get().used_count, 1)
        res = self.cancel(number)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['order']['status'], 'cancelled')
        self.assertEqual([e['status'] for e in res.json()['order']['events']], ['new', 'cancelled'])
        self.assertEqual(Coupon.objects.get().used_count, 0)  # the code can be used again
        self.telegram.assert_called_once()
        self.assertEqual(self.cancel(number).json(), {'error': 'not_cancellable'})  # only once

    def test_cannot_cancel_once_work_started_or_paid_or_someone_elses(self):
        from .testing import signed_in_client
        started = self.place()
        Order.objects.filter(number=started).update(status=Order.Status.CONFIRMED)
        self.assertEqual(self.cancel(started).status_code, 409)
        paid = self.place('card', 'test')
        Order.objects.filter(number=paid).update(payment_status=Order.PaymentStatus.PAID)
        self.assertEqual(self.cancel(paid).status_code, 409)
        mine = self.place()
        self.assertEqual(self.cancel(mine, signed_in_client('+995599001122')).status_code, 404)
        self.assertEqual(APIClient().post(f'/api/orders/{mine}/cancel/', {}, format='json').status_code, 401)
