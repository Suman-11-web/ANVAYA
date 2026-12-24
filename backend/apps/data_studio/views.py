"""Views for Anvaya Data Studio: Tables, Records, Views, Mappings, Lineage, Import/Export, Dedup."""
import csv
import io
import json
import secrets
from collections import defaultdict
from django.http import HttpResponse
from django.utils.text import slugify
import openpyxl


def _safe_csv_cell(val):
    if val is None:
        return ""
    s = json.dumps(val, default=str) if isinstance(val, (dict, list)) else str(val)
    if s and s[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + s
    return s
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import get_active_workspace
from apps.data_studio.models import (
    DataLineageEvent,
    DataRecord,
    DataTable,
    DataView,
    FormTableMapping,
    RecordComment,
)
from apps.data_studio.services import compute_record_fields


class DataViewSerializer(serializers.ModelSerializer):
    class Meta:
        model = DataView
        fields = ["id", "table", "name", "view_type", "config", "is_default", "created_at"]
        read_only_fields = ["id", "created_at"]


class DataTableSerializer(serializers.ModelSerializer):
    record_count = serializers.SerializerMethodField()
    views = DataViewSerializer(many=True, read_only=True)
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = DataTable
        fields = [
            "id",
            "workspace",
            "name",
            "slug",
            "description",
            "icon",
            "columns",
            "field_permissions",
            "record_count",
            "views",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "workspace", "created_at", "updated_at"]

    def get_record_count(self, obj):
        return obj.records.filter(is_trashed=False, is_archived=False).count()


class DataRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = DataRecord
        fields = [
            "id",
            "table",
            "data",
            "computed_data",
            "source_form",
            "source_response",
            "is_archived",
            "is_trashed",
            "version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "computed_data", "version", "created_at", "updated_at"]


class FormTableMappingSerializer(serializers.ModelSerializer):
    form_title = serializers.CharField(source="form.title", read_only=True)
    table_name = serializers.CharField(source="table.name", read_only=True)

    class Meta:
        model = FormTableMapping
        fields = ["id", "workspace", "form", "form_title", "table", "table_name", "field_mappings", "dedup_column", "is_active", "created_at"]
        read_only_fields = ["id", "workspace", "created_at"]


class DataLineageSerializer(serializers.ModelSerializer):
    actor_email = serializers.CharField(source="actor.email", read_only=True, default=None)

    class Meta:
        model = DataLineageEvent
        fields = ["id", "record", "event_type", "source_type", "source_id", "source_label", "actor_email", "diff_summary", "created_at"]


class DataTableViewSet(viewsets.ModelViewSet):
    serializer_class = DataTableSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return DataTable.objects.filter(workspace=ws).prefetch_related("views") if ws else DataTable.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        name = serializer.validated_data["name"]
        slug = serializer.validated_data.get("slug") or f"{slugify(name)[:40]}-{secrets.token_hex(2)}"
        table = serializer.save(workspace=ws, slug=slug, created_by=self.request.user)
        DataView.objects.create(table=table, name="Grid View", view_type="spreadsheet", is_default=True)

    @action(detail=True, methods=["get", "post"])
    def records(self, request, pk=None):
        table = self.get_object()
        if request.method == "POST":
            data = request.data.get("data", {})
            computed = compute_record_fields(table, data)
            rec = DataRecord.objects.create(table=table, data=data, computed_data=computed, created_by=request.user)
            DataLineageEvent.objects.create(
                workspace=table.workspace,
                record=rec,
                event_type="manual_create",
                source_type="user",
                source_id=str(request.user.id),
                source_label=request.user.email,
                actor=request.user,
                diff_summary={"fields": list(data.keys())},
            )
            return Response(DataRecordSerializer(rec).data, status=status.HTTP_201_CREATED)

        show_trashed = request.query_params.get("trashed", "false").lower() == "true"
        qs = table.records.filter(is_trashed=show_trashed)
        search = request.query_params.get("search", "").strip().lower()
        records = list(qs[:200])
        if search:
            records = [r for r in records if search in json.dumps(r.data, default=str).lower()]
        return Response(DataRecordSerializer(records, many=True).data)

    @action(detail=True, methods=["post"])
    def import_csv(self, request, pk=None):
        table = self.get_object()
        csv_text = request.data.get("csv_text", "")
        if not csv_text:
            return Response({"detail": "csv_text is required."}, status=status.HTTP_400_BAD_REQUEST)
        reader = csv.DictReader(io.StringIO(csv_text))
        created = 0
        for row in reader:
            if created >= 500:
                break
            computed = compute_record_fields(table, row)
            rec = DataRecord.objects.create(table=table, data=dict(row), computed_data=computed, created_by=request.user)
            DataLineageEvent.objects.create(
                workspace=table.workspace,
                record=rec,
                event_type="csv_import",
                source_type="import",
                source_label="CSV Import",
                actor=request.user,
            )
            created += 1
        return Response({"imported_count": created}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["get"])
    def export(self, request, pk=None):
        table = self.get_object()
        fmt = (request.query_params.get("export_format") or request.query_params.get("format") or "csv").lower()
        cols = [c["key"] for c in (table.columns or []) if c.get("key")]
        records = list(table.records.filter(is_trashed=False)[:1000])
        if not cols and records:
            cols = list(records[0].data.keys())

        if fmt == "json":
            return Response({"table": table.name, "columns": cols, "records": [r.data for r in records]})

        if fmt == "xlsx":
            wb = openpyxl.Workbook()
            ws = wb.active
            ws.title = table.name[:30]
            ws.append(["record_id"] + cols)
            for r in records:
                ws.append([str(r.id)] + [_safe_csv_cell(r.data.get(c, r.computed_data.get(c, ""))) for c in cols])
            buf = io.BytesIO()
            wb.save(buf)
            resp = HttpResponse(buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
            resp["Content-Disposition"] = f'attachment; filename="{table.slug}.xlsx"'
            return resp

        resp = HttpResponse(content_type="text/csv")
        resp["Content-Disposition"] = f'attachment; filename="{table.slug}.csv"'
        writer = csv.writer(resp)
        writer.writerow(["record_id"] + cols)
        for r in records:
            writer.writerow([str(r.id)] + [_safe_csv_cell(r.data.get(c, r.computed_data.get(c, ""))) for c in cols])
        return resp

    @action(detail=True, methods=["post"])
    def add_column(self, request, pk=None):
        table = self.get_object()
        key = slugify(request.data.get("key") or request.data.get("label") or "").replace("-", "_")
        label = str(request.data.get("label") or key).strip()
        ctype = str(request.data.get("type") or "text").strip()
        if not key:
            return Response({"detail": "Column key or label is required."}, status=status.HTTP_400_BAD_REQUEST)
        cols = list(table.columns or [])
        if any(c.get("key") == key for c in cols):
            return Response({"detail": f"Column '{key}' already exists."}, status=status.HTTP_400_BAD_REQUEST)
        new_col = {"key": key, "label": label, "type": ctype}
        if request.data.get("options"):
            new_col["options"] = request.data["options"]
        if request.data.get("formula"):
            new_col["formula"] = request.data["formula"]
        cols.append(new_col)
        table.columns = cols
        table.save(update_fields=["columns", "updated_at"])
        return Response(DataTableSerializer(table).data)

    @action(detail=True, methods=["get"])
    def quality(self, request, pk=None):
        table = self.get_object()
        cols = [c.get("key") for c in (table.columns or []) if c.get("key")]
        records = list(table.records.filter(is_trashed=False)[:500])
        total_cells = max(len(records) * max(len(cols), 1), 1)
        filled = 0
        for r in records:
            for k in cols:
                if r.data.get(k) not in (None, ""):
                    filled += 1
        completeness = round((filled / total_cells) * 100, 1) if records else 100.0
        dup_groups = 0
        if cols:
            groups = defaultdict(int)
            for r in records:
                v = str(r.data.get(cols[0], "")).strip().lower()
                if v:
                    groups[v] += 1
            dup_groups = sum(1 for c in groups.values() if c > 1)
        quality_score = max(10, round(completeness - dup_groups * 5, 1))
        return Response({
            "record_count": len(records),
            "column_count": len(cols),
            "completeness_percent": completeness,
            "duplicate_groups_count": dup_groups,
            "quality_score": quality_score,
        })

    @action(detail=True, methods=["get"])
    def duplicates(self, request, pk=None):
        table = self.get_object()
        key = request.query_params.get("column")
        if not key and table.columns:
            key = table.columns[0].get("key")
        groups = defaultdict(list)
        for r in table.records.filter(is_trashed=False):
            val = str(r.data.get(key, "")).strip().lower()
            if val:
                groups[val].append(str(r.id))
        dups = [{"value": k, "record_ids": v} for k, v in groups.items() if len(v) > 1]
        return Response({"column": key, "duplicate_groups": dups})

    @action(detail=True, methods=["post"])
    def merge_duplicates(self, request, pk=None):
        table = self.get_object()
        record_ids = request.data.get("record_ids", [])
        if not isinstance(record_ids, list) or len(record_ids) < 2:
            return Response({"detail": "Provide at least 2 record_ids to merge."}, status=status.HTTP_400_BAD_REQUEST)
        recs = list(table.records.filter(id__in=record_ids, is_trashed=False).order_by("created_at"))
        if len(recs) < 2:
            return Response({"detail": "Matching active records not found."}, status=status.HTTP_404_NOT_FOUND)
        primary = recs[0]
        merged_data = dict(primary.data or {})
        for sec in recs[1:]:
            for k, v in (sec.data or {}).items():
                if merged_data.get(k) in (None, "") and v not in (None, ""):
                    merged_data[k] = v
            sec.is_trashed = True
            sec.save(update_fields=["is_trashed", "updated_at"])
        primary.data = merged_data
        primary.computed_data = compute_record_fields(table, merged_data)
        primary.version += 1
        primary.save()
        DataLineageEvent.objects.create(
            workspace=table.workspace,
            record=primary,
            event_type="duplicate_merge",
            source_type="user",
            source_id=str(request.user.id),
            source_label=request.user.email,
            actor=request.user,
            diff_summary={"merged_record_ids": [str(r.id) for r in recs[1:]]},
        )
        return Response({"primary_record": DataRecordSerializer(primary).data, "archived_count": len(recs) - 1})

    @action(detail=True, methods=["post"])
    def create_view(self, request, pk=None):
        table = self.get_object()
        ser = DataViewSerializer(data={**request.data, "table": table.id})
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data, status=status.HTTP_201_CREATED)


class DataRecordViewSet(viewsets.ModelViewSet):
    serializer_class = DataRecordSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return DataRecord.objects.filter(table__workspace=ws) if ws else DataRecord.objects.none()

    def perform_update(self, serializer):
        rec = self.get_object()
        new_data = serializer.validated_data.get("data", rec.data)
        computed = compute_record_fields(rec.table, new_data)
        updated = serializer.save(computed_data=computed, version=rec.version + 1)
        DataLineageEvent.objects.create(
            workspace=rec.table.workspace,
            record=updated,
            event_type="manual_edit",
            source_type="user",
            source_id=str(self.request.user.id),
            source_label=self.request.user.email,
            actor=self.request.user,
            diff_summary={"updated_fields": list(new_data.keys())},
        )

    @action(detail=True, methods=["get"])
    def lineage(self, request, pk=None):
        rec = self.get_object()
        return Response(DataLineageSerializer(rec.lineage_events.all(), many=True).data)

    @action(detail=True, methods=["get", "post"])
    def comments(self, request, pk=None):
        rec = self.get_object()
        if request.method == "POST":
            c = RecordComment.objects.create(record=rec, author=request.user, body=request.data.get("body", ""))
            return Response({"id": str(c.id), "author": request.user.email, "body": c.body, "created_at": c.created_at}, status=status.HTTP_201_CREATED)
        return Response([{"id": str(c.id), "author": c.author.email, "body": c.body, "created_at": c.created_at} for c in rec.comments.all()])


class FormTableMappingViewSet(viewsets.ModelViewSet):
    serializer_class = FormTableMappingSerializer

    def get_queryset(self):
        ws = get_active_workspace(self.request)
        return FormTableMapping.objects.filter(workspace=ws) if ws else FormTableMapping.objects.none()

    def perform_create(self, serializer):
        ws = get_active_workspace(self.request)
        serializer.save(workspace=ws)

    @action(detail=True, methods=["post"])
    def test_mapping(self, request, pk=None):
        mapping = self.get_object()
        sample_answers = request.data.get("answers")
        if not sample_answers:
            latest_resp = mapping.form.responses.filter(is_simulation=False).first()
            sample_answers = latest_resp.answers if latest_resp else {}
        preview = {}
        for item in (mapping.field_mappings or []):
            src = item.get("form_field")
            dst = item.get("table_column")
            if not src or not dst:
                continue
            val = sample_answers.get(src)
            transform = item.get("transform", "none")
            if isinstance(val, str):
                if transform == "lower":
                    val = val.lower().strip()
                elif transform == "upper":
                    val = val.upper().strip()
                elif transform == "trim":
                    val = val.strip()
            preview[dst] = val
        return Response({
            "mapping_id": str(mapping.id),
            "form_title": mapping.form.title,
            "table_name": mapping.table.name,
            "dedup_column": mapping.dedup_column,
            "preview_row": preview,
        })
