"""Django settings for ANVAYA (अन्वय) — Part 1."""
import os
from datetime import timedelta
from pathlib import Path
from django.core.management.utils import get_random_secret_key

BASE_DIR = Path(__file__).resolve().parent.parent
DEBUG = os.environ.get("DJANGO_DEBUG", "True").lower() in ("true", "1", "yes")
SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY") or get_random_secret_key()

ALLOWED_HOSTS = [
    h.strip()
    for h in os.environ.get(
        "DJANGO_ALLOWED_HOSTS",
        "localhost,127.0.0.1,testserver,anvaya.thesuman.in,.pythonanywhere.com",
    ).split(",")
    if h.strip()
]

ANVAYA_HOSTING_ENV = os.environ.get("ANVAYA_HOSTING_ENV", "local_dev")
ANVAYA_STORAGE_QUOTA_MB = int(os.environ.get("ANVAYA_STORAGE_QUOTA_MB", "512"))
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "corsheaders",
    "django_filters",
    "drf_spectacular",
    "apps.core",
    "apps.accounts",
    "apps.billing",
    "apps.forms_studio",
    "apps.data_studio",
    "apps.flow_engine",
    "apps.ai_engine",
    "apps.ecosystem",
    "apps.superadmin",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    "apps.core.middleware.SecurityHeadersAndMaintenanceMiddleware",
]

ROOT_URLCONF = "anvaya.urls"
WSGI_APPLICATION = "anvaya.wsgi.application"
ASGI_APPLICATION = "anvaya.asgi.application"
