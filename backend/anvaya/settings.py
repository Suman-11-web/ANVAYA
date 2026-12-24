"""Unified Django settings module for ANVAYA."""
from .settings_core import *  # noqa: F401, F403
from .settings_db import *  # noqa: F401, F403
from .settings_drf import *  # noqa: F401, F403
from .settings_web import *  # noqa: F401, F403

if not DEBUG:
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
