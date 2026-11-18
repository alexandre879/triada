"""Reviews: only verified buyers (delivered order with the product), one per product, moderation, ratings in the catalogue."""
from unittest import mock

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from . import sms
from .models import Customer, Order, Review
from .testing import signed_in_client

CHECKOUT = {'firstName': 'ნიკა', 'lastName': 'ბერიძე', 'city': 'თბილისი', 'address': 'ჭავჭავაძის 1'}


class ReviewTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command('seed_catalog', verbosity=0)

    def setUp(self):
        cache.clear()
        self.api = signed_in_client()
        patcher = mock.patch('shop.reviews.notify.send_async')
        self.telegram = patcher.start()
        self.addCleanup(patcher.stop)

    def buy(self, api=None, product='keychain', color='red', status=Order.Status.SHIPPED):
        res = (api or self.api).post('/api/orders/', {'customer': CHECKOUT, 'acceptTerms': True, 'shippingMethod': 'tbilisi', 'paymentMethod': 'cod',
                                                      'items': [{'id': product, 'color': color}]}, format='json')
        self.assertEqual(res.status_code, 201, res.content)
        order = Order.objects.get(number=res.json()['order']['number'])
        order.status = status
        order.save()
        return order

    def review(self, rating=5, text='ძალიან კარგი ხარისხი', product='keychain', api=None):
        return (api or self.api).post(f'/api/products/{product}/reviews/', {'rating': rating, 'text': text}, format='json')

    def test_only_customers_who_received_the_product_can_review(self):
        self.assertEqual(APIClient().post('/api/products/keychain/reviews/', {'rating': 5}, format='json').status_code, 401)
        self.assertEqual(self.review().json(), {'error': 'not_eligible'})                 # never bought it
        self.buy(status=Order.Status.CONFIRMED)
        self.assertEqual(self.review().status_code, 403)                                   # not shipped yet
        self.buy(product='cardholder', color='navy')
        self.assertEqual(self.review().status_code, 403)                                   # shipped, but another product
        self.buy()
        res = self.review()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()['summary']['avg'], 5.0)
        self.assertEqual(res.json()['review']['color'], 'red')                             # what they bought
        self.telegram.assert_called_once()

    def test_one_review_per_customer_which_they_can_edit_or_delete(self):
        self.buy()
        self.review(5)
        res = self.review(3, 'შეცვლილი აზრი')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Review.objects.count(), 1)
        self.assertEqual(Review.objects.get().rating, 3)
        mine = self.api.get('/api/products/keychain/reviews/').json()['mine']
        self.assertEqual((mine['eligible'], mine['review']['text']), (True, 'შეცვლილი აზრი'))
        self.api.delete('/api/products/keychain/reviews/')
        self.assertFalse(Review.objects.exists())

    def test_public_list_shows_first_name_and_initial_never_the_phone(self):
        self.buy()
        self.review()
        body = APIClient().get('/api/products/keychain/reviews/').json()
        self.assertNotIn('mine', body)
        review = body['reviews'][0]
        self.assertEqual(review['author'], 'ნიკა ბ.')
        self.assertNotIn('555', str(body))
        self.assertEqual(body['summary'], {'avg': 5.0, 'count': 1, 'stars': {'5': 1, '4': 0, '3': 0, '2': 0, '1': 0}})

    def test_ratings_appear_in_the_catalogue_and_hidden_reviews_do_not_count(self):
        self.buy()
        self.review(4)
        other = signed_in_client('+995599001122')
        self.buy(api=other)
        self.review(2, api=other)
        product = next(p for p in APIClient().get('/api/catalog/').json()['products'] if p['id'] == 'keychain')
        self.assertEqual(product['rating'], {'avg': 3.0, 'count': 2})
        Review.objects.filter(rating=2).update(is_published=False)
        product = APIClient().get('/api/products/keychain/').json()
        self.assertEqual(product['rating'], {'avg': 4.0, 'count': 1})
        self.assertEqual(len(APIClient().get('/api/products/keychain/reviews/').json()['reviews']), 1)
        untouched = next(p for p in APIClient().get('/api/catalog/').json()['products'] if p['id'] == 'cardholder')
        self.assertEqual(untouched['rating'], {'avg': None, 'count': 0})

    def test_validation(self):
        self.buy()
        for bad in [0, 6, 'x']:
            self.assertEqual(self.review(bad).json()['fields'], {'rating': 'invalid'})
        self.assertEqual(self.review(5, 'x' * 1001).json()['fields'], {'text': 'too_long'})

    def test_products_waiting_for_a_review(self):
        self.buy()
        self.buy(product='cardholder', color='navy')
        self.buy(product='wallet-bifold', color='black', status=Order.Status.CONFIRMED)
        waiting = self.api.get('/api/account/reviewable/').json()['items']
        self.assertEqual(sorted(i['productId'] for i in waiting), ['cardholder', 'keychain'])
        self.review()
        self.assertEqual([i['productId'] for i in self.api.get('/api/account/reviewable/').json()['items']], ['cardholder'])

    def test_pagination(self):
        product = 'keychain'
        for n in range(12):
            api = signed_in_client(f'+99559900{n:04d}')
            self.buy(api=api)
            self.review(5, f'review {n}', product, api=api)
        first = APIClient().get(f'/api/products/{product}/reviews/').json()
        second = APIClient().get(f'/api/products/{product}/reviews/', {'page': 2}).json()
        self.assertEqual((len(first['reviews']), first['more'], len(second['reviews']), second['more']), (10, True, 2, False))

    def test_admin_can_hide_and_reply(self):
        self.buy()
        self.review(1, 'ცუდი')
        staff = get_user_model().objects.create_superuser('owner', 'o@example.com', 'pass-12345!')
        self.client.force_login(staff)
        self.assertContains(self.client.get(f'/{settings.ADMIN_URL}shop/review/'), 'ცუდი')
        self.assertContains(self.client.get(f'/{settings.ADMIN_URL}'), '1 დაბალი, უპასუხო')  # dashboard flags it
        from .dashboard import reviews_badge
        self.assertEqual(reviews_badge(None), 1)
        review = Review.objects.get()
        self.client.post(f'/{settings.ADMIN_URL}shop/review/', {'action': 'hide', '_selected_action': [review.pk]})
        self.assertFalse(Review.objects.get().is_published)
        Review.objects.update(is_published=True, reply='გმადლობთ, დაგიკავშირდებით!')
        self.assertEqual(APIClient().get('/api/products/keychain/reviews/').json()['reviews'][0]['reply'], 'გმადლობთ, დაგიკავშირდებით!')
        self.assertIsNone(reviews_badge(None))  # answered → no longer waiting

    @override_settings(PAYMENTS={**settings.PAYMENTS, 'SITE_URL': 'https://triada.ge'}, SMS={**settings.SMS, 'LATIN': True})
    def test_shipped_sms_links_to_the_order(self):
        order = self.buy()
        text = sms.render(order, 'shipped')
        self.assertIn(f'triada.ge/order/{order.number}', text)
        self.assertIn('gamogzavnilia', text)
        self.assertLessEqual(len(text), 160)
        self.assertTrue(Customer.objects.exists())
