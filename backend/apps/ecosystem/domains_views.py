"""Custom Domains: Normalization, Duplicate-Claim Guard, Real DNS TXT Verification, Routing & Honest TLS Guidance."""
import ipaddress
import re
import secrets
import shutil
import socket
import subprocess

from django.conf import settings
from django.utils import timezone
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response

from apps.accounts.permissions import get_active_workspace, has_workspace_role
from apps.core.models import log_audit
from apps.ecosystem.models import CustomDomain, InternalApplication
from apps.forms_studio.models import Form

HOSTNAME_RE = re.compile(
    r"^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$"
)
BLOCKED_DOMAINS = {"localhost", "localdomain", "127.0.0.1", "0.0.0.0", "anvaya.local"}


def normalize_domain(raw: str) -> str:
    d = str(raw or "").strip().lower()
    d = re.sub(r"^https?://", "", d)
    d = d.split("/")[0].split("?")[0].split(":")[0].strip(".")
    return d


def validate_domain_name(domain: str) -> tuple[bool, str]:
    if not domain:
        return False, "Domain name is required."
    if domain in BLOCKED_DOMAINS or domain.endswith(".local") or domain.endswith(".internal"):
        return False, "Local or internal hostnames cannot be registered as custom domains."
    try:
        ipaddress.ip_address(domain)
        return False, "IP addresses cannot be registered as custom domains."
    except ValueError:
        pass
    if not HOSTNAME_RE.match(domain):
        return False, "Enter a valid public domain or subdomain (e.g. forms.yourdomain.com)."
    return True, ""


def lookup_txt_records(hostname: str) -> tuple[list[str], str]:
    """Perform genuine DNS TXT lookup using system dig/nslookup without fabricating results."""
    records: list[str] = []
    if shutil.which("dig"):
        try:
            proc = subprocess.run(
                ["dig", "+short", "+time=3", "+tries=1", "TXT", hostname],
                capture_output=True,
                text=True,
                timeout=5,
            )
            if proc.returncode == 0:
                for line in proc.stdout.splitlines():
                    cleaned = line.strip().strip('"').replace('" "', "")
                    if cleaned:
                        records.append(cleaned)
                return records, ""
            return [], (proc.stderr or "DNS query failed").strip()[:200]
        except Exception as exc:
            return [], f"DNS lookup error: {str(exc)[:180]}"

    if shutil.which("nslookup"):
        try:
            proc = subprocess.run(
                ["nslookup", "-type=TXT", hostname],
                capture_output=True,
                text=True,
                timeout=5,
            )
            for m in re.findall(r'text\s*=\s*"([^"]+)"', proc.stdout, re.IGNORECASE):
                records.append(m.strip())
            return records, ""
        except Exception as exc:
            return [], f"DNS lookup error: {str(exc)[:180]}"

    return [], "Neither 'dig' nor 'nslookup' is available on this host for TXT resolution."


def lookup_host_addresses(hostname: str) -> list[str]:
    try:
        infos = socket.getaddrinfo(hostname, None)
        return sorted({info[4][0] for info in infos})
    except Exception:
        return []


class CustomDomainDetailSerializer(serializers.ModelSerializer):
    txt_record_host = serializers.SerializerMethodField()

    class Meta:
        model = CustomDomain
        fields = [
            "id",
            "domain",
            "target_type",
            "target_id",
            "txt_record_host",
            "verification_txt_token",
            "status",
            "tls_verified",
            "hosting_mode",
            "dns_records_found",
            "last_error",
            "last_checked_at",
            "verified_at",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "verification_txt_token",
            "status",
            "tls_verified",
            "hosting_mode",
            "dns_records_found",
            "last_error",
            "last_checked_at",
            "verified_at",
            "created_at",
        ]

    def get_txt_record_host(self, obj):
        return f"_anvaya-verify.{obj.domain}"


