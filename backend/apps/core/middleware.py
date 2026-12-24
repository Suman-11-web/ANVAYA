"""Security headers and maintenance mode middleware."""
from django.http import JsonResponse


class SecurityHeadersAndMaintenanceMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        # Check maintenance mode (allow health, status, superadmin, auth login)
        exempt_prefixes = (
            "/health/",
            "/api/v1/health/",
            "/api/v1/status/",
            "/api/v1/capabilities/",
            "/api/v1/superadmin/",
            "/api/v1/auth/login/",
            "/django-admin/",
        )
        if not request.path.startswith(exempt_prefixes):
            try:
                from apps.core.models import SystemSetting

                setting = SystemSetting.objects.filter(key="maintenance_mode").first()
                if setting and setting.value.get("enabled") is True:
                    user = getattr(request, "user", None)
                    if not (user and user.is_authenticated and user.is_superuser):
                        return JsonResponse(
                            {
                                "detail": setting.value.get(
                                    "message",
                                    "Anvaya is currently undergoing scheduled maintenance. Please check back shortly.",
                                ),
                                "maintenance_mode": True,
                            },
                            status=503,
                        )
            except Exception:
                pass

        response = self.get_response(request)
        response.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'self' *;",
        )
        response.setdefault("Permissions-Policy", "geolocation=(self), microphone=(self), camera=(self)")
        response.setdefault("X-Content-Type-Options", "nosniff")
        return response
