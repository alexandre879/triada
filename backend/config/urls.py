from django.contrib import admin
from django.urls import include, path, re_path

from shop.views import robots, sitemap, spa

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('shop.urls')),
    path('sitemap.xml', sitemap, name='sitemap'),
    path('robots.txt', robots, name='robots'),
    # everything else is the React storefront (client-side routes: /checkout, /order/…)
    re_path(r'^(?!api/|admin/|static/|sitemap\.xml|robots\.txt).*$', spa, name='spa'),
]
