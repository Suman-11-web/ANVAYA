"""Views for Ecosystem: Network Graph, Applications, Blueprints, PDF Documents, Files, Marketplace, Developer API, Domains, Privacy."""
import hashlib
import io
import json
import re
import secrets
import zipfile
from collections import deque
from datetime import timedelta

import qrcode
from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import Avg, F, Q
from django.http import FileResponse, HttpResponse
from django.utils import timezone
from django.utils.text import slugify
from reportlab.lib.pagesizes import A4, LETTER, landscape, portrait
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.accounts.models import Workspace
from apps.accounts.permissions import get_active_workspace, has_workspace_role
from apps.ai_engine.models import AIAgent
from apps.core.crypto import encrypt_secret
from apps.core.models import log_audit
from apps.core.ssrf import validate_outbound_url
from apps.data_studio.models import DataRecord, DataTable, DataView, FormTableMapping
from apps.ecosystem.models import (
    Blueprint,
    CustomDomain,
    DocumentCertificate,
    DocumentTemplate,
    InternalApplication,
    MarketplaceItem,
    MarketplaceReview,
    PrivacyPolicyConfig,
    WebhookDeliveryLog,
    WebhookEndpoint,
    WorkspaceAPIKey,
    WorkspaceFile,
)
from apps.ecosystem.services import (
    StorageQuotaExceededError,
    cleanup_abandoned_uploads,
    create_private_workspace_file,
)
from apps.flow_engine.models import Workflow
from apps.forms_studio.models import Form, FormResponse


# ---------------------------------------------------------------------------
# Security helpers: Secret scrubbing & unsafe markup validation
# ---------------------------------------------------------------------------
SENSITIVE_KEY_FRAGMENTS = (
    "secret",
    "password",
    "passwd",
    "credential",
    "private_key",
    "signing_key",
    "api_key",
    "access_token",
    "refresh_token",
    "auth_token",
    "encrypted",
    "authorization",
)

UNSAFE_MARKUP_RE = re.compile(
    r"(<\s*script\b|javascript\s*:|on(?:load|error|click|mouseover)\s*=)",
    re.IGNORECASE,
)


def _is_sensitive_key(key_name: str) -> bool:
    low = str(key_name).lower()
    if any(frag in low for frag in SENSITIVE_KEY_FRAGMENTS):
        return True
    return low.endswith("_key") or low.endswith("_token") or low.endswith("_secret")


def _strip_secrets(obj):
    """Recursively scrub sensitive dictionary keys before packaging/publishing bundles."""
    if isinstance(obj, dict):
        cleaned = {}
        for k, v in obj.items():
            if _is_sensitive_key(k):
                cleaned[k] = "[REDACTED]"
            else:
                cleaned[k] = _strip_secrets(v)
        return cleaned
    if isinstance(obj, list):
        return [_strip_secrets(item) for item in obj]
    return obj


def _contains_unsafe_markup(obj) -> bool:
    if isinstance(obj, str):
        return bool(UNSAFE_MARKUP_RE.search(obj))
    if isinstance(obj, dict):
        return any(_contains_unsafe_markup(k) or _contains_unsafe_markup(v) for k, v in obj.items())
    if isinstance(obj, list):
        return any(_contains_unsafe_markup(item) for item in obj)
    return False


# ---------------------------------------------------------------------------
# Serializers
# ---------------------------------------------------------------------------
class InternalApplicationSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = InternalApplication
        fields = [
            "id",
            "name",
            "slug",
            "app_type",
            "description",
            "pages",
            "permissions_config",
            "is_published",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]


class BlueprintSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = Blueprint
        fields = ["id", "name", "slug", "category", "description", "is_public", "bundle", "install_count", "created_at"]
        read_only_fields = ["id", "install_count", "created_at"]


class DocumentTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentTemplate
        fields = [
            "id",
            "name",
            "doc_type",
            "page_size",
            "orientation",
            "version",
            "blocks",
            "body_template",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "version", "created_at", "updated_at"]


class DocumentCertificateSerializer(serializers.ModelSerializer):
    template_name = serializers.CharField(source="template.name", read_only=True, default="")

    class Meta:
        model = DocumentCertificate
        fields = [
            "id",
            "cert_code",
            "recipient_name",
            "title",
            "template",
            "template_name",
            "issued_at",
            "is_revoked",
            "revoked_at",
        ]
        read_only_fields = ["id", "cert_code", "issued_at", "revoked_at"]


class WorkspaceFileSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkspaceFile
        fields = [
            "id",
            "original_name",
            "folder_path",
            "mime_type",
            "size_bytes",
            "sha256_checksum",
            "form",
            "response",
            "field_key",
            "is_private",
            "is_favorite",
            "is_trashed",
            "share_token",
            "share_expires_at",
            "share_max_downloads",
            "share_download_count",
            "created_at",
        ]
        read_only_fields = ["id", "size_bytes", "sha256_checksum", "share_token", "share_download_count", "created_at"]


class MarketplaceReviewSerializer(serializers.ModelSerializer):
    author_email = serializers.EmailField(source="user.email", read_only=True)
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = MarketplaceReview
        fields = ["id", "rating", "comment", "verified_install", "author_email", "author_name", "created_at"]
        read_only_fields = ["id", "verified_install", "created_at"]

    def get_author_name(self, obj):
        return obj.user.full_name or obj.user.email.split("@")[0]


class MarketplaceItemSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)
    review_count = serializers.IntegerField(source="reviews.count", read_only=True)

    class Meta:
        model = MarketplaceItem
        fields = [
            "id",
            "title",
            "slug",
            "item_type",
            "category",
            "description",
            "author_name",
            "version",
            "pricing_tier",
            "payload",
            "rating_avg",
            "review_count",
            "install_count",
            "is_approved",
            "moderation_status",
            "reports_count",
            "created_at",
        ]
        read_only_fields = ["id", "rating_avg", "install_count", "is_approved", "moderation_status", "reports_count", "created_at"]


class WorkspaceAPIKeySerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkspaceAPIKey
        fields = ["id", "name", "key_prefix", "scopes", "is_active", "last_used_at", "created_at"]
        read_only_fields = ["id", "key_prefix", "last_used_at", "created_at"]


class WebhookEndpointSerializer(serializers.ModelSerializer):
    class Meta:
        model = WebhookEndpoint
        fields = ["id", "name", "url", "events", "is_active", "created_at"]
        read_only_fields = ["id", "created_at"]


class CustomDomainSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomDomain
        fields = ["id", "domain", "verification_txt_token", "status", "tls_verified", "created_at"]
        read_only_fields = ["id", "verification_txt_token", "status", "tls_verified", "created_at"]


