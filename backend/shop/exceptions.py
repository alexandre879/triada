"""Uniform API errors: {"error": "validation", "fields": {"customer.phone": "invalid", "items.0.size": "required"}}."""
from rest_framework import exceptions
from rest_framework.exceptions import ErrorDetail
from rest_framework.views import exception_handler

# DRF error codes → the small set the frontend translates
CODES = {
    'blank': 'required', 'null': 'required', 'required': 'required', 'empty': 'required',
    'max_length': 'too_long', 'min_length': 'invalid', 'invalid_choice': 'invalid',
    'min_value': 'invalid', 'max_value': 'invalid', 'not_a_list': 'invalid', 'max_string_length': 'too_long',
}


def _code(detail: ErrorDetail) -> str:
    return CODES.get(detail.code, detail.code)


def flatten(detail, prefix: str = '') -> dict[str, str]:
    out: dict[str, str] = {}
    key = prefix.rstrip('.') or 'non_field_errors'
    if isinstance(detail, dict):
        for k, v in detail.items():
            out.update(flatten(v, f'{prefix}{k}.'))
    elif isinstance(detail, list):
        if detail and all(isinstance(d, ErrorDetail) for d in detail):
            out[key] = _code(detail[0])
        else:
            for i, d in enumerate(detail):
                if d:
                    out.update(flatten(d, f'{prefix}{i}.'))
    elif isinstance(detail, ErrorDetail):
        out[key] = _code(detail)
    return out


def api_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return None
    if isinstance(exc, exceptions.ValidationError):
        response.data = {'error': 'validation', 'fields': flatten(exc.detail)}
    elif isinstance(exc, exceptions.Throttled):
        response.data = {'error': 'rate_limited', 'retryAfter': exc.wait}
    elif isinstance(exc, exceptions.ParseError):
        response.data = {'error': 'bad_json'}
    elif isinstance(exc, exceptions.NotFound):
        response.data = {'error': 'not_found'}
    else:
        response.data = {'error': getattr(exc, 'default_code', 'error')}
    return response
