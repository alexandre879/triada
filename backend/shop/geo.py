"""Address for a map pin (reverse geocoding), for the checkout map.

The browser asks our server, never the geocoder directly: we can cache answers, rate-limit callers and send the
identification OpenStreetMap's Nominatim requires (https://operations.osmfoundation.org/policies/nominatim/).
"""
import logging

import requests
from django.conf import settings
from django.core.cache import cache
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .serializers import map_point

log = logging.getLogger('shop')


def _short_address(data: dict) -> tuple[str, str]:
    """Nominatim's address parts → ('ჭავჭავაძის გამზირი 37', 'თბილისი')."""
    a = data.get('address') or {}
    street = a.get('road') or a.get('pedestrian') or a.get('footway') or a.get('neighbourhood') or a.get('suburb') or ''
    line = ' '.join(filter(None, [street, a.get('house_number', '')])).strip()
    city = a.get('city') or a.get('town') or a.get('village') or a.get('municipality') or a.get('state') or ''
    return line, city


def reverse_lookup(lat, lng, lang: str = 'ka') -> dict:
    key = f'geo:{lang}:{lat:.4f},{lng:.4f}'  # ~10 m: neighbouring pins share one lookup
    cached = cache.get(key)
    if cached is not None:
        return cached
    site = settings.PAYMENTS['SITE_URL']
    headers = {'User-Agent': f'TriadaShop/1.0 (+{site})', 'Referer': site, 'Accept-Language': lang}
    params = {'format': 'jsonv2', 'lat': f'{lat}', 'lon': f'{lng}', 'zoom': 18, 'addressdetails': 1}
    if settings.MAP['GEOCODER_EMAIL']:
        params['email'] = settings.MAP['GEOCODER_EMAIL']
    r = requests.get(f"{settings.MAP['GEOCODER_URL']}/reverse", params=params, headers=headers, timeout=6)
    r.raise_for_status()
    line, city = _short_address(r.json())
    result = {'address': line, 'city': city}
    cache.set(key, result, 60 * 60 * 24 * 30)
    return result


class ReverseGeocodeView(APIView):
    """GET ?lat=&lng=&lang= → {address, city} for the pin (empty strings if the lookup isn't available)."""
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'geo'

    def get(self, request):
        point = map_point(request.query_params.get('lat'), request.query_params.get('lng'))
        if not point:
            return Response({'error': 'validation', 'fields': {'location': 'invalid'}}, status=400)
        lang = 'en' if request.query_params.get('lang') == 'en' else 'ka'
        try:
            return Response(reverse_lookup(float(point[0]), float(point[1]), lang))
        except Exception as exc:  # the pin itself is what matters; the address text is a convenience
            log.warning('reverse geocoding failed: %s', exc)
            return Response({'address': '', 'city': ''})
