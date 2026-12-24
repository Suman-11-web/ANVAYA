"""Root URL configuration for ANVAYA."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView
from apps.core.views import health_check, system_capabilities, public_status

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("health/", health_check, name="health-check"),
    path("api/v1/health/", health_check, name="api-health-check"),
    path("api/v1/capabilities/", system_capabilities, name="system-capabilities"),
    path("api/v1/status/", public_status, name="public-status"),
    # OpenAPI Documentation
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    # Versioned API v1
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/billing/", include("apps.billing.urls")),
    path("api/v1/forms/", include("apps.forms_studio.urls")),
    path("api/v1/data/", include("apps.data_studio.urls")),
    path("api/v1/flows/", include("apps.flow_engine.urls")),
    path("api/v1/ai/", include("apps.ai_engine.urls")),
    path("api/v1/ecosystem/", include("apps.ecosystem.urls")),
    path("api/v1/core/", include("apps.core.urls")),
    path("api/v1/superadmin/", include("apps.superadmin.urls")),
]

# Security: Never serve private workspace MEDIA_ROOT publicly, even in DEBUG mode.
# All uploaded files are delivered exclusively through authenticated download endpoints.
