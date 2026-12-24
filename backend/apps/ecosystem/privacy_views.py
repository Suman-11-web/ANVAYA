"""Privacy Center: Real Dashboard, Versioned Consents, DSR Workflow, Subject Export, Retention Execution & Processor Inventory."""
import csv
import hashlib
import io
import os
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.accounts.models import Workspace
from apps.accounts.permissions import get_active_workspace, has_workspace_role
from apps.core.models import AuditLog, log_audit
from apps.ecosystem.models import (
    ConsentPolicyVersion,
    ConsentRecord,
    DataSubjectRequest,
    PrivacyPolicyConfig,
    RetentionExecutionLog,
    WorkspaceFile,
)
from apps.forms_studio.models import FormResponse


class ConsentPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = ConsentPolicyVersion
        fields = ["id", "version", "title", "policy_text", "is_active", "effective_at", "created_at"]
        read_only_fields = ["id", "effective_at", "created_at"]


class ConsentRecordSerializer(serializers.ModelSerializer):
    policy_title = serializers.CharField(source="policy_version.title", read_only=True, default="")
    policy_ver = serializers.CharField(source="policy_version.version", read_only=True, default="")

    class Meta:
        model = ConsentRecord
        fields = [
            "id",
            "policy_version",
            "policy_title",
            "policy_ver",
            "subject_email",
            "form",
            "response",
            "consented",
            "consented_at",
            "withdrawn_at",
            "metadata",
            "created_at",
        ]
        read_only_fields = ["id", "consented_at", "withdrawn_at", "created_at"]


class DataSubjectRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = DataSubjectRequest
        fields = [
            "id",
            "request_type",
            "subject_email",
            "subject_name",
            "details",
            "verification_token",
            "is_verified",
            "status",
            "resolution_notes",
            "result_summary",
            "completed_at",
            "created_at",
        ]
        read_only_fields = ["id", "verification_token", "is_verified", "status", "result_summary", "completed_at", "created_at"]


def _matching_responses_for_email(ws, email: str):
    """Find FormResponses in workspace whose answers or respondent email match subject_email."""
    em = email.strip().lower()
    matches = []
    for resp in FormResponse.objects.filter(form__workspace=ws, is_simulation=False).select_related("form", "respondent"):
        if resp.respondent and resp.respondent.email.strip().lower() == em:
            matches.append(resp)
            continue
        ans = resp.answers or {}
        if any(isinstance(v, str) and v.strip().lower() == em for v in ans.values()):
            matches.append(resp)
    return matches


