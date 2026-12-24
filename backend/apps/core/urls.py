from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.core.views import AuditLogViewSet, SupportTicketViewSet

router = DefaultRouter()
router.register("tickets", SupportTicketViewSet, basename="support-ticket")
router.register("audit-logs", AuditLogViewSet, basename="audit-log")

urlpatterns = [
    path("", include(router.urls)),
]
