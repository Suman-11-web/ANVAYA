"""Accounts, Organizations, Workspaces, Teams, RBAC, Agency, 2FA, and Sessions models."""
import secrets
import uuid
from datetime import timedelta
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError("Email address is required.")
        email = self.normalize_email(email)
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_email_verified", True)
        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True, db_index=True)
    full_name = models.CharField(max_length=160, blank=True, default="")
    avatar_url = models.URLField(blank=True, default="")
    locale = models.CharField(max_length=16, default="en")
    timezone_name = models.CharField(max_length=64, default="Asia/Kolkata")
    date_format = models.CharField(max_length=32, default="YYYY-MM-DD")
    theme_preference = models.CharField(max_length=16, default="system")
    accessibility_prefs = models.JSONField(default=dict, blank=True)
    notification_prefs = models.JSONField(default=dict, blank=True)
    is_active = models.BooleanField(default=True)
    is_suspended = models.BooleanField(default=False)
    is_staff = models.BooleanField(default=False)
    is_email_verified = models.BooleanField(default=False)
    email_verification_token = models.CharField(max_length=64, blank=True, default="")
    password_reset_token = models.CharField(max_length=64, blank=True, default="")
    password_reset_expires = models.DateTimeField(null=True, blank=True)
    totp_enabled = models.BooleanField(default=False)
    totp_secret_encrypted = models.TextField(blank=True, default="")
    oauth_provider = models.CharField(max_length=32, blank=True, default="")
    deactivated_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = []

    objects = UserManager()

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.email


class LoginHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="login_history")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True, default="")
    device_label = models.CharField(max_length=120, blank=True, default="Web Browser")
    success = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class UserSession(models.Model):
    """Tracked JWT session enabling immediate backend session revocation."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sessions")
    session_key = models.CharField(max_length=64, unique=True, db_index=True)
    refresh_jti = models.CharField(max_length=128, blank=True, default="", db_index=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=255, blank=True, default="")
    device_label = models.CharField(max_length=120, blank=True, default="Web Browser")
    is_revoked = models.BooleanField(default=False, db_index=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    last_seen_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class TwoFactorChallenge(models.Model):
    """Short-lived, attempt-limited, single-use login 2FA challenge."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="twofa_challenges")
    token = models.CharField(max_length=96, unique=True, db_index=True)
    attempts = models.PositiveSmallIntegerField(default=0)
    max_attempts = models.PositiveSmallIntegerField(default=5)
    is_used = models.BooleanField(default=False)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class RecoveryCode(models.Model):
    """SHA-256 hashed single-use 2FA recovery codes."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="recovery_codes")
    code_hash = models.CharField(max_length=64, db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]


class EmailChangeRequest(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("verified", "Verified"),
        ("expired", "Expired"),
        ("cancelled", "Cancelled"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="email_change_requests")
    new_email = models.EmailField()
    token = models.CharField(max_length=96, unique=True, db_index=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class OAuthAccount(models.Model):
    PROVIDER_CHOICES = [("google", "Google"), ("github", "GitHub")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="oauth_accounts")
    provider = models.CharField(max_length=32, choices=PROVIDER_CHOICES)
    provider_uid = models.CharField(max_length=160)
    email = models.EmailField(blank=True, default="")
    linked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("provider", "provider_uid")


class Organization(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100, unique=True)
    description = models.TextField(blank=True, default="")
    logo_url = models.URLField(blank=True, default="")
    owner = models.ForeignKey(User, on_delete=models.PROTECT, related_name="owned_organizations")
    is_agency = models.BooleanField(default=False)
    is_archived = models.BooleanField(default=False)
    archived_at = models.DateTimeField(null=True, blank=True)
    branding = models.JSONField(default=dict, blank=True)
    settings = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class Workspace(models.Model):
    TYPE_CHOICES = [
        ("personal", "Personal"),
        ("team", "Team"),
        ("agency_client", "Agency Client"),
    ]
    CLIENT_STATUS_CHOICES = [
        ("active", "Active"),
        ("paused", "Paused"),
        ("suspended", "Suspended"),
        ("archived", "Archived"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="workspaces")
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100, unique=True)
    workspace_type = models.CharField(max_length=24, choices=TYPE_CHOICES, default="personal")
    owner = models.ForeignKey(User, on_delete=models.PROTECT, related_name="owned_workspaces")
    client_name = models.CharField(max_length=160, blank=True, default="")
    client_contact_email = models.EmailField(blank=True, default="")
    client_status = models.CharField(max_length=24, choices=CLIENT_STATUS_CHOICES, default="active")
    client_notes = models.TextField(blank=True, default="")
    is_archived = models.BooleanField(default=False)
    archived_at = models.DateTimeField(null=True, blank=True)
    branding = models.JSONField(default=dict, blank=True)
    custom_limits = models.JSONField(default=dict, blank=True)
    storage_used_bytes = models.BigIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class CustomRole(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="custom_roles")
    name = models.CharField(max_length=80)
    description = models.TextField(blank=True, default="")
    permissions = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("organization", "name")


class WorkspaceMembership(models.Model):
    ROLE_CHOICES = [
        ("owner", "Organization Owner"),
        ("admin", "Administrator"),
        ("manager", "Manager"),
        ("developer", "Developer"),
        ("form_designer", "Form Designer"),
        ("creator", "Form Creator"),
        ("analyst", "Data Analyst"),
        ("editor", "Editor"),
        ("reviewer", "Reviewer"),
        ("member", "Member"),
        ("viewer", "Viewer"),
        ("custom", "Custom Role"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="workspace_memberships")
    role = models.CharField(max_length=24, choices=ROLE_CHOICES, default="viewer")
    custom_role = models.ForeignKey(CustomRole, null=True, blank=True, on_delete=models.SET_NULL)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("workspace", "user")

    def __str__(self):
        return f"{self.user.email} @ {self.workspace.name} ({self.role})"


class ResourcePermission(models.Model):
    RESOURCE_TYPES = [
        ("form", "Form"),
        ("table", "Data Table"),
        ("workflow", "Workflow"),
        ("application", "Application"),
        ("document", "Document Template"),
    ]
    LEVELS = [("view", "View"), ("edit", "Edit"), ("manage", "Manage")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="resource_permissions")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="resource_permissions")
    resource_type = models.CharField(max_length=32, choices=RESOURCE_TYPES)
    resource_id = models.CharField(max_length=120, db_index=True)
    permission_level = models.CharField(max_length=16, choices=LEVELS, default="view")
    granted_by = models.ForeignKey(User, null=True, blank=True, on_delete=models.SET_NULL, related_name="granted_resource_permissions")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("workspace", "user", "resource_type", "resource_id")


class OwnershipTransferRequest(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending Confirmation"),
        ("accepted", "Accepted"),
        ("cancelled", "Cancelled"),
        ("expired", "Expired"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="ownership_transfers")
    from_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="outgoing_ownership_transfers")
    to_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="incoming_ownership_transfers")
    token = models.CharField(max_length=96, unique=True, default=secrets.token_urlsafe)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.expires_at:
            self.expires_at = timezone.now() + timedelta(days=3)
        super().save(*args, **kwargs)


class WorkspaceComment(models.Model):
    STATUS_CHOICES = [("open", "Open"), ("review_requested", "Review Requested"), ("resolved", "Resolved")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="comments")
    resource_type = models.CharField(max_length=32, default="workspace")
    resource_id = models.CharField(max_length=120, blank=True, default="")
    author = models.ForeignKey(User, on_delete=models.CASCADE, related_name="workspace_comments")
    body = models.TextField()
    mentions = models.JSONField(default=list, blank=True)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="open")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class Team(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="teams")
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True, default="")
    members = models.ManyToManyField(User, related_name="teams", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class WorkspaceInvitation(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("accepted", "Accepted"),
        ("expired", "Expired"),
        ("revoked", "Revoked"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="invitations")
    email = models.EmailField()
    role = models.CharField(max_length=24, choices=WorkspaceMembership.ROLE_CHOICES, default="editor")
    token = models.CharField(max_length=64, unique=True, default=secrets.token_urlsafe)
    invited_by = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sent_invitations")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    email_delivery_status = models.CharField(max_length=40, default="manual_link_only")
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.expires_at:
            self.expires_at = timezone.now() + timedelta(days=7)
        super().save(*args, **kwargs)


class Notification(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    workspace = models.ForeignKey(Workspace, null=True, blank=True, on_delete=models.CASCADE)
    title = models.CharField(max_length=200)
    body = models.TextField(blank=True, default="")
    category = models.CharField(max_length=40, default="system")
    link = models.CharField(max_length=255, blank=True, default="")
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
