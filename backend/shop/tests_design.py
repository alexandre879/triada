""""Your own design": customers send pictures + a description; the workshop prices it; the customer confirms on a private
link and it becomes a normal order. Uploads are checked; a wrong link shows nothing; nothing is ordered twice."""
import io
import shutil
import tempfile
from decimal import Decimal
from unittest import mock

from django.contrib.auth.models import User
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from . import sms
from .models import DesignRequest, Order, Product
from .tests_paypal import PAYMENTS as PAYPAL_ON

FORM = {'description': 'ჩვენი კომპანიის ლოგო ქამრის ბალთის გვერდით, ოქროსფერი ძაფით', 'firstName': 'ნინო',
        'lastName': 'ბერიძე', 'phone': '599 12 34 56', 'email': 'nino@example.com', 'city': 'თბილისი', 'rights': 'true'}


def png(name='logo.png', size=(800, 600), color=(200, 30, 40)):
    buf = io.BytesIO()
    Image.new('RGB', size, color).save(buf, 'PNG')
    return SimpleUploadedFile(name, buf.getvalue(), content_type='image/png')


class DesignTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, media, ignore_errors=True)
        for o in (override_settings(MEDIA_ROOT=media), override_settings(PAYMENTS={**PAYPAL_ON, 'PAYPAL': {**PAYPAL_ON['PAYPAL'], 'CLIENT_ID': ''}})):
            o.enable()
            self.addCleanup(o.disable)
        self.telegram = mock.patch('shop.notify.send_async').start()
        self.sms_design = mock.patch('shop.sms.notify_design').start()
        mock.patch('shop.sms.notify').start()
        self.addCleanup(mock.patch.stopall)
        self.api = APIClient()

    def send(self, images=(), **extra):
        data = {**FORM, 'product': 'belt-classic', 'color': 'black', 'qty': 2, **extra}
        if images:
            data['images'] = list(images)
        return self.api.post('/api/design/', data, format='multipart')

    def make(self, **extra):
        res = self.send(images=[png()], **extra)
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()

    def quote(self, number, price='45.50', days=5):
        dr = DesignRequest.objects.get(number=number)
        dr.quote_price, dr.make_days, dr.quote_note = Decimal(price), days, 'ლოგოს ამოვქარგავთ ოქროსფერი ძაფით'
        with self.captureOnCommitCallbacks(execute=True):
            dr.save()
        return dr

    def accept(self, made, **extra):
        body = {'k': made['token'], 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod', 'city': 'თბილისი',
                'address': 'ჭავჭავაძის 1', 'acceptTerms': True, **extra}
        return self.api.post(f"/api/design/{made['number']}/accept/", body, format='json')

    # ------------------------------------------------------------ sending a design
    def test_request_with_pictures(self):
        with self.captureOnCommitCallbacks(execute=True):
            res = self.send(images=[png(), png('sketch.jpg', color=(10, 90, 200))])
        self.assertEqual(res.status_code, 201, res.content)
        body = res.json()
        self.assertRegex(body['number'], r'^D-\d{6}-[A-Z2-9]{4}$')
        dr = DesignRequest.objects.get(number=body['number'])
        self.assertEqual((dr.status, dr.qty, dr.color, dr.phone, dr.product.slug), ('new', 2, 'black', '+995599123456', 'belt-classic'))
        self.assertEqual(dr.images.count(), 2)
        self.assertTrue(all(i.image.name.endswith('.webp') and i.thumb for i in dr.images.all()))
        self.assertEqual(len(body['request']['images']), 2)
        self.assertIsNone(body['request']['quote'])
        self.assertIn(body['number'], self.telegram.call_args.args[0])  # the workshop is told on Telegram

    def test_pictures_are_optional_and_other_items_allowed(self):
        res = self.send(product='other', color='black')
        self.assertEqual(res.status_code, 201, res.content)
        dr = DesignRequest.objects.get(number=res.json()['number'])
        self.assertIsNone(dr.product)
        self.assertEqual(dr.color, '')  # a colour only makes sense for a chosen item

    def test_checks(self):
        cases = {
            'description': ({'description': ''}, 'required'),
            'rights': ({'rights': 'false'}, 'required'),
            'phone': ({'phone': '12'}, 'invalid'),
            'product': ({'product': 'no-such-thing'}, 'invalid'),
        }
        for field, (extra, code) in cases.items():
            res = self.send(**extra)
            self.assertEqual(res.status_code, 400, field)
            self.assertEqual(res.json()['fields'].get(field), code, (field, res.json()))
        self.assertEqual(self.send(images=[png(f'{i}.png') for i in range(4)]).json()['fields']['images'], 'too_many')
        fake = SimpleUploadedFile('logo.png', b'this is not a picture', content_type='image/png')
        self.assertEqual(self.send(images=[fake]).json()['fields']['images'], 'invalid_type')
        pdf = SimpleUploadedFile('logo.exe', png().read(), content_type='application/octet-stream')
        self.assertEqual(self.send(images=[pdf]).json()['fields']['images'], 'invalid_type')
        with override_settings(MAX_IMAGE_UPLOAD_MB=0):
            self.assertEqual(self.send(images=[png()]).json()['fields']['images'], 'too_large')
        self.assertEqual(DesignRequest.objects.count(), 0)

    def test_colour_must_belong_to_the_item(self):
        made = self.make(color='lavender')  # the classic belt has no lavender
        self.assertEqual(DesignRequest.objects.get(number=made['number']).color, '')

    def test_the_private_link(self):
        made = self.make()
        ok = self.api.get(f"/api/design/{made['number']}/", {'k': made['token']})
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()['request']['status'], 'new')
        for k in ('', 'wrong-token', made['token'][:-1] + 'x'):
            self.assertEqual(self.api.get(f"/api/design/{made['number']}/", {'k': k}).status_code, 404)

    def test_too_many_requests(self):
        from rest_framework.throttling import ScopedRateThrottle
        with mock.patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'design': '2/hour'}):
            codes = [self.send().status_code for _ in range(3)]
        self.assertEqual(codes, [201, 201, 429])

    # ------------------------------------------------------------ the workshop's price
    def test_price_tells_the_customer(self):
        made = self.make()
        dr = self.quote(made['number'])
        self.assertEqual(dr.status, 'quoted')
        self.assertIsNotNone(dr.quoted_at)
        self.sms_design.assert_called_once()
        quote = self.api.get(f"/api/design/{made['number']}/", {'k': made['token']}).json()['request']['quote']
        self.assertEqual(quote, {'price': '45.50', 'total': '91.00', 'makeDays': 5, 'note': 'ლოგოს ამოვქარგავთ ოქროსფერი ძაფით'})

    @override_settings(PAYMENTS={**PAYPAL_ON, 'SITE_URL': 'https://triadasell.com'})
    def test_sms_text_fits_one_message(self):
        dr = DesignRequest.objects.get(number=self.make()['number'])
        dr.quote_price = Decimal('145')
        for lang in ('ka', 'en', 'ru'):
            dr.lang = lang
            text = sms.design_text(dr)
            self.assertIn(dr.link, text)
            self.assertIn('145', text)
            self.assertLessEqual(len(text), 160, (lang, len(text), text))

    # ------------------------------------------------------------ confirming → an order
    def test_confirm_makes_an_order(self):
        made = self.make()
        self.assertEqual(self.accept(made).json(), {'error': 'not_quoted'})  # no price yet
        self.quote(made['number'])
        with self.captureOnCommitCallbacks(execute=True):
            res = self.accept(made, note='დარეკეთ მოსვლამდე')
        self.assertEqual(res.status_code, 201, res.content)
        o = res.json()['order']
        self.assertEqual((float(o['subtotal']), float(o['shipping']), float(o['total'])), (91.0, 6.0, 97.0))
        self.assertEqual((o['status'], o['paymentMethod'], o['phone']), ('new', 'cod', '+995599123456'))
        self.assertEqual(len(o['items']), 1)
        self.assertEqual(o['items'][0]['name']['ka'], 'შენი დიზაინი — კლასიკური ტყავის ქამარი')
        self.assertEqual((o['items'][0]['qty'], float(o['items'][0]['unitPrice'])), (2, 45.5))
        order = Order.objects.get(number=o['number'])
        self.assertIn(made['number'], order.note)
        self.assertIsNotNone(order.terms_accepted_at)
        dr = DesignRequest.objects.get(number=made['number'])
        self.assertEqual((dr.status, dr.order), ('accepted', order))
        self.assertEqual(self.api.get(f"/api/design/{made['number']}/", {'k': made['token']}).json()['request']['order'], o['number'])
        self.assertEqual(self.accept(made).json(), {'error': 'closed'})  # never ordered twice
        self.assertEqual(Order.objects.count(), 1)

    def test_confirm_checks(self):
        made = self.make()
        self.quote(made['number'])
        self.assertEqual(self.accept(made, acceptTerms=False).json()['fields'], {'acceptTerms': 'required'})
        self.assertEqual(self.accept(made, address='').json()['fields'], {'address': 'required'})
        self.assertEqual(self.accept(made, paymentMethod='transfer').json()['fields'], {'paymentMethod': 'invalid'})
        self.assertEqual(self.accept(made, k='wrong').status_code, 404)
        pickup = self.accept(made, shippingMethod='pickup', city='', address='')
        self.assertEqual(pickup.status_code, 201, pickup.content)
        self.assertEqual(float(pickup.json()['order']['shipping']), 0.0)

    def test_delivery_pin_on_the_map(self):
        made = self.make()
        self.quote(made['number'])
        self.assertEqual(self.accept(made, lat=55.75, lng=37.62).json()['fields'], {'location': 'invalid'})  # not in Georgia
        res = self.accept(made, lat=41.7151, lng=44.8271)
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()['order']['location'], {'lat': 41.7151, 'lng': 44.8271})
        order = Order.objects.get(number=res.json()['order']['number'])
        self.assertIn('google.com/maps', order.map_url)  # the courier's link

    def test_request_form_location(self):
        made = self.make(address='ზაირა არსენიშვილის ქუჩა', lat='41.7225', lng='44.7925')
        r = self.api.get(f"/api/design/{made['number']}/", {'k': made['token']}).json()['request']
        self.assertEqual((r['address'], r['location']), ('ზაირა არსენიშვილის ქუჩა', {'lat': 41.7225, 'lng': 44.7925}))
        self.assertEqual(self.send(lat='55.75', lng='37.62').json()['fields'], {'location': 'invalid'})  # not in Georgia

    def test_pickup_ignores_the_pin(self):
        made = self.make()
        self.quote(made['number'])
        res = self.accept(made, shippingMethod='pickup', city='', address='', lat=41.7151, lng=44.8271)
        self.assertIsNone(res.json()['order']['location'])

    @override_settings(PAYMENTS={**PAYPAL_ON, 'TEST_MODE': False})
    def test_confirm_with_paypal(self):
        with mock.patch('shop.payments.rates.requests.get') as nbg:
            nbg.return_value.json.return_value = [{'currencies': [{'code': 'USD', 'quantity': 1, 'rate': 2.6}]}]
            nbg.return_value.raise_for_status.return_value = None
            made = self.make()
            self.quote(made['number'])
            res = self.accept(made, paymentMethod='card', paymentProvider='paypal')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual((res.json()['order']['paymentMethod'], res.json()['order']['paymentProvider']), ('card', 'paypal'))

    def test_decline(self):
        made = self.make()
        self.quote(made['number'])
        res = self.api.post(f"/api/design/{made['number']}/decline/", {'k': made['token']}, format='json')
        self.assertEqual(res.json()['request']['status'], 'declined')
        self.assertEqual(self.accept(made).json(), {'error': 'closed'})
        self.assertEqual(self.api.post(f"/api/design/{made['number']}/decline/", {'k': 'nope'}, format='json').status_code, 404)

    # ------------------------------------------------------------ the admin
    def test_admin_page(self):
        made = self.make()
        admin = APIClient()
        admin.force_login(User.objects.create_superuser('boss', '', 'pw-for-tests-only'))
        listing = admin.get('/admin/shop/designrequest/')
        self.assertContains(listing, made['number'])
        dr = DesignRequest.objects.get(number=made['number'])
        page = admin.get(f'/admin/shop/designrequest/{dr.pk}/change/')
        self.assertContains(page, dr.images.first().thumb.url)          # the customer's picture
        self.assertContains(page, 'ჯერ ჩაწერეთ ფასი')                    # no WhatsApp button before a price
        self.quote(made['number'])
        page = admin.get(f'/admin/shop/designrequest/{dr.pk}/change/')
        self.assertContains(page, 'https://wa.me/995599123456?text=')   # sends the price + link to the customer
        self.assertContains(page, made['token'])
        self.assertEqual(admin.get('/admin/').status_code, 200)         # sidebar with the badge
