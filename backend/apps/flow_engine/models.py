"""Models for Anvaya Flow: Workflows, Durable Executions, Node Debugger Logs, and Human Approval Tasks."""
import uuid
from django.conf import settings
from django.db import models
from apps.accounts.models import Workspace


class Workflow(models.Model):
    STATUS_CHOICES = [("draft", "Draft"), ("active", "Active"), ("paused", "Paused")]
    TRIGGER_CHOICES = [
        ("form_submitted", "Form Submitted"),
        ("response_updated", "Response Updated"),
        ("record_created", "Record Created"),
        ("record_updated", "Record Updated"),
        ("record_deleted", "Record Deleted"),
        ("payment_changed", "Payment Status Changed"),
        ("incoming_webhook", "Incoming Webhook"),
        ("scheduled", "Scheduled Execution"),
        ("approval_completed", "Approval Completed"),
        ("manual", "Manual Execution"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="workflows")
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="draft")
    trigger_type = models.CharField(max_length=40, choices=TRIGGER_CHOICES, default="form_submitted")
    trigger_config = models.JSONField(default=dict, blank=True)  # {"form_id": "...", "schedule_cron": "..."}
    # React Flow compatible graph
    nodes = models.JSONField(default=list, blank=True)
    edges = models.JSONField(default=list, blank=True)
    version = models.PositiveIntegerField(default=1)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.name


class WorkflowExecution(models.Model):
    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("running", "Running"),
        ("awaiting_approval", "Awaiting Human Approval"),
        ("completed", "Completed"),
        ("failed", "Failed"),
        ("cancelled", "Cancelled"),
        ("requires_upgraded_infra", "Requires Upgraded Infrastructure"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workflow = models.ForeignKey(Workflow, on_delete=models.CASCADE, related_name="executions")
    status = models.CharField(max_length=32, choices=STATUS_CHOICES, default="pending", db_index=True)
    is_dry_run = models.BooleanField(default=False)
    idempotency_key = models.CharField(max_length=120, blank=True, default="", db_index=True)
    trigger_payload = models.JSONField(default=dict, blank=True)
    context_data = models.JSONField(default=dict, blank=True)
    error_message = models.TextField(blank=True, default="")
    duration_ms = models.IntegerField(default=0)
    triggered_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]


class NodeExecutionLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    execution = models.ForeignKey(WorkflowExecution, on_delete=models.CASCADE, related_name="node_logs")
    node_id = models.CharField(max_length=80)
    node_type = models.CharField(max_length=64)
    node_label = models.CharField(max_length=160, blank=True, default="")
    status = models.CharField(max_length=32, default="completed")
    input_data = models.JSONField(default=dict, blank=True)
    output_data = models.JSONField(default=dict, blank=True)
    error = models.TextField(blank=True, default="")
    duration_ms = models.IntegerField(default=0)
    executed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["executed_at"]


class ApprovalTask(models.Model):
    STATUS_CHOICES = [("pending", "Pending"), ("approved", "Approved"), ("rejected", "Rejected")]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="approval_tasks")
    execution = models.ForeignKey(WorkflowExecution, on_delete=models.CASCADE, related_name="approvals")
    node_id = models.CharField(max_length=80)
    title = models.CharField(max_length=200)
    payload_preview = models.JSONField(default=dict, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="pending")
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    decision_note = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
