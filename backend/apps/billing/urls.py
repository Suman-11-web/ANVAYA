from django.urls import path
from apps.billing.views import (
    cancel_subscription_view,
    current_subscription_view,
    initiate_checkout_view,
    list_plans_view,
    manual_renew_subscription_view,
    payment_receipt_view,
    sampattupay_webhook_view,
)

urlpatterns = [
    path("plans/", list_plans_view, name="billing-plans"),
    path("subscription/", current_subscription_view, name="billing-subscription"),
    path("subscription/cancel/", cancel_subscription_view, name="billing-cancel"),
    path("subscription/renew/", manual_renew_subscription_view, name="billing-renew"),
    path("checkout/", initiate_checkout_view, name="billing-checkout"),
    path("payments/<uuid:payment_id>/receipt/", payment_receipt_view, name="billing-receipt"),
    path("webhooks/sampattupay/", sampattupay_webhook_view, name="sampattupay-webhook"),
]
