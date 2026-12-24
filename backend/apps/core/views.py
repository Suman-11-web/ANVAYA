"""Core public & authenticated endpoints: health, capabilities, status, announcements, support."""
from django.db import connection
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework import serializers

from anvaya.capabilities import detect_hosting_capabilities
from apps.core.models import Announcement, AuditLog, FeatureFlag, SupportTicket


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def health_check(request):
    db_ok = True
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except Exception:
        db_ok = False
    return Response(
        {
            "status": "healthy" if db_ok else "degraded",
            "service": "anvaya-backend",
            "database": "connected" if db_ok else "error",
            "timestamp": timezone.now().isoformat(),
        },
        status=status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE,
    )


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def system_capabilities(request):
    data = detect_hosting_capabilities()
    flags = list(FeatureFlag.objects.values("key", "name", "is_enabled", "requires_upgraded_infra", "infra_requirement_note"))
    data["feature_flags"] = flags
    return Response(data)


@api_view(["GET"])
@permission_classes([permissions.AllowAny])
def public_status(request):
    caps = detect_hosting_capabilities()
    announcements = list(
        Announcement.objects.filter(is_active=True).values("id", "title", "body", "level", "created_at")[:5]
    )
    return Response(
        {
            "brand": "ANVAYA (अन्वय)",
            "tagline": "Beyond Forms. Beyond Data.",
            "status": "operational",
            "hosting_env": caps["hosting_env"],
            "database_engine": caps["database"]["engine"],
            "announcements": announcements,
            "timestamp": timezone.now().isoformat(),
        }
    )


class SupportTicketSerializer(serializers.ModelSerializer):
    class Meta:
        model = SupportTicket
        fields = ["id", "email", "subject", "message", "category", "priority", "status", "created_at", "updated_at"]
        read_only_fields = ["id", "status", "created_at", "updated_at"]


class SupportTicketViewSet(viewsets.ModelViewSet):
    serializer_class = SupportTicketSerializer

    def get_permissions(self):
        if self.action == "create":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get_queryset(self):
        if self.request.user.is_superuser:
            return SupportTicket.objects.all()
        return SupportTicket.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        serializer.save(user=user, email=serializer.validated_data.get("email") or (user.email if user else ""))


class AuditLogSerializer(serializers.ModelSerializer):
    actor_email = serializers.CharField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor_email",
            "workspace_id",
            "action",
            "resource_type",
            "resource_id",
            "status",
            "ip_address",
            "metadata",
            "created_at",
        ]


class AuditLogViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = AuditLogSerializer

    def get_queryset(self):
        user = self.request.user
        if user.is_superuser:
            return AuditLog.objects.all()[:200]
        ws_ids = user.workspace_memberships.values_list("workspace_id", flat=True)
        return AuditLog.objects.filter(workspace_id__in=ws_ids)[:200]
