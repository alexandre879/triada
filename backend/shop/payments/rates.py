"""Official lari exchange rates from the National Bank of Georgia (for PayPal, which has no lari).

NBG publishes one rate per day (GEL for `quantity` units). Rates are cached for a few hours; if the National Bank
can't be reached, the last rate seen (up to a week old) is used, and with none at all PayPal is not offered.
"""
import logging
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

import requests
from django.core.cache import cache

log = logging.getLogger('shop')
NBG_URL = 'https://nbg.gov.ge/gw/api/ct/monetarypolicy/currencies/en/json/'
FRESH_SECONDS = 6 * 3600
LAST_GOOD_SECONDS = 7 * 86400
CENT = Decimal('0.01')


def gel_rate(code: str) -> Decimal | None:
    """How many lari one unit of `code` (USD, EUR) costs today."""
    fresh = cache.get(f'payments:rate:{code}')
    if fresh:
        return Decimal(fresh)
    if cache.get(f'payments:rate-down:{code}'):  # NBG failed a moment ago: don't wait for it on every page
        return _last_good(code)
    try:
        response = requests.get(NBG_URL, params={'currencies': code}, timeout=6)
        response.raise_for_status()
        entry = next(c for c in response.json()[0]['currencies'] if c['code'] == code)
        rate = Decimal(str(entry['rate'])) / Decimal(str(entry.get('quantity') or 1))
        if not rate > 0:
            raise ValueError('rate must be positive')
    except (requests.RequestException, ValueError, KeyError, IndexError, TypeError, StopIteration, InvalidOperation) as exc:
        log.warning('NBG exchange rate for %s unavailable: %s', code, exc.__class__.__name__)
        cache.set(f'payments:rate-down:{code}', 1, 600)
        return _last_good(code)
    cache.set(f'payments:rate:{code}', str(rate), FRESH_SECONDS)
    cache.set(f'payments:rate-last:{code}', str(rate), LAST_GOOD_SECONDS)
    return rate


def _last_good(code: str) -> Decimal | None:
    last = cache.get(f'payments:rate-last:{code}')
    return Decimal(last) if last else None


def from_gel(amount_gel, rate: Decimal, markup_percent: Decimal = Decimal('0')) -> Decimal:
    """A lari amount in the other currency, rounded to cents (never below one cent)."""
    value = Decimal(str(amount_gel)) / rate * (1 + Decimal(str(markup_percent)) / 100)
    return max(value.quantize(CENT, rounding=ROUND_HALF_UP), CENT)
