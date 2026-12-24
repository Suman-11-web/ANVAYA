"""Developer Console views: Scoped API Keys, Rotation, Webhooks, Analytics, Restricted Playground & SDK Examples."""
import hashlib
import secrets
import time
from datetime import timedelta

from django.db.models import Avg, Count
from django.test import Client as DjangoTestClient
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action, api_view
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.accounts.permissions import get_active_workspace, has_workspace_role
from apps.core.crypto import encrypt_secret
from apps.core.models import log_audit
from apps.core.ssrf import validate_outbound_url
from apps.ecosystem.models import APIRequestLog, WebhookDeliveryLog, WebhookEndpoint, WorkspaceAPIKey
from apps.ecosystem.webhooks import deliver_webhook

ALLOWED_PLAYGROUND_PREFIXES = (
    "/api/v1/forms/",
    "/api/v1/data/",
    "/api/v1/flows/",
    "/api/v1/ecosystem/",
    "/api/v1/billing/plans/",
    "/api/v1/billing/subscription/",
    "/api/v1/health/",
    "/api/v1/capabilities/",
)


class WorkspaceAPIKeyDetailSerializer(serializers.ModelSerializer):
    is_expired = serializers.SerializerMethodField()

    class Meta:
        model = WorkspaceAPIKey
        fields = [
            "id",
            "name",
            "environment",
            "key_prefix",
            "scopes",
            "allowed_resources",
            "rate_limit_per_min",
            "request_count",
            "is_active",
            "is_expired",
            "expires_at",
            "revoked_at",
            "last_used_at",
            "created_at",
        ]
        read_only_fields = ["id", "key_prefix", "request_count", "revoked_at", "last_used_at", "created_at"]

    def get_is_expired(self, obj):
        return bool(obj.expires_at and obj.expires_at <= timezone.now())


class WebhookEndpointDetailSerializer(serializers.ModelSerializer):
    delivery_count = serializers.IntegerField(source="deliveries.count", read_only=True)

    class Meta:
        model = WebhookEndpoint
        fields = [
            "id",
            "name",
            "description",
            "url",
            "events",
            "signing_secret_prefix",
            "is_active",
            "failure_count",
            "last_triggered_at",
            "delivery_count",
            "created_at",
        ]
        read_only_fields = ["id", "signing_secret_prefix", "failure_count", "last_triggered_at", "created_at"]


