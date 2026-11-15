"""
Customer sign-in with a phone number and a one-time SMS code — no passwords.

* A customer IS their phone number (unique). Only Georgian mobile numbers (+995 5…) can receive codes,
  which also blocks "SMS pumping" fraud to premium international numbers.
* Codes: 6 random digits, valid 5 minutes, 5 guesses, only the newest code works; stored as a keyed hash.
  Per-number limits (60 s between codes, 5/hour, 10/day) plus a daily cap for the whole shop.
* Each signed-in device gets a random token; the database keeps only its SHA-256.
  The website keeps it in an HttpOnly, SameSite=Lax cookie scoped to /api/ (requests that change data must
  also come from our own origin). The mobile app sends it as `Authorization: Bearer <token>`.
"""
import hashlib
import hmac
import logging
import re
import secrets
from datetime import timedelta
from urllib.parse import urlparse

from django.conf import settings
from django.db.models import F
from django.utils import timezone
from rest_framework import authentication, exceptions, permissions

from .models import Customer, CustomerToken, Order, PhoneCode

log = logging.getLogger('shop')


def normalize_mobile(value) -> str | None:
    """'555 12 34 56', '+995 555 123 456', '995555123456' → '+995555123456'; only Georgian mobiles (5XX…)."""
    digits = re.sub(r'\D', '', str(value or ''))
    if len(digits) == 12 and digits.startswith('995'):
        digits = digits[3:]
    return f'+995{digits}' if len(digits) == 9 and digits.startswith('5') else None


def _code_hash(phone: str, code: str) -> str:
    # keyed with SECRET_KEY: a leaked database can't be used to brute-force the 6-digit codes offline
    return hmac.new(settings.SECRET_KEY.encode(), f'{phone}:{code}'.encode(), hashlib.sha256).hexdigest()