@api_view(["GET", "PATCH"])
def privacy_center_view(request):
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    cfg, _ = PrivacyPolicyConfig.objects.get_or_create(workspace=ws)

    if request.method == "PATCH":
        if not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role or higher is required to update privacy controls.")
        for field in (
            "response_retention_days",
            "file_retention_days",
            "anonymize_ip_addresses",
            "require_explicit_consent",
            "allow_ai_processing",
            "gdpr_enabled",
            "dpdp_enabled",
            "dpo_email",
        ):
            if field in request.data:
                setattr(cfg, field, request.data[field])
        cfg.save()
        log_audit("privacy.config_updated", "workspace", ws.id, actor=request.user, workspace_id=ws.id, request=request)

    now = timezone.now()
    resp_cutoff = now - timedelta(days=max(1, int(cfg.response_retention_days or 365)))
    file_cutoff = now - timedelta(days=max(1, int(cfg.file_retention_days or 180)))
    eligible_responses = FormResponse.objects.filter(form__workspace=ws, is_simulation=False, submitted_at__lt=resp_cutoff).count()
    eligible_files = WorkspaceFile.objects.filter(workspace=ws, created_at__lt=file_cutoff).count()

    return Response(
        {
            "workspace_id": str(ws.id),
            "config": {
                "response_retention_days": cfg.response_retention_days,
                "file_retention_days": cfg.file_retention_days,
                "anonymize_ip_addresses": cfg.anonymize_ip_addresses,
                "require_explicit_consent": cfg.require_explicit_consent,
                "allow_ai_processing": cfg.allow_ai_processing,
                "gdpr_enabled": cfg.gdpr_enabled,
                "dpdp_enabled": cfg.dpdp_enabled,
                "dpo_email": cfg.dpo_email,
            },
            # Legacy top-level keys kept for backwards compatibility
            "response_retention_days": cfg.response_retention_days,
            "file_retention_days": cfg.file_retention_days,
            "anonymize_ip_addresses": cfg.anonymize_ip_addresses,
            "require_explicit_consent": cfg.require_explicit_consent,
            "allow_ai_processing": cfg.allow_ai_processing,
            "dashboard": {
                "total_responses": FormResponse.objects.filter(form__workspace=ws).count(),
                "total_files": WorkspaceFile.objects.filter(workspace=ws, is_trashed=False).count(),
                "active_consents": ConsentRecord.objects.filter(workspace=ws, consented=True, withdrawn_at__isnull=True).count(),
                "withdrawn_consents": ConsentRecord.objects.filter(workspace=ws, withdrawn_at__isnull=False).count(),
                "open_dsr_count": DataSubjectRequest.objects.filter(workspace=ws, status__in=("pending_verification", "in_review", "approved")).count(),
                "completed_dsr_count": DataSubjectRequest.objects.filter(workspace=ws, status="completed").count(),
                "retention_eligible_responses": eligible_responses,
                "retention_eligible_files": eligible_files,
            },
            "compliance_note": (
                "Anvaya provides technical configuration tools to support GDPR and India DPDP workflows. "
                "Legal compliance remains the responsibility of the workspace data controller."
            ),
        }
    )


class ConsentPolicyViewSet(viewsets.ModelViewSet):
    serializer_class = ConsentPolicySerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return ConsentPolicyVersion.objects.filter(workspace=ws) if ws else ConsentPolicyVersion.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role or higher is required.")
        if serializer.validated_data.get("is_active", True):
            ConsentPolicyVersion.objects.filter(workspace=ws, is_active=True).update(is_active=False)
        obj = serializer.save(workspace=ws, created_by=self.request.user)
        log_audit("privacy.consent_policy_created", "consent_policy", obj.id, actor=self.request.user, workspace_id=ws.id, request=self.request)


class ConsentRecordViewSet(viewsets.ModelViewSet):
    serializer_class = ConsentRecordSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return ConsentRecord.objects.filter(workspace=ws).select_related("policy_version") if ws else ConsentRecord.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws:
            raise PermissionDenied("Active workspace required.")
        consented = bool(serializer.validated_data.get("consented", False))
        xff = self.request.META.get("HTTP_X_FORWARDED_FOR")
        ip = xff.split(",")[0].strip() if xff else (self.request.META.get("REMOTE_ADDR") or "")
        ip_hash = hashlib.sha256(ip.encode("utf-8")).hexdigest()[:32] if ip else ""
        obj = serializer.save(
            workspace=ws,
            consented=consented,
            consented_at=timezone.now() if consented else None,
            ip_hash=ip_hash,
        )
        log_audit("privacy.consent_recorded", "consent_record", obj.id, actor=self.request.user, workspace_id=ws.id, metadata={"consented": consented}, request=self.request)

    @action(detail=True, methods=["post"])
    def withdraw(self, request, pk=None):
        rec = self.get_object()
        rec.consented = False
        rec.withdrawn_at = timezone.now()
        rec.save(update_fields=["consented", "withdrawn_at"])
        log_audit("privacy.consent_withdrawn", "consent_record", rec.id, actor=request.user, workspace_id=rec.workspace_id, metadata={"subject": rec.subject_email}, request=request)
        return Response(ConsentRecordSerializer(rec).data)


