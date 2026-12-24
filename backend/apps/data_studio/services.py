"""Services for Data Studio: formula/rollup computation, intelligent form mapping, and lineage tracking."""
from apps.core.expressions import safe_eval_formula
from apps.data_studio.models import DataLineageEvent, DataRecord, FormTableMapping


def compute_record_fields(table, data: dict) -> dict:
    computed = {}
    for col in (table.columns or []):
        ctype = col.get("type")
        key = col.get("key")
        if ctype == "formula" and col.get("formula"):
            try:
                computed[key] = safe_eval_formula(col["formula"], {**data, **computed})
            except Exception:
                computed[key] = None
    return computed


def apply_form_mappings_for_response(form, response):
    """Transform an incoming FormResponse into mapped Data Studio records with lineage."""
    mappings = FormTableMapping.objects.select_related("table").filter(form=form, is_active=True)
    created_records = []
    for mapping in mappings:
        row_data = {}
        for item in (mapping.field_mappings or []):
            src = item.get("form_field")
            dst = item.get("table_column")
            if not src or not dst:
                continue
            val = response.answers.get(src, response.computed_values.get(src))
            transform = item.get("transform", "none")
            if isinstance(val, str):
                if transform == "lower":
                    val = val.lower().strip()
                elif transform == "upper":
                    val = val.upper().strip()
                elif transform == "trim":
                    val = val.strip()
            row_data[dst] = val

        # Duplicate prevention check if configured
        existing = None
        if mapping.dedup_column and row_data.get(mapping.dedup_column) not in (None, ""):
            dedup_val = row_data[mapping.dedup_column]
            for cand in DataRecord.objects.filter(table=mapping.table, is_trashed=False):
                if cand.data.get(mapping.dedup_column) == dedup_val:
                    existing = cand
                    break

        computed = compute_record_fields(mapping.table, row_data)
        if existing:
            existing.data.update(row_data)
            existing.computed_data = computed
            existing.version += 1
            existing.save()
            rec = existing
            ev_type = "updated_from_form"
        else:
            rec = DataRecord.objects.create(
                table=mapping.table,
                data=row_data,
                computed_data=computed,
                source_form=form,
                source_response=response,
            )
            ev_type = "created_from_form"

        DataLineageEvent.objects.create(
            workspace=form.workspace,
            record=rec,
            event_type=ev_type,
            source_type="form",
            source_id=str(form.id),
            source_label=f"Form: {form.title}",
            diff_summary={"response_id": str(response.id), "fields": list(row_data.keys())},
        )
        created_records.append(rec)
    return created_records