def _token_hash(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


class CodeError(Exception):
    """A sign-in step that can't go ahead; `code` is what the app shows, `status` the HTTP status."""

    def __init__(self, code: str, status: int = 400, retry_after: int | None = None):
        super().__init__(code)
        self.code, self.status, self.retry_after = code, status, retry_after


# ------------------------------------------------------------------ codes
def issue_code(phone: str, ip: str | None = None) -> str:
    """Create a fresh code for this number (respecting all limits) and return it for sending."""
    cfg = settings.ACCOUNTS
    now = timezone.now()
    PhoneCode.objects.filter(created_at__lt=now - timedelta(days=2)).delete()  # keep the table small

    today = PhoneCode.objects.filter(phone=phone, created_at__gte=now - timedelta(days=1))
    last = today.order_by('-created_at').first()
    if last and (wait := cfg['RESEND_AFTER'] - (now - last.created_at).total_seconds()) > 0:
        raise CodeError('wait', 429, int(wait) + 1)
    hour = [c.created_at for c in today if c.created_at >= now - timedelta(hours=1)]
    if len(hour) >= cfg['CODES_PER_HOUR']:
        raise CodeError('too_many_codes', 429, int((min(hour) + timedelta(hours=1) - now).total_seconds()) + 1)
    if today.count() >= cfg['CODES_PER_DAY']:
        raise CodeError('too_many_codes', 429, 3600)
    if PhoneCode.objects.filter(created_at__gte=now - timedelta(days=1)).count() >= cfg['DAILY_LIMIT']:
        log.error('sign-in SMS daily limit (%s) reached — possible abuse', cfg['DAILY_LIMIT'])
        raise CodeError('unavailable', 503)

    code = f'{secrets.randbelow(10 ** 6):06d}'
    PhoneCode.objects.filter(phone=phone, used=False).update(used=True)  # only the newest code works
    PhoneCode.objects.create(phone=phone, code_hash=_code_hash(phone, code),
                             expires_at=now + timedelta(seconds=cfg['CODE_TTL']), ip=ip)
    return code


def check_code(phone: str, code: str) -> None:
    """Raise CodeError unless `code` is the valid, unused code for this number. Consumes it on success."""
    cfg = settings.ACCOUNTS
    entry = (PhoneCode.objects.filter(phone=phone, used=False, expires_at__gt=timezone.now())
             .order_by('-created_at').first())
    if not entry:
        raise CodeError('expired')
    if not hmac.compare_digest(entry.code_hash, _code_hash(phone, re.sub(r'\D', '', str(code or '')))):
        PhoneCode.objects.filter(pk=entry.pk).update(attempts=F('attempts') + 1)
        if entry.attempts + 1 >= cfg['MAX_ATTEMPTS']:
            PhoneCode.objects.filter(pk=entry.pk).update(used=True)
            raise CodeError('too_many_attempts', 429)
        raise CodeError('wrong_code')
    if not PhoneCode.objects.filter(pk=entry.pk, used=False).update(used=True):  # used by a parallel request
        raise CodeError('expired')


# ------------------------------------------------------------------ sessions
def sign_in(phone: str, request, client: str = 'web') -> tuple[Customer, str, bool]:
    """After a correct code: find or create the customer, link their earlier orders, issue a device token."""
    customer, created = Customer.objects.get_or_create(phone=phone)
    if not customer.is_active:
        raise CodeError('account_disabled', 403)
    # orders placed with this number before accounts existed (or as a guest) now belong to the account
    Order.objects.filter(phone=phone, customer__isnull=True).update(customer=customer)
    raw = secrets.token_urlsafe(32)
    CustomerToken.objects.create(customer=customer, key_hash=_token_hash(raw), client=client,
                                 user_agent=request.META.get('HTTP_USER_AGENT', '')[:200])
    Customer.objects.filter(pk=customer.pk).update(last_login=timezone.now())
    return customer, raw, created


def set_cookie(response, raw: str):
    cfg = settings.ACCOUNTS
    response.set_cookie(cfg['COOKIE'], raw, max_age=cfg['SESSION_DAYS'] * 86400, path='/api/',
                        httponly=True, secure=not settings.DEBUG, samesite='Lax')


def clear_cookie(response):
    response.delete_cookie(settings.ACCOUNTS['COOKIE'], path='/api/', samesite='Lax')


class CustomerAuthentication(authentication.BaseAuthentication):
    """`Authorization: Bearer <token>` (mobile app) or the HttpOnly cookie (website)."""

    def authenticate(self, request):
        header = authentication.get_authorization_header(request).decode('latin-1')
        if header[:7].lower() == 'bearer ':
            raw, via_cookie = header[7:].strip(), False
        else:
            raw, via_cookie = request.COOKIES.get(settings.ACCOUNTS['COOKIE']), True
        if not raw:
            return None
        token = CustomerToken.objects.select_related('customer').filter(key_hash=_token_hash(raw)).first()
        now = timezone.now()
        expired = token and token.last_used < now - timedelta(days=settings.ACCOUNTS['SESSION_DAYS'])
        if not token or expired or not token.customer.is_active:
            if expired:
                token.delete()
            if via_cookie:
                request._stale_auth_cookie = True  # treat as signed out; views clear the cookie
                return None
            raise exceptions.AuthenticationFailed('invalid_token')
        if via_cookie and request.method not in permissions.SAFE_METHODS:
            self.check_origin(request)
        if now - token.last_used > timedelta(hours=12):  # sliding expiry without a write on every request
            CustomerToken.objects.filter(pk=token.pk).update(last_used=now)
        return token.customer, token

    @staticmethod
    def check_origin(request):
        """Cookie-signed requests that change data must come from our own pages (CSRF protection on top of SameSite)."""
        source = request.META.get('HTTP_ORIGIN') or request.META.get('HTTP_REFERER') or ''
        if urlparse(source).netloc != request.get_host():
            raise exceptions.PermissionDenied('bad_origin')

    def authenticate_header(self, request):
        return 'Bearer'  # → 401 (not 403) when sign-in is needed


class IsCustomer(permissions.BasePermission):
    def has_permission(self, request, view):
        return isinstance(request.user, Customer)


def current_customer(request) -> Customer | None:
    return request.user if isinstance(request.user, Customer) else None
