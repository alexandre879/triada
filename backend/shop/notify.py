"""Telegram alerts for the shop owner. Enabled when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set."""
import json
import logging
import threading
import urllib.request
from html import escape

from django.conf import settings

log = logging.getLogger('shop')


def _send(text: str) -> None:
    token, chat = settings.SHOP['TELEGRAM_BOT_TOKEN'], settings.SHOP['TELEGRAM_CHAT_ID']
    if not token or not chat:
        return
    body = json.dumps({'chat_id': chat, 'text': text, 'parse_mode': 'HTML', 'disable_web_page_preview': True}).encode()
    req = urllib.request.Request(f'https://api.telegram.org/bot{token}/sendMessage', data=body,
                                 headers={'content-type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=6) as res:
            if res.status != 200:
                log.warning('telegram responded %s', res.status)
    except Exception as exc:  # never let a notification break checkout
        log.warning('telegram failed: %s', exc)


def send_async(text: str) -> None:
    threading.Thread(target=_send, args=(text,), daemon=True).start()


def order_message(order) -> str:
    lines = []
    for i in order.items.all():
        opts = ', '.join(filter(None, [i.color_name, i.size and f'{i.size} სმ', i.engraving and f'„{i.engraving}“']))
        lines.append(f'• {escape(i.name_ka)} ({escape(opts)}) × {i.qty} — {i.line_total} ₾')
    where = f'📍 {escape(order.city)}, {escape(order.address)}' if order.address else '📍 თვითგატანა'
    if order.map_url:
        where += f'\n🗺 <a href="{order.map_url}">რუკაზე ნახვა</a>'
    parts = [
        f'🛍 <b>ახალი შეკვეთა {order.number}</b>', *lines, '',
        f'ჯამი: {order.subtotal} ₾' + (f' − {order.discount} ₾ ({escape(order.coupon_code)})' if order.discount else '')
        + f' + მიწოდება {order.shipping_cost} ₾ = <b>{order.total} ₾</b>',
        f'👤 {escape(order.customer_name)}', f'📞 {order.phone}', where,
        f'🚚 {order.get_shipping_method_display()} · 💳 {order.get_payment_method_display()}'
        + (' — ელოდება ონლაინ გადახდას' if order.payment_method == 'card' else ''),
    ]
    if order.note:
        parts.append(f'📝 {escape(order.note)}')
    if order.is_gift:
        parts.append('🎁 საჩუქარია — ფასი არ ჩადოთ' + (f': «{escape(order.gift_message)}»' if order.gift_message else ''))
    return '\n'.join(parts)


def paid_message(payment) -> str:
    from .payments import NAMES
    order = payment.order
    charged = f' ({payment.charged_amount} {payment.currency})' if payment.charged_amount and payment.currency != 'GEL' else ''
    return (f'✅ <b>გადახდილია {order.number}</b> — {payment.amount} ₾{charged}\n'
            f'💳 {NAMES.get(payment.provider, {}).get("ka", payment.provider)} · 👤 {escape(order.customer_name)} · 📞 {order.phone}')


def design_message(request) -> str:
    """Telegram: a new "your own design" request is waiting for a price."""
    item = escape(request.product.name_ka) if request.product else 'სხვა ნივთი'
    text = escape(request.description[:300])
    pics = request.images.count()
    return (f'🎨 <b>შენი დიზაინი {request.number}</b> — {item} × {request.qty}\n'
            f'👤 {escape(request.customer_name)} · 📞 {request.phone}\n'
            f'📝 {text}\n🖼 {pics} სურათი — ფასი ჩაწერეთ ადმინში (შენი დიზაინი — მოთხოვნები)')
