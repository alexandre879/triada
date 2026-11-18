"""smsoffice.ge as documented (API v2): POST, error codes, delivery reports, balance; one SMS per message."""
from decimal import Decimal
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings

from . import sms
from .models import Order, SmsMessage
from .testing import signed_in_client

SMS_ON = {**settings.SMS, 'PROVIDER': 'smsoffice', 'SMSOFFICE_KEY': 'k', 'SENDER': 'TRIADA', 'LATIN': True, 'SYNC': True,
          'URGENT': True, 'CALLBACK_TOKEN': 'secret-tok', 'LOW_BALANCE': 100,
          'EVENTS': ['created', 'confirmed', 'in_production', 'shipped', 'delivered', 'cancelled']}
CUSTOMER = {'firstName': 'ნიკა', 'phone': '555123456', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}


class Answer:
    def __init__(self, body=None, status=200, text=''):
        self.status_code, self._body, self.text = status, body, text
        self.headers = {'content-type': 'application/json'} if body is not None else {'content-type': 'text/plain'}

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(self.status_code)

    def json(self):
        if self._body is None:
            raise ValueError('not json')
        return self._body


@override_settings(SMS=SMS_ON)
class SmsOfficeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()
        self.post = mock.patch('shop.sms.requests.post', return_value=Answer({'Success': True, 'ErrorCode': 0})).start()
        self.telegram = mock.patch('shop.notify.send_async').start()
        self.addCleanup(mock.patch.stopall)

    def alerts(self):
        return [c for c in self.telegram.call_args_list if 'SMS ვერ იგზავნება' in c.args[0]]

    def place(self, shipping='tbilisi'):
        with self.captureOnCommitCallbacks(execute=True):
            res = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': shipping,
                                                 'paymentMethod': 'cod', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return Order.objects.get(number=res.json()['order']['number'])

    def test_errors_are_explained_and_the_owner_is_told_once(self):
        self.post.return_value = Answer({'Success': False, 'ErrorCode': 20, 'Message': 'Insufficient balance'})
        order = self.place()
        msg = order.sms.get()
        self.assertEqual(msg.status, 'failed')
        self.assertIn('ბალანსი ამოიწურა', msg.error)
        self.assertEqual(len(self.alerts()), 1)
        self.place()                                   # still out of balance: no second alert within 6 hours
        self.assertEqual(len(self.alerts()), 1)
        self.post.return_value = Answer({'Success': False, 'ErrorCode': 76, 'Message': 'bad number'})
        self.assertIn('ფორმატი', self.place().sms.get().error)
        self.assertEqual(len(self.alerts()), 1)        # a customer's bad number isn't the owner's problem

    def test_delivery_reports_mark_each_sms(self):
        msg = self.place().sms.get()
        url = '/api/sms/smsoffice/secret-tok/'
        res = self.client.get(url, {'reference': msg.reference, 'status': 'Delivered', 'destination': '995555123456',
                                    'timestamp': '20261118120202', 'operator': '28202'})
        self.assertEqual((res.status_code, res.content), (200, b'OK'))
        self.assertEqual(SmsMessage.objects.get(pk=msg.pk).status, 'delivered')
        self.client.get(url, {'reference': msg.reference, 'status': 'Pending'})        # a late report never undoes "delivered"
        self.assertEqual(SmsMessage.objects.get(pk=msg.pk).status, 'delivered')
        other = self.place().sms.get()
        self.client.get(url, {'reference': other.reference, 'status': 'Undelivered', 'reason': 'Phone off'})
        other.refresh_from_db()
        self.assertEqual((other.status, other.error), ('undelivered', 'Phone off'))
        self.assertEqual(self.client.get(url, {'reference': 'nope', 'status': 'Delivered'}).content, b'OK')
        self.assertEqual(self.client.get('/api/sms/smsoffice/wrong/', {'reference': other.reference, 'status': 'Delivered'}).status_code, 404)
        with override_settings(SMS={**SMS_ON, 'CALLBACK_TOKEN': ''}):
            self.assertEqual(self.client.get('/api/sms/smsoffice//').status_code, 404)

    def test_every_message_fits_one_sms_even_with_long_courier_details(self):
        order = self.place()
        order.courier_name, order.courier_phone, order.tracking_code = 'Georgian Post Express Delivery', '+995 32 2 24 24 24', 'GP123456789GE'
        order.total = Decimal('1234.50')
        for event in SMS_ON['EVENTS']:
            text = sms.render(order, event)
            self.assertLessEqual(len(text), 160, (event, text))
            self.assertIn(f'/order/{order.number}', text) if event != 'delivered' else None
        shipped = sms.render(order, 'shipped')
        self.assertIn('+995 32 2 24 24 24', shipped)                 # the hotline always stays
        order.courier_name, order.courier_phone, order.tracking_code = 'DHL', '032 220 00 00', 'A12'
        self.assertIn('(DHL)', sms.render(order, 'shipped'))         # short details: everything fits

    def test_balance_is_read_and_cached(self):
        with mock.patch('shop.sms.requests.get', return_value=Answer(text='1234')) as get:
            self.assertEqual(sms.balance(), 1234)
            self.assertEqual(sms.balance(), 1234)
        self.assertEqual(get.call_count, 1)
        self.assertEqual(get.call_args.kwargs['params'], {'key': 'k'})
        cache.clear()
        with mock.patch('shop.sms.requests.get', return_value=Answer({'Success': True, 'Output': 57})):
            self.assertEqual(sms.balance(), 57)
        cache.clear()
        with mock.patch('shop.sms.requests.get', side_effect=RuntimeError('down')):
            self.assertIsNone(sms.balance())

    def test_dashboard_shows_the_balance_and_failed_sms(self):
        admin = get_user_model().objects.create_superuser('owner', 'o@example.com', 'right-pass-12345!')
        self.client.force_login(admin)
        self.post.return_value = Answer({'Success': False, 'ErrorCode': 76})
        self.place()
        with mock.patch('shop.sms.requests.get', return_value=Answer(text='42')):
            page = self.client.get(f'/{settings.ADMIN_URL}').content.decode()
        self.assertIn('SMS ბალანსი', page)
        self.assertIn('42', page)
        self.assertIn('1 ვერ გაიგზავნა', page)
        order_page = self.client.get(f'/{settings.ADMIN_URL}shop/order/{Order.objects.first().pk}/change/').content.decode()
        self.assertIn('ფორმატი არასწორია', order_page)

    def test_sign_in_code_uses_post_and_stays_out_of_the_log(self):
        res = self.api.post('/api/auth/code/', {'phone': '599112233'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(self.post.call_args.args[0], 'https://smsoffice.ge/api/v2/send/')
        self.assertEqual(SmsMessage.objects.count(), 0)              # codes are never stored
