"""The shop's requirements: Terms accepted at checkout, unique product codes, courier details for the customer,
review videos (approved before they're shown) and videos that play on iPhones (byte ranges)."""
import shutil
import tempfile
from unittest import mock

from django.conf import settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Order, Product, Review
from .testing import signed_in_client

CHECKOUT = {'firstName': 'ნიკა', 'lastName': 'ბერიძე', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}
GUEST = {**CHECKOUT, 'phone': '555123456'}
MP4 = b'\x00\x00\x00\x18ftypmp42' + b'\x00' * 2000          # the start of a real MP4 file
COURIER = {'NAME': 'Fast Courier', 'PHONE': '+995 32 200 00 00', 'TRACKING_URL': 'https://track.example/{code}'}


class Base(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()
        for target in ('shop.views.notify.send_async', 'shop.reviews.notify.send_async'):
            mock.patch(target).start()
        self.addCleanup(mock.patch.stopall)

    def order(self, accept=True, shipping='tbilisi', api=None, product='keychain', color='red'):
        body = {'customer': CHECKOUT, 'shippingMethod': shipping, 'paymentMethod': 'cod', 'items': [{'id': product, 'color': color}]}
        if accept is not None:
            body['acceptTerms'] = accept
        return (api or self.api).post('/api/orders/', body, format='json')


class TermsTests(Base):
    def test_no_order_without_accepting_the_terms(self):
        for accept in (None, False, 'no'):
            res = self.order(accept=accept)
            self.assertEqual(res.status_code, 400, accept)
            self.assertEqual(res.json()['fields'].get('acceptTerms'), 'required')
        self.assertEqual(Order.objects.count(), 0)

    def test_acceptance_is_recorded_on_the_order(self):
        number = self.order().json()['order']['number']
        order = Order.objects.get(number=number)
        self.assertIsNotNone(order.terms_accepted_at)
        self.assertEqual(order.terms_version, settings.SHOP['TERMS_VERSION'])
        self.assertEqual(APIClient().get('/api/catalog/').json()['config']['termsVersion'], settings.SHOP['TERMS_VERSION'])


class ProductCodeTests(Base):
    def test_every_product_has_a_unique_code_shown_everywhere(self):
        codes = list(Product.objects.values_list('code', flat=True))
        self.assertEqual(len(codes), len(set(codes)))
        self.assertTrue(all(c and c.split('-')[0] in ('BLT', 'WLT', 'ACC', 'NRD', 'BAG', 'SET') for c in codes), codes)
        belt = Product.objects.get(slug='belt-classic')
        self.assertTrue(belt.code.startswith('BLT-'))
        catalog = {p['id']: p['code'] for p in APIClient().get('/api/catalog/').json()['products']}
        self.assertEqual(catalog['belt-classic'], belt.code)
        item = self.order(product='keychain').json()['order']['items'][0]
        self.assertEqual(item['productCode'], Product.objects.get(slug='keychain').code)

    def test_new_products_get_the_next_code_automatically_and_keep_it(self):
        highest = max(int(c.split('-')[1]) for c in Product.objects.values_list('code', flat=True))
        p = Product.objects.create(slug='new-bag', category='bags', art='bag', name_ka='ჩანთა', name_en='Bag', price=90, colors=['black'])
        self.assertEqual(p.code, f'BAG-{highest + 1}')
        p.category = 'wallets'
        p.save()
        p.refresh_from_db()
        self.assertEqual(p.code, f'BAG-{highest + 1}')   # never changes


class CourierTests(Base):
    def test_shipped_orders_show_the_courier_and_its_hotline(self):
        number = self.order().json()['order']['number']
        order = Order.objects.get(number=number)
        lookup = lambda: self.api.get(f'/api/orders/{number}/').json()['order']['courier']  # noqa: E731
        self.assertIsNone(lookup())                                   # not with the courier yet
        with mock.patch.dict(settings.SHOP, {'COURIER': COURIER}):
            order.tracking_code = 'AB123'
            order.save(update_fields=['tracking_code'])
            order.status = Order.Status.SHIPPED
            order.save(update_fields=['status', 'updated_at'])        # how the admin's bulk "→ გზაშია" button saves
            order.refresh_from_db()
            self.assertEqual((order.courier_name, order.courier_phone), ('Fast Courier', '+995 32 200 00 00'))
            self.assertEqual(lookup(), {'name': 'Fast Courier', 'phone': '+995 32 200 00 00', 'trackingCode': 'AB123',
                                        'trackingUrl': 'https://track.example/AB123'})

    def test_pickup_orders_get_no_courier(self):
        api = signed_in_client('+995555000222')
        res = api.post('/api/orders/', {'customer': CHECKOUT, 'acceptTerms': True, 'shippingMethod': 'pickup', 'paymentMethod': 'cod',
                                        'items': [{'id': 'keychain', 'color': 'red'}]}, format='json')
        order = Order.objects.get(number=res.json()['order']['number'])
        with mock.patch.dict(settings.SHOP, {'COURIER': COURIER}):
            order.status = Order.Status.SHIPPED
            order.save()
        order.refresh_from_db()
        self.assertEqual(order.courier_name, '')


class ReviewVideoTests(Base):
    def setUp(self):
        super().setUp()
        self.media = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.media, True)
        override = override_settings(MEDIA_ROOT=self.media)
        override.enable()
        self.addCleanup(override.disable)
        order = Order.objects.get(number=self.order().json()['order']['number'])
        order.status = Order.Status.DELIVERED
        order.save()

    def post(self, video=None, **extra):
        data = {'rating': 5, 'text': 'ვიდეოთი', **extra}
        if video is not None:
            data['video'] = video
        return self.api.post('/api/products/keychain/reviews/', data, format='multipart')

    def test_a_buyer_adds_a_video_that_appears_after_approval(self):
        res = self.post(SimpleUploadedFile('clip.MP4', MP4, content_type='video/mp4'))
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()['review']['videoStatus'], 'pending')
        self.assertIsNone(res.json()['review']['video'])
        public = APIClient().get('/api/products/keychain/reviews/').json()['reviews'][0]
        self.assertIsNone(public['video'])                                   # not before approval
        Review.objects.update(video_approved=True)
        url = APIClient().get('/api/products/keychain/reviews/').json()['reviews'][0]['video']
        self.assertRegex(url, r'^/media/reviews/keychain/[0-9a-f]{16}\.mp4$')

        # served in pieces (iPhones need this to play a video)
        part = self.client.get(url, HTTP_RANGE='bytes=0-9')
        self.assertEqual(part.status_code, 206)
        self.assertEqual(part['Content-Range'], f'bytes 0-9/{len(MP4)}')
        self.assertEqual(b''.join(part.streaming_content), MP4[:10])
        self.assertEqual(part['Content-Type'], 'video/mp4')
        whole = self.client.get(url)
        self.assertEqual((whole.status_code, whole['Accept-Ranges']), (200, 'bytes'))
        self.assertEqual(self.client.get(url, HTTP_RANGE=f'bytes={len(MP4) + 5}-').status_code, 416)
        self.assertEqual(self.client.get('/media/../config/settings.py', HTTP_RANGE='bytes=0-9').status_code, 404)

    def test_a_new_video_replaces_the_old_one_and_needs_approval_again(self):
        first = self.post(SimpleUploadedFile('a.mp4', MP4))
        Review.objects.update(video_approved=True)
        old = Review.objects.get().video.path
        self.post(SimpleUploadedFile('b.webm', b'\x1a\x45\xdf\xa3' + b'\x00' * 100))
        review = Review.objects.get()
        self.assertFalse(review.video_approved)
        self.assertTrue(review.video.name.endswith('.webm'))
        import os
        self.assertFalse(os.path.exists(old))
        self.post(removeVideo='true')
        self.assertFalse(Review.objects.get().video)
        self.assertEqual(first.status_code, 201)

    def test_only_real_videos_within_the_size_limit(self):
        fake = self.post(SimpleUploadedFile('virus.mp4', b'MZ\x90\x00 not a video at all'))
        self.assertEqual((fake.status_code, fake.json()['fields']), (400, {'video': 'invalid_type'}))
        exe = self.post(SimpleUploadedFile('clip.exe', MP4))
        self.assertEqual(exe.json()['fields'], {'video': 'invalid_type'})
        with override_settings(MAX_VIDEO_UPLOAD_MB=0):
            big = self.post(SimpleUploadedFile('clip.mp4', MP4))
        self.assertEqual(big.json()['fields'], {'video': 'too_large'})
        self.assertEqual(Review.objects.count(), 0)

    def test_deleting_the_review_deletes_the_video(self):
        self.post(SimpleUploadedFile('a.mp4', MP4))
        path = Review.objects.get().video.path
        self.api.delete('/api/products/keychain/reviews/')
        import os
        self.assertFalse(os.path.exists(path))
