"""Billing, Subscriptions, Plans, Lifecycle, Real Usage, Receipts & strict SampattuPay verification views."""
import hashlib
import hmac
import os
import secrets
from datetime import timedelta
from decimal import Decimal
from django.db import models
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from apps.accounts.permissions import get_active_workspace, has_workspace_role
from apps.billing.entitlements import get_workspace_entitlements, get_workspace_usage
from apps.billing.models import Coupon, PaymentTransaction, Plan, Subscription
from apps.core.models import log_audit


class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = [
            "id",
            "code",
            "name",
            "tagline",
            "price_inr_monthly",
            "is_custom_pricing",
            "monthly_response_limit",
            "storage_limit_mb",
            "ai_credits_monthly",
            "workflow_runs_monthly",
            "max_team_members",
            "api_requests_monthly",
            "features",
        ]


class PaymentTransactionSerializer(serializers.ModelSerializer):
    plan_name = serializers.CharField(source="target_plan.name", read_only=True)
    plan_code = serializers.CharField(source="target_plan.code", read_only=True)

    class Meta:
        model = PaymentTransaction
        fields = [
            "id",
            "target_plan",
            "plan_name",
            "plan_code",
            "gateway",
            "mode",
            "billing_cycle",
            "idempotency_key",
            "gateway_order_id",
            "gateway_payment_id",
            "amount_inr",
            "currency",
            "coupon_code",
            "status",
            "signature_verified",
            "invoice_number",
            "verified_at",
            "created_at",
        ]


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def list_plans_view(request):
    plans = Plan.objects.filter(is_active=True)
    return Response(PlanSerializer(plans, many=True).data)


@api_view(["GET"])
def current_subscription_view(request):
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace found."}, status=status.HTTP_404_NOT_FOUND)
    entitlements = get_workspace_entitlements(ws)
    usage = get_workspace_usage(ws)
    payments = PaymentTransaction.objects.filter(workspace=ws)[:30]
    return Response(
        {
            "workspace_id": str(ws.id),
            "entitlements": entitlements,
            "usage": usage,
            "renewal_info": {
                "auto_renew_supported": False,
                "manual_renewal_supported": True,
                "note": "SampattuPay sandbox uses explicit manual renewal orders; no unauthorized auto-billing occurs.",
            },
            "sampattupay_status": {
                "mode": os.environ.get("SAMPATTUPAY_MODE", "sandbox"),
                "live_billing_enabled": False,
                "configured": bool(os.environ.get("SAMPATTUPAY_BASE_URL")),
                "webhook_secret_configured": bool(os.environ.get("SAMPATTUPAY_WEBHOOK_SECRET")),
                "note": "Sandbox/test mode active. Subscriptions activate ONLY after server-side HMAC-verified SampattuPay webhook confirmation.",
            },
            "payments": PaymentTransactionSerializer(payments, many=True).data,
        }
    )


