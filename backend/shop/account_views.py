"""Customer account API: sign in with phone + SMS code, profile, own orders, sign out."""
import logging

from django.conf import settings
from django.db.models import Prefetch
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import sms
from .auth import CodeError, IsCustomer, check_code, clear_cookie, current_customer, issue_code, normalize_mobile, set_cookie, sign_in
from .models import CustomerToken, OrderEvent, OrderItem, Product
from .serializers import AccountSerializer, OrderPublicSerializer

log = logging.getLogger('shop')


def _error(exc: CodeError) -> Response:
    body = {'error': exc.code}
    if exc.retry_after:
        body['retryAfter'] = exc.retry_after
    return Response(body, status=exc.status)


def _invalid_phone() -> Response:
    return Response({'error': 'validation', 'fields': {'phone': 'invalid'}}, status=status.HTTP_400_BAD_REQUEST)


class RequestCodeView(APIView):
    """POST {phone, lang?} → texts a 6-digit sign-in code to that number."""
    authentication_classes = []  # signing in doesn't depend on (or check) an existing session
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_code'

    def post(self, request):
        phone = normalize_mobile(request.data.get('phone'))
        if not phone:
            return _invalid_phone()
        cfg = settings.ACCOUNTS
        if not sms.enabled() and not cfg['DEV_CODES']:
            log.error('sign-in code requested but no SMS provider is configured (SMS_PROVIDER)')
            return Response({'error': 'sms_unavailable'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        try:
            code = issue_code(phone, request.META.get('REMOTE_ADDR'))
        except CodeError as exc:
            return _error(exc)
        body = {'sent': True, 'phone': phone, 'resendIn': cfg['RESEND_AFTER'], 'expiresIn': cfg['CODE_TTL']}
        if sms.enabled():
            try:
                sms.send_code(phone, code, request.data.get('lang', 'ka'))
            except Exception as exc:  # provider down / misconfigured
                log.warning('sign-in SMS to %s failed: %s', phone[:-4] + '****', exc)
                return Response({'error': 'sms_failed'}, status=status.HTTP_502_BAD_GATEWAY)
        else:  # development only (DEBUG without an SMS provider)
            log.info('DEV sign-in code for %s: %s', phone, code)
            body['devCode'] = code
        return Response(body)


class VerifyCodeView(APIView):
    """POST {phone, code, client?} → signs in. The website gets an HttpOnly cookie; the app (client="app") a token."""
    authentication_classes = []  # signing in doesn't depend on (or check) an existing session
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'auth_verify'

    def post(self, request):
        phone = normalize_mobile(request.data.get('phone'))
        if not phone:
            return _invalid_phone()
        client = 'app' if request.data.get('client') == 'app' else 'web'
        try:
            check_code(phone, request.data.get('code'))
            customer, raw, created = sign_in(phone, request, client)
        except CodeError as exc:
            return _error(exc)
        body = {'customer': AccountSerializer(customer).data, 'created': created}
        if client == 'app':
            body['token'] = raw
        response = Response(body)
        if client == 'web':
            set_cookie(response, raw)
        return response


class MeView(APIView):
    """GET → the signed-in customer (or null). PATCH → update name / email / delivery address."""

    def get_permissions(self):
        return [IsCustomer()] if self.request.method == 'PATCH' else []

    def get(self, request):
        customer = current_customer(request)
        response = Response({'customer': AccountSerializer(customer).data if customer else None,
                             'requireLogin': settings.ACCOUNTS['REQUIRE_FOR_ORDERS']})
        if getattr(request, '_stale_auth_cookie', False):  # set by CustomerAuthentication
            clear_cookie(response)
        return response

    def patch(self, request):
        serializer = AccountSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({'customer': serializer.data})


class LogoutView(APIView):
    """POST → signs this device out (all=true: every device)."""

    def post(self, request):
        customer = current_customer(request)
        if customer:
            tokens = CustomerToken.objects.filter(customer=customer)
            if not request.data.get('all'):
                tokens = tokens.filter(pk=request.auth.pk)
            tokens.delete()
        response = Response({'ok': True})
        clear_cookie(response)
        return response


class MyOrdersView(APIView):
    """GET → the signed-in customer's orders, newest first."""
    permission_classes = [IsCustomer]

    def get(self, request):
        orders = (request.user.orders.prefetch_related(
            Prefetch('items', queryset=OrderItem.objects.order_by('id')),
            Prefetch('events', queryset=OrderEvent.objects.order_by('id')))[:100])
        return Response({'orders': OrderPublicSerializer(orders, many=True).data})


WISHLIST_MAX = 100


class WishlistView(APIView):
    """GET → the saved products. PUT {items: [...]} → replace the list (the website and the app share it)."""
    permission_classes = [IsCustomer]

    def get(self, request):
        return Response({'items': request.user.wishlist})

    def put(self, request):
        items = request.data.get('items')
        if not isinstance(items, list) or not all(isinstance(i, str) for i in items):
            return Response({'error': 'validation', 'fields': {'items': 'invalid'}}, status=status.HTTP_400_BAD_REQUEST)
        known = set(Product.objects.filter(is_active=True, slug__in=items).values_list('slug', flat=True))
        clean = list(dict.fromkeys(i for i in items if i in known))[:WISHLIST_MAX]  # keep order, drop unknown/duplicates
        request.user.wishlist = clean
        request.user.save(update_fields=['wishlist'])
        return Response({'items': clean})