class DataSubjectRequestViewSet(viewsets.ModelViewSet):
    serializer_class = DataSubjectRequestSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return DataSubjectRequest.objects.filter(workspace=ws) if ws else DataSubjectRequest.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws:
            raise PermissionDenied("Active workspace required.")
        obj = serializer.save(workspace=ws, status="pending_verification", is_verified=False)
        log_audit("privacy.dsr_created", "dsr", obj.id, actor=self.request.user, workspace_id=ws.id, metadata={"type": obj.request_type, "email": obj.subject_email}, request=self.request)

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        dsr = self.get_object()
        token = str(request.data.get("verification_token", "")).strip()
        if token != dsr.verification_token:
            return Response({"detail": "Invalid identity verification token."}, status=status.HTTP_400_BAD_REQUEST)
        dsr.is_verified = True
        dsr.status = "in_review"
        dsr.save(update_fields=["is_verified", "status"])
        log_audit("privacy.dsr_verified", "dsr", dsr.id, actor=request.user, workspace_id=dsr.workspace_id, request=request)
        return Response(DataSubjectRequestSerializer(dsr).data)

    @action(detail=True, methods=["post"])
    def process(self, request, pk=None):
        """Authorized admin execution of a verified Data Subject Request."""
        dsr = self.get_object()
        if not has_workspace_role(request.user, dsr.workspace_id, "admin"):
            raise PermissionDenied("Admin or Owner role is required to process Data Subject Requests.")
        decision = str(request.data.get("decision", "complete")).strip().lower()
        notes = str(request.data.get("resolution_notes", "")).strip()

        if decision == "reject":
            dsr.status = "rejected"
            dsr.reviewed_by = request.user
            dsr.resolution_notes = notes or "Rejected after review."
            dsr.completed_at = timezone.now()
            dsr.save()
            log_audit("privacy.dsr_rejected", "dsr", dsr.id, actor=request.user, workspace_id=dsr.workspace_id, request=request)
            return Response(DataSubjectRequestSerializer(dsr).data)

        if not dsr.is_verified:
            return Response(
                {"detail": "Identity verification is required before processing this Data Subject Request."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ws = dsr.workspace
        matches = _matching_responses_for_email(ws, dsr.subject_email)
        summary: dict = {"matched_responses": len(matches)}

        if dsr.request_type in ("access", "portability"):
            summary["export_records"] = [
                {"id": str(r.id), "form": r.form.title, "answers": r.answers, "submitted_at": r.submitted_at.isoformat()}
                for r in matches[:100]
            ]
        elif dsr.request_type == "deletion":
            mode = str(request.data.get("deletion_mode", "anonymize")).strip().lower()
            affected = 0
            for r in matches:
                if mode == "delete":
                    r.delete()
                else:
                    r.respondent = None
                    r.answers = {k: "[REDACTED]" for k in (r.answers or {}).keys()}
                    meta = dict(r.metadata or {})
                    meta["anonymized_at"] = timezone.now().isoformat()
                    r.metadata = meta
                    r.save(update_fields=["respondent", "answers", "metadata"])
                affected += 1
            summary["deletion_mode"] = mode
            summary["records_processed"] = affected
            summary["backup_disclaimer"] = (
                "Live database records have been processed immediately. "
                "Existing offline database backup snapshots remain immutable until rotated out."
            )
        elif dsr.request_type == "consent_withdrawal":
            count = ConsentRecord.objects.filter(
                workspace=ws, subject_email__iexact=dsr.subject_email, withdrawn_at__isnull=True
            ).update(consented=False, withdrawn_at=timezone.now())
            summary["consents_withdrawn"] = count
        elif dsr.request_type == "correction":
            summary["correction_noted"] = True

        dsr.status = "completed"
        dsr.reviewed_by = request.user
        dsr.resolution_notes = notes or f"Processed {dsr.request_type} request."
        dsr.result_summary = summary
        dsr.completed_at = timezone.now()
        dsr.save()
        log_audit("privacy.dsr_completed", "dsr", dsr.id, actor=request.user, workspace_id=ws.id, metadata={"type": dsr.request_type, "matched": len(matches)}, request=request)
        return Response(DataSubjectRequestSerializer(dsr).data)


@api_view(["GET"])
def export_subject_data_view(request):
    """Authorized personal data export for a subject email in JSON or CSV."""
    ws = get_active_workspace(request)
    if not ws or not has_workspace_role(request.user, ws.id, "admin"):
        raise PermissionDenied("Admin or Owner role is required to export subject data.")
    email = str(request.query_params.get("email", "")).strip().lower()
    if not email:
        return Response({"detail": "email query parameter is required."}, status=status.HTTP_400_BAD_REQUEST)
    export_format = str(request.query_params.get("export_format", "json")).strip().lower()

    matches = _matching_responses_for_email(ws, email)
    consents = list(
        ConsentRecord.objects.filter(workspace=ws, subject_email__iexact=email).values(
            "id", "consented", "consented_at", "withdrawn_at", "created_at"
        )
    )
    log_audit("privacy.subject_exported", "workspace", ws.id, actor=request.user, workspace_id=ws.id, metadata={"email": email, "format": export_format}, request=request)

    if export_format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["response_id", "form_title", "submitted_at", "answers_json"])
        for r in matches:
            writer.writerow([str(r.id), r.form.title, r.submitted_at.isoformat(), str(r.answers)])
        resp = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
        resp["Content-Disposition"] = f'attachment; filename="subject-export-{email}.csv"'
        return resp

    return Response(
        {
            "subject_email": email,
            "workspace_id": str(ws.id),
            "exported_at": timezone.now().isoformat(),
            "responses": [
                {"id": str(r.id), "form_title": r.form.title, "answers": r.answers, "submitted_at": r.submitted_at.isoformat()}
                for r in matches
            ],
            "consents": consents,
        }
    )


@api_view(["POST"])
def retention_preview_view(request):
    ws = get_active_workspace(request)
    if not ws or not has_workspace_role(request.user, ws.id, "admin"):
        raise PermissionDenied("Admin or Owner role is required.")
    cfg, _ = PrivacyPolicyConfig.objects.get_or_create(workspace=ws)
    resp_days = int(request.data.get("response_retention_days", cfg.response_retention_days or 365))
    file_days = int(request.data.get("file_retention_days", cfg.file_retention_days or 180))
    now = timezone.now()
    resp_qs = FormResponse.objects.filter(form__workspace=ws, is_simulation=False, submitted_at__lt=now - timedelta(days=resp_days))
    file_qs = WorkspaceFile.objects.filter(workspace=ws, created_at__lt=now - timedelta(days=file_days))
    reclaimable_bytes = sum(int(f.size_bytes or 0) for f in file_qs)
    return Response(
        {
            "dry_run": True,
            "response_retention_days": resp_days,
            "file_retention_days": file_days,
            "responses_eligible": resp_qs.count(),
            "files_eligible": file_qs.count(),
            "bytes_reclaimable": reclaimable_bytes,
        }
    )


@api_view(["POST"])
def retention_execute_view(request):
    ws = get_active_workspace(request)
    if not ws or not has_workspace_role(request.user, ws.id, "admin"):
        raise PermissionDenied("Admin or Owner role is required.")
    cfg, _ = PrivacyPolicyConfig.objects.get_or_create(workspace=ws)
    resp_days = int(request.data.get("response_retention_days", cfg.response_retention_days or 365))
    file_days = int(request.data.get("file_retention_days", cfg.file_retention_days or 180))
    now = timezone.now()
    resp_qs = FormResponse.objects.filter(form__workspace=ws, is_simulation=False, submitted_at__lt=now - timedelta(days=resp_days))
    file_qs = list(WorkspaceFile.objects.filter(workspace=ws, created_at__lt=now - timedelta(days=file_days)))

    resp_count = resp_qs.count()
    resp_qs.delete()

    files_deleted = 0
    bytes_reclaimed = 0
    for f in file_qs:
        bytes_reclaimed += int(f.size_bytes or 0)
        try:
            if f.file:
                f.file.delete(save=False)
        except Exception:
            pass
        f.delete()
        files_deleted += 1

    if bytes_reclaimed > 0:
        with transaction.atomic():
            ws_locked = Workspace.objects.select_for_update().get(pk=ws.pk)
            ws_locked.storage_used_bytes = max(0, int(ws_locked.storage_used_bytes) - bytes_reclaimed)
            ws_locked.save(update_fields=["storage_used_bytes"])

    exec_log = RetentionExecutionLog.objects.create(
        workspace=ws,
        executed_by=request.user,
        dry_run=False,
        responses_affected=resp_count,
        files_affected=files_deleted,
        bytes_reclaimed=bytes_reclaimed,
        notes=f"Purged records older than {resp_days}d (responses) / {file_days}d (files).",
    )
    log_audit("privacy.retention_executed", "retention_log", exec_log.id, actor=request.user, workspace_id=ws.id, metadata={"responses": resp_count, "files": files_deleted}, request=request)
    return Response(
        {
            "id": str(exec_log.id),
            "responses_affected": resp_count,
            "files_affected": files_deleted,
            "bytes_reclaimed": bytes_reclaimed,
            "notes": exec_log.notes,
            "created_at": exec_log.created_at.isoformat(),
        }
    )


@api_view(["GET"])
def retention_logs_view(request):
    ws = get_active_workspace(request)
    if not ws:
        return Response([])
    logs = list(
        RetentionExecutionLog.objects.filter(workspace=ws).values(
            "id", "dry_run", "responses_affected", "files_affected", "bytes_reclaimed", "notes", "created_at"
        )[:30]
    )
    return Response(logs)


@api_view(["GET"])
def privacy_processors_view(request):
    """Accurate inventory of data processors actually configured in this Anvaya deployment."""
    processors = [
        {
            "name": "Local SQLite3 Database & Private Media Storage",
            "category": "Core Infrastructure",
            "configured": True,
            "purpose": "Primary storage for workspace forms, responses, records, and private uploaded files.",
            "location": getattr(settings, "ANVAYA_HOSTING_ENV", "local_dev"),
        },
        {
            "name": "SampattuPay Payment Gateway",
            "category": "Billing & Payments",
            "configured": bool(os.environ.get("SAMPATTUPAY_BASE_URL") or os.environ.get("SAMPATTUPAY_WEBHOOK_SECRET")),
            "purpose": "Subscription checkout and HMAC-verified payment confirmation (sandbox mode).",
            "location": "India",
        },
        {
            "name": "SMTP Transactional Mailer",
            "category": "Email Delivery",
            "configured": bool(os.environ.get("EMAIL_HOST") and os.environ.get("EMAIL_HOST_USER")),
            "purpose": "Workspace invitations, email verification, and password recovery.",
            "location": "Configured SMTP Host" if os.environ.get("EMAIL_HOST") else "Not Configured",
        },
        {
            "name": "BYOK AI Providers (OpenAI / Gemini / Anthropic)",
            "category": "Optional AI Processing",
            "configured": bool(
                os.environ.get("OPENAI_API_KEY")
                or os.environ.get("GEMINI_API_KEY")
                or os.environ.get("ANTHROPIC_API_KEY")
            ),
            "purpose": "Optional AI form generation and response analysis (governed by allow_ai_processing toggle).",
            "location": "External API (only when workspace enables AI)",
        },
    ]
    return Response({"processors": processors})


@api_view(["GET"])
def privacy_audit_logs_view(request):
    ws = get_active_workspace(request)
    if not ws:
        return Response([])
    logs = list(
        AuditLog.objects.filter(workspace_id=ws.id, action__startswith="privacy.")
        .select_related("actor")
        .values("id", "action", "resource_type", "resource_id", "status", "metadata", "created_at")[:50]
    )
    return Response(logs)
