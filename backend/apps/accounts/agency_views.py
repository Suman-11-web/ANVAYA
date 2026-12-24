"""Anvaya Agency Console: Isolated Client Tenants, White-Label Branding, Blueprint Provisioning, Usage & Client Portal."""
import secrets
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response

from apps.accounts.models import Organization, Workspace, WorkspaceInvitation, WorkspaceMembership
from apps.accounts.permissions import get_active_workspace, get_user_workspace_ids, has_workspace_role
from apps.accounts.serializers import WorkspaceSerializer
from apps.billing.entitlements import check_feature_entitlement, get_workspace_entitlements, get_workspace_usage
from apps.core.models import log_audit


def _agency_client_workspaces_for(user):
    ws_ids = get_user_workspace_ids(user)
    return Workspace.objects.filter(id__in=ws_ids, workspace_type="agency_client").select_related("organization")


@api_view(["GET"])
def agency_dashboard_view(request):
    """Real database-backed agency KPIs across all isolated client workspaces (zero fabricated revenue)."""
    from apps.forms_studio.models import Form, FormResponse

    clients = list(_agency_client_workspaces_for(request.user))
    client_ids = [c.id for c in clients]
    active_count = sum(1 for c in clients if c.client_status == "active" and not c.is_archived)
    paused_count = sum(1 for c in clients if c.client_status in ("paused", "suspended"))
    archived_count = sum(1 for c in clients if c.is_archived or c.client_status == "archived")
    total_forms = Form.objects.filter(workspace_id__in=client_ids, is_trashed=False).count()
    total_responses = FormResponse.objects.filter(form__workspace_id__in=client_ids).count()
    total_storage_bytes = sum(int(c.storage_used_bytes or 0) for c in clients)
    total_members = WorkspaceMembership.objects.filter(workspace_id__in=client_ids).count()

    active_ws = get_active_workspace(request)
    can_remove_branding = check_feature_entitlement(active_ws, "remove_branding") if active_ws else False

    return Response(
        {
            "kpis": {
                "total_clients": len(clients),
                "active_clients": active_count,
                "paused_or_suspended_clients": paused_count,
                "archived_clients": archived_count,
                "total_forms": total_forms,
                "total_responses": total_responses,
                "total_storage_mb": round(total_storage_bytes / (1024 * 1024), 2),
                "total_team_members": total_members,
            },
            "entitlements": {
                "can_remove_anvaya_branding": can_remove_branding,
                "note": (
                    "White-label branding removal is enabled on your plan."
                    if can_remove_branding
                    else "Upgrade to Business or Enterprise to remove 'Powered by Anvaya' branding."
                ),
            },
            "clients": WorkspaceSerializer(clients, many=True, context={"request": request}).data,
        }
    )


