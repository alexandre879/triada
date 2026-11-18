from django.conf import settings
from django.contrib import admin
from django.urls import include, path, re_path
from django.views.generic import RedirectView

from shop.views import media, robots, sitemap, spa

urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path('api/', include('shop.urls')),
    path('sitemap.xml', sitemap, name='sitemap'),
    path('robots.txt', robots, name='robots'),
    path('corporate', RedirectView.as_view(url='/', permanent=True)),  # the corporate page was removed
]
if not settings.S3_BUCKET:  # photos stored on local disk
    urlpatterns.append(re_path(r'^media/(?P<path>.+)$', media, name='media'))
# everything else is the React storefront (client-side routes: /checkout, /order/…)
urlpatterns.append(re_path(r'^(?!api/|static/|media/|sitemap\.xml|robots\.txt|%s).*$' % settings.ADMIN_URL.rstrip('/'), spa, name='spa'))