# ---------------------------------------------------------------------------
# 1. Anvaya Network (Graph, Health Center, Impact Simulator, Data Lineage)
# ---------------------------------------------------------------------------
def _build_workspace_network(ws):
    nodes = []
    edges = []
    health_issues = []

    forms_map = {}
    for f in Form.objects.filter(workspace=ws, is_trashed=False):
        fid = f"form-{f.id}"
        forms_map[str(f.id)] = f
        fields = (f.schema or {}).get("fields", [])
        nodes.append(
            {
                "id": fid,
                "entity_id": str(f.id),
                "type": "form",
                "label": f.title,
                "status": f.status,
                "route": f"/app/forms/{f.id}",
                "meta": {"field_count": len(fields), "mode": f.experience_mode},
            }
        )

    tables_map = {}
    for t in DataTable.objects.filter(workspace=ws):
        tid = f"table-{t.id}"
        tables_map[str(t.id)] = t
        nodes.append(
            {
                "id": tid,
                "entity_id": str(t.id),
                "type": "table",
                "label": t.name,
                "status": "active",
                "route": "/app/data",
                "meta": {"column_count": len(t.columns or []), "record_count": t.records.count()},
            }
        )

    for wf in Workflow.objects.filter(workspace=ws):
        wfid = f"flow-{wf.id}"
        nodes.append(
            {
                "id": wfid,
                "entity_id": str(wf.id),
                "type": "workflow",
                "label": wf.name,
                "status": wf.status,
                "route": "/app/flows",
                "meta": {"trigger_type": wf.trigger_type, "node_count": len(wf.nodes or [])},
            }
        )
        src_form = str((wf.trigger_config or {}).get("form_id") or "")
        if src_form:
            if src_form in forms_map:
                edges.append({"id": f"e-{src_form}-{wf.id}", "source": f"form-{src_form}", "target": wfid, "label": wf.trigger_type, "relation": "trigger"})
            else:
                health_issues.append(
                    {
                        "severity": "high",
                        "node_id": wfid,
                        "code": "broken_workflow_trigger",
                        "message": f"Workflow '{wf.name}' references missing form ID {src_form}.",
                        "repair_route": "/app/flows",
                    }
                )
        for node in wf.nodes or []:
            cfg = node.get("config") or {}
            tgt_table = str(cfg.get("table_id") or "")
            if tgt_table and tgt_table in tables_map:
                edges.append({"id": f"e-{wf.id}-{tgt_table}", "source": wfid, "target": f"table-{tgt_table}", "label": "writes_record", "relation": "action"})

    for app in InternalApplication.objects.filter(workspace=ws):
        aid = f"app-{app.id}"
        nodes.append(
            {
                "id": aid,
                "entity_id": str(app.id),
                "type": "application",
                "label": app.name,
                "status": "published" if app.is_published else "draft",
                "route": "/app/apps",
                "meta": {"app_type": app.app_type, "page_count": len(app.pages or [])},
            }
        )
        for page in app.pages or []:
            tid = str(page.get("table_id") or "")
            fid = str(page.get("form_id") or "")
            if tid:
                if tid in tables_map:
                    edges.append({"id": f"e-t{tid}-a{app.id}", "source": f"table-{tid}", "target": aid, "label": "app_data", "relation": "binding"})
                else:
                    health_issues.append(
                        {
                            "severity": "medium",
                            "node_id": aid,
                            "code": "missing_app_table",
                            "message": f"Application '{app.name}' page '{page.get('title', 'Page')}' binds to a deleted table.",
                            "repair_route": "/app/apps",
                        }
                    )
            if fid:
                if fid in forms_map:
                    edges.append({"id": f"e-f{fid}-a{app.id}", "source": f"form-{fid}", "target": aid, "label": "embedded_form", "relation": "binding"})

    for doc in DocumentTemplate.objects.filter(workspace=ws):
        did = f"doc-{doc.id}"
        nodes.append(
            {
                "id": did,
                "entity_id": str(doc.id),
                "type": "document",
                "label": doc.name,
                "status": doc.doc_type,
                "route": "/app/documents",
                "meta": {"doc_type": doc.doc_type, "version": doc.version},
            }
        )
        # Link forms whose field keys appear in {{token}} placeholders
        tokens = set(re.findall(r"\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}", doc.body_template or ""))
        if tokens:
            for fid_raw, fobj in forms_map.items():
                fkeys = {fld.get("key") for fld in (fobj.schema or {}).get("fields", []) if fld.get("key")}
                overlap = tokens.intersection(fkeys)
                if overlap:
                    edges.append(
                        {
                            "id": f"e-f{fid_raw}-d{doc.id}",
                            "source": f"form-{fid_raw}",
                            "target": did,
                            "label": f"{len(overlap)} merge fields",
                            "relation": "merge_template",
                        }
                    )

    for ag in AIAgent.objects.filter(workspace=ws):
        agid = f"agent-{ag.id}"
        nodes.append(
            {
                "id": agid,
                "entity_id": str(ag.id),
                "type": "agent",
                "label": ag.name,
                "status": "active" if ag.is_active else "paused",
                "route": "/app/agents",
                "meta": {"scopes": ag.allowed_scopes, "require_human_approval": ag.require_human_approval},
            }
        )

    for m in FormTableMapping.objects.filter(workspace=ws):
        fid_raw = str(m.form_id)
        tid_raw = str(m.table_id)
        raw_maps = getattr(m, "field_mappings", None) or []
        fmap = {
            item.get("form_field"): item.get("table_column")
            for item in raw_maps
            if isinstance(item, dict) and item.get("form_field") and item.get("table_column")
        } if isinstance(raw_maps, list) else (raw_maps if isinstance(raw_maps, dict) else {})
        edges.append(
            {
                "id": f"e-map-{m.id}",
                "source": f"form-{fid_raw}",
                "target": f"table-{tid_raw}",
                "label": "field_mapping",
                "relation": "mapping",
                "field_map": fmap,
            }
        )
        if fid_raw in forms_map and tid_raw in tables_map:
            fkeys = {fld.get("key") for fld in (forms_map[fid_raw].schema or {}).get("fields", []) if fld.get("key")}
            col_keys = {c.get("key") for c in (tables_map[tid_raw].columns or []) if c.get("key")}
            for fk, ck in fmap.items():
                if fkeys and fk not in fkeys:
                    health_issues.append(
                        {
                            "severity": "medium",
                            "node_id": f"form-{fid_raw}",
                            "code": "stale_mapping_field",
                            "message": f"Mapping to table '{tables_map[tid_raw].name}' references missing form field '{fk}'.",
                            "repair_route": "/app/data",
                        }
                    )
                if col_keys and ck not in col_keys:
                    health_issues.append(
                        {
                            "severity": "medium",
                            "node_id": f"table-{tid_raw}",
                            "code": "stale_mapping_column",
                            "message": f"Mapping from form '{forms_map[fid_raw].title}' targets missing column '{ck}'.",
                            "repair_route": "/app/data",
                        }
                    )

    return nodes, edges, health_issues


@api_view(["GET"])
def anvaya_network_view(request):
    """Visual Network graph linking Forms, Data Tables, Workflows, Applications, Documents, and AI Agents."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"nodes": [], "edges": [], "health_issues": [], "stats": {}})
    nodes, edges, health_issues = _build_workspace_network(ws)
    type_counts = {}
    for n in nodes:
        type_counts[n["type"]] = type_counts.get(n["type"], 0) + 1
    return Response(
        {
            "nodes": nodes,
            "edges": edges,
            "health_issues": health_issues,
            "stats": {
                "total_nodes": len(nodes),
                "total_edges": len(edges),
                "health_issue_count": len(health_issues),
                "by_type": type_counts,
            },
        }
    )


@api_view(["POST"])
def network_impact_simulate_view(request):
    """Simulate downstream dependency impact of modifying or deleting a node or field."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_400_BAD_REQUEST)
    node_id = str(request.data.get("node_id") or "").strip()
    change_type = str(request.data.get("change_type") or "delete_node").strip()
    field_key = str(request.data.get("field_key") or "").strip()
    if not node_id:
        return Response({"detail": "node_id is required."}, status=status.HTTP_400_BAD_REQUEST)

    nodes, edges, _ = _build_workspace_network(ws)
    nodes_by_id = {n["id"]: n for n in nodes}
    if node_id not in nodes_by_id:
        return Response({"detail": "Node not found in active workspace."}, status=status.HTTP_404_NOT_FOUND)

    adj = {}
    for e in edges:
        adj.setdefault(e["source"], []).append(e)

    visited = {node_id: 0}
    queue = deque([(node_id, 0)])
    direct_impacts = []
    indirect_impacts = []

    while queue:
        curr, depth = queue.popleft()
        for edge in adj.get(curr, []):
            nxt = edge["target"]
            if nxt in visited:
                continue
            # If simulating field-level change on a mapping edge, check whether field_key is actually mapped
            if field_key and edge.get("relation") == "mapping":
                fmap = edge.get("field_map") or {}
                if fmap and field_key not in fmap and field_key not in fmap.values():
                    continue
            visited[nxt] = depth + 1
            queue.append((nxt, depth + 1))
            target_node = nodes_by_id.get(nxt)
            if not target_node:
                continue
            impact_entry = {
                "node_id": nxt,
                "type": target_node["type"],
                "label": target_node["label"],
                "relation": edge.get("label", "dependency"),
                "depth": depth + 1,
                "route": target_node.get("route", "/app/network"),
            }
            if depth == 0:
                direct_impacts.append(impact_entry)
            else:
                indirect_impacts.append(impact_entry)

    total_affected = len(direct_impacts) + len(indirect_impacts)
    if total_affected == 0:
        risk_level = "low"
    elif total_affected <= 2 and change_type != "delete_node":
        risk_level = "medium"
    elif total_affected <= 4:
        risk_level = "high"
    else:
        risk_level = "critical"

    recommendations = []
    if total_affected == 0:
        recommendations.append("No downstream dependencies detected. Safe to proceed.")
    else:
        if any(i["type"] == "table" for i in direct_impacts + indirect_impacts):
            recommendations.append("Update Form-to-Table field mappings in Data Studio before applying this change.")
        if any(i["type"] == "workflow" for i in direct_impacts + indirect_impacts):
            recommendations.append("Review and pause dependent workflows in Flow Studio to prevent failed runs.")
        if any(i["type"] == "application" for i in direct_impacts + indirect_impacts):
            recommendations.append("Verify bound pages in Applications before publishing.")
        if any(i["type"] == "document" for i in direct_impacts + indirect_impacts):
            recommendations.append("Check merge tokens in Documents & PDF templates.")

    return Response(
        {
            "source_node": nodes_by_id[node_id],
            "change_type": change_type,
            "field_key": field_key,
            "risk_level": risk_level,
            "affected_count": total_affected,
            "direct_impacts": direct_impacts,
            "indirect_impacts": indirect_impacts,
            "recommendations": recommendations,
        }
    )


