"""Give every existing product its code (BLT-1001, …) in catalogue order, and copy it onto past order lines."""
from django.db import migrations

PREFIX = {'belts': 'BLT', 'wallets': 'WLT', 'accessories': 'ACC', 'nardi': 'NRD', 'bags': 'BAG', 'sets': 'SET'}


def fill(apps, schema_editor):
    Product = apps.get_model('shop', 'Product')
    OrderItem = apps.get_model('shop', 'OrderItem')
    n = 1000
    for p in Product.objects.order_by('sort_order', 'id'):
        n += 1
        p.code = f"{PREFIX.get(p.category, 'TRD')}-{n}"
        p.save(update_fields=['code'])
    for item in OrderItem.objects.filter(product__isnull=False).select_related('product'):
        item.product_code = item.product.code
        item.save(update_fields=['product_code'])


class Migration(migrations.Migration):
    dependencies = [('shop', '0010_delivery_terms_courier_codes_videos')]
    operations = [migrations.RunPython(fill, migrations.RunPython.noop)]
