from django.urls import include, path
from rest_framework.routers import DefaultRouter
from apps.ai_engine.views import (
    AIActionProposalViewSet,
    AIAgentViewSet,
    WorkspaceBYOKViewSet,
    ai_analyst_view,
    ai_architect_view,
    ai_audit_form_view,
    ai_generate_form_view,
    ai_generate_from_file_view,
    ai_usage_summary_view,
    list_available_providers_view,
    voice_extract_view,
)

router = DefaultRouter()
router.register("byok", WorkspaceBYOKViewSet, basename="byok-key")
router.register("agents", AIAgentViewSet, basename="ai-agent")
router.register("proposals", AIActionProposalViewSet, basename="ai-proposal")

urlpatterns = [
    path("providers/", list_available_providers_view, name="ai-providers"),
    path("usage/", ai_usage_summary_view, name="ai-usage"),
    path("generate-form/", ai_generate_form_view, name="ai-generate-form"),
    path("generate-from-file/", ai_generate_from_file_view, name="ai-generate-from-file"),
    path("audit-form/", ai_audit_form_view, name="ai-audit-form"),
    path("architect/", ai_architect_view, name="ai-architect"),
    path("analyst/", ai_analyst_view, name="ai-analyst"),
    path("voice/extract/", voice_extract_view, name="ai-voice-extract"),
    path("", include(router.urls)),
]
