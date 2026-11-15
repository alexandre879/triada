from django.apps import AppConfig


class ShopConfig(AppConfig):
    default = True
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'shop'
    verbose_name = 'მაღაზია'

    def ready(self):
        # let Pillow (and Django's image validation) read iPhone HEIC photos
        try:
            from pillow_heif import register_heif_opener
            register_heif_opener()
        except ImportError:  # optional
            pass
