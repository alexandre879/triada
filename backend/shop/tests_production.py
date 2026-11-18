"""Production features: product photos, link previews + CSP, health check, SMS."""
import shutil
import tempfile
from io import BytesIO
from pathlib import Path
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from PIL import Image
from rest_framework.test import APIClient

from .testing import signed_in_client

from . import sms
from .models import Order, Product, ProductImage

CUSTOMER = {'firstName': 'ნიკა', 'phone': '555 12 34 56', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}


def jpeg(width=3000, height=2000, exif_rotate=False) -> SimpleUploadedFile:
    img = Image.new('RGB', (width, height), (140, 75, 34))
    out = BytesIO()
    if exif_rotate:  # EXIF orientation 6 = rotate 90° (typical portrait phone photo)
        exif = Image.Exif()
        exif[0x0112] = 6
        img.save(out, 'JPEG', exif=exif)
    else:
        img.save(out, 'JPEG')
    return SimpleUploadedFile('IMG_1234.JPG', out.getvalue(), content_type='image/jpeg')


class PhotoTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        self.media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.media, ignore_errors=True)
        override = override_settings(MEDIA_ROOT=self.media)
        override.enable()
        self.addCleanup(override.disable)

    def test_upload_is_resized_converted_and_thumbnailed(self):
        belt = Product.objects.get(slug='belt-classic')
        photo = ProductImage.objects.create(product=belt, image=jpeg(), color='black', alt='შავი ქამარი')
        self.assertTrue(photo.image.name.endswith('.webp'))
        self.assertTrue(photo.thumb.name.endswith('-thumb.webp'))
        self.assertEqual((photo.width, photo.height), (1600, 1067))
        with Image.open(photo.thumb.path) as t:
            self.assertEqual(max(t.size), 600)
            self.assertEqual(t.format, 'WEBP')

    def test_phone_photo_rotation_is_applied(self):
        photo = ProductImage.objects.create(product=Product.objects.first(), image=jpeg(3000, 2000, exif_rotate=True))
        self.assertEqual((photo.width, photo.height), (1067, 1600))  # portrait after EXIF transpose

    def test_api_lists_photos_and_media_is_served(self):
        belt = Product.objects.get(slug='belt-classic')
        ProductImage.objects.create(product=belt, image=jpeg(), color='black')
        data = signed_in_client().get('/api/products/belt-classic/').json()
        self.assertEqual(len(data['images']), 1)
        img = data['images'][0]
        self.assertTrue(img['url'].startswith('/media/products/belt-classic/'))
        self.assertEqual(img['color'], 'black')
        res = self.client.get(img['thumb'])
        self.assertEqual(res.status_code, 200)
        self.assertIn('immutable', res['Cache-Control'])

    def test_admin_upload_and_delete_cleans_files(self):
        staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')
        self.client.force_login(staff)
        belt = Product.objects.get(slug='belt-classic')
        self.assertEqual(self.client.get(f'/{settings.ADMIN_URL}shop/product/{belt.pk}/change/').status_code, 200)
        photo = ProductImage.objects.create(product=belt, image=jpeg())
        files = [Path(photo.image.path), Path(photo.thumb.path)]
        self.assertTrue(all(f.exists() for f in files))
        self.assertContains(self.client.get(f'/{settings.ADMIN_URL}shop/product/'), photo.thumb.url)
        photo.delete()
        self.assertFalse(any(f.exists() for f in files))


class StorefrontHtmlTests(TestCase):
    """Link previews (TikTok / Facebook / WhatsApp read these without running JavaScript) and CSP."""

    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        dist = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, dist, ignore_errors=True)
        Path(dist, 'index.html').write_text(
            '<!doctype html><html><head><title>Triada</title><meta name="description" content="x">'
            '<meta property="og:image" content="/img/tt-wallets.jpg"></head><body><div id="root"></div></body></html>',
            encoding='utf-8')
        override = override_settings(FRONTEND_DIST=Path(dist))
        override.enable()
        self.addCleanup(override.disable)

    def test_product_page_has_its_own_preview(self):
        res = self.client.get('/product/belt-classic')
        html = res.content.decode()
        self.assertIn('<title>კლასიკური ტყავის ქამარი — 25 ₾ — ტრიადა • Triad</title>', html)
        self.assertIn('<meta property="og:type" content="product">', html)
        self.assertIn('<meta property="og:image" content="http://testserver/img/tt-green-belts.jpg">', html)
        self.assertIn('<link rel="canonical" href="http://testserver/product/belt-classic">', html)
        self.assertEqual(html.count('og:image'), 1)  # the template's default tag was replaced
        self.assertIn("script-src 'self'", res['Content-Security-Policy'])
        self.assertIn("font-src 'self';", res['Content-Security-Policy'])  # fonts are self-hosted, no third parties

    def test_category_and_static_pages(self):
        self.assertIn('<title>ნარდი — ტრიადა • Triad</title>', self.client.get('/shop/nardi').content.decode())
        self.assertIn('<title>დახმარება — ტრიადა • Triad</title>', self.client.get('/help').content.decode())
        unknown = self.client.get('/product/does-not-exist').content.decode()
        self.assertIn('og-default.jpg', unknown)

    def test_values_are_escaped(self):
        Product.objects.filter(slug='belt-classic').update(name_ka='<script>x</script>')
        html = self.client.get('/product/belt-classic').content.decode()
        self.assertNotIn('<script>x</script>', html)
        self.assertIn('&lt;script&gt;', html)

    def test_health_checks_the_database(self):
        self.assertEqual(self.client.get('/api/health/').json(), {'ok': True, 'db': True})


