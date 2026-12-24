"""
Hosting Capability Detection & Feature Availability Engine for ANVAYA.

Accurately distinguishes what the current hosting environment supports
(e.g., PythonAnywhere Free vs. local_dev vs. AWS EC2) without fabricating
or claiming unavailable infrastructure is operational.
"""
import os
import shutil
from pathlib import Path
from django.conf import settings
from django.db import connection


def _dir_size_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            fp = Path(root) / f
            try:
                total += fp.stat().st_size
            except OSError:
                pass
    return total


def detect_hosting_capabilities() -> dict:
    env = getattr(settings, "ANVAYA_HOSTING_ENV", "local_dev")
    db_vendor = connection.vendor  # 'sqlite' or 'postgresql'
    redis_configured = bool(os.environ.get("REDIS_URL"))
    celery_configured = bool(os.environ.get("CELERY_BROKER_URL"))
    ws_enabled = os.environ.get("ENABLE_WEBSOCKETS", "False").lower() in ("true", "1", "yes")
    s3_configured = bool(os.environ.get("AWS_STORAGE_BUCKET_NAME"))
    smtp_configured = bool(getattr(settings, "EMAIL_HOST", ""))
    sampattupay_configured = bool(
        getattr(settings, "SAMPATTUPAY_BASE_URL", "")
        and getattr(settings, "SAMPATTUPAY_API_KEY", "")
    )
    is_pythonanywhere_free = env == "pythonanywhere_free"

    media_bytes = _dir_size_bytes(Path(settings.MEDIA_ROOT))
    backup_bytes = _dir_size_bytes(Path(settings.BACKUP_ROOT))
    db_path = Path(settings.DATABASES["default"]["NAME"]) if db_vendor == "sqlite" else None
    db_bytes = db_path.stat().st_size if (db_path and db_path.exists()) else 0

    quota_mb = getattr(settings, "ANVAYA_STORAGE_QUOTA_MB", 512)
    used_mb = round((media_bytes + backup_bytes + db_bytes) / (1024 * 1024), 2)

    disk_usage = None
    try:
        du = shutil.disk_usage(settings.BASE_DIR)
        disk_usage = {
            "total_gb": round(du.total / (1024 ** 3), 2),
            "free_gb": round(du.free / (1024 ** 3), 2),
        }
    except OSError:
        pass

    return {
        "hosting_env": env,
        "is_free_tier": is_pythonanywhere_free,
        "database": {
            "engine": db_vendor,
            "wal_enabled": db_vendor == "sqlite",
            "postgresql_ready": True,
            "pgvector_available": False,
            "size_mb": round(db_bytes / (1024 * 1024), 2),
        },
        "storage": {
            "backend": "aws_s3" if s3_configured else "local_filesystem",
            "s3_configured": s3_configured,
            "quota_mb": quota_mb,
            "used_mb": used_mb,
            "media_mb": round(media_bytes / (1024 * 1024), 2),
            "backups_mb": round(backup_bytes / (1024 * 1024), 2),
            "max_upload_mb": getattr(settings, "ANVAYA_MAX_UPLOAD_MB", 10),
            "host_disk": disk_usage,
        },
        "capabilities": {
            "realtime_websockets": {
                "available": ws_enabled and redis_configured,
                "mode": "websockets" if (ws_enabled and redis_configured) else "bounded_polling",
                "note": (
                    "Full WebSocket collaboration active."
                    if (ws_enabled and redis_configured)
                    else "Using bounded polling + optimistic revision locking. WebSockets require Redis/ASGI upgrade."
                ),
            },
            "background_workers": {
                "available": celery_configured and redis_configured,
                "mode": "celery_workers" if (celery_configured and redis_configured) else "durable_sync_and_manual",
                "note": (
                    "Persistent Celery workers active."
                    if (celery_configured and redis_configured)
                    else "Database-backed durable jobs with bounded synchronous execution and manual retry. Persistent workers require Redis + Celery."
                ),
            },
            "scheduled_workflows": {
                "available": celery_configured,
                "mode": "celery_beat" if celery_configured else "manual_or_host_cron",
                "note": (
                    "Automated cron schedules active."
                    if celery_configured
                    else "Workflow schedules are stored durably; trigger manually or via host scheduled task."
                ),
            },
            "outbound_http": {
                "available": not is_pythonanywhere_free,
                "mode": "allowlisted_proxy" if is_pythonanywhere_free else "direct_outbound",
                "note": (
                    "PythonAnywhere Free restricts outbound HTTP to allowlisted domains. Verify provider connectivity before enabling."
                    if is_pythonanywhere_free
                    else "Direct outbound HTTP available (SSRF-protected)."
                ),
            },
            "email_smtp": {
                "available": smtp_configured,
                "mode": "smtp" if smtp_configured else "console_dev",
                "note": (
                    "SMTP server configured."
                    if smtp_configured
                    else "SMTP not configured; emails log to console/database outbox."
                ),
            },
            "sampattupay": {
                "available": sampattupay_configured,
                "mode": getattr(settings, "SAMPATTUPAY_MODE", "sandbox"),
                "live_billing_enabled": False,
                "note": (
                    "SampattuPay sandbox integration configured."
                    if sampattupay_configured
                    else "SampattuPay awaiting merchant API URL & key configuration (sandbox mode)."
                ),
            },
            "sandboxed_extensions": {
                "available": False,
                "mode": "disabled_no_sandbox",
                "note": "Arbitrary third-party extension code execution is disabled until an isolated sandbox runtime is configured.",
            },
            "offline_pwa": {
                "available": True,
                "mode": "indexeddb_service_worker",
                "note": "Offline form caching and IndexedDB sync queue active in supported browsers.",
            },
            "voice_forms": {
                "available": True,
                "mode": "browser_web_speech_api",
                "note": "Uses browser Web Speech API with text fallback and explicit microphone permission.",
            },
        },
    }
