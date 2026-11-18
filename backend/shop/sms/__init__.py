"""
Customer SMS: sign-in codes, and every step of an order — received, confirmed, being made, handed to the courier
(courier name, tracking code and the courier's hotline), delivered, cancelled.

Off until SMS_PROVIDER is set. Providers: smsoffice (smsoffice.ge), gosms (gosms.ge), twilio.
Georgian text is sent in Latin letters by default (SMS_LATIN): 160 characters per SMS instead of 70.
"""
import logging
import threading

import requests
from django.conf import settings

log = logging.getLogger('shop')

TRANSLIT = dict(zip(
    'აბგდევზთიკლმნოპჟრსტუფქღყშჩცძწჭხჯჰ',
    ['a', 'b', 'g', 'd', 'e', 'v', 'z', 't', 'i', 'k', 'l', 'm', 'n', 'o', 'p', 'zh', 'r', 's', 't', 'u', 'p', 'k',
     'gh', 'q', 'sh', 'ch', 'ts', 'dz', 'ts', 'ch', 'kh', 'j', 'h'],
))
SYMBOLS = {'₾': 'GEL', '„': '"', '“': '"', '”': '"', '—': '-', '–': '-'}

# one message per step of the order (settings.SMS['EVENTS'] chooses which are sent); {link} = live status page
TEMPLATES = {
    'ka': {
        'created': 'ტრიადა: შეკვეთა {number} მიღებულია ({total} ₾). სტატუსს ნახავთ აქ: {link}',
        'confirmed': 'ტრიადა: შეკვეთა {number} დადასტურდა. {link}',
        'in_production': 'ტრიადა: შეკვეთა {number} მზადდება სახელოსნოში. {link}',
        'shipped': 'ტრიადა: შეკვეთა {number} გადაეცა კურიერს{courier}.{tracking}{hotline} {link}',
        'shipped_pickup': 'ტრიადა: შეკვეთა {number} მზადაა — შეგიძლიათ წაიღოთ სახელოსნოდან. {link}',
        'delivered': 'ტრიადა: შეკვეთა {number} მიწოდებულია. გმადლობთ! შეაფასეთ: {account}',
        'cancelled': 'ტრიადა: შეკვეთა {number} გაუქმდა. {link}',
        '_courier': ' ({name})', '_tracking': ' გზავნილის კოდი: {code}.', '_hotline': ' კურიერის ცხელი ხაზი: {phone}.',
    },
    'en': {
        'created': 'Triada: order {number} received ({total} GEL). Live status: {link}',
        'confirmed': 'Triada: order {number} is confirmed. {link}',
        'in_production': 'Triada: order {number} is being made in our workshop. {link}',
        'shipped': 'Triada: order {number} was handed to the courier{courier}.{tracking}{hotline} {link}',
        'shipped_pickup': 'Triada: order {number} is ready to pick up from the workshop. {link}',
        'delivered': 'Triada: order {number} was delivered. Thank you! Rate it: {account}',
        'cancelled': 'Triada: order {number} was cancelled. {link}',
        '_courier': ' ({name})', '_tracking': ' Tracking code: {code}.', '_hotline': ' Courier hotline: {phone}.',
    },
}


def transliterate(text: str) -> str:
    return ''.join(TRANSLIT.get(ch, SYMBOLS.get(ch, ch)) for ch in text)


def render(order, event: str) -> str:
    lang = 'en' if order.lang == 'en' else 'ka'
    t = TEMPLATES[lang]
    total = f'{order.total:.0f}' if order.total == int(order.total) else f'{order.total}'
    site = settings.PAYMENTS['SITE_URL'].replace('https://', '').replace('http://', '')
    link = f'{site}/order/{order.number}'
    if event == 'shipped' and order.shipping_method == 'pickup':
        event = 'shipped_pickup'
    text = t[event].format(
        number=order.number, total=total, link=link, account=f'{site}/account',
        courier=t['_courier'].format(name=order.courier_name) if order.courier_name else '',
        tracking=t['_tracking'].format(code=order.tracking_code) if order.tracking_code else '',
        hotline=t['_hotline'].format(phone=order.courier_phone) if order.courier_phone else '')
    return transliterate(text) if settings.SMS['LATIN'] else text


