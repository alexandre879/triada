from decimal import Decimal, InvalidOperation

from django.core.cache import cache

from .http import PaymentError  # noqa: F401  (re-exported)

NAMES = {
    'bog': {'ka': 'საქართველოს ბანკი', 'en': 'Bank of Georgia'},
    'tbc': {'ka': 'თიბისი ბანკი', 'en': 'TBC Bank'},
    'paypal': {'ka': 'PayPal', 'en': 'PayPal'},
    'test': {'ka': 'სატესტო ბანკი', 'en': 'Test bank'},
}


def dec(value) -> Decimal:
    try:
        return Decimal(str(value)) if value not in (None, '') else Decimal('0')
    except (InvalidOperation, ValueError):
        return Decimal('0')


def cached_token(key: str, fetch) -> str:
    """Bank access tokens are reused until shortly before they expire."""
    token = cache.get(f'payments:token:{key}')
    if token:
        return token
    token, expires_in = fetch()
    try:
        ttl = int(expires_in)
    except (TypeError, ValueError):
        ttl = 300
    cache.set(f'payments:token:{key}', token, max(60, min(ttl, 3600) - 60))
    return token


class Provider:
    """Interface every bank adapter implements."""
    name = ''

    def configured(self) -> bool:
        raise NotImplementedError

    def create(self, order, payment, urls: dict) -> tuple[str, str, dict]:
        """Start a payment → (bank payment id, URL to send the customer to, raw response)."""
        raise NotImplementedError

    def fetch(self, payment) -> tuple[str | None, Decimal, Decimal, dict]:
        """Ask the bank → (status or None if unchanged, paid amount, refunded amount, raw response)."""
        raise NotImplementedError

    def refund(self, payment, amount: Decimal | None = None) -> dict:
        raise NotImplementedError

    def callback_payment_id(self, data: dict) -> str | None:
        raise NotImplementedError
