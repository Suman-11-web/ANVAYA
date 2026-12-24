"""Core platform models: AuditLog, SystemSetting, FeatureFlag, Announcement, SupportTicket, Backups & DB Migration Records."""
import uuid
from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="audit_logs",
    )
    workspace_id = models.UUIDField(null=True, blank=True, db_index=True)
    action = models.CharField(max_length=120, db_index=True)
    resource_type = models.CharField(max_length=80, db_index=True)
    resource_id = models.CharField(max_length=120, blank=True, default="")
    status = models.CharField(max_length=32, default="success")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.action} ({self.resource_type}:{self.resource_id})"


class SystemSetting(models.Model):
    key = models.CharField(max_length=120, unique=True)
    value = models.JSONField(default=dict, blank=True)
    is_secret = models.BooleanField(default=False)
    description = models.CharField(max_length=255, blank=True, default="")
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["key"]


class FeatureFlag(models.Model):
    key = models.CharField(max_length=100, unique=True)
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    is_enabled = models.BooleanField(default=True)
    requires_upgraded_infra = models.BooleanField(default=False)
    infra_requirement_note = models.CharField(max_length=255, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["key"]


class Announcement(models.Model):
    LEVEL_CHOICES = [
        ("info", "Info"),
        ("warning", "Warning"),
        ("maintenance", "Maintenance"),
        ("release", "Release"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    body = models.TextField()
    level = models.CharField(max_length=24, choices=LEVEL_CHOICES, default="info")
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class SupportTicket(models.Model):
    STATUS_CHOICES = [
        ("open", "Open"),
        ("in_progress", "In Progress"),
        ("resolved", "Resolved"),
        ("closed", "Closed"),
    ]
    PRIORITY_CHOICES = [
        ("low", "Low"),
        ("normal", "Normal"),
        ("high", "High"),
        ("urgent", "Urgent"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    email = models.EmailField(blank=True, default="")
    subject = models.CharField(max_length=200)
    message = models.TextField()
    category = models.CharField(max_length=64, default="general")
    priority = models.CharField(max_length=20, choices=PRIORITY_CHOICES, default="normal")
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="open")
    admin_notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class BackupRecord(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    filename = models.CharField(max_length=255)
    file_path = models.CharField(max_length=500)
    size_bytes = models.BigIntegerField(default=0)
    engine = models.CharField(max_length=32, default="sqlite3")
    checksum_sha256 = models.CharField(max_length=64, blank=True, default="")
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class DatabaseMigrationRecord(models.Model):
    STATUS_CHOICES = [
        ("planned", "Planned"),
        ("verified", "Connection Verified"),
        ("backed_up", "Source Backed Up"),
        ("migrated", "Data Migrated & Verified"),
        ("failed", "Failed"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    source_engine = models.CharField(max_length=32, default="sqlite3")
    target_engine = models.CharField(max_length=32, default="postgresql")
    target_host = models.CharField(max_length=255, blank=True, default="")
    target_database = models.CharField(max_length=120, blank=True, default="")
    status = models.CharField(max_length=32, choices=STATUS_CHOICES, default="planned")
    source_counts = models.JSONField(default=dict, blank=True)
    target_counts = models.JSONField(default=dict, blank=True)
    integrity_passed = models.BooleanField(default=False)
    backup = models.ForeignKey(BackupRecord, null=True, blank=True, on_delete=models.SET_NULL)
    notes = models.TextField(blank=True, default="")
    initiated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


def log_audit(
    action: str,
    resource_type: str,
    resource_id: str = "",
    actor=None,
    workspace_id=None,
    status: str = "success",
    metadata: dict | None = None,
    request=None,
):
    ip = None
    ua = ""
    if request is not None:
        xff = request.META.get("HTTP_X_FORWARDED_FOR")
        ip = xff.split(",")[0].strip() if xff else request.META.get("REMOTE_ADDR")
        ua = request.META.get("HTTP_USER_AGENT", "")[:255]
    return AuditLog.objects.create(
        actor=actor if (actor and getattr(actor, "is_authenticated", False)) else None,
        workspace_id=workspace_id,
        action=action,
        resource_type=resource_type,
        resource_id=str(resource_id),
        status=status,
        ip_address=ip,
        user_agent=ua,
        metadata=metadata or {},
    )
