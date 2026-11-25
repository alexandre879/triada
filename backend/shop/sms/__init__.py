"""
Customer SMS: sign-in codes, and the three steps of an order — received, confirmed, shipped (with the courier's name,
tracking code and hotline) — plus cancelled.

Off until SMS_PROVIDER is set. Providers: smsoffice (smsoffice.ge), gosms (gosms.ge), twilio.
Georgian text is sent in Latin letters by default (SMS_LATIN), and every order SMS is fitted into one 160-character
message (smsoffice.ge refuses longer ones with error 40, and one part costs less).

smsoffice.ge (API v2): POST https://smsoffice.ge/api/v2/send/ (form-encoded; the key never appears in a URL).
Each order SMS is stored (SmsMessage) with a reference; smsoffice.ge reports delivery to
/api/sms/smsoffice/<SMS_CALLBACK_TOKEN>/ and the admin shows "received / not received" per SMS.
"""
import logging
import re
import threading
import uuid

import requests
from django.conf import settings
from django.core.cache import cache

log = logging.getLogger('shop')

SMS_MAX = 160
SMSOFFICE_SEND = 'https://smsoffice.ge/api/v2/send/'
SMSOFFICE_BALANCE = 'https://smsoffice.ge/api/getBalance'
# smsoffice.ge ErrorCode → what to do about it (shown in the admin next to the SMS, and in the server log)
SMSOFFICE_ERRORS = {
    10: 'ნომერი საქართველოს არ არის', 20: 'SMS ბალანსი ამოიწურა — შეავსეთ smsoffice.ge-ზე',
    40: 'ტექსტი 160 სიმბოლოზე გრძელია', 60: 'ტექსტი ცარიელია', 70: 'მიმღები არ არის მითითებული',
    75: 'ნომერი stop-სიაშია', 76: 'ნომრის ფორმატი არასწორია', 77: 'ნომერი stop-სიაშია ან არასწორია',
    80: 'API გასაღები არასწორია (SMSOFFICE_KEY)', 110: 'გამგზავნის სახელი არასწორია (SMS_SENDER)',
    120: 'API წვდომა გამორთულია — ჩართეთ smsoffice.ge-ს პროფილის გვერდზე',
    150: 'გამგზავნის სახელი ვერ მოიძებნა — დაარეგისტრირეთ smsoffice.ge-ზე (SMS_SENDER)',
    165: 'გამგზავნის სახელი ჯერ არ არის აქტიური — ელოდება smsoffice.ge-ს დადასტურებას',
    500: 'API გასაღები არ არის', 600: 'ნომერი არ არის', 700: 'გამგზავნი არ არის', 800: 'ტექსტი არ არის',
    -100: 'smsoffice.ge დროებით მიუწვდომელია',
}

TRANSLIT = dict(zip(
    'აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ',
    ['a', 'b', 'g', 'd', 'e', 'v', 'z', 't', 'i', 'k', 'l', 'm', 'n', 'o', 'p', 'zh', 'r', 's', 't', 'u', 'p', 'k',
     'gh', 'q', 'sh', 'ch', 'ts', 'dz', 'ts', 'ch', 'kh', 'j', 'h'],
))
# Russian → Latin (SMS in Latin letters: 160 characters per message instead of 70)
RU_TRANSLIT = dict(zip(
    'абвгдеёжзийклмнопрстуфхцчшщъыьэюя',
    ['a', 'b', 'v', 'g', 'd', 'e', 'yo', 'zh', 'z', 'i', 'y', 'k', 'l', 'm', 'n', 'o', 'p', 'r', 's', 't', 'u', 'f', 'kh',
     'ts', 'ch', 'sh', 'shch', '', 'y', '', 'e', 'yu', 'ya'],
))
SYMBOLS = {'₾': 'GEL', '„': '"', '“': '"', '”': '"', '«': '"', '»': '"', '—': '-', '–': '-'}

