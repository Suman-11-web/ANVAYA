"""Models for Anvaya Intelligence: Providers, BYOK Keys (Fernet-encrypted), Usage Logs, AI Agents & Proposals."""
import uuid
from django.conf import settings
from django.db import models
from apps.accounts.models import Workspace


class AIProviderConfig(models.Model):
    PROVIDER_CHOICES = [
        ("gemini", "Google Gemini"),
        ("openai", "OpenAI"),
        ("anthropic", "Anthropic Claude"),
        ("groq", "Groq"),
        ("openrouter", "OpenRouter"),
        ("mistral", "Mistral"),
        ("deepseek", "DeepSeek"),
        ("openai_compatible", "OpenAI-Compatible Custom"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    provider = models.CharField(max_length=40, choices=PROVIDER_CHOICES, unique=True)
    display_name = models.CharField(max_length=120)
    base_url = models.URLField(blank=True, default="")
    encrypted_api_key = models.TextField(blank=True, default="")
    key_mask = models.CharField(max_length=32, blank=True, default="")
    models_available = models.JSONField(default=list, blank=True)
    default_model = models.CharField(max_length=120, blank=True, default="")
    credit_cost_per_call = models.IntegerField(default=1)
    is_enabled = models.BooleanField(default=False)
    is_default = models.BooleanField(default=False)
    allow_byok = models.BooleanField(default=True)
    monthly_budget_usd = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["display_name"]


class WorkspaceBYOKKey(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="byok_keys")
    provider = models.CharField(max_length=40)
    base_url = models.URLField(blank=True, default="")
    preferred_model = models.CharField(max_length=120, blank=True, default="")
    encrypted_api_key = models.TextField()
    key_mask = models.CharField(max_length=32, blank=True, default="")
    is_active = models.BooleanField(default=True)
    last_tested_at = models.DateTimeField(null=True, blank=True)
    last_test_ok = models.BooleanField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ("workspace", "provider")


class AIUsageLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="ai_usage_logs")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    provider = models.CharField(max_length=40)
    model_name = models.CharField(max_length=120, blank=True, default="")
    feature = models.CharField(max_length=64)  # form_generator, form_architect, analyst, agent, voice_extract
    used_byok = models.BooleanField(default=False)
    tokens_estimated = models.IntegerField(default=0)
    credits_charged = models.IntegerField(default=0)
    execution_mode = models.CharField(max_length=40, default="local_synthesizer")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class AIAgent(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="ai_agents")
    name = models.CharField(max_length=120)
    role_description = models.TextField(blank=True, default="")
    instructions = models.TextField(blank=True, default="")
    allowed_scopes = models.JSONField(default=list, blank=True)  # ["read_responses", "draft_replies", "summarize"]
    require_human_approval = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)


class AIActionProposal(models.Model):
    STATUS_CHOICES = [("pending", "Pending Approval"), ("approved", "Approved"), ("rejected", "Rejected")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="ai_proposals")
    agent = models.ForeignKey(AIAgent, on_delete=models.CASCADE, related_name="proposals")
    action_type = models.CharField(max_length=64)
    summary = models.CharField(max_length=255)
    proposed_payload = models.JSONField(default=dict)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