class WorkspaceAPIKeyViewSet(viewsets.ModelViewSet):
    serializer_class = WorkspaceAPIKeyDetailSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return WorkspaceAPIKey.objects.filter(workspace=ws) if ws else WorkspaceAPIKey.objects.none()

    def create(self, request, *args, **kwargs):
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required to create API keys.")
        name = str(request.data.get("name", "API Key")).strip() or "API Key"
        env = str(request.data.get("environment", "live")).strip().lower()
        if env not in ("live", "test"):
            env = "live"
        scopes = request.data.get("scopes") or ["forms:read", "responses:read"]
        allowed_resources = request.data.get("allowed_resources") or {}
        rate_limit = max(10, min(int(request.data.get("rate_limit_per_min", 120)), 1000))
        expires_in_days = request.data.get("expires_in_days")
        expires_at = None
        if expires_in_days not in (None, "", 0):
            expires_at = timezone.now() + timedelta(days=max(1, min(int(expires_in_days), 365)))

        raw_key = f"anv_{env}_{secrets.token_urlsafe(28)}"
        key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
        obj = WorkspaceAPIKey.objects.create(
            workspace=ws,
            name=name,
            environment=env,
            key_prefix=raw_key[:14],
            key_hash=key_hash,
            scopes=scopes,
            allowed_resources=allowed_resources,
            rate_limit_per_min=rate_limit,
            expires_at=expires_at,
            created_by=request.user,
        )
        log_audit("developer.api_key_created", "api_key", obj.id, actor=request.user, workspace_id=ws.id, metadata={"env": env, "scopes": scopes}, request=request)
        return Response(
            {
                "key": WorkspaceAPIKeyDetailSerializer(obj).data,
                "secret_once": raw_key,
                "note": "Copy this key now. It is stored as a SHA-256 hash and cannot be shown again.",
            },
            status=status.HTTP_201_CREATED,
        )

    @action(detail=True, methods=["post"])
    def rotate(self, request, pk=None):
        key_obj = self.get_object()
        if not has_workspace_role(request.user, key_obj.workspace_id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required to rotate API keys.")
        raw_key = f"anv_{key_obj.environment}_{secrets.token_urlsafe(28)}"
        key_obj.key_prefix = raw_key[:14]
        key_obj.key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
        key_obj.is_active = True
        key_obj.revoked_at = None
        key_obj.save(update_fields=["key_prefix", "key_hash", "is_active", "revoked_at"])
        log_audit("developer.api_key_rotated", "api_key", key_obj.id, actor=request.user, workspace_id=key_obj.workspace_id, request=request)
        return Response(
            {
                "key": WorkspaceAPIKeyDetailSerializer(key_obj).data,
                "secret_once": raw_key,
                "note": "Previous key hash invalidated immediately. Copy the new secret now.",
            }
        )

    @action(detail=True, methods=["post"])
    def revoke(self, request, pk=None):
        key_obj = self.get_object()
        if not has_workspace_role(request.user, key_obj.workspace_id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required to revoke API keys.")
        key_obj.is_active = False
        key_obj.revoked_at = timezone.now()
        key_obj.save(update_fields=["is_active", "revoked_at"])
        log_audit("developer.api_key_revoked", "api_key", key_obj.id, actor=request.user, workspace_id=key_obj.workspace_id, request=request)
        return Response(WorkspaceAPIKeyDetailSerializer(key_obj).data)

    @action(detail=True, methods=["get"])
    def logs(self, request, pk=None):
        key_obj = self.get_object()
        rows = list(
            APIRequestLog.objects.filter(api_key=key_obj).values(
                "id", "method", "path", "status_code", "latency_ms", "ip_address", "created_at"
            )[:50]
        )
        return Response(rows)


class WebhookEndpointViewSet(viewsets.ModelViewSet):
    serializer_class = WebhookEndpointDetailSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return WebhookEndpoint.objects.filter(workspace=ws) if ws else WebhookEndpoint.objects.none()

    def create(self, request, *args, **kwargs):
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required to configure webhooks.")
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        url = serializer.validated_data["url"]
        ok, msg = validate_outbound_url(url)
        if not ok:
            return Response({"url": [msg]}, status=status.HTTP_400_BAD_REQUEST)
        signing_secret = f"whsec_{secrets.token_hex(24)}"
        ep = serializer.save(
            workspace=ws,
            signing_secret_encrypted=encrypt_secret(signing_secret),
            signing_secret_prefix=signing_secret[:12],
        )
        log_audit("developer.webhook_created", "webhook", ep.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response(
            {
                "webhook": WebhookEndpointDetailSerializer(ep).data,
                "signing_secret_once": signing_secret,
                "note": "Verify X-Anvaya-Signature using HMAC-SHA256 over '<timestamp>.<raw_body>'.",
            },
            status=status.HTTP_201_CREATED,
        )

    def perform_update(self, serializer):
        ep = self.get_object()
        if not has_workspace_role(self.request.user, ep.workspace_id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required to update webhooks.")
        if "url" in serializer.validated_data:
            ok, msg = validate_outbound_url(serializer.validated_data["url"])
            if not ok:
                raise serializers.ValidationError({"url": msg})
        serializer.save()

    @action(detail=True, methods=["post"], url_path="rotate-secret")
    def rotate_secret(self, request, pk=None):
        ep = self.get_object()
        if not has_workspace_role(request.user, ep.workspace_id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required.")
        signing_secret = f"whsec_{secrets.token_hex(24)}"
        ep.signing_secret_encrypted = encrypt_secret(signing_secret)
        ep.signing_secret_prefix = signing_secret[:12]
        ep.save(update_fields=["signing_secret_encrypted", "signing_secret_prefix"])
        log_audit("developer.webhook_secret_rotated", "webhook", ep.id, actor=request.user, workspace_id=ep.workspace_id, request=request)
        return Response({"signing_secret_once": signing_secret, "signing_secret_prefix": ep.signing_secret_prefix})

    @action(detail=True, methods=["post"])
    def test(self, request, pk=None):
        ep = self.get_object()
        if not has_workspace_role(request.user, ep.workspace_id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required.")
        log = deliver_webhook(
            ep,
            event_name="webhook.test",
            payload={"message": "Anvaya test webhook event", "endpoint_name": ep.name},
        )
        return Response(
            {
                "delivery_id": log.delivery_id,
                "success": log.success,
                "status_code": log.status_code,
                "duration_ms": log.duration_ms,
                "response_snippet": log.response_snippet,
            }
        )

    @action(detail=True, methods=["get"])
    def deliveries(self, request, pk=None):
        ep = self.get_object()
        logs = list(
            ep.deliveries.values(
                "id",
                "delivery_id",
                "event",
                "status_code",
                "success",
                "attempt_number",
                "duration_ms",
                "response_snippet",
                "created_at",
            )[:40]
        )
        return Response(logs)

    @action(detail=True, methods=["post"], url_path=r"retry/(?P<delivery_id>[^/.]+)")
    def retry_delivery(self, request, pk=None, delivery_id=None):
        ep = self.get_object()
        if not has_workspace_role(request.user, ep.workspace_id, "developer"):
            raise PermissionDenied("Developer, Admin, or Owner role is required.")
        prev = ep.deliveries.filter(id=delivery_id).first()
        if not prev:
            return Response({"detail": "Delivery log not found."}, status=status.HTTP_404_NOT_FOUND)
        new_log = deliver_webhook(
            ep,
            event_name=prev.event,
            payload=prev.payload or {},
            attempt_number=(prev.attempt_number or 1) + 1,
            delivery_id=prev.delivery_id or None,
        )
        return Response(
            {
                "id": str(new_log.id),
                "delivery_id": new_log.delivery_id,
                "attempt_number": new_log.attempt_number,
                "success": new_log.success,
                "status_code": new_log.status_code,
                "response_snippet": new_log.response_snippet,
            }
        )


@api_view(["GET"])
def developer_analytics_view(request):
    """Real API request analytics & webhook health metrics for the active workspace."""
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)
    since = timezone.now() - timedelta(days=30)
    logs_qs = APIRequestLog.objects.filter(workspace=ws, created_at__gte=since)
    total_requests = logs_qs.count()
    error_requests = logs_qs.filter(status_code__gte=400).count()
    avg_latency = logs_qs.aggregate(avg=Avg("latency_ms"))["avg"] or 0
    top_paths = list(logs_qs.values("path", "method").annotate(count=Count("id")).order_by("-count")[:8])
    recent_logs = list(
        logs_qs.select_related("api_key").values(
            "id", "method", "path", "status_code", "latency_ms", "ip_address", "api_key__name", "created_at"
        )[:25]
    )

    deliveries_qs = WebhookDeliveryLog.objects.filter(endpoint__workspace=ws, created_at__gte=since)
    total_deliveries = deliveries_qs.count()
    successful_deliveries = deliveries_qs.filter(success=True).count()

    return Response(
        {
            "period_days": 30,
            "api_requests": {
                "total": total_requests,
                "errors": error_requests,
                "error_rate_pct": round((error_requests / total_requests) * 100, 2) if total_requests else 0.0,
                "avg_latency_ms": round(float(avg_latency), 1),
                "top_endpoints": top_paths,
                "recent_logs": recent_logs,
            },
            "webhooks": {
                "active_endpoints": WebhookEndpoint.objects.filter(workspace=ws, is_active=True).count(),
                "total_deliveries": total_deliveries,
                "successful_deliveries": successful_deliveries,
                "success_rate_pct": round((successful_deliveries / total_deliveries) * 100, 2) if total_deliveries else 0.0,
            },
        }
    )


@api_view(["POST"])
def developer_playground_view(request):
    """
    Restricted Interactive API Playground.
    Strictly allows ONLY approved internal Anvaya /api/v1/... endpoints (zero SSRF).
    Executes real authorized requests against the backend using the user's current auth.
    """
    ws = get_active_workspace(request)
    if not ws:
        return Response({"detail": "No active workspace."}, status=status.HTTP_404_NOT_FOUND)

    method = str(request.data.get("method", "GET")).strip().upper()
    path = str(request.data.get("path", "")).strip()
    body = request.data.get("body")

    if method not in ("GET", "POST", "PATCH", "PUT", "DELETE"):
        return Response({"detail": "Unsupported HTTP method."}, status=status.HTTP_400_BAD_REQUEST)
    if "://" in path or not path.startswith("/") or not any(path.startswith(p) for p in ALLOWED_PLAYGROUND_PREFIXES):
        return Response(
            {
                "detail": "Playground is restricted to approved Anvaya /api/v1/... endpoints. External URLs are blocked.",
                "allowed_prefixes": list(ALLOWED_PLAYGROUND_PREFIXES),
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    client = DjangoTestClient()
    extra_headers = {"HTTP_X_WORKSPACE_ID": str(ws.id)}
    auth_header = request.headers.get("Authorization")
    if auth_header:
        extra_headers["HTTP_AUTHORIZATION"] = auth_header
    api_key_header = request.data.get("api_key")
    if api_key_header:
        extra_headers.pop("HTTP_AUTHORIZATION", None)
        extra_headers["HTTP_X_ANVAYA_KEY"] = str(api_key_header).strip()

    started = time.monotonic()
    fn = getattr(client, method.lower())
    if method in ("POST", "PATCH", "PUT"):
        resp = fn(path, data=body or {}, content_type="application/json", **extra_headers)
    else:
        resp = fn(path, **extra_headers)
    latency_ms = int((time.monotonic() - started) * 1000)

    try:
        parsed_body = resp.json()
    except Exception:
        parsed_body = resp.content.decode("utf-8", errors="replace")[:4000]

    return Response(
        {
            "method": method,
            "path": path,
            "status_code": resp.status_code,
            "latency_ms": latency_ms,
            "response": parsed_body,
        }
    )


@api_view(["GET"])
def developer_sdk_examples_view(request):
    """Return workspace-scoped SDK code examples for Python, JavaScript, TypeScript, PHP, and cURL."""
    ws = get_active_workspace(request)
    ws_id = str(ws.id) if ws else "<WORKSPACE_ID>"
    base_url = request.build_absolute_uri("/").rstrip("/")
    return Response(
        {
            "openapi_schema_url": f"{base_url}/api/schema/",
            "swagger_docs_url": f"{base_url}/api/docs/",
            "workspace_id": ws_id,
            "examples": {
                "curl": f'curl -X GET "{base_url}/api/v1/forms/" \\\n  -H "X-Anvaya-Key: anv_live_YOUR_API_KEY" \\\n  -H "X-Workspace-ID: {ws_id}"',
                "python": f'import requests\n\nresp = requests.get(\n    "{base_url}/api/v1/forms/",\n    headers={{"X-Anvaya-Key": "anv_live_YOUR_API_KEY", "X-Workspace-ID": "{ws_id}"}},\n    timeout=10,\n)\nprint(resp.json())',
                "javascript": f'const res = await fetch("{base_url}/api/v1/forms/", {{\n  headers: {{\n    "X-Anvaya-Key": "anv_live_YOUR_API_KEY",\n    "X-Workspace-ID": "{ws_id}",\n  }},\n}});\nconst data = await res.json();\nconsole.log(data);',
                "typescript": f'interface AnvayaForm {{ id: string; title: string; status: string; }}\n\nconst res = await fetch("{base_url}/api/v1/forms/", {{\n  headers: {{\n    "X-Anvaya-Key": "anv_live_YOUR_API_KEY",\n    "X-Workspace-ID": "{ws_id}",\n  }},\n}});\nconst forms: {{ results: AnvayaForm[] }} = await res.json();',
                "php": f'<?php\n$ch = curl_init("{base_url}/api/v1/forms/");\ncurl_setopt($ch, CURLOPT_HTTPHEADER, [\n  "X-Anvaya-Key: anv_live_YOUR_API_KEY",\n  "X-Workspace-ID: {ws_id}"\n]);\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n$response = curl_exec($ch);\necho $response;',
            },
        }
    )
