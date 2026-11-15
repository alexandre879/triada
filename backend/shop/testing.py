"""Test helpers."""
import secrets

from rest_framework.test import APIClient

from .auth import _token_hash
from .models import Customer, CustomerToken


def signed_in_client(phone: str = '+995555123456') -> APIClient:
    """An API client signed in as the customer with this number (like the mobile app: Bearer token)."""
    customer, _ = Customer.objects.get_or_create(phone=phone)
    raw = secrets.token_urlsafe(24)
    CustomerToken.objects.create(customer=customer, key_hash=_token_hash(raw), client='app')
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {raw}')
    return api
