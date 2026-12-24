"""Models for Ecosystem: Applications, Blueprints, Documents, Files, Marketplace, Developer Keys/Webhooks, Domains, Privacy."""
import secrets
import uuid
from django.conf import settings
from django.db import models
from apps.accounts.models import Workspace


class InternalApplication(models.Model):
    APP_TYPES = [
        ("crm", "CRM Application"),
        ("recruitment", "Recruitment System"),
        ("events", "Event Management Portal"),
        ("support", "Customer Support Desk"),
        ("students", "Student Registration"),
        ("inventory", "Inventory Request Platform"),
        ("onboarding", "Employee Onboarding"),
        ("quotations", "Quotation Management"),
        ("approvals", "Approval Portal"),
        ("intake", "Project Intake System"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="applications")
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100)
    app_type = models.CharField(max_length=32, choices=APP_TYPES, default="crm")
    description = models.TextField(blank=True, default="")
    pages = models.JSONField(default=list, blank=True)
    permissions_config = models.JSONField(default=dict, blank=True)
    is_published = models.BooleanField(default=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("workspace", "slug")
        ordering = ["-updated_at"]


class Blueprint(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, null=True, blank=True, on_delete=models.CASCADE, related_name="blueprints")
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100, unique=True)
    category = models.CharField(max_length=64, default="business")
    description = models.TextField(blank=True, default="")
    is_public = models.BooleanField(default=True)
    bundle = models.JSONField(default=dict)
    install_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-install_count", "name"]


class DocumentTemplate(models.Model):
    DOC_TYPES = [
        ("pdf_report", "PDF Report"),
        ("certificate", "Certificate"),
        ("invoice", "Invoice / Receipt"),
        ("quotation", "Quotation"),
        ("letter", "Personalized Document"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="document_templates")
    name = models.CharField(max_length=160)
    doc_type = models.CharField(max_length=32, choices=DOC_TYPES, default="pdf_report")
    page_size = models.CharField(max_length=16, default="A4")
    orientation = models.CharField(max_length=16, default="portrait")
    version = models.PositiveIntegerField(default=1)
    blocks = models.JSONField(default=list, blank=True)
    body_template = models.TextField(default="Document for {{full_name}}\nDate: {{date}}")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)


class DocumentCertificate(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="certificates")
    template = models.ForeignKey(DocumentTemplate, null=True, blank=True, on_delete=models.SET_NULL, related_name="certificates")
    cert_code = models.CharField(max_length=40, unique=True, db_index=True)
    recipient_name = models.CharField(max_length=180)
    title = models.CharField(max_length=180)
    issued_at = models.DateTimeField(auto_now_add=True)
    is_revoked = models.BooleanField(default=False)
    revoked_at = models.DateTimeField(null=True, blank=True)
    issued_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        ordering = ["-issued_at"]