class CustomDomainViewSet(viewsets.ModelViewSet):
    serializer_class = CustomDomainDetailSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return CustomDomain.objects.filter(workspace=ws).order_by("-created_at") if ws else CustomDomain.objects.none()

    def create(self, request, *args, **kwargs):
        ws = get_active_workspace(request)
        if not ws or not has_workspace_role(request.user, ws.id, "admin"):
            raise PermissionDenied("Admin or Owner role is required to add custom domains.")

        normalized = normalize_domain(request.data.get("domain", ""))
        ok, err = validate_domain_name(normalized)
        if not ok:
            return Response({"domain": [err]}, status=status.HTTP_400_BAD_REQUEST)

        # Prevent duplicate claim across ANY workspace
        if CustomDomain.objects.filter(domain__iexact=normalized).exists():
            return Response(
                {"detail": f"Domain '{normalized}' is already claimed by a workspace."},
                status=status.HTTP_409_CONFLICT,
            )

        target_type = str(request.data.get("target_type") or "workspace_portal").strip()
        if target_type not in ("workspace_portal", "form", "application"):
            target_type = "workspace_portal"
        target_id = str(request.data.get("target_id") or "").strip()

        # Verify target belongs to active workspace (prevents cross-workspace takeover)
        if target_type == "form" and target_id:
            if not Form.objects.filter(workspace=ws, id=target_id, is_trashed=False).exists():
                return Response({"detail": "Target form not found in this workspace."}, status=status.HTTP_400_BAD_REQUEST)
        elif target_type == "application" and target_id:
            if not InternalApplication.objects.filter(workspace=ws, id=target_id).exists():
                return Response({"detail": "Target application not found in this workspace."}, status=status.HTTP_400_BAD_REQUEST)

        token = f"anvaya-verify={secrets.token_hex(16)}"
        dom = CustomDomain.objects.create(
            workspace=ws,
            domain=normalized,
            target_type=target_type,
            target_id=target_id,
            verification_txt_token=token,
            status="pending_verification",
            tls_verified=False,
            hosting_mode="manual_dns_tls",
        )
        log_audit("domain.registered", "custom_domain", dom.id, actor=request.user, workspace_id=ws.id, metadata={"domain": normalized}, request=request)
        return Response(CustomDomainDetailSerializer(dom).data, status=status.HTTP_201_CREATED)

    def perform_update(self, serializer):
        dom = self.get_object()
        if not has_workspace_role(self.request.user, dom.workspace_id, "admin"):
            raise PermissionDenied("Admin or Owner role is required.")
        # Never allow frontend to spoof verification status or tls_verified
        serializer.save(
            status=dom.status,
            tls_verified=dom.tls_verified,
            verification_txt_token=dom.verification_txt_token,
        )

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        """Perform genuine DNS TXT ownership verification (never trusts frontend-submitted status)."""
        dom = self.get_object()
        if not has_workspace_role(request.user, dom.workspace_id, "admin"):
            raise PermissionDenied("Admin or Owner role is required to verify custom domains.")

        txt_host = f"_anvaya-verify.{dom.domain}"
        found_records, lookup_err = lookup_txt_records(txt_host)
        if not found_records:
            # Also check apex TXT in case provider flattened record
            apex_records, _ = lookup_txt_records(dom.domain)
            found_records = apex_records

        dom.last_checked_at = timezone.now()
        dom.dns_records_found = found_records

        token_matched = any(dom.verification_txt_token in rec for rec in found_records)
        if token_matched:
            dom.status = "verified"
            dom.verified_at = timezone.now()
            dom.last_error = ""
            dom.save(update_fields=["status", "verified_at", "last_error", "last_checked_at", "dns_records_found"])
            log_audit("domain.verified", "custom_domain", dom.id, actor=request.user, workspace_id=dom.workspace_id, metadata={"domain": dom.domain}, request=request)
            return Response(
                {
                    "domain": CustomDomainDetailSerializer(dom).data,
                    "verified": True,
                    "detail": (
                        "DNS TXT ownership verified! To enable HTTPS on Vercel Free + PythonAnywhere Free, "
                        "add this domain in your Vercel project settings and point a CNAME record to cname.vercel-dns.com."
                    ),
                }
            )

        dom.status = "failed"
        dom.last_error = (
            lookup_err
            or f"Expected TXT record '{dom.verification_txt_token}' at '{txt_host}', found {len(found_records)} record(s)."
        )
        dom.save(update_fields=["status", "last_error", "last_checked_at", "dns_records_found"])
        return Response(
            {
                "domain": CustomDomainDetailSerializer(dom).data,
                "verified": False,
                "detail": dom.last_error,
            }
        )

    @action(detail=True, methods=["post"], url_path="regenerate-token")
    def regenerate_token(self, request, pk=None):
        dom = self.get_object()
        if not has_workspace_role(request.user, dom.workspace_id, "admin"):
            raise PermissionDenied("Admin or Owner role is required.")
        dom.verification_txt_token = f"anvaya-verify={secrets.token_hex(16)}"
        dom.status = "pending_verification"
        dom.tls_verified = False
        dom.verified_at = None
        dom.last_error = ""
        dom.save()
        log_audit("domain.token_regenerated", "custom_domain", dom.id, actor=request.user, workspace_id=dom.workspace_id, request=request)
        return Response(CustomDomainDetailSerializer(dom).data)

    @action(detail=True, methods=["get"])
    def diagnostics(self, request, pk=None):
        dom = self.get_object()
        txt_host = f"_anvaya-verify.{dom.domain}"
        txt_records, txt_err = lookup_txt_records(txt_host)
        ip_addrs = lookup_host_addresses(dom.domain)
        hosting_env = getattr(settings, "ANVAYA_HOSTING_ENV", "local_dev")
        return Response(
            {
                "domain": dom.domain,
                "status": dom.status,
                "tls_verified": dom.tls_verified,
                "hosting_environment": hosting_env,
                "auto_tls_provisioning_supported": False,
                "dns_check": {
                    "txt_host": txt_host,
                    "expected_txt": dom.verification_txt_token,
                    "txt_records_found": txt_records,
                    "txt_lookup_error": txt_err,
                    "resolved_ips": ip_addrs,
                },
                "hosting_instructions": (
                    "Initial free hosting (Vercel Free frontend + PythonAnywhere Free backend) does not support "
                    "automatic wildcard TLS provisioning from the Django backend. After TXT ownership verification, "
                    "attach this domain manually in Vercel Project Settings -> Domains and configure CNAME -> cname.vercel-dns.com."
                ),
            }
        )


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def resolve_custom_domain_view(request):
    """Resolve a verified custom domain to its workspace target without allowing cross-workspace takeover."""
    host = normalize_domain(request.query_params.get("host") or request.get_host())
    dom = CustomDomain.objects.select_related("workspace").filter(
        domain__iexact=host, status__in=("verified", "active")
    ).first()
    if not dom:
        return Response({"resolved": False, "detail": "No verified custom domain matches this host."}, status=status.HTTP_404_NOT_FOUND)

    route = "/"
    if dom.target_type == "form" and dom.target_id:
        form = Form.objects.filter(workspace=dom.workspace, id=dom.target_id, status="published", is_trashed=False).first()
        if form:
            route = f"/f/{form.slug}"
    elif dom.target_type == "application" and dom.target_id:
        app = InternalApplication.objects.filter(workspace=dom.workspace, id=dom.target_id, is_published=True).first()
        if app:
            route = f"/app/apps?slug={app.slug}"

    return Response(
        {
            "resolved": True,
            "domain": dom.domain,
            "workspace_id": str(dom.workspace_id),
            "workspace_name": dom.workspace.name,
            "branding": dom.workspace.branding or {},
            "target_type": dom.target_type,
            "target_id": dom.target_id,
            "route": route,
        }
    )
