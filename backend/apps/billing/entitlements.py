"""Centralized atomic server-side subscription entitlement, lifecycle, and quota enforcement."""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from apps.accounts.models import WorkspaceInvitation, WorkspaceMembership
from apps.billing.models import Plan, Subscription


def _ensure_subscription(workspace) -> Subscription:
    sub = Subscription.objects.select_related("plan").filter(workspace=workspace).first()
    if sub:
        # Evaluate expiration / grace period automatically without deleting data
        now = timezone.now()
        if sub.plan.price_inr_monthly > 0 and sub.current_period_end and sub.current_period_end < now:
            if sub.grace_until and sub.grace_until >= now:
                if sub.status != "grace_period":
                    sub.status = "grace_period"
                    sub.save(update_fields=["status", "updated_at"])
            elif sub.status not in ("expired", "cancelled"):
                sub.status = "expired"
                sub.save(update_fields=["status", "updated_at"])
        return sub

    free_plan = Plan.objects.filter(code="free").first()
    if not free_plan:
        free_plan = Plan.objects.create(
            code="free",
            name="Anvaya Free",
            price_inr_monthly=0,
            monthly_response_limit=1000,
            storage_limit_mb=100,
            ai_credits_monthly=50,
            workflow_runs_monthly=100,
            max_team_members=2,
            api_requests_monthly=1000,
            features={"custom_roles": False, "remove_branding": False, "custom_domains": True},
        )
    return Subscription.objects.create(workspace=workspace, plan=free_plan, status="active")


def get_workspace_usage(workspace) -> dict:
    """Compute real database-backed usage across all workspace resources."""
    from apps.ecosystem.models import APIRequestLog, CustomDomain, WorkspaceAPIKey
    from apps.forms_studio.models import Form, FormResponse

    now = timezone.now()
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    active_members = WorkspaceMembership.objects.filter(workspace=workspace).count()
    pending_invites = WorkspaceInvitation.objects.filter(
        workspace=workspace, status="pending", expires_at__gt=now
    ).count()
    forms_count = Form.objects.filter(workspace=workspace, is_trashed=False).count()
    responses_this_month = FormResponse.objects.filter(
        form__workspace=workspace, is_simulation=False, submitted_at__gte=month_start
    ).count()
    api_requests_this_month = APIRequestLog.objects.filter(
        workspace=workspace, created_at__gte=month_start
    ).count()
    api_keys_active = WorkspaceAPIKey.objects.filter(workspace=workspace, is_active=True).count()
    custom_domains_count = CustomDomain.objects.filter(workspace=workspace).count()

    return {
        "active_members": active_members,
        "pending_invitations": pending_invites,
        "total_seats_committed": active_members + pending_invites,
        "forms_count": forms_count,
        "responses_this_month": responses_this_month,
        "storage_used_bytes": int(workspace.storage_used_bytes or 0),
        "storage_used_mb": round(int(workspace.storage_used_bytes or 0) / (1024 * 1024), 2),
        "api_requests_this_month": api_requests_this_month,
        "api_keys_active": api_keys_active,
        "custom_domains_count": custom_domains_count,
    }


def get_workspace_entitlements(workspace) -> dict:
    sub = _ensure_subscription(workspace)
    plan = sub.plan
    overrides = sub.custom_overrides or {}
    ws_limits = getattr(workspace, "custom_limits", None) or {}
    features = dict(plan.features or {})
    # Sensible plan-tier feature defaults
    if plan.code in ("business", "enterprise"):
        features.setdefault("custom_roles", True)
        features.setdefault("remove_branding", True)
        features.setdefault("agency_portal", True)
    elif plan.code == "pro":
        features.setdefault("custom_roles", False)
        features.setdefault("remove_branding", False)
        features.setdefault("agency_portal", True)
    else:
        features.setdefault("custom_roles", False)
        features.setdefault("remove_branding", False)
        features.setdefault("agency_portal", False)
    features.update(overrides.get("features", {}))

    is_expired = sub.status == "expired"
    return {
        "plan_code": plan.code,
        "plan_name": plan.name,
        "price_inr_monthly": float(plan.price_inr_monthly),
        "status": sub.status,
        "is_expired": is_expired,
        "billing_cycle": sub.billing_cycle,
        "cancel_at_period_end": sub.cancel_at_period_end,
        "monthly_response_limit": ws_limits.get(
            "monthly_response_limit", overrides.get("monthly_response_limit", plan.monthly_response_limit)
        ),
        "storage_limit_mb": ws_limits.get(
            "storage_limit_mb", overrides.get("storage_limit_mb", plan.storage_limit_mb)
        ),
        "ai_credits_monthly": ws_limits.get(
            "ai_credits_monthly", overrides.get("ai_credits_monthly", plan.ai_credits_monthly)
        ),
        "ai_credits_used": sub.ai_credits_used,
        "responses_used_this_month": sub.responses_used_this_month,
        "workflow_runs_monthly": ws_limits.get(
            "workflow_runs_monthly", overrides.get("workflow_runs_monthly", plan.workflow_runs_monthly)
        ),
        "workflow_runs_this_month": sub.workflow_runs_this_month,
        "max_team_members": ws_limits.get(
            "max_team_members", overrides.get("max_team_members", plan.max_team_members)
        ),
        "api_requests_monthly": ws_limits.get(
            "api_requests_monthly", overrides.get("api_requests_monthly", plan.api_requests_monthly)
        ),
        "current_period_start": sub.current_period_start.isoformat() if sub.current_period_start else None,
        "current_period_end": sub.current_period_end.isoformat() if sub.current_period_end else None,
        "grace_until": sub.grace_until.isoformat() if sub.grace_until else None,
        "features": features,
    }


def check_feature_entitlement(workspace, feature_key: str) -> bool:
    ent = get_workspace_entitlements(workspace)
    if ent["is_expired"]:
        return False
    return bool(ent["features"].get(feature_key, False))


def assert_subscription_writable(workspace) -> None:
    """Block new resource creation when a paid subscription is expired (existing data stays readable)."""
    ent = get_workspace_entitlements(workspace)
    if ent["is_expired"]:
        raise PermissionDenied(
            "Subscription has expired. Existing workspace data remains readable, "
            "but creating new resources requires renewing or switching to Anvaya Free."
        )


def assert_team_member_quota(workspace) -> None:
    """Atomically verify workspace has remaining seat capacity before inviting or adding a member."""
    with transaction.atomic():
        ent = get_workspace_entitlements(workspace)
        assert_subscription_writable(workspace)
        max_members = int(ent.get("max_team_members") or 1)
        now = timezone.now()
        active_members = WorkspaceMembership.objects.filter(workspace=workspace).count()
        pending_invites = WorkspaceInvitation.objects.filter(
            workspace=workspace, status="pending", expires_at__gt=now
        ).count()
        if active_members + pending_invites >= max_members:
            raise PermissionDenied(
                f"Team member limit reached ({active_members} active + {pending_invites} pending / {max_members} max on {ent['plan_name']}). "
                "Upgrade your plan or revoke pending invitations."
            )
