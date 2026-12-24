"""Super Admin Platform Console APIs — strictly gated by IsSuperAdmin with audit logging and reauthentication."""
import hashlib
import shutil
from pathlib import Path
from django.conf import settings
from django.contrib.auth import authenticate
from django.db import connection
from django.db.models import Sum
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from anvaya.capabilities import detect_hosting_capabilities
from apps.accounts.models import Organization, User, Workspace
from apps.accounts.permissions import IsSuperAdmin
from apps.ai_engine.models import AIProviderConfig, AIUsageLog
from apps.billing.models import PaymentTransaction, Plan, Subscription
from apps.core.crypto import encrypt_secret, mask_secret
from apps.core.models import (
    Announcement,
    AuditLog,
    BackupRecord,
    DatabaseMigrationRecord,
    FeatureFlag,
    SupportTicket,
    SystemSetting,
    log_audit,
)
from apps.data_studio.models import DataRecord, DataTable
from apps.ecosystem.models import MarketplaceItem, WorkspaceFile
from apps.flow_engine.models import Workflow, WorkflowExecution
from apps.forms_studio.models import Form, FormResponse


def _require_reauth(request) -> bool:
    pw = request.data.get("confirm_password", "")
    if not pw:
        return False
    return authenticate(request, username=request.user.email, password=pw) is not None


@api_view(["GET"])
@permission_classes([IsSuperAdmin])
def platform_overview_view(request):
    caps = detect_hosting_capabilities()
    verified_revenue = (
        PaymentTransaction.objects.filter(status="verified_success").aggregate(total=Sum("amount_inr"))["total"] or 0
    )
    return Response(
        {
            "metrics": {
                "total_users": User.objects.count(),
                "active_users": User.objects.filter(is_active=True, is_suspended=False).count(),
                "total_organizations": Organization.objects.count(),
                "total_workspaces": Workspace.objects.count(),
                "total_forms": Form.objects.filter(is_trashed=False).count(),
                "published_forms": Form.objects.filter(status="published", is_trashed=False).count(),
                "total_responses": FormResponse.objects.filter(is_simulation=False).count(),
                "total_data_tables": DataTable.objects.count(),
                "total_data_records": DataRecord.objects.filter(is_trashed=False).count(),
                "total_workflows": Workflow.objects.count(),
                "workflow_executions": WorkflowExecution.objects.count(),
                "active_subscriptions": Subscription.objects.filter(status="active").count(),
                "verified_revenue_inr": float(verified_revenue),
                "ai_calls_total": AIUsageLog.objects.count(),
                "stored_files_count": WorkspaceFile.objects.filter(is_trashed=False).count(),
                "open_support_tickets": SupportTicket.objects.filter(status="open").count(),
            },
            "hosting": caps,
            "timestamp": timezone.now().isoformat(),
        }
    )


@api_view(["GET", "POST"])
@permission_classes([IsSuperAdmin])
def manage_users_view(request):
    if request.method == "POST":
        user_id = request.data.get("user_id")
        action = request.data.get("action")
        target = User.objects.filter(id=user_id).first()
        if not target:
            return Response({"detail": "User not found."}, status=status.HTTP_404_NOT_FOUND)
        if target.id == request.user.id:
            return Response({"detail": "Cannot suspend your own superadmin account."}, status=status.HTTP_400_BAD_REQUEST)
        if action == "suspend":
            target.is_suspended = True
            target.save(update_fields=["is_suspended"])
            log_audit("superadmin.user_suspended", "user", target.id, actor=request.user, request=request)
        elif action == "restore":
            target.is_suspended = False
            target.save(update_fields=["is_suspended"])
            log_audit("superadmin.user_restored", "user", target.id, actor=request.user, request=request)
        return Response({"id": str(target.id), "email": target.email, "is_suspended": target.is_suspended})

    users = list(
        User.objects.values(
            "id", "email", "full_name", "is_active", "is_suspended", "is_email_verified", "is_superuser", "totp_enabled", "created_at"
        )[:100]
    )
    return Response(users)


