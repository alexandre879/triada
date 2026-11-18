"""Orders now have three steps: received (new) → confirmed → shipped (+ cancelled).
"being made" becomes confirmed, "delivered" becomes shipped — in orders and in their history."""
from django.db import migrations, models

STEPS = [('new', 'მიღებულია'), ('confirmed', 'დადასტურებულია'), ('shipped', 'გამოგზავნილია'), ('cancelled', 'გაუქმებული')]
MERGE = {'in_production': 'confirmed', 'delivered': 'shipped'}


def merge(apps, schema_editor):
    Order = apps.get_model('shop', 'Order')
    OrderEvent = apps.get_model('shop', 'OrderEvent')
    for old, new in MERGE.items():
        Order.objects.filter(status=old).update(status=new)
        for event in OrderEvent.objects.filter(status=old):
            # keep one event per step: the earlier one already says when the order got there
            if OrderEvent.objects.filter(order_id=event.order_id, status=new).exists():
                event.delete()
            else:
                event.status = new
                event.save(update_fields=['status'])


class Migration(migrations.Migration):
    dependencies = [('shop', '0013_sms_messages')]
    operations = [
        migrations.RunPython(merge, migrations.RunPython.noop),
        migrations.AlterField(model_name='order', name='status',
                              field=models.CharField('სტატუსი', max_length=20, choices=STEPS, default='new', db_index=True)),
        migrations.AlterField(model_name='orderevent', name='status',
                              field=models.CharField('სტატუსი', max_length=20, choices=STEPS)),
    ]
