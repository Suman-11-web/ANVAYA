"""Backend multi-tenant isolation and granular RBAC permission helpers."""
from rest_framework import permissions
from apps.accounts.models import Workspace, WorkspaceMembership

ROLE_WEIGHT = {
    "viewer": 10,
    "member": 15,
    "reviewer": 20,
    "analyst": 30,
    "editor": 40,
    "creator": 50,
    "form_designer": 50,
    "developer": 60,
    "manager": 70,
    "admin": 80,
    "owner": 100,
}


def get_active_workspace(request) -> Workspace | None:
    """
    Resolve the active workspace for the authenticated user using X-Workspace-ID header
    or query param, strictly verifying membership to prevent cross-tenant access.
    When authenticated via Workspace API Key, the request is strictly pinned to that key's workspace.
    """
    api_ws = getattr(request, "api_key_workspace", None)
    if api_ws is not None:
        return api_ws

    user = getattr(request, "user", None)
    if not user or not user.is_authenticated:
        return None

    ws_id = request.headers.get("X-Workspace-ID") or request.query_params.get("workspace_id")
    if ws_id:
        if user.is_superuser:
            return Workspace.objects.filter(id=ws_id).first()
        membership = WorkspaceMembership.objects.select_related("workspace").filter(
            user=user, workspace_id=ws_id
        ).first()
        return membership.workspace if membership else None

    membership = (
        WorkspaceMembership.objects.select_related("workspace")
        .filter(user=user)
        .order_by("joined_at")
        .first()
    )
    return membership.workspace if membership else None


def get_user_workspace_ids(user):
    if not user or not user.is_authenticated:
        return []
    if user.is_superuser:
        return list(Workspace.objects.values_list("id", flat=True))
    return list(WorkspaceMembership.objects.filter(user=user).values_list("workspace_id", flat=True))


def has_workspace_role(user, workspace_id, min_role: str = "viewer") -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_superuser:
        return True
    m = WorkspaceMembership.objects.select_related("custom_role").filter(
        user=user, workspace_id=workspace_id
    ).first()
    if not m:
        return False
    if m.role == "custom" and m.custom_role:
        perms = set(m.custom_role.permissions or [])
        if "*" in perms or "admin" in perms:
            return True
        if min_role in ("viewer", "member") and any(p.endswith(":read") for p in perms):
            return True
        if min_role in ("editor", "creator", "form_designer") and any(p.endswith(":write") for p in perms):
            return True
        if min_role == "reviewer" and ("reviews:approve" in perms or "agents:approve" in perms):
            return True
        if min_role == "analyst" and ("insights:read" in perms or "data:read" in perms):
            return True
        return min_role in perms
    return ROLE_WEIGHT.get(m.role, 0) >= ROLE_WEIGHT.get(min_role, 0)


def has_api_scope(request, required_scope: str) -> bool:
    """Verify API key scope when request was authenticated via WorkspaceTokenAuthentication."""
    scopes = getattr(request, "api_key_scopes", None)
    if scopes is None:
        return True  # Not an API key request
    scope_set = set(scopes)
    if "*" in scope_set or required_scope in scope_set:
        return True
    domain = required_scope.split(":")[0]
    if f"{domain}:*" in scope_set:
        return True
    return False


class IsSuperAdmin(permissions.BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)


class IsWorkspaceMember(permissions.BasePermission):
    def has_object_permission(self, request, view, obj):
        if request.user.is_superuser:
            return True
        ws_id = getattr(obj, "workspace_id", None)
        if ws_id is None and isinstance(obj, Workspace):
            ws_id = obj.id
        if ws_id is None:
            return False
        api_ws = getattr(request, "api_key_workspace", None)
        if api_ws is not None:
            return str(api_ws.id) == str(ws_id)
        return WorkspaceMembership.objects.filter(user=request.user, workspace_id=ws_id).exists()