@api_view(["GET", "PATCH"])
@permission_classes([IsSuperAdmin])
def manage_plans_view(request):
    if request.method == "PATCH":
        plan_id = request.data.get("id")
        plan = Plan.objects.filter(id=plan_id).first()
        if not plan:
            return Response({"detail": "Plan not found."}, status=status.HTTP_404_NOT_FOUND)
        editable = [
            "name", "tagline", "price_inr_monthly", "monthly_response_limit", "storage_limit_mb",
            "ai_credits_monthly", "workflow_runs_monthly", "max_team_members", "api_requests_monthly", "features", "is_active",
        ]
        for field in editable:
            if field in request.data:
                setattr(plan, field, request.data[field])
        plan.save()
        log_audit("superadmin.plan_updated", "plan", plan.id, actor=request.user, metadata={"code": plan.code}, request=request)
        return Response({"detail": f"Plan '{plan.name}' updated.", "id": str(plan.id)})

    return Response(
        list(
            Plan.objects.values(
                "id", "code", "name", "tagline", "price_inr_monthly", "is_custom_pricing", "is_active",
                "monthly_response_limit", "storage_limit_mb", "ai_credits_monthly", "workflow_runs_monthly",
                "max_team_members", "api_requests_monthly", "features",
            )
        )
    )


@api_view(["GET", "POST"])
@permission_classes([IsSuperAdmin])
def manage_ai_providers_view(request):
    if request.method == "POST":
        provider = request.data.get("provider")
        if not provider:
            return Response({"detail": "provider is required."}, status=status.HTTP_400_BAD_REQUEST)
        cfg, _ = AIProviderConfig.objects.get_or_create(
            provider=provider,
            defaults={"display_name": request.data.get("display_name", provider.title())},
        )
        for field in ("display_name", "base_url", "models_available", "default_model", "credit_cost_per_call", "is_enabled", "is_default", "allow_byok", "monthly_budget_usd"):
            if field in request.data:
                setattr(cfg, field, request.data[field])
        raw_key = request.data.get("api_key")
        if raw_key:
            cfg.encrypted_api_key = encrypt_secret(raw_key)
            cfg.key_mask = mask_secret(raw_key)
        cfg.save()
        log_audit("superadmin.ai_provider_updated", "ai_provider", cfg.id, actor=request.user, metadata={"provider": provider}, request=request)
        return Response({"detail": f"AI Provider '{cfg.display_name}' saved.", "key_mask": cfg.key_mask})

    return Response(
        list(
            AIProviderConfig.objects.values(
                "id", "provider", "display_name", "base_url", "key_mask", "models_available", "default_model",
                "credit_cost_per_call", "is_enabled", "is_default", "allow_byok", "monthly_budget_usd", "updated_at",
            )
        )
    )


@api_view(["GET"])
@permission_classes([IsSuperAdmin])
def database_studio_status_view(request):
    caps = detect_hosting_capabilities()
    counts = {
        "users": User.objects.count(),
        "organizations": Organization.objects.count(),
        "workspaces": Workspace.objects.count(),
        "forms": Form.objects.count(),
        "form_responses": FormResponse.objects.count(),
        "data_tables": DataTable.objects.count(),
        "data_records": DataRecord.objects.count(),
        "workflows": Workflow.objects.count(),
        "workflow_executions": WorkflowExecution.objects.count(),
        "payments": PaymentTransaction.objects.count(),
    }
    backups = list(BackupRecord.objects.values("id", "filename", "size_bytes", "engine", "checksum_sha256", "verified", "created_at")[:15])
    migrations = list(
        DatabaseMigrationRecord.objects.values(
            "id", "source_engine", "target_engine", "target_host", "target_database", "status", "source_counts", "target_counts", "integrity_passed", "notes", "created_at"
        )[:15]
    )
    return Response(
        {
            "database": caps["database"],
            "record_counts": counts,
            "backups": backups,
            "migration_history": migrations,
            "safety_policy": {
                "instant_switch_disabled": True,
                "reauthentication_required": True,
                "backup_required_before_migration": True,
                "preserves_original_sqlite": True,
            },
        }
    )


@api_view(["POST"])
@permission_classes([IsSuperAdmin])
def create_database_backup_view(request):
    if not _require_reauth(request):
        return Response({"detail": "Super Admin password reauthentication required."}, status=status.HTTP_403_FORBIDDEN)
    if connection.vendor != "sqlite":
        return Response({"detail": "Automated file snapshot backup currently applies to SQLite3; use pg_dump for PostgreSQL."}, status=status.HTTP_400_BAD_REQUEST)

    src = Path(settings.DATABASES["default"]["NAME"])
    if not src.exists():
        return Response({"detail": "SQLite database file not found."}, status=status.HTTP_404_NOT_FOUND)

    backup_dir = Path(settings.BACKUP_ROOT)
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = timezone.now().strftime("%Y%m%d_%H%M%S")
    filename = f"anvaya_sqlite_backup_{ts}.db"
    dst = backup_dir / filename
    shutil.copy2(src, dst)

    sha = hashlib.sha256(dst.read_bytes()).hexdigest()
    rec = BackupRecord.objects.create(
        filename=filename,
        file_path=str(dst),
        size_bytes=dst.stat().st_size,
        engine="sqlite3",
        checksum_sha256=sha,
        created_by=request.user,
        verified=True,
    )
    log_audit("superadmin.backup_created", "backup", rec.id, actor=request.user, metadata={"filename": filename, "sha256": sha[:16]}, request=request)
    return Response({"id": str(rec.id), "filename": filename, "size_bytes": rec.size_bytes, "checksum_sha256": sha}, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsSuperAdmin])
