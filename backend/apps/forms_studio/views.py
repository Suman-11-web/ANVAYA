"""Views and Serializers for ANVAYA Studio, Publishing, Versions, Simulation Lab, Insights, and Experiments."""
import base64
import csv
import hashlib
import io
import os
import random
import secrets
from collections import Counter
from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.db.models import Avg, Count, F
from django.db.models.functions import TruncDate
from django.http import FileResponse, HttpResponse
from django.utils import timezone
from django.utils.text import slugify
import qrcode
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.response import Response

from django.db import transaction
from rest_framework.exceptions import PermissionDenied
from apps.ecosystem.models import WorkspaceFile
from apps.ecosystem.services import StorageQuotaExceededError, create_private_workspace_file

from apps.accounts.permissions import get_active_workspace, get_user_workspace_ids, has_workspace_role
from apps.billing.entitlements import get_workspace_entitlements
from apps.billing.models import Subscription
import json
from datetime import timedelta
import openpyxl
from apps.core.models import AuditLog, SystemSetting, log_audit
from apps.forms_studio.engine import (
    analyze_field_impact,
    analyze_logic_health,
    compare_digital_twin,
    compute_response_integrity,
    diff_form_versions,
    evaluate_form_submission,
    get_form_fields,
    run_form_simulation,
    validate_form_schema,
)
from apps.forms_studio.field_types import FIELD_TYPES, SCHEMA_VERSION, sanitize_public_schema
from apps.forms_studio.models import (
    Form,
    FormComment,
    FormExperiment,
    FormResponse,
    FormSimulationRun,
    FormVersion,
    FormViewEvent,
    OneTimeToken,
    SavedComponent,
)


def _safe_csv_cell(val):
    if val is None:
        return ""
    s = json.dumps(val, default=str) if isinstance(val, (dict, list)) else str(val)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s