def _send_smsoffice(phone: str, text: str):
    r = requests.get('https://smsoffice.ge/api/v2/send/', timeout=10, params={
        'key': settings.SMS['SMSOFFICE_KEY'], 'destination': phone.lstrip('+'), 'sender': settings.SMS['SENDER'],
        'content': text, 'urgent': 'true'})
    r.raise_for_status()
    body = r.json() if 'json' in r.headers.get('content-type', '') else {}
    if body.get('Success') is False:
        raise RuntimeError(f"smsoffice: {body.get('Message') or body}")


def _send_gosms(phone: str, text: str):
    r = requests.get('https://api.gosms.ge/api/sendsms', timeout=10, params={
        'api_key': settings.SMS['GOSMS_KEY'], 'to': phone.lstrip('+'), 'from': settings.SMS['SENDER'],
        'text': text, 'urgent': 'true'})
    r.raise_for_status()
    body = r.json() if 'json' in r.headers.get('content-type', '') else {}
    if body.get('success') is False:
        raise RuntimeError(f'gosms: {body}')


def _send_twilio(phone: str, text: str):
    sid, token = settings.SMS['TWILIO_ACCOUNT_SID'], settings.SMS['TWILIO_AUTH_TOKEN']
    r = requests.post(f'https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json', timeout=10, auth=(sid, token),
                      data={'To': phone, 'From': settings.SMS['SENDER'], 'Body': text})
    if r.status_code >= 400:
        raise RuntimeError(f'twilio {r.status_code}: {r.text[:200]}')


PROVIDERS = {'smsoffice': _send_smsoffice, 'gosms': _send_gosms, 'twilio': _send_twilio}


def enabled() -> bool:
    cfg = settings.SMS
    keys = {'smsoffice': cfg['SMSOFFICE_KEY'], 'gosms': cfg['GOSMS_KEY'],
            'twilio': cfg['TWILIO_ACCOUNT_SID'] and cfg['TWILIO_AUTH_TOKEN']}
    return bool(cfg['PROVIDER'] in PROVIDERS and keys.get(cfg['PROVIDER']))


def _deliver(phone: str, text: str, number: str, event: str):
    try:
        PROVIDERS[settings.SMS['PROVIDER']](phone, text)
        log.info('sms %s sent for %s', event, number)
    except Exception as exc:  # an SMS problem must never break an order
        log.warning('sms %s failed for %s: %s', event, number, exc)


CODE_TEMPLATES = {
    'ka': 'ტრიადა: შესვლის კოდი {code}. არავის გაუზიაროთ.',
    'en': 'Triada: your sign-in code is {code}. Do not share it.',
}


def send_code(phone: str, code: str, lang: str = 'ka') -> None:
    """Sign-in code SMS. Sent synchronously: the customer is waiting for it, and a failure must be reported.
    The last line is the standard one-time-code format, so phones offer to fill the code in automatically."""
    text = CODE_TEMPLATES['en' if lang == 'en' else 'ka'].format(code=code)
    if settings.SMS['LATIN']:
        text = transliterate(text)
    host = settings.PAYMENTS['SITE_URL'].split('://')[-1].split('/')[0]
    PROVIDERS[settings.SMS['PROVIDER']](phone, f'{text}\n\n@{host} #{code}')


def notify(order, event: str):
    """Send the SMS for this moment of the order, if that moment is switched on."""
    if not enabled() or event not in settings.SMS['EVENTS'] or event not in TEMPLATES['ka']:
        return False
    args = (order.phone, render(order, event), order.number, event)
    if settings.SMS.get('SYNC'):
        _deliver(*args)
    else:
        threading.Thread(target=_deliver, args=args, daemon=True).start()
    return True
