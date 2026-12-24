"""Models for Anvaya Studio: Forms, Git-inspired Versions, Responses, Simulation Lab, Experiments, Comments, Components."""
import secrets
import uuid
from django.conf import settings
from django.db import models
from apps.accounts.models import Workspace


class Form(models.Model):
    STATUS_CHOICES = [
        ("draft", "Draft"),
        ("published", "Published"),
        ("paused", "Paused"),
        ("archived", "Archived"),
    ]
    EXPERIENCE_CHOICES = [
        ("classic", "Traditional Form"),
        ("conversational", "Conversational Form"),
        ("multi_step", "Multi-Step Form"),
        ("one_by_one", "One Question at a Time"),
        ("survey", "Survey"),
        ("quiz", "Quiz / Examination"),
        ("booking", "Booking / Appointment"),
        ("calculator", "Interactive Calculator"),
        ("approval", "Approval Form"),
        ("voice", "Voice-Assisted Form"),
        ("kiosk", "Kiosk Mode"),
        ("offline", "Offline-First Form"),
    ]
    ACCESS_CHOICES = [
        ("public", "Public Link"),
        ("private", "Private Invitation Only"),
        ("password", "Password Protected"),
        ("workspace", "Workspace Members Only"),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="forms")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="created_forms")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    slug = models.SlugField(max_length=120, unique=True, db_index=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft", db_index=True)
    experience_mode = models.CharField(max_length=32, choices=EXPERIENCE_CHOICES, default="classic")
    access_mode = models.CharField(max_length=20, choices=ACCESS_CHOICES, default="public")
    access_password_hash = models.CharField(max_length=255, blank=True, default="")

    # Core structured definitions
    schema = models.JSONField(default=dict, blank=True)  # {"pages": [...], "fields": [...]}
    logic_rules = models.JSONField(default=list, blank=True)  # Visual rules (AND/OR/NOT, visibility, required, skip, redirect)
    theme = models.JSONField(default=dict, blank=True)  # Tokens, colors, font, mode
    settings = models.JSONField(default=dict, blank=True)  # Completion screens, limits, offline, voice, adaptive AI
    translations = models.JSONField(default=dict, blank=True)  # {"kn": {...}, "hi": {...}}

    # Publishing constraints
    submission_limit = models.IntegerField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    publish_start_at = models.DateTimeField(null=True, blank=True)
    allow_partial_responses = models.BooleanField(default=True)
    offline_enabled = models.BooleanField(default=True)
    voice_enabled = models.BooleanField(default=False)

    # Organization & collaboration
    revision = models.PositiveIntegerField(default=1)
    is_favorite = models.BooleanField(default=False)
    is_trashed = models.BooleanField(default=False, db_index=True)
    trashed_at = models.DateTimeField(null=True, blank=True)
    published_version = models.ForeignKey(
        "FormVersion", null=True, blank=True, on_delete=models.SET_NULL, related_name="active_for_forms"
    )
    views_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"{self.title} ({self.slug})"


class FormVersion(models.Model):
    APPROVAL_CHOICES = [
        ("draft", "Draft"),
        ("pending_approval", "Pending Approval"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="versions")
    branch_name = models.CharField(max_length=80, default="main")
    version_number = models.PositiveIntegerField(default=1)
    tag_name = models.CharField(max_length=80, blank=True, default="")
    commit_message = models.CharField(max_length=255, default="Initial version")
    schema_snapshot = models.JSONField(default=dict)
    logic_snapshot = models.JSONField(default=list)
    theme_snapshot = models.JSONField(default=dict)
    settings_snapshot = models.JSONField(default=dict)
    is_published_snapshot = models.BooleanField(default=False)
    approval_status = models.CharField(max_length=24, choices=APPROVAL_CHOICES, default="draft")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        unique_together = ("form", "branch_name", "version_number")


class FormResponse(models.Model):
    STATUS_CHOICES = [
        ("completed", "Completed"),
        ("partial", "Partial"),
        ("flagged", "Flagged for Review"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="responses")
    form_version = models.ForeignKey(FormVersion, null=True, blank=True, on_delete=models.SET_NULL)
    experiment_variant = models.CharField(max_length=40, blank=True, default="")
    respondent = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    answers = models.JSONField(default=dict)
    computed_values = models.JSONField(default=dict, blank=True)
    quiz_score = models.FloatField(null=True, blank=True)
    status = models.CharField(max_length=24, choices=STATUS_CHOICES, default="completed", db_index=True)
    is_simulation = models.BooleanField(default=False, db_index=True)
    idempotency_key = models.CharField(max_length=120, blank=True, default="", db_index=True)
    content_hash = models.CharField(max_length=64, blank=True, default="", db_index=True)
    integrity_score = models.IntegerField(default=100)
    integrity_flags = models.JSONField(default=list, blank=True)
    completion_seconds = models.IntegerField(default=0)
    device_category = models.CharField(max_length=32, default="desktop")
    referrer = models.CharField(max_length=255, blank=True, default="")
    language = models.CharField(max_length=16, default="en")
    offline_synced = models.BooleanField(default=False)
    metadata = models.JSONField(default=dict, blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-submitted_at"]


class FormViewEvent(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="view_events")
    device_category = models.CharField(max_length=32, default="desktop")
    referrer = models.CharField(max_length=255, blank=True, default="")
    experiment_variant = models.CharField(max_length=40, blank=True, default="")
    last_field_key = models.CharField(max_length=120, blank=True, default="")
    completed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)


class FormSimulationRun(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="simulations")
    run_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    is_digital_twin = models.BooleanField(default=False)
    synthetic_count = models.IntegerField(default=25)
    health_score = models.IntegerField(default=100)
    branch_coverage_percent = models.FloatField(default=100.0)
    passed_cases = models.IntegerField(default=0)
    failed_cases = models.IntegerField(default=0)
    issues = models.JSONField(default=list, blank=True)
    suggested_fixes = models.JSONField(default=list, blank=True)
    sample_outputs = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class FormExperiment(models.Model):
    STATUS_CHOICES = [("draft", "Draft"), ("running", "Running"), ("paused", "Paused"), ("completed", "Completed")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="experiments")
    name = models.CharField(max_length=160)
    hypothesis = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")
    traffic_split_percent = models.IntegerField(default=50)  # % traffic to Variant B
    variant_b_overrides = models.JSONField(default=dict, blank=True)  # Alternate layout/wording/order
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class FormComment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="comments")
    field_key = models.CharField(max_length=120, blank=True, default="")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    body = models.TextField()
    is_resolved = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class SavedComponent(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="saved_components")
    name = models.CharField(max_length=120)
    category = models.CharField(max_length=64, default="custom")
    fields = models.JSONField(default=list)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class OneTimeToken(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="one_time_tokens")
    token = models.CharField(max_length=64, unique=True, default=secrets.token_urlsafe)
    used = models.BooleanField(default=False)
    used_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