class FormSerializer(serializers.ModelSerializer):
    response_count = serializers.SerializerMethodField()
    field_count = serializers.SerializerMethodField()
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = Form
        fields = [
            "id",
            "workspace",
            "created_by",
            "title",
            "description",
            "slug",
            "status",
            "experience_mode",
            "access_mode",
            "schema",
            "logic_rules",
            "theme",
            "settings",
            "translations",
            "submission_limit",
            "expires_at",
            "publish_start_at",
            "allow_partial_responses",
            "offline_enabled",
            "voice_enabled",
            "revision",
            "is_favorite",
            "is_trashed",
            "views_count",
            "response_count",
            "field_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "workspace", "created_by", "views_count", "created_at", "updated_at"]

    def get_response_count(self, obj):
        return obj.responses.filter(is_simulation=False).count()

    def get_field_count(self, obj):
        return len(get_form_fields(obj.schema))


class FormVersionSerializer(serializers.ModelSerializer):
    author_email = serializers.CharField(source="author.email", read_only=True, default=None)

    class Meta:
        model = FormVersion
        fields = [
            "id",
            "form",
            "branch_name",
            "version_number",
            "tag_name",
            "commit_message",
            "schema_snapshot",
            "logic_snapshot",
            "theme_snapshot",
            "is_published_snapshot",
            "approval_status",
            "author_email",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class FormResponseSerializer(serializers.ModelSerializer):
    attachments = serializers.SerializerMethodField()

    class Meta:
        model = FormResponse
        fields = [
            "id",
            "form",
            "form_version",
            "experiment_variant",
            "answers",
            "computed_values",
            "quiz_score",
            "status",
            "integrity_score",
            "integrity_flags",
            "completion_seconds",
            "device_category",
            "referrer",
            "language",
            "offline_synced",
            "metadata",
            "attachments",
            "submitted_at",
        ]

    def get_attachments(self, obj):
        return [
            {
                "file_id": str(f.id),
                "field_key": f.field_key,
                "original_name": f.original_name,
                "mime_type": f.mime_type,
                "size_bytes": f.size_bytes,
            }
            for f in obj.uploaded_files.filter(is_trashed=False)
        ]


class FormSimulationRunSerializer(serializers.ModelSerializer):
    class Meta:
        model = FormSimulationRun
        fields = [
            "id",
            "form",
            "is_digital_twin",
            "synthetic_count",
            "health_score",
            "branch_coverage_percent",
            "passed_cases",
            "failed_cases",
            "issues",
            "suggested_fixes",
            "sample_outputs",
            "created_at",
        ]


class FormExperimentSerializer(serializers.ModelSerializer):
    class Meta:
        model = FormExperiment
        fields = [
            "id",
            "form",
            "name",
            "hypothesis",
            "status",
            "traffic_split_percent",
            "variant_b_overrides",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class FormCommentSerializer(serializers.ModelSerializer):
    author_email = serializers.CharField(source="author.email", read_only=True)

    class Meta:
        model = FormComment
        fields = ["id", "form", "field_key", "author_email", "body", "is_resolved", "created_at"]
        read_only_fields = ["id", "author_email", "created_at"]


class SavedComponentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SavedComponent
        fields = ["id", "workspace", "name", "category", "fields", "created_at"]
        read_only_fields = ["id", "workspace", "created_at"]


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def field_types_view(request):
    return Response({"count": len(FIELD_TYPES), "schema_version": SCHEMA_VERSION, "field_types": FIELD_TYPES})


class FormViewSet(viewsets.ModelViewSet):
    serializer_class = FormSerializer
    search_fields = ["title", "description", "slug"]
    filterset_fields = ["status", "experience_mode", "is_favorite", "is_trashed"]

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        if ws:
            qs = Form.objects.filter(workspace=ws)
        else:
            qs = Form.objects.filter(workspace_id__in=get_user_workspace_ids(self.request.user))
        include_trashed = self.request.query_params.get("trashed", "false").lower() == "true"
        if not include_trashed and self.action == "list":
            qs = qs.filter(is_trashed=False)
        return qs

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws:
            raise serializers.ValidationError("No active workspace found.")
        if not has_workspace_role(self.request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to create forms.")
        schema = serializer.validated_data.get("schema") or {"fields": []}
        errs = validate_form_schema(schema)
        if errs:
            raise serializers.ValidationError({"schema": errs})
        title = serializer.validated_data["title"]
        slug = serializer.validated_data.get("slug") or f"{slugify(title)[:40] or 'form'}-{secrets.token_hex(3)}"
        form = serializer.save(workspace=ws, created_by=self.request.user, slug=slug, schema=schema)
        FormVersion.objects.create(
            form=form,
            branch_name="main",
            version_number=1,
            commit_message="Initial draft created",
            schema_snapshot=form.schema,
            logic_snapshot=form.logic_rules,
            theme_snapshot=form.theme,
            settings_snapshot=form.settings,
            author=self.request.user,
        )
        log_audit("form.created", "form", form.id, actor=self.request.user, workspace_id=ws.id, request=self.request)

    def perform_update(self, serializer):
        instance = self.get_object()
        if not has_workspace_role(self.request.user, instance.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to modify forms.")
        # Optimistic concurrency protection for near-real-time collaboration
        expected_rev = self.request.data.get("expected_revision")
        if expected_rev is not None and int(expected_rev) != instance.revision:
            raise serializers.ValidationError(
                {"revision": f"Conflict detected: form was updated to revision {instance.revision}. Refresh before saving."}
            )
        schema = serializer.validated_data.get("schema", instance.schema)
        errs = validate_form_schema(schema)
        if errs:
            raise serializers.ValidationError({"schema": errs})
        access_password = self.request.data.get("access_password")
        extra = {"revision": instance.revision + 1}
        if access_password:
            extra["access_password_hash"] = make_password(access_password)
        serializer.save(**extra)

    def perform_destroy(self, instance):
        if not has_workspace_role(self.request.user, instance.workspace_id, "admin"):
            raise PermissionDenied("Admin role or higher is required to permanently delete forms.")
        super().perform_destroy(instance)

    @action(detail=True, methods=["post"])
    def publish(self, request, pk=None):
        form = self.get_object()
        if not has_workspace_role(request.user, form.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to publish forms.")
        errs = validate_form_schema(form.schema)
        if errs:
            return Response({"detail": "Schema validation failed.", "errors": errs}, status=status.HTTP_400_BAD_REQUEST)
        latest_num = form.versions.filter(branch_name="main").order_by("-version_number").first()
        next_num = (latest_num.version_number + 1) if latest_num else 1
        version = FormVersion.objects.create(
            form=form,
            branch_name="main",
            version_number=next_num,
            tag_name=request.data.get("tag_name", f"v{next_num}.0"),
            commit_message=request.data.get("commit_message", f"Published v{next_num}"),
            schema_snapshot=form.schema,
            logic_snapshot=form.logic_rules,
            theme_snapshot=form.theme,
            settings_snapshot=form.settings,
            is_published_snapshot=True,
            approval_status="approved",
            author=request.user,
        )
        form.status = "published"
        form.published_version = version
        form.save(update_fields=["status", "published_version", "updated_at"])
        log_audit("form.published", "form", form.id, actor=request.user, workspace_id=form.workspace_id, metadata={"version": next_num}, request=request)
        return Response({"form": FormSerializer(form).data, "version": FormVersionSerializer(version).data})

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        orig = self.get_object()
        new_slug = f"{orig.slug[:40]}-copy-{secrets.token_hex(3)}"
        copy_form = Form.objects.create(
            workspace=orig.workspace,
            created_by=request.user,
            title=f"{orig.title} (Copy)",
            description=orig.description,
            slug=new_slug,
            status="draft",
            experience_mode=orig.experience_mode,
            schema=orig.schema,
            logic_rules=orig.logic_rules,
            theme=orig.theme,
            settings=orig.settings,
            translations=orig.translations,
        )
        return Response(FormSerializer(copy_form).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def trash(self, request, pk=None):
        form = self.get_object()
        form.is_trashed = True
        form.trashed_at = timezone.now()
        form.save(update_fields=["is_trashed", "trashed_at"])
        return Response({"detail": "Form moved to trash."})

    @action(detail=True, methods=["post"])
    def restore(self, request, pk=None):
        form = self.get_object()
        form.is_trashed = False
        form.trashed_at = None
        form.save(update_fields=["is_trashed", "trashed_at"])
        return Response({"detail": "Form restored from trash."})

    @action(detail=True, methods=["get"])
    def qr(self, request, pk=None):
        form = self.get_object()
        public_url = f"{request.query_params.get('base_url', 'https://anvaya.thesuman.in')}/f/{form.slug}"
        img = qrcode.make(public_url)
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        b64 = base64.b64encode(buf.getvalue()).decode("utf-8")
        return Response({"url": public_url, "qr_data_uri": f"data:image/png;base64,{b64}"})

    @action(detail=True, methods=["get", "post"])
    def versions(self, request, pk=None):
        form = self.get_object()
        if request.method == "POST":
            if not has_workspace_role(request.user, form.workspace_id, "editor"):
                raise PermissionDenied("Editor role or higher is required to create versions.")
            branch = str(request.data.get("branch_name", "main")).strip()[:80] or "main"
            latest = form.versions.filter(branch_name=branch).order_by("-version_number").first()
            next_num = (latest.version_number + 1) if latest else 1
            schema_snap = request.data.get("schema_snapshot") if isinstance(request.data.get("schema_snapshot"), dict) else form.schema
            logic_snap = request.data.get("logic_snapshot") if isinstance(request.data.get("logic_snapshot"), list) else form.logic_rules
            commit_msg = request.data.get("commit_message") or request.data.get("changelog") or f"Snapshot on {branch}"
            ver = FormVersion.objects.create(
                form=form,
                branch_name=branch,
                version_number=next_num,
                tag_name=str(request.data.get("tag_name", ""))[:80],
                commit_message=str(commit_msg)[:255],
                schema_snapshot=schema_snap,
                logic_snapshot=logic_snap,
                theme_snapshot=form.theme,
                settings_snapshot=form.settings,
                approval_status=request.data.get("approval_status", "draft") if request.data.get("approval_status") in ("draft", "pending_approval") else "draft",
                author=request.user,
            )
            log_audit("form.version_created", "form_version", ver.id, actor=request.user, workspace_id=form.workspace_id, metadata={"branch": branch, "version": next_num}, request=request)
            return Response(FormVersionSerializer(ver).data, status=status.HTTP_201_CREATED)
        return Response(FormVersionSerializer(form.versions.all(), many=True).data)

    @action(detail=True, methods=["post"], url_path=r"versions/(?P<version_id>[^/.]+)/review")
    def review_version(self, request, pk=None, version_id=None):
        form = self.get_object()
        ver = form.versions.filter(id=version_id).first()
        if not ver:
            return Response({"detail": "Version not found."}, status=status.HTTP_404_NOT_FOUND)
        if ver.is_published_snapshot:
            return Response({"detail": "Published snapshots are immutable."}, status=status.HTTP_400_BAD_REQUEST)
        decision = str(request.data.get("decision", "")).lower()
        if decision == "request_review":
            if not has_workspace_role(request.user, form.workspace_id, "editor"):
                raise PermissionDenied("Editor role required.")
            ver.approval_status = "pending_approval"
            ver.save(update_fields=["approval_status"])
        elif decision in ("approved", "rejected"):
            if not has_workspace_role(request.user, form.workspace_id, "admin"):
                raise PermissionDenied("Admin role or higher is required to approve or reject releases.")
            ver.approval_status = decision
            ver.save(update_fields=["approval_status"])
        elif decision == "publish":
            if not has_workspace_role(request.user, form.workspace_id, "admin"):
                raise PermissionDenied("Admin role or higher is required to publish approved versions.")
            ver.approval_status = "approved"
            ver.is_published_snapshot = True
            ver.save(update_fields=["approval_status", "is_published_snapshot"])
            form.schema = ver.schema_snapshot
            form.logic_rules = ver.logic_snapshot
            form.theme = ver.theme_snapshot
            form.status = "published"
            form.published_version = ver
            form.revision += 1
            form.save()
        else:
            return Response({"detail": "Decision must be request_review, approved, rejected, or publish."}, status=status.HTTP_400_BAD_REQUEST)
        log_audit(f"form.version_{decision}", "form_version", ver.id, actor=request.user, workspace_id=form.workspace_id, request=request)
        return Response(FormVersionSerializer(ver).data)

    @action(detail=True, methods=["post"])
    def merge_branch(self, request, pk=None):
        """Merge a draft branch snapshot into main with field-level conflict detection."""
        form = self.get_object()
        if not has_workspace_role(request.user, form.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to merge branches.")
        source_ver = form.versions.filter(id=request.data.get("version_id")).first()
        if not source_ver:
            return Response({"detail": "Source branch version_id is required."}, status=status.HTTP_404_NOT_FOUND)
        latest_main = form.versions.filter(branch_name="main").order_by("-version_number").first()
        force = bool(request.data.get("force", False))
        conflicts = []
        if latest_main and latest_main.created_at > source_ver.created_at and not force:
            main_fields = {f.get("key"): f for f in get_form_fields(latest_main.schema_snapshot) if f.get("key")}
            src_fields = {f.get("key"): f for f in get_form_fields(source_ver.schema_snapshot) if f.get("key")}
            for k in set(main_fields.keys()) & set(src_fields.keys()):
                if main_fields[k] != src_fields[k]:
                    conflicts.append({"field_key": k, "main": main_fields[k], "branch": src_fields[k]})
            if conflicts:
                return Response(
                    {"detail": "Merge conflict detected: main advanced after this branch was created.", "conflicts": conflicts},
                    status=status.HTTP_409_CONFLICT,
                )
        next_num = (latest_main.version_number + 1) if latest_main else 1
        merged = FormVersion.objects.create(
            form=form,
            branch_name="main",
            version_number=next_num,
            commit_message=f"Merged branch '{source_ver.branch_name}' v{source_ver.version_number} into main",
            schema_snapshot=source_ver.schema_snapshot,
            logic_snapshot=source_ver.logic_snapshot,
            theme_snapshot=source_ver.theme_snapshot,
            settings_snapshot=source_ver.settings_snapshot,
            author=request.user,
        )
        form.schema = merged.schema_snapshot
        form.logic_rules = merged.logic_snapshot
        form.theme = merged.theme_snapshot
        form.revision += 1
        form.save()
        log_audit("form.branch_merged", "form_version", merged.id, actor=request.user, workspace_id=form.workspace_id, request=request)
        return Response({"merged_version": FormVersionSerializer(merged).data, "conflicts_resolved": len(conflicts)})

    @action(detail=True, methods=["post"])
    def diff_versions(self, request, pk=None):
        form = self.get_object()
        v1 = form.versions.filter(id=request.data.get("from_version_id")).first()
        v2 = form.versions.filter(id=request.data.get("to_version_id")).first()
        if not v1 or not v2:
            return Response({"detail": "Both version IDs are required."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(diff_form_versions(v1.schema_snapshot, v2.schema_snapshot, v1.logic_snapshot, v2.logic_snapshot))

    @action(detail=True, methods=["post"])
    def rollback(self, request, pk=None):
        """Safe rollback: saves a recovery snapshot first, then creates a new immutable restored version without deleting history."""
        form = self.get_object()
        if not has_workspace_role(request.user, form.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to rollback versions.")
        ver = form.versions.filter(id=request.data.get("version_id")).first()
        if not ver:
            return Response({"detail": "Version not found."}, status=status.HTTP_404_NOT_FOUND)
        latest_main = form.versions.filter(branch_name="main").order_by("-version_number").first()
        next_num = (latest_main.version_number + 1) if latest_main else 1
        FormVersion.objects.create(
            form=form,
            branch_name="main",
            version_number=next_num,
            commit_message=f"Auto-recovery snapshot before rollback to {ver.branch_name} v{ver.version_number}",
            schema_snapshot=form.schema,
            logic_snapshot=form.logic_rules,
            theme_snapshot=form.theme,
            settings_snapshot=form.settings,
            author=request.user,
        )
        restored = FormVersion.objects.create(
            form=form,
            branch_name="main",
            version_number=next_num + 1,
            commit_message=f"Rolled back to {ver.branch_name} v{ver.version_number}",
            schema_snapshot=ver.schema_snapshot,
            logic_snapshot=ver.logic_snapshot,
            theme_snapshot=ver.theme_snapshot,
            settings_snapshot=ver.settings_snapshot,
            author=request.user,
        )
        form.schema = ver.schema_snapshot
        form.logic_rules = ver.logic_snapshot
        form.theme = ver.theme_snapshot
        form.revision += 1
        form.save()
        log_audit("form.rollback", "form", form.id, actor=request.user, workspace_id=form.workspace_id, metadata={"restored_version": str(ver.id), "new_version": str(restored.id)}, request=request)
        return Response({"form": FormSerializer(form).data, "restored_version": FormVersionSerializer(restored).data})

    @action(detail=True, methods=["post"])
    def simulate(self, request, pk=None):
        form = self.get_object()
        count = int(request.data.get("synthetic_count", 25))
        is_twin = bool(request.data.get("is_digital_twin", False))
        override_schema = request.data.get("proposed_schema")
        override_logic = request.data.get("proposed_logic")
        seed = request.data.get("seed")
        custom_scenarios = request.data.get("custom_scenarios")
        result = run_form_simulation(
            form, count, is_twin, override_schema, override_logic, seed=seed, custom_scenarios=custom_scenarios
        )
        run = FormSimulationRun.objects.create(
            form=form,
            run_by=request.user,
            is_digital_twin=is_twin,
            synthetic_count=result["synthetic_count"],
            health_score=result["health_score"],
            branch_coverage_percent=result["branch_coverage_percent"],
            passed_cases=result["passed_cases"],
            failed_cases=result["failed_cases"],
            issues=result["issues"],
            suggested_fixes=result["suggested_fixes"],
            sample_outputs=result["sample_outputs"],
        )
        data = FormSimulationRunSerializer(run).data
        data["seed"] = result["seed"]
        data["scenario_results"] = result.get("scenario_results", [])
        data["isolation_guarantee"] = result.get("isolation_guarantee")
        return Response(data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def digital_twin_compare(self, request, pk=None):
        form = self.get_object()
        proposed_schema = request.data.get("proposed_schema")
        proposed_logic = request.data.get("proposed_logic")
        count = int(request.data.get("synthetic_count", 25))
        seed = int(request.data.get("seed", 42))
        res = compare_digital_twin(form, proposed_schema, proposed_logic, synthetic_count=count, seed=seed)
        return Response(res)

    @action(detail=True, methods=["get"], url_path=r"simulations/(?P<run_id>[^/.]+)/export")
    def export_simulation(self, request, pk=None, run_id=None):
        form = self.get_object()
        run = form.simulations.filter(id=run_id).first()
        if not run:
            return Response({"detail": "Simulation run not found."}, status=status.HTTP_404_NOT_FOUND)
        fmt = (request.query_params.get("export_format") or request.query_params.get("format") or "json").lower()
        if fmt == "csv":
            resp = HttpResponse(content_type="text/csv")
            resp["Content-Disposition"] = f'attachment; filename="{form.slug}-sim-{str(run.id)[:8]}.csv"'
            writer = csv.writer(resp)
            writer.writerow(["case", "mode", "valid", "computed", "errors"])
            for s in (run.sample_outputs or []):
                writer.writerow([s.get("case"), s.get("mode"), s.get("valid"), _safe_csv_cell(s.get("computed")), _safe_csv_cell(s.get("errors"))])
            return resp
        return Response(FormSimulationRunSerializer(run).data)

    @action(detail=True, methods=["get"])
    def simulations(self, request, pk=None):
        form = self.get_object()
        return Response(FormSimulationRunSerializer(form.simulations.all()[:20], many=True).data)

    @action(detail=True, methods=["post"])
    def impact_analysis(self, request, pk=None):
        form = self.get_object()
        field_key = request.data.get("field_key", "")
        if not field_key:
            return Response({"detail": "field_key is required."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(analyze_field_impact(form, field_key))

    @action(detail=True, methods=["get"])
    def logic_health(self, request, pk=None):
        form = self.get_object()
        return Response(analyze_logic_health(form.schema, form.logic_rules))

    @action(detail=False, methods=["post"])
    def bulk_action(self, request):
        ws = get_active_workspace(request)
        if not ws:
            return Response({"detail": "No active workspace."}, status=status.HTTP_400_BAD_REQUEST)
        act = str(request.data.get("action", "")).lower()
        ids = request.data.get("ids", [])
        if not isinstance(ids, list) or not ids:
            return Response({"detail": "Provide a non-empty list of form ids."}, status=status.HTTP_400_BAD_REQUEST)
        if act == "delete" and not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role required for permanent deletion.")
        if not has_workspace_role(request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role required.")
        qs = Form.objects.filter(workspace=ws, id__in=ids)
        count = qs.count()
        if act == "publish":
            qs.update(status="published", is_trashed=False)
        elif act == "pause":
            qs.update(status="paused")
        elif act == "archive":
            qs.update(status="archived")
        elif act == "trash":
            qs.update(is_trashed=True, trashed_at=timezone.now())
        elif act == "restore":
            qs.update(is_trashed=False, trashed_at=None)
        elif act == "delete":
            qs.delete()
        else:
            return Response({"detail": f"Unsupported bulk action '{act}'."}, status=status.HTTP_400_BAD_REQUEST)
        log_audit(f"form.bulk_{act}", "form", ",".join(str(x) for x in ids[:10]), actor=request.user, workspace_id=ws.id, metadata={"count": count}, request=request)
        return Response({"action": act, "affected_count": count})

    @action(detail=True, methods=["post"])
    def debug_logic(self, request, pk=None):
        form = self.get_object()
        answers = request.data.get("answers", {}) or {}
        eval_res = evaluate_form_submission(form.schema, form.logic_rules, answers, is_partial=True)
        fields = get_form_fields(form.schema)
        from apps.core.expressions import evaluate_condition_group
        rule_traces = []
        for idx, rule in enumerate(form.logic_rules or []):
            cond = rule.get("when") or rule.get("condition") or {}
            matched = evaluate_condition_group(cond, {**answers, **eval_res.get("computed_values", {})})
            rule_traces.append({
                "index": idx,
                "name": rule.get("name", f"Rule {idx + 1}"),
                "matched": matched,
                "actions": rule.get("then", []),
            })
        return Response({
            "valid": eval_res.get("valid", True),
            "errors": eval_res.get("errors", {}),
            "computed_values": eval_res.get("computed_values", {}),
            "visible_fields": eval_res.get("visible_fields", [f.get("key") for f in fields]),
            "hidden_fields": eval_res.get("hidden_fields", []),
            "required_fields": eval_res.get("required_fields", []),
            "redirect_url": eval_res.get("redirect_url"),
            "completion_outcome": eval_res.get("completion_outcome"),
            "rule_traces": rule_traces,
        })

    @action(detail=True, methods=["get", "post"])
    def one_time_links(self, request, pk=None):
        form = self.get_object()
        if request.method == "POST":
            if not has_workspace_role(request.user, form.workspace_id, "editor"):
                raise PermissionDenied("Editor role required.")
            count = min(max(int(request.data.get("count", 1)), 1), 25)
            expires_hours = request.data.get("expires_in_hours")
            exp_dt = timezone.now() + timedelta(hours=int(expires_hours)) if expires_hours else None
            created = []
            for _ in range(count):
                tok = OneTimeToken.objects.create(form=form, expires_at=exp_dt)
                created.append({
                    "id": str(tok.id),
                    "token": tok.token,
                    "used": tok.used,
                    "expires_at": tok.expires_at,
                    "created_at": tok.created_at,
                })
            return Response({"tokens": created}, status=status.HTTP_201_CREATED)
        tokens = [
            {
                "id": str(t.id),
                "token": t.token,
                "used": t.used,
                "used_at": t.used_at,
                "expires_at": t.expires_at,
                "created_at": t.created_at,
            }
            for t in form.one_time_tokens.order_by("-created_at")[:50]
        ]
        return Response({"tokens": tokens})

    @action(detail=True, methods=["get"])
    def responses(self, request, pk=None):
        form = self.get_object()
        qs = form.responses.filter(is_simulation=False)
        status_filter = request.query_params.get("status")
        if status_filter:
            qs = qs.filter(status=status_filter)
        date_from = request.query_params.get("date_from")
        if date_from:
            qs = qs.filter(submitted_at__date__gte=date_from)
        date_to = request.query_params.get("date_to")
        if date_to:
            qs = qs.filter(submitted_at__date__lte=date_to)
        search = (request.query_params.get("search") or "").strip().lower()
        rows = list(qs[:250])
        if search:
            rows = [r for r in rows if search in json.dumps(r.answers, default=str).lower() or search in str(r.id).lower() or search in (r.status or "").lower()]
        return Response(FormResponseSerializer(rows[:200], many=True).data)

    @action(detail=True, methods=["post", "patch"], url_path=r"responses/(?P<response_id>[^/.]+)/update")
    def update_response(self, request, pk=None, response_id=None):
        form = self.get_object()
        if not has_workspace_role(request.user, form.workspace_id, "editor"):
            raise PermissionDenied("Editor role required.")
        resp = form.responses.filter(id=response_id, is_simulation=False).first()
        if not resp:
            return Response({"detail": "Response not found."}, status=status.HTTP_404_NOT_FOUND)
        new_status = request.data.get("status")
        allowed_statuses = (
            "completed",
            "partial",
            "flagged",
            "approved",
            "rejected",
            "accepted",
            "reviewed",
            "archived",
        )
        if new_status in allowed_statuses:
            resp.status = new_status
        note_val = None
        if "note" in request.data:
            note_val = request.data.get("note", "")
        elif isinstance(request.data.get("metadata"), dict) and "note" in request.data["metadata"]:
            note_val = request.data["metadata"].get("note", "")
        if note_val is not None:
            meta = dict(resp.metadata or {})
            meta["note"] = str(note_val)[:1000]
            meta["reviewed_by"] = request.user.email
            meta["reviewed_at"] = timezone.now().isoformat()
            resp.metadata = meta
        resp.save(update_fields=["status", "metadata"])
        return Response(FormResponseSerializer(resp).data)

    @action(detail=True, methods=["get"])
    def export_csv(self, request, pk=None):
        form = self.get_object()
        fmt = (request.query_params.get("export_format") or request.query_params.get("format") or "csv").lower()
        fields = [f["key"] for f in get_form_fields(form.schema) if f.get("key")]
        rows = list(form.responses.filter(is_simulation=False)[:2000])
        if fmt == "json":
            payload = [
                {
                    "response_id": str(r.id),
                    "submitted_at": r.submitted_at.isoformat(),
                    "status": r.status,
                    "integrity_score": r.integrity_score,
                    "quiz_score": r.quiz_score,
                    "answers": r.answers,
                    "computed_values": r.computed_values,
                }
                for r in rows
            ]
            resp = HttpResponse(json.dumps(payload, indent=2, default=str), content_type="application/json")
            resp["Content-Disposition"] = f'attachment; filename="{form.slug}-responses.json"'
            return resp
        if fmt == "xlsx":
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = (form.title or "Responses")[:30]
            ws.append(["response_id", "submitted_at", "status", "integrity_score", "quiz_score"] + fields)
            for r in rows:
                row = [str(r.id), r.submitted_at.isoformat(), r.status, r.integrity_score, r.quiz_score]
                for k in fields:
                    val = r.answers.get(k, r.computed_values.get(k, ""))
                    row.append(_safe_csv_cell(val))
                ws.append(row)
            buf = io.BytesIO()
            wb.save(buf)
            resp = HttpResponse(buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            resp["Content-Disposition"] = f'attachment; filename="{form.slug}-responses.xlsx"'
            return resp
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="{form.slug}-responses.csv"'
        writer = csv.writer(response)
        writer.writerow(["response_id", "submitted_at", "status", "integrity_score", "quiz_score"] + fields)
        for r in rows:
            row = [str(r.id), r.submitted_at.isoformat(), r.status, r.integrity_score, r.quiz_score]
            for k in fields:
                val = r.answers.get(k, r.computed_values.get(k, ""))
                row.append(_safe_csv_cell(val))
            writer.writerow(row)
        return response

    @action(detail=True, methods=["get"])
    def analytics(self, request, pk=None):
        form = self.get_object()
        real_responses = form.responses.filter(is_simulation=False)
        total_submissions = real_responses.count()
        completed = real_responses.filter(status__in=["completed", "approved"]).count()
        partial = real_responses.filter(status="partial").count()
        flagged = real_responses.filter(status="flagged").count()
        views = max(form.views_count, total_submissions)
        completion_rate = round((completed / views) * 100, 1) if views > 0 else 0.0
        avg_duration = round(real_responses.aggregate(a=Avg("completion_seconds"))["a"] or 0, 1)

        daily_trend = list(
            real_responses.annotate(day=TruncDate("submitted_at"))
            .values("day")
            .annotate(count=Count("id"))
            .order_by("day")
        )
        device_breakdown = list(real_responses.values("device_category").annotate(count=Count("id")))
        variant_breakdown = list(
            real_responses.exclude(experiment_variant="")
            .values("experiment_variant")
            .annotate(count=Count("id"), avg_duration=Avg("completion_seconds"))
        )

        # Field choice distributions
        field_stats = {}
        for f in get_form_fields(form.schema):
            key = f.get("key")
            if f.get("type") in ("single_choice", "dropdown", "rating", "star_rating", "nps", "emoji_rating"):
                counts = Counter()
                for r in real_responses:
                    v = r.answers.get(key)
                    if v not in (None, ""):
                        counts[str(v)] += 1
                field_stats[key] = {"label": f.get("label", key), "distribution": dict(counts)}

        return Response(
            {
                "form_id": str(form.id),
                "views": views,
                "total_submissions": total_submissions,
                "completed_submissions": completed,
                "partial_submissions": partial,
                "flagged_submissions": flagged,
                "completion_rate_percent": completion_rate,
                "avg_completion_seconds": avg_duration,
                "daily_trend": [{"date": str(d["day"]), "count": d["count"]} for d in daily_trend],
                "device_breakdown": device_breakdown,
                "experiment_variants": variant_breakdown,
                "field_distributions": field_stats,
            }
        )

    @action(detail=True, methods=["get", "post"])
    def comments(self, request, pk=None):
        form = self.get_object()
        if request.method == "POST":
            c = FormComment.objects.create(
                form=form,
                field_key=request.data.get("field_key", ""),
                author=request.user,
                body=request.data.get("body", ""),
            )
            return Response(FormCommentSerializer(c).data, status=status.HTTP_201_CREATED)
        return Response(FormCommentSerializer(form.comments.all(), many=True).data)

    @action(detail=True, methods=["get", "post"])
    def experiments(self, request, pk=None):
        form = self.get_object()
        if request.method == "POST":
            if not has_workspace_role(request.user, form.workspace_id, "editor"):
                raise PermissionDenied("Editor role or higher is required to create experiments.")
            data = {**request.data, "form": form.id}
            if "variant_b_config" in data and "variant_b_overrides" not in data:
                data["variant_b_overrides"] = data.pop("variant_b_config")
            split = int(data.get("traffic_split_percent", 50))
            if split < 5 or split > 95:
                return Response({"detail": "traffic_split_percent must be between 5 and 95."}, status=status.HTTP_400_BAD_REQUEST)
            ser = FormExperimentSerializer(data=data)
            ser.is_valid(raise_exception=True)
            ser.save(created_by=request.user)
            return Response(ser.data, status=status.HTTP_201_CREATED)
        return Response(FormExperimentSerializer(form.experiments.all(), many=True).data)

    @action(detail=True, methods=["get"], url_path=r"experiments/(?P<exp_id>[^/.]+)/analytics")
    def experiment_analytics(self, request, pk=None, exp_id=None):
        form = self.get_object()
        exp = form.experiments.filter(id=exp_id).first()
        if not exp:
            return Response({"detail": "Experiment not found."}, status=status.HTTP_404_NOT_FOUND)
        views_a = form.view_events.filter(experiment_variant="A", created_at__gte=exp.created_at).count()
        views_b = form.view_events.filter(experiment_variant="B", created_at__gte=exp.created_at).count()
        resp_a = form.responses.filter(is_simulation=False, experiment_variant="A", submitted_at__gte=exp.created_at)
        resp_b = form.responses.filter(is_simulation=False, experiment_variant="B", submitted_at__gte=exp.created_at)
        subs_a = resp_a.count()
        subs_b = resp_b.count()
        rate_a = round((subs_a / max(views_a, subs_a, 1)) * 100, 2) if (views_a or subs_a) else 0.0
        rate_b = round((subs_b / max(views_b, subs_b, 1)) * 100, 2) if (views_b or subs_b) else 0.0
        abs_diff = round(rate_b - rate_a, 2)
        rel_diff = round(((rate_b - rate_a) / rate_a) * 100, 2) if rate_a > 0 else 0.0
        min_sample = 30
        sufficient = views_a >= min_sample and views_b >= min_sample
        return Response({
            "experiment_id": str(exp.id),
            "name": exp.name,
            "status": exp.status,
            "traffic_split_percent": exp.traffic_split_percent,
            "variant_a": {"views": views_a, "submissions": subs_a, "completion_rate_percent": rate_a, "avg_seconds": round(resp_a.aggregate(a=Avg("completion_seconds"))["a"] or 0, 1)},
            "variant_b": {"views": views_b, "submissions": subs_b, "completion_rate_percent": rate_b, "avg_seconds": round(resp_b.aggregate(a=Avg("completion_seconds"))["a"] or 0, 1)},
            "absolute_lift_percent": abs_diff,
            "relative_lift_percent": rel_diff,
            "sample_size_sufficient": sufficient,
            "minimum_recommended_views_per_variant": min_sample,
            "statistical_note": "Sample size meets minimum baseline for comparison." if sufficient else f"Insufficient sample size (< {min_sample} views per variant). Do not declare a statistically significant winner yet.",
        })

    @action(detail=True, methods=["post"], url_path=r"experiments/(?P<exp_id>[^/.]+)/action")
    def experiment_action(self, request, pk=None, exp_id=None):
        form = self.get_object()
        if not has_workspace_role(request.user, form.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required.")
        exp = form.experiments.filter(id=exp_id).first()
        if not exp:
            return Response({"detail": "Experiment not found."}, status=status.HTTP_404_NOT_FOUND)
        act = str(request.data.get("action", "")).lower()
        if act == "start":
            exp.status = "running"
            exp.save(update_fields=["status", "updated_at"])
        elif act == "pause":
            exp.status = "paused"
            exp.save(update_fields=["status", "updated_at"])
        elif act == "complete":
            exp.status = "completed"
            exp.save(update_fields=["status", "updated_at"])
        elif act == "promote":
            if not has_workspace_role(request.user, form.workspace_id, "admin"):
                raise PermissionDenied("Admin role or higher is required to promote an experiment winner.")
            overrides = exp.variant_b_overrides or {}
            new_schema = overrides.get("schema", form.schema)
            new_mode = overrides.get("mode") or overrides.get("experience_mode") or form.experience_mode
            latest = form.versions.filter(branch_name="main").order_by("-version_number").first()
            next_num = (latest.version_number + 1) if latest else 1
            ver = FormVersion.objects.create(
                form=form,
                branch_name="main",
                version_number=next_num,
                tag_name=f"exp-winner-v{next_num}",
                commit_message=f"Promoted Variant B from experiment '{exp.name}'",
                schema_snapshot=new_schema,
                logic_snapshot=form.logic_rules,
                theme_snapshot=form.theme,
                settings_snapshot=form.settings,
                is_published_snapshot=True,
                approval_status="approved",
                author=request.user,
            )
            form.schema = new_schema
            form.experience_mode = new_mode
            form.published_version = ver
            form.status = "published"
            form.revision += 1
            form.save()
            exp.status = "completed"
            exp.save(update_fields=["status", "updated_at"])
            log_audit("experiment.promoted", "form_experiment", exp.id, actor=request.user, workspace_id=form.workspace_id, metadata={"new_version": str(ver.id)}, request=request)
            return Response({"experiment": FormExperimentSerializer(exp).data, "promoted_version": FormVersionSerializer(ver).data})
        else:
            return Response({"detail": "Action must be start, pause, complete, or promote."}, status=status.HTTP_400_BAD_REQUEST)
        return Response(FormExperimentSerializer(exp).data)

    @action(detail=True, methods=["get"], url_path=r"files/(?P<file_id>[^/.]+)/download")
    def download_file(self, request, pk=None, file_id=None):
        form = self.get_object()
        wf = WorkspaceFile.objects.filter(id=file_id, workspace=form.workspace, form=form, is_trashed=False).first()
        if not wf or not wf.file:
            return Response({"detail": "File not found or access denied."}, status=status.HTTP_404_NOT_FOUND)
        return FileResponse(
            wf.file.open("rb"),
            as_attachment=True,
            filename=wf.original_name,
            content_type=wf.mime_type or "application/octet-stream",
        )


class SavedComponentViewSet(viewsets.ModelViewSet):
    serializer_class = SavedComponentSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return SavedComponent.objects.filter(workspace=ws) if ws else SavedComponent.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        serializer.save(workspace=ws, created_by=self.request.user)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def public_form_detail_view(request, slug):
    form = Form.objects.filter(slug=slug, status="published", is_trashed=False).first()
    if not form:
        return Response({"detail": "Form not found or not currently published."}, status=status.HTTP_404_NOT_FOUND)
    if form.expires_at and form.expires_at < timezone.now():
        return Response({"detail": "This form has expired."}, status=status.HTTP_410_GONE)
    if form.submission_limit and form.responses.filter(is_simulation=False).count() >= form.submission_limit:
        return Response({"detail": "This form has reached its submission limit."}, status=status.HTTP_410_GONE)
    ott = (request.query_params.get("token") or "").strip()
    if ott:
        tok_obj = OneTimeToken.objects.filter(form=form, token=ott).first()
        if not tok_obj or tok_obj.used or (tok_obj.expires_at and tok_obj.expires_at < timezone.now()):
            return Response({"detail": "This one-time link is invalid, expired, or has already been used."}, status=status.HTTP_410_GONE)

    is_preview = str(request.query_params.get("preview", "")).lower() in ("1", "true")
    variant = "A"
    schema = form.published_version.schema_snapshot if form.published_version else form.schema
    exp = form.experiments.filter(status="running").first()
    if exp and not is_preview:
        session_seed = (request.query_params.get("session_id") or request.META.get("HTTP_USER_AGENT", "") + request.META.get("REMOTE_ADDR", "")).strip()
        bucket = int(hashlib.sha256(f"{exp.id}:{session_seed}".encode("utf-8")).hexdigest()[:8], 16) % 100
        if bucket < exp.traffic_split_percent:
            variant = "B"
            if exp.variant_b_overrides.get("schema"):
                schema = exp.variant_b_overrides["schema"]

    if not is_preview:
        Form.objects.filter(id=form.id).update(views_count=F("views_count") + 1)
        FormViewEvent.objects.create(
            form=form,
            device_category=request.query_params.get("device", "desktop"),
            referrer=request.META.get("HTTP_REFERER", "")[:255],
            experiment_variant=variant,
        )

    return Response(
        {
            "id": str(form.id),
            "title": form.title,
            "description": form.description,
            "slug": form.slug,
            "experience_mode": form.experience_mode,
            "access_mode": form.access_mode,
            "requires_password": form.access_mode == "password",
            "schema": sanitize_public_schema(schema),
            "logic_rules": form.published_version.logic_snapshot if form.published_version else form.logic_rules,
            "theme": form.theme,
            "settings": form.settings,
            "translations": form.translations,
            "offline_enabled": form.offline_enabled,
            "voice_enabled": form.voice_enabled,
            "experiment_variant": variant,
            "workspace_branding": form.workspace.branding or {},
        }
    )


def _process_single_submission(form: Form, payload: dict, request, offline_synced: bool = False):
    # Enforce workspace monthly quota
    ent = get_workspace_entitlements(form.workspace)
    if ent["responses_used_this_month"] >= ent["monthly_response_limit"]:
        return None, {"detail": "Workspace monthly response quota reached."}, status.HTTP_429_TOO_MANY_REQUESTS

    # Password check
    if form.access_mode == "password":
        pw = payload.get("access_password", "")
        if not form.access_password_hash or not check_password(pw, form.access_password_hash):
            return None, {"detail": "Incorrect form password."}, status.HTTP_403_FORBIDDEN

    # One-time token validation
    one_time_token_str = str(payload.get("one_time_token", "")).strip()
    one_time_token_obj = None
    if one_time_token_str:
        one_time_token_obj = OneTimeToken.objects.filter(form=form, token=one_time_token_str).first()
        if not one_time_token_obj or one_time_token_obj.used or (one_time_token_obj.expires_at and one_time_token_obj.expires_at < timezone.now()):
            return None, {"detail": "One-time submission link is invalid, expired, or already used."}, status.HTTP_410_GONE

    # Idempotency check (crucial for offline sync & duplicate prevention)
    idem_key = str(payload.get("idempotency_key", "")).strip()
    if idem_key:
        existing = form.responses.filter(idempotency_key=idem_key, is_simulation=False).first()
        if existing:
            return existing, None, status.HTTP_200_OK

    schema = form.published_version.schema_snapshot if form.published_version else form.schema
    logic = form.published_version.logic_snapshot if form.published_version else form.logic_rules
    is_partial = bool(payload.get("is_partial", False))

    eval_res = evaluate_form_submission(schema, logic, payload.get("answers", {}), is_partial=is_partial)
    if not eval_res["valid"]:
        return None, {"detail": "Validation failed.", "errors": eval_res["errors"]}, status.HTTP_400_BAD_REQUEST

    integrity = compute_response_integrity(
        form,
        eval_res["answers"],
        completion_seconds=int(payload.get("completion_seconds", 0)),
        honeypot_value=str(payload.get("_hp_trap", "")),
    )

    # Strictly verify every referenced uploaded file_id is bound to this exact (workspace, form, field_key, upload_session_token)
    # and has not already been attached to another response.
    top_session_token = str(payload.get("upload_session_token", "")).strip()
    requested_attachments: list[tuple[str, str, str]] = []
    field_types_by_key = {f.get("key"): f.get("type") for f in get_form_fields(schema)}
    for ans_key, ans_val in (eval_res["answers"] or {}).items():
        if field_types_by_key.get(ans_key) not in UPLOAD_FIELD_TYPES:
            continue
        items = [ans_val] if isinstance(ans_val, dict) else (ans_val if isinstance(ans_val, list) else [])
        for item in items:
            if isinstance(item, dict) and item.get("file_id"):
                fid = str(item["file_id"]).strip()
                tok = str(item.get("upload_session_token") or top_session_token).strip()
                requested_attachments.append((ans_key, fid, tok))

    with transaction.atomic():
        verified_file_ids = []
        for ans_key, fid, tok in requested_attachments:
            wf = WorkspaceFile.objects.select_for_update().filter(
                id=fid,
                workspace=form.workspace,
                form=form,
                field_key=ans_key,
                response__isnull=True,
                is_trashed=False,
            ).first()
            if not wf or not wf.upload_session_token or not tok or not secrets.compare_digest(wf.upload_session_token, tok):
                return None, {
                    "detail": "Validation failed.",
                    "errors": {ans_key: "Invalid, unauthorized, or already-submitted file reference."},
                }, status.HTTP_400_BAD_REQUEST
            verified_file_ids.append(wf.id)

        resp = FormResponse.objects.create(
            form=form,
            form_version=form.published_version,
            experiment_variant=str(payload.get("experiment_variant", "")),
            respondent=request.user if request.user.is_authenticated else None,
            answers=eval_res["answers"],
            computed_values=eval_res["computed_values"],
            quiz_score=eval_res["quiz_score"],
            status="partial" if is_partial else integrity["recommended_status"],
            is_simulation=False,
            idempotency_key=idem_key,
            content_hash=integrity["content_hash"],
            integrity_score=integrity["integrity_score"],
            integrity_flags=integrity["integrity_flags"],
            completion_seconds=int(payload.get("completion_seconds", 0)),
            device_category=str(payload.get("device_category", "desktop"))[:32],
            referrer=str(payload.get("referrer", ""))[:255],
            language=str(payload.get("language", "en"))[:16],
            offline_synced=offline_synced,
        )

        if verified_file_ids:
            WorkspaceFile.objects.filter(id__in=verified_file_ids).update(response=resp)
        if one_time_token_obj and not is_partial:
            updated_tok = OneTimeToken.objects.filter(id=one_time_token_obj.id, used=False).update(used=True, used_at=timezone.now())
            if not updated_tok:
                raise ValueError("One-time token already consumed.")

    Subscription.objects.filter(workspace=form.workspace).update(
        responses_used_this_month=F("responses_used_this_month") + 1
    )

    # Trigger Data Studio field mappings & Flow Engine durable workflows (bounded sync)
    if not is_partial:
        try:
            from apps.data_studio.services import apply_form_mappings_for_response

            apply_form_mappings_for_response(form, resp)
        except Exception:
            pass
        try:
            from apps.flow_engine.runner import trigger_workflows_for_event

            trigger_workflows_for_event(
                workspace=form.workspace,
                trigger_type="form_submitted",
                source_id=str(form.id),
                payload={
                    "form_id": str(form.id),
                    "form_title": form.title,
                    "response_id": str(resp.id),
                    "answers": resp.answers,
                    "computed": resp.computed_values,
                    "quiz_score": resp.quiz_score,
                },
            )
        except Exception:
            pass
        try:
            from apps.ecosystem.webhooks import dispatch_workspace_webhooks

            dispatch_workspace_webhooks(
                form.workspace,
                "form.submitted",
                {
                    "form_id": str(form.id),
                    "form_title": form.title,
                    "response_id": str(resp.id),
                    "answers": resp.answers,
                },
            )
        except Exception:
            pass

    return resp, {
        "response": FormResponseSerializer(resp).data,
        "redirect_url": eval_res["redirect_url"],
        "completion_outcome": eval_res["completion_outcome"],
    }, status.HTTP_201_CREATED


UPLOAD_FIELD_TYPES = {"file_upload", "multi_file_upload", "document_upload", "image_upload", "audio_recording", "video_upload"}

SAFE_UPLOAD_RULES = {
    "document_upload": {
        "exts": {".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv", ".rtf", ".odt", ".json"},
        "mimes": {
            "application/pdf", "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "text/plain", "text/csv", "application/rtf", "application/vnd.oasis.opendocument.text",
            "application/json", "application/octet-stream",
        },
    },
    "image_upload": {
        "exts": {".png", ".jpg", ".jpeg", ".webp", ".gif"},
        "mimes": {"image/png", "image/jpeg", "image/webp", "image/gif"},
    },
    "audio_recording": {
        "exts": {".mp3", ".wav", ".ogg", ".webm", ".m4a"},
        "mimes": {"audio/mpeg", "audio/wav", "audio/x-wav", "audio/ogg", "audio/webm", "audio/mp4"},
    },
    "video_upload": {
        "exts": {".mp4", ".webm", ".mov"},
        "mimes": {"video/mp4", "video/webm", "video/quicktime"},
    },
}


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def public_form_upload_view(request, slug):
    """Secure private file upload for published forms with field validation and workspace quota enforcement."""
    form = Form.objects.filter(slug=slug, status="published", is_trashed=False).first()
    if not form:
        return Response({"detail": "Form not found or not published."}, status=status.HTTP_404_NOT_FOUND)
    if form.expires_at and form.expires_at < timezone.now():
        return Response({"detail": "This form has expired."}, status=status.HTTP_410_GONE)
    if form.submission_limit and form.responses.filter(is_simulation=False).count() >= form.submission_limit:
        return Response({"detail": "Submission limit reached."}, status=status.HTTP_410_GONE)

    upload = request.FILES.get("file")
    field_key = str(request.data.get("field_key", "")).strip()
    if not upload:
        return Response({"detail": "No file was provided."}, status=status.HTTP_400_BAD_REQUEST)
    if not field_key:
        return Response({"detail": "field_key is required."}, status=status.HTTP_400_BAD_REQUEST)

    schema = form.published_version.schema_snapshot if form.published_version else form.schema
    field_def = next((f for f in get_form_fields(schema) if f.get("key") == field_key), None)
    if not field_def or field_def.get("type") not in UPLOAD_FIELD_TYPES:
        return Response({"detail": f"Field '{field_key}' does not accept file uploads."}, status=status.HTTP_400_BAD_REQUEST)

    ftype = field_def.get("type")
    ext = os.path.splitext(upload.name or "")[1].lower()
    mime = (getattr(upload, "content_type", "") or "application/octet-stream").lower()

    # Block executable / script extensions unconditionally
    blocked_exts = {".exe", ".bat", ".cmd", ".sh", ".js", ".mjs", ".html", ".htm", ".svg", ".php", ".py", ".rb", ".jar", ".msi"}
    if ext in blocked_exts:
        return Response({"detail": f"File extension '{ext}' is not allowed for security reasons."}, status=status.HTTP_400_BAD_REQUEST)

    # Category-level safe allowlist
    if ftype in SAFE_UPLOAD_RULES:
        rule = SAFE_UPLOAD_RULES[ftype]
        if ext not in rule["exts"] or mime not in rule["mimes"]:
            return Response(
                {"detail": f"File type '{ext or mime}' is not permitted for {field_def.get('label', ftype)}."},
                status=status.HTTP_400_BAD_REQUEST,
            )
    else:
        all_safe_exts = set().union(*(r["exts"] for r in SAFE_UPLOAD_RULES.values())) | {".zip"}
        all_safe_mimes = set().union(*(r["mimes"] for r in SAFE_UPLOAD_RULES.values())) | {"application/zip", "application/x-zip-compressed"}
        if ext not in all_safe_exts or mime not in all_safe_mimes:
            return Response(
                {"detail": f"File type '{ext or mime}' is not supported."},
                status=status.HTTP_400_BAD_REQUEST,
            )

    # Field-specific allowed_types override (e.g. ".pdf,.docx" or ["pdf", "docx"])
    custom_allowed = field_def.get("allowed_types")
    if custom_allowed:
        if isinstance(custom_allowed, str):
            tokens = [t.strip().lower() for t in custom_allowed.split(",") if t.strip()]
        elif isinstance(custom_allowed, list):
            tokens = [str(t).strip().lower() for t in custom_allowed if str(t).strip()]
        else:
            tokens = []
        if tokens:
            matched = False
            for tok in tokens:
                norm_ext = tok if tok.startswith(".") else f".{tok}"
                if ext == norm_ext or mime == tok or (tok.endswith("/*") and mime.startswith(tok[:-1])):
                    matched = True
                    break
            if not matched:
                return Response(
                    {"detail": f"Only {', '.join(tokens)} files are accepted for this field."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

    # Size limit (field config + platform max)
    platform_max_mb = getattr(settings, "ANVAYA_MAX_UPLOAD_MB", 10)
    field_max_mb = field_def.get("max_size_mb") or platform_max_mb
    try:
        effective_max_mb = min(float(field_max_mb), float(platform_max_mb))
    except (TypeError, ValueError):
        effective_max_mb = float(platform_max_mb)
    if upload.size > int(effective_max_mb * 1024 * 1024):
        return Response(
            {"detail": f"File exceeds the maximum size limit of {effective_max_mb:g} MB."},
            status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
        )

    # Bind upload to respondent session token and enforce workspace storage quota atomically
    session_token = str(request.data.get("upload_session_token", "")).strip()[:64] or secrets.token_urlsafe(24)
    try:
        wf = create_private_workspace_file(
            workspace=form.workspace,
            upload=upload,
            mime_type=mime,
            uploaded_by=request.user if request.user.is_authenticated else None,
            form=form,
            field_key=field_key,
            upload_session_token=session_token,
        )
    except StorageQuotaExceededError:
        return Response(
            {"detail": "Workspace storage quota exceeded. Please contact the form owner."},
            status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
        )

    return Response(
        {
            "file_id": str(wf.id),
            "original_name": wf.original_name,
            "mime_type": wf.mime_type,
            "size_bytes": wf.size_bytes,
            "field_key": field_key,
            "upload_session_token": session_token,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def public_form_submit_view(request, slug):
    form = Form.objects.filter(slug=slug, status="published", is_trashed=False).first()
    if not form:
        return Response({"detail": "Form not found or not published."}, status=status.HTTP_404_NOT_FOUND)
    if form.expires_at and form.expires_at < timezone.now():
        return Response({"detail": "This form has expired."}, status=status.HTTP_410_GONE)
    if form.submission_limit and form.responses.filter(is_simulation=False).count() >= form.submission_limit:
        return Response({"detail": "Submission limit reached."}, status=status.HTTP_410_GONE)

    resp, data, code = _process_single_submission(form, request.data, request, offline_synced=False)
    if resp is None:
        return Response(data, status=code)
    if data is None:
        return Response({"response": FormResponseSerializer(resp).data, "deduplicated": True}, status=status.HTTP_200_OK)
    return Response(data, status=code)


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def public_offline_sync_view(request, slug):
    """Synchronize queued offline PWA submissions with idempotent deduplication."""
    form = Form.objects.filter(slug=slug, status="published", is_trashed=False).first()
    if not form:
        return Response({"detail": "Form not found."}, status=status.HTTP_404_NOT_FOUND)
    items = request.data.get("submissions", [])
    if not isinstance(items, list) or len(items) > 50:
        return Response({"detail": "Provide a list of up to 50 queued submissions."}, status=status.HTTP_400_BAD_REQUEST)

    results = []
    for item in items:
        resp, data, code = _process_single_submission(form, item, request, offline_synced=True)
        results.append({
            "idempotency_key": item.get("idempotency_key", ""),
            "status_code": code,
            "synced": resp is not None,
            "response_id": str(resp.id) if resp else None,
            "error": data if resp is None else None,
        })
    return Response({"synced_count": sum(1 for r in results if r["synced"]), "results": results})


@api_view(["GET"])
def workspace_insights_overview_view(request):
    """Cross-form Anvaya Insights overview & Workspace Command Center KPIs."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    try:
        days = min(max(int(request.query_params.get("days", 30)), 1), 365)
    except (TypeError, ValueError):
        days = 30
    now = timezone.now()
    start_dt = now - timedelta(days=days)
    prev_start_dt = start_dt - timedelta(days=days)

    forms = Form.objects.filter(workspace=ws, is_trashed=False)
    all_responses = FormResponse.objects.filter(form__workspace=ws, is_simulation=False)
    curr_responses = all_responses.filter(submitted_at__gte=start_dt)
    prev_responses = all_responses.filter(submitted_at__gte=prev_start_dt, submitted_at__lt=start_dt)

    total_views = sum(f.views_count for f in forms)
    total_responses = all_responses.count()
    curr_count = curr_responses.count()
    prev_count = prev_responses.count()
    response_delta_pct = round(((curr_count - prev_count) / prev_count) * 100, 1) if prev_count > 0 else (100.0 if curr_count > 0 else 0.0)
    avg_dur = round(all_responses.aggregate(a=Avg("completion_seconds"))["a"] or 0, 1)

    top_forms = list(
        forms.annotate(submissions=Count("responses")).values("id", "title", "slug", "status", "views_count", "submissions").order_by("-submissions")[:10]
    )
    daily = list(
        curr_responses.annotate(day=TruncDate("submitted_at"))
        .values("day")
        .annotate(count=Count("id"))
        .order_by("day")
    )

    # Cross-module Core Platform KPIs
    from apps.data_studio.models import DataTable, DataRecord
    from apps.flow_engine.models import Workflow, WorkflowExecution, ApprovalTask
    from apps.ai_engine.models import AIUsageLog

    table_count = DataTable.objects.filter(workspace=ws).count()
    record_count = DataRecord.objects.filter(table__workspace=ws, is_trashed=False).count()
    active_workflows = Workflow.objects.filter(workspace=ws, status="active").count()
    total_workflows = Workflow.objects.filter(workspace=ws).count()
    recent_runs = WorkflowExecution.objects.filter(workflow__workspace=ws, started_at__gte=start_dt)
    runs_count = recent_runs.count()
    failed_runs = recent_runs.filter(status="failed").count()
    pending_approvals = ApprovalTask.objects.filter(workspace=ws, status="pending").count()
    ai_calls = AIUsageLog.objects.filter(workspace=ws, created_at__gte=start_dt).count()

    ent = get_workspace_entitlements(ws)
    flagged_responses = all_responses.filter(status="flagged").count()
    draft_forms = forms.filter(status="draft").count()

    health_items = []
    if draft_forms > 0:
        health_items.append({"id": "drafts", "severity": "info", "title": f"{draft_forms} unpublished draft form(s)", "action_path": "/app/forms"})
    if flagged_responses > 0:
        health_items.append({"id": "flagged", "severity": "warning", "title": f"{flagged_responses} flagged response(s) awaiting review", "action_path": "/app/forms"})
    if pending_approvals > 0:
        health_items.append({"id": "approvals", "severity": "warning", "title": f"{pending_approvals} workflow approval task(s) pending", "action_path": "/app/flows"})
    if failed_runs > 0:
        health_items.append({"id": "failed_flows", "severity": "error", "title": f"{failed_runs} workflow execution(s) failed in last {days}d", "action_path": "/app/flows"})
    if not health_items:
        health_items.append({"id": "healthy", "severity": "success", "title": "All Core Platform systems operating normally", "action_path": "/app/insights"})

    activity_feed = [
        {
            "id": str(a.id),
            "action": a.action,
            "resource_type": a.resource_type,
            "resource_id": a.resource_id,
            "actor_email": a.actor.email if a.actor else "System",
            "status": a.status,
            "metadata": a.metadata,
            "created_at": a.created_at.isoformat(),
        }
        for a in AuditLog.objects.select_related("actor").filter(workspace_id=ws.id)[:15]
    ]

    return Response(
        {
            "days": days,
            "total_forms": forms.count(),
            "published_forms": forms.filter(status="published").count(),
            "draft_forms": draft_forms,
            "total_views": max(total_views, total_responses),
            "total_responses": total_responses,
            "period_responses": curr_count,
            "prev_period_responses": prev_count,
            "response_delta_percent": response_delta_pct,
            "completion_rate_percent": round((total_responses / max(total_views, total_responses, 1)) * 100, 1),
            "avg_completion_seconds": avg_dur,
            "flagged_responses": flagged_responses,
            "data_tables": table_count,
            "data_records": record_count,
            "active_workflows": active_workflows,
            "total_workflows": total_workflows,
            "workflow_runs": runs_count,
            "failed_workflow_runs": failed_runs,
            "pending_approvals": pending_approvals,
            "ai_requests": ai_calls,
            "entitlements": ent,
            "health_items": health_items,
            "activity_feed": activity_feed,
            "top_forms": top_forms,
            "daily_trend": [{"date": str(d["day"]), "count": d["count"]} for d in daily],
        }
    )


@api_view(["GET", "PUT"])
def overview_layout_view(request):
    """Persist per-user, per-workspace Overview widget layout & visibility."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    key = f"overview_layout:{ws.id}:{request.user.id}"
    default_layout = {
        "widgets": [
            {"id": "kpis", "title": "Key Performance Metrics", "visible": True, "size": "full"},
            {"id": "trend", "title": "Submission & Traffic Trend", "visible": True, "size": "half"},
            {"id": "health", "title": "Workspace Health Center", "visible": True, "size": "half"},
            {"id": "quick_actions", "title": "Quick Actions", "visible": True, "size": "full"},
            {"id": "activity", "title": "Smart Activity Feed", "visible": True, "size": "half"},
            {"id": "top_forms", "title": "Top Performing Forms", "visible": True, "size": "half"},
        ]
    }
    if request.method == "PUT":
        widgets = request.data.get("widgets")
        if not isinstance(widgets, list):
            return Response({"detail": "widgets list required."}, status=status.HTTP_400_BAD_REQUEST)
        obj, _ = SystemSetting.objects.update_or_create(
            key=key,
            defaults={"value": {"widgets": widgets}, "updated_by": request.user, "description": "User Overview Layout"},
        )
        return Response(obj.value)
    existing = SystemSetting.objects.filter(key=key).first()
    return Response(existing.value if existing and existing.value else default_layout)


@api_view(["GET"])
def insights_report_view(request):
    """Deep BI analytics report with funnel, device/referrer breakdowns, evidence-based insights & CSV/JSON export."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    try:
        days = min(max(int(request.query_params.get("days", 30)), 1), 365)
    except (TypeError, ValueError):
        days = 30
    form_id = request.query_params.get("form_id")
    fmt = (request.query_params.get("export_format") or request.query_params.get("format") or "json").lower()
    start_dt = timezone.now() - timedelta(days=days)

    forms_qs = Form.objects.filter(workspace=ws, is_trashed=False)
    if form_id:
        forms_qs = forms_qs.filter(id=form_id)
    resp_qs = FormResponse.objects.filter(form__in=forms_qs, is_simulation=False, submitted_at__gte=start_dt)
    views_qs = FormViewEvent.objects.filter(form__in=forms_qs, created_at__gte=start_dt)

    total_views = max(views_qs.count(), sum(f.views_count for f in forms_qs), resp_qs.count())
    total_started = resp_qs.count()
    completed_count = resp_qs.filter(status__in=["completed", "approved"]).count()
    partial_count = resp_qs.filter(status="partial").count()
    flagged_count = resp_qs.filter(status="flagged").count()
    abandonment_rate = round(((total_views - completed_count) / total_views) * 100, 1) if total_views > 0 else 0.0
    avg_sec = round(resp_qs.aggregate(a=Avg("completion_seconds"))["a"] or 0, 1)
    durations = sorted([r.completion_seconds for r in resp_qs if r.completion_seconds is not None])
    median_sec = durations[len(durations) // 2] if durations else 0

    device_breakdown = list(resp_qs.values("device_category").annotate(count=Count("id")).order_by("-count"))
    referrer_breakdown = list(resp_qs.values("referrer").annotate(count=Count("id")).order_by("-count")[:8])
    daily = list(resp_qs.annotate(day=TruncDate("submitted_at")).values("day").annotate(count=Count("id")).order_by("day"))
    top_forms = list(forms_qs.annotate(submissions=Count("responses")).values("id", "title", "slug", "views_count", "submissions").order_by("-submissions")[:10])

    evidence_insights = []
    if total_views > 0:
        evidence_insights.append({
            "type": "funnel",
            "title": f"Overall completion rate is {round((completed_count / total_views) * 100, 1)}%",
            "evidence": f"{completed_count} completed out of {total_views} view(s) over the last {days} day(s).",
        })
    if device_breakdown:
        top_dev = device_breakdown[0]
        evidence_insights.append({
            "type": "device",
            "title": f"Primary device: {top_dev['device_category']}",
            "evidence": f"{top_dev['count']} of {total_started} submission(s) originated from {top_dev['device_category']}.",
        })
    if flagged_count > 0:
        evidence_insights.append({
            "type": "integrity",
            "title": f"{flagged_count} flagged submission(s) detected",
            "evidence": f"{round((flagged_count / max(total_started, 1)) * 100, 1)}% of period submissions were flagged by integrity checks.",
        })
    if not evidence_insights:
        evidence_insights.append({
            "type": "baseline",
            "title": "Awaiting submission volume",
            "evidence": f"No submissions recorded in the last {days} day(s). Publish a form or submit a test response to populate trends.",
        })

    if fmt == "csv":
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = f'attachment; filename="anvaya-insights-{days}d.csv"'
        writer = csv.writer(response)
        writer.writerow(["metric", "value"])
        writer.writerow(["period_days", days])
        writer.writerow(["views", total_views])
        writer.writerow(["started", total_started])
        writer.writerow(["completed", completed_count])
        writer.writerow(["partial", partial_count])
        writer.writerow(["flagged", flagged_count])
        writer.writerow(["abandonment_rate_percent", abandonment_rate])
        writer.writerow(["avg_completion_seconds", avg_sec])
        writer.writerow(["median_completion_seconds", median_sec])
        writer.writerow([])
        writer.writerow(["date", "submissions"])
        for d in daily:
            writer.writerow([str(d["day"]), d["count"]])
        return response

    return Response({
        "generated_at": timezone.now().isoformat(),
        "period_days": days,
        "form_id": form_id,
        "kpis": {
            "views": total_views,
            "started": total_started,
            "completed": completed_count,
            "partial": partial_count,
            "flagged": flagged_count,
            "completion_rate_percent": round((completed_count / max(total_views, 1)) * 100, 1),
            "abandonment_rate_percent": abandonment_rate,
            "avg_completion_seconds": avg_sec,
            "median_completion_seconds": median_sec,
        },
        "funnel": [
            {"stage": "Form Views", "count": total_views},
            {"stage": "Started / Submitted", "count": total_started},
            {"stage": "Completed", "count": completed_count},
        ],
        "device_breakdown": device_breakdown,
        "referrer_breakdown": [{"referrer": r["referrer"] or "Direct", "count": r["count"]} for r in referrer_breakdown],
        "daily_trend": [{"date": str(d["day"]), "count": d["count"]} for d in daily],
        "top_forms": top_forms,
        "evidence_insights": evidence_insights,
    })
