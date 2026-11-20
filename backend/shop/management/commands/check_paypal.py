"""Is PayPal ready? Checks the keys with PayPal itself, the exchange rate, checkout and the webhook.

    docker compose exec web python backend/manage.py check_paypal     (on the server; deploy/set-paypal.sh runs it)

Nothing is charged and nothing is changed.
"""
from django.conf import settings
from django.core.management.base import BaseCommand

from shop.payments import enabled_providers
from shop.payments.http import PaymentError
from shop.payments.paypal import PayPal


class Command(BaseCommand):
    help = 'Check that PayPal is set up: keys accepted by PayPal, exchange rate, checkout, webhook.'

    def handle(self, *args, **options):
        ok, warn, bad = (lambda m: self.stdout.write(self.style.SUCCESS(f'✓ {m}')),
                         lambda m: self.stdout.write(self.style.WARNING(f'! {m}')),
                         lambda m: self.stdout.write(self.style.ERROR(f'✗ {m}')))
        paypal = PayPal()
        cfg = paypal.cfg
        missing = [name for name, key in (('PAYPAL_CLIENT_ID', 'CLIENT_ID'), ('PAYPAL_CLIENT_SECRET', 'CLIENT_SECRET')) if not cfg[key]]
        if missing:
            bad(f"PayPal keys not set yet: {', '.join(missing)} — run: bash deploy/set-paypal.sh")
            return
        if paypal.sandbox and not settings.PAYMENTS['TEST_MODE']:
            bad('PAYPAL_MODE is "sandbox" (test money) — the live shop needs Live keys and PAYPAL_MODE=live')
            return
        ok(f"keys set ({'Live — real payments' if not paypal.sandbox else 'Sandbox — test money'}), Client ID …{cfg['CLIENT_ID'][-6:]}")

        try:
            paypal._token()
        except PaymentError as exc:
            if 'HTTP 401' in str(exc):
                bad('PayPal refused the keys — check the Client ID and Secret, and that they are from the "Live" tab')
            else:
                bad(f'could not reach PayPal: {exc}')
            return
        ok('PayPal accepted the keys')

        quote = paypal.quote(1)
        if not quote:
            bad("no exchange rate from the National Bank of Georgia — PayPal stays hidden at checkout until there is one")
            return
        currency, _, rate = quote
        markup = f" + {cfg['RATE_MARKUP']}%" if cfg['RATE_MARKUP'] else ''
        ok(f'customers pay in {currency}: 1 {currency} = {rate} ₾ (National Bank of Georgia){markup}')

        if 'paypal' in enabled_providers():
            ok('checkout offers PayPal')
        else:
            bad('checkout does not offer PayPal')

        url = f"{settings.PAYMENTS['SITE_URL']}/api/payments/paypal/callback/"
        try:
            registered = paypal.webhook_urls()
        except PaymentError:
            warn('could not read the webhooks of this PayPal app')
            return
        if url in registered:
            ok(f'webhook registered: {url}')
        else:
            warn(f'webhook not registered (recommended): add {url} in developer.paypal.com → your app → Webhooks')
