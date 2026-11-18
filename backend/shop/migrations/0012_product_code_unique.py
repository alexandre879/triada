from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [('shop', '0011_product_codes_fill')]

    operations = [
        migrations.AlterField(
            model_name='product', name='code',
            field=models.CharField('პროდუქტის კოდი', max_length=12, unique=True, editable=False,
                                   help_text='ავტომატურად ენიჭება ახალ პროდუქტს'),
        ),
    ]