@api_view(["GET"])
def network_lineage_view(request):
    """Trace end-to-end data lineage for a form or specific field across Tables, Workflows, Apps, and Documents."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_400_BAD_REQUEST)
    form_id = request.query_params.get("form_id")
    field_key = (request.query_params.get("field_key") or "").strip()

    form = Form.objects.filter(workspace=ws, id=form_id, is_trashed=False).first() if form_id else Form.objects.filter(workspace=ws, is_trashed=False).first()
    if not form:
        return Response({"form": None, "fields": [], "lineage": []})

    fields = (form.schema or {}).get("fields", [])
    mappings = list(FormTableMapping.objects.filter(workspace=ws, form=form).select_related("table"))
    workflows = list(Workflow.objects.filter(workspace=ws))
    apps = list(InternalApplication.objects.filter(workspace=ws))
    docs = list(DocumentTemplate.objects.filter(workspace=ws))

    target_fields = [f for f in fields if not field_key or f.get("key") == field_key]
    lineage = []
    for fld in target_fields[:30]:
        fk = fld.get("key", "")
        if not fk:
            continue
        destinations = []
        for m in mappings:
            raw_maps = getattr(m, "field_mappings", None) or []
            fmap = {
                item.get("form_field"): item.get("table_column")
                for item in raw_maps
                if isinstance(item, dict) and item.get("form_field") and item.get("table_column")
            } if isinstance(raw_maps, list) else (raw_maps if isinstance(raw_maps, dict) else {})
            col = fmap.get(fk)
            if col:
                destinations.append({"stage": "Data Table", "target": m.table.name, "detail": f"Column '{col}'"})
                for app in apps:
                    if any(str(p.get("table_id")) == str(m.table_id) for p in (app.pages or [])):
                        destinations.append({"stage": "Application", "target": app.name, "detail": f"Bound via table '{m.table.name}'"})
        for wf in workflows:
            if str((wf.trigger_config or {}).get("form_id") or "") == str(form.id):
                destinations.append({"stage": "Workflow", "target": wf.name, "detail": f"Trigger: {wf.trigger_type}"})
        token_re = re.compile(r"\{\{\s*" + re.escape(fk) + r"\s*\}\}")
        for doc in docs:
            if token_re.search(doc.body_template or ""):
                destinations.append({"stage": "Document Template", "target": doc.name, "detail": f"Merge token '{{{{{fk}}}}}'"})
        lineage.append(
            {
                "field_key": fk,
                "label": fld.get("label", fk),
                "field_type": fld.get("type", "short_text"),
                "destinations": destinations,
            }
        )

    return Response(
        {
            "form": {"id": str(form.id), "title": form.title, "status": form.status},
            "fields": [{"key": f.get("key", ""), "label": f.get("label", f.get("key", ""))} for f in fields if f.get("key")],
            "lineage": lineage,
        }
    )


# ---------------------------------------------------------------------------
# 2. Internal Applications (Visual Builder, Live Runtime, Actions, AI Preview)
# ---------------------------------------------------------------------------
class InternalApplicationViewSet(viewsets.ModelViewSet):
    serializer_class = InternalApplicationSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return InternalApplication.objects.filter(workspace=ws) if ws else InternalApplication.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to create applications.")
        pages = serializer.validated_data.get("pages") or []
        if _contains_unsafe_markup(pages):
            raise serializers.ValidationError({"pages": "Unsafe script or executable markup is not permitted."})
        slug = serializer.validated_data.get("slug") or f"{slugify(serializer.validated_data['name'])[:40]}-{secrets.token_hex(2)}"
        obj = serializer.save(workspace=ws, slug=slug, created_by=self.request.user)
        log_audit("application.created", "application", obj.id, actor=self.request.user, workspace_id=ws.id, request=self.request)

    def perform_update(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to update applications.")
        pages = serializer.validated_data.get("pages")
        if pages is not None and _contains_unsafe_markup(pages):
            raise serializers.ValidationError({"pages": "Unsafe script or executable markup is not permitted."})
        obj = serializer.save()
        log_audit("application.updated", "application", obj.id, actor=self.request.user, workspace_id=ws.id, request=self.request)

    @action(detail=True, methods=["post"])
    def duplicate(self, request, pk=None):
        app = self.get_object()
        ws = app.workspace
        if not has_workspace_role(request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to duplicate applications.")
        copy = InternalApplication.objects.create(
            workspace=ws,
            name=f"{app.name} (Copy)",
            slug=f"{slugify(app.name)[:35]}-{secrets.token_hex(2)}",
            app_type=app.app_type,
            description=app.description,
            pages=app.pages,
            permissions_config=app.permissions_config,
            is_published=False,
            created_by=request.user,
        )
        return Response(InternalApplicationSerializer(copy).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def runtime(self, request, pk=None):
        """Return live workspace-scoped data for every configured page in the application."""
        app = self.get_object()
        ws = app.workspace
        min_role = (app.permissions_config or {}).get("min_role", "viewer")
        if not has_workspace_role(request.user, ws.id, min_role):
            raise PermissionDenied(f"Role '{min_role}' or higher is required to view this application.")

        resolved_pages = []
        for idx, page in enumerate(app.pages or []):
            p_entry = {
                "id": page.get("id") or f"page-{idx + 1}",
                "title": page.get("title") or f"Page {idx + 1}",
                "layout": page.get("layout") or "table",
                "components": page.get("components") or [],
                "table": None,
                "records": [],
                "form": None,
                "metrics": {},
            }
            tid = page.get("table_id")
            if tid:
                tbl = DataTable.objects.filter(workspace=ws, id=tid).first()
                if tbl:
                    recs = list(tbl.records.order_by("-created_at")[:50])
                    p_entry["table"] = {"id": str(tbl.id), "name": tbl.name, "columns": tbl.columns or []}
                    p_entry["records"] = [{"id": str(r.id), "data": r.data, "created_at": r.created_at.isoformat()} for r in recs]
                    p_entry["metrics"]["total_records"] = tbl.records.count()
            fid = page.get("form_id")
            if fid:
                frm = Form.objects.filter(workspace=ws, id=fid, is_trashed=False).first()
                if frm:
                    p_entry["form"] = {
                        "id": str(frm.id),
                        "title": frm.title,
                        "slug": frm.slug,
                        "status": frm.status,
                        "response_count": frm.responses.count(),
                    }
                    p_entry["metrics"]["total_responses"] = frm.responses.count()
            resolved_pages.append(p_entry)

        return Response(
            {
                "application": InternalApplicationSerializer(app).data,
                "pages": resolved_pages,
                "can_execute_actions": has_workspace_role(request.user, ws.id, (app.permissions_config or {}).get("action_role", "editor")),
            }
        )

    @action(detail=True, methods=["post"], url_path="execute-action")
    def execute_action(self, request, pk=None):
        """Execute an authorized live data action from inside an Internal Application."""
        app = self.get_object()
        ws = app.workspace
        action_role = (app.permissions_config or {}).get("action_role", "editor")
        if not has_workspace_role(request.user, ws.id, action_role):
            raise PermissionDenied(f"Role '{action_role}' or higher is required to execute application actions.")

        action_type = str(request.data.get("action_type") or "").strip()
        if action_type == "update_record":
            record_id = request.data.get("record_id")
            updates = request.data.get("updates") or {}
            rec = DataRecord.objects.filter(table__workspace=ws, id=record_id).first()
            if not rec:
                return Response({"detail": "Record not found in workspace."}, status=status.HTTP_404_NOT_FOUND)
            data = dict(rec.data or {})
            data.update(updates)
            rec.data = data
            rec.save(update_fields=["data", "updated_at"])
            log_audit("application.record_updated", "data_record", rec.id, actor=request.user, workspace_id=ws.id, metadata={"app_id": str(app.id)}, request=request)
            return Response({"detail": "Record updated.", "record": {"id": str(rec.id), "data": rec.data}})

        if action_type == "create_record":
            table_id = request.data.get("table_id")
            data = request.data.get("data") or {}
            tbl = DataTable.objects.filter(workspace=ws, id=table_id).first()
            if not tbl:
                return Response({"detail": "Table not found in workspace."}, status=status.HTTP_404_NOT_FOUND)
            rec = DataRecord.objects.create(table=tbl, data=data, created_by=request.user)
            log_audit("application.record_created", "data_record", rec.id, actor=request.user, workspace_id=ws.id, metadata={"app_id": str(app.id)}, request=request)
            return Response({"detail": "Record created.", "record": {"id": str(rec.id), "data": rec.data}}, status=status.HTTP_201_CREATED)

        return Response({"detail": f"Unsupported action_type '{action_type}'."}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=False, methods=["post"], url_path="ai-preview")
    def ai_preview(self, request):
        """Generate a structured editable application preview bound to real workspace tables/forms."""
        ws = get_active_workspace(request)
        if not ws:
            return Response({"detail": "No active workspace."}, status=status.HTTP_400_BAD_REQUEST)
        prompt = str(request.data.get("prompt") or "").strip()
        app_type = str(request.data.get("app_type") or "crm").strip()
        if not prompt:
            return Response({"detail": "Prompt is required."}, status=status.HTTP_400_BAD_REQUEST)

        tables = list(DataTable.objects.filter(workspace=ws)[:3])
        forms = list(Form.objects.filter(workspace=ws, is_trashed=False)[:3])
        primary_table = tables[0] if tables else None
        primary_form = forms[0] if forms else None

        suggested_name = prompt[:48].strip().rstrip(".")
        if len(suggested_name) < 4:
            suggested_name = f"{app_type.title()} Portal"

        pages = [
            {
                "id": "page-overview",
                "title": "Operations Overview",
                "layout": "kpi_and_table",
                "table_id": str(primary_table.id) if primary_table else "",
                "form_id": str(primary_form.id) if primary_form else "",
                "components": [
                    {"type": "kpi_cards", "title": "Live Metrics"},
                    {"type": "data_table", "title": primary_table.name if primary_table else "Records Table", "allow_inline_update": True},
                ],
            },
            {
                "id": "page-intake",
                "title": "Intake & Submissions",
                "layout": "form_and_feed",
                "table_id": str(primary_table.id) if primary_table else "",
                "form_id": str(primary_form.id) if primary_form else "",
                "components": [
                    {"type": "form_embed", "title": primary_form.title if primary_form else "Primary Intake Form"},
                    {"type": "approval_actions", "title": "Quick Status Actions"},
                ],
            },
        ]
        return Response(
            {
                "name": suggested_name,
                "app_type": app_type,
                "description": f"Generated from prompt: {prompt}",
                "pages": pages,
                "permissions_config": {"min_role": "viewer", "action_role": "editor"},
                "bound_resources": {
                    "table": primary_table.name if primary_table else None,
                    "form": primary_form.title if primary_form else None,
                },
            }
        )


# ---------------------------------------------------------------------------
# 3. Blueprints (Package, Preflight, Transactional Install with ID Remapping)
# ---------------------------------------------------------------------------
class BlueprintViewSet(viewsets.ModelViewSet):
    serializer_class = BlueprintSerializer

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        ws = get_active_workspace(self.request) if self.request.user.is_authenticated else None
        if ws:
            return Blueprint.objects.filter(Q(is_public=True) | Q(workspace=ws)).distinct()
        return Blueprint.objects.filter(is_public=True)

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to create blueprints.")
        clean_bundle = _strip_secrets(serializer.validated_data.get("bundle") or {})
        slug = serializer.validated_data.get("slug") or f"{slugify(serializer.validated_data['name'])[:40]}-{secrets.token_hex(2)}"
        serializer.save(workspace=ws, slug=slug, bundle=clean_bundle)

    @action(detail=False, methods=["post"])
    def package(self, request):
        """Package current workspace Forms, Tables, Mappings, Workflows, Documents, and Apps into a clean Blueprint."""
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to package workspace blueprints.")

        name = str(request.data.get("name") or f"{ws.name} Blueprint").strip()
        category = str(request.data.get("category") or "business").strip()
        description = str(request.data.get("description") or f"Packaged from workspace {ws.name}.").strip()
        is_public = bool(request.data.get("is_public", False))

        form_ids = request.data.get("form_ids")
        table_ids = request.data.get("table_ids")

        forms_qs = Form.objects.filter(workspace=ws, is_trashed=False)
        if form_ids:
            forms_qs = forms_qs.filter(id__in=form_ids)
        tables_qs = DataTable.objects.filter(workspace=ws)
        if table_ids:
            tables_qs = tables_qs.filter(id__in=table_ids)

        bundle = {
            "forms": [
                {
                    "source_id": str(f.id),
                    "title": f.title,
                    "description": f.description,
                    "experience_mode": f.experience_mode,
                    "fields": (f.schema or {}).get("fields", []),
                    "logic_rules": f.logic_rules or [],
                }
                for f in forms_qs[:20]
            ],
            "tables": [
                {
                    "source_id": str(t.id),
                    "name": t.name,
                    "columns": t.columns or [],
                }
                for t in tables_qs[:20]
            ],
            "mappings": [
                {
                    "source_form_id": str(m.form_id),
                    "source_table_id": str(m.table_id),
                    "field_mappings": getattr(m, "field_mappings", None) or [],
                }
                for m in FormTableMapping.objects.filter(workspace=ws)[:30]
            ],
            "workflows": [
                {
                    "name": wf.name,
                    "trigger_type": wf.trigger_type,
                    "trigger_config": wf.trigger_config or {},
                    "nodes": wf.nodes or [],
                    "edges": wf.edges or [],
                }
                for wf in Workflow.objects.filter(workspace=ws)[:20]
            ],
            "documents": [
                {
                    "name": d.name,
                    "doc_type": d.doc_type,
                    "page_size": d.page_size,
                    "orientation": d.orientation,
                    "body_template": d.body_template,
                    "blocks": d.blocks or [],
                }
                for d in DocumentTemplate.objects.filter(workspace=ws)[:20]
            ],
            "applications": [
                {
                    "name": a.name,
                    "app_type": a.app_type,
                    "description": a.description,
                    "pages": a.pages or [],
                    "permissions_config": a.permissions_config or {},
                }
                for a in InternalApplication.objects.filter(workspace=ws)[:10]
            ],
        }
        sanitized_bundle = _strip_secrets(bundle)
        bp = Blueprint.objects.create(
            workspace=ws,
            name=name,
            slug=f"{slugify(name)[:40]}-{secrets.token_hex(3)}",
            category=category,
            description=description,
            is_public=is_public,
            bundle=sanitized_bundle,
        )
        log_audit("blueprint.packaged", "blueprint", bp.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response(BlueprintSerializer(bp).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def preflight(self, request, pk=None):
        """Preview exact resources to be created and detect naming conflicts before installation."""
        bp = self.get_object()
        ws = get_active_workspace(request)
        if not ws:
            return Response({"detail": "No active workspace."}, status=status.HTTP_400_BAD_REQUEST)
        prefix = str(request.data.get("name_prefix") or "").strip()
        bundle = bp.bundle or {}

        existing_forms = set(Form.objects.filter(workspace=ws, is_trashed=False).values_list("title", flat=True))
        existing_tables = set(DataTable.objects.filter(workspace=ws).values_list("name", flat=True))
        existing_flows = set(Workflow.objects.filter(workspace=ws).values_list("name", flat=True))

        def _named(raw):
            return f"{prefix} {raw}".strip() if prefix else raw

        conflicts = []
        will_create = {
            "forms": [_named(f.get("title", bp.name)) for f in bundle.get("forms", [])],
            "tables": [_named(t.get("name", f"{bp.name} Table")) for t in bundle.get("tables", [])],
            "workflows": [_named(w.get("name", f"{bp.name} Flow")) for w in bundle.get("workflows", [])],
            "documents": [_named(d.get("name", f"{bp.name} Document")) for d in bundle.get("documents", [])],
            "applications": [_named(a.get("name", f"{bp.name} App")) for a in bundle.get("applications", [])],
        }
        for name in will_create["forms"]:
            if name in existing_forms:
                conflicts.append({"type": "form", "name": name, "resolution": "Will install with unique slug; add a name prefix to distinguish."})
        for name in will_create["tables"]:
            if name in existing_tables:
                conflicts.append({"type": "table", "name": name, "resolution": "Will install with unique slug; add a name prefix to distinguish."})
        for name in will_create["workflows"]:
            if name in existing_flows:
                conflicts.append({"type": "workflow", "name": name, "resolution": "Workflow will be installed as draft."})

        return Response(
            {
                "blueprint": {"id": str(bp.id), "name": bp.name, "category": bp.category},
                "will_create": will_create,
                "total_resources": sum(len(v) for v in will_create.values()),
                "conflicts": conflicts,
            }
        )

    @action(detail=True, methods=["post"])
    def install(self, request, pk=None):
        """Transactionally install a Blueprint bundle with ID remapping across Forms, Tables, Workflows, Docs, and Apps."""
        bp = self.get_object()
        ws = get_active_workspace(request)
        if not ws:
            return Response({"detail": "No active workspace."}, status=status.HTTP_400_BAD_REQUEST)
        if not has_workspace_role(request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to install blueprints.")

        prefix = str(request.data.get("name_prefix") or "").strip()
        bundle = _strip_secrets(bp.bundle or {})

        def _named(raw):
            return f"{prefix} {raw}".strip() if prefix else raw

        created_forms = []
        created_tables = []
        created_workflows = []
        created_documents = []
        created_applications = []
        form_id_map = {}
        table_id_map = {}

        with transaction.atomic():
            for fdef in bundle.get("forms", []):
                title = _named(fdef.get("title", bp.name))
                f = Form.objects.create(
                    workspace=ws,
                    created_by=request.user,
                    title=title,
                    description=fdef.get("description", ""),
                    slug=f"{slugify(title)[:30]}-{secrets.token_hex(3)}",
                    experience_mode=fdef.get("experience_mode", "classic"),
                    schema={"fields": fdef.get("fields", [])},
                    logic_rules=fdef.get("logic_rules", []),
                    status="draft",
                )
                if fdef.get("source_id"):
                    form_id_map[str(fdef["source_id"])] = str(f.id)
                created_forms.append({"id": str(f.id), "title": f.title})

            for tdef in bundle.get("tables", []):
                tname = _named(tdef.get("name", f"{bp.name} Records"))
                t = DataTable.objects.create(
                    workspace=ws,
                    created_by=request.user,
                    name=tname,
                    slug=f"{slugify(tname)[:30]}-{secrets.token_hex(2)}",
                    columns=tdef.get("columns", []),
                )
                DataView.objects.create(table=t, name="Grid View", view_type="spreadsheet", is_default=True)
                if tdef.get("source_id"):
                    table_id_map[str(tdef["source_id"])] = str(t.id)
                created_tables.append({"id": str(t.id), "name": t.name})

            for mdef in bundle.get("mappings", []):
                new_fid = form_id_map.get(str(mdef.get("source_form_id") or ""))
                new_tid = table_id_map.get(str(mdef.get("source_table_id") or ""))
                if new_fid and new_tid:
                    FormTableMapping.objects.create(
                        workspace=ws,
                        form_id=new_fid,
                        table_id=new_tid,
                        field_mappings=mdef.get("field_mappings", []),
                    )

            for wdef in bundle.get("workflows", []):
                tcfg = dict(wdef.get("trigger_config") or {})
                old_fid = str(tcfg.get("form_id") or "")
                if old_fid in form_id_map:
                    tcfg["form_id"] = form_id_map[old_fid]
                wf = Workflow.objects.create(
                    workspace=ws,
                    created_by=request.user,
                    name=_named(wdef.get("name", f"{bp.name} Workflow")),
                    trigger_type=wdef.get("trigger_type", "form_submitted"),
                    trigger_config=tcfg,
                    nodes=wdef.get("nodes", []),
                    edges=wdef.get("edges", []),
                    status="draft",
                )
                created_workflows.append({"id": str(wf.id), "name": wf.name})

            for ddef in bundle.get("documents", []):
                doc = DocumentTemplate.objects.create(
                    workspace=ws,
                    created_by=request.user,
                    name=_named(ddef.get("name", f"{bp.name} Document")),
                    doc_type=ddef.get("doc_type", "pdf_report"),
                    page_size=ddef.get("page_size", "A4"),
                    orientation=ddef.get("orientation", "portrait"),
                    body_template=ddef.get("body_template", ""),
                    blocks=ddef.get("blocks", []),
                )
                created_documents.append({"id": str(doc.id), "name": doc.name})

            for adef in bundle.get("applications", []):
                remapped_pages = []
                for p in adef.get("pages", []):
                    p_copy = dict(p)
                    if str(p_copy.get("form_id") or "") in form_id_map:
                        p_copy["form_id"] = form_id_map[str(p_copy["form_id"])]
                    if str(p_copy.get("table_id") or "") in table_id_map:
                        p_copy["table_id"] = table_id_map[str(p_copy["table_id"])]
                    remapped_pages.append(p_copy)
                aname = _named(adef.get("name", f"{bp.name} App"))
                app = InternalApplication.objects.create(
                    workspace=ws,
                    created_by=request.user,
                    name=aname,
                    slug=f"{slugify(aname)[:35]}-{secrets.token_hex(2)}",
                    app_type=adef.get("app_type", "crm"),
                    description=adef.get("description", ""),
                    pages=remapped_pages,
                    permissions_config=adef.get("permissions_config", {}),
                    is_published=False,
                )
                created_applications.append({"id": str(app.id), "name": app.name})

            Blueprint.objects.filter(id=bp.id).update(install_count=F("install_count") + 1)

        log_audit("blueprint.installed", "blueprint", bp.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response(
            {
                "detail": f"Installed blueprint '{bp.name}'.",
                "created_forms": [f["id"] for f in created_forms],
                "created_tables": [t["id"] for t in created_tables],
                "created_workflows": [w["id"] for w in created_workflows],
                "created_documents": [d["id"] for d in created_documents],
                "created_applications": [a["id"] for a in created_applications],
                "summary": {
                    "forms": created_forms,
                    "tables": created_tables,
                    "workflows": created_workflows,
                    "documents": created_documents,
                    "applications": created_applications,
                },
            },
            status=status.HTTP_201_CREATED,
        )


# ---------------------------------------------------------------------------
# 4. Documents & PDF (Merge Engine, QR Certificates, Verification, Batch ZIP)
# ---------------------------------------------------------------------------
def _render_pdf_bytes(tmpl: DocumentTemplate, values: dict, cert_code: str = "") -> bytes:
    base_size = LETTER if (tmpl.page_size or "A4").upper() == "LETTER" else A4
    page_dim = landscape(base_size) if (tmpl.orientation or "portrait").lower() == "landscape" else portrait(base_size)
    width, height = page_dim

    rendered = tmpl.body_template or ""
    for k, v in (values or {}).items():
        rendered = rendered.replace(f"{{{{{k}}}}}", str(v))

    buf = io.BytesIO()
    p = canvas.Canvas(buf, pagesize=page_dim)

    # Header bar
    p.setFillColorRGB(0.08, 0.14, 0.28)
    p.rect(0, height - 68, width, 68, stroke=0, fill=1)
    p.setFillColorRGB(1, 1, 1)
    p.setFont("Helvetica-Bold", 16)
    p.drawString(48, height - 42, f"ANVAYA  |  {tmpl.name}")
    p.setFont("Helvetica", 9)
    p.drawRightString(width - 48, height - 42, f"{tmpl.doc_type.replace('_', ' ').title()}  •  v{tmpl.version}")

    # Body text
    p.setFillColorRGB(0.1, 0.12, 0.18)
    p.setFont("Helvetica", 11)
    y = height - 104
    max_chars = 115 if (tmpl.orientation or "").lower() == "landscape" else 88
    for raw_line in rendered.splitlines():
        line = raw_line if raw_line.strip() else " "
        while len(line) > max_chars:
            p.drawString(48, y, line[:max_chars])
            line = line[max_chars:]
            y -= 17
            if y < 95:
                p.showPage()
                p.setFont("Helvetica", 11)
                y = height - 64
        p.drawString(48, y, line)
        y -= 17
        if y < 95:
            p.showPage()
            p.setFont("Helvetica", 11)
            y = height - 64

    # Certificate QR footer when issued
    if cert_code:
        qr_img = qrcode.make(f"ANVAYA-VERIFY:{cert_code}")
        qr_buf = io.BytesIO()
        qr_img.save(qr_buf, format="PNG")
        qr_buf.seek(0)
        p.drawImage(ImageReader(qr_buf), width - 120, 28, width=72, height=72)
        p.setFont("Helvetica-Bold", 9)
        p.setFillColorRGB(0.12, 0.3, 0.55)
        p.drawString(48, 56, f"Verified Certificate Code: {cert_code}")
        p.setFont("Helvetica", 8)
        p.setFillColorRGB(0.35, 0.4, 0.48)
        p.drawString(48, 42, f"Issued: {timezone.now().strftime('%Y-%m-%d %H:%M UTC')}  •  Verify via /api/v1/ecosystem/documents/verify/{cert_code}/")

    p.showPage()
    p.save()
    return buf.getvalue()


class DocumentTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = DocumentTemplateSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return DocumentTemplate.objects.filter(workspace=ws) if ws else DocumentTemplate.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to create document templates.")
        serializer.save(workspace=ws, created_by=self.request.user)

    def perform_update(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(self.request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to update document templates.")
        serializer.save(version=(self.get_object().version or 1) + 1)

    @action(detail=False, methods=["get"])
    def certificates(self, request):
        ws = get_active_workspace(request)
        if not ws:
            return Response([])
        certs = DocumentCertificate.objects.filter(workspace=ws).select_related("template")[:100]
        return Response(DocumentCertificateSerializer(certs, many=True).data)

    @action(detail=True, methods=["post"])
    def generate_pdf(self, request, pk=None):
        tmpl = self.get_object()
        ws = tmpl.workspace
        values = dict(request.data.get("values") or {})

        response_id = request.data.get("response_id")
        if response_id:
            fr = FormResponse.objects.filter(form__workspace=ws, id=response_id).first()
            if not fr:
                return Response({"detail": "FormResponse not found in workspace."}, status=status.HTTP_404_NOT_FOUND)
            merged = dict(fr.answers or {})
            merged.setdefault("response_id", str(fr.id))
            merged.setdefault("submitted_at", fr.created_at.strftime("%Y-%m-%d %H:%M"))
            merged.update(values)
            values = merged

        record_id = request.data.get("record_id")
        if record_id:
            rec = DataRecord.objects.filter(table__workspace=ws, id=record_id).first()
            if not rec:
                return Response({"detail": "DataRecord not found in workspace."}, status=status.HTTP_404_NOT_FOUND)
            merged = dict(rec.data or {})
            merged.setdefault("record_id", str(rec.id))
            merged.update(values)
            values = merged

        values.setdefault("date", timezone.now().strftime("%Y-%m-%d"))

        cert_code = ""
        cert_obj = None
        if request.data.get("issue_certificate") or tmpl.doc_type == "certificate":
            cert_code = f"ANV-CERT-{secrets.token_hex(4).upper()}"
            recipient = str(values.get("full_name") or values.get("recipient_name") or values.get("name") or "Recipient")[:180]
            cert_obj = DocumentCertificate.objects.create(
                workspace=ws,
                template=tmpl,
                cert_code=cert_code,
                recipient_name=recipient,
                title=tmpl.name,
                issued_by=request.user,
            )
            values["certificate_code"] = cert_code

        pdf_bytes = _render_pdf_bytes(tmpl, values, cert_code=cert_code)

        if request.data.get("save_to_vault"):
            fname = f"{slugify(tmpl.name)}-{timezone.now().strftime('%Y%m%d-%H%M%S')}.pdf"
            cf = ContentFile(pdf_bytes, name=fname)
            try:
                wf = create_private_workspace_file(
                    workspace=ws,
                    upload=cf,
                    mime_type="application/pdf",
                    uploaded_by=request.user,
                )
                wf.folder_path = "generated_documents"
                wf.save(update_fields=["folder_path"])
            except StorageQuotaExceededError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
            return Response(
                {
                    "detail": "PDF generated and saved to private File Manager.",
                    "file": WorkspaceFileSerializer(wf).data,
                    "certificate": DocumentCertificateSerializer(cert_obj).data if cert_obj else None,
                },
                status=status.HTTP_201_CREATED,
            )

        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="{slugify(tmpl.name)}.pdf"'
        if cert_code:
            resp["X-Anvaya-Certificate-Code"] = cert_code
        return resp

    @action(detail=True, methods=["post"], url_path="batch-generate")
    def batch_generate(self, request, pk=None):
        """Generate up to 25 PDFs in a single bounded ZIP download (PythonAnywhere Free safe)."""
        tmpl = self.get_object()
        ws = tmpl.workspace
        rows = request.data.get("rows") or []
        response_ids = request.data.get("response_ids") or []
        record_ids = request.data.get("record_ids") or []

        items = []
        for r in rows[:25]:
            if isinstance(r, dict):
                items.append(r)
        if response_ids:
            for fr in FormResponse.objects.filter(form__workspace=ws, id__in=response_ids[:25]):
                d = dict(fr.answers or {})
                d.setdefault("response_id", str(fr.id))
                items.append(d)
        if record_ids:
            for rec in DataRecord.objects.filter(table__workspace=ws, id__in=record_ids[:25]):
                d = dict(rec.data or {})
                d.setdefault("record_id", str(rec.id))
                items.append(d)

        if not items:
            return Response({"detail": "Provide rows, response_ids, or record_ids (max 25)."}, status=status.HTTP_400_BAD_REQUEST)

        zip_buf = io.BytesIO()
        with zipfile.ZipFile(zip_buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for idx, vals in enumerate(items[:25], start=1):
                pdf_bytes = _render_pdf_bytes(tmpl, vals)
                zf.writestr(f"{slugify(tmpl.name)}-{idx:02d}.pdf", pdf_bytes)

        resp = HttpResponse(zip_buf.getvalue(), content_type="application/zip")
        resp["Content-Disposition"] = f'attachment; filename="{slugify(tmpl.name)}-batch.zip"'
        return resp


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def verify_certificate_view(request, cert_code: str):
    """Public verification endpoint for issued Anvaya PDF certificates."""
    cert = DocumentCertificate.objects.filter(cert_code=cert_code.strip()).first()
    if not cert:
        return Response({"valid": False, "status": "not_found", "cert_code": cert_code}, status=status.HTTP_404_NOT_FOUND)
    return Response(
        {
            "valid": not cert.is_revoked,
            "status": "revoked" if cert.is_revoked else "valid",
            "cert_code": cert.cert_code,
            "recipient_name": cert.recipient_name,
            "title": cert.title,
            "issued_at": cert.issued_at.isoformat(),
            "revoked_at": cert.revoked_at.isoformat() if cert.revoked_at else None,
        }
    )


@api_view(["POST"])
def revoke_certificate_view(request, cert_code: str):
    """Revoke an issued certificate (workspace editor/admin only)."""
    ws = get_active_workspace(request)
    if not ws or not has_workspace_role(request.user, ws.id, "editor"):
        raise PermissionDenied("Editor role or higher is required to revoke certificates.")
    cert = DocumentCertificate.objects.filter(workspace=ws, cert_code=cert_code.strip()).first()
    if not cert:
        return Response({"detail": "Certificate not found in active workspace."}, status=status.HTTP_404_NOT_FOUND)
    cert.is_revoked = True
    cert.revoked_at = timezone.now()
    cert.save(update_fields=["is_revoked", "revoked_at"])
    log_audit("document.certificate_revoked", "certificate", cert.id, actor=request.user, workspace_id=ws.id, request=request)
    return Response(DocumentCertificateSerializer(cert).data)


# ---------------------------------------------------------------------------
# 5. File Manager (Folders, Favorites, Preview, Usage, Share Links, Storage)
# ---------------------------------------------------------------------------
SAFE_PREVIEW_MIMES = {
    "image/png",
    "image/jpeg",
    "image/webp",
    "image/gif",
    "application/pdf",
    "text/plain",
    "text/csv",
    "application/json",
}


class WorkspaceFileViewSet(viewsets.ModelViewSet):
    serializer_class = WorkspaceFileSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        if not ws:
            return WorkspaceFile.objects.none()
        qs = WorkspaceFile.objects.filter(workspace=ws)
        if self.action in ("list",):
            trashed = self.request.query_params.get("trashed")
            if trashed == "1":
                qs = qs.filter(is_trashed=True)
            else:
                qs = qs.filter(is_trashed=False)
            if self.request.query_params.get("favorites") == "1":
                qs = qs.filter(is_favorite=True)
            folder = self.request.query_params.get("folder")
            if folder is not None and folder != "":
                qs = qs.filter(folder_path=folder.strip("/"))
            q = (self.request.query_params.get("q") or "").strip()
            if q:
                qs = qs.filter(Q(original_name__icontains=q) | Q(folder_path__icontains=q) | Q(mime_type__icontains=q))
            mime_group = (self.request.query_params.get("mime_group") or "").strip()
            if mime_group == "image":
                qs = qs.filter(mime_type__startswith="image/")
            elif mime_group == "pdf":
                qs = qs.filter(mime_type="application/pdf")
            elif mime_group == "document":
                qs = qs.filter(Q(mime_type__icontains="word") | Q(mime_type__icontains="text") | Q(mime_type__icontains="json"))
            elif mime_group == "media":
                qs = qs.filter(Q(mime_type__startswith="audio/") | Q(mime_type__startswith="video/"))
        return qs

    def create(self, request, *args, **kwargs):
        ws = get_active_workspace(request)
        upload = request.FILES.get("file")
        if not ws or not upload:
            return Response({"detail": "File is required."}, status=status.HTTP_400_BAD_REQUEST)
        if not has_workspace_role(request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to upload files.")
        max_bytes = getattr(settings, "ANVAYA_MAX_UPLOAD_MB", 10) * 1024 * 1024
        if upload.size > max_bytes:
            return Response(
                {"detail": f"File exceeds maximum allowed size ({getattr(settings, 'ANVAYA_MAX_UPLOAD_MB', 10)} MB)."},
                status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            )
        allowed_mimes = {
            "image/png",
            "image/jpeg",
            "image/webp",
            "image/gif",
            "application/pdf",
            "text/csv",
            "text/plain",
            "application/json",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "audio/mpeg",
            "audio/wav",
            "audio/webm",
            "audio/ogg",
            "video/mp4",
            "video/webm",
            "video/quicktime",
        }
        mime = getattr(upload, "content_type", "application/octet-stream")
        if mime not in allowed_mimes:
            return Response({"detail": f"File type '{mime}' is not permitted."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            wf = create_private_workspace_file(
                workspace=ws,
                upload=upload,
                mime_type=mime,
                uploaded_by=request.user,
            )
            folder = str(request.data.get("folder_path") or "").strip().strip("/")
            if folder:
                wf.folder_path = folder[:200]
                wf.save(update_fields=["folder_path"])
        except StorageQuotaExceededError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
        return Response(WorkspaceFileSerializer(wf).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        wf = self.get_object()
        if not has_workspace_role(request.user, wf.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to update files.")
        for field in ("original_name", "folder_path", "is_favorite", "is_trashed"):
            if field in request.data:
                val = request.data[field]
                if field == "folder_path":
                    val = str(val).strip().strip("/")[:200]
                setattr(wf, field, val)
        wf.save()
        return Response(WorkspaceFileSerializer(wf).data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if not has_workspace_role(request.user, instance.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to delete files.")
        # Active-response deletion guard: prevent deleting files linked to active FormResponses unless admin + force=1
        if instance.response_id is not None:
            force = str(request.query_params.get("force") or "").lower() in ("1", "true", "yes")
            if not (force and has_workspace_role(request.user, instance.workspace_id, "admin")):
                return Response(
                    {
                        "detail": "File is attached to an active form response. Move to trash or use admin force delete.",
                        "response_id": str(instance.response_id),
                    },
                    status=status.HTTP_409_CONFLICT,
                )
        size = int(instance.size_bytes or 0)
        ws_id = instance.workspace_id
        try:
            if instance.file:
                instance.file.delete(save=False)
        except Exception:
            pass
        instance.delete()
        with transaction.atomic():
            ws = Workspace.objects.select_for_update().filter(pk=ws_id).first()
            if ws:
                ws.storage_used_bytes = max(0, int(ws.storage_used_bytes) - size)
                ws.save(update_fields=["storage_used_bytes"])
        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=False, methods=["post"], url_path="cleanup-abandoned")
    def cleanup_abandoned(self, request):
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role or higher is required to clean up abandoned uploads.")
        hours = max(0, int(request.data.get("hours", 24)))
        res = cleanup_abandoned_uploads(max_age_hours=hours, workspace=ws)
        return Response(res)

    @action(detail=False, methods=["get"], url_path="storage-summary")
    def storage_summary(self, request):
        ws = get_active_workspace(request)
        if not ws:
            return Response({"used_bytes": 0, "quota_bytes": 0, "usage_pct": 0, "total_files": 0, "by_category": {}, "folders": []})
        all_files = WorkspaceFile.objects.filter(workspace=ws)
        active = all_files.filter(is_trashed=False)
        by_cat = {"images": 0, "pdfs": 0, "documents": 0, "media": 0, "other": 0}
        folders = set()
        for f in active:
            if f.folder_path:
                folders.add(f.folder_path)
            m = f.mime_type or ""
            if m.startswith("image/"):
                by_cat["images"] += int(f.size_bytes or 0)
            elif m == "application/pdf":
                by_cat["pdfs"] += int(f.size_bytes or 0)
            elif m.startswith("audio/") or m.startswith("video/"):
                by_cat["media"] += int(f.size_bytes or 0)
            elif "text" in m or "word" in m or "sheet" in m or "json" in m or "csv" in m:
                by_cat["documents"] += int(f.size_bytes or 0)
            else:
                by_cat["other"] += int(f.size_bytes or 0)
        from apps.billing.entitlements import get_workspace_entitlements
        ent = get_workspace_entitlements(ws)
        quota = max(1, int(ent.get("storage_limit_mb", 200)) * 1024 * 1024)
        used = int(ws.storage_used_bytes or 0)
        return Response(
            {
                "used_bytes": used,
                "quota_bytes": quota,
                "usage_pct": round((used / quota) * 100, 2),
                "total_files": active.count(),
                "trashed_files": all_files.filter(is_trashed=True).count(),
                "orphaned_files": active.filter(form__isnull=False, response__isnull=True).count(),
                "by_category": by_cat,
                "folders": sorted(folders),
            }
        )

    @action(detail=True, methods=["get"])
    def download(self, request, pk=None):
        wf = self.get_object()
        if not wf.file:
            return Response({"detail": "File content unavailable."}, status=status.HTTP_404_NOT_FOUND)
        resp = FileResponse(
            wf.file.open("rb"),
            as_attachment=True,
            filename=wf.original_name,
            content_type=wf.mime_type or "application/octet-stream",
        )
        resp["X-Content-Type-Options"] = "nosniff"
        return resp

    @action(detail=True, methods=["get"])
    def preview(self, request, pk=None):
        wf = self.get_object()
        if not wf.file:
            return Response({"detail": "File content unavailable."}, status=status.HTTP_404_NOT_FOUND)
        if wf.mime_type not in SAFE_PREVIEW_MIMES:
            return Response({"detail": f"Inline preview is disabled for '{wf.mime_type}'. Download the file instead."}, status=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)
        resp = FileResponse(
            wf.file.open("rb"),
            as_attachment=False,
            filename=wf.original_name,
            content_type=wf.mime_type,
        )
        resp["X-Content-Type-Options"] = "nosniff"
        return resp

    @action(detail=True, methods=["get"])
    def usage(self, request, pk=None):
        wf = self.get_object()
        return Response(
            {
                "id": str(wf.id),
                "original_name": wf.original_name,
                "sha256_checksum": wf.sha256_checksum,
                "size_bytes": wf.size_bytes,
                "folder_path": wf.folder_path,
                "uploaded_by": wf.uploaded_by.email if wf.uploaded_by else None,
                "form": {"id": str(wf.form_id), "title": wf.form.title} if wf.form_id else None,
                "response_id": str(wf.response_id) if wf.response_id else None,
                "field_key": wf.field_key,
                "share_active": bool(wf.share_token and (not wf.share_expires_at or wf.share_expires_at > timezone.now())),
                "share_expires_at": wf.share_expires_at.isoformat() if wf.share_expires_at else None,
                "share_download_count": wf.share_download_count,
                "share_max_downloads": wf.share_max_downloads,
            }
        )

    @action(detail=True, methods=["post", "delete"], url_path="share-link")
    def share_link(self, request, pk=None):
        wf = self.get_object()
        if not has_workspace_role(request.user, wf.workspace_id, "editor"):
            raise PermissionDenied("Editor role or higher is required to manage share links.")
        if request.method == "DELETE":
            wf.share_token = ""
            wf.share_expires_at = None
            wf.share_max_downloads = None
            wf.save(update_fields=["share_token", "share_expires_at", "share_max_downloads"])
            return Response({"detail": "Share link revoked."})
        hours = max(1, min(int(request.data.get("expires_in_hours", 24)), 720))
        max_dl = request.data.get("max_downloads")
        wf.share_token = secrets.token_urlsafe(24)
        wf.share_expires_at = timezone.now() + timedelta(hours=hours)
        wf.share_max_downloads = int(max_dl) if max_dl not in (None, "", 0) else None
        wf.share_download_count = 0
        wf.save(update_fields=["share_token", "share_expires_at", "share_max_downloads", "share_download_count"])
        log_audit("file.share_link_created", "workspace_file", wf.id, actor=request.user, workspace_id=wf.workspace_id, request=request)
        return Response(
            {
                "share_token": wf.share_token,
                "share_url": f"/api/v1/ecosystem/files/shared/{wf.share_token}/",
                "share_expires_at": wf.share_expires_at.isoformat(),
                "share_max_downloads": wf.share_max_downloads,
            },
            status=status.HTTP_201_CREATED,
        )


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def shared_file_download_view(request, share_token: str):
    """Download a file via an active, unexpired, non-exhausted share token."""
    wf = WorkspaceFile.objects.filter(share_token=share_token, is_trashed=False).first()
    if not wf or not wf.file:
        return Response({"detail": "Share link is invalid or has been revoked."}, status=status.HTTP_404_NOT_FOUND)
    if wf.share_expires_at and wf.share_expires_at <= timezone.now():
        return Response({"detail": "Share link has expired."}, status=status.HTTP_410_GONE)
    if wf.share_max_downloads is not None and wf.share_download_count >= wf.share_max_downloads:
        return Response({"detail": "Share link download limit has been reached."}, status=status.HTTP_410_GONE)
    WorkspaceFile.objects.filter(pk=wf.pk).update(share_download_count=F("share_download_count") + 1)
    resp = FileResponse(
        wf.file.open("rb"),
        as_attachment=True,
        filename=wf.original_name,
        content_type=wf.mime_type or "application/octet-stream",
    )
    resp["X-Content-Type-Options"] = "nosniff"
    return resp


# ---------------------------------------------------------------------------
# 6. Marketplace (Discovery, Creator Submission, Moderation, Reviews, Install)
# ---------------------------------------------------------------------------
class MarketplaceViewSet(viewsets.ModelViewSet):
    serializer_class = MarketplaceItemSerializer
    filterset_fields = ["item_type", "category"]
    search_fields = ["title", "description", "category", "author_name"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        qs = MarketplaceItem.objects.all()
        if self.action in ("list", "retrieve"):
            include_pending = self.request.query_params.get("include_pending") == "1"
            if include_pending and self.request.user.is_authenticated:
                ws = get_active_workspace(self.request)
                if self.request.user.is_superuser:
                    return qs
                if ws:
                    return qs.filter(Q(is_approved=True, moderation_status="approved") | Q(workspace=ws) | Q(created_by=self.request.user)).distinct()
            return qs.filter(is_approved=True, moderation_status="approved")
        return qs

    def create(self, request, *args, **kwargs):
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to submit marketplace listings.")
        payload = request.data.get("payload") or {}
        if _contains_unsafe_markup(payload) or _contains_unsafe_markup(request.data.get("description", "")):
            return Response({"detail": "Unsafe script or executable markup is not permitted in marketplace listings."}, status=status.HTTP_400_BAD_REQUEST)
        clean_payload = _strip_secrets(payload)
        title = str(request.data.get("title") or "").strip()
        if not title:
            return Response({"detail": "Title is required."}, status=status.HTTP_400_BAD_REQUEST)
        item = MarketplaceItem.objects.create(
            workspace=ws,
            created_by=request.user,
            title=title,
            slug=f"{slugify(title)[:40]}-{secrets.token_hex(3)}",
            item_type=request.data.get("item_type", "form_template"),
            category=request.data.get("category", "general"),
            description=str(request.data.get("description") or "").strip(),
            author_name=request.data.get("author_name") or request.user.full_name or ws.name,
            version=str(request.data.get("version") or "1.0.0"),
            pricing_tier=str(request.data.get("pricing_tier") or "free"),
            payload=clean_payload,
            is_approved=False,
            moderation_status="pending_review",
        )
        log_audit("marketplace.submitted", "marketplace_item", item.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response(MarketplaceItemSerializer(item).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"])
    def moderate(self, request, pk=None):
        item = self.get_object()
        ws = get_active_workspace(request)
        is_allowed = request.user.is_superuser or (ws and has_workspace_role(request.user, ws.id, "admin"))
        if not is_allowed:
            raise PermissionDenied("Admin or superadmin role is required to moderate marketplace items.")
        decision = str(request.data.get("decision") or "").strip().lower()
        if decision == "approve":
            item.moderation_status = "approved"
            item.is_approved = True
        elif decision == "reject":
            item.moderation_status = "rejected"
            item.is_approved = False
        elif decision == "suspend":
            item.moderation_status = "suspended"
            item.is_approved = False
        else:
            return Response({"detail": "decision must be 'approve', 'reject', or 'suspend'."}, status=status.HTTP_400_BAD_REQUEST)
        item.save(update_fields=["moderation_status", "is_approved"])
        log_audit(f"marketplace.{decision}", "marketplace_item", item.id, actor=request.user, workspace_id=ws.id if ws else None, request=request)
        return Response(MarketplaceItemSerializer(item).data)

    @action(detail=True, methods=["post"])
    def report(self, request, pk=None):
        item = self.get_object()
        reason = str(request.data.get("reason") or "Inappropriate or unsafe content").strip()[:300]
        MarketplaceItem.objects.filter(pk=item.pk).update(reports_count=F("reports_count") + 1)
        item.refresh_from_db()
        ws = get_active_workspace(request)
        log_audit("marketplace.reported", "marketplace_item", item.id, actor=request.user, workspace_id=ws.id if ws else None, metadata={"reason": reason}, request=request)
        return Response({"detail": "Report submitted for moderation review.", "reports_count": item.reports_count})

    @action(detail=True, methods=["get", "post"])
    def reviews(self, request, pk=None):
        item = self.get_object()
        if request.method == "GET":
            return Response(MarketplaceReviewSerializer(item.reviews.select_related("user")[:50], many=True).data)
        rating = int(request.data.get("rating", 5))
        if rating < 1 or rating > 5:
            return Response({"detail": "Rating must be between 1 and 5."}, status=status.HTTP_400_BAD_REQUEST)
        comment = str(request.data.get("comment") or "").strip()[:1000]
        if _contains_unsafe_markup(comment):
            return Response({"detail": "Unsafe markup is not allowed in reviews."}, status=status.HTTP_400_BAD_REQUEST)
        review, _ = MarketplaceReview.objects.update_or_create(
            item=item,
            user=request.user,
            defaults={"rating": rating, "comment": comment, "verified_install": item.install_count > 0},
        )
        avg = item.reviews.aggregate(avg=Avg("rating"))["avg"] or 0.0
        item.rating_avg = round(float(avg), 2)
        item.save(update_fields=["rating_avg"])
        return Response({"review": MarketplaceReviewSerializer(review).data, "rating_avg": item.rating_avg}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def install(self, request, pk=None):
        item = self.get_object()
        if not item.is_approved or item.moderation_status != "approved":
            return Response({"detail": "Only approved marketplace items can be installed."}, status=status.HTTP_403_FORBIDDEN)
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "editor"):
            raise PermissionDenied("Editor role or higher is required to install marketplace items.")

        payload = _strip_secrets(item.payload or {})
        if _contains_unsafe_markup(payload):
            return Response({"detail": "Blocked installation: item payload failed security validation."}, status=status.HTTP_400_BAD_REQUEST)

        created_id = None
        if item.item_type == "form_template":
            form = Form.objects.create(
                workspace=ws,
                created_by=request.user,
                title=item.title,
                description=item.description,
                slug=f"{slugify(item.title)[:35]}-{secrets.token_hex(3)}",
                experience_mode=payload.get("experience_mode", "classic"),
                schema={"fields": payload.get("fields", [])},
                logic_rules=payload.get("logic_rules", []),
                status="draft",
            )
            created_id = str(form.id)
        elif item.item_type == "workflow_template":
            wf = Workflow.objects.create(
                workspace=ws,
                created_by=request.user,
                name=item.title,
                trigger_type=payload.get("trigger_type", "form_submitted"),
                trigger_config=payload.get("trigger_config", {}),
                nodes=payload.get("nodes", []),
                edges=payload.get("edges", []),
                status="draft",
            )
            created_id = str(wf.id)
        elif item.item_type == "document_template":
            doc = DocumentTemplate.objects.create(
                workspace=ws,
                created_by=request.user,
                name=item.title,
                doc_type=payload.get("doc_type", "pdf_report"),
                body_template=payload.get("body_template", "Document for {{full_name}}"),
            )
            created_id = str(doc.id)
        elif item.item_type == "application_template":
            app = InternalApplication.objects.create(
                workspace=ws,
                created_by=request.user,
                name=item.title,
                slug=f"{slugify(item.title)[:35]}-{secrets.token_hex(2)}",
                app_type=payload.get("app_type", "crm"),
                description=item.description,
                pages=payload.get("pages", []),
                is_published=False,
            )
            created_id = str(app.id)

        MarketplaceItem.objects.filter(id=item.id).update(install_count=F("install_count") + 1)
        log_audit("marketplace.installed", "marketplace_item", item.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response(
            {
                "detail": f"Installed '{item.title}' into workspace.",
                "item_type": item.item_type,
                "created_id": created_id,
                "form_id": created_id if item.item_type == "form_template" else None,
            },
            status=status.HTTP_201_CREATED,
        )


# ---------------------------------------------------------------------------
# Preserved Developer & Governance Views (Out of Phase 2 Scope — Untouched)
# ---------------------------------------------------------------------------
class WorkspaceAPIKeyViewSet(viewsets.ModelViewSet):
    serializer_class = WorkspaceAPIKeySerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return WorkspaceAPIKey.objects.filter(workspace=ws) if ws else WorkspaceAPIKey.objects.none()

    def create(self, request, *args, **kwargs):
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role or higher is required to create API keys.")
        name = str(request.data.get("name", "API Key")).strip()
        scopes = request.data.get("scopes", ["forms:read", "responses:read"])
        raw_key = f"anv_live_{secrets.token_urlsafe(28)}"
        key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
        obj = WorkspaceAPIKey.objects.create(
            workspace=ws,
            name=name,
            key_prefix=raw_key[:14],
            key_hash=key_hash,
            scopes=scopes,
            created_by=request.user,
        )
        log_audit("developer.api_key_created", "api_key", obj.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response(
            {
                "key": WorkspaceAPIKeySerializer(obj).data,
                "secret_once": raw_key,
                "note": "Copy this key now. It is stored as a SHA-256 hash and cannot be shown again.",
            },
            status=status.HTTP_201_CREATED,
        )


class WebhookEndpointViewSet(viewsets.ModelViewSet):
    serializer_class = WebhookEndpointSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return WebhookEndpoint.objects.filter(workspace=ws) if ws else WebhookEndpoint.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role or higher is required to configure webhooks.")
        url = serializer.validated_data["url"]
        ok, msg = validate_outbound_url(url)
        if not ok:
            raise serializers.ValidationError({"url": msg})
        signing_secret = secrets.token_hex(24)
        serializer.save(workspace=ws, signing_secret_encrypted=encrypt_secret(signing_secret))

    @action(detail=True, methods=["get"])
    def deliveries(self, request, pk=None):
        ep = self.get_object()
        logs = list(ep.deliveries.values("id", "event", "status_code", "success", "response_snippet", "created_at")[:30])
        return Response(logs)


class CustomDomainViewSet(viewsets.ModelViewSet):
    serializer_class = CustomDomainSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return CustomDomain.objects.filter(workspace=ws) if ws else CustomDomain.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        if not ws or not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role or higher is required to add custom domains.")
        serializer.save(workspace=ws, status="pending_verification", tls_verified=False)

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        dom = self.get_object()
        return Response(
            {
                "domain": dom.domain,
                "status": dom.status,
                "tls_verified": dom.tls_verified,
                "instruction": f"Add TXT record '_anvaya-verify.{dom.domain}' with value '{dom.verification_txt_token}'. Domain remains pending until DNS + TLS verification succeeds on the hosting provider.",
            }
        )


@api_view(["GET", "PATCH"])
def privacy_center_view(request):
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    cfg, _ = PrivacyPolicyConfig.objects.get_or_create(workspace=ws)
    if request.method == "PATCH":
        if not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin role or higher is required to update privacy controls.")
        for field in ("response_retention_days", "file_retention_days", "anonymize_ip_addresses", "require_explicit_consent", "allow_ai_processing"):
            if field in request.data:
                setattr(cfg, field, request.data[field])
        cfg.save()
        log_audit("privacy.config_updated", "workspace", ws.id, actor=request.user, workspace_id=ws.id, request=request)
    return Response(
        {
            "workspace_id": str(ws.id),
            "response_retention_days": cfg.response_retention_days,
            "file_retention_days": cfg.file_retention_days,
            "anonymize_ip_addresses": cfg.anonymize_ip_addresses,
            "require_explicit_consent": cfg.require_explicit_consent,
            "allow_ai_processing": cfg.allow_ai_processing,
        }
    )