class WorkspaceFile(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="files")
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    form = models.ForeignKey("forms_studio.Form", null=True, blank=True, on_delete=models.SET_NULL, related_name="uploaded_files")
    response = models.ForeignKey("forms_studio.FormResponse", null=True, blank=True, on_delete=models.SET_NULL, related_name="uploaded_files")
    field_key = models.CharField(max_length=120, blank=True, default="")
    upload_session_token = models.CharField(max_length=64, blank=True, default="", db_index=True)
    original_name = models.CharField(max_length=255)
    folder_path = models.CharField(max_length=255, blank=True, default="", db_index=True)
    file = models.FileField(upload_to="workspace_files/%Y/%m/")
    mime_type = models.CharField(max_length=120, blank=True, default="")
    size_bytes = models.BigIntegerField(default=0)
    sha256_checksum = models.CharField(max_length=64, blank=True, default="")
    is_private = models.BooleanField(default=True)
    is_favorite = models.BooleanField(default=False)
    is_trashed = models.BooleanField(default=False)
    share_token = models.CharField(max_length=64, blank=True, default="", db_index=True)
    share_expires_at = models.DateTimeField(null=True, blank=True)
    share_max_downloads = models.IntegerField(null=True, blank=True)
    share_download_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class MarketplaceItem(models.Model):
    ITEM_TYPES = [
        ("form_template", "Form Template"),
        ("workflow_template", "Workflow Template"),
        ("blueprint", "Business Blueprint"),
        ("theme", "Theme Package"),
        ("application_template", "Application Template"),
        ("document_template", "Document Template"),
    ]
    MODERATION_CHOICES = [
        ("pending_review", "Pending Review"),
        ("approved", "Approved"),
        ("rejected", "Rejected"),
        ("suspended", "Suspended"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, null=True, blank=True, on_delete=models.SET_NULL, related_name="marketplace_items")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    title = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100, unique=True)
    item_type = models.CharField(max_length=32, choices=ITEM_TYPES, default="form_template")
    category = models.CharField(max_length=64, default="general")
    description = models.TextField(blank=True, default="")
    author_name = models.CharField(max_length=120, default="Anvaya Team")
    version = models.CharField(max_length=32, default="1.0.0")
    pricing_tier = models.CharField(max_length=32, default="free")
    payload = models.JSONField(default=dict)
    rating_avg = models.FloatField(default=0.0)
    install_count = models.PositiveIntegerField(default=0)
    is_approved = models.BooleanField(default=True)
    moderation_status = models.CharField(max_length=24, choices=MODERATION_CHOICES, default="approved")
    reports_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-install_count", "title"]


