"""Small JSON-over-HTTP helper for the bank APIs (patched in tests)."""
import requests


class PaymentError(Exception):
    """The bank could not be reached or refused the request."""


def request(method: str, url: str, *, headers=None, json=None, data=None, timeout: int = 15) -> dict:
    try:
        response = requests.request(method, url, headers=headers, json=json, data=data, timeout=timeout)
    except requests.RequestException as exc:
        raise PaymentError(f'network error: {exc}') from exc
    if response.status_code >= 400:
        raise PaymentError(f'HTTP {response.status_code}: {response.text[:300]}')
    if not response.content:
        return {}
    try:
        return response.json()
    except ValueError as exc:
        raise PaymentError('invalid JSON from bank') from exc
