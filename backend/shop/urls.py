from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.urls import include, path, re_path
from rest_framework.routers import DefaultRouter

from . import account_views, design, geo, reviews, views
from .assistant.views import AssistantChatView


def api_not_found(request, *args, **kwargs):
    return JsonResponse({'error': 'not_found'}, status=404)

router = DefaultRouter(trailing_slash=True)
router.register('products', views.ProductViewSet, basename='product')

urlpatterns = [
    path('health/', views.health, name='health'),
    path('catalog/', views.catalog, name='catalog'),
    path('cart/quote/', views.QuoteView.as_view(), name='cart-quote'),
    path('orders/', views.OrderCreateView.as_view(), name='order-create'),
    path('orders/saved/', views.SavedOrdersView.as_view(), name='orders-saved'),
    path('orders/<str:number>/', views.OrderLookupView.as_view(), name='order-lookup'),
    path('orders/<str:number>/pay/', views.OrderPayView.as_view(), name='order-pay'),
    path('orders/<str:number>/cancel/', views.OrderCancelView.as_view(), name='order-cancel'),
    path('orders/<str:number>/payment/', views.OrderPaymentStatusView.as_view(), name='order-payment-status'),
    path('payments/<str:provider>/callback/', views.PaymentCallbackView.as_view(), name='payment-callback'),
    path('payments/test/<uuid:payment_uuid>/', views.test_bank, name='test-bank'),
    path('sms/smsoffice/<str:token>/', csrf_exempt(views.sms_report), name='sms-report'),
    path('auth/code/', account_views.RequestCodeView.as_view(), name='auth-code'),
    path('auth/verify/', account_views.VerifyCodeView.as_view(), name='auth-verify'),
    path('auth/logout/', account_views.LogoutView.as_view(), name='auth-logout'),
    path('account/', account_views.MeView.as_view(), name='account'),
    path('account/orders/', account_views.MyOrdersView.as_view(), name='account-orders'),
    path('account/wishlist/', account_views.WishlistView.as_view(), name='account-wishlist'),
    path('geo/reverse/', geo.ReverseGeocodeView.as_view(), name='geo-reverse'),
    path('products/<slug:slug>/reviews/', reviews.ProductReviewsView.as_view(), name='product-reviews'),
    path('account/reviewable/', reviews.ReviewableView.as_view(), name='account-reviewable'),
    path('assistant/chat/', AssistantChatView.as_view(), name='assistant-chat'),
    path('design/', design.DesignCreateView.as_view(), name='design-create'),
    path('design/<str:number>/', design.DesignDetailView.as_view(), name='design-detail'),
    path('design/<str:number>/accept/', design.DesignAcceptView.as_view(), name='design-accept'),
    path('design/<str:number>/decline/', design.DesignDeclineView.as_view(), name='design-decline'),
    path('', include(router.urls)),
    re_path(r'^.*$', api_not_found),
]