class MarketplaceReview(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    item = models.ForeignKey(MarketplaceItem, on_delete=models.CASCADE, related_name="reviews")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    rating = models.PositiveSmallIntegerField(default=5)
    comment = models.TextField(blank=True, default="")
    verified_install = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("item", "user")
        ordering = ["-created_at"]


class WorkspaceAPIKey(models.Model):
    ENV_CHOICES = [("live", "Production"), ("test", "Test / Sandbox")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="api_keys")
    name = models.CharField(max_length=120)
    environment = models.CharField(max_length=16, choices=ENV_CHOICES, default="live")
    key_prefix = models.CharField(max_length=16, db_index=True)
    key_hash = models.CharField(max_length=64, unique=True)
    scopes = models.JSONField(default=list, blank=True)
    allowed_resources = models.JSONField(default=dict, blank=True)
    rate_limit_per_min = models.PositiveIntegerField(default=120)
    request_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    last_used_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class APIRequestLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="api_request_logs")
    api_key = models.ForeignKey(WorkspaceAPIKey, null=True, blank=True, on_delete=models.SET_NULL, related_name="request_logs")
    method = models.CharField(max_length=10)
    path = models.CharField(max_length=255, db_index=True)
    status_code = models.IntegerField(default=200)
    latency_ms = models.IntegerField(default=0)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class WebhookEndpoint(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="webhooks")
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True, default="")
    url = models.URLField()
    events = models.JSONField(default=list, blank=True)
    signing_secret_encrypted = models.TextField(blank=True, default="")
    signing_secret_prefix = models.CharField(max_length=16, blank=True, default="")
    is_active = models.BooleanField(default=True)
    failure_count = models.PositiveIntegerField(default=0)
    last_triggered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class WebhookDeliveryLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    delivery_id = models.CharField(max_length=64, blank=True, default="", db_index=True)
    endpoint = models.ForeignKey(WebhookEndpoint, on_delete=models.CASCADE, related_name="deliveries")
    event = models.CharField(max_length=64)
    payload = models.JSONField(default=dict, blank=True)
    status_code = models.IntegerField(null=True, blank=True)
    success = models.BooleanField(default=False)
    attempt_number = models.PositiveSmallIntegerField(default=1)
    duration_ms = models.IntegerField(default=0)
    response_snippet = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class CustomDomain(models.Model):
    STATUS_CHOICES = [
        ("pending_verification", "Pending DNS Verification"),
        ("verified", "DNS Verified"),
        ("active", "Active (TLS Verified)"),
        ("failed", "Verification Failed"),
    ]
    TARGET_TYPES = [
        ("workspace_portal", "Workspace Portal"),
        ("form", "Published Form"),
        ("application", "Internal Application"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="custom_domains")
    domain = models.CharField(max_length=255, unique=True)
    target_type = models.CharField(max_length=32, choices=TARGET_TYPES, default="workspace_portal")
    target_id = models.CharField(max_length=120, blank=True, default="")
    verification_txt_token = models.CharField(max_length=80, default=secrets.token_hex)
    status = models.CharField(max_length=32, choices=STATUS_CHOICES, default="pending_verification")
    tls_verified = models.BooleanField(default=False)
    hosting_mode = models.CharField(max_length=40, default="manual_dns_tls")
    dns_records_found = models.JSONField(default=list, blank=True)
    last_error = models.TextField(blank=True, default="")
    last_checked_at = models.DateTimeField(null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)


class PrivacyPolicyConfig(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.OneToOneField(Workspace, on_delete=models.CASCADE, related_name="privacy_config")
    response_retention_days = models.IntegerField(default=365)
    file_retention_days = models.IntegerField(default=180)
    anonymize_ip_addresses = models.BooleanField(default=True)
    require_explicit_consent = models.BooleanField(default=True)
    allow_ai_processing = models.BooleanField(default=True)
    gdpr_enabled = models.BooleanField(default=True)
    dpdp_enabled = models.BooleanField(default=True)
    dpo_email = models.EmailField(blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)


class ConsentPolicyVersion(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="consent_policies")
    version = models.CharField(max_length=32, default="1.0")
    title = models.CharField(max_length=160)
    policy_text = models.TextField()
    is_active = models.BooleanField(default=True)
    effective_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class ConsentRecord(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="consent_records")
    policy_version = models.ForeignKey(ConsentPolicyVersion, null=True, blank=True, on_delete=models.SET_NULL)
    subject_email = models.EmailField(db_index=True)
    form = models.ForeignKey("forms_studio.Form", null=True, blank=True, on_delete=models.SET_NULL)
    response = models.ForeignKey("forms_studio.FormResponse", null=True, blank=True, on_delete=models.SET_NULL)
    consented = models.BooleanField(default=False)
    consented_at = models.DateTimeField(null=True, blank=True)
    withdrawn_at = models.DateTimeField(null=True, blank=True)
    ip_hash = models.CharField(max_length=64, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class DataSubjectRequest(models.Model):
    REQUEST_TYPES = [
        ("access", "Right of Access"),
        ("correction", "Right of Correction"),
        ("portability", "Data Portability"),
        ("deletion", "Right to Erasure / Deletion"),
        ("consent_withdrawal", "Consent Withdrawal"),
    ]
    STATUS_CHOICES = [
        ("pending_verification", "Pending Identity Verification"),
        ("in_review", "In Review"),
        ("approved", "Approved"),
        ("completed", "Completed"),
        ("rejected", "Rejected"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="dsr_requests")
    request_type = models.CharField(max_length=32, choices=REQUEST_TYPES)
    subject_email = models.EmailField(db_index=True)
    subject_name = models.CharField(max_length=160, blank=True, default="")
    details = models.TextField(blank=True, default="")
    verification_token = models.CharField(max_length=64, default=secrets.token_urlsafe)
    is_verified = models.BooleanField(default=False)
    status = models.CharField(max_length=32, choices=STATUS_CHOICES, default="pending_verification")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    resolution_notes = models.TextField(blank=True, default="")
    result_summary = models.JSONField(default=dict, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class RetentionExecutionLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="retention_logs")
    executed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    dry_run = models.BooleanField(default=False)
    responses_affected = models.IntegerField(default=0)
    files_affected = models.IntegerField(default=0)
    bytes_reclaimed = models.BigIntegerField(default=0)
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
