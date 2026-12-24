"""SHA-256 Hashed Scoped API Key Authentication with Expiry, Scope, Rate Limit, and Request Logging."""
import hashlib
from django.core.cache import cache
from django.db.models import F
from django.utils import timezone
from rest_framework import authentication, exceptions


def _required_scope_for_request(request) -> str | None:
    path = request.path.lower()
    is_write = request.method.upper() not in ("GET", "HEAD", "OPTIONS")
    action = "write" if is_write else "read"
    if "/api/v1/forms/" in path:
        if "responses" in path or "submissions" in path:
            return f"responses:{action}"
        return f"forms:{action}"
    if "/api/v1/data/" in path:
        return f"data:{action}"
    if "/api/v1/flows/" in path:
        return f"flows:{action}"
    if "/api/v1/ecosystem/webhooks" in path:
        return f"webhooks:{action}"
    if "/api/v1/ecosystem/files" in path:
        return f"files:{action}"
    if "/api/v1/ecosystem/documents" in path:
        return f"documents:{action}"
    if "/api/v1/ecosystem/" in path:
        return f"ecosystem:{action}"
    return None


class WorkspaceTokenAuthentication(authentication.BaseAuthentication):
    def authenticate(self, request):
        raw_key = request.headers.get("X-Anvaya-Key")
        if not raw_key:
            auth_header = request.headers.get("Authorization", "")
            if auth_header.startswith("ApiKey "):
                raw_key = auth_header[7:].strip()
        if not raw_key:
            return None

        from apps.ecosystem.models import APIRequestLog, WorkspaceAPIKey

        hashed = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
        key_obj = (
            WorkspaceAPIKey.objects.select_related("created_by", "workspace")
            .filter(key_hash=hashed, is_active=True)
            .first()
        )
        if not key_obj or not key_obj.created_by:
            raise exceptions.AuthenticationFailed("Invalid or revoked Anvaya API key.")

        if key_obj.expires_at and key_obj.expires_at <= timezone.now():
            raise exceptions.AuthenticationFailed("This Anvaya API key has expired.")

        if not key_obj.created_by.is_active or key_obj.created_by.is_suspended:
            raise exceptions.AuthenticationFailed("API key owner account is inactive.")

        # Enforce strict workspace isolation (cannot override with X-Workspace-ID)
        requested_ws = request.headers.get("X-Workspace-ID")
        if requested_ws and str(requested_ws) != str(key_obj.workspace_id):
            raise exceptions.PermissionDenied("API key is scoped to a different workspace.")

        # Per-key per-minute rate limit using Django cache
        bucket = timezone.now().strftime("%Y%m%d%H%M")
        cache_key = f"anv_apikey_rl:{key_obj.id}:{bucket}"
        current = cache.get(cache_key, 0)
        limit = max(1, int(key_obj.rate_limit_per_min or 120))
        if current >= limit:
            raise exceptions.Throttled(detail=f"API key rate limit ({limit}/min) exceeded.")
        cache.set(cache_key, current + 1, timeout=70)

        # Scope enforcement
        scopes = set(key_obj.scopes or [])
        req_scope = _required_scope_for_request(request)
        if req_scope and "*" not in scopes:
            domain = req_scope.split(":")[0]
            if req_scope not in scopes and f"{domain}:*" not in scopes:
                # Also allow forms:read to cover responses:read if explicitly configured? No, keep strict!
                raise exceptions.PermissionDenied(
                    f"API key missing required scope '{req_scope}'."
                )

        # Update usage counters & record sanitized request log (never stores raw keys/secrets)
        WorkspaceAPIKey.objects.filter(id=key_obj.id).update(
            last_used_at=timezone.now(),
            request_count=F("request_count") + 1,
        )
        try:
            xff = request.META.get("HTTP_X_FORWARDED_FOR")
            ip = xff.split(",")[0].strip() if xff else request.META.get("REMOTE_ADDR")
            APIRequestLog.objects.create(
                workspace=key_obj.workspace,
                api_key=key_obj,
                method=request.method.upper()[:10],
                path=request.path[:255],
                status_code=200,
                latency_ms=0,
                ip_address=ip,
            )
        except Exception:
            pass

        request.api_key = key_obj
        request.api_key_workspace = key_obj.workspace
        request.api_key_scopes = list(scopes)
        return (key_obj.created_by, key_obj)
