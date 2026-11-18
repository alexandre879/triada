import json
from datetime import timedelta
from pathlib import Path

from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from shop.models import Product

SEED = Path(__file__).resolve().parents[2] / 'seed' / 'catalog.json'


class Command(BaseCommand):
    help = 'Load the starter catalogue (shop/seed/catalog.json). Existing products are left untouched unless --update.'

    def add_arguments(self, parser):
        parser.add_argument('--update', action='store_true',
                            help='Also refresh texts/options of existing products (keeps admin prices and visibility).')

    @transaction.atomic
    def handle(self, *args, update=False, **opts):
        data = json.loads(SEED.read_text(encoding='utf-8'))
        now = timezone.now()
        created = updated = 0
        for i, p in enumerate(data['products']):
            fields = {
                'category': p['cat'], 'art': p['art'],
                'name_ka': p['name']['ka'], 'name_en': p['name']['en'],
                'short_ka': p['short']['ka'], 'short_en': p['short']['en'],
                'details_ka': p['details']['ka'], 'details_en': p['details']['en'],
                'care_ka': p['care']['ka'], 'care_en': p['care']['en'],
                'name_ru': p['name'].get('ru', ''), 'short_ru': p['short'].get('ru', ''),
                'details_ru': p['details'].get('ru', []), 'care_ru': p['care'].get('ru', ''),
                'colors': p['colors'], 'has_sizes': bool(p.get('sizes')),
                'personalizable': bool(p.get('personal')),
                'personalization_included': bool(p.get('personalIncluded')),
                'badges': p.get('badges', []), 'workshop_photo': p.get('photo', ''),
                'popularity': p.get('pop', 50), 'sort_order': i,
            }
            product = Product.objects.filter(slug=p['id']).first()
            if product is None:
                # 'added' (1–10) in the seed orders "newest first"
                Product.objects.create(slug=p['id'], price=p['price'],
                                       created_at=now - timedelta(days=10 - p.get('added', 0)), **fields)
                created += 1
            elif update:
                for k, v in fields.items():
                    setattr(product, k, v)
                product.save()
                updated += 1
            else:
                # existing products keep your edits; only Russian texts that are still empty are filled in
                blank = {k: v for k, v in fields.items() if k.endswith('_ru') and v and not getattr(product, k)}
                if blank:
                    Product.objects.filter(pk=product.pk).update(**blank)
                    updated += 1
        if opts['verbosity']:
            self.stdout.write(self.style.SUCCESS(f'Catalogue: {created} created, {updated} updated.'))
