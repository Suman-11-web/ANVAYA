"""Database-driven Plans, Entitlements, Subscriptions, Coupons, Payments & SampattuPay integration."""
import uuid
from django.conf import settings
from django.db import models
from apps.accounts.models import Workspace


class Plan(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.SlugField(max_length=40, unique=True)  # free, pro, business, enterprise
    name = models.CharField(max_length=100)
    tagline = models.CharField(max_length=200, blank=True, default="")
    price_inr_monthly = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    is_custom_pricing = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    sort_order = models.IntegerField(default=0)
    # Quota limits (DB-driven and editable via Super Admin)
    monthly_response_limit = models.IntegerField(default=1000)
    storage_limit_mb = models.IntegerField(default=100)
    ai_credits_monthly = models.IntegerField(default=50)
    workflow_runs_monthly = models.IntegerField(default=100)
    max_team_members = models.IntegerField(default=1)
    api_requests_monthly = models.IntegerField(default=1000)
    # Feature entitlements JSON
    features = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["sort_order", "price_inr_monthly"]

    def __str__(self):
        return f"{self.name} (₹{self.price_inr_monthly}/mo)"


class Coupon(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    code = models.CharField(max_length=40, unique=True)
    discount_percent = models.IntegerField(default=10)
    max_redemptions = models.IntegerField(default=100)
    times_redeemed = models.IntegerField(default=0)
    is_active = models.BooleanField(default=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class Subscription(models.Model):
    STATUS_CHOICES = [
        ("active", "Active"),
        ("trialing", "Trialing"),
        ("past_due", "Past Due"),
        ("grace_period", "Grace Period"),
        ("cancelled", "Cancelled"),
        ("expired", "Expired"),
    ]
    CYCLE_CHOICES = [("monthly", "Monthly"), ("annual", "Annual")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.OneToOneField(Workspace, on_delete=models.CASCADE, related_name="subscription")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="subscriptions")
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="active")
    billing_cycle = models.CharField(max_length=16, choices=CYCLE_CHOICES, default="monthly")
    cancel_at_period_end = models.BooleanField(default=False)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    current_period_start = models.DateTimeField(auto_now_add=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    grace_until = models.DateTimeField(null=True, blank=True)
    ai_credits_used = models.IntegerField(default=0)
    responses_used_this_month = models.IntegerField(default=0)
    workflow_runs_this_month = models.IntegerField(default=0)
    api_requests_this_month = models.IntegerField(default=0)
    custom_overrides = models.JSONField(default=dict, blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class PaymentTransaction(models.Model):
    STATUS_CHOICES = [
        ("initiated", "Initiated"),
        ("pending", "Pending Verification"),
        ("verified_success", "Verified Success"),
        ("failed", "Failed"),
        ("refunded", "Refunded"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="payments")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    target_plan = models.ForeignKey(Plan, on_delete=models.PROTECT)
    gateway = models.CharField(max_length=40, default="sampattupay")
    mode = models.CharField(max_length=20, default="sandbox")
    billing_cycle = models.CharField(max_length=16, default="monthly")
    idempotency_key = models.CharField(max_length=120, unique=True)
    gateway_order_id = models.CharField(max_length=160, blank=True, default="", db_index=True)
    gateway_payment_id = models.CharField(max_length=160, blank=True, default="")
    webhook_event_id = models.CharField(max_length=160, blank=True, default="", db_index=True)
    amount_inr = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=10, default="INR")
    coupon_code = models.CharField(max_length=40, blank=True, default="")
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="initiated")
    signature_verified = models.BooleanField(default=False)
    invoice_number = models.CharField(max_length=64, blank=True, default="")
    gateway_payload = models.JSONField(default=dict, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
