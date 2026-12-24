"""Models for Anvaya Data Studio: Relational Tables, Views, Records, Form Mappings, Lineage, and Row Comments."""
import uuid
from django.conf import settings
from django.db import models
from apps.accounts.models import Workspace
from apps.forms_studio.models import Form, FormResponse


class DataTable(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="data_tables")
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=100)
    description = models.TextField(blank=True, default="")
    icon = models.CharField(max_length=40, default="table")
    # Columns: [{"key": "name", "label": "Name", "type": "text|number|select|date|linked_record|lookup|rollup|formula", "unique": false, "formula": "", "target_table_id": ""}]
    columns = models.JSONField(default=list, blank=True)
    field_permissions = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("workspace", "slug")
        ordering = ["name"]

    def __str__(self):
        return self.name


class DataView(models.Model):
    VIEW_TYPES = [
        ("spreadsheet", "Spreadsheet"),
        ("table", "Table"),
        ("kanban", "Kanban"),
        ("gallery", "Gallery"),
        ("calendar", "Calendar"),
        ("timeline", "Timeline"),
        ("list", "List"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    table = models.ForeignKey(DataTable, on_delete=models.CASCADE, related_name="views")
    name = models.CharField(max_length=120)
    view_type = models.CharField(max_length=24, choices=VIEW_TYPES, default="spreadsheet")
    config = models.JSONField(default=dict, blank=True)  # filters, sorts, group_by, visible_columns, conditional_formatting
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class DataRecord(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    table = models.ForeignKey(DataTable, on_delete=models.CASCADE, related_name="records")
    data = models.JSONField(default=dict)
    computed_data = models.JSONField(default=dict, blank=True)
    source_form = models.ForeignKey(Form, null=True, blank=True, on_delete=models.SET_NULL)
    source_response = models.ForeignKey(FormResponse, null=True, blank=True, on_delete=models.SET_NULL)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    is_archived = models.BooleanField(default=False, db_index=True)
    is_trashed = models.BooleanField(default=False, db_index=True)
    version = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]


class RecordComment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    record = models.ForeignKey(DataRecord, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class FormTableMapping(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="form_table_mappings")
    form = models.ForeignKey(Form, on_delete=models.CASCADE, related_name="table_mappings")
    table = models.ForeignKey(DataTable, on_delete=models.CASCADE, related_name="form_mappings")
    # [{"form_field": "email", "table_column": "email", "transform": "lower|trim|none"}]
    field_mappings = models.JSONField(default=list)
    dedup_column = models.CharField(max_length=120, blank=True, default="")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)


class DataLineageEvent(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    workspace = models.ForeignKey(Workspace, on_delete=models.CASCADE, related_name="lineage_events")
    record = models.ForeignKey(DataRecord, on_delete=models.CASCADE, related_name="lineage_events")
    event_type = models.CharField(max_length=64)  # created_from_form, manual_edit, workflow_update, merged, exported
    source_type = models.CharField(max_length=64, blank=True, default="")  # form, workflow, user, import
    source_id = models.CharField(max_length=120, blank=True, default="")
    source_label = models.CharField(max_length=200, blank=True, default="")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    diff_summary = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