# one message per step of the order (settings.SMS['EVENTS'] chooses which are sent); {link} = live status page
TEMPLATES = {
    'ka': {
        'created': 'ტრიადა: შეკვეთა {number} მიღებულია ({total} ₾). სტატუსს ნახავთ აქ: {link}',
        'confirmed': 'ტრიადა: შეკვეთა {number} დადასტურებულია. {link}',
        'shipped': 'ტრიადა: შეკვეთა {number} გამოგზავნილია{courier}.{tracking}{hotline} {link}',
        'shipped_pickup': 'ტრიადა: შეკვეთა {number} მზადაა — შეგიძლიათ წაიღოთ სახელოსნოდან. {link}',
        'cancelled': 'ტრიადა: შეკვეთა {number} გაუქმდა. {link}',
        '_courier': ' — კურიერი: {name}', '_tracking': ' გზავნილის კოდი: {code}.', '_hotline': ' კურიერის ცხელი ხაზი: {phone}.',
        '_hotline_short': ' კურიერი: {phone}.',
    },
    'en': {
        'created': 'Triada: order {number} received ({total} GEL). Live status: {link}',
        'confirmed': 'Triada: order {number} confirmed. {link}',
        'shipped': 'Triada: order {number} shipped{courier}.{tracking}{hotline} {link}',
        'shipped_pickup': 'Triada: order {number} is ready to pick up from the workshop. {link}',
        'cancelled': 'Triada: order {number} was cancelled. {link}',
        '_courier': ' with {name}', '_tracking': ' Tracking code: {code}.', '_hotline': ' Courier hotline: {phone}.',
        '_hotline_short': ' Courier: {phone}.',
    },
    'ru': {
        'created': 'Триада: заказ {number} получен ({total} ₾). Статус: {link}',
        'confirmed': 'Триада: заказ {number} подтверждён. {link}',
        'shipped': 'Триада: заказ {number} отправлен{courier}.{tracking}{hotline} {link}',
        'shipped_pickup': 'Триада: заказ {number} готов — его можно забрать в мастерской. {link}',
        'cancelled': 'Триада: заказ {number} отменён. {link}',
        '_courier': ' курьером {name}', '_tracking': ' Код отправления: {code}.', '_hotline': ' Горячая линия курьера: {phone}.',
        '_hotline_short': ' Курьер: {phone}.',
    },
}


class SmsError(Exception):
    pass


def _latin(ch: str) -> str:
    if ch in TRANSLIT:
        return TRANSLIT[ch]
    low = ch.lower()
    if low in RU_TRANSLIT:
        out = RU_TRANSLIT[low]
        return out.capitalize() if ch != low else out
    return SYMBOLS.get(ch, ch)


def transliterate(text: str) -> str:
    return ''.join(_latin(ch) for ch in text)


def _finish(text: str) -> str:
    return transliterate(text) if settings.SMS['LATIN'] else text


def render(order, event: str) -> str:
    """The SMS text for this step, fitted into one 160-character message: the least important parts go first
    (courier name → the "Triada:" prefix, which the sender name already shows → long hotline label → tracking code;
    the hotline and the status link always stay)."""
    lang = order.lang if order.lang in TEMPLATES else 'ka'
    t = TEMPLATES[lang]
    total = f'{order.total:.0f}' if order.total == int(order.total) else f'{order.total}'
    site = settings.PAYMENTS['SITE_URL'].replace('https://', '').replace('http://', '')
    link = f'{site}/order/{order.number}'
    if event == 'shipped' and order.shipping_method == 'pickup':
        event = 'shipped_pickup'

    def build(courier=True, prefix=True, long_hotline=True, tracking=True):
        text = t[event].format(
            number=order.number, total=total, link=link, account=f'{site}/account',
            courier=t['_courier'].format(name=order.courier_name) if courier and order.courier_name else '',
            tracking=t['_tracking'].format(code=order.tracking_code) if tracking and order.tracking_code else '',
            hotline=(t['_hotline'] if long_hotline else t['_hotline_short']).format(phone=order.courier_phone) if order.courier_phone else '')
        if not prefix:
            text = re.sub(r'^(ტრიადა|Triada|Триада): ', '', text)
        return _finish(text)

    variants = [build(), build(courier=False), build(courier=False, prefix=False),
                build(courier=False, prefix=False, long_hotline=False),
                build(courier=False, prefix=False, long_hotline=False, tracking=False)]
    return next((v for v in variants if len(v) <= SMS_MAX), variants[-1][:SMS_MAX])


# ---------------------------------------------------------------- providers

