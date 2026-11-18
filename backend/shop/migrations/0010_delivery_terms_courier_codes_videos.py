from django.db import migrations, models

import shop.models


class Migration(migrations.Migration):
    dependencies = [('shop', '0009_gift_orders')]

    operations = [
        migrations.AlterField(
            model_name='order', name='shipping_method',
            field=models.CharField('მიწოდება', max_length=20, choices=[
                ('tbilisi_express', 'თბილისი — მეორე დღეს'), ('tbilisi', 'თბილისი — კვირის განმავლობაში'),
                ('regions', 'რეგიონი — ქალაქი'), ('village', 'რეგიონი — სოფელი'), ('township', 'რეგიონი — დაბა'),
                ('pickup', 'თვითგატანა')]),
        ),
        migrations.AddField(model_name='order', name='terms_accepted_at',
                            field=models.DateTimeField('პირობებს დაეთანხმა', null=True, blank=True)),
        migrations.AddField(model_name='order', name='terms_version',
                            field=models.CharField('პირობების ვერსია', max_length=20, blank=True)),
        migrations.AddField(model_name='order', name='courier_name',
                            field=models.CharField('საკურიერო სამსახური', max_length=60, blank=True)),
        migrations.AddField(model_name='order', name='courier_phone',
                            field=models.CharField('კურიერის ცხელი ხაზი', max_length=30, blank=True)),
        migrations.AddField(model_name='order', name='tracking_code',
                            field=models.CharField('თრექინგ კოდი', max_length=60, blank=True,
                                                   help_text='კურიერის გზავნილის ნომერი — კლიენტი ნახავს შეკვეთის გვერდზე და SMS-ში')),
        migrations.AddField(model_name='orderitem', name='product_code',
                            field=models.CharField('პროდუქტის კოდი', max_length=12, blank=True)),
        # filled in by the next migration, then made required + unique
        migrations.AddField(model_name='product', name='code',
                            field=models.CharField('პროდუქტის კოდი', max_length=12, null=True, editable=False)),
        migrations.AddField(model_name='review', name='video',
                            field=models.FileField('ვიდეო', upload_to=shop.models.review_video_path, blank=True)),
        migrations.AddField(model_name='review', name='video_approved',
                            field=models.BooleanField('ვიდეო დამტკიცებულია', default=False,
                                                      help_text='მონიშნეთ, როცა ვიდეოს ნახავთ — მხოლოდ ამის შემდეგ გამოჩნდება საიტზე')),
    ]
