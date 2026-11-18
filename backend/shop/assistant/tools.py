"""Tools the assistant can call. All read-only and scoped to the person chatting:
show_products renders cards in the chat, get_my_orders only sees the signed-in customer's own orders,
lookup_order needs the order number *and* the phone used for it (same rule as the website's order tracking)."""
from .. import constants as C
from ..models import Order, Product
from ..serializers import normalize_phone

TOOLS = [
    {
        'name': 'show_products',
        'description': 'Show product cards in the chat so the customer can open or buy them. Use it whenever you recommend '
                       'or discuss specific products. Pass catalogue ids such as "belt-classic", most relevant first, at most 4.',
        'eager_input_streaming': True,
        'input_schema': {'type': 'object', 'additionalProperties': False, 'required': ['ids'],
                         'properties': {'ids': {'type': 'array', 'items': {'type': 'string'}, 'maxItems': 4}}},
    },
    {
        'name': 'get_my_orders',
        'description': "The signed-in customer's recent orders: number, date, status, payment, total and items. "
                       'Returns not_signed_in when nobody is signed in.',
        'eager_input_streaming': True,
        'input_schema': {'type': 'object', 'additionalProperties': False, 'properties': {}},
    },
    {
        'name': 'lookup_order',
        'description': 'Status of one order for a customer who is not signed in. Needs the order number (e.g. TR-261116-ABCD) '
                       'and the phone number used for that order - ask the customer for both, never guess them.',
        'eager_input_streaming': True,
        'input_schema': {'type': 'object', 'additionalProperties': False, 'required': ['number', 'phone'],
                         'properties': {'number': {'type': 'string'}, 'phone': {'type': 'string'}}},
    },
]


def _order_summary(o: Order, lang: str) -> dict:
    """Codes (status, payment) are English words; the Georgian labels come along for Georgian replies.
    Item names and colours are in the site's language."""
    en = lang != 'ka'

    def item(i):
        colour = C.COLOR_NAMES.get(i.color, {}).get(lang) or C.COLOR_NAMES.get(i.color, {}).get('en', i.color)
        size = f', {i.size} cm' if i.size else ''
        name = (i.product.name_ru if lang == 'ru' and i.product and i.product.name_ru else
                i.name_en if en else i.name_ka)
        return f'{name} ({colour}{size}) × {i.qty}'

    summary = {
        'number': o.number, 'date': o.created_at.date().isoformat(), 'status': o.status,
        'payment_method': o.payment_method, 'payment_status': o.payment_status, 'delivery': o.shipping_method,
        'total': f'{o.total} ₾', 'items': [item(i) for i in o.items.all()], 'page': f'/order/{o.number}',
    }
    if o.status == Order.Status.SHIPPED and (o.courier_name or o.courier_phone or o.tracking_code):
        summary['courier'] = {'name': o.courier_name, 'hotline': o.courier_phone, 'tracking_code': o.tracking_code}
    if not en:
        summary['labels_ka'] = {'status': o.get_status_display(), 'payment': o.get_payment_method_display(),
                                'payment_status': o.get_payment_status_display(), 'delivery': o.get_shipping_method_display()}
    return summary


def run_tool(name: str, args, customer, lang: str = 'ka') -> tuple[dict, dict | None]:
    """Returns (result for Claude, event for the chat widget or None). Inputs are validated here:
    with eager input streaming the API doesn't validate them, so a malformed input becomes an error result."""
    if not isinstance(args, dict):
        return {'error': 'invalid_input'}, None
    if name == 'show_products':
        ids = args.get('ids')
        if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
            return {'error': 'invalid_input', 'expected': '{"ids": ["product-id", ...]}'}, None
        known = set(Product.objects.filter(is_active=True, slug__in=ids[:4]).values_list('slug', flat=True))
        shown = [i for i in dict.fromkeys(ids[:4]) if i in known]
        result = {'shown': shown}
        if len(shown) < len(ids[:4]):
            result['unknown_ids'] = [i for i in ids[:4] if i not in known]
        return result, ({'t': 'products', 'v': shown} if shown else None)
    if name == 'get_my_orders':
        if customer is None:
            return {'error': 'not_signed_in', 'hint': 'Ask for the order number and phone, or suggest signing in.'}, None
        orders = customer.orders.prefetch_related('items').order_by('-created_at')[:5]
        return {'orders': [_order_summary(o, lang) for o in orders]}, None
    if name == 'lookup_order':
        number, phone = args.get('number'), args.get('phone')
        if not isinstance(number, str) or not isinstance(phone, str):
            return {'error': 'invalid_input'}, None
        order = Order.objects.prefetch_related('items').filter(number=number.strip().upper()).first()
        if not order or normalize_phone(phone) != order.phone:
            return {'error': 'not_found', 'hint': 'The number and phone must match the order exactly.'}, None
        return {'order': _order_summary(order, lang)}, None
    return {'error': 'unknown_tool'}, None
