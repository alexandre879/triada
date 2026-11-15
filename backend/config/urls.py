from django.contrib import admin
from django.urls import include, path, re_path

from shop.views import spa

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('shop.urls')),
    # everything else is the React storefront (client-side routes: /checkout, /order/…)
    re_path(r'^(?!api/|admin/|static/).*$', spa, name='spa'),
]