def plan_postgresql_migration_view(request):
    """Controlled SQLite -> PostgreSQL migration planner with reauth + verified backup check."""
    if not _require_reauth(request):
        return Response({"detail": "Super Admin password reauthentication required."}, status=status.HTTP_403_FORBIDDEN)
    latest_backup = BackupRecord.objects.filter(verified=True).first()
    if not latest_backup:
        return Response({"detail": "Create and verify a SQLite backup before planning a PostgreSQL migration."}, status=status.HTTP_400_BAD_REQUEST)

    target_host = str(request.data.get("target_host", "")).strip()
    target_db = str(request.data.get("target_database", "anvaya")).strip()
    source_counts = {
        "users": User.objects.count(),
        "forms": Form.objects.count(),
        "form_responses": FormResponse.objects.count(),
        "data_records": DataRecord.objects.count(),
        "workflows": Workflow.objects.count(),
    }
    mig = DatabaseMigrationRecord.objects.create(
        source_engine=connection.vendor,
        target_engine="postgresql",
        target_host=target_host,
        target_database=target_db,
        status="backed_up",
        source_counts=source_counts,
        backup=latest_backup,
        notes="Controlled migration plan created. Enable maintenance mode, run `manage.py dumpdata` -> configure DB_ENGINE=postgresql -> `manage.py migrate` -> `manage.py loaddata` -> verify row counts. Original SQLite file is never auto-deleted.",
        initiated_by=request.user,
    )
    log_audit("superadmin.pg_migration_planned", "db_migration", mig.id, actor=request.user, request=request)
    return Response(
        {
            "id": str(mig.id),
            "status": mig.status,
            "source_counts": source_counts,
            "backup_filename": latest_backup.filename,
            "notes": mig.notes,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "POST"])
@permission_classes([IsSuperAdmin])
def manage_system_controls_view(request):
    if request.method == "POST":
        action = request.data.get("action")
        if action == "maintenance":
            enabled = bool(request.data.get("enabled", False))
            message = request.data.get("message", "Scheduled maintenance in progress.")
            SystemSetting.objects.update_or_create(
                key="maintenance_mode",
                defaults={"value": {"enabled": enabled, "message": message}, "updated_by": request.user},
            )
            log_audit("superadmin.maintenance_toggled", "system", "maintenance_mode", actor=request.user, metadata={"enabled": enabled}, request=request)
            return Response({"maintenance_mode": enabled, "message": message})
        if action == "announcement":
            ann = Announcement.objects.create(
                title=request.data.get("title", "System Notice"),
                body=request.data.get("body", ""),
                level=request.data.get("level", "info"),
                created_by=request.user,
            )
            return Response({"id": str(ann.id), "title": ann.title}, status=status.HTTP_201_CREATED)
        if action == "toggle_flag":
            flag = FeatureFlag.objects.filter(key=request.data.get("key")).first()
            if flag:
                flag.is_enabled = bool(request.data.get("is_enabled"))
                flag.save(update_fields=["is_enabled"])
                return Response({"key": flag.key, "is_enabled": flag.is_enabled})

    maint = SystemSetting.objects.filter(key="maintenance_mode").first()
    return Response(
        {
            "maintenance_mode": maint.value if maint else {"enabled": False, "message": ""},
            "feature_flags": list(FeatureFlag.objects.values("key", "name", "description", "is_enabled", "requires_upgraded_infra", "infra_requirement_note")),
            "announcements": list(Announcement.objects.values("id", "title", "body", "level", "is_active", "created_at")[:20]),
            "recent_audit_logs": list(AuditLog.objects.values("id", "action", "resource_type", "resource_id", "status", "created_at")[:50]),
            "recent_payments": list(PaymentTransaction.objects.values("id", "gateway_order_id", "amount_inr", "status", "mode", "signature_verified", "invoice_number", "created_at")[:30]),
            "support_tickets": list(SupportTicket.objects.values("id", "email", "subject", "category", "priority", "status", "created_at")[:30]),
        }
    )