@api_view(["POST"])
def initiate_checkout_view(request):
    ws = get_active_workspace(request)
    if not ws or not has_workspace_role(request.user, ws.id, "admin"):
        return Response({"detail": "Workspace admin permissions required."}, status=status.HTTP_403_FORBIDDEN)

    plan_code = request.data.get("plan_code")
    billing_cycle = str(request.data.get("billing_cycle", "monthly")).strip().lower()
    if billing_cycle not in ("monthly", "annual"):
        billing_cycle = "monthly"
    coupon_code = str(request.data.get("coupon_code", "")).strip().upper()
    idempotency_key = str(request.data.get("idempotency_key", "")).strip() or f"anv_{secrets.token_hex(12)}"

    existing = PaymentTransaction.objects.filter(idempotency_key=idempotency_key, workspace=ws).first()
    if existing:
        return Response(
            {
                "transaction": PaymentTransactionSerializer(existing).data,
                "idempotent_replay": True,
                "verification_required": existing.status != "verified_success",
            }
        )

    plan = Plan.objects.filter(code=plan_code, is_active=True).first()
    if not plan:
        return Response({"detail": "Selected plan not found."}, status=status.HTTP_404_NOT_FOUND)
    if plan.is_custom_pricing:
        return Response({"detail": "Enterprise plans require custom sales onboarding."}, status=status.HTTP_400_BAD_REQUEST)

    # Free plan downgrade does not require gateway payment
    if plan.price_inr_monthly <= 0:
        sub, _ = Subscription.objects.get_or_create(workspace=ws, defaults={"plan": plan})
        sub.plan = plan
        sub.status = "active"
        sub.cancel_at_period_end = False
        sub.current_period_end = None
        sub.grace_until = None
        sub.save()
        log_audit("billing.plan_changed", "subscription", sub.id, actor=request.user, workspace_id=ws.id, metadata={"plan": plan.code}, request=request)
        return Response({"detail": "Switched to Anvaya Free plan.", "entitlements": get_workspace_entitlements(ws)})

    base_monthly = Decimal(plan.price_inr_monthly)
    amount = (base_monthly * Decimal("12") * Decimal("0.80")).quantize(Decimal("0.01")) if billing_cycle == "annual" else base_monthly
    applied_coupon = ""
    if coupon_code:
        coupon = Coupon.objects.filter(code=coupon_code, is_active=True).first()
        if coupon and coupon.times_redeemed < coupon.max_redemptions:
            if not coupon.expires_at or coupon.expires_at > timezone.now():
                discount = (amount * Decimal(coupon.discount_percent)) / Decimal(100)
                amount = max(Decimal("0.00"), (amount - discount).quantize(Decimal("0.01")))
                applied_coupon = coupon.code

    tx = PaymentTransaction.objects.create(
        workspace=ws,
        user=request.user,
        target_plan=plan,
        gateway="sampattupay",
        mode=os.environ.get("SAMPATTUPAY_MODE", "sandbox"),
        billing_cycle=billing_cycle,
        idempotency_key=idempotency_key,
        gateway_order_id=f"SP_ORD_{secrets.token_hex(8).upper()}",
        amount_inr=amount,
        currency="INR",
        coupon_code=applied_coupon,
        status="pending",
    )
    log_audit(
        "billing.checkout_initiated",
        "payment",
        tx.id,
        actor=request.user,
        workspace_id=ws.id,
        metadata={"plan": plan.code, "amount": str(amount), "billing_cycle": billing_cycle},
        request=request,
    )
    return Response(
        {
            "transaction": PaymentTransactionSerializer(tx).data,
            "verification_required": True,
            "note": "Subscription activates ONLY after authenticated server-side SampattuPay webhook verification.",
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
def cancel_subscription_view(request):
    ws = get_active_workspace(request)
    if not ws or not has_workspace_role(request.user, ws.id, "admin"):
        return Response({"detail": "Workspace admin permissions required."}, status=status.HTTP_403_FORBIDDEN)
    sub = Subscription.objects.select_related("plan").filter(workspace=ws).first()
    if not sub or sub.plan.price_inr_monthly <= 0:
        return Response({"detail": "Workspace is already on the Free plan."}, status=status.HTTP_400_BAD_REQUEST)
    sub.cancel_at_period_end = True
    sub.cancelled_at = timezone.now()
    sub.save(update_fields=["cancel_at_period_end", "cancelled_at", "updated_at"])
    log_audit("billing.subscription_cancel_scheduled", "subscription", sub.id, actor=request.user, workspace_id=ws.id, request=request)
    return Response(
        {
            "detail": "Subscription will not renew after the current period ends. All existing workspace data remains safe.",
            "entitlements": get_workspace_entitlements(ws),
        }
    )


@api_view(["POST"])
def manual_renew_subscription_view(request):
    """Create a manual renewal SampattuPay order for the current paid plan."""
    ws = get_active_workspace(request)
    if not ws or not has_workspace_role(request.user, ws.id, "admin"):
        return Response({"detail": "Workspace admin permissions required."}, status=status.HTTP_403_FORBIDDEN)
    sub = Subscription.objects.select_related("plan").filter(workspace=ws).first()
    if not sub or sub.plan.price_inr_monthly <= 0:
        return Response({"detail": "No paid subscription to renew."}, status=status.HTTP_400_BAD_REQUEST)

    tx = PaymentTransaction.objects.create(
        workspace=ws,
        user=request.user,
        target_plan=sub.plan,
        gateway="sampattupay",
        mode=os.environ.get("SAMPATTUPAY_MODE", "sandbox"),
        billing_cycle=sub.billing_cycle,
        idempotency_key=f"renew_{secrets.token_hex(10)}",
        gateway_order_id=f"SP_RNW_{secrets.token_hex(8).upper()}",
        amount_inr=sub.plan.price_inr_monthly,
        currency="INR",
        status="pending",
    )
    log_audit("billing.manual_renewal_initiated", "payment", tx.id, actor=request.user, workspace_id=ws.id, request=request)
    return Response(
        {
            "transaction": PaymentTransactionSerializer(tx).data,
            "verification_required": True,
            "note": "Manual renewal order created. Subscription extends after verified SampattuPay webhook.",
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET"])
def payment_receipt_view(request, payment_id):
    """Downloadable plain-text/JSON receipt for a verified workspace payment."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    tx = PaymentTransaction.objects.select_related("target_plan", "workspace").filter(
        id=payment_id, workspace=ws
    ).first()
    if not tx:
        return Response({"detail": "Payment transaction not found."}, status=status.HTTP_404_NOT_FOUND)
    if tx.status != "verified_success":
        return Response({"detail": "Receipt is only available for verified payments."}, status=status.HTTP_400_BAD_REQUEST)

    if request.query_params.get("download") == "1":
        lines = [
            "ANVAYA (अन्वय) — PAYMENT RECEIPT",
            "=" * 46,
            f"Invoice Number : {tx.invoice_number}",
            f"Workspace      : {tx.workspace.name}",
            f"Plan           : {tx.target_plan.name} ({tx.billing_cycle})",
            f"Amount Paid    : {tx.currency} {tx.amount_inr}",
            f"Gateway        : {tx.gateway} ({tx.mode})",
            f"Order ID       : {tx.gateway_order_id}",
            f"Payment ID     : {tx.gateway_payment_id}",
            f"Verified At    : {tx.verified_at.isoformat() if tx.verified_at else ''}",
            "Status         : VERIFIED SUCCESS (HMAC-SHA256 Verified)",
        ]
        resp = HttpResponse("\n".join(lines), content_type="text/plain; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="{tx.invoice_number or tx.id}.txt"'
        return resp

    return Response(
        {
            "invoice_number": tx.invoice_number,
            "workspace_name": tx.workspace.name,
            "plan_name": tx.target_plan.name,
            "billing_cycle": tx.billing_cycle,
            "amount_inr": str(tx.amount_inr),
            "currency": tx.currency,
            "gateway": tx.gateway,
            "mode": tx.mode,
            "gateway_order_id": tx.gateway_order_id,
            "gateway_payment_id": tx.gateway_payment_id,
            "verified_at": tx.verified_at.isoformat() if tx.verified_at else None,
        }
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def sampattupay_webhook_view(request):
    """
    Server-side authenticated callback for SampattuPay.
    Validates HMAC-SHA256 signature, order_id, amount_inr, currency, status,
    event replay protection, and idempotency before activating any subscription.
    Never activates subscriptions from unverified frontend redirects.
    """
    webhook_secret = os.environ.get("SAMPATTUPAY_WEBHOOK_SECRET", "")
    signature = request.headers.get("X-SampattuPay-Signature", "")
    if not webhook_secret:
        return Response(
            {"detail": "SampattuPay webhook secret is not configured on this server."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    expected_sig = hmac.new(webhook_secret.encode("utf-8"), request.body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_sig, signature):
        return Response({"detail": "Invalid payment webhook signature."}, status=status.HTTP_403_FORBIDDEN)

    order_id = str(request.data.get("order_id", "")).strip()
    payment_id = str(request.data.get("payment_id", "")).strip()
    event_id = str(request.data.get("event_id", "")).strip()
    event_status = str(request.data.get("status", "")).lower()
    reported_currency = str(request.data.get("currency", "INR")).upper()
    reported_amount = request.data.get("amount_inr")

    tx = PaymentTransaction.objects.select_related("workspace", "target_plan").filter(gateway_order_id=order_id).first()
    if not tx:
        return Response({"detail": "Order not found."}, status=status.HTTP_404_NOT_FOUND)

    # Idempotency & replay check
    if tx.status == "verified_success":
        return Response({"detail": "Already processed.", "invoice_number": tx.invoice_number, "idempotent": True})
    if event_id and PaymentTransaction.objects.filter(webhook_event_id=event_id).exclude(pk=tx.pk).exists():
        return Response({"detail": "Duplicate webhook event_id rejected."}, status=status.HTTP_409_CONFLICT)

    # Strict currency & amount verification (prevents amount tampering)
    if reported_currency != tx.currency:
        return Response({"detail": f"Currency mismatch: expected {tx.currency}, got {reported_currency}."}, status=status.HTTP_400_BAD_REQUEST)
    if reported_amount is not None:
        try:
            if Decimal(str(reported_amount)).quantize(Decimal("0.01")) != Decimal(tx.amount_inr).quantize(Decimal("0.01")):
                return Response(
                    {"detail": f"Amount mismatch: expected {tx.amount_inr}, got {reported_amount}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        except Exception:
            return Response({"detail": "Invalid amount_inr format."}, status=status.HTTP_400_BAD_REQUEST)

    if event_status in ("paid", "success", "captured"):
        tx.status = "verified_success"
        tx.gateway_payment_id = payment_id
        tx.webhook_event_id = event_id
        tx.signature_verified = True
        tx.verified_at = timezone.now()
        tx.invoice_number = f"INV-ANV-{timezone.now().strftime('%Y%m')}-{str(tx.id)[:6].upper()}"
        tx.gateway_payload = request.data
        tx.save()

        days = 365 if tx.billing_cycle == "annual" else 30
        now = timezone.now()
        sub, _ = Subscription.objects.get_or_create(workspace=tx.workspace, defaults={"plan": tx.target_plan})
        sub.plan = tx.target_plan
        sub.status = "active"
        sub.billing_cycle = tx.billing_cycle
        sub.cancel_at_period_end = False
        sub.current_period_start = now
        sub.current_period_end = now + timedelta(days=days)
        sub.grace_until = sub.current_period_end + timedelta(days=5)
        sub.save()

        if tx.coupon_code:
            Coupon.objects.filter(code=tx.coupon_code).update(times_redeemed=models.F("times_redeemed") + 1)

        log_audit(
            "billing.payment_verified",
            "payment",
            tx.id,
            workspace_id=tx.workspace_id,
            metadata={"plan": tx.target_plan.code, "invoice": tx.invoice_number},
            request=request,
        )
        return Response({"detail": "Payment verified and subscription activated.", "invoice_number": tx.invoice_number})

    tx.status = "failed"
    tx.webhook_event_id = event_id
    tx.gateway_payload = request.data
    tx.save()
    return Response({"detail": "Payment marked as failed."})
