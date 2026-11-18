"""Russian — the site's third language: product texts, orders and SMS in Russian (Latin letters), assistant."""
from unittest import mock

from django.conf import settings
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from . import sms
from .models import Order, Product
from .testing import signed_in_client

CHECKOUT = {'firstName': 'Анна', 'city': 'Тбилиси', 'address': 'Чавчавадзе 1'}


class RussianTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        mock.patch('shop.views.notify.send_async').start()
        self.addCleanup(mock.patch.stopall)

    def test_products_carry_russian_texts_and_fall_back_to_english_when_empty(self):
        belt = next(p for p in APIClient().get('/api/catalog/').json()['products'] if p['id'] == 'belt-classic')
        self.assertEqual(belt['name']['ru'], 'Классический кожаный ремень')
        self.assertTrue(belt['short']['ru'] and belt['details']['ru'] and belt['care']['ru'])
        Product.objects.filter(slug='keychain').update(name_ru='')
        fob = next(p for p in APIClient().get('/api/catalog/').json()['products'] if p['id'] == 'keychain')
        self.assertNotIn('ru', fob['name'])               # the site then shows the English name
        config = APIClient().get('/api/catalog/').json()['config']
        self.assertEqual(config['categories'][0]['ru'], 'Ремни')

    def test_seed_fills_only_empty_russian_texts(self):
        Product.objects.filter(slug='belt-classic').update(name_ru='', short_ru='Мой текст')
        call_command('seed_catalog', verbosity=0)
        belt = Product.objects.get(slug='belt-classic')
        self.assertEqual(belt.name_ru, 'Классический кожаный ремень')   # was empty → filled
        self.assertEqual(belt.short_ru, 'Мой текст')                       # your own text stays

    def test_russian_order_gets_russian_sms_in_latin_letters(self):
        api = signed_in_client('+995555000333')
        on = {**settings.SMS, 'PROVIDER': 'smsoffice', 'SMSOFFICE_KEY': 'k', 'LATIN': True, 'SYNC': True,
              'EVENTS': ['created', 'confirmed', 'shipped']}
        with override_settings(SMS=on), mock.patch('shop.sms.requests.post') as post:
            post.return_value.json.return_value = {'Success': True}
            post.return_value.headers = {'content-type': 'application/json'}
            with self.captureOnCommitCallbacks(execute=True):
                res = api.post('/api/orders/', {'customer': CHECKOUT, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'lang': 'ru',
                                                'paymentMethod': 'cod', 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
            self.assertEqual(res.status_code, 201, res.content)
            text = post.call_args.kwargs['data']['content']
        number = res.json()['order']['number']
        self.assertEqual(Order.objects.get(number=number).lang, 'ru')
        self.assertTrue(text.startswith(f'Triada: zakaz {number} poluchen (18 GEL).'), text)
        self.assertEqual(res.json()['order']['items'][0]['name']['ru'], 'Кожаный брелок')

    def test_transliteration_and_shipped_text_fit_one_sms(self):
        self.assertEqual(sms.transliterate('Заказ подтверждён, Щука ёж'), 'Zakaz podtverzhdyon, Shchuka yozh')
        order = Order(number='TR-261118-ABCD', lang='ru', total=18, shipping_method='tbilisi', courier_name='Fast Courier',
                      courier_phone='+995 32 2 00 00 00', tracking_code='AB123456789')
        text = sms.render(order, 'shipped')
        self.assertLessEqual(len(text), 160, text)
        self.assertIn('otpravlen', text)
        self.assertIn('+995 32 2 00 00 00', text)

    def test_sign_in_code_in_russian(self):
        on = {**settings.SMS, 'PROVIDER': 'smsoffice', 'SMSOFFICE_KEY': 'k', 'LATIN': True}
        with override_settings(SMS=on), mock.patch('shop.sms.requests.post') as post:
            post.return_value.json.return_value = {'Success': True}
            post.return_value.headers = {'content-type': 'application/json'}
            res = APIClient().post('/api/auth/code/', {'phone': '599112233', 'lang': 'ru'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertTrue(post.call_args.kwargs['data']['content'].startswith('Triada: kod dlya vkhoda '))
