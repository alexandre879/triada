"""Product reviews — only from customers who received the product (a delivered order containing it).
A review may carry a video of the product; it appears on the site once the shop approves it in the admin."""
from django.db.models import Count, Prefetch
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import notify
from .auth import IsCustomer, current_customer
from .models import Order, OrderItem, Product, Review
from .serializers import ReviewInputSerializer, ReviewSerializer

PAGE = 10


def delivered_order(customer, product):
    """The customer's most recent delivered order containing this product (proof of purchase), or None."""
    return (Order.objects.filter(customer=customer, status=Order.Status.DELIVERED, items__product=product)
            .order_by('-created_at').first())


def summary(product) -> dict:
    published = product.reviews.filter(is_published=True)
    counts = dict(published.values_list('rating').annotate(n=Count('id')))
    total = sum(counts.values())
    avg = sum(r * n for r, n in counts.items()) / total if total else None
    return {'avg': round(avg, 1) if avg else None, 'count': total, 'stars': {str(r): counts.get(r, 0) for r in range(5, 0, -1)}}


def _reviews(queryset):
    return queryset.select_related('customer', 'order').prefetch_related(
        Prefetch('order__items', queryset=OrderItem.objects.only('id', 'order_id', 'product_id', 'color')))


class ProductReviewsView(APIView):
    """GET: summary + published reviews (?page=). POST: write or update your review (JSON, or multipart with a
    `video` file). DELETE: remove it."""
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.request.method != 'GET' else []

    throttle_scope = 'reviews'

    def get_permissions(self):
        return [IsCustomer()] if self.request.method != 'GET' else []

    def get(self, request, slug):
        product = get_object_or_404(Product, slug=slug, is_active=True)
        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except ValueError:
            page = 1
        published = _reviews(product.reviews.filter(is_published=True))
        chunk = list(published[(page - 1) * PAGE: page * PAGE + 1])
        body = {'summary': summary(product), 'reviews': ReviewSerializer(chunk[:PAGE], many=True).data, 'more': len(chunk) > PAGE}
        customer = current_customer(request)
        if customer:
            mine = _reviews(product.reviews.filter(customer=customer)).first()
            body['mine'] = {'eligible': bool(mine or delivered_order(customer, product)),
                            'review': ReviewSerializer(mine, context={'own': True}).data if mine else None}
        return Response(body)

    def post(self, request, slug):
        product = get_object_or_404(Product, slug=slug, is_active=True)
        order = delivered_order(request.user, product)
        existing = product.reviews.filter(customer=request.user).first()
        if not order and not existing:
            return Response({'error': 'not_eligible'}, status=status.HTTP_403_FORBIDDEN)
        data = ReviewInputSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        fields = {k: data.validated_data[k] for k in ('rating', 'text', 'lang')}
        video, remove_video = data.validated_data.get('video'), data.validated_data['removeVideo']
        review, created = Review.objects.update_or_create(
            product=product, customer=request.user, defaults={**fields, 'order': order or (existing and existing.order)})
        if video or remove_video:
            if review.video:
                review.video.delete(save=False)   # one video per review: a new one replaces the old file
            if video:
                review.video.save(video.name, video, save=False)
            review.video_approved = False         # every new video is looked at before it's shown
            review.save(update_fields=['video', 'video_approved'])
        if created or video:
            stars = '★' * review.rating + '☆' * (5 - review.rating)
            notify.send_async(f'{stars} <b>{"ახალი შეფასება" if created else "შეფასება განახლდა"}</b> — {notify.escape(product.name_ka)}'
                              + (f'\n«{notify.escape(review.text[:300])}»' if review.text else '')
                              + ('\n🎬 ვიდეო ელოდება დამტკიცებას (ადმინი → შეფასებები)' if video else ''))
        review = _reviews(Review.objects.filter(pk=review.pk)).get()
        return Response({'review': ReviewSerializer(review, context={'own': True}).data, 'summary': summary(product)},
                        status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def delete(self, request, slug):
        product = get_object_or_404(Product, slug=slug)
        for review in product.reviews.filter(customer=request.user):
            if review.video:
                review.video.delete(save=False)
            review.delete()
        return Response({'summary': summary(product)})


class ReviewableView(APIView):
    """GET → products from the customer's delivered orders that they haven't reviewed yet."""
    permission_classes = [IsCustomer]

    def get(self, request):
        reviewed = set(request.user.reviews.values_list('product_id', flat=True))
        seen, items = set(), []
        lines = (OrderItem.objects.filter(order__customer=request.user, order__status=Order.Status.DELIVERED, product__is_active=True)
                 .select_related('order', 'product').order_by('-order__created_at'))
        for line in lines:
            if line.product_id in reviewed or line.product_id in seen:
                continue
            seen.add(line.product_id)
            items.append({'productId': line.product.slug, 'color': line.color, 'orderNumber': line.order.number})
        return Response({'items': items})