@api_view(["GET", "POST"])
def agency_clients_view(request):
    if request.method == "GET":
        qs = _agency_client_workspaces_for(request.user)
        status_filter = (request.query_params.get("status") or "").strip()
        if status_filter:
            qs = qs.filter(client_status=status_filter)
        return Response(WorkspaceSerializer(qs, many=True, context={"request": request}).data)

    client_name = str(request.data.get("client_name") or request.data.get("name") or "").strip()
    if not client_name:
        return Response({"detail": "client_name is required."}, status=status.HTTP_400_BAD_REQUEST)

    active_ws = get_active_workspace(request)
    org = active_ws.organization if active_ws else Organization.objects.filter(owner=request.user).first()
    if not org:
        org = Organization.objects.create(
            name=f"{request.user.full_name or request.user.email} Agency",
            slug=f"agency-{secrets.token_hex(3)}",
            owner=request.user,
            is_agency=True,
        )
    elif not org.is_agency:
        org.is_agency = True
        org.save(update_fields=["is_agency"])

    branding = dict(request.data.get("branding") or {})
    if branding.get("hide_anvaya_branding") and active_ws and not check_feature_entitlement(active_ws, "remove_branding"):
        branding["hide_anvaya_branding"] = False

    with transaction.atomic():
        ws = Workspace.objects.create(
            organization=org,
            name=f"{client_name} Workspace",
            slug=f"{slugify(client_name)[:35]}-client-{secrets.token_hex(3)}",
            workspace_type="agency_client",
            owner=request.user,
            client_name=client_name,
            client_contact_email=str(request.data.get("client_contact_email") or "").strip().lower(),
            client_notes=str(request.data.get("client_notes") or "").strip(),
            client_status="active",
            branding=branding,
            custom_limits=request.data.get("custom_limits") or {},
        )
        WorkspaceMembership.objects.create(workspace=ws, user=request.user, role="owner")
        from apps.billing.models import Plan, Subscription

        free_plan = Plan.objects.filter(code="free").first()
        if free_plan:
            Subscription.objects.get_or_create(workspace=ws, defaults={"plan": free_plan, "status": "active"})

        # Optional: Invite client contact as client workspace admin/viewer
        invite_email = str(request.data.get("invite_client_email") or "").strip().lower()
        created_invite = None
        if invite_email:
            created_invite = WorkspaceInvitation.objects.create(
                workspace=ws,
                email=invite_email,
                role=request.data.get("invite_role", "viewer"),
                invited_by=request.user,
                email_delivery_status="manual_link_only",
            )

        # Optional: Install a Blueprint directly into the new isolated client workspace
        installed_blueprint = None
        bp_id = request.data.get("blueprint_id")
        if bp_id:
            from apps.data_studio.models import DataTable, DataView
            from apps.ecosystem.models import Blueprint
            from apps.forms_studio.models import Form

            bp = Blueprint.objects.filter(id=bp_id).first()
            if bp and (bp.is_public or (active_ws and bp.workspace_id == active_ws.id)):
                bundle = bp.bundle or {}
                created_forms = 0
                created_tables = 0
                for fdef in bundle.get("forms", []):
                    Form.objects.create(
                        workspace=ws,
                        created_by=request.user,
                        title=fdef.get("title", bp.name),
                        description=fdef.get("description", ""),
                        slug=f"{slugify(fdef.get('title', bp.name))[:30]}-{secrets.token_hex(3)}",
                        experience_mode=fdef.get("experience_mode", "classic"),
                        schema={"fields": fdef.get("fields", [])},
                        status="draft",
                    )
                    created_forms += 1
                for tdef in bundle.get("tables", []):
                    t = DataTable.objects.create(
                        workspace=ws,
                        created_by=request.user,
                        name=tdef.get("name", f"{bp.name} Table"),
                        slug=f"{slugify(tdef.get('name', bp.name))[:30]}-{secrets.token_hex(2)}",
                        columns=tdef.get("columns", []),
                    )
                    DataView.objects.create(table=t, name="Grid View", view_type="spreadsheet", is_default=True)
                    created_tables += 1
                installed_blueprint = {"name": bp.name, "forms_created": created_forms, "tables_created": created_tables}

    log_audit("agency.client_provisioned", "workspace", ws.id, actor=request.user, workspace_id=ws.id, metadata={"client_name": client_name}, request=request)
    return Response(
        {
            "client": WorkspaceSerializer(ws, context={"request": request}).data,
            "invite_url": f"/invite/{created_invite.token}" if created_invite else None,
            "installed_blueprint": installed_blueprint,
        },
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH", "DELETE"])
def agency_client_detail_view(request, client_id):
    ws = _agency_client_workspaces_for(request.user).filter(id=client_id).first()
    if not ws:
        return Response({"detail": "Client workspace not found or access denied."}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "GET":
        return Response(
            {
                "client": WorkspaceSerializer(ws, context={"request": request}).data,
                "usage": get_workspace_usage(ws),
                "entitlements": get_workspace_entitlements(ws),
            }
        )

    if not has_workspace_role(request.user, ws.id, "admin"):
        return Response({"detail": "Admin or Owner role required to modify client settings."}, status=status.HTTP_403_FORBIDDEN)

    if request.method == "DELETE":
        ws.is_archived = True
        ws.client_status = "archived"
        ws.archived_at = timezone.now()
        ws.save(update_fields=["is_archived", "client_status", "archived_at"])
        log_audit("agency.client_archived", "workspace", ws.id, actor=request.user, workspace_id=ws.id, request=request)
        return Response({"detail": "Client workspace archived safely.", "client": WorkspaceSerializer(ws, context={"request": request}).data})

    for field in ("name", "client_name", "client_contact_email", "client_notes", "client_status", "custom_limits"):
        if field in request.data:
            setattr(ws, field, request.data[field])
    if "is_archived" in request.data:
        ws.is_archived = bool(request.data["is_archived"])
        ws.archived_at = timezone.now() if ws.is_archived else None
        if not ws.is_archived and ws.client_status == "archived":
            ws.client_status = "active"
    if "branding" in request.data and isinstance(request.data["branding"], dict):
        new_branding = dict(ws.branding or {})
        new_branding.update(request.data["branding"])
        wants_remove = bool(
            new_branding.get("hide_anvaya_branding") or new_branding.get("remove_anvaya_branding")
        )
        if wants_remove:
            active_ws = get_active_workspace(request)
            allowed = check_feature_entitlement(ws, "remove_branding") or (active_ws and check_feature_entitlement(active_ws, "remove_branding"))
            if not allowed:
                return Response(
                    {"detail": "Removing 'Powered by Anvaya' branding requires the Business or Enterprise plan."},
                    status=status.HTTP_403_FORBIDDEN,
                )
        ws.branding = new_branding

    ws.save()
    log_audit("agency.client_updated", "workspace", ws.id, actor=request.user, workspace_id=ws.id, request=request)
    return Response(WorkspaceSerializer(ws, context={"request": request}).data)


@api_view(["GET"])
def agency_client_portal_view(request, client_id):
    """Permission-controlled Client Portal strictly isolated to the specified client workspace."""
    ws = Workspace.objects.filter(id=client_id, workspace_type="agency_client").first()
    if not ws:
        return Response({"detail": "Client portal not found."}, status=status.HTTP_404_NOT_FOUND)
    if not has_workspace_role(request.user, ws.id, "viewer"):
        return Response({"detail": "You do not have access to this client portal."}, status=status.HTTP_403_FORBIDDEN)

    from apps.ecosystem.models import InternalApplication
    from apps.forms_studio.models import Form

    forms = list(
        Form.objects.filter(workspace=ws, is_trashed=False).values("id", "title", "slug", "status", "updated_at")[:50]
    )
    apps = list(
        InternalApplication.objects.filter(workspace=ws).values("id", "name", "slug", "app_type", "is_published")[:20]
    )
    return Response(
        {
            "client_workspace": {
                "id": str(ws.id),
                "name": ws.name,
                "client_name": ws.client_name,
                "status": ws.client_status,
                "branding": ws.branding or {},
            },
            "usage": get_workspace_usage(ws),
            "forms": forms,
            "applications": apps,
        }
    )