def _send_smsoffice(phone: str, text: str, reference: str = ''):
    data = {'key': settings.SMS['SMSOFFICE_KEY'], 'destination': phone.lstrip('+'), 'sender': settings.SMS['SENDER'],
            'content': text}
    if settings.SMS.get('URGENT', True):
        data['urgent'] = 'true'
    if reference:
        data['reference'] = reference
    r = requests.post(SMSOFFICE_SEND, data=data, timeout=10)  # form-encoded, as smsoffice.ge requires for POST
    r.raise_for_status()
    body = r.json() if 'json' in r.headers.get('content-type', '') else {}
    if body.get('Success') is False:
        code = body.get('ErrorCode')
        raise SmsError(f"smsoffice {code}: {SMSOFFICE_ERRORS.get(code) or body.get('Message') or 'error'}")


def _send_gosms(phone: str, text: str, reference: str = ''):
    r = requests.get('https://api.gosms.ge/api/sendsms', timeout=10, params={
        'api_key': settings.SMS['GOSMS_KEY'], 'to': phone.lstrip('+'), 'from': settings.SMS['SENDER'],
        'text': text, 'urgent': 'true'})
    r.raise_for_status()
    body = r.json() if 'json' in r.headers.get('content-type', '') else {}
    if body.get('success') is False:
        raise SmsError(f'gosms: {body}')


def _send_twilio(phone: str, text: str, reference: str = ''):
    sid, token = settings.SMS['TWILIO_ACCOUNT_SID'], settings.SMS['TWILIO_AUTH_TOKEN']
    r = requests.post(f'https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json', timeout=10, auth=(sid, token),
                      data={'To': phone, 'From': settings.SMS['SENDER'], 'Body': text})
    if r.status_code >= 400:
        raise SmsError(f'twilio {r.status_code}: {r.text[:200]}')


PROVIDERS = {'smsoffice': _send_smsoffice, 'gosms': _send_gosms, 'twilio': _send_twilio}


def enabled() -> bool:
    cfg = settings.SMS
    keys = {'smsoffice': cfg['SMSOFFICE_KEY'], 'gosms': cfg['GOSMS_KEY'],
            'twilio': cfg['TWILIO_ACCOUNT_SID'] and cfg['TWILIO_AUTH_TOKEN']}
    return bool(cfg['PROVIDER'] in PROVIDERS and keys.get(cfg['PROVIDER']))


def _alert_owner(problem: str):
    """Out of SMS balance / wrong key: tell the shop on Telegram (at most every 6 hours per problem)."""
    if cache.add(f'sms:alert:{problem[:40]}', 1, timeout=6 * 3600):
        from .. import notify
        notify.send_async(f'⚠️ <b>SMS ვერ იგზავნება</b>\n{notify.escape(problem)}')


def _deliver(message_id: int):
    from django.db import close_old_connections
    from ..models import SmsMessage
    try:
        msg = SmsMessage.objects.get(pk=message_id)
        try:
            PROVIDERS[settings.SMS['PROVIDER']](msg.phone, msg.text, msg.reference)
            SmsMessage.objects.filter(pk=msg.pk, status=SmsMessage.Status.QUEUED).update(status=SmsMessage.Status.SENT)
            log.info('sms %s sent for order %s', msg.event, msg.order_id)
        except Exception as exc:  # an SMS problem must never break an order
            problem = str(exc)[:200]
            SmsMessage.objects.filter(pk=msg.pk).update(status=SmsMessage.Status.FAILED, error=problem)
            log.warning('sms %s failed for order %s: %s', msg.event, msg.order_id, problem)
            if isinstance(exc, SmsError) and any(f'smsoffice {c}:' in problem for c in (20, 80, 110, 120, 150, 165)):
                _alert_owner(problem)
    finally:
        if not settings.SMS.get('SYNC'):
            close_old_connections()  # this ran in its own thread: release its database connection


CODE_TEMPLATES = {
    'ka': 'ტრიადა: შესვლის კოდი {code}. არავის გაუზიაროთ.',
    'en': 'Triada: your sign-in code is {code}. Do not share it.',
    'ru': 'Триада: код для входа {code}. Никому его не сообщайте.',
}