SMS_ON = {'PROVIDER': 'smsoffice', 'SENDER': 'TRIADA', 'LATIN': True,
          'EVENTS': ['created', 'confirmed', 'shipped', 'cancelled'],
          'SMSOFFICE_KEY': 'k', 'GOSMS_KEY': 'g', 'TWILIO_ACCOUNT_SID': 'AC1', 'TWILIO_AUTH_TOKEN': 't', 'SYNC': True}


class FakeResponse:
    def __init__(self, status=200, body=None):
        self.status_code, self._body, self.headers, self.text = status, body or {'Success': True}, {'content-type': 'application/json'}, ''

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(self.status_code)

    def json(self):
        return self._body


@override_settings(SMS=SMS_ON, PAYMENTS={'PROVIDERS': [], 'TEST_MODE': True, 'SITE_URL': 'https://triada.ge', 'BOG': {}, 'TBC': {}})
class SmsTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()
        self.get = mock.patch('shop.sms.requests.get', return_value=FakeResponse()).start()
        self.post = mock.patch('shop.sms.requests.post', return_value=FakeResponse(201)).start()
        self.addCleanup(mock.patch.stopall)

    def place(self, payment='cod', provider=''):
        with self.captureOnCommitCallbacks(execute=True):
            res = self.api.post('/api/orders/', {'customer': CUSTOMER, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': payment,
                                                 'paymentProvider': provider, 'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()['order']

    def test_latin_transliteration(self):
        self.assertEqual(sms.transliterate('ტრიადა: შეკვეთა მიღებულია (17 ₾)'), 'triada: shekveta mighebulia (17 GEL)')

    def test_new_order_sends_one_short_latin_sms(self):
        order = self.place()
        self.assertEqual(self.post.call_count, 1)
        params = self.post.call_args.kwargs['data']             # POST, form-encoded (smsoffice.ge API v2)
        self.assertEqual(self.post.call_args.args[0], 'https://smsoffice.ge/api/v2/send/')
        self.assertEqual((params['destination'], params['sender'], params['key'], params['urgent']), ('995555123456', 'TRIADA', 'k', 'true'))
        sms_row = Order.objects.get(number=order['number']).sms.get()
        self.assertEqual((params['reference'], sms_row.status, sms_row.event), (sms_row.reference, 'sent', 'created'))
        self.assertEqual(params['content'], f"triada: shekveta {order['number']} mighebulia (18 GEL). statuss nakhavt ak: triada.ge/order/{order['number']}")
        self.assertLessEqual(len(params['content']), 160)

    def test_every_step_sends_an_sms_and_the_courier_one_says_who_and_how_to_call(self):
        order = Order.objects.get(number=self.place()['number'])
        self.post.reset_mock()
        sent = []
        courier = {'NAME': 'კურიერი.ჯი', 'PHONE': '032 2 00 00 00', 'TRACKING_URL': 'https://courier.example/t?c={code}'}
        with mock.patch.dict(settings.SHOP, {'COURIER': courier}):
            for status in ['confirmed', 'shipped']:
                if status == 'shipped':
                    order.tracking_code = 'CG123456'
                with self.captureOnCommitCallbacks(execute=True):
                    order.status = status
                    order.save()
                sent.append(self.post.call_args.kwargs['data']['content'])
        self.assertEqual(len(sent), 2)                       # with "received" at checkout: three SMS per order
        self.assertIn('dadasturebulia', sent[0])
        shipped = sent[1]
        self.assertIn('gamogzavnilia', shipped)                # courier name dropped: the hotline is more useful in 160 chars
        self.assertIn('CG123456', shipped)
        self.assertIn('kurieris tskheli khazi: 032 2 00 00 00', shipped)
        self.assertLessEqual(len(shipped), 160)              # one SMS
        with mock.patch.dict(settings.SHOP, {'COURIER': courier}):
            public = self.api.get(f'/api/orders/{order.number}/', {'phone': '555123456'}).json()['order']['courier']
        self.assertEqual(public, {'name': 'კურიერი.ჯი', 'phone': '032 2 00 00 00', 'trackingCode': 'CG123456',
                                  'trackingUrl': 'https://courier.example/t?c=CG123456'})

    def test_card_orders_get_the_sms_once_paid(self):
        order = self.place('card', 'test')
        self.assertEqual(self.post.call_count, 0)
        redirect = self.api.post(f"/api/orders/{order['number']}/pay/", {'phone': '555123456'}, format='json').json()['redirectUrl']
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post(redirect.replace('https://triada.ge', ''), {'result': 'paid'})
        self.assertEqual(self.post.call_count, 1)

    @override_settings(SMS={**SMS_ON, 'PROVIDER': 'twilio'})
    def test_twilio_request(self):
        self.place()
        args, kwargs = self.post.call_args
        self.assertEqual(args[0], 'https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json')
        self.assertEqual(kwargs['auth'], ('AC1', 't'))
        self.assertEqual((kwargs['data']['To'], kwargs['data']['From']), ('+995555123456', 'TRIADA'))

    @override_settings(SMS={**SMS_ON, 'PROVIDER': 'gosms'})
    def test_gosms_request(self):
        self.place()
        self.assertEqual(self.get.call_args.args[0], 'https://api.gosms.ge/api/sendsms')
        self.assertEqual(self.get.call_args.kwargs['params']['to'], '995555123456')

    @override_settings(SMS={**SMS_ON, 'PROVIDER': ''})
    def test_off_without_a_provider(self):
        self.place()
        self.assertEqual(self.get.call_count + self.post.call_count, 0)

    def test_provider_failure_never_breaks_the_order(self):
        self.post.return_value = FakeResponse(500)
        order = self.place()  # still 201
        self.assertEqual(Order.objects.get(number=order['number']).sms.get().status, 'failed')