def send_code(phone: str, code: str, lang: str = 'ka') -> None:
    """Sign-in code SMS. Sent synchronously: the customer is waiting for it, and a failure must be reported.
    The last line is the standard one-time-code format, so phones offer to fill the code in automatically."""
    text = CODE_TEMPLATES.get(lang, CODE_TEMPLATES['ka']).format(code=code)
    if settings.SMS['LATIN']:
        text = transliterate(text)
    host = settings.PAYMENTS['SITE_URL'].split('://')[-1].split('/')[0]
    try:
        PROVIDERS[settings.SMS['PROVIDER']](phone, f'{text}\n\n@{host} #{code}')
    except SmsError as exc:
        if any(f'smsoffice {c}:' in str(exc) for c in (20, 80, 110, 120, 150, 165)):
            _alert_owner(str(exc))
        raise


def notify(order, event: str):
    """Send the SMS for this moment of the order, if that moment is switched on. It is stored first (the admin shows
    every SMS of an order and whether it arrived), then sent in the background."""
    if not enabled() or event not in settings.SMS['EVENTS'] or event not in TEMPLATES['ka']:
        return False
    from ..models import SmsMessage
    msg = SmsMessage.objects.create(order=order, phone=order.phone, event=event, text=render(order, event),
                                    reference=uuid.uuid4().hex[:16])
    if settings.SMS.get('SYNC'):
        _deliver(msg.pk)
    else:
        threading.Thread(target=_deliver, args=(msg.pk,), daemon=True).start()
    return True


# ---------------------------------------------------------------- delivery reports + balance (smsoffice.ge)

REPORT_STATUS = {'delivered': 'delivered', 'undelivered': 'undelivered', 'expired': 'expired', 'pending': 'sent', 'unknown': 'sent'}


def record_report(reference: str, status: str, reason: str = '') -> bool:
    """A delivery report from smsoffice.ge: mark the stored SMS as received / not received."""
    from ..models import SmsMessage
    new = REPORT_STATUS.get((status or '').strip().lower())
    if not reference or not new:
        return False
    done = SmsMessage.objects.filter(reference=reference[:20]).exclude(status=SmsMessage.Status.DELIVERED).update(
        status=new, error='' if new == 'delivered' else (reason or '')[:200])
    return bool(done)


def balance():
    """SMS left on the smsoffice.ge account (None if unknown). Asked at most every 10 minutes."""
    cfg = settings.SMS
    if cfg['PROVIDER'] != 'smsoffice' or not cfg['SMSOFFICE_KEY']:
        return None
    cached = cache.get('sms:balance')
    if cached is not None:
        return cached if cached >= 0 else None
    value = -1
    try:
        r = requests.get(SMSOFFICE_BALANCE, params={'key': cfg['SMSOFFICE_KEY']}, timeout=5)
        r.raise_for_status()
        try:
            body = r.json()
        except ValueError:
            body = r.text
        if isinstance(body, dict):
            body = body.get('Output', body.get('Balance', ''))
        found = re.search(r'-?\d+', str(body))
        value = int(found.group()) if found else -1
    except Exception as exc:  # noqa: BLE001 — the dashboard must load even if smsoffice.ge doesn't answer
        log.warning('sms balance check failed: %s', exc)
    cache.set('sms:balance', value, timeout=600 if value >= 0 else 120)
    return value if value >= 0 else None


# ---------------------------------------------------------------- "your own design": the workshop's price is ready

DESIGN_TEMPLATES = {
    'ka': 'ტრიადა: თქვენი დიზაინის ფასი მზადაა — {price} ₾/ც. ნახეთ და დაადასტურეთ: {link}',
    'en': 'Triada: your design is priced at {price} GEL each. See and confirm: {link}',
    'ru': 'Триада: цена вашего дизайна — {price} ₾/шт. Посмотреть и подтвердить: {link}',
}


def design_text(request) -> str:
    price = f'{request.quote_price:.2f}'.rstrip('0').rstrip('.')
    text = DESIGN_TEMPLATES.get(request.lang, DESIGN_TEMPLATES['ka']).format(price=price, link=request.link)
    return transliterate(text) if settings.SMS['LATIN'] else text


def notify_design(request):
    """SMS the customer that their design has a price (only when an SMS provider is set up)."""
    if not enabled():
        return False
    from ..models import SmsMessage
    msg = SmsMessage.objects.create(order=None, phone=request.phone, event='design_quoted', text=design_text(request),
                                    reference=uuid.uuid4().hex[:16])
    if settings.SMS.get('SYNC'):
        _deliver(msg.pk)
    else:
        threading.Thread(target=_deliver, args=(msg.pk,), daemon=True).start()
    return True
